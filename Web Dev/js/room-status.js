/* Room Status page (US012) – admin only */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth('admin');
  if (!s) return;
  HMS.renderHeader('roomstatus');
  const esc = HMS.escapeHtml;

  const form = document.getElementById('status-form');
  const input = document.getElementById('customerId');
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 13); });

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    document.getElementById('status-result').hidden = true;
    const id = input.value.trim();
    if (!id) { HMS.showError(input, 'Customer ID is required.'); input.focus(); return; }
    if (!HMS.RE.customerId13.test(id)) { HMS.showError(input, 'Customer ID must be a 13-digit number.'); input.focus(); return; }
    const data = HMS.db();
    const user = data.users.find(u => u.userId === id);
    if (!user) { HMS.showError(input, 'No customer found with this Customer ID.'); input.focus(); return; }
    render(data, user);
  });

  function render(data, user) {
    const t = HMS.today();
    const tomorrow = HMS.addDays(t, 1);
    const occupant = num => data.reservations.find(r =>
      r.roomNumber === num && ['Approved', 'CheckedIn'].includes(r.status) && r.checkIn < tomorrow && t < r.checkOut);

    const guestRooms = data.reservations
      .filter(r => r.userId === user.userId && ['Approved', 'CheckedIn'].includes(r.status) && r.checkOut >= t && r.roomNumber)
      .map(r => r.roomNumber);

    document.getElementById('customer-strip').innerHTML = `
      <div class="alert alert-info">Customer <strong>${esc(user.name)}</strong> (${esc(user.userId)})
      ${guestRooms.length ? ` · Assigned room${guestRooms.length > 1 ? 's' : ''}: <strong>${guestRooms.map(esc).join(', ')}</strong> (highlighted below)` : ' · No room currently assigned'}</div>`;

    const booked = data.rooms.filter(rm => occupant(rm.number)).length;
    const tile = (label, value, sub) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
    document.getElementById('room-summary').innerHTML =
      tile('Total rooms', data.rooms.length, `${new Set(data.rooms.map(r => r.floor)).size} floors`) +
      tile('Vacant', data.rooms.length - booked, 'Available tonight') +
      tile('Booked', booked, 'Occupied or reserved tonight') +
      tile('Occupancy', Math.round(booked / data.rooms.length * 100) + '%', HMS.formatDate(t));

    const floors = [...new Set(data.rooms.map(r => r.floor))].sort();
    document.getElementById('floors').innerHTML = floors.map(fl => {
      const rooms = data.rooms.filter(r => r.floor === fl);
      const vacant = rooms.filter(r => !occupant(r.number)).length;
      return `
        <h3 class="floor-title">Floor ${fl} <small class="muted">${vacant} of ${rooms.length} vacant</small></h3>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Room no.</th><th>Room type</th><th>Availability</th><th>Guest / until</th><th class="num">Price / night</th></tr></thead>
          <tbody>${rooms.map(rm => {
            const occ = occupant(rm.number);
            return `<tr class="${guestRooms.includes(rm.number) ? 'highlight' : ''}">
              <td><strong>${rm.number}</strong></td>
              <td>${esc(rm.type)}</td>
              <td class="${occ ? 'room-booked' : 'room-vacant'}">${occ ? 'Booked' : 'Vacant'}</td>
              <td>${occ ? `${esc(occ.name)} · until ${HMS.formatDate(occ.checkOut)}` : '<span class="muted">—</span>'}</td>
              <td class="num">${HMS.money(rm.price)}</td></tr>`;
          }).join('')}</tbody>
        </table></div>`;
    }).join('');

    // Price by number of rooms
    document.getElementById('price-rows').innerHTML = Object.entries(HMS.ROOM_TYPES).map(([type, rate]) => {
      const vacant = data.rooms.filter(rm => rm.type === type && !occupant(rm.number)).length;
      return `<tr><td>${type}</td><td class="num">${vacant}</td>${[1, 2, 3, 4].map(n =>
        `<td class="num">${HMS.money(rate * n)}</td>`).join('')}</tr>`;
    }).join('');

    const calcType = document.getElementById('calc-type');
    calcType.innerHTML = Object.keys(HMS.ROOM_TYPES).map(x => `<option>${x}</option>`).join('');
    const calcForm = document.getElementById('calc-form');
    const calc = () => {
      HMS.clearErrors(calcForm);
      const roomsIn = document.getElementById('calc-rooms');
      const nightsIn = document.getElementById('calc-nights');
      const out = document.getElementById('calc-result');
      let ok = true;
      if (!HMS.RE.integer.test(roomsIn.value) || +roomsIn.value < 1 || +roomsIn.value > 10) { HMS.showError(roomsIn, 'Enter 1–10 rooms.'); ok = false; }
      if (!HMS.RE.integer.test(nightsIn.value) || +nightsIn.value < 1 || +nightsIn.value > 30) { HMS.showError(nightsIn, 'Enter 1–30 nights.'); ok = false; }
      if (!ok) { out.textContent = 'Fix the highlighted values to see the price.'; return; }
      const rate = HMS.ROOM_TYPES[calcType.value];
      const sub = rate * roomsIn.value * nightsIn.value;
      const vacant = data.rooms.filter(rm => rm.type === calcType.value && !occupant(rm.number)).length;
      out.innerHTML = `${roomsIn.value} × ${calcType.value} × ${nightsIn.value} night(s) = <strong>${HMS.money(sub)}</strong>
        + GST ${HMS.money(sub * HMS.TAX_RATE)} = <strong>${HMS.money(sub * (1 + HMS.TAX_RATE))}</strong>
        ${+roomsIn.value > vacant ? `<br><span style="color:var(--danger)">Only ${vacant} ${calcType.value} room(s) are vacant tonight.</span>` : ''}`;
    };
    calcForm.oninput = calc;
    calcForm.onchange = calc;
    calcForm.onsubmit = e => e.preventDefault();
    calc();

    document.getElementById('status-result').hidden = false;
  }
});
