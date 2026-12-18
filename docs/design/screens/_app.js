/* Trackr screens: shared app parts (icons, sample data, components).
   Every screen file uses these so the same component looks the same everywhere.
   Sample data is the maker's world: a 6-day rotation (Push, Pull, Legs, Rest, Upper, Lower), kg, en-GB dates,
   today is Sunday 13 December 2026, 18:42, Europe/London. */
window.A = (() => {
  /* ---------- icons: Lucide paths, stroke 2 ---------- */
  const P = {
    plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', check: 'M20 6 9 17l-5-5', x: 'M18 6 6 18M6 6l12 12',
    down: 'm6 9 6 6 6-6', right: 'm9 18 6-6-6-6', left: 'm15 18-6-6 6-6', back: 'm12 19-7-7 7-7M19 12H5',
    up1: 'm5 12 7-7 7 7M12 19V5', down1: 'M12 5v14M19 12l-7 7-7-7',
    swap: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
    today: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    progress: 'M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6', activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
    settings: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4',
    cloud: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z',
    cloudoff: 'm2 2 20 20M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07',
    undo: 'M3 7v6h6M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13',
    alert: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4M12 17h.01',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 8v4M12 16h.01',
    ok: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 12l2 2 4-4',
    mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7',
    eye: 'M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
    grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
    dumbbell: 'M14.4 14.4 9.6 9.6M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829zM21.5 21.5l-1.4-1.4M3.9 3.9 2.5 2.5M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z',
    body: 'M12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM9 20l3-6 3 6M6 8l6 2 6-2M12 10v4',
    sunmoon: 'M12 2v2M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715M16 12a4 4 0 0 0-4-4M19 5l-1.256 1.256M20 12h2',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    trash: 'M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
    refresh: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
    addhome: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 12h8M12 8v8',
    phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM12 18h.01',
    lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 11V7a5 5 0 0 1 10 0v4',
    shield: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    archive: 'M3 3h18v5H3zM5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4',
    pencil: 'M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5zM15 5l4 4',
    ext: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2',
    moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
    globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20',
    user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    more: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
    copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
    file: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8',
    key: 'M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4zM16.5 7.5h.01',
    trend: 'M16 7h6v6M22 7l-8.5 8.5-5-5L2 17',
    flat: 'M5 12h14M15 8l4 4-4 4',
  };
  const I = (name, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;
  const G = `<span class="g-logo" aria-hidden="true"><svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg></span>`;

  /* ---------- formatting ---------- */
  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const setTxt = (s, kind) => (kind === 'bw' && !s.w ? `${s.r} reps` : kind === 'bw' ? `+${fmt(s.w)} × ${s.r}` : `${fmt(s.w)} × ${s.r}`);
  const dots = () => '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';

  /* ---------- sample data ---------- */
  const D = {
    date: { long: 'Sunday 13 December', short: 'Sun 13 Dec' },
    time: '18:42',
    email: 'sam.lifts@gmail.com',
    split: [
      { name: 'Push', n: 6, last: 'Mon 30 Nov' },
      { name: 'Pull', n: 6, last: 'Wed 2 Dec' },
      { name: 'Legs', n: 5, last: 'Fri 4 Dec' },
      { name: 'Rest', rest: true },
      { name: 'Upper', n: 5, last: 'Mon 7 Dec' },
      { name: 'Lower', n: 5, last: 'Thu 10 Dec' },
    ],
    day: 'Push', pos: 'Day 1 of 6', nextAfter: 'Pull',
    streakWeeks: 3,
    week: { target: 4, labels: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], today: 6 },
    exercises: [
      { name: 'Push-ups', kind: 'bw', last: { r: 22, when: 'Mon 30 Nov' }, today: { sets: 2, r: 25 } },
      { name: 'Incline dumbbell press', kind: 'db', last: { w: 17.5, r: 8, when: 'Mon 30 Nov' }, today: { sets: 4, w: 20, r: 6, pr: true } },
      { name: 'Bench press', kind: 'bb', last: { w: 62.5, r: 5, when: 'Mon 7 Dec' } },
      { name: 'Overhead press', kind: 'bb', last: { w: 37.5, r: 6, when: 'Mon 7 Dec' } },
      { name: 'Cable lateral raise', kind: 'm', last: { w: 7.5, r: 12, when: 'Mon 30 Nov' } },
      { name: 'Triceps pushdown', kind: 'm', last: null },
    ],
    habits: [
      { name: 'Creatine', done: true },
      { name: 'Protein 140 g', done: false },
      { name: 'Water 3 L', done: true },
      { name: 'Stretch 10 min', done: false },
      { name: 'Steps 8k', done: false },
      { name: 'Bed by 23:00', done: false },
    ],
    library: [
      ['Back squat', 'w', 'Fri 4 Dec'], ['Barbell row', 'w', 'Mon 7 Dec'], ['Bench press', 'w', 'Mon 7 Dec'], ['Cable lateral raise', 'w', 'Mon 30 Nov'],
      ['Calf raise', 'w', 'Thu 10 Dec'], ['Deadlift', 'w', 'Thu 10 Dec'], ['Dips', 'bw', 'Wed 2 Dec'], ['Dumbbell curl', 'w', 'Mon 7 Dec'],
      ['Face pull', 'w', 'Wed 2 Dec'], ['Front squat', 'w', 'Thu 10 Dec'], ['Incline dumbbell press', 'w', 'Mon 30 Nov'], ['Lat pulldown', 'w', 'Wed 2 Dec'],
      ['Leg curl', 'w', 'Fri 4 Dec'], ['Leg extension', 'w', 'Thu 10 Dec'], ['Leg press', 'w', 'Fri 4 Dec'], ['Overhead press', 'w', 'Mon 7 Dec'],
      ['Pull-ups', 'bw', 'Mon 7 Dec'], ['Push-ups', 'bw', 'Mon 30 Nov'], ['Romanian deadlift', 'w', 'Fri 4 Dec'], ['Seated cable row', 'w', 'Wed 2 Dec'],
      ['Triceps pushdown', 'w', null], ['Walking lunge', 'w', 'Thu 10 Dec'],
    ],
    /* 1d: the built-in catalogue (about 150 in the app; a sample here) merged with the user's own exercises.
       [name, kind (w | bw), muscle]. Last-logged dates come from library above. */
    muscles: ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core'],
    catalog: [
      ['Arnold press', 'w', 'Shoulders'], ['Ab wheel rollout', 'bw', 'Core'], ['Back squat', 'w', 'Legs'], ['Barbell curl', 'w', 'Arms'],
      ['Barbell row', 'w', 'Back'], ['Bench press', 'w', 'Chest'], ['Bulgarian split squat', 'w', 'Legs'], ['Cable crunch', 'w', 'Core'],
      ['Cable fly', 'w', 'Chest'], ['Cable lateral raise', 'w', 'Shoulders'], ['Calf raise', 'w', 'Legs'], ['Chin-ups', 'bw', 'Back'],
      ['Deadlift', 'w', 'Back'], ['Dips', 'bw', 'Chest'], ['Dumbbell bench press', 'w', 'Chest'], ['Dumbbell curl', 'w', 'Arms'],
      ['Dumbbell lateral raise', 'w', 'Shoulders'], ['Dumbbell shoulder press', 'w', 'Shoulders'], ['Face pull', 'w', 'Shoulders'], ['Front squat', 'w', 'Legs'],
      ['Goblet squat', 'w', 'Legs'], ['Hack squat', 'w', 'Legs'], ['Hammer curl', 'w', 'Arms'], ['Hanging leg raise', 'bw', 'Core'],
      ['Hip thrust', 'w', 'Legs'], ['Incline bench press', 'w', 'Chest'], ['Incline dumbbell press', 'w', 'Chest'], ['Lat pulldown', 'w', 'Back'],
      ['Leg curl', 'w', 'Legs'], ['Leg extension', 'w', 'Legs'], ['Leg press', 'w', 'Legs'], ['Machine chest press', 'w', 'Chest'],
      ['Overhead press', 'w', 'Shoulders'], ['Overhead triceps extension', 'w', 'Arms'], ['Preacher curl', 'w', 'Arms'], ['Pull-ups', 'bw', 'Back'],
      ['Push-ups', 'bw', 'Chest'], ['Rear delt fly', 'w', 'Shoulders'], ['Romanian deadlift', 'w', 'Legs'], ['Seated cable row', 'w', 'Back'],
      ['Single-arm dumbbell row', 'w', 'Back'], ['Skull crusher', 'w', 'Arms'], ['T-bar row', 'w', 'Back'], ['Triceps pushdown', 'w', 'Arms'],
      ['Upright row', 'w', 'Shoulders'], ['Walking lunge', 'w', 'Legs'],
    ],
  };

  /* ---------- the streak: a loaded bar ---------- */
  const PLATES = ['var(--pr-fill)', 'var(--act-fill)', 'var(--accent)', 'var(--good)'];
  const loadedBar = ({ weeks = D.streakWeeks, done = 3, target = 4, trained = [0, 3, 6], today = 6, compact = false } = {}) => {
    const cy = 32;
    let s = `<rect x="0" y="${cy - 3}" width="150" height="6" rx="3" fill="var(--muted)" opacity=".55"/><rect x="14" y="${cy - 10}" width="8" height="20" rx="2" fill="var(--muted)"/>`;
    let x = 26;
    for (let i = 0; i < Math.min(weeks, 5); i++) {
      s += `<rect x="${x}" y="2" width="17" height="60" rx="4" fill="${PLATES[i % 4]}"/><rect x="${x + 6.5}" y="8" width="4" height="48" rx="2" fill="rgba(0,0,0,.18)"/>`;
      x += 20;
    }
    const h = 60 * Math.min(done, target) / target;
    s += `<rect x="${x + 1}" y="3" width="15" height="58" rx="4" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/>`;
    if (h) s += `<rect x="${x}" y="${62 - h}" width="17" height="${h}" rx="4" fill="var(--accent)"/>`;
    const days = D.week.labels.map((l, d) => `<span class="${trained.includes(d) ? 'on' : ''}${d === today ? ' now' : ''}"><i></i>${l}</span>`).join('');
    const label = weeks ? `${weeks}-week streak` : 'Streak starts this week';
    return `<div class="barwrap"><div class="barrow"><svg viewBox="0 0 150 64" role="img" aria-label="${label}, ${done} of ${target} gym days this week">${s}</svg>${compact ? '' : `<div class="days" aria-hidden="true">${days}</div>`}</div>
      <div class="cap"><b>${label}</b><span>${done} of ${target} this week</span></div></div>`;
  };

  /* ---------- habits ---------- */
  const habitTile = (h, extra = '') => `<button class="hpill${h.done ? ' done' : ''}" role="checkbox" aria-checked="${h.done}"><span class="ring">${h.done ? I('check') : ''}</span><span class="lbl">${h.name}</span>${extra}</button>`;
  const habits = (list = D.habits, { offlineTick = false } = {}) => {
    if (!list.length) return `<div class="sec-h"><h2>Habits</h2></div>
      <div class="empty dashed"><p class="t-base">No habits yet</p><p class="t-sm muted">Creatine, protein, water: tick them off here each day.</p><a class="btn btn-secondary btn-sm" href="4d-habits.html">${I('plus')}Add a habit</a></div>`;
    const more = list.length > 4 ? `<button class="more">Show all ${list.length}</button>` : '';
    return `<div class="sec-h"><h2>Habits</h2>${more}</div>
      <div class="habits-grid" role="group" aria-label="Habits today">${list.slice(0, 4).map((h, i) => habitTile(h, offlineTick && i === 0 ? `<span class="sr">, saved on this phone</span>` : '')).join('')}</div>`;
  };

  /* ---------- exercise rows ---------- */
  const exRow = (e, { trained = true, pending = false } = {}) => {
    const t = trained ? e.today : null;
    const last = e.last ? `Last ${setTxt(e.last, e.kind)} · ${e.last.when}` : 'Not logged yet';
    let r;
    if (t) r = `<div class="r">${t.pr ? '<span class="disc" aria-hidden="true">PR</span>' : ''}<div><span class="num">${setTxt(t, e.kind)}</span><small>${pending ? `${I('cloudoff', 'ico')} ` : ''}${t.sets} sets today${t.pr ? ' · PR' : ''}</small></div></div>`;
    else if (!e.last) r = '<div class="r"><span class="new">First log</span></div>';
    else r = `<div class="r">${I('right')}</div>`;
    return `<button class="ex"><div><div class="nm">${e.name}</div><div class="last">${last}${e.kind === 'db' ? ' · kg each' : ''}</div></div>${r}</button>`;
  };
  const exList = (list, o) => `<div class="list">${list.map((e) => exRow(e, o)).join('')}</div>`;

  /* ---------- phone chrome ---------- */
  const status = () => `<div class="status"><span>${D.time}</span><span class="sig" aria-hidden="true"><i></i></span></div>`;
  const TABS = [['Today', 'today', '1a-today.html'], ['Progress', 'progress', '2a-progress.html'], ['Activity', 'activity', '3a-activity.html'], ['Settings', 'settings', '4a-settings.html']];
  const tabs = (active, dot) => TABS.map(([l, i, href]) => `<a class="tab${l === active ? ' is-on' : ''}" href="${href}"${l === active ? ' aria-current="page"' : ''}>${I(i)}<span>${l}</span>${dot && l === 'Activity' ? '<i class="dot" aria-label="Fitbit needs reconnecting"></i>' : ''}</a>`).join('');
  const dock = (active, dot) => `<div class="fade"></div><div class="dock"><nav class="island" aria-label="Main">${tabs(active, dot)}</nav><a class="plus" href="1d-add-exercise.html" aria-label="Log an exercise">${I('plus')}</a></div>`;
  const offline = (n) => `<div class="offline" role="status">${I('cloudoff')}Offline${n ? ` <span>· ${n} ${n === 1 ? 'set' : 'sets'} waiting to sync</span>` : ' <span>· showing saved data</span>'}</div>`;
  const toast = (text, action = 'Undo', icon = '', cls = '') => `<div class="toast-wrap ${cls}"><div class="toast" role="status">${icon ? I(icon) : ''}<span style="flex:1">${text}</span>${action ? `<button class="btn">${action}</button>` : ''}</div></div>`;

  /* a tab root on the phone: status, optional offline bar, scrolling body, island */
  const phoneTab = ({ active, body, dot = false, off = null, after = '' }) => `<div class="scr rubber">${status()}${off !== null ? offline(off) : ''}<div class="body">${body}</div></div>${dock(active, dot)}${after}`;
  /* a sub-page on the phone: back header, no island (Settings editors) or with island (Progress → lift) */
  const phoneSub = ({ title, nameTitle = false, actions = '', body, foot = '', off = null, active = null, after = '', back = 'Back' }) =>
    `<div class="scr rubber">${status()}<header class="ph"><a class="icon-btn" href="#" aria-label="${back}">${I('back')}</a><h1${nameTitle ? ' class="name"' : ''}>${title}</h1>${actions}</header>${off !== null ? offline(off) : ''}<div class="body${active ? '' : ' no-dock'}">${body}</div>${foot ? `<div class="footbar">${foot}</div>` : ''}</div>${active ? dock(active) : ''}${after}`;

  /* ---------- desktop shell ---------- */
  const navDesk = (active, dot) => `<nav class="nav" aria-label="Main">${tabs(active, dot)}</nav>`;
  const desk = ({ active, panel, main, dot = false, off = null, after = '' }) =>
    `<div class="dkc"><aside class="panel"><div class="wm"><i></i>Trackr</div>${panel}${navDesk(active, dot)}</aside><main class="main rubber">${main}</main></div>${off !== null ? offline(off) : ''}${after}`;

  /* ---------- 1a Today (used by 1a, and behind 1b, 1c, 1d, 1e, 1f) ---------- */
  const DEF = { day: D.day, pos: D.pos, trained: false, exercises: D.exercises, habits: D.habits, banner: null, off: null, rest: false, nosplit: false, loading: false, error: false };
  const weekFor = (o) => (o.trained ? { done: 3, trained: [0, 3, 6] } : { done: 2, trained: [0, 3] });
  const banners = {
    fitbit: `<div class="banner warn" role="status">${I('alert')}<div class="grow"><p>Fitbit needs reconnecting</p><p>Google ends access every 7 days while Trackr is in testing.</p></div><a class="btn btn-ghost" href="3a-activity.html?state=expired">Reconnect</a></div>`,
    verify: `<div class="banner" role="status">${I('mail')}<div class="grow"><p>Confirm your email</p><p>We sent a link to ${D.email}.</p></div><button class="btn btn-ghost">Resend</button></div>`,
    install: `<div class="banner" role="status">${I('phone')}<div class="grow"><p>Put Trackr on your home screen</p><p>It opens faster and works offline.</p></div><a class="btn btn-ghost" href="1f-install-hint.html">How</a></div>`,
  };
  const todayHeader = (o, desktop) => {
    if (o.nosplit) return desktop ? `<p class="date">${D.date.long}</p><h1 class="day">Today</h1>` : `<div class="top"><h1>Today</h1><div class="meta"><b>No split yet</b><br>${D.date.short}</div></div>`;
    const action = o.trained
      ? (desktop ? `<span class="chip chip-out">${I('ok')}Trained today</span>` : `<span class="chip chip-out" style="margin-left:auto">${I('ok')}Trained today</span>`)
      : `<a class="btn btn-secondary" href="1c-day-switcher.html">${I('swap')}${desktop ? 'Change day' : 'Change'}</a>`;
    const long = o.day.length > 7 ? ' long' : '';
    if (desktop) return `<p class="date">${D.date.long}</p><h1 class="day${long}">${o.day}</h1><div class="dsub"><span>${o.pos}</span>${action}</div>`;
    return `<div class="top"><h1 class="${long}">${o.day}</h1><div class="meta"><b>${o.pos}</b><br>${D.date.short}</div>${action}</div>`;
  };
  const workout = (o, desktop) => {
    if (o.nosplit) return `<div class="empty"><p class="t-base">Set up your split</p><p class="t-sm muted">Add the days you train, in order. Trackr shows the next one here and waits when you skip a day.</p><a class="btn btn-primary btn-sm" href="4b-split.html?state=empty">Set up your split</a><p class="t-sm muted" style="margin-top:var(--space-3)">Or tap + to log any exercise now.</p></div>`;
    if (o.rest) return `<div class="card"><div style="display:flex;gap:var(--space-3);align-items:center">${I('moon')}<p class="t-base b">Rest day</p></div><p class="t-sm muted" style="margin-top:var(--space-1)">It counts once today passes without training. Feel like lifting? Upper is next.</p><a class="btn btn-secondary" style="margin-top:var(--space-4)" href="#">${I('swap')}Train anyway: Upper</a></div>`;
    if (!o.exercises.length) return `${desktop ? '' : `<div class="sec-h"><h2>Workout</h2><span class="cnt">0 exercises</span></div>`}<div class="empty dashed"><p class="t-base">${o.day} has no exercises yet</p><p class="t-sm muted">Add the lifts you do on ${o.day} days, or tap + to log any exercise.</p><a class="btn btn-secondary btn-sm" href="4c-split-day.html?state=empty">${I('plus')}Add exercises to ${o.day}</a></div>`;
    return `${desktop ? '' : `<div class="sec-h"><h2>Workout</h2><span class="cnt">${o.exercises.length} exercises</span></div>`}${exList(o.exercises, { trained: o.trained, pending: o.off !== null })}`;
  };
  const skelToday = (desktop) => {
    const rows = Array.from({ length: 5 }, () => `<div class="ex" aria-hidden="true"><div><div class="sk-line" style="width:${desktop ? 220 : 170}px"></div><div class="sk-line" style="width:120px;margin-top:8px;height:11px"></div></div><div class="sk" style="width:64px;height:26px"></div></div>`).join('');
    const tiles = `<div class="habits-grid">${Array.from({ length: 4 }, () => '<div class="sk-block" style="height:48px"></div>').join('')}</div>`;
    return { rows: `<div class="list">${rows}</div>`, tiles };
  };
  const errorCard = (what, desktop) => `<div class="empty"><p class="t-base">Couldn't load ${what}</p><p class="t-sm muted">Check your connection, then try again. Anything you logged on this phone is safe.</p><button class="btn btn-secondary btn-sm">${I('refresh')}Try again</button></div>`;

  /* ---------- M7 Ready to train (1a card, 1g sheet) ----------
     The word carries the state, and a shape repeats it: three steps, 3 filled = Well rested, 2 = Normal, 1 = Below your normal.
     All in plate blue (Fitbit numbers); the three states share the colour, so colour never carries the state. No number score. */
  const READY = {
    well: { level: 3, word: 'Well rested', why: 'Slept&nbsp;<b>7&nbsp;h&nbsp;55</b> (your normal 7&nbsp;h&nbsp;10) · HRV&nbsp;<b>49&nbsp;ms</b> (normal&nbsp;42)' },
    normal: { level: 2, word: 'Normal', why: 'Slept&nbsp;<b>6&nbsp;h&nbsp;50</b> (your normal 7&nbsp;h&nbsp;10) · resting HR&nbsp;<b>57&nbsp;bpm</b> (normal&nbsp;57) · no HRV last night' },
    below: { level: 1, word: 'Below your normal', why: 'Slept&nbsp;<b>5&nbsp;h&nbsp;40</b> (your normal 7&nbsp;h&nbsp;10) · HRV&nbsp;<b>31&nbsp;ms</b> (normal&nbsp;42)' },
  };
  const readyMark = (level, size = 28) => {
    let s = '';
    [0, 1, 2].forEach((i) => {
      const h = 8 + i * 7, x = 2 + i * 9, y = 26 - h;
      s += i < level ? `<rect x="${x}" y="${y}" width="6" height="${h}" rx="2" fill="var(--act)"/>` : `<rect x="${x + .75}" y="${y + .75}" width="4.5" height="${h - 1.5}" rx="1.5" fill="none" stroke="var(--hairline)" stroke-width="1.5"/>`;
    });
    return `<svg class="rmark" width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">${s}</svg>`;
  };
  /* n of total, as a row of small plates (Ready history, Sleep and this lift's threshold) */
  const ticks = (n, total, label) => `<span class="ticks" role="img" aria-label="${label || `${n} of ${total}`}">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  const readyCard = (r) => {
    if (!r) return '';
    if (r.k === 'loading') return `<div class="card ready" aria-busy="true" aria-label="Loading Ready to train"><div class="sk" style="width:var(--tap);height:var(--tap);border-radius:var(--radius-md);align-self:flex-start"></div><div class="rtx"><div class="sk-line" style="width:96px;height:12px"></div><div class="sk-line" style="width:170px;height:22px;margin-top:4px"></div><div class="sk-line" style="width:92%;height:12px;margin-top:8px"></div><div class="sk-line" style="width:40%;height:12px;margin-top:6px"></div></div></div>`;
    if (r.k === 'history') return `<div class="card ready"><span class="rmark-box">${readyMark(0)}</span><div class="rtx"><span class="rk">Ready to train</span><span class="rw sm">Starts after 14 nights (9 so far)</span>${ticks(9, 14, '9 of 14 nights')}<span class="ry">Wear your Fitbit to bed. Each morning is then set against your own normal.</span></div></div>`;
    if (r.k === 'waiting') return `<div class="card ready"><span class="rmark-box c-act">${I('clock')}</span><div class="rtx"><span class="rk">Ready to train</span><span class="rw sm">Waiting for last night's sleep</span><span class="ry">Your Fitbit hasn't synced to Google yet. Opening the Fitbit app usually does it.</span></div></div>`;
    const v = READY[r.k];
    return `<a class="card ready" href="1g-ready.html?state=${r.k === 'well' ? 'well' : r.k === 'normal' ? 'nohrv' : 'filled'}" aria-haspopup="dialog"><span class="rmark-box">${readyMark(v.level)}</span><span class="rtx"><span class="rk">Ready to train${r.asof ? ` <span>· as of ${r.asof}</span>` : ''}</span><span class="rw">${v.word}</span><span class="ry">${v.why}</span></span>${I('right')}</a>`;
  };

  const todayPhone = (opts = {}) => {
    const o = { ...DEF, ...opts };
    if (o.loading) {
      const s = skelToday(false);
      return phoneTab({ active: 'Today', body: `<div aria-busy="true" aria-label="Loading Today"><div class="top"><div class="sk" style="width:170px;height:56px"></div><div class="sk" style="width:96px;height:44px;margin-left:auto;border-radius:var(--radius-md)"></div></div>
        <div class="sk-block" style="height:110px;margin-top:16px"></div>${o.ready ? `<div style="margin-top:var(--space-2)">${readyCard({ k: 'loading' })}</div>` : ''}<div class="sec-h"><div class="sk" style="width:80px;height:20px"></div></div>${s.tiles}<div class="sec-h"><div class="sk" style="width:96px;height:20px"></div></div>${s.rows}</div>` });
    }
    if (o.error) return phoneTab({ active: 'Today', body: `<div class="top"><h1>Today</h1><div class="meta"><br>${D.date.short}</div></div><div style="margin-top:var(--space-4)">${errorCard('Today')}</div>` });
    const wk = weekFor(o);
    const body = `${todayHeader(o)}${o.banner ? `<div style="margin-top:14px">${banners[o.banner]}</div>` : ''}<div style="margin-top:14px">${o.nosplit ? loadedBar({ weeks: 0, done: 0, trained: [] }) : loadedBar(wk)}</div>${o.ready ? `<div style="margin-top:var(--space-2)">${readyCard(o.ready)}</div>` : ''}${habits(o.habits, { offlineTick: o.off !== null })}${o.rest || o.nosplit ? `<div style="margin-top:var(--space-5)">${workout(o)}</div>` : workout(o)}`;
    return phoneTab({ active: 'Today', body, dot: o.banner === 'fitbit', off: o.off, after: o.after || '' });
  };
  const nextUp = (o) => `<div class="card"><p class="t-sm muted">Next up after today</p><p class="t-xl">${D.nextAfter}</p><p class="t-xs muted">Skip a day and it waits for you.</p></div>`;
  const todayDesk = (opts = {}) => {
    const o = { ...DEF, ...opts };
    const wk = weekFor(o);
    if (o.loading) {
      const s = skelToday(true);
      return desk({ active: 'Today', panel: `<div aria-hidden="true"><div class="sk-line" style="width:140px"></div><div class="sk" style="width:240px;height:96px;margin-top:12px"></div><div class="sk-block" style="height:118px;margin-top:22px"></div><div class="sk" style="width:80px;height:20px;margin:28px 0 10px"></div>${s.tiles}</div>`,
        main: `<div class="main-head"><div class="sk" style="width:180px;height:40px"></div></div><div class="two"><div aria-busy="true">${s.rows}</div><div><div class="sk-block" style="height:104px"></div>${o.ready ? `<div style="margin-top:var(--space-2)">${readyCard({ k: 'loading' })}</div>` : ''}</div></div>` });
    }
    if (o.error) return desk({ active: 'Today', panel: `<p class="date">${D.date.long}</p><h1 class="day">Today</h1>`, main: `<div class="col" style="margin-top:88px">${errorCard('Today')}</div>` });
    const panel = `${todayHeader(o, true)}${o.nosplit ? '' : `<div style="margin-top:22px">${loadedBar(wk)}</div>`}${habits(o.habits, { offlineTick: o.off !== null })}`;
    const head = o.rest ? '<h2>Rest day</h2>' : `<h2>Workout</h2>`;
    const main = `${o.banner ? `<div class="col" style="margin-bottom:var(--space-5)">${banners[o.banner]}</div>` : ''}<div class="main-head">${head}<a class="btn btn-primary" href="1d-add-exercise.html?view=desktop">${I('plus')}Log an exercise</a></div>
      <div class="two"><div>${workout(o, true)}</div><div>${o.nosplit || o.rest ? '' : nextUp(o)}${o.ready ? `<div style="margin-top:var(--space-2)">${readyCard(o.ready)}</div>` : ''}</div></div>`;
    return desk({ active: 'Today', panel, main, dot: o.banner === 'fitbit', off: o.off, after: o.after || '' });
  };

  /* ---------- 2a/2b panel on desktop (streak, weeks, habits this week) ---------- */
  const WEEKS = [
    { label: '26 Oct', met: true }, { label: '2 Nov', met: false }, { label: '9 Nov', met: true }, { label: '16 Nov', met: false },
    { label: '23 Nov', met: true }, { label: '30 Nov', met: true }, { label: '7 Dec', met: true }, { label: 'This wk', now: true, done: 3 },
  ];
  const weeksStrip = (weeks = WEEKS) => {
    let colour = 0;
    const cells = weeks.map((w) => {
      let plate;
      if (w.now) plate = `<svg viewBox="0 0 20 44" aria-hidden="true"><rect x="2" y="1" width="16" height="42" rx="4" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/><rect x="1" y="${44 - 44 * w.done / 4}" width="18" height="${44 * w.done / 4}" rx="4" fill="var(--accent)"/></svg>`;
      else if (w.met) plate = `<svg viewBox="0 0 20 44" aria-hidden="true"><rect x="1" y="0" width="18" height="44" rx="4" fill="${PLATES[colour++ % 4]}"/><rect x="8" y="5" width="4" height="34" rx="2" fill="rgba(0,0,0,.18)"/></svg>`;
      else plate = `<svg viewBox="0 0 20 44" aria-hidden="true"><rect x="2" y="1" width="16" height="42" rx="4" fill="none" stroke="var(--hairline)" stroke-width="2"/></svg>`;
      const sr = w.now ? `this week, ${w.done} of 4 so far` : `week of ${w.label}, ${w.met ? 'met' : 'missed'}`;
      return `<li><span class="sr">${sr}</span>${plate}<span aria-hidden="true">${w.label}</span></li>`;
    }).join('');
    return `<ol class="weeks" aria-label="Last 8 weeks">${cells}</ol>`;
  };

  /* another screen as the backdrop of a sheet or dialog (same theme), drawn by its own file */
  const back = (file, state, view) => {
    const t = document.documentElement.dataset.theme || 'dark';
    const [w, h] = view === 'desktop' ? [1440, 900] : [390, 844];
    return `<iframe src="${file}?bare=1&state=${state}&theme=${t}&view=${view}" title="Backdrop" tabindex="-1" aria-hidden="true" style="position:absolute;inset:0;width:${w}px;height:${h}px;border:0;pointer-events:none"></iframe>`;
  };

  /* a Settings sub-page (4b–4f): phone = back header, body, fixed primary at the bottom, no island;
     desktop = Settings panel on the left (back to Settings, the page's title) and the body in a 680 px column */
  const settingsPage = ({ title, lede = '', body, foot = '', actions = '', off = null, after = '' }) => ({
    phone: () => phoneSub({ title, actions, off, after, body: `${lede ? `<p class="t-sm muted" style="margin:0 4px 14px">${lede}</p>` : ''}${body}`, foot }),
    desktop: () => desk({ active: 'Settings', off, after,
      panel: `<a class="btn btn-ghost" style="margin:-8px 0 12px -12px;align-self:flex-start" href="4a-settings.html">${I('back')}Settings</a><h1 class="pt">${title}</h1>${lede ? `<p class="t-sm muted" style="margin-top:var(--space-3)">${lede}</p>` : ''}`,
      main: `<div class="col">${actions ? `<div class="main-head" style="justify-content:flex-end;margin-bottom:var(--space-3)">${actions}</div>` : ''}${body}${foot ? `<div class="footbar">${foot}</div>` : ''}</div>` }),
  });

  /* an exercise's muscle (from the catalogue; custom ones may have none) and its row icon: no muscle → dumbbell */
  const muscleOf = (name) => (D.catalog.find((e) => e[0] === name) || [])[2] || null;
  /* muscle icons (exercise rows only; the muscle chips are text): a body map, the body a faint tint and the
     trained muscle filled (decisions 2026-12-17). It sits on the row's well tile: the back view's spine is drawn in well. */
  const BODY = 'M12 .6a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2ZM7.3 6.1C8.8 5.4 10.4 5.1 12 5.1s3.2.3 4.7 1l-.3 3.6-1 4.3H8.6l-1-4.3ZM6.9 6.3C5.3 6.8 4.5 8 4.4 9.6l-.5 5c0 .9 1.5 1 1.7.1L7.3 10ZM17.1 6.3c1.6.5 2.4 1.7 2.5 3.3l.5 5c0 .9-1.5 1-1.7.1L16.7 10ZM8.6 14.4h3.1l-.3 4.4-.4 4.6H9.2l-.5-4.6ZM12.3 14.4h3.1l-.1 4.4-.5 4.6h-1.8l-.4-4.6Z';
  const HIT = {
    'm-chest': 'M8 7c1.2-.7 2.5-1 3.7-.9V10c-1.4.9-3 .7-3.8-.4ZM16 7c-1.2-.7-2.5-1-3.7-.9V10c1.4.9 3 .7 3.8-.4Z',
    'm-back': 'M7.6 6.5c1.3-.6 2.7-.9 4.1-.9v8.2c-1.3-.4-2.5-1.7-3.3-3.4ZM16.4 6.5c-1.3-.6-2.7-.9-4.1-.9v8.2c1.3-.4 2.5-1.7 3.3-3.4Z',
    'm-shoulders': 'M6.9 6.3C5.3 6.8 4.5 8 4.4 9.6l2.9.3c.1-1.5.6-2.7 1.6-3.6ZM17.1 6.3c1.6.5 2.4 1.7 2.5 3.3l-2.9.3c-.1-1.5-.6-2.7-1.6-3.6Z',
    'm-arms': 'M4.4 10.1l2.8.3-1.6 4.3c-.2.9-1.7.8-1.7-.1ZM19.6 10.1l-2.8.3 1.6 4.3c.2.9 1.7.8 1.7-.1Z',
    'm-legs': 'M8.6 14.4h3.1l-.3 4.4-.4 4.6H9.2l-.5-4.6ZM12.3 14.4h3.1l-.1 4.4-.5 4.6h-1.8l-.4-4.6Z',
    'm-core': 'M8.9 10.3h6.2l-.6 3.6H9.5Z',
  };
  const MI = (muscle, cls = 'ico') => {
    if (!muscle) return I('dumbbell', cls);
    const k = `m-${muscle.toLowerCase()}`;
    return `<svg class="${cls}" style="color:var(--ink)" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${BODY}" opacity=".3"/><path d="${HIT[k]}"/>${k === 'm-back' ? '<path d="M12 5.6v8.2" fill="none" stroke="var(--well)" stroke-width=".8"/>' : ''}</svg>`;
  };
  return { READY, readyMark, readyCard, ticks, muscleOf, MI, settingsPage, back, I, G, P, D, fmt, setTxt, dots, loadedBar, habitTile, habits, exRow, exList, status, tabs, dock, offline, toast, phoneTab, phoneSub, desk, banners, todayPhone, todayDesk, errorCard, weeksStrip, WEEKS, PLATES };
})();
