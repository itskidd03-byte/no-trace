import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

export function cssColor(n: number): string {
  return '#' + Math.max(0, Math.min(0xffffff, n)).toString(16).padStart(6, '0');
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finish(key: string, canvas: HTMLCanvasElement, opts: { repeat?: boolean; srgb?: boolean; aniso?: number } = {}): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat !== false) {
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = opts.aniso ?? 8;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, seed: number, dark = true): void {
  const r = rng(seed);
  for (let i = 0; i < amount; i++) {
    const x = r() * size, y = r() * size, w = 1 + r() * 3, h = 1 + r() * 3;
    ctx.fillStyle = dark ? `rgba(0,0,0,${0.03 + r() * 0.09})` : `rgba(255,255,255,${0.02 + r() * 0.07})`;
    ctx.fillRect(x, y, w, h);
  }
}

export function concreteTexture(base = '#7d7b75', seed = 7): THREE.Texture {
  const key = `concrete:${base}:${seed}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 700, seed, true);
  noise(ctx, 256, 300, seed + 3, false);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, 256); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(256, i * 64); ctx.stroke(); }
  // cracks and water stains
  const r = rng(seed + 11);
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = 'rgba(20,18,15,0.25)'; ctx.lineWidth = 1 + r();
    ctx.beginPath(); let x = r() * 256, y = r() * 256; ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 36; y += (r() - 0.2) * 30; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = r() * 256; const g = ctx.createLinearGradient(0, 0, 0, 110);
    g.addColorStop(0, 'rgba(25,22,15,0.22)'); g.addColorStop(1, 'rgba(25,22,15,0)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 10 + r() * 22, 110);
  }
  return finish(key, c);
}

export function asphaltTexture(seed = 4): THREE.Texture {
  const key = `asphalt:${seed}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#34363a'; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 1300, seed, true);
  noise(ctx, 256, 500, seed + 9, false);
  const r = rng(seed + 5);
  for (let i = 0; i < 12; i++) {
    ctx.strokeStyle = 'rgba(10,10,10,0.35)'; ctx.lineWidth = 0.7 + r();
    ctx.beginPath(); const x = r() * 256, y = r() * 256; ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (r() - 0.5) * 80, y + r() * 40, x + (r() - 0.5) * 140, y + (r() - 0.5) * 80); ctx.stroke();
  }
  // patched tar
  ctx.fillStyle = 'rgba(18,18,20,0.35)'; ctx.fillRect(150, 80, 52, 28);
  return finish(key, c);
}

export function sidewalkTexture(): THREE.Texture {
  const key = 'sidewalk';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#9a9891'; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 600, 19, true);
  ctx.strokeStyle = 'rgba(40,40,38,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
  return finish(key, c);
}

export function grassTexture(seed = 2): THREE.Texture {
  const key = `grass:${seed}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  const r = rng(seed);
  for (let i = 0; i < 256; i += 8) for (let j = 0; j < 256; j += 8) {
    const v = 54 + Math.floor(r() * 34);
    ctx.fillStyle = `rgb(${v - 8},${v + 22},${v - 18})`;
    ctx.fillRect(i, j, 8, 8);
  }
  noise(ctx, 256, 900, seed + 2, true);
  noise(ctx, 256, 400, seed + 4, false);
  return finish(key, c);
}

export function brickTexture(base = '#7a4a3a'): THREE.Texture {
  const key = `brick:${base}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#b9b3a8'; ctx.fillRect(0, 0, 256, 256);
  const r = rng(12);
  const bw = 64, bh = 26;
  for (let row = 0; row < 11; row++) {
    for (let col = -1; col < 5; col++) {
      const x = col * bw + (row % 2 ? bw / 2 : 0);
      const y = row * bh + 2;
      const shade = 0.82 + r() * 0.3;
      const col3 = new THREE.Color(base).multiplyScalar(shade);
      ctx.fillStyle = '#' + col3.getHexString();
      ctx.fillRect(x + 2, y, bw - 4, bh - 4);
    }
  }
  noise(ctx, 256, 450, 31, true);
  return finish(key, c);
}

