/* Complaint register page (US013) */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth('customer');
  if (!s) return;
  HMS.renderHeader('support');

  const form = document.getElementById('complaint-form');
  const f = form.elements;
  const data = HMS.db();
  const user = HMS.findUser(data, s.userId);

  // Suggest rooms from the customer's own stays
  const myRooms = [...new Set(data.reservations
    .filter(r => r.userId === s.userId && r.roomNumber)
    .sort((a, b) => b.checkIn.localeCompare(a.checkIn))
    .map(r => r.roomNumber))];
  document.getElementById('my-rooms').innerHTML = myRooms.map(n => `<option value="${n}">`).join('');

  const prefill = () => {
    f.customerId.value = s.userId;
    f.contact.value = user ? user.mobile : '';
    f.roomNumber.value = myRooms[0] || '';
  };
  prefill();
  form.addEventListener('reset', () => { HMS.clearErrors(form); setTimeout(prefill, 0); });

  [f.roomNumber, f.contact, f.customerId].forEach(input =>
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); }));

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    let ok = true;
    const fail = (input, msg) => { HMS.showError(input, msg); ok = false; };
    const d = HMS.db();

    if (!f.type.value) fail(f.type, 'Choose the type of complaint.');

    const room = f.roomNumber.value.trim();
    if (!room) fail(f.roomNumber, 'Room number is required.');
    else if (!d.rooms.some(r => r.number === room)) fail(f.roomNumber, 'This room number does not exist in our hotel.');

    if (!f.contact.value) fail(f.contact, 'Contact number is required.');
    else if (!HMS.RE.mobile.test(f.contact.value)) fail(f.contact, 'Contact number must be exactly 10 digits.');

    const cid = f.customerId.value.trim();
    if (!cid) fail(f.customerId, 'Customer ID is required.');
    else if (!HMS.RE.customerId13.test(cid)) fail(f.customerId, 'Customer ID must be a 13-digit number.');
    else if (cid !== s.userId) fail(f.customerId, 'This does not match the Customer ID of your account.');

    const desc = f.description.value.trim();
    if (!desc) fail(f.description, 'Describe the issue.');
    else if (desc.length < 10) fail(f.description, 'Complaint details must be at least 10 characters.');

    if (!ok) { HMS.focusFirstError(form); return; }

    const id = HMS.uniqueId('CMP', 6, x => d.complaints.some(c => c.id === x));
    d.complaints.push({
      id, customerId: cid, name: s.name, type: f.type.value, roomNumber: room,
      contact: f.contact.value, description: desc, status: 'Open', date: HMS.today()
    });
    HMS.save(d);
    document.getElementById('complaint-id').textContent = id;
    form.hidden = true;
    document.getElementById('complaint-success').hidden = false;
  });
});
