/* Booking History – Customer (US010), Admin lookup by User ID (US011) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('history');
  const esc = HMS.escapeHtml;

  function pastStays(data, userId) {
    const t = HMS.today();
    return data.reservations
      .filter(r => r.userId === userId &&
        (r.status === 'CheckedOut' || (r.status === 'CheckedIn' && r.checkOut < t)))
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
  }

  function render(userId, user) {
    const data = HMS.db();
    const list = pastStays(data, userId);
    const amount = r => r.paidAmount != null ? r.paidAmount : HMS.calcBill(r).total;
    const nights = list.reduce((n, r) => n + HMS.nightsBetween(r.checkIn, r.checkOut), 0);
    const spent = list.reduce((n, r) => n + amount(r), 0);

    document.getElementById('guest-info').innerHTML = user
      ? `<div class="alert alert-info">Showing booking history for <strong>${esc(user.name)}</strong> · User ID ${esc(user.userId)} · Customer ID ${esc(user.customerId)}</div>`
      : '';

    const tile = (label, value) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div></div>`;
    document.getElementById('summary').innerHTML =
      tile('Total stays', list.length) + tile('Nights stayed', nights) + tile('Total billed', HMS.money(spent));

    document.getElementById('history-rows').innerHTML = list.map(r => `
      <tr>
        <td><strong>${r.bookingId}</strong></td>
        <td>${HMS.formatDate(r.checkIn)}</td>
        <td>${HMS.formatDate(r.checkOut)}</td>
        <td>${esc(r.roomNumber) || '—'}</td>
        <td>${esc(r.roomType)}</td>
        <td class="num">${HMS.money(amount(r))}</td>
        <td>${HMS.formatDate(r.bookingDate)}</td>
      </tr>`).join('') || '<tr><td colspan="7" class="empty">No previous bookings found.</td></tr>';

    document.getElementById('results').hidden = false;
  }

  if (s.role === 'customer') {
    render(s.userId, null);
    return;
  }

  // Admin
  document.getElementById('history-sub').textContent = 'Enter a guest\'s User ID to see their booking history.';
  const form = document.getElementById('lookup-form');
  form.hidden = false;
  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    document.getElementById('results').hidden = true;
    const input = document.getElementById('lookupId');
    const id = input.value.trim();
    if (!id) { HMS.showError(input, 'Enter the guest\'s User ID.'); input.focus(); return; }
    if (id.length < 5) { HMS.showError(input, 'User ID must be at least 5 characters.'); input.focus(); return; }
    const user = HMS.findUser(HMS.db(), id);
    if (!user || user.role !== 'customer') { HMS.showError(input, 'No customer found with this User ID.'); input.focus(); return; }
    render(user.userId, user);
  });
});
