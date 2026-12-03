/* =========================================================
   Grand Azure Hotel – shared helpers
   Storage (localStorage "database"), session, header/nav,
   validation helpers and billing calculations.
   ========================================================= */
const HMS = (function () {
  const DB_KEY = 'hms_db_v1';
  const SESSION_KEY = 'hms_session';
  const NOTICE_PREFIX = 'hms_checkout_notice_';
  const TAX_RATE = 0.12; // GST

  const ROOM_TYPES = {
    'Standard': 2500,
    'Deluxe': 4000,
    'Family Room': 5000,
    'Suite': 6500
  };

  const SERVICES = ['Room Service', 'Laundry', 'Spa', 'Mini Bar', 'Restaurant', 'Airport Transfer'];

  /* ---------- Regular expressions used across forms ---------- */
  const RE = {
    userId: /^[A-Za-z0-9_.]{5,20}$/,
    password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9\s]).{8,30}$/,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
    mobile: /^\d{10}$/,
    personName: /^[A-Za-z][A-Za-z .'-]*$/,
    integer: /^\d+$/,
    customerId13: /^\d{13}$/
  };

  /* ---------- Date & format helpers ---------- */
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => toISO(new Date());
  const addDays = (iso, n) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return toISO(d); };
  const nightsBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
  const formatDate = iso => iso
    ? parseDate(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
  const money = n => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function randomDigits(len) {
    let s = String(Math.floor(Math.random() * 9) + 1);
    while (s.length < len) s += Math.floor(Math.random() * 10);
    return s;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- Seed data (first run only) ---------- */
  function buildRooms() {
    const rooms = [];
    const layout = {
      1: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard'],
      2: ['Deluxe', 'Deluxe', 'Deluxe', 'Deluxe', 'Family Room', 'Family Room'],
      3: ['Suite', 'Suite', 'Suite', 'Family Room', 'Deluxe', 'Deluxe']
    };
    Object.keys(layout).forEach(floor => {
      layout[floor].forEach((type, i) => {
        rooms.push({ number: `${floor}0${i + 1}`, floor: Number(floor), type, price: ROOM_TYPES[type] });
      });
    });
    return rooms;
  }

  function seed() {
    const t = today();
    const demoId = '4820193746251';
    const res = (o) => Object.assign({
      userId: demoId, name: 'Asha Verma', contact: '9876543210', guests: 2,
      services: [], paid: false, invoiceNo: null, transactionId: null
    }, o);

    return {
      users: [
        {
          userId: '1000000000001', customerId: 'admin', password: 'Admin@123', role: 'admin',
          name: 'Hotel Administrator', email: 'admin@grandazure.example', countryCode: '+91',
          mobile: '9000000001', address: 'Front Office, Grand Azure Hotel', createdAt: addDays(t, -365)
        },
        {
          userId: demoId, customerId: 'guest01', password: 'Guest@123', role: 'customer',
          name: 'Asha Verma', email: 'asha.verma@example.com', countryCode: '+91',
          mobile: '9876543210', address: '12 Lake View Road, Bengaluru 560001', createdAt: addDays(t, -90)
        }
      ],
      rooms: buildRooms(),
      reservations: [
        res({ bookingId: 'BK104512', checkIn: addDays(t, -42), checkOut: addDays(t, -39), roomType: 'Deluxe',
              roomNumber: '203', status: 'CheckedOut', bookingDate: addDays(t, -55),
              services: [{ name: 'Restaurant', amount: 1850 }], paid: true, paidAmount: 15512,
              invoiceNo: 'INV310045', transactionId: 'TXN88120456', paymentMode: 'Credit', paidOn: addDays(t, -39) }),
        res({ bookingId: 'BK118830', checkIn: addDays(t, -16), checkOut: addDays(t, -14), roomType: 'Standard',
              roomNumber: '104', status: 'CheckedOut', bookingDate: addDays(t, -21), paid: true, paidAmount: 5600,
              invoiceNo: 'INV310188', transactionId: 'TXN88771203', paymentMode: 'Debit', paidOn: addDays(t, -14) }),
        res({ bookingId: 'BK120077', checkIn: addDays(t, -2), checkOut: addDays(t, 1), roomType: 'Suite',
              roomNumber: '301', status: 'CheckedIn', bookingDate: addDays(t, -9),
              services: [{ name: 'Room Service', amount: 1200 }, { name: 'Laundry', amount: 450 }] }),
        res({ bookingId: 'BK121940', checkIn: addDays(t, 10), checkOut: addDays(t, 13), roomType: 'Deluxe',
              roomNumber: '204', status: 'Approved', bookingDate: addDays(t, -3) }),
        res({ bookingId: 'BK122315', checkIn: addDays(t, 25), checkOut: addDays(t, 27), roomType: 'Family Room',
              roomNumber: null, status: 'Pending', bookingDate: t, guests: 4 })
      ],
      feedback: [],
      complaints: []
    };
  }

  /* ---------- "Database" ---------- */
  function db() {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      try { return JSON.parse(raw); } catch (e) { /* fall through and reseed */ }
    }
    const fresh = seed();
    save(fresh);
    return fresh;
  }
  function save(data) { localStorage.setItem(DB_KEY, JSON.stringify(data)); }

  function findUser(data, id) {
    if (!id) return null;
    const key = String(id).trim().toLowerCase();
    return data.users.find(u => u.userId === key || u.customerId.toLowerCase() === key) || null;
  }

  function uniqueId(prefix, len, exists) {
    let id;
    do { id = prefix + randomDigits(len); } while (exists(id));
    return id;
  }

  /* ---------- Session ---------- */
  function startSession(user) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      userId: user.userId, customerId: user.customerId, name: user.name, role: user.role
    }));
  }
  function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
  }
  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    window.location.href = '../index.html';
  }
  /** Redirects to login if signed out, or home if the role is not allowed. */
  function requireAuth(role) {
    const s = getSession();
    if (!s) { window.location.replace('login.html'); return null; }
    if (role && s.role !== role) { window.location.replace('home.html'); return null; }
    return s;
  }

  /* ---------- Header / navigation ---------- */
  const NAV = {
    customer: [
      ['home', 'Home', 'home.html'],
      ['reservation', 'Reservation', 'reservation.html'],
      ['billing', 'Billing', 'billing.html'],
      ['history', 'History', 'history.html'],
      ['bookings', 'Bookings', 'bookings.html'],
      ['support', 'Contact Support', 'support.html']
    ],
    admin: [
      ['home', 'Home', 'home.html'],
      ['reservation', 'Reservation', 'reservation.html'],
      ['billing', 'Billing', 'billing.html'],
      ['history', 'History', 'history.html'],
      ['roomstatus', 'Room Status', 'room-status.html'],
      ['bookings', 'Bookings', 'bookings.html'],
      ['support', 'Support / Feedback', 'support.html']
    ]
  };

  function renderHeader(active) {
    const s = getSession();
    const el = document.getElementById('app-header');
    if (!s || !el) return;
    const data = db();
    const pending = data.reservations.filter(r => r.status === 'Pending').length;

    const links = NAV[s.role].map(([key, label, href]) => {
      const badge = (s.role === 'admin' && key === 'reservation' && pending)
        ? `<span class="nav-badge" title="${pending} reservation request(s) awaiting approval">${pending}</span>` : '';
      return `<a href="${href}" class="${key === active ? 'active' : ''}"${key === active ? ' aria-current="page"' : ''}>${label}${badge}</a>`;
    }).join('');

    el.className = 'topbar';
    el.innerHTML = `
      <div class="topbar-inner">
        <a class="brand" href="home.html">
          <span class="brand-mark">GA</span>
          <span class="brand-text">Grand Azure<small>${s.role === 'admin' ? 'Admin Console' : 'Guest Portal'}</small></span>
        </a>
        <button class="nav-toggle" type="button" aria-label="Toggle menu" aria-expanded="false">&#9776;</button>
        <nav class="main-nav" aria-label="Main">${links}</nav>
        <div class="user-area">
          <span class="welcome">Welcome, <strong>${escapeHtml(s.name)}</strong></span>
          <span class="role-chip">${s.role}</span>
          <button type="button" class="btn btn-logout" id="logout-btn">Logout</button>
        </div>
      </div>`;

    el.querySelector('#logout-btn').addEventListener('click', logout);
    const toggle = el.querySelector('.nav-toggle');
    toggle.addEventListener('click', () => {
      const open = el.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.body.classList.add('ready');
  }

  /* ---------- Form validation helpers ---------- */
  function showError(input, msg) {
    const field = input.closest('.field');
    if (!field) return;
    field.classList.add('invalid');
    const err = field.querySelector('.error');
    if (err) err.textContent = msg;
    input.setAttribute('aria-invalid', 'true');
  }
  function clearErrors(scope) {
    scope.querySelectorAll('.field.invalid').forEach(f => {
      f.classList.remove('invalid');
      const err = f.querySelector('.error');
      if (err) err.textContent = '';
    });
    scope.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  }
  function focusFirstError(scope) {
    const first = scope.querySelector('.field.invalid input, .field.invalid select, .field.invalid textarea');
    if (first) first.focus();
  }

  /* ---------- Rooms & billing ---------- */
  function isRoomFree(data, roomNumber, from, to, ignoreBookingId) {
    return !data.reservations.some(r =>
      r.roomNumber === roomNumber &&
      r.bookingId !== ignoreBookingId &&
      (r.status === 'Approved' || r.status === 'CheckedIn') &&
      r.checkIn < to && from < r.checkOut);
  }
  function freeRooms(data, type, from, to, ignoreBookingId) {
    return data.rooms.filter(rm => rm.type === type && isRoomFree(data, rm.number, from, to, ignoreBookingId));
  }

  function calcBill(r) {
    const rate = ROOM_TYPES[r.roomType] || 0;
    const nights = Math.max(1, nightsBetween(r.checkIn, r.checkOut));
    const room = rate * nights;
    const services = (r.services || []).reduce((sum, s) => sum + Number(s.amount), 0);
    const subtotal = room + services;
    const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
    return { rate, nights, room, services, subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 };
  }

  /** The reservation a customer currently owes money on (checked in, unpaid). */
  function billableReservation(data, userId) {
    const t = today();
    const mine = data.reservations
      .filter(r => r.userId === userId && !r.paid)
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
    return mine.find(r => r.status === 'CheckedIn') ||
           mine.find(r => r.status === 'Approved' && r.checkIn <= t) || null;
  }

  /** Itemised bill table used by billing, invoice and payment pages. */
  function billTableHtml(r) {
    const b = calcBill(r);
    const serviceRows = (r.services || []).map(s =>
      `<tr><td>${escapeHtml(s.name)}</td><td class="num">1</td><td class="num">${money(s.amount)}</td><td class="num">${money(s.amount)}</td></tr>`
    ).join('');
    return `
      <table class="table bill-table">
        <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>
          <tr><td>Room charges – ${escapeHtml(r.roomType)}${r.roomNumber ? ' (Room ' + escapeHtml(r.roomNumber) + ')' : ''}<br>
              <small class="muted">${formatDate(r.checkIn)} → ${formatDate(r.checkOut)}</small></td>
              <td class="num">${b.nights} night${b.nights > 1 ? 's' : ''}</td><td class="num">${money(b.rate)}</td><td class="num">${money(b.room)}</td></tr>
          ${serviceRows || '<tr><td colspan="4" class="muted">No additional services used</td></tr>'}
        </tbody>
        <tfoot>
          <tr><td colspan="3">Subtotal</td><td class="num">${money(b.subtotal)}</td></tr>
          <tr><td colspan="3">GST (${TAX_RATE * 100}%)</td><td class="num">${money(b.tax)}</td></tr>
          <tr class="grand"><td colspan="3">Total payable</td><td class="num">${money(b.total)}</td></tr>
        </tfoot>
      </table>`;
  }

  function statusBadge(status) {
    const labels = { CheckedIn: 'Checked in', CheckedOut: 'Checked out' };
    return `<span class="badge badge-${status.toLowerCase()}">${labels[status] || status}</span>`;
  }

  /* ---------- Checkout notification flag ---------- */
  const setCheckoutNotice = (userId, bookingId) => localStorage.setItem(NOTICE_PREFIX + userId, bookingId);
  const getCheckoutNotice = userId => localStorage.getItem(NOTICE_PREFIX + userId);
  const clearCheckoutNotice = userId => localStorage.removeItem(NOTICE_PREFIX + userId);

  return {
    ROOM_TYPES, SERVICES, TAX_RATE, RE,
    today, addDays, nightsBetween, formatDate, money, randomDigits, escapeHtml,
    db, save, findUser, uniqueId,
    startSession, getSession, logout, requireAuth, renderHeader,
    showError, clearErrors, focusFirstError,
    isRoomFree, freeRooms, calcBill, billableReservation, billTableHtml, statusBadge,
    setCheckoutNotice, getCheckoutNotice, clearCheckoutNotice
  };
})();
