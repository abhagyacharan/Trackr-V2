// Fails if any custom property differs between docs/design/tokens.css (source of truth)
// and src/app/tokens.css (the copy the app uses, minus @font-face).
import { readFileSync } from 'node:fs';

const FILES = ['docs/design/tokens.css', 'src/app/tokens.css'];

function parse(path) {
  const text = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Map();
  const stack = [];
  let buf = '';
  for (const ch of text) {
    if (ch === '{') {
      stack.push(buf.trim().replace(/\s+/g, ' '));
      buf = '';
    } else if (ch === '}') {
      stack.pop();
      buf = '';
    } else if (ch === ';') {
      const m = buf.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/);
      if (m) out.set(`${stack.join(' > ')} :: ${m[1]}`, m[2].replace(/\s+/g, ' '));
      buf = '';
    } else buf += ch;
  }
  // last declaration without trailing semicolon
  const m = buf.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/);
  if (m) out.set(`${stack.join(' > ')} :: ${m[1]}`, m[2].replace(/\s+/g, ' '));
  return out;
}

const [a, b] = FILES.map(parse);
const problems = [];
for (const [k, v] of a) {
  if (!b.has(k)) problems.push(`missing in ${FILES[1]}: ${k}`);
  else if (b.get(k) !== v)
    problems.push(`differs: ${k}\n    ${FILES[0]}: ${v}\n    ${FILES[1]}: ${b.get(k)}`);
}
for (const k of b.keys()) if (!a.has(k)) problems.push(`extra in ${FILES[1]}: ${k}`);

if (problems.length) {
  console.error(`Token files differ:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Tokens match (${a.size} custom properties).`);
