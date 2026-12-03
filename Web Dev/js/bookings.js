/* Bookings page – upcoming reservations (US015) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('bookings');
  const esc = HMS.escapeHtml;
  const t = HMS.today();
  const isAdmin = s.role === 'admin';

  const upcoming = HMS.db().reservations
    .filter(r => (isAdmin || r.userId === s.userId) &&
      ['Pending', 'Approved', 'CheckedIn'].includes(r.status) && r.checkOut >= t)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

  if (isAdmin) {
    document.getElementById('bookings-sub').textContent = 'Upcoming and current reservations for all guests.';
    document.getElementById('new-btn').textContent = 'Manage reservations';
  }

  document.getElementById('bookings-head').innerHTML = `<tr>
    <th>Reservation ID</th>${isAdmin ? '<th>Guest</th>' : ''}<th>Check-in date</th><th>Check-out date</th>
    <th>Room number</th><th>Room type</th><th>Status</th></tr>`;

  document.getElementById('bookings-rows').innerHTML = upcoming.map(r => `
    <tr>
      <td><strong>${r.bookingId}</strong></td>
      ${isAdmin ? `<td>${esc(r.name)}<br><small class="muted">${esc(r.userId)}</small></td>` : ''}
      <td>${HMS.formatDate(r.checkIn)}</td>
      <td>${HMS.formatDate(r.checkOut)}</td>
      <td>${esc(r.roomNumber) || '<span class="muted">To be assigned</span>'}</td>
      <td>${esc(r.roomType)}</td>
      <td>${HMS.statusBadge(r.status)}</td>
    </tr>`).join('') ||
    `<tr><td colspan="${isAdmin ? 7 : 6}" class="empty">No upcoming bookings.${isAdmin ? '' : ' <a href="reservation.html">Make a reservation</a>'}</td></tr>`;
});
