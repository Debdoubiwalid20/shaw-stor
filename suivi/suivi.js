(() => {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const money = n => new Intl.NumberFormat('fr-FR').format(n) + ' DH';
  const STATUS_LABELS = { pending: 'EN ATTENTE', confirmed: 'CONFIRMÉE', shipped: 'EXPÉDIÉE', cancelled: 'ANNULÉE' };

  const form = $('#trackForm');
  const btn = $('#tBtn');
  const err = $('#tErr');
  const result = $('#tResult');

  const params = new URLSearchParams(location.search);
  if (params.get('ref')) $('#tRef').value = params.get('ref');

  function fail(msg) {
    err.textContent = msg;
    err.hidden = !msg;
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(d);
  }

  function fmtEta(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
    const d = new Date(value + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  }

  function timeline(o) {
    const steps = [
      { key: 'pending', label: 'Commande reçue', hint: 'On a bien noté ta commande.' },
      { key: 'confirmed', label: 'Commande confirmée', hint: 'On t’a appelé ou on va t’appeler pour valider.' },
      { key: 'shipped', label: 'Colis expédié', hint: o.trackingNo ? 'Numéro de suivi : ' + o.trackingNo : 'En route vers toi.' },
    ];
    if (o.status === 'cancelled') {
      return `
        <li class="done"><b>Commande reçue</b><small>${fmtDate(o.createdAt)}</small></li>
        <li class="cancel current"><b>Commande annulée</b><small>${o.updatedAt ? fmtDate(o.updatedAt) : ''}</small></li>`;
    }
    const rank = { pending: 0, confirmed: 1, shipped: 2 }[o.status] ?? 0;
    return steps.map((s, i) => {
      const done = i <= rank;
      const current = i === rank;
      return `<li class="${done ? 'done' : ''}${current ? ' current' : ''}">
        <b>${s.label}</b>
        <small>${current ? s.hint : done ? '' : 'À venir'}</small>
      </li>`;
    }).join('');
  }

  function render(o) {
    $('#rRef').textContent = o.ref;
    const st = $('#rStatus');
    st.textContent = STATUS_LABELS[o.status] || o.status;
    st.className = 'st' + (o.status === 'cancelled' ? ' st-cancelled' : '');
    $('#rTimeline').innerHTML = timeline(o);

    $('#rCity').textContent = o.city || '—';
    $('#rDate').textContent = fmtDate(o.createdAt);
    $('#rShip').textContent = o.shipMethod === 'express' ? 'Express — 24h' : 'Standard — 48h';
    $('#rEta').textContent = fmtEta(o.eta);
    $('#rTotal').textContent = money(o.total);

    $('#rCarrierWrap').hidden = !o.carrier;
    $('#rCarrier').textContent = o.carrier || '—';
    $('#rTrackWrap').hidden = !o.trackingNo;
    $('#rTrackNo').textContent = o.trackingNo || '—';

    $('#rItems').innerHTML = (o.items || []).map(i =>
      `<div class="item"><span>${esc(i.name)} <small>· ${esc(i.size)} · ×${i.qty}</small></span></div>`
    ).join('');

    result.hidden = false;
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    fail('');
    const ref = $('#tRef').value.trim().toUpperCase();
    const phone = $('#tPhone').value.trim();
    const phoneRaw = phone.replace(/[\s.\-()]/g, '');

    if (!/^(BLD-?)?[A-Z2-9]{5}$/.test(ref)) return fail('Numéro de commande invalide — ex. BLD-4P253.');
    if (!/^(?:\+212|0)[5-7]\d{8}$/.test(phoneRaw)) return fail('Numéro de téléphone invalide — ex. 0612345678.');

    btn.disabled = true;
    btn.textContent = 'RECHERCHE…';
    try {
      const res = await fetch('/functions/v1/app/api/track?ref=' + encodeURIComponent(ref) + '&phone=' + encodeURIComponent(phoneRaw));
      let data = null;
      try { data = await res.json(); } catch { /* handled below */ }

      if (res.status === 404) return fail('Aucune commande trouvée avec ce numéro et ce téléphone. Vérifie le numéro (BLD-XXXXX) et réessaie.');
      if (!res.ok || !data?.ok || !data.order) throw new Error(data?.error || 'unavailable');
      render(data.order);
    } catch {
      const staticHost = /\.github\.io$/i.test(location.hostname);
      fail(staticHost
        ? 'Le suivi en ligne n’est disponible que sur la boutique officielle (pas la version démo).'
        : 'Impossible de charger le suivi. Vérifie ta connexion et réessaie.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'SUIVRE MA COMMANDE';
    }
  });
})();
