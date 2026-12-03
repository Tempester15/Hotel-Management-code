/* Registration page (US001) */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('register-form');
  const f = form.elements;

  // Show / hide password buttons
  document.querySelectorAll('.toggle-pw').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  // Mobile: digits only
  f.mobile.addEventListener('input', () => { f.mobile.value = f.mobile.value.replace(/\D/g, '').slice(0, 10); });

  // Live password checklist
  const rules = {
    len: v => v.length >= 8 && v.length <= 30,
    upper: v => /[A-Z]/.test(v),
    lower: v => /[a-z]/.test(v),
    special: v => /[^A-Za-z0-9\s]/.test(v)
  };
  const updateRules = () => {
    document.querySelectorAll('#pw-rules li').forEach(li => {
      li.classList.toggle('ok', rules[li.dataset.rule](f.password.value));
    });
  };
  f.password.addEventListener('input', updateRules);

  form.addEventListener('reset', () => {
    HMS.clearErrors(form);
    setTimeout(updateRules, 0);
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    let ok = true;
    const fail = (input, msg) => { HMS.showError(input, msg); ok = false; };
    const val = input => input.value.trim();

    const name = val(f.custName);
    if (!name) fail(f.custName, 'Customer name is required.');
    else if (name.length > 50) fail(f.custName, 'Customer name must not exceed 50 characters.');
    else if (!HMS.RE.personName.test(name)) fail(f.custName, 'Name may contain only letters, spaces, dots, apostrophes and hyphens.');

    const email = val(f.email);
    if (!email) fail(f.email, 'Email is required.');
    else if (!HMS.RE.email.test(email)) fail(f.email, 'Enter a valid email address, e.g. name@example.com.');

    if (!f.countryCode.value) fail(f.mobile, 'Choose a country code first.');
    else if (!f.mobile.value) fail(f.mobile, 'Mobile number is required.');
    else if (!HMS.RE.mobile.test(f.mobile.value)) fail(f.mobile, 'Mobile number must be exactly 10 digits.');

    const address = val(f.address);
    if (!address) fail(f.address, 'Mailing address is required.');
    else if (address.length < 10) fail(f.address, 'Enter your complete mailing address.');

    const data = HMS.db();
    const cid = val(f.customerId);
    if (!cid) fail(f.customerId, 'Customer ID is required.');
    else if (cid.length < 5 || cid.length > 20) fail(f.customerId, 'Customer ID must be between 5 and 20 characters.');
    else if (!HMS.RE.userId.test(cid)) fail(f.customerId, 'Use only letters, digits, dot or underscore.');
    else if (HMS.findUser(data, cid)) fail(f.customerId, 'This Customer ID is already taken. Choose another.');

    const pw = f.password.value;
    if (!pw) fail(f.password, 'Password is required.');
    else if (!HMS.RE.password.test(pw)) fail(f.password, 'Password must be 8–30 characters with at least one uppercase letter, one lowercase letter and one special character.');

    const cpw = f.confirmPassword.value;
    if (!cpw) fail(f.confirmPassword, 'Please confirm your password.');
    else if (cpw !== pw) fail(f.confirmPassword, 'Passwords do not match.');

    if (!ok) { HMS.focusFirstError(form); return; }

    const userId = HMS.uniqueId('', 13, id => data.users.some(u => u.userId === id));
    const user = {
      userId, customerId: cid, password: pw, role: 'customer', name, email,
      countryCode: f.countryCode.value, mobile: f.mobile.value, address, createdAt: HMS.today()
    };
    data.users.push(user);
    HMS.save(data);

    // Acknowledgement screen
    document.getElementById('ack-userid').textContent = userId;
    document.getElementById('ack-userid-2').textContent = userId;
    document.getElementById('ack-customerid').textContent = cid;
    document.getElementById('ack-name').textContent = name;
    document.getElementById('ack-email').textContent = email;
    document.getElementById('ack-mobile').textContent = `${user.countryCode} ${user.mobile}`;
    document.getElementById('register-card').hidden = true;
    document.getElementById('ack').hidden = false;
    window.scrollTo(0, 0);
  });
});
