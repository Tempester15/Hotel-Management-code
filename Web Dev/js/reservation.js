/* Reservation page – Customer form (US006), Admin approval & check-in (US007) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('reservation');
  if (s.role === 'admin') initAdmin(s); else initCustomer(s);
});

/* ---------------- Customer ---------------- */
function initCustomer(s) {
  document.getElementById('customer-view').hidden = false;
  const form = document.getElementById('reserve-form');
  const f = form.elements;
  const t = HMS.today();
  const user = HMS.findUser(HMS.db(), s.userId);

  f.roomType.innerHTML = '<option value="">Select a room type</option>' +
    Object.entries(HMS.ROOM_TYPES).map(([type, rate]) =>
      `<option value="${type}">${type} – ${HMS.money(rate)}/night</option>`).join('');

  const prefill = () => {
    f.checkIn.min = t;
    f.checkOut.min = HMS.addDays(t, 1);
    f.guestName.value = user ? user.name : s.name;
    f.contact.value = user ? user.mobile : '';
  };
  prefill();

  f.contact.addEventListener('input', () => { f.contact.value = f.contact.value.replace(/\D/g, '').slice(0, 10); });
  f.checkIn.addEventListener('change', () => {
    if (f.checkIn.value) {
      f.checkOut.min = HMS.addDays(f.checkIn.value, 1);
      if (f.checkOut.value && f.checkOut.value <= f.checkIn.value) f.checkOut.value = HMS.addDays(f.checkIn.value, 1);
    }
  });

  const estimate = () => {
    const type = f.roomType.value;
    const valid = f.checkIn.value && f.checkOut.value && f.checkOut.value > f.checkIn.value;
    const nights = valid ? HMS.nightsBetween(f.checkIn.value, f.checkOut.value) : 0;
    const rate = HMS.ROOM_TYPES[type] || 0;
    const sub = rate * nights;
    const tax = sub * HMS.TAX_RATE;
    const set = (id, v) => { document.getElementById(id).textContent = v; };
    set('est-room', type || '—');
    set('est-rate', rate ? HMS.money(rate) : '—');
    set('est-nights', nights || '—');
    set('est-sub', sub ? HMS.money(sub) : '—');
    set('est-tax', sub ? HMS.money(tax) : '—');
    set('est-total', sub ? HMS.money(sub + tax) : '—');
  };
  ['change', 'input'].forEach(ev => form.addEventListener(ev, estimate));
  form.addEventListener('reset', () => { HMS.clearErrors(form); setTimeout(() => { prefill(); estimate(); }, 0); });

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    let ok = true;
    const fail = (input, msg) => { HMS.showError(input, msg); ok = false; };

    const ci = f.checkIn.value, co = f.checkOut.value;
    if (!ci) fail(f.checkIn, 'Select a check-in date.');
    else if (ci < t) fail(f.checkIn, 'Check-in date cannot be in the past.');
    if (!co) fail(f.checkOut, 'Select a check-out date.');
    else if (ci && co <= ci) fail(f.checkOut, 'Check-out must be after check-in.');
    else if (ci && HMS.nightsBetween(ci, co) > 30) fail(f.checkOut, 'A single reservation can be at most 30 nights.');

    const guests = f.guests.value.trim();
    if (!guests) fail(f.guests, 'Enter the number of guests.');
    else if (!HMS.RE.integer.test(guests)) fail(f.guests, 'Number of guests must be a whole number.');
    else if (+guests < 1 || +guests > 6) fail(f.guests, 'Number of guests must be between 1 and 6.');

    if (!f.roomType.value) fail(f.roomType, 'Choose a room preference.');

    const name = f.guestName.value.trim();
    if (!name) fail(f.guestName, 'Name is required.');
    else if (!HMS.RE.personName.test(name)) fail(f.guestName, 'Name may contain only letters and spaces.');

    const contact = f.contact.value.trim();
    if (!contact) fail(f.contact, 'Contact number is required.');
    else if (!HMS.RE.mobile.test(contact)) fail(f.contact, 'Contact number must be exactly 10 digits.');

    if (!ok) { HMS.focusFirstError(form); return; }

    const data = HMS.db();
    if (HMS.freeRooms(data, f.roomType.value, ci, co).length === 0) {
      fail(f.roomType, `No ${f.roomType.value} rooms are available for these dates. Try another room type or different dates.`);
      HMS.focusFirstError(form);
      return;
    }

    const bookingId = HMS.uniqueId('BK', 6, id => data.reservations.some(r => r.bookingId === id));
    const r = {
      bookingId, userId: s.userId, name, contact, guests: Number(guests),
      checkIn: ci, checkOut: co, roomType: f.roomType.value, roomNumber: null,
      status: 'Pending', bookingDate: HMS.today(), requests: f.requests.value.trim(),
      services: [], paid: false, invoiceNo: null, transactionId: null
    };
    data.reservations.push(r);
    HMS.save(data);

    const b = HMS.calcBill(r);
    document.getElementById('success-id').textContent = bookingId;
    document.getElementById('success-details').innerHTML = `
      <dt>Guest</dt><dd>${HMS.escapeHtml(name)}</dd>
      <dt>Room</dt><dd>${HMS.escapeHtml(r.roomType)}</dd>
      <dt>Check-in</dt><dd>${HMS.formatDate(ci)}</dd>
      <dt>Check-out</dt><dd>${HMS.formatDate(co)} (${b.nights} night${b.nights > 1 ? 's' : ''})</dd>
      <dt>Guests</dt><dd>${r.guests}</dd>
      <dt>Estimated total</dt><dd>${HMS.money(b.total)}</dd>
      <dt>Status</dt><dd>${HMS.statusBadge('Pending')}</dd>`;
    document.getElementById('reserve-layout').hidden = true;
    document.getElementById('reserve-success').hidden = false;
    window.scrollTo(0, 0);
  });

  document.getElementById('new-reservation').addEventListener('click', () => {
    form.reset();
    document.getElementById('reserve-success').hidden = true;
    document.getElementById('reserve-layout').hidden = false;
  });
  estimate();
}

