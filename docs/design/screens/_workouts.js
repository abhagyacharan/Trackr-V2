/* M8 workouts: sample data, the heart rate chart and the running bar, shared by 3a, 3b, 3c, 3d and 3e.
   The heart rate line is made up, and every number shown about it (average, highest, falls) is worked out from it,
   so the text and the chart always agree. */
window.W = (() => {
  Object.assign(A.P, {
    play: 'M6 3l14 9-14 9V3Z', pause: 'M14 4h4v16h-4ZM6 4h4v16H6Z', stop: 'M6 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  });
  const { I } = A;
  const KINDS = ['Weight training', 'Running', 'Walking', 'Cycling', 'Swimming', 'Badminton', 'Other'];

  /* a finished Push session: [lift, last time, sets as [minute, text, pr]] */
  const LIFTS = [
    { name: 'Push-ups', last: '22 reps', when: 'Mon 30 Nov', best: '25 reps', sets: [[2, '25'], [4.5, '22'], [7, '20']] },
    { name: 'Incline dumbbell press', last: '17.5 × 8', when: 'Mon 30 Nov', best: '20 × 6', pr: true, each: true, sets: [[11, '17.5 × 8'], [14, '20 × 6', true], [17.5, '20 × 6'], [21, '20 × 5']] },
    { name: 'Bench press', last: '62.5 × 5', when: 'Mon 7 Dec', best: '62.5 × 5', sets: [[26, '62.5 × 5'], [29.5, '62.5 × 5'], [33, '62.5 × 5'], [36.5, '62.5 × 4']] },
    { name: 'Overhead press', last: '37.5 × 6', when: 'Mon 7 Dec', best: '37.5 × 6', sets: [[41, '37.5 × 6'], [44, '37.5 × 6'], [47, '37.5 × 5']] },
    { name: 'Cable lateral raise', last: '7.5 × 12', when: 'Mon 30 Nov', best: '7.5 × 12', sets: [[50.5, '7.5 × 12'], [52.5, '7.5 × 12'], [54.5, '7.5 × 12']] },
    { name: 'Triceps pushdown', last: null, best: '25 × 12', sets: [[58, '25 × 12'], [60.5, '25 × 10']] },
  ];
  const PUSH = [30, 34, 44, 38, 24, 26];           /* how hard each lift drives the heart rate */
  const MIN = 64, STEP = 0.25;                       /* minutes, one value per 15 s */
  const SETS = LIFTS.flatMap((l, li) => l.sets.map(([t, txt, pr], i) => ({ t, txt, pr: !!pr, li, n: i + 1, lift: l.name })));
  const wob = (i) => 2.2 * Math.sin(i * 1.7) + 1.6 * Math.sin(i * 0.63);
  const HR = Array.from({ length: MIN / STEP + 1 }, (_, i) => {
    const t = i * STEP;
    let v = 92 + 12 * (1 - Math.exp(-t / 8));
    for (const s of SETS) { const d = t - s.t; if (d >= -0.75 && d < 0) v += PUSH[s.li] * (d + 0.75) / 0.75; else if (d >= 0) v += PUSH[s.li] * Math.exp(-d / 1.15); }
    return Math.round(v + wob(i));
  });
  const at = (t) => HR[Math.min(HR.length - 1, Math.round(t / STEP))];
  const peak = (s) => Math.max(at(s.t - 0.25), at(s.t), at(s.t + 0.25));
  SETS.forEach((s) => { s.peak = peak(s); s.fall = s.peak - at(s.t + 1); });
  const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  const stats = { avg: mean(HR), max: Math.max(...HR), fall: mean(SETS.map((s) => s.fall)) };
  LIFTS.forEach((l, li) => { const s = SETS.filter((x) => x.li === li); l.peak = Math.max(...s.map((x) => x.peak)); l.fall = mean(s.map((x) => x.fall)); });
  const RUN = Array.from({ length: 32 * 4 + 1 }, (_, i) => Math.round(96 + 58 * (1 - Math.exp(-i / 14)) + 6 * Math.sin(i / 13) + wob(i) * 0.8));
  const runStats = { avg: mean(RUN), max: Math.max(...RUN) };

  /* the line, plate blue (a Fitbit number); each set an ink square under the axis, a PR set a red one with "PR";
     the chosen set gets a crosshair, and its numbers are said in text under the chart */
  const hrChart = ({ data = HR, sets = SETS, sel = null, w = 334, h = 190, from = '17:31', to = '18:35', label }) => {
    const pl = 34, pr = 6, pt = 14, pb = 42, last = data.length - 1;
    const lo = Math.floor((Math.min(...data) - 4) / 10) * 10, hi = Math.ceil((Math.max(...data) + 2) / 10) * 10;
    const X = (i) => pl + (i * (w - pl - pr)) / last, Y = (v) => pt + (h - pt - pb) * (1 - (v - lo) / (hi - lo));
    const mid = Math.round((lo + hi) / 20) * 10, base = h - pb;
    let s = [lo, mid, hi].map((v) => `<text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    s += `<line class="axis" x1="${pl}" x2="${w - pr}" y1="${base}" y2="${base}"/>`;
    const sx = (x) => X(x.t / STEP);
    if (sel !== null) s += `<line x1="${sx(sets[sel])}" x2="${sx(sets[sel])}" y1="${pt - 6}" y2="${base}" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    s += `<polyline class="ln hr" points="${data.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`;
    sets.forEach((x, i) => {
      const on = i === sel, z = on ? 11 : 8;
      s += `<rect x="${sx(x) - z / 2}" y="${base + 10 - z / 2}" width="${z}" height="${z}" rx="2" fill="${x.pr ? 'var(--pr-fill)' : 'var(--ink)'}"${sel !== null && !on ? ' opacity=".5"' : ''}/>`;
    });
    if (sel !== null) s += `<circle cx="${sx(sets[sel])}" cy="${Y(at(sets[sel].t))}" r="6" fill="var(--act)" stroke="var(--surface)" stroke-width="2"/>`;
    s += `<text x="${pl}" y="${h - 6}">${from}</text><text x="${w - pr}" y="${h - 6}" text-anchor="end">${to}</text>`;
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${s}</svg>`;
  };

  /* every tab while an activity runs: above the island on the phone, at the bottom of the panel on desktop */
  const pblur = (cls = '') => `<div class="pblur ${cls}" aria-hidden="true">${'<i></i>'.repeat(6)}</div>`;
  const runBar = (kind = 'Push', time = '38:12', rest = '1:24', paused = false) => `${pblur('runblur')}<a class="runbar" href="3c-running.html" aria-label="Back to ${kind}, ${paused ? 'paused at' : 'running for'} ${time}"><span class="live${paused ? ' off' : ''}" aria-hidden="true">${I(paused ? 'pause' : 'clock')}</span><span class="grow"><b>${kind}</b><span>${paused ? 'Paused' : rest ? `Last set ${rest} ago` : 'Running'}</span></span><span class="num">${time}</span>${I('right')}</a>`;

  const PAST = [
    { k: 'Push', d: 'Today, 17:31', t: '1 h 04', m: '19 sets · 3,605 kg', pr: 1 },
    { k: 'Running', d: 'Fri 11 Dec, 07:10', t: '32 min', m: `avg ${runStats.avg} bpm`, run: true },
    { k: 'Lower', d: 'Thu 10 Dec, 18:02', t: '1 h 12', m: '17 sets · 6,240 kg' },
    { k: 'Upper', d: 'Mon 7 Dec, 18:15', t: '58 min', m: '18 sets · 4,115 kg', pr: 2 },
    { k: 'Badminton', d: 'Sun 6 Dec, 10:00', t: '1 h 30', m: 'avg 131 bpm', run: true },
    { k: 'Legs', d: 'Fri 4 Dec, 18:20', t: '1 h 08', m: '16 sets · 7,480 kg', pr: 1 },
    { k: 'Pull', d: 'Wed 2 Dec, 18:05', t: '1 h 01', m: '18 sets · 3,950 kg' },
    { k: 'Push', d: 'Mon 30 Nov, 18:11', t: '1 h 08', m: '18 sets · 3,380 kg' },
  ];
  const pastRow = (p) => `<a class="row wk" href="3d-summary.html${p.run ? '?state=run' : ''}"><span class="grow"><span class="nm">${p.k}</span><span class="sub">${p.d}</span></span><span class="wv"><span class="num">${p.t}</span><small>${p.m}${p.pr ? ` · <b>${p.pr} PR${p.pr > 1 ? 's' : ''}</b>` : ''}</small></span>${I('right')}</a>`;

  const overlay = (v, label, html) => `<div class="scrim"></div><section class="${v === 'desktop' ? 'dialog' : 'sheet'}" role="dialog" aria-modal="true" aria-label="${label}"><div class="grab" aria-hidden="true"></div>${html}</section>`;
  return { KINDS, LIFTS, SETS, HR, RUN, stats, runStats, hrChart, pblur, runBar, PAST, pastRow, overlay };
})();
