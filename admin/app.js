(() => {
  'use strict';

  const API = '/functions/v1/app/api/orders';
  const LOCK_KEY = 'bledard.admin.locked';
  const LABELS = { pending: 'EN ATTENTE', confirmed: 'CONFIRMÉE', shipped: 'EXPÉDIÉE', cancelled: 'ANNULÉE' };

  const $ = sel => document.querySelector(sel);
  const $$ = sel => [...document.querySelectorAll(sel)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => new Intl.NumberFormat('fr-FR').format(n) + ' DH';

  const state = { orders: [], counts: { pending: 0, confirmed: 0, shipped: 0, cancelled: 0 }, filter: '', query: '', busy: false };

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function banner(msg) {
    const b = $('#banner');
    b.textContent = msg;
    b.hidden = !msg;
  }

  async function api(path, options = {}) {
    const res = await fetch(API + path, {
      ...options,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
    });
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON */ }
    if (res.status === 401) {
      showGate('Connecte-toi avec ton compte Qoder pour ouvrir les commandes.');
      throw new Error('unauthorized');
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error(data?.error || 'service_unavailable');
    }
    return data;
  }

  function showGate(message) {
    $('#app').hidden = true;
    $('#gate').hidden = false;
    $('#refreshBtn').hidden = true;
    $('#logoutBtn').hidden = true;
    const err = $('#gateErr');
    err.textContent = message || '';
    err.hidden = !message;
  }

  function showApp() {
    $('#gate').hidden = true;
    $('#app').hidden = false;
    $('#refreshBtn').hidden = false;
    $('#logoutBtn').hidden = false;
  }

  async function load() {
    banner('');
    try {
      const data = await api('');
      state.orders = data.orders;
      state.counts = data.counts;
      sessionStorage.removeItem(LOCK_KEY);
      showApp();
      render();
    } catch (err) {
      if (err.message !== 'unauthorized') banner('Connexion au service impossible. Réessaie dans un instant.');
      throw err;
    }
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
  }

  function statusChip(s) { return `<span class="st st-${esc(s)}">${LABELS[s] || esc(s)}</span>`; }

  function visibleOrders() {
    const q = state.query.trim().toLowerCase();
    return state.orders.filter(o => {
      if (state.filter && o.status !== state.filter) return false;
      if (!q) return true;
      return [o.ref, o.name, o.city, o.phone].some(v => String(v).toLowerCase().includes(q));
    });
  }

  function render() {
    const c = state.counts;
    $('#stPending').textContent = c.pending;
    $('#stConfirmed').textContent = c.confirmed;
    $('#stShipped').textContent = c.shipped;
    const revenue = state.orders.filter(o => o.status === 'confirmed' || o.status === 'shipped').reduce((sum, o) => sum + o.total, 0);
    $('#stRevenue').textContent = money(revenue);

    const all = c.pending + c.confirmed + c.shipped + c.cancelled;
    const chipCounts = { '': all, pending: c.pending, confirmed: c.confirmed, shipped: c.shipped, cancelled: c.cancelled };
    $$('#chips .chip').forEach(chip => {
      chip.classList.toggle('on', chip.dataset.status === state.filter);
      chip.querySelector('i').textContent = chipCounts[chip.dataset.status] ?? 0;
    });

    const list = visibleOrders();
    $('#empty').hidden = list.length > 0;
    $('#list').innerHTML = list.map(o => {
      const count = o.items.reduce((n, i) => n + i.qty, 0);
      const quick = o.status === 'pending'
        ? '<button class="mini-btn" type="button" data-quick="' + esc(o.id) + '">CONFIRMER</button>'
        : '';
      return `<article class="ord" role="button" tabindex="0" data-id="${esc(o.id)}">
        <div><b class="ref">${esc(o.ref)}</b><span class="when">${esc(fmtDate(o.createdAt))}</span></div>
        <div class="who"><b>${esc(o.name)}</b><span>${esc(o.city)}</span></div>
        <span class="items">${count} art.</span>
        <b class="total">${money(o.total)}</b>
        ${statusChip(o.status)}
        ${quick || '<span></span>'}
      </article>`;
    }).join('');
  }

  function orderById(id) { return state.orders.find(o => o.id === id); }

  function telHref(phone) {
    const intl = phone.replace(/^0/, '+212').replace(/[^\d+]/g, '');
    return 'tel:' + intl;
  }
  function waHref(phone) {
    const intl = phone.replace(/^0/, '212').replace(/\D/g, '');
    return 'https://wa.me/' + intl;
  }

  function openDrawer(id) {
    const o = orderById(id);
    if (!o) return;
    const items = o.items.map(i => `<div class="d-item"><span>${esc(i.name)} <small>· ${esc(i.size)} · ×${i.qty}</small></span><b>${money(i.price * i.qty)}</b></div>`).join('');
    const actions = {
      pending: `<button class="btn-solid acid" data-set="confirmed">CONFIRMER LA COMMANDE</button>
                <button class="btn-solid danger" data-set="cancelled">ANNULER</button>`,
      confirmed: `<button class="btn-solid acid" data-set="shipped">MARQUER EXPÉDIÉE</button>
                  <button class="btn-solid danger" data-set="cancelled">ANNULER</button>`,
      shipped: `<button class="btn-solid ghost" data-set="confirmed">REVENIR À CONFIRMÉE</button>`,
      cancelled: `<button class="btn-solid ghost" data-set="pending">REMETTRE EN ATTENTE</button>`,
    }[o.status] || '';

    const shipLabel = o.shipMethod === 'express' ? 'Express (24h)' : 'Standard (48h)';
    const payLabel = o.payMethod === 'cod' ? 'À la livraison' : 'Carte (démo)';

    $('#drawerBody').innerHTML = `
      <h2 class="d-ref">${esc(o.ref)}</h2>
      <p class="d-meta">${esc(fmtDate(o.createdAt))} · ${statusChip(o.status)}</p>

      <div class="d-sec">
        <h3>CLIENT</h3>
        <div class="d-line"><span>Nom</span><b>${esc(o.name)}</b></div>
        <div class="d-line"><span>Téléphone</span><b>${esc(o.phone)}</b></div>
        ${o.email ? `<div class="d-line"><span>E-mail</span><b>${esc(o.email)}</b></div>` : ''}
        <div class="d-line"><span>Adresse</span><b>${esc(o.address)}, ${esc(o.city)}</b></div>
        ${o.note ? `<div class="d-line"><span>Note</span><b>${esc(o.note)}</b></div>` : ''}
        <div class="contact-line">
          <a class="mini-btn" href="${esc(telHref(o.phone))}">APPELER</a>
          <a class="mini-btn" href="${esc(waHref(o.phone))}" target="_blank" rel="noopener">WHATSAPP</a>
        </div>
      </div>

      <div class="d-sec">
        <h3>ARTICLES</h3>
        ${items}
        <div class="d-line" style="margin-top:8px"><span>Sous-total</span><b>${money(o.subtotal)}</b></div>
        ${o.discount ? `<div class="d-line"><span>Remise ${o.promo ? '· ' + esc(o.promo) : ''}</span><b>−${money(o.discount)}</b></div>` : ''}
        <div class="d-line"><span>Livraison · ${esc(shipLabel)}</span><b>${o.shipCost ? money(o.shipCost) : 'OFFERTE'}</b></div>
        <div class="d-line"><span>Paiement</span><b>${esc(payLabel)}</b></div>
        <div class="d-line" style="font-size:15px;margin-top:6px"><span>TOTAL</span><b>${money(o.total)}</b></div>
      </div>

      <div class="d-sec">
        <h3>SUIVI LIVRAISON</h3>
        <label class="field"><span>TRANSPORTEUR</span>
          <input id="dCarrier" maxlength="60" placeholder="Ex. Chronopost Maroc" value="${esc(o.carrier)}">
        </label>
        <label class="field"><span>NUMÉRO DE SUIVI</span>
          <input id="dTracking" maxlength="60" placeholder="Ex. MA123456789" value="${esc(o.trackingNo)}">
        </label>
        <label class="field"><span>LIVRAISON ESTIMÉE</span>
          <input id="dEta" type="date" value="${esc(o.eta)}">
        </label>
        <div data-order="${esc(o.id)}">
          <button class="btn-solid acid" type="button" data-save-tracking="1">ENREGISTRER LE SUIVI</button>
        </div>
        <p class="d-hint">Le client voit ces infos sur la page SUIVI avec son n° de commande et son téléphone.</p>
      </div>

      <div class="d-sec">
        <h3>ACTIONS</h3>
        <div class="d-actions" data-order="${esc(o.id)}">
          ${actions}
          <a class="btn-solid ghost" style="text-align:center;text-decoration:none" href="https://wa.me/?text=${encodeURIComponent('BLÉDARD ' + o.ref + ' — commande confirmée ✅ Livraison ' + shipLabel)}" target="_blank" rel="noopener">MESSAGE WHATSAPP (CONFIRMATION)</a>
          <button class="btn-solid danger" data-del="1" style="background:none;color:var(--bone-dim);border:1px solid var(--line)">SUPPRIMER DÉFINITIVEMENT</button>
        </div>
      </div>`;

    const drawer = $('#drawer');
    drawer.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    $('#drawer').hidden = true;
    document.body.style.overflow = '';
  }

  async function setStatus(orderId, status) {
    if (state.busy) return;
    if (status === 'cancelled' && !confirm('Annuler cette commande ?')) return;
    state.busy = true;
    const buttons = $$(`[data-order="${orderId}"] .btn-solid`);
    buttons.forEach(b => { b.disabled = true; });
    try {
      await api('/' + orderId, { method: 'PATCH', body: JSON.stringify({ status }) });
      closeDrawer();
      toast('Commande mise à jour → ' + (LABELS[status] || status));
      await load();
    } catch (err) {
      if (err.message !== 'unauthorized') {
        banner('Mise à jour impossible. Réessaie.');
        buttons.forEach(b => { b.disabled = false; });
      }
    } finally {
      state.busy = false;
    }
  }

  async function saveTracking(orderId) {
    if (state.busy) return;
    state.busy = true;
    try {
      await api('/' + orderId, {
        method: 'PATCH',
        body: JSON.stringify({
          carrier: $('#dCarrier').value.trim(),
          trackingNo: $('#dTracking').value.trim(),
          eta: $('#dEta').value,
        }),
      });
      toast('Suivi enregistré.');
      await load();
      if (orderById(orderId)) openDrawer(orderId);
    } catch (err) {
      if (err.message !== 'unauthorized') banner('Enregistrement du suivi impossible. Réessaie.');
    } finally {
      state.busy = false;
    }
  }

  async function deleteOrder(orderId) {
    if (state.busy) return;
    if (!confirm('Supprimer définitivement cette commande ? Cette action est irréversible.')) return;
    state.busy = true;
    try {
      await api('/' + orderId, { method: 'DELETE' });
      closeDrawer();
      toast('Commande supprimée.');
      await load();
    } catch (err) {
      if (err.message !== 'unauthorized') banner('Suppression impossible. Réessaie.');
    } finally {
      state.busy = false;
    }
  }

  /* events */
  $('#logoutBtn').addEventListener('click', () => {
    sessionStorage.setItem(LOCK_KEY, '1');
    state.orders = [];
    closeDrawer();
    showGate('');
  });

  $('#refreshBtn').addEventListener('click', () => {
    load().then(() => toast('Tableau à jour.')).catch(() => {});
  });

  $('#chips').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.filter = chip.dataset.status;
    render();
  });

  $('#search').addEventListener('input', e => {
    state.query = e.target.value;
    render();
  });

  $('#list').addEventListener('click', e => {
    const quick = e.target.closest('[data-quick]');
    if (quick) { setStatus(quick.dataset.quick, 'confirmed'); return; }
    const row = e.target.closest('.ord');
    if (row) openDrawer(row.dataset.id);
  });

  $('#list').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('.ord');
    if (row) { e.preventDefault(); openDrawer(row.dataset.id); }
  });

  $('#drawer').addEventListener('click', e => {
    if (e.target.id === 'drawer') { closeDrawer(); return; }
    const btn = e.target.closest('[data-set]');
    if (btn) {
      const wrap = btn.closest('[data-order]');
      setStatus(wrap.dataset.order, btn.dataset.set);
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      const wrap = del.closest('[data-order]');
      deleteOrder(wrap.dataset.order);
      return;
    }
    const save = e.target.closest('[data-save-tracking]');
    if (save) {
      const wrap = save.closest('[data-order]');
      saveTracking(wrap.dataset.order);
    }
  });

  $('#drawerClose').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); } });

  setInterval(() => {
    if (!$('#app').hidden && document.visibilityState === 'visible' && !state.busy) {
      load().catch(() => {});
    }
  }, 45000);

  /* boot */
  if (sessionStorage.getItem(LOCK_KEY)) {
    showGate('');
  } else {
    load().catch(err => {
      if (err.message !== 'unauthorized') showGate('Service momentanément indisponible. Réessaie.');
    });
  }
})();
