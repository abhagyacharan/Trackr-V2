// Fails on spacing utilities that produce no CSS. globals.css replaces Tailwind's spacing scale
// with the token scale (--spacing-*: initial), so `w-10` or `min-h-9` silently does nothing.
// Use a defined key (globals.css `--spacing-<key>`) or an arbitrary value such as `w-[40px]`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync('src/app/globals.css', 'utf8');
const keys = new Set([...css.matchAll(/--spacing-([\w.-]+)\s*:/g)].map((m) => m[1]));
keys.add('auto').add('full').add('screen').add('fit').add('min').add('max');

const UTIL =
  /(?:^|[\s"'`:!])-?(w|h|min-w|min-h|max-w|max-h|size|p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|ms|me|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|left|right|bottom|start|end|translate-x|translate-y|basis|scroll-m[trblxy]?|scroll-p[trblxy]?)-(\d+(?:\.\d+)?)(?=[\s"'`]|$)/g;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(tsx|ts)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield path;
  }
}

const bad = [];
for (const path of files('src')) {
  readFileSync(path, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (/^\s*(\/\/|\*)/.test(line)) return; // comments
      for (const m of line.matchAll(UTIL)) {
        if (!keys.has(m[2])) bad.push(`${path}:${i + 1}  ${m[1]}-${m[2]}`);
      }
    });
}

if (bad.length) {
  console.error(
    `Spacing classes with no CSS (the scale is tokens only: ${[...keys].join(', ')}):\n` +
      bad.map((b) => `  ${b}`).join('\n'),
  );
  process.exit(1);
}
console.log(`Spacing classes OK (scale: ${keys.size} keys).`);
