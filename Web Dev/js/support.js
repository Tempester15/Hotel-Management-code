/* Customer Support page (US016) – feedback for customers, complaint/feedback inbox for admins */
document.addEventListener('DOMContentLoaded', () => {
  const s = HMS.requireAuth();
  if (!s) return;
  HMS.renderHeader('support');
  const esc = HMS.escapeHtml;

  if (s.role === 'admin') {
    document.getElementById('support-sub').textContent = 'Hotel contact details, guest complaints and feedback.';
    document.getElementById('complaint-btn').hidden = true;
    document.getElementById('admin-view').hidden = false;
    renderAdmin();
    return;
  }

  /* ----- Customer feedback form ----- */
  const section = document.getElementById('feedback');
  section.hidden = false;
  if (location.hash === '#feedback') section.scrollIntoView();
  const form = document.getElementById('feedback-form');
  const msg = document.getElementById('feedback-msg');

  form.addEventListener('submit', e => {
    e.preventDefault();
    HMS.clearErrors(form);
    msg.innerHTML = '';
    let ok = true;
    const rating = form.querySelector('input[name=rating]:checked');
    if (!rating) { HMS.showError(form.querySelector('input[name=rating]'), 'Choose a rating from 1 to 5 stars.'); ok = false; }
    if (!form.category.value) { HMS.showError(form.category, 'Choose what your feedback is about.'); ok = false; }
    const comments = form.comments.value.trim();
    if (!comments) { HMS.showError(form.comments, 'Please add a few words.'); ok = false; }
    else if (comments.length < 10) { HMS.showError(form.comments, 'Comments must be at least 10 characters.'); ok = false; }
    if (!ok) return;

    const data = HMS.db();
    data.feedback.push({
      id: HMS.uniqueId('FB', 6, id => data.feedback.some(f => f.id === id)),
      userId: s.userId, name: s.name, rating: Number(rating.value),
      category: form.category.value, comments, date: HMS.today()
    });
    HMS.save(data);
    form.reset();
    msg.innerHTML = '<div class="alert alert-success">Thank you! Your feedback has been submitted.</div>';
  });

  /* ----- Admin inbox ----- */
  function renderAdmin() {
    const data = HMS.db();
    const complaints = [...data.complaints].sort((a, b) => b.date.localeCompare(a.date));
    const tbody = document.getElementById('complaint-rows');
    tbody.innerHTML = complaints.map(c => `
      <tr>
        <td><strong>${c.id}</strong></td><td>${HMS.formatDate(c.date)}</td>
        <td>${esc(c.name)}<br><small class="muted">${esc(c.customerId)}</small></td>
        <td>${esc(c.type)}</td><td>${esc(c.roomNumber)}</td><td>${esc(c.contact)}</td>
        <td style="max-width:260px">${esc(c.description)}</td>
        <td><span class="badge badge-${c.status.toLowerCase()}">${c.status}</span></td>
        <td>${c.status === 'Open' ? `<button type="button" class="btn btn-sm btn-success" data-resolve="${c.id}">Mark resolved</button>` : ''}</td>
      </tr>`).join('') || '<tr><td colspan="9" class="empty">No complaints registered.</td></tr>';

    tbody.onclick = e => {
      const btn = e.target.closest('[data-resolve]');
      if (!btn) return;
      const d = HMS.db();
      const c = d.complaints.find(x => x.id === btn.dataset.resolve);
      if (c) { c.status = 'Resolved'; HMS.save(d); renderAdmin(); }
    };

    const fb = [...data.feedback].sort((a, b) => b.date.localeCompare(a.date));
    document.getElementById('avg-rating').textContent = fb.length
      ? `Average rating ${(fb.reduce((n, f) => n + f.rating, 0) / fb.length).toFixed(1)} / 5 from ${fb.length} response${fb.length > 1 ? 's' : ''}`
      : '';
    document.getElementById('feedback-rows').innerHTML = fb.map(f => `
      <tr><td>${HMS.formatDate(f.date)}</td><td>${esc(f.name)}</td>
          <td style="color:var(--gold); white-space:nowrap" aria-label="${f.rating} out of 5">${'★'.repeat(f.rating)}<span style="color:#cfd6de">${'★'.repeat(5 - f.rating)}</span></td>
          <td>${esc(f.category)}</td><td>${esc(f.comments)}</td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">No feedback yet.</td></tr>';
  }
});
