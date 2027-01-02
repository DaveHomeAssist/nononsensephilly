(function () {
  const token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  const all = document.getElementById('all'), status = document.getElementById('status'), box = document.getElementById('topics'), who = document.getElementById('who');
  const toggle = document.getElementById('theme');
  toggle.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    toggle.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  });
  const fallback = 'To be removed another way, reply to any of our emails or write to nononsensephl@gmail.com.';
  if (!/^[a-f0-9]{64}$/.test(token)) { status.textContent = 'Open the full link from one of our emails. ' + fallback; return; }
  async function call(payload) {
    const response = await fetch('/api/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, ...payload }), signal: AbortSignal.timeout(15000) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Unsubscribe failed. ' + fallback);
    return result;
  }
  function render(r) {
    box.textContent = '';
    if (r.email) who.textContent = `Mailing list email for ${r.email}. Stop one topic or all of it.`;
    (r.topics || []).forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = `Stop ${(r.labels && r.labels[t]) || t}`;
      b.addEventListener('click', () => act(t));
      box.appendChild(b);
    });
    if (r.status === 'unsubscribed' || !(r.topics || []).length) {
      all.disabled = true; all.textContent = 'Unsubscribed';
      status.textContent = 'You are unsubscribed from everything. You will not be added back unless you sign up again and confirm.';
    } else {
      all.disabled = false;
      status.textContent = 'Still on: ' + r.topics.map((t) => (r.labels && r.labels[t]) || t).join(', ') + '.';
    }
  }
  async function act(topic) {
    all.disabled = true; box.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    status.textContent = 'Updating…';
    try { render(await call({ action: 'unsubscribe', topic })); }
    catch (error) { status.textContent = error.name === 'TimeoutError' ? 'That took too long. Please try again.' : error.message; all.disabled = false; box.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  }
  all.addEventListener('click', () => act('all'));
  call({ action: 'status' }).then(render).catch((error) => { status.textContent = error.message; });
})();
