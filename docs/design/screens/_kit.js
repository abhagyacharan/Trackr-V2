/* Prototype chrome for docs/design/screens: the state switcher, the light/dark toggle and the phone/desktop frame.
   Not part of the app. URL: ?state=<key>&theme=dark|light&view=phone|desktop, plus &bare=1 for the frame alone
   (used by the canvas iframes and by screenshots). The first HTML comment in each file (motion and notes) is shown
   beside the frame. Left and right arrow keys step through the states. */
window.K = (() => {
  const q = new URLSearchParams(location.search);
  const bare = q.has('bare');
  document.documentElement.classList.add('proto');
  if (bare) document.documentElement.classList.add('bare');
  let S;
  const cur = { state: q.get('state'), theme: q.get('theme') || 'dark', view: q.get('view') || 'phone' };

  const wrap = (st, v) => {
    const k = S.kind || 'page';
    if (k === 'page') return (v === 'desktop' ? st.desktop : st.phone)();
    if (k === 'auth') {
      const c = st.content(v);
      return v === 'desktop'
        ? `<div class="dk-center rubber"><div class="dk-col${S.wide ? ' wide' : ''}"><div class="auth dk">${c}</div></div></div>`
        : `<div class="scr rubber">${A.status()}<div class="auth">${c}</div></div>`;
    }
    if (k === 'sheet') {
      const back = (st.backdrop || S.backdrop)[v]();
      const label = st.label || S.label || S.name;
      const after = st.after ? st.after(v) : '';
      if (v === 'desktop' && S.desktopAs === 'popover') return `${back}${st.content(v)}${after}`;
      if (v === 'desktop') return `${back}<div class="scrim"></div><section class="dialog${S.wideDialog ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${label}">${st.content(v)}</section>${after}`;
      const full = st.full ?? S.full;
      return `${back}<div class="scrim"></div><section class="sheet${full ? ' full' : ''}" role="dialog" aria-modal="true" aria-label="${label}"><div class="grab" aria-hidden="true"></div>${st.content(v)}</section>${after}`;
    }
    return '';
  };

  const notes = () => {
    for (const n of document.childNodes) if (n.nodeType === 8) return n.textContent.trim();
    return '';
  };

  const render = () => {
    const views = S.views || ['phone', 'desktop'];
    if (!views.includes(cur.view)) cur.view = views[0];
    const st = S.states.find((s) => s.key === cur.state) || S.states[0];
    cur.state = st.key;
    if (!bare) history.replaceState(null, '', `?state=${cur.state}&theme=${cur.theme}&view=${cur.view}`);
    document.documentElement.dataset.theme = cur.theme;
    document.title = `${S.id} ${S.name} · ${st.label}`;
    const cls = cur.view === 'desktop' ? 'desk' : 'phone';
    const btn = (group, key, label) => `<button data-${group}="${key}" aria-pressed="${cur[group] === key}">${label}</button>`;
    const bar = bare ? '' : `<header class="pb"><a href="index.html">All screens</a><span class="id">${S.id}</span><span class="nm">${S.name}</span>
      <div class="grp" role="group" aria-label="State"><b>State</b>${S.states.map((s) => btn('state', s.key, s.label)).join('')}</div><span class="sp"></span>
      <div class="grp" role="group" aria-label="Theme">${btn('theme', 'dark', 'Dark')}${btn('theme', 'light', 'Light')}</div>
      ${views.length > 1 ? `<div class="grp" role="group" aria-label="Width">${btn('view', 'phone', 'Phone 390')}${btn('view', 'desktop', 'Desktop 1440')}</div>` : ''}</header>`;
    const n = notes();
    document.body.innerHTML = `${bar}<div class="stage"><div class="frame-box"><div class="${cls}" data-theme="${cur.theme}">${wrap(st, cur.view)}</div></div>${bare || !n ? '' : `<aside class="notes"><h4>Motion and notes</h4><pre>${n.replace(/</g, '&lt;')}</pre></aside>`}</div>`;
    const box = document.querySelector('.frame-box');
    if (!bare && cur.view === 'desktop') box.style.zoom = Math.min(1, (innerWidth - 40) / 1440);
    document.querySelectorAll('.pb button').forEach((b) => b.addEventListener('click', () => {
      for (const g of ['state', 'theme', 'view']) if (b.dataset[g]) cur[g] = b.dataset[g];
      render();
    }));
  };

  const mount = (def) => {
    S = def;
    window.SCREEN = def;
    const go = () => render();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    if (!bare) {
      addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        const i = S.states.findIndex((s) => s.key === cur.state);
        cur.state = S.states[(i + (e.key === 'ArrowRight' ? 1 : S.states.length - 1)) % S.states.length].key;
        render();
      });
      addEventListener('resize', () => { if (cur.view === 'desktop') render(); });
    }
  };
  return { mount };
})();
