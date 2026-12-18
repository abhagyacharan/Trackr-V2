/* Trackr charts: our own small SVGs (no chart library). Rules from DESIGN.md and the dataviz method:
   one series per chart, so no legend; colour by job (ink line for strength, plate red marks PR days,
   plate blue bars for activity); 2 px line, ≥ 8 px markers with a 2 px surface ring; bars with 4 px rounded
   data ends on the baseline and ≥ 2 px gaps; one recessive baseline, no gridlines; 3 y labels at most;
   a selected point shows a crosshair and tooltip (hover on desktop, tap on phone). Every chart has a
   text/table equivalent on the page (best by reps, history, the day list), so nothing is colour-only. */
window.CH = (() => {
  const sx = (i, n, x0, x1) => (n === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1));
  const fmtN = (n) => n.toLocaleString('en-GB');

  /* line: pts = [{ l: '7 Dec', y: 72.9, pr: true }], sel = index of the selected point */
  const line = ({ pts, w = 358, h = 200, unit = 'kg', sel = null, ticks = null, xl = null, label = 'chart' }) => {
    const pl = 34, pr = 10, pt = 14, pb = 26;
    const ys = pts.map((p) => p.y);
    const lo = Math.floor((Math.min(...ys) - 2) / 5) * 5, hi = Math.ceil((Math.max(...ys) + 2) / 5) * 5;
    const Y = (v) => pt + (h - pt - pb) * (1 - (v - lo) / (hi - lo));
    const X = (i) => sx(i, pts.length, pl, w - pr);
    const t = ticks || [lo, Math.round((lo + hi) / 2), hi];
    let s = t.map((v) => `<text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    s += `<line class="axis" x1="${pl}" x2="${w - pr}" y1="${h - pb}" y2="${h - pb}"/>`;
    (xl || [[0, pts[0].l], [pts.length - 1, pts[pts.length - 1].l]]).forEach(([i, l]) => { s += `<text x="${X(i)}" y="${h - 6}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${l}</text>`; });
    s += `<polyline class="ln" points="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>`;
    pts.forEach((p, i) => { if (p.pr) s += `<circle class="pr" cx="${X(i)}" cy="${Y(p.y)}" r="5"/>`; });
    const last = pts.length - 1;
    if (!pts[last].pr) s += `<circle class="pt" cx="${X(last)}" cy="${Y(pts[last].y)}" r="4.5"/>`;
    if (sel !== null) {
      const p = pts[sel], x = X(sel), y = Y(p.y);
      const tw = 118, tx = Math.min(Math.max(x - tw / 2, pl), w - pr - tw);
      s += `<line x1="${x}" x2="${x}" y1="${pt - 4}" y2="${h - pb}" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
      s += `<circle cx="${x}" cy="${y}" r="7" fill="${p.pr ? 'var(--pr-fill)' : 'var(--ink)'}" stroke="var(--surface)" stroke-width="2"/>`;
      const ty = y > 70 ? y - 58 : y + 14;
      s += `<g><rect x="${tx}" y="${ty}" width="${tw}" height="44" rx="6" fill="var(--ink)"/><text x="${tx + 10}" y="${ty + 18}" style="fill:var(--background);font-weight:800;font-size:15px">${p.y.toFixed(1)} ${unit}${p.pr ? ' · PR' : ''}</text><text x="${tx + 10}" y="${ty + 35}" style="fill:var(--background);opacity:.8">${p.l}${p.set ? ` · ${p.set}` : ''}</text></g>`;
    }
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${s}</svg>`;
  };

  /* bars: days = [{ l: 'M', v: 8412, gym: true }], sel = selected index, avg = dashed line */
  const bars = ({ days, w = 358, h = 190, sel = null, avg = null, label = 'chart', every = 1 }) => {
    const pl = 4, pr = 4, pt = 22, pb = 40;
    const max = Math.max(...days.map((d) => d.v), avg || 0) * 1.08;
    const n = days.length, slot = (w - pl - pr) / n, gap = Math.max(2, slot * (n > 10 ? 0.22 : 0.34)), bw = slot - gap;
    const Y = (v) => pt + (h - pt - pb) * (1 - v / max);
    const base = h - pb;
    let s = `<line class="axis" x1="${pl}" x2="${w - pr}" y1="${base}" y2="${base}"/>`;
    days.forEach((d, i) => {
      const x = pl + i * slot + gap / 2, y = Y(d.v), r = Math.min(4, bw / 2);
      const hgt = Math.max(base - y, r);
      s += `<path class="bar${sel === null ? '' : i === sel ? ' sel' : ''}" ${sel !== null && i !== sel ? 'opacity=".55"' : ''} d="M${x},${base} V${base - hgt + r} Q${x},${base - hgt} ${x + r},${base - hgt} H${x + bw - r} Q${x + bw},${base - hgt} ${x + bw},${base - hgt + r} V${base} Z"/>`;
      if (d.gym) s += `<rect class="gym" x="${x + bw / 2 - 4}" y="${base + 6}" width="8" height="8" rx="2"/>`;
      if (i % every === 0 || i === n - 1) s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle"${i === sel ? ' style="fill:var(--ink);font-weight:800"' : ''}>${d.l}</text>`;
    });
    if (avg) s += `<line class="avg" x1="${pl}" x2="${w - pr}" y1="${Y(avg)}" y2="${Y(avg)}"/><text x="${pl}" y="${Y(avg) - 6}" text-anchor="start">avg ${fmtN(avg)}</text>`;
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${s}</svg>`;
  };

  const spark = (vals) => {
    const lo = Math.min(...vals), hi = Math.max(...vals), w = 72, h = 28;
    const pts = vals.map((v, i) => [2 + (i * (w - 4)) / (vals.length - 1), h - 3 - ((h - 6) * (v - lo)) / (hi - lo || 1)]);
    const e = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline class="ln" points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}"/><circle class="end" cx="${e[0]}" cy="${e[1]}" r="3"/></svg>`;
  };

  /* strip (M7, 1g): 14 days as dots on a zoomed scale, your normal as a dashed line inside a shaded band (the range that
     still counts as normal), today the last dot, larger and ringed, and labelled "Today" in text. A missing day (null)
     is a short dashed stub on the baseline. Plate blue: these are Fitbit numbers. */
  const strip = ({ vals, normal, band, w = 326, h = 64, first = '30 Nov', label = 'strip', bandFill = 'var(--well)' }) => {
    const pl = 6, pr = 6, pt = 8, pb = 20;
    const known = vals.filter((v) => v !== null);
    const lo = Math.min(...known, normal - band) - band * 0.3, hi = Math.max(...known, normal + band) + band * 0.3;
    const Y = (v) => pt + (h - pt - pb) * (1 - (v - lo) / (hi - lo));
    const X = (i) => sx(i, vals.length, pl + 6, w - pr - 6);
    let s = `<rect x="${pl}" y="${Y(normal + band)}" width="${w - pl - pr}" height="${Y(normal - band) - Y(normal + band)}" rx="4" fill="${bandFill}" stroke="var(--hairline)" stroke-width="1"/>`;
    s += `<line class="avg" x1="${pl}" x2="${w - pr}" y1="${Y(normal)}" y2="${Y(normal)}"/>`;
    const last = vals.length - 1;
    vals.forEach((v, i) => {
      if (v === null) { s += `<line x1="${X(i)}" x2="${X(i)}" y1="${h - pb - 10}" y2="${h - pb}" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="2 2"/>`; return; }
      s += i === last ? `<circle cx="${X(i)}" cy="${Y(v)}" r="6" fill="var(--act)" stroke="var(--surface)" stroke-width="2"/>` : `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="var(--act-fill)"/>`;
    });
    s += `<text x="${pl}" y="${h - 4}" text-anchor="start">${first}</text><text x="${w - pr}" y="${h - 4}" text-anchor="end" style="fill:var(--ink);font-weight:800">Today</text>`;
    return `<svg class="chart strip" viewBox="0 0 ${w} ${h}" width="${w}" role="img" aria-label="${label}">${s}</svg>`;
  };

  return { line, bars, spark, strip, fmtN };
})();
