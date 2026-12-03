/* Pay Bill page (US014) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth('customer');
  if (!s) return;
  HMS.renderHeader('billing');
  const esc = HMS.escapeHtml;

  const data = HMS.db();
  const param = new URLSearchParams(location.search).get('booking');
  let r = param
    ? data.reservations.find(x => x.bookingId === param && x.userId === s.userId)
    : HMS.billableReservation(data, s.userId);

  const steps = document.querySelectorAll('#steps li');
  const show = n => {
    [1, 2, 3].forEach(i => { document.getElementById('step-' + i).hidden = i !== n; });
    steps.forEach(li => {
      const i = Number(li.dataset.step);
      li.className = i < n ? 'done' : i === n ? 'current' : '';
    });
    window.scrollTo(0, 0);
  };

  if (!r || r.paid) {
    const box = document.getElementById('no-bill');
    box.hidden = false;
    box.innerHTML = `<div class="card success-panel"><h2>No bill to pay</h2>
      <p class="muted">${r && r.paid ? `Booking ${r.bookingId} has already been paid.` : 'There is no outstanding bill on your account.'}</p>
      <div class="actions" style="justify-content:center"><a class="btn btn-gold" href="home.html">Back to Home</a></div></div>`;
    document.getElementById('steps').hidden = true;
    return;
  }

  const bill = HMS.calcBill(r);
  document.getElementById('billAmount').value = HMS.money(bill.total);
  document.getElementById('bill-ref').textContent =
    `Reservation ${r.bookingId} · Room ${r.roomNumber || '—'} · ${HMS.formatDate(r.checkIn)} → ${HMS.formatDate(r.checkOut)}`;
  document.getElementById('charge-amount').textContent = HMS.money(bill.total);
  show(1);

  /* Step 1 */
  let mode = null;
  const modeForm = document.getElementById('mode-form');
  modeForm.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(modeForm);
    const checked = modeForm.querySelector('input[name=mode]:checked');
    if (!checked) {
      HMS.showError(modeForm.querySelector('input[name=mode]'), 'Choose Debit or Credit as the mode of payment.');
      return;
    }
    mode = checked.value;
    document.getElementById('card-label').textContent = `${mode} Card`;
    show(2);
    document.getElementById('cardNo').focus();
  });

  /* Step 2 */
  const cardForm = document.getElementById('card-form');
  const cardNo = document.getElementById('cardNo');
  const holder = document.getElementById('holder');
  const expiry = document.getElementById('expiry');
  const cvv = document.getElementById('cvv');

  cardNo.addEventListener('input', () => {
    const digits = cardNo.value.replace(/\D/g, '').slice(0, 16);
    cardNo.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  });
  expiry.addEventListener('input', e => {
    let v = expiry.value.replace(/\D/g, '').slice(0, 4);
    if (v.length >= 3 || (v.length === 2 && e.inputType !== 'deleteContentBackward')) v = v.slice(0, 2) + '/' + v.slice(2);
    expiry.value = v;
  });
  cvv.addEventListener('input', () => { cvv.value = cvv.value.replace(/\D/g, '').slice(0, 3); });
  document.getElementById('back-step').addEventListener('click', () => show(1));

  cardForm.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(cardForm);
    let ok = true;
    const fail = (input, msg) => { HMS.showError(input, msg); ok = false; };

    const digits = cardNo.value.replace(/\s/g, '');
    if (!digits) fail(cardNo, 'Card number is required.');
    else if (!/^\d{16}$/.test(digits)) fail(cardNo, 'Card number must be 16 digits.');

    const name = holder.value.trim();
    if (!name) fail(holder, 'Card holder name is required.');
    else if (name.length < 10) fail(holder, 'Card holder name must be at least 10 characters.');
    else if (!/^[A-Za-z][A-Za-z .']*$/.test(name)) fail(holder, 'Card holder name may contain only letters and spaces.');

    const m = expiry.value.match(/^(\d{2})\/(\d{2})$/);
    if (!expiry.value) fail(expiry, 'Expiry date is required.');
    else if (!m || +m[1] < 1 || +m[1] > 12) fail(expiry, 'Enter the expiry date as MM/YY.');
    else {
      const now = new Date();
      const exp = new Date(2000 + Number(m[2]), Number(m[1]), 0); // last day of expiry month
      if (exp < new Date(now.getFullYear(), now.getMonth(), 1)) fail(expiry, 'This card has expired.');
    }

    if (!cvv.value) fail(cvv, 'CVV is required.');
    else if (!/^\d{3}$/.test(cvv.value)) fail(cvv, 'CVV must be 3 digits.');

    if (!ok) { HMS.focusFirstError(cardForm); return; }

    // Record the payment and complete checkout
    const d = HMS.db();
    const target = d.reservations.find(x => x.bookingId === r.bookingId);
    target.paid = true;
    target.status = 'CheckedOut';
    target.paidAmount = bill.total;
    target.paymentMode = mode;
    target.paidOn = HMS.today();
    target.cardLast4 = digits.slice(-4);
    target.transactionId = HMS.uniqueId('TXN', 10, id => d.reservations.some(x => x.transactionId === id));
    if (!target.invoiceNo) {
      target.invoiceNo = HMS.uniqueId('INV', 6, id => d.reservations.some(x => x.invoiceNo === id));
      target.invoiceDate = HMS.today();
    }
    HMS.save(d);
    HMS.setCheckoutNotice(s.userId, target.bookingId);
    r = target;

    const user = HMS.findUser(d, s.userId) || {};
    document.getElementById('txn-id').textContent = target.transactionId;
    document.getElementById('invoice').innerHTML = `
      <div class="card-head">
        <div>
          <h2 style="font-family:var(--font-display); font-size:1.4rem">Grand Azure Hotel – Invoice</h2>
          <small class="muted">Invoice No. <strong>${target.invoiceNo}</strong> · ${HMS.formatDate(target.paidOn)}</small>
        </div>
        <span class="badge badge-checkedin">Paid</span>
      </div>
      <dl class="detail-list" style="margin:0 0 16px; max-width:none">
        <dt>Guest</dt><dd>${esc(user.name || r.name)} (User ID ${esc(s.userId)})</dd>
        <dt>Reservation ID</dt><dd>${r.bookingId}</dd>
        <dt>Room</dt><dd>${esc(r.roomNumber) || '—'} · ${esc(r.roomType)}</dd>
        <dt>Transaction ID</dt><dd>${target.transactionId}</dd>
        <dt>Paid with</dt><dd>${mode} card ending ${target.cardLast4}</dd>
      </dl>
      <div class="table-wrap">${HMS.billTableHtml(r)}</div>`;
    show(3);
  });

  document.getElementById('print').addEventListener('click', () => window.print());
});
