/* Login page – Customer (US002) and Admin (US003) */
document.addEventListener('DOMContentLoaded', () => {
  HMS.db(); // make sure demo data exists
  const form = document.getElementById('login-form');
  const formError = document.getElementById('form-error');
  const title = document.getElementById('login-title');
  const registerLink = document.getElementById('register-link');
  let role = new URLSearchParams(location.search).get('role') === 'admin' ? 'admin' : 'customer';

  const tabs = document.querySelectorAll('.role-tabs button');
  const setRole = r => {
    role = r;
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.role === r)));
    title.textContent = r === 'admin' ? 'Admin Login' : 'Customer Login';
    registerLink.hidden = r === 'admin';
    formError.hidden = true;
    HMS.clearErrors(form);
  };
  tabs.forEach(t => t.addEventListener('click', () => setRole(t.dataset.role)));
  setRole(role);

  document.querySelector('.toggle-pw').addEventListener('click', e => {
    const input = form.elements.password;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'Hide' : 'Show';
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    formError.hidden = true;
    const idInput = form.elements.userId;
    const pwInput = form.elements.password;
    const id = idInput.value.trim();
    const pw = pwInput.value;
    let ok = true;

    if (!id) { HMS.showError(idInput, 'User ID is required.'); ok = false; }
    else if (id.length < 5 || id.length > 20) { HMS.showError(idInput, 'User ID must be between 5 and 20 characters.'); ok = false; }
    else if (!HMS.RE.userId.test(id)) { HMS.showError(idInput, 'User ID may contain only letters, digits, dot or underscore.'); ok = false; }

    if (!pw) { HMS.showError(pwInput, 'Password is required.'); ok = false; }
    else if (pw.length > 30) { HMS.showError(pwInput, 'Password must not exceed 30 characters.'); ok = false; }
    else if (!HMS.RE.password.test(pw)) {
      HMS.showError(pwInput, 'Password must be 8–30 characters with at least one uppercase letter, one lowercase letter and one special character.');
      ok = false;
    }
    if (!ok) { HMS.focusFirstError(form); return; }

    const user = HMS.findUser(HMS.db(), id);
    if (!user) { HMS.showError(idInput, 'No account found with this User ID.'); idInput.focus(); return; }
    if (user.role !== role) {
      formError.textContent = user.role === 'admin'
        ? 'This is an admin account. Switch to the Admin tab to log in.'
        : 'This is a customer account. Switch to the Customer tab to log in.';
      formError.hidden = false;
      return;
    }
    if (user.password !== pw) { HMS.showError(pwInput, 'Incorrect password. Please try again.'); pwInput.focus(); return; }

    HMS.startSession(user);
    window.location.href = 'home.html';
  });
});
