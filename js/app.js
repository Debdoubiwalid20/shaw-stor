(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const money = n => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} DH`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const FREE_SHIP = 500;
  const SHIP_STD = 30;
  const SHIP_EXP = 60;
  const PROMOS = {
    BLED10: { type: 'percent', value: 10, label: '-10%' },
    CASA212: { type: 'shipping', value: 0, label: 'livraison offerte' }
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* stockage indisponible */ }
  }

  const store = {
    cart: load('bledard.cart', []),
    wish: load('bledard.wish', []),
    promo: null,
    filter: 'all',
    query: '',
    sort: 'featured'
  };

  const byId = id => PRODUCTS.find(p => p.id === id);
  const productModal = $('#productModal');
  const coModal = $('#checkoutModal');
  const co = { step: 1 };
  let modalProduct = null;
  let selectedSize = null;
  let modalQty = 1;

  const icon = (name, cls = 'ic') => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;

  /* ---------- rendu boutique ---------- */

  function visibleProducts() {
    let list = PRODUCTS.filter(p => store.filter === 'all' || p.cat === store.filter);
    const q = store.query.trim().toLowerCase();
    if (q) {
      list = list.filter(p =>
        `${p.name} ${p.desc} ${p.colorway} ${catLabels[p.cat]}`.toLowerCase().includes(q)
      );
    }
    if (store.sort === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
    if (store.sort === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }

  function cardHTML(p) {
    const wished = store.wish.includes(p.id);
    const low = p.stock <= 10;
    return `
      <article class="card">
        <div class="card-media" data-open-product="${p.id}" role="button" tabindex="0" aria-label="Voir ${esc(p.name)}">
          <img src="${p.img}" alt="${esc(p.name)}" loading="lazy">
          ${p.badge ? `<span class="badge">${p.badge}</span>` : ''}
          <button class="wish ${wished ? 'active' : ''}" data-wish="${p.id}" aria-pressed="${wished}" aria-label="Ajouter ${esc(p.name)} aux favoris">
            ${icon('heart')}
          </button>
          <button class="quick-add" data-open-product="${p.id}">CHOISIR MA TAILLE ${icon('arrow')}</button>
        </div>
        <div class="card-info">
          <div>
            <h3>${p.name}</h3>
            <p class="card-cat">${catLabels[p.cat]}${low ? ` — PLUS QUE ${p.stock}` : ''}</p>
          </div>
          <p class="card-price">${money(p.price)}</p>
        </div>
      </article>`;
  }

  function renderGrid() {
    const list = visibleProducts();
    $('#productGrid').innerHTML = list.map(cardHTML).join('');
    $('#gridEmpty').hidden = list.length > 0;
    $('#shopCount').textContent = list.length;
  }

  function renderDrop() {
    $('#dropList').innerHTML = PRODUCTS.filter(p => p.featured).slice(0, 3).map(p => `
      <button class="drop-item" data-open-product="${p.id}">
        <img src="${p.img}" alt="${esc(p.name)}" loading="lazy">
        <span class="drop-item-txt">
          <span class="di-cat">${catLabels[p.cat]}</span>
          <b>${p.name}</b>
          <span class="di-price">${money(p.price)}</span>
        </span>
        <span class="di-arrow">${icon('arrow')}</span>
      </button>`).join('');
  }

  /* ---------- compteurs ---------- */

  function cartQty() { return store.cart.reduce((n, l) => n + l.qty, 0); }

  function updateCounts() {
    const n = cartQty();
    $('#cartCount').textContent = n;
    $('#cartDrawerCount').textContent = n;
    $('#wishCount').textContent = store.wish.length;
    $('#wishDrawerCount').textContent = store.wish.length;
    $('#cartCount').classList.toggle('is-zero', n === 0);
    $('#wishCount').classList.toggle('is-zero', store.wish.length === 0);
  }

  /* ---------- panier ---------- */

  const subtotal = () => store.cart.reduce((s, l) => {
    const p = byId(l.id);
    return s + (p ? p.price * l.qty : 0);
  }, 0);

  const discount = () => {
    const sub = subtotal();
    return store.promo && store.promo.type === 'percent' ? Math.round(sub * store.promo.value / 100) : 0;
  };

  function shippingCost(method) {
    if (store.promo && store.promo.type === 'shipping') return 0;
    if (method === 'express') return SHIP_EXP;
    return subtotal() - discount() >= FREE_SHIP ? 0 : SHIP_STD;
  }

  function addToCart(id, size, qty) {
    const p = byId(id);
    if (!p) return;
    const line = store.cart.find(l => l.id === id && l.size === size);
    const current = line ? line.qty : 0;
    if (current + qty > p.stock) {
      toast(`Stock limité — il reste ${p.stock - current} pièce(s) en ${size}.`);
      qty = p.stock - current;
      if (qty <= 0) return;
    }
    if (line) line.qty += qty;
    else store.cart.push({ id, size, qty });
    save('bledard.cart', store.cart);
    updateCounts();
    renderCart();
    updateCoSummary();
    toast(`${p.name} (${size}) ajouté au sac.`);
  }

  function changeQty(key, delta) {
    const line = store.cart.find(l => `${l.id}|${l.size}` === key);
    if (!line) return;
    const p = byId(line.id);
    const next = Math.min(p.stock, line.qty + delta);
    if (next <= 0) store.cart = store.cart.filter(l => l !== line);
    else line.qty = next;
    save('bledard.cart', store.cart);
    updateCounts();
    renderCart();
    updateCoSummary();
  }

  function removeLine(key) {
    store.cart = store.cart.filter(l => `${l.id}|${l.size}` !== key);
    save('bledard.cart', store.cart);
    updateCounts();
    renderCart();
    updateCoSummary();
    toast('Pièce retirée du sac.');
  }

  function renderCart() {
    const list = $('#cartItems');
    const empty = store.cart.length === 0;
    $('#cartEmpty').hidden = !empty;
    list.hidden = empty;
    $('#cartFoot').hidden = empty;
    $('#shipBar').hidden = empty;

    list.innerHTML = store.cart.map(l => {
      const p = byId(l.id);
      if (!p) return '';
      return `
        <li class="cart-line" data-key="${l.id}|${l.size}">
          <img src="${p.img}" alt="${esc(p.name)}">
          <div class="cl-info">
            <div class="cl-top">
              <b>${p.name}</b>
              <button class="cl-remove" data-remove="${l.id}|${l.size}" aria-label="Retirer ${esc(p.name)}">${icon('x')}</button>
            </div>
            <span class="cl-meta">TAILLE ${l.size} · ${p.colorway}</span>
            <div class="cl-bottom">
              <span class="qty small">
                <button data-qty="-" aria-label="Diminuer la quantité">−</button>
                <span>${l.qty}</span>
                <button data-qty="+" aria-label="Augmenter la quantité">+</button>
              </span>
              <b class="cl-price">${money(p.price * l.qty)}</b>
            </div>
          </div>
        </li>`;
    }).join('');

    const sub = subtotal();
    const disc = discount();
    const ship = shippingCost('standard');

    $('#tSub').textContent = money(sub);
    $('#tDiscRow').hidden = disc === 0;
    if (disc > 0) {
      $('#tDisc').textContent = `−${money(disc)}`;
      $('#tPromoName').textContent = store.promo.code;
    }
    $('#tShip').textContent = ship === 0 ? 'OFFERTE' : money(ship);
    $('#tTotal').textContent = money(sub - disc + ship);

    const pa = $('#promoApplied');
    if (store.promo) {
      pa.hidden = false;
      pa.innerHTML = `CODE <b>${store.promo.code}</b> ACTIF (${store.promo.label}) <button type="button" id="promoRemove" aria-label="Retirer le code">×</button>`;
    } else {
      pa.hidden = true;
      pa.innerHTML = '';
    }

    const net = sub - disc;
    $('#shipFill').style.width = Math.min(100, Math.round(net / FREE_SHIP * 100)) + '%';
    $('#shipMsg').innerHTML = empty
      ? 'Livraison offerte dès 500 DH.'
      : net >= FREE_SHIP
        ? '<b>LIVRAISON OFFERTE</b> — tu es un vrai blédard.'
        : `Plus que <b>${money(FREE_SHIP - net)}</b> pour la livraison offerte.`;
  }

  /* ---------- favoris ---------- */

  function renderWish() {
    const list = $('#wishItems');
    const empty = store.wish.length === 0;
    $('#wishEmpty').hidden = !empty;
    list.innerHTML = store.wish.map(id => {
      const p = byId(id);
      if (!p) return '';
      return `
        <li class="wish-line">
          <img src="${p.img}" alt="${esc(p.name)}">
          <div class="cl-info">
            <b>${p.name}</b>
            <span class="cl-meta">${catLabels[p.cat]} · ${money(p.price)}</span>
            <div class="wl-actions">
              <button class="wl-add" data-open-product="${p.id}">CHOISIR LA TAILLE</button>
              <button class="cl-remove" data-wish="${p.id}" aria-label="Retirer des favoris">${icon('x')}</button>
            </div>
          </div>
        </li>`;
    }).join('');
  }

  function toggleWish(id) {
    const had = store.wish.includes(id);
    store.wish = had ? store.wish.filter(x => x !== id) : [...store.wish, id];
    save('bledard.wish', store.wish);
    updateCounts();
    renderWish();
    $$(`[data-wish="${id}"]`).forEach(b => {
      if (b.classList.contains('wish')) {
        b.classList.toggle('active', !had);
        b.setAttribute('aria-pressed', String(!had));
      }
    });
    const wb = $('#pmWish');
    if (wb && modalProduct && modalProduct.id === id) {
      wb.classList.toggle('active', !had);
      wb.setAttribute('aria-pressed', String(!had));
    }
    toast(had ? 'Retiré des favoris.' : 'Ajouté aux favoris.');
  }

  /* ---------- drawers ---------- */

  const overlay = $('#overlay');

  function syncLock() {
    const openDrawer = !!$('.drawer.open');
    const menuOpen = $('#mobileMenu').classList.contains('open');
    const dialogOpen = productModal.open || coModal.open;
    document.body.classList.toggle('locked', openDrawer || menuOpen || dialogOpen);
  }

  function openDrawer(sel) {
    $$('.drawer.open').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
    const d = $(sel);
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    overlay.classList.add('show');
    d.querySelector('.drawer-body')?.scrollTo({ top: 0 });
    syncLock();
  }

  function closeDrawers() {
    $$('.drawer.open').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
    overlay.classList.remove('show');
    syncLock();
  }

  overlay.addEventListener('click', closeDrawers);

  /* ---------- fiche produit ---------- */

  function openProduct(id) {
    const p = byId(id);
    if (!p) return;
    modalProduct = p;
    modalQty = 1;
    selectedSize = p.sizes.length === 1 ? p.sizes[0] : null;
    $('#productBody').innerHTML = productHTML(p);
    productModal.showModal();
    syncLock();
    bindProduct();
  }

  function productHTML(p) {
    const wished = store.wish.includes(p.id);
    const low = p.stock <= 10;
    return `
      <button class="modal-close" data-close-product aria-label="Fermer la fiche produit">${icon('x')}</button>
      <div class="pm-grid">
        <figure class="pm-media">
          <img src="${p.img}" alt="${esc(p.name)}">
          ${p.badge ? `<span class="badge">${p.badge}</span>` : ''}
          <span class="pm-tape">DROP 001 — N° 001 / 060</span>
        </figure>
        <div class="pm-info">
          <p class="kicker">${catLabels[p.cat]} — DROP 001</p>
          <h2>${p.name}</h2>
          <p class="pm-price">${money(p.price)}</p>
          <p class="pm-stock ${low ? 'low' : ''}">● ${low ? `PLUS QUE ${p.stock} PIÈCES` : `${p.stock} PIÈCES EN STOCK`}</p>
          <p class="pm-desc">${p.desc}</p>
          <p class="pm-meta">COLORWAY — ${p.colorway}</p>

          <div class="pm-sizes">
            <div class="lbl">
              <span>TAILLE</span>
              <button type="button" class="link" id="pmSizeGuide">GUIDE DES TAILLES</button>
            </div>
            <div class="sizes" id="pmSizes">
              ${p.sizes.map(s => `<button type="button" class="size${p.sizes.length === 1 ? ' selected' : ''}" data-size="${s}">${s}</button>`).join('')}
            </div>
            <div class="size-table" id="pmSizeTable" hidden>
              <table>
                <thead><tr><th>TAILLE</th><th>POITRINE</th><th>LONGUEUR</th></tr></thead>
                <tbody>
                  <tr><td>S</td><td>96–100 cm</td><td>68 cm</td></tr>
                  <tr><td>M</td><td>100–106 cm</td><td>71 cm</td></tr>
                  <tr><td>L</td><td>106–112 cm</td><td>74 cm</td></tr>
                  <tr><td>XL</td><td>112–118 cm</td><td>77 cm</td></tr>
                  <tr><td>XXL</td><td>118–124 cm</td><td>79 cm</td></tr>
                </tbody>
              </table>
              <p>Mesures à plat, en cm. Coupe oversize : prends ta taille habituelle.</p>
            </div>
          </div>

          <div class="pm-buy">
            <div class="qty">
              <button type="button" data-pmqty="-" aria-label="Diminuer la quantité">−</button>
              <span id="pmQty">1</span>
              <button type="button" data-pmqty="+" aria-label="Augmenter la quantité">+</button>
            </div>
            <button type="button" class="btn btn-acid pm-add" id="pmAdd">AJOUTER AU SAC — ${money(p.price)}</button>
            <button type="button" class="wish-big ${wished ? 'active' : ''}" id="pmWish" aria-pressed="${wished}">${icon('heart')}<span>FAVORI</span></button>
          </div>
          <p class="pm-note">Paiement à la livraison disponible · Échange sous 7 jours</p>

          <details class="acc">
            <summary>COMPOSITION & ENTRETIEN ${icon('plus')}</summary>
            <ul>${p.details.map(d => `<li>${d}</li>`).join('')}</ul>
          </details>
          <details class="acc">
            <summary>LIVRAISON & RETOURS ${icon('plus')}</summary>
            <p>Expédition sous 24h. 24–48h à Casa et Rabat, 48–72h ailleurs. Livraison offerte dès 500 DH. Échange sous 7 jours si la pièce n'est pas portée.</p>
          </details>
        </div>
      </div>`;
  }

  function bindProduct() {
    $$('#productBody [data-close-product]').forEach(b => b.addEventListener('click', closeProduct));
    if (!modalProduct) return;

    $$('#pmSizes .size').forEach(btn => btn.addEventListener('click', () => {
      $$('#pmSizes .size').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedSize = btn.dataset.size;
    }));

    $('#pmSizeGuide').addEventListener('click', () => {
      const t = $('#pmSizeTable');
      t.hidden = !t.hidden;
    });

    $$('[data-pmqty]').forEach(btn => btn.addEventListener('click', () => {
      modalQty = Math.max(1, Math.min(modalProduct.stock, modalQty + (btn.dataset.pmqty === '+' ? 1 : -1)));
      $('#pmQty').textContent = modalQty;
      $('#pmAdd').textContent = `AJOUTER AU SAC — ${money(modalProduct.price * modalQty)}`;
    }));

    $('#pmWish').addEventListener('click', () => toggleWish(modalProduct.id));

    $('#pmAdd').addEventListener('click', () => {
      if (modalProduct.sizes.length > 1 && !selectedSize) {
        toast('Choisis ta taille d\'abord.');
        $('#pmSizes').classList.add('shake');
        setTimeout(() => $('#pmSizes').classList.remove('shake'), 500);
        return;
      }
      addToCart(modalProduct.id, selectedSize || modalProduct.sizes[0], modalQty);
      closeProduct();
      openDrawer('#cartDrawer');
    });
  }

  function closeProduct() {
    if (productModal.open) productModal.close();
    syncLock();
  }

  productModal.addEventListener('click', e => {
    if (e.target === productModal) closeProduct();
  });
  productModal.addEventListener('close', syncLock);

  /* ---------- checkout ---------- */

  function setErr(id, msg) {
    const input = $('#' + id);
    const err = $(`[data-err="${id}"]`);
    if (input) input.classList.toggle('invalid', !!msg);
    if (err) err.textContent = msg || '';
  }

  function validateStep1() {
    const name = $('#coName').value.trim();
    const phoneRaw = $('#coPhone').value.replace(/[\s.\-()]/g, '');
    const email = $('#coEmail').value.trim();
    const city = $('#coCity').value;
    const addr = $('#coAddress').value.trim();

    setErr('coName', name.length < 3 ? 'Indique ton nom complet.' : '');
    setErr('coPhone', /^(?:\+212|0)[5-7]\d{8}$/.test(phoneRaw) ? '' : 'Numéro invalide — ex. 0612345678.');
    setErr('coEmail', email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Email invalide.' : '');
    setErr('coCity', city ? '' : 'Choisis ta ville.');
    setErr('coAddress', addr.length < 8 ? 'Indique une adresse complète.' : '');

    const firstInvalid = $('.co-pane[data-pane="1"] .invalid');
    if (firstInvalid) { firstInvalid.focus(); return false; }
    return true;
  }

  function validateStep2() {
    const pay = $('input[name="coPay"]:checked').value;
    if (pay !== 'card') return true;
    const num = $('#coCard').value.replace(/\s/g, '');
    const exp = $('#coExp').value.trim();
    const cvc = $('#coCvc').value.trim();
    setErr('coCard', num.length === 16 ? '' : 'Numéro de carte à 16 chiffres.');
    setErr('coExp', /^(0[1-9]|1[0-2])\/\d{2}$/.test(exp) ? '' : 'Format MM/AA.');
    setErr('coCvc', /^\d{3,4}$/.test(cvc) ? '' : 'CVC invalide.');
    const firstInvalid = $('.card-fields .invalid');
    if (firstInvalid) { firstInvalid.focus(); return false; }
    return true;
  }

  function renderReview() {
    const pay = $('input[name="coPay"]:checked').value;
    const ship = $('input[name="coShip"]:checked').value;
    $('#coReview').innerHTML = `
      <div class="review-row"><span>LIVRÉ À</span><b>${esc($('#coName').value)}<br>${esc($('#coPhone').value)}</b></div>
      <div class="review-row"><span>ADRESSE</span><b>${esc($('#coAddress').value)}<br>${esc($('#coCity').value)}</b></div>
      <div class="review-row"><span>LIVRAISON</span><b>${ship === 'express' ? 'EXPRESS — 24H' : 'STANDARD — 48H'}</b></div>
      <div class="review-row"><span>PAIEMENT</span><b>${pay === 'cod' ? 'À LA LIVRAISON' : 'CARTE BANCAIRE (DÉMO)'}</b></div>`;
  }

  function showStep(n) {
    co.step = n;
    $$('.co-pane').forEach(p => { p.hidden = Number(p.dataset.pane) !== n; });
    $$('#coSteps li').forEach(li => {
      const s = Number(li.dataset.step);
      li.classList.toggle('active', s === n);
      li.classList.toggle('done', s < n);
    });
    $('#coBack').hidden = n === 1;

    const ship = $('input[name="coShip"]:checked').value;
    const total = subtotal() - discount() + shippingCost(ship);
    $('#coNext').textContent = n === 1 ? 'CONTINUER' : n === 2 ? 'VÉRIFIER LA COMMANDE' : `CONFIRMER — ${money(total)}`;

    if (n === 3) renderReview();
    updateCoSummary();
    $('.co-shell')?.scrollTo?.({ top: 0 });
  }

  function updateCoSummary() {
    const wrap = $('#coSummaryItems');
    if (!wrap) return;
    wrap.innerHTML = store.cart.map(l => {
      const p = byId(l.id);
      if (!p) return '';
      return `<div class="mini-line">
        <img src="${p.img}" alt="">
        <div><b>${p.name}</b><small>TAILLE ${l.size} × ${l.qty}</small></div>
        <b>${money(p.price * l.qty)}</b>
      </div>`;
    }).join('');

    const sub = subtotal();
    const disc = discount();
    const shipMethod = $('input[name="coShip"]:checked')?.value || 'standard';
    const ship = shippingCost(shipMethod);

    $('#coTotals').innerHTML = `
      <div class="trow"><span>Sous-total</span><b>${money(sub)}</b></div>
      ${disc ? `<div class="trow discount"><span>Remise ${store.promo.code}</span><b>−${money(disc)}</b></div>` : ''}
      <div class="trow"><span>Livraison</span><b>${ship === 0 ? 'OFFERTE' : money(ship)}</b></div>
      <div class="trow total"><span>TOTAL</span><b>${money(sub - disc + ship)}</b></div>`;

    const std = $('#shipStdPrice');
    if (std) {
      const freeStd = (store.promo && store.promo.type === 'shipping') || sub - disc >= FREE_SHIP;
      std.textContent = freeStd ? 'OFFERTE' : money(SHIP_STD);
      std.classList.toggle('free', freeStd);
    }
    if (co.step === 3) $('#coNext').textContent = `CONFIRMER — ${money(sub - disc + ship)}`;
  }

  let idemKey = null;
  let orderBusy = false;

  function newIdemKey() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  function openCheckout() {
    if (!store.cart.length) { toast('Ton sac est vide.'); return; }
    closeDrawers();
    $('#coShell').hidden = false;
    $('#coSuccess').hidden = true;
    $('#coSubmitErr').hidden = true;
    $('#coDemoNote').hidden = true;
    if (!idemKey) idemKey = newIdemKey();
    showStep(1);
    updateCoSummary();
    if (!coModal.open) coModal.showModal();
    syncLock();
  }

  function finishOrder(orderNo, total, demo) {
    const pay = $('input[name="coPay"]:checked').value;
    const ship = $('input[name="coShip"]:checked').value;

    const eta = new Date();
    eta.setDate(eta.getDate() + (ship === 'express' ? 1 : 2));
    const etaLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(eta);

    $('#coOrderNo').textContent = orderNo;
    $('#coEta').textContent = etaLabel;
    $('#coPayLabel').textContent = pay === 'cod' ? 'À LA LIVRAISON' : 'CARTE (DÉMO)';
    $('#coSuccessTotal').textContent = money(total);
    $('#coDemoNote').hidden = !demo;
    $('#coTrack').href = 'suivi/index.html?ref=' + encodeURIComponent(orderNo);

    $('#coShell').hidden = true;
    $('#coSuccess').hidden = false;
    $('.co-success')?.scrollTo?.({ top: 0 });

    store.cart = [];
    store.promo = null;
    idemKey = null;
    save('bledard.cart', store.cart);
    updateCounts();
    renderCart();
  }

  async function placeOrder() {
    if (orderBusy) return;
    const pay = $('input[name="coPay"]:checked').value;
    const ship = $('input[name="coShip"]:checked').value;
    const localTotal = subtotal() - discount() + shippingCost(ship);
    if (!idemKey) idemKey = newIdemKey();

    const payload = {
      idempotencyKey: idemKey,
      customerName: $('#coName').value.trim(),
      phone: $('#coPhone').value.trim(),
      email: $('#coEmail').value.trim(),
      city: $('#coCity').value.trim(),
      address: $('#coAddress').value.trim(),
      note: $('#coNote').value.trim(),
      items: store.cart.map(l => ({ id: l.id, size: l.size, qty: l.qty })),
      promo: store.promo ? store.promo.code : null,
      shipMethod: ship === 'express' ? 'express' : 'standard',
      payMethod: pay,
    };

    const btn = $('#coNext');
    const label = btn.textContent;
    orderBusy = true;
    btn.disabled = true;
    btn.textContent = 'ENVOI…';
    $('#coSubmitErr').hidden = true;

    try {
      const res = await fetch('/functions/v1/app/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let data = null;
      try { data = await res.json(); } catch { /* handled below */ }
      if (!res.ok || !data?.ok || !data.order?.ref) throw new Error(data?.error || 'order_failed');
      finishOrder(data.order.ref, data.order.total ?? localTotal, false);
    } catch {
      const staticHost = /\.github\.io$/i.test(location.hostname) || location.protocol === 'file:';
      if (staticHost) {
        finishOrder('BLD-' + Math.floor(10000 + Math.random() * 90000), localTotal, true);
      } else {
        $('#coSubmitErr').textContent = 'Impossible d’enregistrer la commande. Vérifie ta connexion puis réessaie — ton sac est gardé.';
        $('#coSubmitErr').hidden = false;
        btn.disabled = false;
        btn.textContent = label;
      }
    } finally {
      orderBusy = false;
      btn.disabled = false;
    }
  }

  $('#coNext').addEventListener('click', () => {
    if (co.step === 1) {
      if (validateStep1()) showStep(2);
    } else if (co.step === 2) {
      if (validateStep2()) showStep(3);
    } else {
      if (!store.cart.length) return;
      placeOrder();
    }
  });

  $('#coBack').addEventListener('click', () => { if (co.step > 1) showStep(co.step - 1); });
  $('#coCloseBtn').addEventListener('click', () => coModal.close());
  $('#coDone').addEventListener('click', () => coModal.close());
  $('#coWhats').addEventListener('click', () => toast('Confirmation WhatsApp envoyée (démo).'));

  coModal.addEventListener('close', () => {
    $('#coShell').hidden = false;
    $('#coSuccess').hidden = true;
    $('#coSubmitErr').hidden = true;
    $('#coDemoNote').hidden = true;
    showStep(1);
    syncLock();
  });

  $$('input[name="coPay"]').forEach(r => r.addEventListener('change', () => {
    $('#cardFields').hidden = $('input[name="coPay"]:checked').value !== 'card';
  }));

  $$('input[name="coShip"]').forEach(r => r.addEventListener('change', updateCoSummary));

  $('#coCard').addEventListener('input', e => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 16);
    e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
  });
  $('#coExp').addEventListener('input', e => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2);
    e.target.value = v;
  });
  $('#coCvc').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
  });

  /* ---------- promo / newsletter ---------- */

  $('#promoForm').addEventListener('submit', e => {
    e.preventDefault();
    const code = $('#promoInput').value.trim().toUpperCase();
    if (!code) { toast('Entre un code promo.'); return; }
    const hit = PROMOS[code];
    if (!hit) { toast('Code invalide — essaie BLED10.'); return; }
    store.promo = { code, ...hit };
    $('#promoInput').value = '';
    renderCart();
    updateCoSummary();
    toast(`Code ${code} activé (${hit.label}).`);
  });

  $('#nlForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!$('#nlEmail').value.trim()) return;
    $('#nlEmail').value = '';
    store.promo = { code: 'BLED10', ...PROMOS.BLED10 };
    renderCart();
    updateCoSummary();
    toast('Bien reçu. Code BLED10 activé sur ton sac.');
  });

  /* ---------- recherche / filtres ---------- */

  $('#searchBtn').addEventListener('click', () => {
    $('#shop').scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => $('#shopSearch').focus({ preventScroll: true }), 450);
  });

  $('#shopSearch').addEventListener('input', e => {
    store.query = e.target.value;
    renderGrid();
  });

  $('#sortSelect').addEventListener('change', e => {
    store.sort = e.target.value;
    renderGrid();
  });

  $('#filterChips').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    store.filter = chip.dataset.filter;
    $$('#filterChips .chip').forEach(c => c.classList.toggle('active', c === chip));
    renderGrid();
  });

  /* ---------- panier depuis le drawer ---------- */

  $('#cartItems').addEventListener('click', e => {
    const rm = e.target.closest('[data-remove]');
    if (rm) { removeLine(rm.dataset.remove); return; }
    const q = e.target.closest('[data-qty]');
    if (q) {
      const key = q.closest('li').dataset.key;
      changeQty(key, q.dataset.qty === '+' ? 1 : -1);
    }
  });

  $('#checkoutBtn').addEventListener('click', openCheckout);

  /* ---------- menus ---------- */

  const menuBtn = $('#menuBtn');
  const mobileMenu = $('#mobileMenu');

  function closeMobileMenu() {
    mobileMenu.classList.remove('open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    menuBtn.setAttribute('aria-expanded', 'false');
    syncLock();
  }

  menuBtn.addEventListener('click', () => {
    const open = !mobileMenu.classList.contains('open');
    mobileMenu.classList.toggle('open', open);
    mobileMenu.setAttribute('aria-hidden', String(!open));
    menuBtn.setAttribute('aria-expanded', String(open));
    syncLock();
  });

  $$('#mobileMenu a').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const target = $(a.getAttribute('href'));
    closeMobileMenu();
    setTimeout(() => target?.scrollIntoView({ behavior: 'smooth' }), 60);
  }));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMobileMenu();
  });

  /* ---------- délégation globale ---------- */

  document.addEventListener('click', e => {
    const wish = e.target.closest('[data-wish]');
    if (wish) { e.preventDefault(); toggleWish(wish.dataset.wish); return; }

    const open = e.target.closest('[data-open-product]');
    if (open) { e.preventDefault(); closeDrawers(); openProduct(open.dataset.openProduct); return; }

    if (e.target.closest('[data-go-shop]')) {
      e.preventDefault();
      closeDrawers();
      setTimeout(() => $('#shop').scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    if (e.target.closest('[data-close-drawers]')) { closeDrawers(); return; }

    if (e.target.closest('#promoRemove')) {
      store.promo = null;
      renderCart();
      updateCoSummary();
      toast('Code promo retiré.');
      return;
    }

    if (e.target.closest('[data-soon]')) { toast('Bientôt — le bled prépare ça.'); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      const el = document.activeElement;
      if (el && el.dataset && el.dataset.openProduct && el.classList.contains('card-media')) {
        e.preventDefault();
        openProduct(el.dataset.openProduct);
      }
    }
  });

  /* ---------- compte à rebours ---------- */

  function nextDropDate() {
    const now = new Date();
    const d = new Date(now);
    d.setHours(21, 0, 0, 0);
    let diff = (5 - d.getDay() + 7) % 7;
    if (diff === 0 && now >= d) diff = 7;
    d.setDate(d.getDate() + diff);
    return d;
  }

  let dropTarget = nextDropDate();
  const pad = n => String(n).padStart(2, '0');

  function tick() {
    let ms = dropTarget - Date.now();
    if (ms <= 0) { dropTarget = nextDropDate(); ms = dropTarget - Date.now(); }
    const s = Math.floor(ms / 1000);
    $('#cdD').textContent = pad(Math.floor(s / 86400));
    $('#cdH').textContent = pad(Math.floor(s / 3600) % 24);
    $('#cdM').textContent = pad(Math.floor(s / 60) % 60);
    $('#cdS').textContent = pad(s % 60);
  }
  tick();
  setInterval(tick, 1000);

  /* ---------- header / animations ---------- */

  const head = $('#siteHead');
  addEventListener('scroll', () => head.classList.toggle('scrolled', scrollY > 8), { passive: true });

  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.1 });
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- toasts ---------- */

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${icon('check')}<span>${esc(msg)}</span>`;
    $('#toasts').appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 2800);
  }

  /* ---------- init ---------- */

  renderDrop();
  renderGrid();
  renderCart();
  renderWish();
  updateCounts();
  updateCoSummary();
})();
