/* Shared parts for area 0 (sign-up, sign-in, onboarding). Loaded after _app.js. */
window.AU = (() => {
  const { I, G, D, dots } = A;
  const top = (back = true, right = '') => `<div class="auth-top">${back ? `<a class="icon-btn" href="#" aria-label="Back">${I('back')}</a>` : `<span class="wm" style="padding-left:12px"><i></i>Trackr</span>`}${right}</div>`;
  const google = (cls = 'btn-secondary', label = 'Continue with Google', dis = false) => `<button class="btn ${cls} btn-pill btn-block"${dis ? ' disabled' : ''}>${G}${label}</button>`;
  const busy = (label) => `<button class="btn btn-primary btn-pill btn-block is-busy" aria-busy="true">${label} ${dots()}</button>`;
  const primary = (label, dis = false) => `<button class="btn btn-primary btn-pill btn-block"${dis ? ' disabled' : ''}>${label}</button>`;
  /* field({ id, label, type, value, placeholder, auto, hint, err, ok, show }) */
  const field = (f) => {
    const isPw = f.type === 'password';
    const input = `<input class="input" id="${f.id}" type="${isPw && f.show ? 'text' : f.type || 'text'}" value="${f.value || ''}" placeholder="${f.placeholder || ''}" autocomplete="${f.auto || 'off'}"${f.type === 'email' ? ' inputmode="email" autocapitalize="none" spellcheck="false"' : ''}${f.err ? ` aria-invalid="true" aria-describedby="${f.id}-m"` : f.hint ? ` aria-describedby="${f.id}-m"` : ''}${f.dis ? ' disabled' : ''}>`;
    const control = isPw ? `<div class="input-wrap">${input}<button class="btn btn-ghost show" type="button" aria-pressed="${!!f.show}">${f.show ? 'Hide' : 'Show'}</button></div>` : input;
    const msg = f.err ? `<p class="err" id="${f.id}-m">${I('info')}${f.err}</p>` : f.hint ? `<p class="hint" id="${f.id}-m">${f.ok ? `<span class="inline-ico">${I('check')}</span> ` : ''}${f.hint}</p>` : '';
    return `<div class="field${f.err ? ' is-error' : ''}${f.ok ? ' is-ok' : ''}"><label class="lbl" for="${f.id}">${f.label}</label>${control}${msg}</div>`;
  };
  const formError = (title, text, kind = '') => `<div class="form-error ${kind}" role="alert">${I(kind === 'warn' ? 'alert' : 'info')}<div><p>${title}</p>${text ? `<p>${text}</p>` : ''}</div></div>`;
  const offlineNote = () => formError('Needs a connection', 'Signing in needs the internet. Check your signal and try again.', 'warn');
  const steps = (n) => `<div class="steps" aria-label="Step ${n} of 4"><div class="bars" aria-hidden="true">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div><span>Step ${n} of 4</span></div>`;
  const onbTop = (n, back = true) => `<div class="auth-top">${back ? `<a class="icon-btn" href="#" aria-label="Back">${I('back')}</a>` : '<span style="width:44px"></span>'}<div style="flex:1;padding:0 12px">${steps(n)}</div></div>`;
  return { top, google, busy, primary, field, formError, offlineNote, steps, onbTop, email: D.email };
})();
