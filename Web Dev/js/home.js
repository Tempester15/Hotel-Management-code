/* Home page – Customer (US004), Admin (US005), checkout pop-up (US013) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('home');

  const data = HMS.db();
  const t = HMS.today();
  const esc = HMS.escapeHtml;
  const first = s.name.split(' ')[0];

  const stat = (label, value, sub) =>
    `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub || ''}</div></div>`;
  const link = (icon, title, text, href) =>
    `<a class="quick-link" href="${href}"><div class="ql-icon">${icon}</div><h3>${title}</h3><p>${text}</p></a>`;

  if (s.role === 'customer') {
    document.getElementById('hero-title').textContent = `Welcome, ${first}`;
    document.getElementById('hero-sub').textContent = 'Manage your reservations, bills and stay history.';

    const mine = data.reservations.filter(r => r.userId === s.userId);
    const upcoming = mine.filter(r => ['Pending', 'Approved'].includes(r.status) && r.checkOut >= t)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    const active = mine.find(r => r.status === 'CheckedIn');
    const due = HMS.billableReservation(data, s.userId);
    const past = mine.filter(r => r.status === 'CheckedOut');

    document.getElementById('stats').innerHTML =
      stat('Upcoming bookings', upcoming.length, upcoming[0] ? `Next: ${HMS.formatDate(upcoming[0].checkIn)}` : 'No upcoming stays') +
      stat('Current stay', active ? `Room ${esc(active.roomNumber)}` : '—', active ? `${esc(active.roomType)} · until ${HMS.formatDate(active.checkOut)}` : 'Not checked in') +
      stat('Amount due', due ? HMS.money(HMS.calcBill(due).total) : HMS.money(0), due ? `Booking ${due.bookingId}` : 'Nothing to pay') +
      stat('Past stays', past.length, 'Completed visits');

    document.getElementById('quick-links').innerHTML =
      link('🛏️', 'Reservation', 'Book a new stay', 'reservation.html') +
      link('🧾', 'Billing', 'View your bill and pay', 'billing.html') +
      link('🕘', 'History', 'Your previous bookings', 'history.html') +
      link('📅', 'Bookings', 'Your upcoming reservations', 'bookings.html') +
      link('💬', 'Contact Support', 'Get help, give feedback or raise a complaint', 'support.html');

    document.getElementById('activity-title').textContent = 'Upcoming bookings';
    document.getElementById('activity').innerHTML = `
      <table class="table">
        <thead><tr><th>Reservation ID</th><th>Check-in</th><th>Check-out</th><th>Room type</th><th>Room no.</th><th>Status</th></tr></thead>
        <tbody>${upcoming.slice(0, 5).map(r => `
          <tr><td>${r.bookingId}</td><td>${HMS.formatDate(r.checkIn)}</td><td>${HMS.formatDate(r.checkOut)}</td>
              <td>${esc(r.roomType)}</td><td>${esc(r.roomNumber) || '<span class="muted">To be assigned</span>'}</td><td>${HMS.statusBadge(r.status)}</td></tr>`).join('')
          || '<tr><td colspan="6" class="empty">No upcoming bookings. <a href="reservation.html">Make a reservation</a></td></tr>'}
        </tbody>
      </table>`;

    // Checkout pop-up (US013)
    const notice = HMS.getCheckoutNotice(s.userId);
    if (notice) {
      const modal = document.getElementById('checkout-modal');
      document.getElementById('checkout-ref').textContent = `Checkout complete for booking ${notice}.`;
      modal.hidden = false;
      const close = () => { modal.hidden = true; HMS.clearCheckoutNotice(s.userId); };
      document.getElementById('close-modal').addEventListener('click', close);
      modal.querySelectorAll('a').forEach(a => a.addEventListener('click', () => HMS.clearCheckoutNotice(s.userId)));
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) close(); });
      document.getElementById('close-modal').focus();
    }
  } else {
    document.getElementById('hero-title').textContent = `Welcome, ${first}`;
    document.getElementById('hero-sub').textContent = 'Today at the front office: approvals, check-ins, billing and room status.';

    const pending = data.reservations.filter(r => r.status === 'Pending');
    const checkedIn = data.reservations.filter(r => r.status === 'CheckedIn');
    const vacant = data.rooms.filter(rm => HMS.isRoomFree(data, rm.number, t, HMS.addDays(t, 1))).length;
    const customers = data.users.filter(u => u.role === 'customer').length;

    document.getElementById('stats').innerHTML =
      stat('Pending requests', pending.length, 'Awaiting approval') +
      stat('Guests checked in', checkedIn.length, 'Currently in house') +
      stat('Vacant rooms', `${vacant}/${data.rooms.length}`, 'For tonight') +
      stat('Registered customers', customers, 'Total accounts');

    document.getElementById('quick-links').innerHTML =
      link('✅', 'Reservation', 'Approve requests and check guests in', 'reservation.html') +
      link('🧾', 'Billing', 'Generate a guest invoice', 'billing.html') +
      link('🕘', 'History', 'Look up a guest\'s booking history', 'history.html') +
      link('🏨', 'Room Status', 'Vacant and booked rooms by floor', 'room-status.html') +
      link('📅', 'Bookings', 'All upcoming reservations', 'bookings.html') +
      link('💬', 'Support / Feedback', 'Complaints and guest feedback', 'support.html');

    document.getElementById('activity-title').textContent = 'Reservation requests awaiting approval';
    const actLink = document.getElementById('activity-link');
    actLink.href = 'reservation.html';
    actLink.textContent = 'Review requests';
    document.getElementById('activity').innerHTML = `
      <table class="table">
        <thead><tr><th>Booking ID</th><th>Guest</th><th>Check-in</th><th>Check-out</th><th>Room type</th><th>Requested on</th></tr></thead>
        <tbody>${pending.slice(0, 5).map(r => `
          <tr><td>${r.bookingId}</td><td>${esc(r.name)}</td><td>${HMS.formatDate(r.checkIn)}</td><td>${HMS.formatDate(r.checkOut)}</td>
              <td>${esc(r.roomType)}</td><td>${HMS.formatDate(r.bookingDate)}</td></tr>`).join('')
          || '<tr><td colspan="6" class="empty">No pending requests.</td></tr>'}
        </tbody>
      </table>`;
  }
});
