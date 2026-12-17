(function () {
  const dialog = document.getElementById('feedback-dialog');
  const openBtn = document.getElementById('feedback-open');
  const form = document.getElementById('feedback-form');
  const success = document.getElementById('feedback-success');
  const banner = document.getElementById('feedback-error');
  const submitBtn = document.getElementById('feedback-submit');
  const submitLabel = document.getElementById('feedback-submit-label');
  const spinner = submitBtn.querySelector('.spinner');
  const comment = document.getElementById('fb-comment');
  const email = document.getElementById('fb-email');
  const ratingField = document.getElementById('rating-field');
  const closeBtns = [document.getElementById('feedback-close'), document.getElementById('feedback-cancel'), document.getElementById('feedback-done')];

  let submitting = false;

  function submitFeedback(payload) {
    return window.Db.insertFeedback({
      rating: payload.rating,
      feedback: payload.comment,
      name: payload.name,
      email: payload.email
    });
  }

  function setFieldError(id, input, msg) {
    const el = document.getElementById(id);
    el.textContent = msg;
    el.hidden = !msg;
    if (input) {
      input.classList.toggle('invalid', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
  }

  function clearErrors() {
    setFieldError('rating-err', ratingField, '');
    setFieldError('comment-err', comment, '');
    setFieldError('email-err', email, '');
    banner.hidden = true;
  }

  function validate() {
    const rating = form.querySelector('input[name="rating"]:checked');
    const text = comment.value.trim();
    const mail = email.value.trim();
    let first = null;
    clearErrors();
    if (!rating) { setFieldError('rating-err', ratingField, 'Choose a rating from 1 to 5.'); first = first || form.querySelector('input[name="rating"]'); }
    if (!text) { setFieldError('comment-err', comment, 'Enter your feedback.'); first = first || comment; }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setFieldError('email-err', email, 'Enter a valid email address.'); first = first || email; }
    if (first) { first.focus(); return null; }
    const n = Number(rating.value);
    if (!Number.isInteger(n) || n < 1 || n > 5) { setFieldError('rating-err', ratingField, 'Choose a rating from 1 to 5.'); return null; }
    return {
      rating: n,
      comment: text,
      name: form.elements.name.value.trim() || null,
      email: mail || null
    };
  }

  function setSubmitting(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.setAttribute('aria-busy', String(on));
    spinner.hidden = !on;
    submitLabel.textContent = on ? 'Submitting…' : 'Submit feedback';
    Array.from(form.elements).forEach(function (el) { if (el !== submitBtn) el.disabled = on; });
  }

  function resetForm() {
    form.reset();
    clearErrors();
    setSubmitting(false);
    form.hidden = false;
    success.hidden = true;
  }

  function closeDialog() { if (!submitting && dialog.open) dialog.close(); }

  openBtn.addEventListener('click', function () {
    if (!dialog.open) dialog.showModal();
  });
  closeBtns.forEach(function (b) { b.addEventListener('click', closeDialog); });
  // Esc and backdrop click must not dismiss mid-submit
  dialog.addEventListener('cancel', function (e) { if (submitting) e.preventDefault(); });
  dialog.addEventListener('mousedown', function (e) { if (e.target === dialog) closeDialog(); });
  dialog.addEventListener('close', function () { resetForm(); openBtn.focus(); });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (submitting) return;
    const payload = validate();
    if (!payload) return;
    banner.hidden = true;
    setSubmitting(true);
    try {
      await submitFeedback(payload);
      setSubmitting(false);
      form.hidden = true;
      success.hidden = false;
      document.getElementById('feedback-success-title').focus();
    } catch (err) {
      console.warn('Feedback submit failed:', err);
      setSubmitting(false);
      banner.textContent = 'We couldn’t send your feedback. Your answers are still here — please try again.';
      banner.hidden = false;
    }
  });
})();
