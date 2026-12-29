// Builds the install icons (PNG) in public/icons from the same shapes as public/favicon.svg.
// It runs before `npm run dev` and `npm run build` (npm "pre" scripts) and needs only Node's zlib.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'icons');

const BG = [0x0b, 0x0d, 0x10];
const AMBER = [0xe2, 0xb3, 0x5a];

// Geometry in the 64 x 64 viewBox of favicon.svg.
const N_POLY = [
  [17, 48], [17, 16], [24.2, 16], [39.8, 36.4], [39.8, 16],
  [47, 16], [47, 48], [39.8, 48], [24.2, 27.6], [24.2, 48],
];

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// True when the point is inside a rounded rectangle (x0..x1, y0..y1) with corner radius r.
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hw = (x1 - x0) / 2 - r;
  const hh = (y1 - y0) / 2 - r;
  const qx = Math.abs(x - cx) - hw;
  const qy = Math.abs(y - cy) - hh;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= r;
}

// The border is the 2-unit stroke of the rounded square at x=3..61, y=3..61, rx=11.
function onShape(x, y) {
  const border = inRoundRect(x, y, 2, 2, 62, 62, 12) && !inRoundRect(x, y, 4, 4, 60, 60, 10);
  return border || inPoly(x, y, N_POLY);
}

// maskable: the same drawing scaled to 72 % around the centre, so it fits the safe zone of any icon mask.
function sample(x, y, maskable) {
  if (maskable) {
    x = 32 + (x - 32) / 0.72;
    y = 32 + (y - 32) / 0.72;
  }
  return onShape(x, y) ? 1 : 0;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, maskable) {
  const rgb = Buffer.alloc(size * size * 3);
  const SS = 4; // 4 x 4 samples per pixel for smooth edges
  const unit = 64 / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          hits += sample((px + (sx + 0.5) / SS) * unit, (py + (sy + 0.5) / SS) * unit, maskable);
        }
      }
      const a = hits / (SS * SS);
      const o = (py * size + px) * 3;
      for (let c = 0; c < 3; c++) rgb[o + c] = Math.round(BG[c] + (AMBER[c] - BG[c]) * a);
    }
  }
  return encodePng(size, size, rgb);
}

mkdirSync(OUT, { recursive: true });
const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
];
for (const [name, size, maskable] of icons) {
  const png = renderIcon(size, maskable);
  writeFileSync(join(OUT, name), png);
  console.log(`icons: wrote public/icons/${name} (${size}x${size}, ${png.length} bytes)`);
}
