/* Transactional venue request. Uses the existing contact endpoint, never the mailing list. */
document.querySelectorAll('[data-address-request]').forEach(form => {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const email = form.elements.email.value.trim();
    const status = form.querySelector('[data-address-status]');
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    status.textContent = 'Sending your request…';
    try {
      const response = await fetch('https://nononsense-scores.vercel.app/api/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'AfterJinx attendee', email, subject: 'General', message: 'Please send the AfterJinx 2026 venue address and arrival details.', source: 'afterjinx-address', website: form.elements.website.value }),
        signal: AbortSignal.timeout(10000)
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.notified) throw new Error('Notification unavailable');
      status.textContent = 'Request received. Check your email for a reply from the event team.';
      form.reset();
    } catch {
      status.textContent = 'The email request could not be confirmed. Please use “Email the event team directly” below.';
    } finally { button.disabled = false; }
  });
});
