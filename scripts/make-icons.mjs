// Generates the PWA icons (a yellow plate with a bore on the rubber background) into public/icons/.
// Node built-ins only. Colours are read from src/app/tokens.css so they never drift.
// Run: node scripts/make-icons.mjs
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const css = readFileSync(new URL('../src/app/tokens.css', import.meta.url), 'utf8');
function token(name) {
  const m = css.match(new RegExp(`${name}:\\s*#([0-9A-Fa-f]{6})`));
  if (!m) throw new Error(`token ${name} not found in tokens.css`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
}
const BG = token('--background');
const PLATE = token('--accent');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Plate: disc of radius `outer` with a bore of radius `inner` (both fractions of the icon size),
// 4x4 supersampling for smooth edges. No transparency: iOS and maskable icons want a full bleed.
function render(size, outer, inner) {
  const px = Buffer.alloc(size * size * 3);
  const c = size / 2;
  const n = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const d = Math.hypot(x + (sx + 0.5) / n - c, y + (sy + 0.5) / n - c) / size;
          if (d <= outer && d >= inner) hit++;
        }
      }
      const t = hit / (n * n);
      for (let i = 0; i < 3; i++)
        px[(y * size + x) * 3 + i] = Math.round(BG[i] * (1 - t) + PLATE[i] * t);
    }
  }
  return png(size, px);
}

const dir = new URL('../public/icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
const files = [
  ['icon-192.png', 192, 0.34, 0.1],
  ['icon-512.png', 512, 0.34, 0.1],
  // maskable: everything inside the central 80 % safe zone (radius 0.4)
  ['icon-maskable-512.png', 512, 0.28, 0.085],
  ['apple-touch-icon.png', 180, 0.34, 0.1],
];
for (const [name, size, outer, inner] of files) {
  writeFileSync(new URL(name, dir), render(size, outer, inner));
  console.log('wrote public/icons/' + name);
}