export function woodTexture(base = '#6a4b31'): THREE.Texture {
  const key = `wood:${base}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  const r = rng(21);
  for (let p = 0; p < 8; p++) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; ctx.fillRect(0, p * 32, 256, 2);
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = `rgba(30,18,8,${0.08 + r() * 0.1})`; ctx.lineWidth = 1;
      const y = p * 32 + 5 + r() * 23; ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(70, y + (r() - 0.5) * 8, 170, y + (r() - 0.5) * 8, 256, y); ctx.stroke();
    }
  }
  return finish(key, c);
}

export function metalTexture(base = '#676b70', seed = 5): THREE.Texture {
  const key = `metal:${base}:${seed}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  const r = rng(seed);
  for (let i = 0; i < 80; i++) {
    ctx.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.1)';
    const y = r() * 256; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + (r() - 0.5) * 4); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  for (const [x, y] of [[16, 16], [240, 16], [16, 240], [240, 240]]) { ctx.fillStyle = 'rgba(20,20,20,0.45)'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
  // rust specks
  for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(120,62,28,0.18)'; ctx.beginPath(); ctx.arc(r() * 256, r() * 256, 2 + r() * 10, 0, 7); ctx.fill(); }
  return finish(key, c);
}

export function roofTexture(): THREE.Texture {
  const key = 'roof';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#4a4b4d'; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 1100, 44, true);
  noise(ctx, 256, 300, 48, false);
  return finish(key, c);
}

export function chainlinkTexture(): THREE.Texture {
  const key = 'chainlink';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(190,195,200,0.95)'; ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 128); ctx.lineTo(i + 128, 0); ctx.stroke();
  }
  return finish(key, c, { aniso: 2 });
}

const FACADE_ZONES = ['downtown', 'commercial', 'residential', 'industrial', 'rural'] as const;
export type FacadeZone = (typeof FACADE_ZONES)[number];

export function facadeTexture(zone: FacadeZone): THREE.Texture {
  const key = `facade:${zone}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  const r = rng(zone.length * 37 + 5);
  // light wall base so material color tints it
  ctx.fillStyle = '#e4e2dc'; ctx.fillRect(0, 0, 256, 256);
  if (zone === 'residential') {
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(0, y, 256, 2);
      for (let x = (y / 16) % 2 ? 20 : 0; x < 256; x += 48) { ctx.fillStyle = 'rgba(0,0,0,0.035)'; ctx.fillRect(x, y, 2, 16); }
    }
    drawWindow(ctx, 34, 58, 68, 100, r, '#c9d6dd', true);
    drawWindow(ctx, 154, 58, 68, 100, r, '#c9d6dd', false);
  } else if (zone === 'downtown') {
    ctx.fillStyle = '#c9d3da'; ctx.fillRect(0, 0, 256, 256);
    for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 3; xx++) {
      const x = 14 + xx * 80, y = 18 + yy * 120, w = 68, h = 96;
      const lit = r() > 0.72;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, lit ? '#93a8b8' : '#3c4a57'); g.addColorStop(1, lit ? '#c5b58c' : '#222b36');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#8b959e'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(30,38,46,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.55); ctx.lineTo(x + w, y + h * 0.55); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,26,32,0.4)'; ctx.fillRect(0, 0, 256, 8); ctx.fillRect(0, 128, 256, 6);
  } else if (zone === 'industrial') {
    for (let x = 0; x < 256; x += 10) {
      const g = ctx.createLinearGradient(x, 0, x + 10, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.13)'); g.addColorStop(0.45, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 10, 256);
    }
    ctx.fillStyle = 'rgba(35,44,52,0.8)'; ctx.fillRect(0, 28, 256, 6); ctx.fillRect(0, 150, 256, 6);
    for (let i = 0; i < 3; i++) drawWindow(ctx, 20 + i * 78, 56, 58, 46, r, '#7f97a8', false, 4);
    ctx.fillStyle = 'rgba(110,62,32,0.16)';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.ellipse(r() * 256, 200 + r() * 50, 10 + r() * 24, 4 + r() * 10, 0, 0, 7); ctx.fill(); }
  } else if (zone === 'rural') {
    for (let x = 0; x < 256; x += 22) {
      ctx.fillStyle = 'rgba(0,0,0,0.09)'; ctx.fillRect(x, 0, 2, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + 3, 0, 3, 256);
    }
    drawWindow(ctx, 48, 72, 64, 92, r, '#d2d8d2', true, 2);
    drawWindow(ctx, 158, 72, 64, 92, r, '#d2d8d2', false, 2);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(0, 224, 256, 32);
    // showroom-like wide windows
    for (let i = 0; i < 2; i++) {
      const x = 16 + i * 120, y = 94, w = 104, h = 120;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, r() > 0.6 ? '#d8b271' : '#60798a'); g.addColorStop(1, '#26323d');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#34302c'; ctx.lineWidth = 5; ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(20,20,22,0.65)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,26,22,0.55)'; ctx.fillRect(0, 60, 256, 8);
    // sign band
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 66, 256, 22);
  }
  noise(ctx, 256, 240, zone.length * 13, true);
  return finish(key, c);
}

function drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, glass: string, curtains: boolean, panes = 2): void {
  ctx.fillStyle = '#e8e4dc'; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  const lit = r() > 0.72;
  g.addColorStop(0, lit ? '#e0c283' : glass); g.addColorStop(1, lit ? '#a9854d' : '#43525e');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (curtains) {
    ctx.fillStyle = 'rgba(235,228,212,0.65)'; ctx.fillRect(x, y, w * 0.22, h); ctx.fillRect(x + w * 0.78, y, w * 0.22, h);
  }
  ctx.strokeStyle = '#3c3a36'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  if (panes > 2) { ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke(); }
  ctx.fillStyle = '#221f1c'; ctx.fillRect(x - 8, y + h + 6, w + 16, 6);
}

export function signTexture(text: string, bg = '#1b1d20', fg = '#e7b04a', sub = ''): THREE.Texture {
  const key = `sign:${text}:${bg}:${fg}:${sub}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 112);
  const g = ctx.createLinearGradient(0, 0, 0, 112);
  g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = fg; ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.strokeRect(6, 6, 500, 100); ctx.globalAlpha = 1;
  let fs = 58;
  ctx.font = `700 ${fs}px "Arial Narrow", "Arial", sans-serif`;
  while (ctx.measureText(text).width > 452 && fs > 24) { fs -= 2; ctx.font = `700 ${fs}px "Arial Narrow", "Arial", sans-serif`; }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), 256, sub ? 46 : 58);
  if (sub) { ctx.font = '600 20px Arial, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.fillText(sub.toUpperCase(), 256, 86); }
  return finish(key, c, { repeat: false, aniso: 8 });
}

