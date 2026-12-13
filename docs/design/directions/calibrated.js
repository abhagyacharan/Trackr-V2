/* Markup for the Calibrated round: b1 (as asked), b2 (Chalk), b3 (Platform).
   Set window.VARIANT = 1 | 2 | 3 before loading. */
(() => {
  const { D, fmt, set, icon, tabs } = TR;
  const V = window.VARIANT || 1;
  document.documentElement.classList.add('v' + V);

  const loadedBar = () => {
    const colours = ['var(--pr-fill)', 'var(--act-fill)', 'var(--accent)', 'var(--good)'];
    const cy = 32;
    let s = `<rect x="0" y="${cy - 3}" width="150" height="6" rx="3" fill="var(--muted)" opacity=".55"/>`;
    s += `<rect x="14" y="${cy - 10}" width="8" height="20" rx="2" fill="var(--muted)"/>`;
    let x = 26;
    for (let i = 0; i < D.streakWeeks; i++) {
      s += `<rect x="${x}" y="2" width="17" height="60" rx="4" fill="${colours[i % 4]}"/><rect x="${x + 6.5}" y="8" width="4" height="48" rx="2" fill="rgba(0,0,0,.18)"/>`;
      x += 20;
    }
    const h = 60 * D.week.done / D.week.target;
    s += `<rect x="${x + 1}" y="3" width="15" height="58" rx="4" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/>`;
    s += `<rect x="${x}" y="${62 - h}" width="17" height="${h}" rx="4" fill="var(--accent)"/>`;
    const days = D.week.labels.map((l, d) => `<span class="${D.week.trained.includes(d) ? 'on' : ''}${d === D.week.today ? ' now' : ''}"><i></i>${l}</span>`).join('');
    return `<div class="barwrap"><div class="barrow"><svg viewBox="0 0 150 64" role="img" aria-label="${D.streakWeeks}-week streak, ${D.week.done} of ${D.week.target} gym days this week">${s}</svg><div class="days">${days}</div></div>
      <div class="cap"><b>${D.streakWeeks}-week streak</b><span>${D.week.done} of ${D.week.target} this week</span></div></div>`;
  };

  const habits = () => {
    const extra = (D.moreHabits || []).length;
    return `<div class="sec-h"><h3>Habits</h3>${extra ? `<button class="more">Show all ${D.habits.length + extra}</button>` : ''}</div>
      <div class="habits-grid" role="group" aria-label="Habits today">${D.habits.slice(0, 4).map((h) => `<span class="hpill${h.done ? ' done' : ''}" role="checkbox" aria-checked="${h.done}"><span class="ring">${h.done ? icon('check') : ''}</span>${h.name}</span>`).join('')}</div>`;
  };
  const workoutHead = () => `<div class="sec-h"><h3>Workout</h3><span class="cnt">${D.exercises.length} exercises</span></div>`;

  /* B1, B2: the list from B */
  const row = (e) => {
    const last = e.last ? `Last ${set(e.last, e.kind)} · ${e.last.when}` : 'Not logged yet';
    let r = '';
    if (e.today) r = `<div class="r">${e.today.pr ? '<span class="disc" aria-hidden="true">PR</span>' : ''}<div><span class="num">${set(e.today, e.kind)}</span><small>${e.today.sets} sets today${e.today.pr ? ' · PR' : ''}</small></div></div>`;
    else if (!e.last) r = '<div class="r"><span class="new">First log</span></div>';
    else r = `<div class="r">${icon('right')}</div>`;
    return `<div class="ex${e.today && e.today.pr ? ' is-pr' : ''}"><div><div class="nm">${e.name}</div><div class="last">${last}${e.kind === 'db' ? ' · kg each' : ''}</div></div>${r}</div>`;
  };
  const list = () => `<div class="list">${D.exercises.map(row).join('')}</div>`;

  /* B3: attempt board, last vs today */
  const brow = (e) => {
    const lastc = e.last ? set(e.last, e.kind).replace(' reps', '') : '–';
    const todc = e.today
      ? `<div class="todc">${set(e.today, e.kind).replace(' reps', '')}<small>${e.today.pr ? '<span class="mini-lights"><i></i><i></i><i></i></span> PR' : `${e.today.sets} sets`}</small></div>`
      : `<div class="todc empty">${e.last ? '—' : 'New'}</div>`;
    const sub = e.kind === 'bw' ? 'reps' : e.kind === 'db' ? 'kg each' : 'kg';
    return `<div class="bx"><div class="nm">${e.name}<small>${sub}${e.last ? ' · ' + e.last.when : ''}</small></div><div class="lastc">${lastc}</div>${todc}</div>`;
  };
  const board = () => `<div class="board"><div class="bh"><span>Lift</span><span>Last</span><span>Today</span></div>${D.exercises.map(brow).join('')}</div>`;

  const lifts = () => (V === 3 ? board() : list());
  const header = () => `<div class="top"><h1>${D.day}</h1><div class="meta"><b>${D.pos}</b><br>${D.dateShort}</div><button class="btn btn-secondary">${icon('swap')}Change</button></div>`;
  const dock = () => `<div class="fade"></div><div class="dock"><nav class="island" aria-label="Main">${tabs()}</nav><button class="plus" aria-label="Add exercise">${icon('plus')}</button></div>`;

  const NAMES = {
    1: ['B1 · Calibrated', 'B as you asked: habits under the streak, then the lifts; a floating tab island with its own + button; C\'s desktop layout in B\'s colours.'],
    2: ['B2 · Calibrated Chalk', 'Light first. Each split day wears its own plate colour: Push is blue, so Today\'s header and the desktop panel are blue. Pull might be green, Legs red.'],
    3: ['B3 · Calibrated Platform', 'Meet night. Darker, the lifts read like an attempt board (last vs today), and a PR lights the three white judge lights.'],
  };

  window.DIRECTION = {
    name: NAMES[V][0],
    line: NAMES[V][1],
    today: () => `
      <div class="scr rubber">
        <div class="body">
          ${V === 2 ? `<div class="dayhero"><div class="status">18:42</div>${header()}</div>` : `<div class="status" style="margin:0 -16px">18:42</div>${header()}`}
          ${loadedBar()}
          ${habits()}
          ${workoutHead()}
          ${lifts()}
        </div>
        ${dock()}
      </div>`,
    sheet: () => {
      const s = D.sheet;
      return `
      <div class="scrim"></div>
      <section class="sheet sheet-lean" role="dialog" aria-label="Log ${s.name}">
        <div class="grab"></div>
        <div class="sh-head"><div><h2>${s.name}</h2><p>${s.unit} <span class="chip">Today ${icon('down')}</span></p></div><button class="btn btn-ghost">Done</button></div>
        <div class="dial">
          <div><label>Weight · ${s.unit}</label><span class="num">${fmt(s.w)}</span><div class="pm"><button aria-label="Less weight">${icon('minus')}</button><button aria-label="More weight">${icon('plus')}</button></div></div>
          <div><label>Reps</label><span class="num">${s.r}</span><div class="pm"><button aria-label="Fewer reps">${icon('minus')}</button><button aria-label="More reps">${icon('plus')}</button></div></div>
        </div>
        <p class="lab">Today's sets</p>
        <div class="setrow">${s.todaySets.map((x) => `<span class="${x.pr ? 'pr' : ''}"${x.pr ? ' aria-label="' + set(x) + ', PR"' : ''}>${set(x)}</span>`).join('')}</div>
        <button class="btn btn-primary log">Log set</button>
      </section>`;
    },
    desktop: () => `
      <div class="dkc">
        <aside class="panel${V === 1 ? ' rubber' : ''}">
          <div class="wm"><i></i>Trackr</div>
          <p class="date">${D.dateLong}</p>
          <h1>${D.day}</h1>
          <div class="dsub"><span>${D.pos}</span><button class="btn btn-secondary">${icon('swap')}Change day</button></div>
          ${V === 2 ? '' : loadedBar()}
          ${V === 2 ? '' : habits()}
          <nav aria-label="Main">${tabs()}</nav>
        </aside>
        <main>
          <div class="top"><h2>Workout</h2><button class="btn btn-primary">${icon('plus')}Add exercise</button></div>
          <div>${lifts()}</div>
          <div>
            ${V === 2 ? `${loadedBar()}<p class="hab-h">Habits</p>${habits()}` : ''}
            <div class="card" style="margin-top:${V === 2 ? 6 : 0}px;background:var(--surface)"><p class="t-sm muted">Next up after today</p><p class="t-lg">${D.nextAfter}</p><p class="t-xs muted">Skip a day and it waits for you.</p></div>
            ${V === 2 ? `<p class="daykey"><i style="background:#2F67D8"></i>Push <i style="background:#3BA55C"></i>Pull <i style="background:#D8322C"></i>Legs <i style="background:#F4C430"></i>Upper</p>` : ''}
          </div>
        </main>
      </div>`,
    extraTokens: () => `<section><h3>Plates (named roles)${V === 2 ? ' and day colours' : ''}</h3><div class="row">
      <span class="chip" style="background:var(--pr-fill);color:#fff">plate red · PR</span>
      <span class="chip" style="background:var(--act-fill);color:#fff">plate blue · activity</span>
      <span class="chip" style="background:var(--accent);color:var(--on-accent)">plate yellow · action</span>
      <span class="chip" style="background:var(--good);color:var(--on-accent)">plate green · done, synced</span>
      ${V === 2 ? '<span class="chip" style="background:var(--day);color:var(--on-day)">day colour · this split day (Push)</span>' : ''}
      ${V === 3 ? '<span class="chip"><span class="mini-lights"><i></i><i></i><i></i></span> judge lights · PR</span>' : ''}</div></section>`,
  };
  TR.boot();
})();
