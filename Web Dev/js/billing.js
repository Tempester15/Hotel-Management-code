/* Billing page – Customer bill (US008), Admin invoice generation (US009) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('billing');
  if (s.role === 'admin') initAdmin(); else initCustomer(s);
});

const esc = HMS.escapeHtml;

/* ---------------- Customer ---------------- */
function initCustomer(s) {
  document.getElementById('customer-view').hidden = false;
  const box = document.getElementById('customer-bill');
  const data = HMS.db();
  const r = HMS.billableReservation(data, s.userId);

  if (!r) {
    const lastPaid = data.reservations
      .filter(x => x.userId === s.userId && x.paid)
      .sort((a, b) => (b.paidOn || '').localeCompare(a.paidOn || ''))[0];
    box.innerHTML = `
      <div class="card success-panel">
        <h2>No outstanding bill</h2>
        <p class="muted">You don't have an active stay to check out from.${lastPaid ? ` Your last bill (${lastPaid.bookingId}) was paid on ${HMS.formatDate(lastPaid.paidOn)}.` : ''}</p>
        <div class="actions" style="justify-content:center">
          <a class="btn btn-outline" href="history.html">View previous bookings</a>
          <a class="btn btn-gold" href="reservation.html">Make a reservation</a>
        </div>
      </div>`;
    return;
  }

  const b = HMS.calcBill(r);
  box.innerHTML = `
    <div class="grid-aside">
      <section class="card">
        <div class="card-head">
          <h2>Bill breakdown</h2>
          ${HMS.statusBadge(r.status)}
        </div>
        <div class="table-wrap">${HMS.billTableHtml(r)}</div>
      </section>
      <aside class="card">
        <h2>Stay summary</h2>
        <dl class="detail-list" style="margin:0 0 18px; max-width:none">
          <dt>Reservation ID</dt><dd>${r.bookingId}</dd>
          <dt>Guest</dt><dd>${esc(r.name)}</dd>
          <dt>Room</dt><dd>${esc(r.roomNumber) || '—'} · ${esc(r.roomType)}</dd>
          <dt>Check-in</dt><dd>${HMS.formatDate(r.checkIn)}</dd>
          <dt>Check-out</dt><dd>${HMS.formatDate(r.checkOut)}</dd>
          <dt>Nights</dt><dd>${b.nights}</dd>
        </dl>
        <div class="stat" style="box-shadow:none; background:var(--gold-soft); border-color:#ecd98f">
          <div class="label">Total payable</div>
          <div class="value">${HMS.money(b.total)}</div>
        </div>
        <a class="btn btn-gold btn-block" style="margin-top:16px" href="pay-bill.html?booking=${encodeURIComponent(r.bookingId)}">Pay Bill &amp; Check Out</a>
        <a class="btn btn-ghost btn-block" style="margin-top:8px" href="home.html">Back to Home</a>
      </aside>
    </div>`;
}

