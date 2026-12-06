// BLÉDARD order service. Prices and promos are recomputed server-side so a
// tampered browser payload cannot change what gets recorded.

const CATALOG = {
  jacket: { name: 'Veste « Babour »', price: 1490 },
  tee: { name: 'T-shirt « Blédard »', price: 290 },
  hoodie: { name: 'Hoodie « Spider »', price: 590 },
  jersey: { name: 'Jersey « 212 »', price: 390 },
  cargo: { name: 'Cargo « Sahara »', price: 490 },
  balaclava: { name: 'Cagoule « Masque »', price: 190 },
  cap: { name: 'Casquette « Bléd »', price: 180 },
  shades: { name: 'Lunettes « Nar »', price: 240 },
};

const FREE_SHIP = 500;
const SHIP_STD = 30;
const SHIP_EXP = 60;
const STATUSES = ['pending', 'confirmed', 'shipped', 'cancelled'];
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function application({ db, BackendError, env, requireUser }) {
  const fail = (code, status) => { throw new BackendError(code, status); };

  const rows = result => {
    if (result.error) fail('database_unavailable', 503);
    return result.data;
  };

  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const ea = new TextEncoder().encode(a);
    const eb = new TextEncoder().encode(b);
    if (ea.length !== eb.length) return false;
    let diff = 0;
    for (let i = 0; i < ea.length; i += 1) diff |= ea[i] ^ eb[i];
    return diff === 0;
  }

  // Admin routes require a signed-in site visitor. If an ADMIN_TOKEN secret is
  // configured later, the token becomes the stricter gate.
  function requireAdmin(ctx) {
    const expected = env('ADMIN_TOKEN');
    if (expected) {
      if (!safeEqual(ctx.request.headers.get('x-admin-token') || '', expected)) fail('unauthorized', 401);
      return;
    }
    requireUser(ctx);
  }

  async function jsonBody(request) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) fail('invalid_input', 400);
    const reader = request.body?.getReader();
    if (!reader) fail('invalid_input', 400);
    let size = 0;
    const chunks = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 65536) { await reader.cancel(); fail('payload_too_large', 413); }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      fail('invalid_input', 400);
    }
  }

  const text = (value, min, max) =>
    typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
      ? value.trim()
      : null;

  function newRef() {
    let out = '';
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    for (const b of bytes) out += REF_ALPHABET[b % REF_ALPHABET.length];
    return 'BLD-' + out;
  }

  function orderView(row) {
    return {
      id: row.id,
      ref: row.ref,
      name: row.customer_name,
      phone: row.phone,
      email: row.email || '',
      city: row.city,
      address: row.address,
      note: row.note || '',
      items: row.items,
      subtotal: row.subtotal,
      discount: row.discount,
      promo: row.promo || null,
      shipMethod: row.ship_method,
      shipCost: row.ship_cost,
      payMethod: row.pay_method,
      total: row.total,
      status: row.status,
      carrier: row.carrier || '',
      trackingNo: row.tracking_no || '',
      eta: row.eta || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at || null,
    };
  }

  async function createOrder(request) {
    const body = await jsonBody(request);
    if (!UUID_RE.test(body?.idempotencyKey || '')) fail('invalid_input', 400);

    const name = text(body?.customerName, 3, 120);
    const phoneRaw = typeof body?.phone === 'string' ? body.phone.replace(/[\s.-]/g, '') : '';
    const email = body?.email == null || body.email === '' ? '' : text(body.email, 5, 160);
    const city = text(body?.city, 2, 80);
    const address = text(body?.address, 8, 300);
    const note = body?.note == null || body.note === '' ? '' : text(body.note, 1, 300);
    const shipMethod = body?.shipMethod === 'express' ? 'express' : body?.shipMethod === 'standard' ? 'standard' : null;
    const payMethod = body?.payMethod === 'cod' ? 'cod' : body?.payMethod === 'card' ? 'card' : null;

    if (!name || !/^(?:\+212|0)[5-7]\d{8}$/.test(phoneRaw) || email === null || !city || !address || note === null || !shipMethod || !payMethod) {
      fail('invalid_input', 400);
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) fail('invalid_input', 400);

    const items = body.items.map(item => {
      const product = CATALOG[String(item?.id)];
      const size = text(item?.size, 1, 10);
      const qty = Number(item?.qty);
      if (!product || !size || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('invalid_input', 400);
      return { id: String(item.id), name: product.name, size: size.toUpperCase(), qty, price: product.price };
    });

    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const promoInput = body?.promo == null || body.promo === '' ? null : String(body.promo).toUpperCase();
    const promo = promoInput === 'BLED10' || promoInput === 'CASA212' ? promoInput : null;
    if (promoInput && !promo) fail('invalid_promo', 400);
    const discount = promo === 'BLED10' ? Math.round(subtotal / 10) : 0;
    const freeShip = promo === 'CASA212' || subtotal - discount >= FREE_SHIP;
    const shipCost = freeShip ? 0 : shipMethod === 'express' ? SHIP_EXP : SHIP_STD;
    const total = subtotal - discount + shipCost;

    const record = {
      id: crypto.randomUUID(),
      ref: newRef(),
      idempotency_key: body.idempotencyKey,
      customer_name: name,
      phone: phoneRaw,
      email: email || null,
      city,
      address,
      note: note || null,
      items,
      subtotal,
      discount,
      promo,
      ship_method: shipMethod,
      ship_cost: shipCost,
      pay_method: payMethod,
      total,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    const inserted = await db.from('orders')
      .insert(record)
      .select('id,ref,status,total,created_at');

    if (inserted.error) {
      // Retry of the same checkout: return the already-recorded order.
      const existing = rows(await db.from('orders')
        .select('id,ref,status,total,created_at')
        .eq('idempotency_key', body.idempotencyKey)
        .limit(1));
      if (existing?.length) return Response.json({ ok: true, order: existing[0] });
      fail('database_unavailable', 503);
    }
    const row = inserted.data?.[0];
    if (!row) fail('database_unavailable', 503);
    return Response.json({ ok: true, order: row }, { status: 201 });
  }

  async function listOrders(ctx) {
    requireAdmin(ctx);
    const request = ctx.request;
    const params = new URL(request.url).searchParams;
    const status = STATUSES.includes(params.get('status')) ? params.get('status') : null;

    const listQuery = db.from('orders')
      .select('id,ref,customer_name,phone,email,city,address,note,items,subtotal,discount,promo,ship_method,ship_cost,pay_method,total,status,carrier,tracking_no,eta,created_at,updated_at')
      .order('created_at', { ascending: false })
      .limit(200);
    const list = rows(await (status ? listQuery.eq('status', status) : listQuery));

    const counts = { pending: 0, confirmed: 0, shipped: 0, cancelled: 0 };
    await Promise.all(STATUSES.map(async s => {
      const result = await db.from('orders').select('id', { count: 'exact' }).eq('status', s).limit(1);
      if (result.error || !Number.isSafeInteger(result.count)) fail('database_unavailable', 503);
      counts[s] = result.count;
    }));

    return Response.json({
      ok: true,
      orders: (list || []).map(orderView),
      counts,
      total: COUNT_TOTAL(counts),
    });
  }

  function COUNT_TOTAL(counts) {
    return counts.pending + counts.confirmed + counts.shipped + counts.cancelled;
  }

  async function updateOrder(ctx, id) {
    requireAdmin(ctx);
    const request = ctx.request;
    if (!UUID_RE.test(id)) fail('not_found', 404);
    const body = await jsonBody(request);

    const patch = {};
    const optional = (value, max) => {
      if (value === undefined) return undefined;
      if (value === null || value === '') return null;
      const v = text(value, 1, max);
      if (!v) fail('invalid_input', 400);
      return v;
    };

    if (body?.status !== undefined) {
      if (!STATUSES.includes(body.status)) fail('invalid_input', 400);
      patch.status = body.status;
    }
    const carrier = optional(body?.carrier, 60);
    if (carrier !== undefined) patch.carrier = carrier;
    const trackingNo = optional(body?.trackingNo, 60);
    if (trackingNo !== undefined) patch.tracking_no = trackingNo;
    if (body?.eta !== undefined) {
      if (body.eta === null || body.eta === '') {
        patch.eta = null;
      } else {
        const value = typeof body.eta === 'string' ? body.eta.trim() : '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) fail('invalid_input', 400);
        patch.eta = value;
      }
    }
    if (!Object.keys(patch).length) fail('invalid_input', 400);
    patch.updated_at = new Date().toISOString();

    const updated = await db.from('orders')
      .update(patch)
      .eq('id', id)
      .select('id,ref,status,carrier,tracking_no,eta,total,created_at,updated_at');
    if (updated.error) fail('database_unavailable', 503);
    const row = updated.data?.[0];
    if (!row) fail('not_found', 404);
    return Response.json({ ok: true, order: row });
  }

  async function trackOrder(request) {
    const params = new URL(request.url).searchParams;
    const ref = (params.get('ref') || '').trim().toUpperCase().replace(/^BLD-?/, '');
    const phone = (params.get('phone') || '').replace(/[\s.-]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(ref) || !/^(?:\+212|0)[5-7]\d{8}$/.test(phone)) fail('invalid_input', 400);

    const found = rows(await db.from('orders')
      .select('ref,status,items,subtotal,total,ship_method,carrier,tracking_no,eta,city,created_at,updated_at')
      .eq('ref', 'BLD-' + ref)
      .eq('phone', phone)
      .limit(1));
    const row = found?.[0];
    if (!row) fail('not_found', 404);

    return Response.json({
      ok: true,
      order: {
        ref: row.ref,
        status: row.status,
        city: row.city,
        items: (row.items || []).map(i => ({ name: i.name, size: i.size, qty: i.qty })),
        subtotal: row.subtotal,
        total: row.total,
        shipMethod: row.ship_method,
        carrier: row.carrier || '',
        trackingNo: row.tracking_no || '',
        eta: row.eta || '',
        createdAt: row.created_at,
        updatedAt: row.updated_at || null,
      },
    });
  }

  async function deleteOrder(ctx, id) {
    requireAdmin(ctx);
    if (!UUID_RE.test(id)) fail('not_found', 404);
    const deleted = await db.from('orders').delete().eq('id', id).select('id');
    if (deleted.error) fail('database_unavailable', 503);
    if (!deleted.data?.length) fail('not_found', 404);
    return Response.json({ ok: true });
  }

  return async ctx => {
    const request = ctx.request;
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';

    if (path === '/api/health' && request.method === 'GET') {
      return Response.json({ ok: true });
    }
    if (path === '/api/track' && request.method === 'GET') {
      return trackOrder(request);
    }
    if (path === '/api/orders' && request.method === 'POST') {
      return createOrder(request);
    }
    if (path === '/api/orders' && request.method === 'GET') {
      return listOrders(ctx);
    }
    const one = path.match(/^\/api\/orders\/([0-9a-f-]{36})$/);
    if (one && request.method === 'PATCH') {
      return updateOrder(ctx, one[1]);
    }
    if (one && request.method === 'DELETE') {
      return deleteOrder(ctx, one[1]);
    }
    fail('not_found', 404);
  };
}