/* ---------------- Admin ---------------- */
function initAdmin() {
  document.getElementById('admin-view').hidden = false;
  const filter = document.getElementById('status-filter');
  const tbody = document.getElementById('admin-rows');
  const msg = document.getElementById('admin-msg');
  const esc = HMS.escapeHtml;

  const flash = (text, type) => {
    msg.innerHTML = `<div class="alert alert-${type}">${text}</div>`;
  };

  function render() {
    const data = HMS.db();
    const pending = data.reservations.filter(r => r.status === 'Pending').length;
    document.getElementById('admin-notice').innerHTML = pending
      ? `<div class="alert alert-warn">🔔 You have <strong>${pending}</strong> new reservation request${pending > 1 ? 's' : ''} waiting for approval.</div>`
      : '<div class="alert alert-info">All reservation requests have been handled.</div>';

    const list = data.reservations
      .filter(r => filter.value === 'All' || r.status === filter.value)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

    tbody.innerHTML = list.map(r => {
      const nights = HMS.nightsBetween(r.checkIn, r.checkOut);
      let action = '<span class="muted">—</span>';
      if (r.status === 'Pending') {
        action = `<div class="cell-actions">
            <select aria-label="Decision for ${r.bookingId}" data-decision="${r.bookingId}">
              <option value="">Select…</option><option value="Approve">Approve</option><option value="Reject">Reject</option>
            </select>
            <button type="button" class="btn btn-sm" data-act="decide" data-id="${r.bookingId}">Submit</button></div>`;
      } else if (r.status === 'Approved') {
        action = `<button type="button" class="btn btn-sm btn-success" data-act="checkin" data-id="${r.bookingId}">Check In</button>`;
      }
      return `<tr>
        <td><strong>${r.bookingId}</strong><br><small class="muted">Requested ${HMS.formatDate(r.bookingDate)}</small></td>
        <td>${esc(r.name)}<br><small class="muted">ID ${esc(r.userId)} · ${esc(r.contact)}</small></td>
        <td>${HMS.formatDate(r.checkIn)} → ${HMS.formatDate(r.checkOut)}<br><small class="muted">${nights} night${nights > 1 ? 's' : ''} · ${r.guests} guest${r.guests > 1 ? 's' : ''}</small></td>
        <td>${esc(r.roomType)}</td>
        <td>${esc(r.roomNumber) || '<span class="muted">—</span>'}</td>
        <td>${HMS.statusBadge(r.status)}</td>
        <td>${action}</td></tr>`;
    }).join('') || '<tr><td colspan="7" class="empty">No reservations in this view.</td></tr>';

    const inHouse = data.reservations.filter(r => r.status === 'CheckedIn');
    document.getElementById('checkedin-rows').innerHTML = inHouse.map(r => `
      <tr><td>${r.bookingId}</td><td>${esc(r.name)}</td><td>${esc(r.userId)}</td><td><strong>${esc(r.roomNumber)}</strong></td>
          <td>${esc(r.roomType)}</td><td>${HMS.formatDate(r.checkIn)}</td><td>${HMS.formatDate(r.checkOut)}</td></tr>`).join('')
      || '<tr><td colspan="7" class="empty">No guests are checked in.</td></tr>';

    HMS.renderHeader('reservation'); // refresh the pending badge
  }

  tbody.addEventListener('click', e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const data = HMS.db();
    const r = data.reservations.find(x => x.bookingId === btn.dataset.id);
    if (!r) return;

    if (btn.dataset.act === 'decide') {
      const decision = tbody.querySelector(`select[data-decision="${r.bookingId}"]`).value;
      if (!decision) { flash(`Select Approve or Reject for ${r.bookingId} first.`, 'danger'); return; }
      if (decision === 'Approve') {
        const free = HMS.freeRooms(data, r.roomType, r.checkIn, r.checkOut, r.bookingId);
        if (!free.length) { flash(`Cannot approve ${r.bookingId}: no ${esc(r.roomType)} room is free for those dates.`, 'danger'); return; }
        r.status = 'Approved';
        r.roomNumber = free[0].number;
        flash(`Reservation ${r.bookingId} approved. Room ${r.roomNumber} assigned to ${esc(r.name)}.`, 'success');
      } else {
        r.status = 'Rejected';
        r.roomNumber = null;
        flash(`Reservation ${r.bookingId} rejected.`, 'info');
      }
    } else if (btn.dataset.act === 'checkin') {
      r.status = 'CheckedIn';
      flash(`${esc(r.name)} checked in to room ${r.roomNumber} (${esc(r.roomType)}).`, 'success');
    }
    HMS.save(data);
    render();
  });

  filter.addEventListener('change', () => { msg.innerHTML = ''; render(); });
  render();
}