/* ---------------- Admin ---------------- */
function initAdmin() {
  document.getElementById('admin-view').hidden = false;
  const form = document.getElementById('lookup-form');
  const out = document.getElementById('admin-invoice');
  let currentUser = null;
  let currentBooking = null;

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    const input = form.elements.lookupId;
    const id = input.value.trim();
    out.innerHTML = '';
    if (!id) { HMS.showError(input, 'Enter the guest\'s User ID.'); input.focus(); return; }
    if (id.length < 5) { HMS.showError(input, 'User ID must be at least 5 characters.'); input.focus(); return; }

    const data = HMS.db();
    const user = HMS.findUser(data, id);
    if (!user || user.role !== 'customer') { HMS.showError(input, 'No customer found with this User ID.'); input.focus(); return; }

    const list = data.reservations.filter(r => r.userId === user.userId && !['Pending', 'Rejected'].includes(r.status));
    if (!list.length) {
      out.innerHTML = `<div class="alert alert-info">${esc(user.name)} has no approved or completed stays to invoice.</div>`;
      return;
    }
    currentUser = user;
    const billable = HMS.billableReservation(data, user.userId);
    currentBooking = (billable || list.sort((a, b) => b.checkIn.localeCompare(a.checkIn))[0]).bookingId;
    renderInvoice();
  });

  function renderInvoice(message) {
    const data = HMS.db();
    const user = currentUser;
    const list = data.reservations
      .filter(r => r.userId === user.userId && !['Pending', 'Rejected'].includes(r.status))
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
    const r = list.find(x => x.bookingId === currentBooking);
    const locked = r.paid || !!r.invoiceNo;

    out.innerHTML = `
      ${message || ''}
      <section class="card no-print">
        <div class="inline-form">
          <div class="field">
            <label for="booking-select">Reservation</label>
            <select id="booking-select">${list.map(x =>
              `<option value="${x.bookingId}" ${x.bookingId === r.bookingId ? 'selected' : ''}>${x.bookingId} · ${HMS.formatDate(x.checkIn)} – ${HMS.formatDate(x.checkOut)} · ${x.paid ? 'Paid' : x.status}</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <section class="card" id="invoice">
        <div class="card-head">
          <div>
            <h2 style="font-family:var(--font-display); font-size:1.5rem">Grand Azure Hotel – Invoice</h2>
            <small class="muted">${r.invoiceNo ? `Invoice No. <strong>${r.invoiceNo}</strong> · ` : 'Draft · '}Generated ${HMS.formatDate(r.invoiceDate || HMS.today())}</small>
          </div>
          ${r.paid ? '<span class="badge badge-checkedin">Paid</span>' : r.invoiceNo ? '<span class="badge badge-approved">Invoice issued</span>' : '<span class="badge badge-pending">Draft</span>'}
        </div>
        <div class="grid-2" style="margin-bottom:18px">
          <dl class="detail-list" style="margin:0; max-width:none">
            <dt>Reservation ID</dt><dd>${r.bookingId}</dd>
            <dt>Room</dt><dd>${esc(r.roomNumber) || '—'} · ${esc(r.roomType)}</dd>
            <dt>Stay</dt><dd>${HMS.formatDate(r.checkIn)} → ${HMS.formatDate(r.checkOut)}</dd>
            <dt>Status</dt><dd>${HMS.statusBadge(r.status)}</dd>
          </dl>
          <dl class="detail-list" style="margin:0; max-width:none">
            <dt>Guest</dt><dd>${esc(user.name)}</dd>
            <dt>User ID</dt><dd>${esc(user.userId)}</dd>
            <dt>Contact</dt><dd>${esc(user.countryCode)} ${esc(user.mobile)} · ${esc(user.email)}</dd>
            <dt>Address</dt><dd>${esc(user.address)}</dd>
          </dl>
        </div>
        <div class="table-wrap">${HMS.billTableHtml(r)}</div>
        ${r.paid ? `<p class="muted" style="margin-top:12px">Paid on ${HMS.formatDate(r.paidOn)} by ${esc(r.paymentMode)} card · Transaction ${esc(r.transactionId)}</p>` : ''}

        ${locked ? '' : `
        <form class="no-print" id="service-form" novalidate style="margin-top:20px; border-top:1px solid var(--border); padding-top:16px">
          <h3>Add a service charge</h3>
          <div class="inline-form">
            <div class="field">
              <label for="svc-name">Service</label>
              <select id="svc-name"><option value="">Select service</option>${HMS.SERVICES.map(x => `<option>${x}</option>`).join('')}</select>
              <small class="error"></small>
            </div>
            <div class="field">
              <label for="svc-amount">Amount (₹)</label>
              <input type="number" id="svc-amount" min="1" step="1" inputmode="numeric">
              <small class="error"></small>
            </div>
            <button type="submit" class="btn btn-outline">Add charge</button>
          </div>
        </form>`}

        <div class="actions">
          ${locked ? '' : '<button type="button" class="btn btn-gold" id="finalize">Finalize &amp; Generate Invoice</button>'}
          ${r.invoiceNo ? '<button type="button" class="btn btn-outline" id="print">Print invoice</button>' : ''}
        </div>
      </section>`;

    out.querySelector('#booking-select').addEventListener('change', e => { currentBooking = e.target.value; renderInvoice(); });

    const svcForm = out.querySelector('#service-form');
    if (svcForm) {
      svcForm.addEventListener('submit', e => {
        e.preventDefault();
        HMS.clearErrors(svcForm);
        const name = svcForm.querySelector('#svc-name');
        const amount = svcForm.querySelector('#svc-amount');
        let ok = true;
        if (!name.value) { HMS.showError(name, 'Choose a service.'); ok = false; }
        if (!HMS.RE.integer.test(amount.value) || +amount.value < 1) { HMS.showError(amount, 'Enter a whole amount of at least ₹1.'); ok = false; }
        if (!ok) return;
        const d = HMS.db();
        const target = d.reservations.find(x => x.bookingId === currentBooking);
        target.services = target.services || [];
        target.services.push({ name: name.value, amount: Number(amount.value) });
        HMS.save(d);
        renderInvoice(`<div class="alert alert-success no-print">${esc(name.value)} charge of ${HMS.money(amount.value)} added.</div>`);
      });
    }

    const fin = out.querySelector('#finalize');
    if (fin) {
      fin.addEventListener('click', () => {
        const d = HMS.db();
        const target = d.reservations.find(x => x.bookingId === currentBooking);
        target.invoiceNo = HMS.uniqueId('INV', 6, id => d.reservations.some(x => x.invoiceNo === id));
        target.invoiceDate = HMS.today();
        HMS.save(d);
        renderInvoice(`<div class="alert alert-success no-print">Invoice ${target.invoiceNo} generated for ${esc(user.name)}. The guest can now pay it from their Billing page.</div>`);
      });
    }
    const pr = out.querySelector('#print');
    if (pr) pr.addEventListener('click', () => window.print());
  }
}
