// Builds review.html (diagrams rendered) from the flow markdown files. Run: node docs/design/flows/build-review.mjs docs/design/flows
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const files = [
  ['overview', 'Overview', 'README.md'],
  ['area-0', '0 Sign-in', '00-auth-onboarding.md'],
  ['area-1', '1 Today', '01-today-log.md'],
  ['area-2', '2 Progress', '02-progress.md'],
  ['area-3', '3 Activity', '03-activity.md'],
  ['area-4', '4 Settings', '04-settings.md'],
];
const blocks = files.map(([id, , f]) =>
  `<section id="${id}" class="md"><script type="text/markdown">\n${readFileSync(join(dir, f), 'utf8')}\n</script></section>`).join('\n');
const nav = files.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trackr V2 flows</title>
<meta name="claude:search" content="Review page for the user flows of a phone-first gym tracker: flowchart diagrams for sign-in, logging lifts, progress, activity and settings, with a screen inventory and tap counts. Black and white with a mint accent, rendered from Markdown with Mermaid diagrams. Also called a UX flow map or screen list.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0c0c0c);--ink:light-dark(#111,#f2f2f2);--mut:light-dark(#555,#aaa);--line:light-dark(#ddd,#333);--mint:#b8f5d0;--mintink:light-dark(#0c0c0c,#b8f5d0)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
header{background:var(--mint);color:#0c0c0c;padding:40px 16px 28px}
header div,main,nav div{max-width:1240px;margin:0 auto}
h1,h2,h3{font-family:"Space Grotesk",system-ui,sans-serif;line-height:1.05}
header h1{font-size:clamp(32px,6vw,52px);margin:0 0 10px}
header p{margin:0;max-width:70ch}
nav{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line)}
nav div{display:flex;gap:4px;overflow-x:auto;padding:6px 16px}
nav a{flex:none;color:var(--ink);text-decoration:none;padding:10px 12px;border-radius:6px;font-weight:600;font-size:15px}
nav a:hover,nav a:focus-visible{background:var(--mint);color:#0c0c0c;outline:none}
main{padding:0 16px 80px}
section{border-bottom:1px solid var(--line);padding:32px 0}
section h1{font-size:clamp(28px,4vw,40px);margin:0 0 8px}
section h2{font-size:24px;margin:36px 0 10px}
blockquote{margin:0;color:var(--mut);font-size:15px}
p,li{max-width:75ch}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:6px;margin:12px 0}
table{border-collapse:collapse;font-size:14px;line-height:1.4}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}
th{background:light-dark(#f4f4f4,#1a1a1a);white-space:nowrap}
.inv table{min-width:1500px}.inv td:nth-child(1){font-weight:600;white-space:nowrap}
code{font-size:13px;background:light-dark(#f2f2f2,#1d1d1d);padding:1px 4px;border-radius:4px;overflow-wrap:anywhere}
strong{color:var(--mintink)}
.diagram{border:1px solid var(--line);border-radius:8px;padding:16px;overflow-x:auto;margin:12px 0;background:light-dark(#fff,#111)}
.diagram svg{max-width:100%;height:auto;margin:0 auto;display:block}
.wait{color:var(--mut);font-size:14px}
</style></head><body>
<header><div><h1>Trackr V2 flows</h1><p>How people move through Trackr, phone first: 30 screens, sheets and dialogs in five areas, with every unhappy branch, the data each screen shows, and the taps each task takes. Approved 2026-12-13.</p></div></header>
<nav aria-label="Sections"><div>${nav}</div></nav>
<main><p class="wait" id="wait">Loading the renderer…</p>
${blocks}
</main>
<script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"></script>
<script>
{
  const root = document.documentElement;
  const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  let n = 0;
  const renderer = new marked.Renderer();
  renderer.code = (code, lang) => {
    const text = typeof code === 'object' ? code.text : code;
    const l = typeof code === 'object' ? code.lang : lang;
    if (l === 'mermaid') return '<div class="diagram" data-src="' + encodeURIComponent(text) + '"></div>';
    return '<pre><code>' + text.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])) + '</code></pre>';
  };
  for (const s of document.querySelectorAll('section.md')) {
    const md = s.querySelector('script').textContent;
    s.innerHTML = marked.parse(md, { renderer });
    for (const t of s.querySelectorAll('table')) {
      const w = document.createElement('div');
      w.className = 'scroll' + (t.rows[0].cells.length > 6 ? ' inv' : '');
      t.replaceWith(w); w.append(t);
    }
  }
  document.getElementById('wait').remove();
  const draw = async () => {
    mermaid.initialize({ startOnLoad: false, theme: dark() ? 'dark' : 'neutral', securityLevel: 'strict', flowchart: { htmlLabels: true, curve: 'basis' } });
    for (const d of document.querySelectorAll('.diagram')) {
      try {
        const { svg } = await mermaid.render('m' + (n++), decodeURIComponent(d.dataset.src));
        d.innerHTML = svg;
      } catch (e) { d.textContent = 'Diagram error: ' + e.message; }
    }
  };
  draw();
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}
</script>
</body></html>`;
writeFileSync(join(dir, 'review.html'), html);
console.log('ok', html.length);