export function paperTexture(lines: string[], bg = '#e8e0c9', fg = '#2a241b', w = 512, h = 512): THREE.Texture {
  const key = `paper:${lines.join('|')}:${bg}:${fg}:${w}:${h}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  noise(ctx, 256, 500, 9, true);
  ctx.fillStyle = fg; ctx.textAlign = 'left';
  let y = 40;
  for (const line of lines) {
    const big = line.startsWith('#');
    ctx.font = big ? '700 32px "Arial Narrow", Arial' : '400 22px "Courier New", monospace';
    ctx.fillStyle = big ? '#8f2c20' : fg;
    ctx.fillText(big ? line.slice(1) : line, 30, y);
    y += big ? 44 : 31;
  }
  return finish(key, c, { repeat: false });
}

export function glowTexture(): THREE.Texture {
  const key = 'glow';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return finish(key, c, { repeat: false });
}

/** Soft round white dot used for snow flakes (and as a gentle round sprite for particles). */
export function snowTexture(): THREE.Texture {
  const key = 'snowflakedot';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return finish(key, c, { repeat: false });
}

export function circleTexture(color: string): THREE.Texture {
  const key = `circle:${color}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, color); g.addColorStop(0.55, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return finish(key, c, { repeat: false });
}

/** Square floor tiles with grout lines. `base` fills the tiles, `grout` the joints. */
export function tileTexture(base = '#b5714e', grout = '#8a4f36'): THREE.Texture {
  const key = `tile:${base}:${grout}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = grout; ctx.fillRect(0, 0, 256, 256);
  const n = 4, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = base;
    ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    if ((i + j) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); }
  }
  noise(ctx, 256, 600, 71, true);
  return finish(key, c);
}

/** Two-colour checkerboard floor tiles. */
export function checkerTexture(a = '#d8d4c8', b = '#33363b'): THREE.Texture {
  const key = `checker:${a}:${b}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  const n = 4, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = (i + j) % 2 === 0 ? a : b;
    ctx.fillRect(i * s, j * s, s, s);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(256, i * s); ctx.stroke();
  }
  noise(ctx, 256, 400, 73, true);
  return finish(key, c);
}
