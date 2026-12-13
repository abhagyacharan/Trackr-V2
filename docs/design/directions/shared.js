/* Shared sample data, frames, token sheet and contrast measurement for the
   direction specimens. Each direction (a.html, b.html, c.html) supplies its own
   CSS and its own markup for Today, the log sheet and desktop through
   window.DIRECTION = { name, today(), sheet(), desktop(), extraTokens() }.
   ?view=phone-light | phone-dark | sheet-light | sheet-dark | desktop | tokens-light | tokens-dark
   shows one frame alone (used for screenshots). */

window.TR = (() => {
  const D = {
    dateLong: 'Sunday 13 December',
    dateShort: 'Sun 13 Dec',
    day: 'Push',
    pos: 'Day 1 of 6',
    nextAfter: 'Pull',
    streakWeeks: 3,
    week: { target: 4, done: 3, labels: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], trained: [0, 2, 6], today: 6 },
    exercises: [
      { id: 'pu', name: 'Push-ups', kind: 'bw', last: { r: 22, when: 'Thu' }, today: { sets: 2, r: 25 } },
      { id: 'idp', name: 'Incline dumbbell press', kind: 'db', last: { w: 17.5, r: 8, when: 'Thu' }, today: { sets: 3, w: 20, r: 6, pr: true } },
      { id: 'bp', name: 'Bench press', kind: 'bb', last: { w: 60, r: 5, when: 'Mon 7 Dec' } },
      { id: 'ohp', name: 'Overhead press', kind: 'bb', last: { w: 37.5, r: 6, when: 'Mon 7 Dec' } },
      { id: 'clr', name: 'Cable lateral raise', kind: 'm', last: { w: 7.5, r: 12, when: 'Mon 7 Dec' } },
      { id: 'tp', name: 'Triceps pushdown', kind: 'm', last: null },
    ],
    habits: [
      { name: 'Creatine', done: true },
      { name: 'Protein 140 g', done: false },
      { name: 'Water 3 L', done: true },
      { name: 'Stretch 10 min', done: false },
    ],
    moreHabits: [
      { name: 'Steps 8k', done: false },
      { name: 'Bed by 23:00', done: false },
    ],
    sheet: {
      name: 'Incline dumbbell press',
      unit: 'kg each',
      w: 20, r: 6,
      toBeat: { atReps: 17.5, e1rm: 22.2 },
      todaySets: [
        { w: 7.5, r: 12 },
        { w: 15, r: 10 },
        { w: 20, r: 6, pr: true },
      ],
      last: { when: 'Thu 10 Dec', sets: [{ w: 7.5, r: 12 }, { w: 12.5, r: 10 }, { w: 17.5, r: 8 }] },
    },
  };

  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const set = (s, kind) => (kind === 'bw' || s.w == null ? `${s.r} reps` : `${fmt(s.w)} × ${s.r}`);

  const icon = (name, cls = 'ico') => {
    const p = {
      plus: 'M5 12h14M12 5v14',
      minus: 'M5 12h14',
      check: 'M20 6 9 17l-5-5',
      down: 'm6 9 6 6 6-6',
      right: 'm9 18 6-6-6-6',
      swap: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
      today: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
      progress: 'M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6',
      activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
      settings: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4',
      cloud: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z',
      x: 'M18 6 6 18M6 6l12 12',
      undo: 'M3 7v6h6M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13',
    }[name];
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
  };

  const tabs = (active = 'Today') =>
    [['Today', 'today'], ['Progress', 'progress'], ['Activity', 'activity'], ['Settings', 'settings']]
      .map(([l, i]) => `<a class="tab${l === active ? ' is-on' : ''}" ${l === active ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`)
      .join('');

  /* ---------- token sheet (same content, each direction styles it) ---------- */
  const ROLES = ['background', 'surface', 'well', 'ink', 'muted', 'hairline', 'accent', 'accent-ink', 'on-accent', 'good', 'warning', 'bad', 'focus'];
  const TEXT_ROLES = ['ink', 'muted', 'accent-ink', 'good', 'warning', 'bad'];

  const tokenSheet = (theme) => `
    <div class="tokens" data-theme="${theme}">
      <header class="tk-head"><h2>${window.DIRECTION.name}</h2><p>${theme} theme · tokens and components</p></header>
      <section><h3>Colour</h3><div class="swatches">${ROLES.map((r) => `<div class="sw" data-role="${r}"><i style="background:var(--${r})"></i><b>${r}</b><code></code><em></em></div>`).join('')}</div></section>
      <section><h3>Type</h3><div class="scale">
        <p class="t-2xl">20 × 6</p>
        <p class="t-xl">Incline dumbbell press</p>
        <p class="t-lg">Push · Day 1 of 6</p>
        <p class="t-base">Last time 17.5 × 8, Thursday. Log one set or several; the best one counts.</p>
        <p class="t-sm">3 sets today · best 20 × 6</p>
        <p class="t-xs">Syncs when you're back online</p>
      </div></section>
      <section><h3>Controls</h3><div class="row">
        <button class="btn btn-primary">Log set</button>
        <button class="btn btn-secondary">Change day</button>
        <button class="btn btn-ghost">Done</button>
        <button class="btn btn-danger">Delete account</button>
      </div>
      <div class="row">
        <label class="field"><span>Weight (kg each)</span><span class="stepper"><button aria-label="Less">${icon('minus')}</button><input value="20" inputmode="decimal"><button aria-label="More">${icon('plus')}</button></span></label>
        <label class="field"><span>Email</span><input class="input" value="you@example.com"></label>
        <label class="field is-error"><span>Reps</span><input class="input" value="0"><small>Reps must be 1 or more.</small></label>
      </div>
      <div class="row">
        <span class="chip">Today ${icon('down')}</span>
        <span class="chip chip-pr">PR</span>
        <span class="chip">First log</span>
        <span class="chip chip-sync">${icon('cloud')} waiting to sync</span>
      </div></section>
      <section class="pair">
        <div><h3>Card</h3><div class="card"><p class="t-sm muted">Bench press</p><p class="t-lg">60 × 5</p><p class="t-xs muted">best set · Mon 7 Dec</p></div></div>
        <div><h3>Toast</h3><div class="toast">Set deleted <button class="btn btn-ghost">Undo</button></div>
        <div class="toast toast-bad">Couldn't sync 1 set <button class="btn btn-ghost">Retry</button></div></div>
        <div><h3>Empty state</h3><div class="empty"><p class="t-base"><b>No habits yet.</b></p><p class="t-sm muted">Creatine, protein, a walk: tick them here each day.</p><button class="btn btn-secondary">Add a habit</button></div></div>
      </section>
      ${window.DIRECTION.extraTokens ? window.DIRECTION.extraTokens(theme) : ''}
    </div>`;

  /* ---------- contrast ---------- */
  const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => {
    const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const read = (el, role) => {
    const t = document.createElement('i');
    t.style.color = `var(--${role})`;
    el.appendChild(t);
    const c = rgb(getComputedStyle(t).color);
    t.remove();
    return c;
  };
  const measure = (root) => {
    root.querySelectorAll('.tokens').forEach((tk) => {
      const bg = read(tk, 'background');
      const sf = read(tk, 'surface');
      tk.querySelectorAll('.sw').forEach((sw) => {
        const role = sw.dataset.role;
        const c = read(tk, role);
        sw.querySelector('code').textContent = hex(c);
        let note = '';
        if (TEXT_ROLES.includes(role)) {
          const a = ratio(c, bg), s = ratio(c, sf);
          note = `${a.toFixed(1)} on bg · ${s.toFixed(1)} on surface${Math.min(a, s) < 4.5 ? ' ✗' : ''}`;
        } else if (role === 'on-accent') {
          const r = ratio(c, read(tk, 'accent'));
          note = `${r.toFixed(1)} on accent${r < 4.5 ? ' ✗' : ''}`;
        } else if (role === 'accent' || role === 'focus' || role === 'hairline') {
          const r = ratio(c, bg);
          note = `${r.toFixed(1)} vs bg${role !== 'hairline' && r < 3 ? ' ✗' : ''}`;
        }
        sw.querySelector('em').textContent = note;
      });
    });
  };

  /* ---------- frames and views ---------- */
  const VIEWS = {
    'phone-light': { w: 390, h: 844, html: () => `<div class="phone" data-theme="light">${window.DIRECTION.today()}</div>` },
    'phone-dark': { w: 390, h: 844, html: () => `<div class="phone" data-theme="dark">${window.DIRECTION.today()}</div>` },
    'sheet-light': { w: 390, h: 844, html: () => `<div class="phone" data-theme="light">${window.DIRECTION.today()}${window.DIRECTION.sheet()}</div>` },
    'sheet-dark': { w: 390, h: 844, html: () => `<div class="phone" data-theme="dark">${window.DIRECTION.today()}${window.DIRECTION.sheet()}</div>` },
    desktop: { w: 1440, h: 900, html: () => `<div class="desk" data-theme="light">${window.DIRECTION.desktop()}</div>` },
    'desktop-dark': { w: 1440, h: 900, html: () => `<div class="desk" data-theme="dark">${window.DIRECTION.desktop()}</div>` },
    'tokens-light': { w: 1200, h: null, html: () => tokenSheet('light') },
    'tokens-dark': { w: 1200, h: null, html: () => tokenSheet('dark') },
  };

  const boot = () => {
    const view = new URLSearchParams(location.search).get('view');
    const root = document.getElementById('root');
    if (view && VIEWS[view]) {
      document.documentElement.classList.add('solo');
      root.innerHTML = VIEWS[view].html();
    } else {
      root.innerHTML = `
        <div class="canvas">
          <h1 class="canvas-title">${window.DIRECTION.name}</h1>
          <p class="canvas-sub">${window.DIRECTION.line || ''}</p>
          <div class="canvas-row">
            ${['phone-light', 'phone-dark', 'sheet-light', 'sheet-dark'].map((v) => `<figure><figcaption>${v.replace('-', ' · ')}</figcaption>${VIEWS[v].html()}</figure>`).join('')}
          </div>
          <figure><figcaption>desktop · 1440 × 900 · light</figcaption>${VIEWS.desktop.html()}</figure>
          <figure><figcaption>desktop · 1440 × 900 · dark</figcaption>${VIEWS['desktop-dark'].html()}</figure>
          <div class="canvas-row">${tokenSheet('light')}${tokenSheet('dark')}</div>
        </div>`;
    }
    const go = () => measure(root);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(go);
    if (window.DIRECTION.after) window.DIRECTION.after(root);
  };

  return { D, fmt, set, icon, tabs, boot };
})();
