// Decoration pass for Blackridge prison: pipes and utilities, vents, grates and drains, cell details,
// guard equipment, signs and markings, and small yard / kitchen / workshop / visiting-room details.
// Decoration only: no gameplay logic and no interactables. Called from prison.ts before the geometry
// is merged, so the whole pass adds no extra draw calls (one merged mesh per shared material).
import * as THREE from 'three';
import { addCollider, addSign, boxMesh, std, type Collider } from './worldkit';
import { createFireExtinguisherModel, createVendingMachineModel, decalPlane, graffitiTexture, stainTexture } from './props';
import { paperTexture } from './textures';

// ── Small helpers ───────────────────────────────────────────────────────
function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function rnd(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** A faded family photo with a white border and tape on the corners. */
function photoTexture(seed: number): THREE.CanvasTexture {
  const r = rnd(seed);
  const skies: [string, string][] = [['#e9b07a', '#8a6a8a'], ['#a8c4dc', '#e3dcc6'], ['#f0c27b', '#b06a5a'], ['#c9d4dc', '#7a8a9a']];
  const words = ['Home', 'Us', 'Summer', 'Miss you'];
  return canvasTex(128, 152, (ctx, w, h) => {
    ctx.fillStyle = '#efe9dc'; ctx.fillRect(0, 0, w, h);
    const sk = skies[Math.floor(r() * skies.length)];
    const g = ctx.createLinearGradient(0, 10, 0, 112); g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]);
    ctx.fillStyle = g; ctx.fillRect(10, 10, w - 20, 106);
    ctx.fillStyle = 'rgba(70,86,60,0.9)'; ctx.fillRect(10, 94, w - 20, 22);
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const px = 30 + i * (72 / Math.max(1, n - 1)) + (r() - 0.5) * 10, py = 94, sc = i === 0 ? 1 : 0.8;
      ctx.fillStyle = ['#3a4a6a', '#6a3a3a', '#3a5a4a', '#4a4a52'][Math.floor(r() * 4)];
      ctx.beginPath(); ctx.ellipse(px, py - 12 * sc, 9 * sc, 15 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e3b48f'; ctx.beginPath(); ctx.arc(px, py - 33 * sc, 6.5 * sc, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a3028'; ctx.beginPath(); ctx.arc(px, py - 36 * sc, 6 * sc, Math.PI, 0); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(60,50,40,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(10.5, 10.5, w - 21, 106);
    ctx.fillStyle = '#6a5a4a'; ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(words[Math.floor(r() * words.length)], w / 2, 136);
    ctx.fillStyle = 'rgba(220,205,150,0.85)';
    ctx.save(); ctx.translate(12, 12); ctx.rotate(-0.6); ctx.fillRect(-8, -4, 22, 8); ctx.restore();
    ctx.save(); ctx.translate(w - 12, 12); ctx.rotate(0.6); ctx.fillRect(-14, -4, 22, 8); ctx.restore();
  });
}

/** Scratched writing on a transparent background (thin lines and ticks). */
function scratchTexture(seed: number): THREE.CanvasTexture {
  const r = rnd(seed);
  return canvasTex(256, 160, (ctx, w) => {
    ctx.strokeStyle = 'rgba(30,28,24,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let row = 0; row < 2; row++) {
      const y = 46 + row * 58; let x = 18;
      while (x < w - 40) {
        const wl = 22 + r() * 40;
        ctx.beginPath(); ctx.moveTo(x, y + (r() - 0.5) * 4); ctx.lineTo(x + wl, y + (r() - 0.5) * 4); ctx.stroke();
        const n = 1 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) { const sx = x + r() * wl; ctx.beginPath(); ctx.moveTo(sx, y - 7); ctx.lineTo(sx + (r() - 0.5) * 3, y + 8); ctx.stroke(); }
        x += wl + 12 + r() * 10;
      }
    }
  });
}

/** Cracks across a concrete floor tile, transparent background. */
function crackTexture(): THREE.CanvasTexture {
  const r = rnd(77);
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.strokeStyle = 'rgba(18,16,14,0.8)'; ctx.lineCap = 'round';
    for (let b = 0; b < 4; b++) {
      let x = 26 + b * 60 + r() * 18, y = 10 + r() * 18; ctx.lineWidth = 1.2 + r() * 1.4;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 13; k++) { x += (r() - 0.5) * 44 + 6; y += 14 + r() * 10; if (x < 12 || x > w - 12) x = w / 2 - (x - w / 2); ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

/** Cobweb for the top-left corner of a plane. */
function webTexture(): THREE.CanvasTexture {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.strokeStyle = 'rgba(214,218,222,0.7)'; ctx.lineWidth = 1.1;
    const rays = 7;
    for (let i = 0; i <= rays; i++) { const a = (i / rays) * Math.PI / 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * w, Math.sin(a) * h); ctx.stroke(); }
    for (let k = 1; k <= 4; k++) {
      const rad = k * w * 0.24;
      ctx.beginPath();
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * Math.PI / 2; const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.quadraticCurveTo(Math.cos(a - Math.PI / rays / 2) * rad * 0.86, Math.sin(a - Math.PI / rays / 2) * rad * 0.86, x, y);
      }
      ctx.stroke();
    }
  });
}

// ── The decoration pass ─────────────────────────────────────────────────
export function addPrisonDecor(root: THREE.Group, tunnelRoot: THREE.Group, colliders: Collider[]): void {
  const darkMetal = std(0x2a2d31, 0.55, 0.65);
  const greyMetal = std(0x6d757d, 0.5, 0.55);
  const steel = std(0x8a9095, 0.42, 0.6);
  const brass = std(0xc9aa5a, 0.35, 0.65);
  const redMat = std(0x9a2f28, 0.55, 0.25);
  const white = std(0xd9d6ce, 0.78);
  const cloth = std(0xb7ac93, 0.95);
  const rustMat = std(0x6b4a35, 0.8, 0.45);
  const ventFrame = std(0x4a5055, 0.55, 0.6);
  const glassSoft = std(0x9fb6c6, 0.12, 0.45, null, { transparent: true, opacity: 0.42 });
  const greenPaint = std(0x4a7a5a, 0.7, 0.2);
  const yellowPaint = std(0xd9b021, 0.65, 0.1);
  const cream = std(0xe4dfd0, 0.9);

  const put = (parent: THREE.Object3D, m: THREE.Object3D): THREE.Object3D => { parent.add(m); return m; };
  const bx = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = false): THREE.Mesh => put(parent, boxMesh(w, h, d, x, y, z, mat, cast)) as THREE.Mesh;
  const cyl = (parent: THREE.Object3D, r: number, len: number, x: number, y: number, z: number, mat: THREE.Material, rx = 0, rz = 0, seg = 8): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
    m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; parent.add(m); return m;
  };
  const tor = (parent: THREE.Object3D, r: number, tube: number, x: number, y: number, z: number, mat: THREE.Material, rx = 0, ry = 0, rz = 0, radial = 6, tubular = 14): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, radial, tubular), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  };
  const paperPanel = (parent: THREE.Object3D, w: number, h: number, lines: string[], x: number, y: number, z: number, rotY: number, bg = '#e3dcc6', fg = '#2a241b', cw = 512, ch = 256): THREE.Mesh => {
    const tex = paperTexture(lines, bg, fg, cw, ch);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    m.position.set(x, y, z); m.rotation.y = rotY; parent.add(m); return m;
  };
  const paperPlane = (parent: THREE.Object3D, tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rotY: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
    m.position.set(x, y, z); m.rotation.y = rotY; parent.add(m); return m;
  };
  // Slatted vent grille on a wall. Local front is +z; rotY turns it to face a room.
  const vent = (parent: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, rotY: number): void => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g);
    bx(g, w, h, 0.05, 0, 0, 0, std(0x1c1f22, 0.7, 0.3));
    bx(g, w, 0.07, 0.1, 0, h / 2 - 0.035, 0.015, ventFrame);
    bx(g, w, 0.07, 0.1, 0, -h / 2 + 0.035, 0.015, ventFrame);
    bx(g, 0.07, h, 0.1, -w / 2 + 0.035, 0, 0.015, ventFrame);
    bx(g, 0.07, h, 0.1, w / 2 - 0.035, 0, 0.015, ventFrame);
    const n = Math.max(3, Math.round(h / 0.105));
    for (let k = 1; k < n; k++) { const s = bx(g, w - 0.14, 0.035, 0.055, 0, -h / 2 + (h * k) / n, 0.04, ventFrame); s.rotation.x = 0.55; }
    // one bent slat so the grille looks worn
    const bent = bx(g, w * 0.36, 0.035, 0.06, -w * 0.2, 0.02, 0.065, ventFrame); bent.rotation.set(0.3, 0, 0.22);
  };
  // Floor grate with slats, flush with the floor.
  const floorGrate = (parent: THREE.Object3D, w: number, d: number, x: number, z: number, y = 0.05, rotY = 0, mat: THREE.Material = darkMetal): void => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g);
    bx(g, w, 0.014, d, 0, 0, 0, std(0x14171a, 0.6, 0.4));
    bx(g, w, 0.03, 0.05, 0, 0.008, -d / 2 + 0.025, mat);
    bx(g, w, 0.03, 0.05, 0, 0.008, d / 2 - 0.025, mat);
    bx(g, 0.05, 0.03, d, -w / 2 + 0.025, 0.008, 0, mat);
    bx(g, 0.05, 0.03, d, w / 2 - 0.025, 0.008, 0, mat);
    const n = Math.max(4, Math.round(w / 0.085));
    for (let k = 1; k < n; k++) bx(g, 0.03, 0.026, d - 0.1, -w / 2 + (w * k) / n, 0.006, 0, mat);
  };
  // Cast-iron radiator, front toward local +z, fins spread along local x.
  const radiator = (parent: THREE.Object3D, x: number, z: number, rotY: number, fins = 8): void => {
    const g = new THREE.Group(); g.position.set(x, 0.43, z); g.rotation.y = rotY; parent.add(g);
    const body = std(0x8a8478, 0.72, 0.35);
    for (let k = 0; k < fins; k++) {
      bx(g, 0.06, 0.6, 0.17, -0.32 + k * 0.09, 0, 0, body, true);
      bx(g, 0.075, 0.08, 0.2, -0.32 + k * 0.09, 0.12, 0, body, false);
      bx(g, 0.075, 0.08, 0.2, -0.32 + k * 0.09, -0.12, 0, body, false);
    }
    bx(g, 0.74, 0.055, 0.07, 0, 0.24, 0, body);
    bx(g, 0.74, 0.055, 0.07, 0, -0.24, 0, body);
    cyl(g, 0.032, 0.09, 0.4, 0.24, 0, brass, 0, Math.PI / 2);
    tor(g, 0.07, 0.016, 0.47, 0.24, 0, brass, 0, Math.PI / 2, 0);
    for (const sx of [-0.3, 0.3]) bx(g, 0.06, 0.1, 0.12, sx, -0.38, 0, darkMetal);
  };
  // Red fire alarm pull station.
  const alarmBox = (parent: THREE.Object3D, x: number, y: number, z: number, rotY: number): void => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g);
    bx(g, 0.17, 0.25, 0.07, 0, 0, 0, redMat);
    bx(g, 0.12, 0.035, 0.075, 0, 0.07, 0.005, white);
    bx(g, 0.075, 0.075, 0.05, 0, -0.035, 0.04, darkMetal);
  };
  // A chair with a steel frame, facing local -z.
  const chair = (parent: THREE.Object3D, x: number, z: number, rotY = 0): void => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
    const seat = std(0x2f4a6a, 0.78, 0.05);
    bx(g, 0.46, 0.05, 0.44, 0, 0.45, 0, seat, true);
    bx(g, 0.46, 0.44, 0.05, 0, 0.72, 0.2, seat, true);
    for (const sx of [-0.19, 0.19]) for (const sz of [-0.17, 0.17]) bx(g, 0.04, 0.45, 0.04, sx, 0.22, sz, darkMetal);
  };

  // ════ 1. Cell details (16 cells: 8 north, 8 south) ════════════════════
  const cellW = 4.5;
  const calLines = ['DAY CALENDAR', 'M  T  W  T  F  S  S', '1  2  3  4  5  6  7', 'X  X  X  X  X  X  X', 'X  X  X  X  X  X  X', 'X  X  X  X  X  26 27', 'X  X  X  X  X  X  28'];
  const phTex = [1, 2, 3, 4].map((s) => photoTexture(s));
  const scratchTex = [1, 2].map((s) => scratchTexture(s));
  const crackTex = crackTexture();
  const webTex = webTexture();
  const webMat = new THREE.MeshStandardMaterial({ map: webTex, transparent: true, opacity: 0.55, roughness: 0.95, depthWrite: false, side: THREE.DoubleSide });
  const crackMat = new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, opacity: 0.8, roughness: 0.96, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tinMat = std(0x8a3a2a, 0.5, 0.3);
  const towelMats = [std(0x9aa8b6, 0.96), std(0xb6ac9a, 0.96), std(0x8a9a90, 0.96)];
  const slipperMat = std(0x3c3a38, 0.9);
  const bagMat = std(0xb9bcc0, 0.95);
  for (let i = 0; i < 8; i++) {
    for (const north of [true, false]) {
      const x0 = -24 + i * cellW;
      const outerZ = north ? -27.8 : -2.2, outSign = north ? 1 : -1;
      const frontZ = north ? -17.02 : -12.98;
      const wRot = north ? 0 : Math.PI;
      const wy = outerZ + outSign * 0.055; // just off the outer wall face
      const wy2 = outerZ + outSign * 0.07;
      const isPlayer = !north && i === 1;
      // calendar with crossed-out days (alternating cells)
      if ((i + (north ? 0 : 1)) % 2 === 0) {
        const m = paperPanel(root, 0.46, 0.56, calLines, x0 + 1.95, 1.64, wy, wRot, '#e6dfca', '#2a241b', 256, 320);
        m.material = new THREE.MeshStandardMaterial({ map: (m.material as THREE.MeshStandardMaterial).map, roughness: 0.92 });
      }
      // family photo taped to the wall (other cells)
      if ((i + (north ? 1 : 0)) % 2 === 0) {
        paperPlane(root, phTex[(i + (north ? 1 : 0)) % 4], 0.3, 0.36, x0 + 2.48, 1.68, wy2, wRot).rotation.z = (north ? 1 : -1) * 0.035;
      }
      // small mirror above the sink in even cells
      if (i % 2 === 0) {
        const mir = paperPlane(root, null as unknown as THREE.Texture, 0.34, 0.42, x0 + 1.35, 1.58, wy, wRot);
        mir.material = std(0xa9bcc6, 0.08, 0.92);
      }
      // towel on a hook by the door (every cell, on the partition at x0)
      if (i % 2 === 0 || isPlayer) {
        const tz = frontZ - outSign * 0.82;
        bx(root, 0.035, 0.035, 0.08, x0 + 0.16, 1.74, tz, brass);
        bx(root, 0.035, 0.5, 0.3, x0 + 0.215, 1.45, tz, towelMats[(i + (north ? 1 : 0)) % 3], true);
        bx(root, 0.045, 0.06, 0.32, x0 + 0.215, 1.69, tz, towelMats[(i + (north ? 1 : 0)) % 3], false);
      }
      // coffee tin and toothbrush cup by the wall
      cyl(root, 0.055, 0.15, x0 + 1.02, 0.105, outerZ + outSign * 0.3, tinMat);
      cyl(root, 0.057, 0.014, x0 + 1.02, 0.185, outerZ + outSign * 0.3, brass);
      cyl(root, 0.036, 0.09, x0 + 1.2, 0.075, outerZ + outSign * 0.26, white);
      const brush = cyl(root, 0.006, 0.14, x0 + 1.21, 0.15, outerZ + outSign * 0.25, std(0x3a6a8a, 0.6, 0.1));
      brush.rotation.z = 0.16;
      // stack of letters
      for (let k = 0; k < 3; k++) { const l = bx(root, 0.22, 0.01, 0.16, x0 + 2.55 + k * 0.012, 0.045 + k * 0.011, outerZ + outSign * 0.95, cream, false); l.rotation.y = 0.15 * (k - 1); }
      // slippers beside the bunk
      bx(root, 0.12, 0.035, 0.27, x0 + 2.05, 0.05, outerZ + outSign * 1.75, slipperMat, false).rotation.y = 0.12;
      bx(root, 0.12, 0.035, 0.27, x0 + 2.22, 0.05, outerZ + outSign * 1.66, slipperMat, false).rotation.y = -0.06;
      // cobweb in a top corner of some cells
      if ((north && i % 3 === 0) || (!north && i % 3 === 1)) {
        const web = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), webMat);
        web.position.set(x0 + 0.45, 3.55, wy2); web.rotation.y = wRot; root.add(web);
      }
      // cracked floor tile
      if (i === 2 || i === 5 || (isPlayer)) {
        const cr = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), crackMat);
        cr.rotation.x = -Math.PI / 2; cr.rotation.z = i * 0.7; cr.position.set(x0 + 1.85, 0.048, outerZ + outSign * 2.55); root.add(cr);
      }
      // names scratched into the wall
      if ((north && (i === 1 || i === 4)) || (!north && (i === 4 || i === 6))) {
        put(root, decalPlane(scratchTex[i % 2], 0.75, 0.48, x0 + 2.75, 1.5, outerZ + outSign * 0.065, wRot, 0.8));
      }
      // laundry bag hanging on a nail
      if ((north && i === 3) || (!north && (i === 1 || i === 6))) {
        const bz = outerZ + outSign * 1.9;
        bx(root, 0.04, 0.04, 0.06, x0 + 0.18, 1.66, bz, brass);
        const bag = bx(root, 0.18, 0.56, 0.36, x0 + 0.24, 1.33, bz, bagMat, true);
        bag.rotation.z = 0.06;
        bx(root, 0.2, 0.07, 0.38, x0 + 0.23, 1.58, bz, std(0x9aa0a6, 0.9), false);
      }
    }
  }

  // ════ 2. Corridor: pipes, valves, conduit, vents, grates, radiator, signs ════
  {
    // lagged steam main along the corridor ceiling, with joint bands, hangers and two valve wheels
    const steamLen = 42.1, steamX = -2.45;
    cyl(root, 0.13, steamLen, steamX, 3.3, -14.35, cloth, 0, Math.PI / 2, 10);
    for (let x = -23.0; x < 18.4; x += 2.8) cyl(root, 0.145, 0.07, x, 3.3, -14.35, darkMetal, 0, Math.PI / 2, 10);
    for (let x = -21.5; x < 18.5; x += 4.5) {
      cyl(root, 0.02, 0.52, x, 3.6, -14.35, darkMetal);
      bx(root, 0.08, 0.05, 0.36, x, 3.44, -14.35, darkMetal);
      bx(root, 0.26, 0.06, 0.06, x, 3.86, -14.35, darkMetal);
    }
    for (const vx of [-13.5, 1.5]) {
      cyl(root, 0.03, 0.2, vx, 3.47, -14.35, brass);
      tor(root, 0.16, 0.026, vx, 3.6, -14.35, redMat, Math.PI / 2, 0, 0, 8, 18);
      bx(root, 0.3, 0.024, 0.024, vx, 3.6, -14.35, redMat);
      bx(root, 0.024, 0.024, 0.3, vx, 3.6, -14.35, redMat);
    }
    // red fire-sprinkler pipe with heads
    cyl(root, 0.04, steamLen, steamX, 3.74, -15.9, redMat, 0, Math.PI / 2, 8);
    for (let x = -21.0; x < 18.5; x += 4.2) {
      cyl(root, 0.018, 0.1, x, 3.67, -15.9, brass);
      const defl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.035, 8), brass); defl.position.set(x, 3.61, -15.9); root.add(defl);
    }
    // electrical conduit and junction box on the east end wall, in the corner beside the door
    // (both corridor end walls have their doors at z -16.3..-13.7, open from floor to y 2.3)
    {
      const ex = 18.79, cz = -16.62, rot = -Math.PI / 2;
      bx(root, 0.09, 0.5, 0.38, ex, 1.7, cz, greyMetal);
      bx(root, 0.1, 0.09, 0.32, ex, 1.84, cz, yellowPaint);
      bx(root, 0.095, 0.13, 0.1, ex - 0.04, 1.48, cz, darkMetal);
      cyl(root, 0.028, 0.9, ex - 0.03, 2.45, cz + 0.1, steel);
      cyl(root, 0.028, 0.9, ex - 0.03, 2.45, cz - 0.1, steel);
      cyl(root, 0.028, 1.3, ex - 0.03, 0.8, cz, steel);
      put(root, decalPlane(stainTexture(21, '40,36,30'), 0.5, 1.1, ex - 0.05, 0.85, cz, rot, 0.5));
    }
    // floor drain grates along the corridor
    floorGrate(root, 0.72, 0.72, -11.5, -15.0, 0.05, 0);
    floorGrate(root, 0.72, 0.72, 6.5, -15.0, 0.05, 0);
    floorGrate(root, 0.72, 0.72, 16.4, -14.5, 0.05, 0);
    // vents and signs on the door lintels of the end walls (above the open doorways)
    vent(root, 1.1, 0.4, 18.79, 2.62, -15.0, -Math.PI / 2);
    vent(root, 1.3, 0.5, -23.79, 2.85, -15.0, Math.PI / 2);
    addSign(root, 'Count — stand at your bunk', 18.79, 3.45, -15.0, 1.9, 0.38, -Math.PI / 2, '#17191c', '#e2b35a');
    addSign(root, 'Cafeteria · Yard →', 18.79, 2.96, -15.0, 1.5, 0.3, -Math.PI / 2, '#d9cba8', '#2b2620');
    addSign(root, '← Showers · Laundry', -23.79, 3.45, -15.0, 1.6, 0.32, Math.PI / 2, '#17191c', '#d9b25c');
    // stencilled cell numbers on the door beams
    for (let i = 0; i < 8; i++) {
      for (const north of [true, false]) {
        const x0 = -24 + i * cellW, gapC = x0 + 1.62;
        const frontZ = north ? -17.02 : -12.98;
        addSign(root, String((north ? 101 : 109) + i), gapC, 3.12, frontZ + (north ? 0.09 : -0.09), 0.34, 0.18, north ? 0 : Math.PI, '#17191c', '#e2b35a');
      }
    }
  }

  // ════ 3. Outside the cell block south wall: downspouts, rust streaks, weeds ════
  {
    const outZ = -1.815; // exterior face of the cell block south wall
    for (const dx of [-20.5, 14.5]) {
      cyl(root, 0.07, 3.7, dx, 1.9, outZ + 0.09, std(0x5b6065, 0.55, 0.5), 0, 0, 8);
      bx(root, 0.2, 0.1, 0.16, dx, 3.78, outZ + 0.1, darkMetal);
      bx(root, 0.24, 0.08, 0.24, dx, 0.07, outZ + 0.16, std(0x4a4f54, 0.6, 0.5));
      put(root, decalPlane(stainTexture(31, '110,64,34'), 0.6, 1.3, dx, 1.9, outZ + 0.012, 0, 0.55));
      put(root, decalPlane(stainTexture(32, '124,116,100'), 1.7, 1.9, dx - 1.4, 1.35, outZ + 0.012, 0, 0.45));
    }
    // peeling patches further along the wall
    put(root, decalPlane(stainTexture(33, '128,120,104'), 1.9, 1.8, -8.5, 1.5, outZ + 0.012, 0, 0.42));
    put(root, decalPlane(stainTexture(34, '40,36,30'), 1.8, 2.0, 6.5, 1.3, outZ + 0.012, 0, 0.42));
  }

  // ════ 4. Guard equipment (checkpoint / guard room, x 45..53, z -4..4) ════
  {
    // search table with trays, a hand-held detector wand and gloves (south wall, east of the weapon rack)
    bx(root, 1.7, 0.06, 0.72, 50.0, 0.86, 3.45, steel, true);
    for (const sx of [49.22, 50.78]) for (const sz of [3.16, 3.74]) bx(root, 0.06, 0.84, 0.06, sx, 0.42, sz, darkMetal);
    bx(root, 1.5, 0.04, 0.6, 50.0, 0.3, 3.45, darkMetal);
    const trayMat = std(0x3a5f8a, 0.55, 0.2);
    bx(root, 0.42, 0.045, 0.3, 49.55, 0.915, 3.42, trayMat);
    bx(root, 0.42, 0.03, 0.3, 49.55, 0.975, 3.42, std(0x2f4f74, 0.55, 0.2));
    bx(root, 0.42, 0.045, 0.3, 50.3, 0.915, 3.52, std(0x8a8f94, 0.6, 0.2));
    cyl(root, 0.02, 0.5, 50.34, 0.925, 3.24, darkMetal, 0, Math.PI / 2);
    bx(root, 0.15, 0.04, 0.052, 50.06, 0.925, 3.24, darkMetal);
    bx(root, 0.26, 0.06, 0.16, 49.95, 0.92, 3.68, std(0x3f6a8a, 0.7));
    addCollider(colliders, 49.1, 50.9, 3.05, 3.85, { cam: false });
    // fire extinguisher with bracket on the south wall
    const ext = createFireExtinguisherModel(true); ext.position.set(51.9, 0, 3.71); ext.rotation.y = Math.PI; root.add(ext);
    // duty board on the north wall
    paperPanel(root, 1.5, 0.95, ['DUTY ROSTER', 'DAY SHIFT  06:00–14:00', 'OFC. REYES   BLOCK A', 'OFC. HALE    YARD', 'OFC. KANE    GATE', 'SWING SHIFT 14:00–22:00', 'OFC. BROOKS  BLOCK A', 'NIGHT SHIFT 22:00–06:00', 'SGT. MERCER  PATROL'], 50.6, 1.98, -3.83, 0, '#e8e4d8', '#1f2a36', 512, 320);
    for (const sy of [1.505, 2.455]) bx(root, 1.56, 0.035, 0.04, 50.6, sy, -3.845, darkMetal);
    for (const sx of [49.82, 51.38]) bx(root, 0.035, 0.95, 0.04, sx, 1.98, -3.845, darkMetal);
    // key cabinet
    bx(root, 0.44, 0.58, 0.09, 49.05, 1.55, -3.8, std(0x3d4449, 0.55, 0.4));
    bx(root, 0.36, 0.46, 0.02, 49.05, 1.55, -3.745, glassSoft);
    bx(root, 0.34, 0.42, 0.01, 49.05, 1.55, -3.77, std(0x14171a, 0.8, 0.2));
    for (let k = 0; k < 5; k++) { bx(root, 0.016, 0.05, 0.012, 48.92 + k * 0.065, 1.64, -3.755, brass); bx(root, 0.026, 0.05, 0.012, 48.92 + k * 0.065, 1.58, -3.755, brass); bx(root, 0.02, 0.02, 0.02, 48.92 + k * 0.065, 1.68, -3.755, darkMetal); }
    // first-aid cabinet with a broken pane
    bx(root, 0.5, 0.58, 0.1, 49.0, 2.32, -3.8, white);
    bx(root, 0.42, 0.5, 0.02, 49.0, 2.32, -3.745, std(0xe8ece8, 0.5, 0.15));
    bx(root, 0.2, 0.06, 0.014, 49.0, 2.4, -3.732, greenPaint);
    bx(root, 0.06, 0.2, 0.014, 49.0, 2.4, -3.732, greenPaint);
    bx(root, 0.1, 0.07, 0.016, 49.15, 2.12, -3.731, darkMetal).rotation.z = 0.6;
    bx(root, 0.07, 0.05, 0.016, 49.08, 2.09, -3.73, glassSoft).rotation.z = -0.4;
    // radio charger rack on the duty desk
    bx(root, 0.46, 0.045, 0.2, 49.85, 0.965, -2.72, darkMetal);
    for (let k = 0; k < 3; k++) {
      const rx = 49.7 + k * 0.15;
      bx(root, 0.07, 0.15, 0.05, rx, 1.06, -2.72, std(0x1f2327, 0.5, 0.3));
      cyl(root, 0.006, 0.17, rx + 0.02, 1.21, -2.72, darkMetal);
      bx(root, 0.02, 0.015, 0.012, rx - 0.015, 1.1, -2.692, std(0x57d08a, 0.4, 0.1, null, { emissive: 0x2f8a55, emissiveIntensity: 0.9 }));
    }
    // handcuff rack and shotgun locker on the east wall
    bx(root, 0.035, 0.06, 0.66, 52.83, 1.64, -1.7, darkMetal);
    for (const hz of [-1.93, -1.7, -1.47]) {
      tor(root, 0.048, 0.012, 52.8, 1.54, hz - 0.035, steel, 0, Math.PI / 2, 0, 6, 12);
      tor(root, 0.048, 0.012, 52.8, 1.54, hz + 0.035, steel, 0, Math.PI / 2, 0, 6, 12);
    }
    bx(root, 0.03, 1.95, 0.5, 52.68, 0.975, 1.55, std(0x39434c, 0.55, 0.45), true);
    bx(root, 0.012, 1.66, 0.38, 52.525, 1.0, 1.55, glassSoft);
    bx(root, 0.02, 1.74, 0.025, 52.52, 0.98, 1.55, darkMetal);
    for (const gz of [1.45, 1.65]) {
      bx(root, 0.03, 0.78, 0.032, 52.575, 1.2, gz, darkMetal);
      bx(root, 0.035, 0.3, 0.075, 52.575, 0.62, gz, std(0x6a4a30, 0.75));
      bx(root, 0.02, 0.1, 0.03, 52.56, 1.02, gz, std(0x5a3f28, 0.8));
    }
    bx(root, 0.05, 0.09, 0.08, 52.51, 1.1, 1.76, brass);
    addCollider(colliders, 52.45, 52.9, 1.25, 1.85, { cam: false });
    // riot helmet and shield by the west wall
    {
      const hg = new THREE.Group(); hg.position.set(45.17, 0, -2.75); hg.rotation.y = Math.PI / 2; root.add(hg);
      bx(hg, 0.06, 0.06, 0.06, 0, 1.92, 0.0, brass);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x22262b, 0.42, 0.35)); dome.position.set(0, 1.74, 0.06); hg.add(dome);
      bx(hg, 0.27, 0.035, 0.24, 0, 1.74, 0.06, std(0x22262b, 0.42, 0.35));
      const visor = bx(hg, 0.22, 0.06, 0.02, 0, 1.765, 0.195, glassSoft); visor.rotation.x = -0.15;
    }
    {
      const sg = new THREE.Group(); sg.position.set(45.36, 0, -3.4); sg.rotation.y = Math.PI / 2; root.add(sg);
      const inner = new THREE.Group(); inner.rotation.x = -0.15; sg.add(inner);
      const shieldMat = std(0x1d2226, 0.3, 0.45, null, { transparent: true, opacity: 0.78 });
      bx(inner, 0.64, 1.08, 0.045, 0, 0.57, 0, shieldMat, true);
      bx(inner, 0.64, 0.06, 0.06, 0, 1.12, 0, darkMetal);
      bx(inner, 0.3, 0.06, 0.06, 0, 0.98, 0.005, std(0x101316, 0.3, 0.3));
      bx(inner, 0.05, 0.05, 0.06, -0.2, 0.7, 0.005, brass);
      bx(inner, 0.05, 0.05, 0.06, 0.2, 0.7, 0.005, brass);
    }
    addCollider(colliders, 45.2, 45.6, -3.75, -2.95, { cam: false });
    // alarm pull boxes: checkpoint, cafeteria and corridor end
    alarmBox(root, 45.18, 1.52, -1.75, Math.PI / 2);
    alarmBox(root, 40.4, 1.52, -6.2, Math.PI);
    alarmBox(root, 18.79, 1.62, -13.5, -Math.PI / 2);
    // exterior notice on the checkpoint outer wall
    addSign(root, 'All bags are searched', 44.81, 2.4, -2.6, 1.7, 0.34, -Math.PI / 2, '#17191c', '#d9b25c');
  }

  // ════ 5. Yard: barbed-wire coils, weeds, loose plate, ball, puddles, drain ════
  {
    const wire = std(0x2c2e32, 0.55, 0.6);
    const coilGeo = new THREE.TorusGeometry(0.16, 0.011, 5, 12);
    const addCoil = (x: number, z: number, alongX: boolean, phase: number): void => {
      const m = new THREE.Mesh(coilGeo, wire);
      m.position.set(x, 3.24, z);
      if (alongX) m.rotation.y = Math.PI / 2;
      m.rotation.z = (phase % 2 ? 0.38 : -0.38);
      root.add(m);
    };
    let ph = 0;
    for (let x = 25.45; x <= 42.6; x += 0.43) { addCoil(x, 7.06, true, ph++); addCoil(x, 38.94, true, ph++); }
    for (let z = 7.5; z <= 38.5; z += 0.43) addCoil(42.94, z, false, ph++);
    for (let z = 7.5; z <= 20.9; z += 0.43) addCoil(25.06, z, false, ph++);
    for (let z = 25.1; z <= 38.5; z += 0.43) addCoil(25.06, z, false, ph++);
    // weeds in the cracks
    const weedA = std(0x4a6a3a, 0.95), weedB = std(0x5c7a42, 0.95);
    const weed = (x: number, z: number, s = 1): void => {
      const r = rnd(Math.floor(x * 37 + z * 91) + 5);
      for (let k = 0; k < 6; k++) {
        const a = r() * Math.PI * 2, h = (0.14 + r() * 0.16) * s;
        const b = bx(root, 0.022 * s, h, 0.022 * s, x + (r() - 0.5) * 0.16 * s, h / 2, z + (r() - 0.5) * 0.16 * s, k % 2 ? weedA : weedB, false);
        b.rotation.set((r() - 0.5) * 0.7, a, (r() - 0.5) * 0.7);
      }
    };
    for (const [wx, wz, ws] of [[25.6, 7.7, 1.3], [42.4, 7.7, 1.2], [42.4, 38.3, 1.3], [26.1, 38.2, 1.1], [31.4, 33.9, 0.8], [41.9, 21.9, 0.9], [-21.5, -1.55, 1.1], [-9.2, -1.55, 0.9], [8.3, -1.55, 1.2], [15.8, -1.55, 1.0], [51.3, -10.4, 0.9], [-27.5, 5.3, 0.9], [-43.6, 20.4, 1.0], [4.45, 19.3, 0.9], [4.45, 3.8, 0.8], [-13.5, 2.5, 0.9], [44.2, -33.5, 0.9]] as [number, number, number][]) weed(wx, wz, ws);
    // loose weight plate, basketball and two puddles
    const plate = cyl(root, 0.27, 0.055, 40.2, 0.035, 33.15, std(0x22252a, 0.5, 0.55), 0, 0, 16); plate.rotation.z = 0.05;
    cyl(root, 0.07, 0.06, 40.2, 0.037, 33.15, std(0x0f1113, 0.5, 0.5), 0, 0, 10);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 9), std(0xc4632a, 0.85)); ball.position.set(35.45, 0.165, 9.0); ball.castShadow = true; root.add(ball);
    tor(root, 0.121, 0.006, 35.45, 0.165, 9.0, std(0x22252a, 0.7), Math.PI / 2, 0, 0, 5, 16);
    const puddleMat = std(0x26333d, 0.06, 0.5, null, { transparent: true, opacity: 0.55 });
    for (const [px, pz, pw, pd, pr] of [[31.6, 26.4, 3.0, 1.8, 0.4], [39.4, 22.6, 2.2, 1.5, -0.3], [29.0, 30.2, 1.6, 1.2, 0.9]] as [number, number, number, number, number][]) {
      const pdMesh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 18), puddleMat); pdMesh.rotation.x = -Math.PI / 2; pdMesh.rotation.z = pr;
      pdMesh.scale.set(pw, pd, 1); pdMesh.position.set(px, 0.056, pz); root.add(pdMesh);
    }
    // storm drain by the yard path
    floorGrate(root, 0.85, 0.85, 27.2, 26.0, 0.058, 0.1, std(0x3a3f44, 0.6, 0.5));
  }

  // ════ 6. Kitchen & cafeteria ════════════════════════════════════════════
  {
    // hanging pot rack over the prep island
    cyl(root, 0.025, 2.9, 33.6, 2.64, -24.6, darkMetal, 0, Math.PI / 2);
    for (const hx of [32.25, 34.95]) cyl(root, 0.016, 1.1, hx, 3.2, -24.6, darkMetal);
    for (let k = 0; k < 5; k++) {
      const hx = 32.5 + k * 0.55;
      if (k % 2 === 0) {
        cyl(root, 0.014, 0.22, hx, 2.52, -24.6, darkMetal);
        const pan = cyl(root, 0.14, 0.05, hx, 2.28, -24.6, steel, Math.PI / 2, 0, 14);
        pan.castShadow = true;
      } else {
        cyl(root, 0.014, 0.3, hx, 2.48, -24.6, darkMetal);
        const ladle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel); ladle.position.set(hx, 2.33, -24.6); root.add(ladle);
      }
    }
    // menu board on the dining-room side of the kitchen divider
    paperPanel(root, 2.3, 0.85, ["TODAY'S MENU", 'Breakfast  06:30  Oatmeal · Toast', 'Lunch  12:00  Stew · Cornbread', 'Dinner  18:00  Beans · Rice', 'No seconds. No exceptions.'], 40.5, 2.2, -20.86, 0, '#e8e0c9', '#2a241b', 512, 320);
    for (const sy of [1.765, 2.635]) bx(root, 2.36, 0.04, 0.04, 40.5, sy, -20.875, darkMetal);
    // stack of trays at the end of the serving counter
    for (let k = 0; k < 6; k++) bx(root, 0.5, 0.022, 0.36, 33.95, 1.085 + k * 0.024, -20.45, k % 2 ? std(0xd98a2b, 0.6, 0.15) : std(0x8a8f94, 0.55, 0.2));
    // wet floor sign
    {
      const g = new THREE.Group(); g.position.set(40.6, 0, -17.6); g.rotation.y = 0.35; root.add(g);
      const p1 = bx(g, 0.3, 0.62, 0.025, 0, 0.31, -0.09, yellowPaint, true); p1.rotation.x = 0.24;
      const p2 = bx(g, 0.3, 0.62, 0.025, 0, 0.31, 0.09, yellowPaint, true); p2.rotation.x = -0.24;
      const lbl = bx(g, 0.2, 0.2, 0.02, 0, 0.34, -0.125, darkMetal, false); lbl.rotation.x = 0.24;
    }
    addSign(root, 'Wash hands', 42.2, 2.42, -29.79, 1.2, 0.3, 0, '#ece4d0', '#2a3b2c');
    floorGrate(root, 0.7, 0.7, 41.0, -22.6, 0.055, 0);
  }

  // ════ 7. Workshop ═══════════════════════════════════════════════════════
  {
    // safety goggles on a hook of the tool rack
    tor(root, 0.042, 0.011, 35.28, 2.44, -45.56, darkMetal, 0, 0, 0, 5, 12);
    tor(root, 0.042, 0.011, 35.4, 2.44, -45.56, darkMetal, 0, 0, 0, 5, 12);
    cyl(root, 0.034, 0.012, 35.28, 2.44, -45.56, glassSoft, Math.PI / 2, 0, 10);
    cyl(root, 0.034, 0.012, 35.4, 2.44, -45.56, glassSoft, Math.PI / 2, 0, 10);
    bx(root, 0.3, 0.028, 0.02, 35.34, 2.5, -45.6, darkMetal);
    // paint cans, work order and clipboard on the workbench
    for (const [px, col] of [[39.0, 0x8a3a2a], [39.0, 0x2f5a7a], [42.45, 0x4a7a4a], [42.45, 0xd9b021]] as [number, number][]) {
      const py = px === 39.0 ? 1.075 : 1.075;
      cyl(root, 0.1, 0.17, px, py, -45.62 + (col === 0x2f5a7a || col === 0xd9b021 ? -0.02 : 0.12), std(col, 0.55, 0.3), 0, 0, 12);
      cyl(root, 0.103, 0.02, px, py + 0.09, -45.62 + (col === 0x2f5a7a || col === 0xd9b021 ? -0.02 : 0.12), steel, 0, 0, 12);
    }
    bx(root, 0.36, 0.012, 0.27, 40.1, 0.99, -45.5, std(0x6b5a45, 0.85));
    bx(root, 0.34, 0.01, 0.25, 40.1, 0.998, -45.5, cream);
    bx(root, 0.1, 0.02, 0.03, 40.1, 1.0, -45.38, steel);
    // sawdust piles under the bench edge
    for (const [sx, sz, ss] of [[39.7, -44.42, 1], [41.4, -44.52, 0.7], [40.4, -44.36, 0.5]] as [number, number, number][]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34 * ss, 0.11 * ss, 10), std(0xc7b58e, 0.98)); cone.position.set(sx, 0.072, sz); root.add(cone);
    }
    addSign(root, 'Goggles & gloves', 40.4, 2.55, -45.82, 1.6, 0.28, 0, '#17191c', '#d9b25c');
    // crawl-space grate in the workshop floor
    floorGrate(root, 1.15, 1.15, 31.4, -40.5, 0.06, 0.05, rustMat);
    for (const gx of [30.78, 32.02]) bx(root, 0.1, 0.05, 1.3, gx, 0.055, -40.5, rustMat);
    // second extinguisher by the workshop door (inside, north wall)
    const ext2 = createFireExtinguisherModel(true); ext2.position.set(37.6, 0, -34.22); ext2.rotation.y = Math.PI; root.add(ext2);
  }

  // ════ 8. Visiting room & administration (x -51..-29, z -45..-33) ═══════
  {
    // visiting side is west of the x -38 divider (administration is east); south wall inner face is z -33.15, door x -41.25..-38.75
    // row of fixed chairs along the south wall, west of the door
    for (const cx of [-47.9, -47.2, -46.5, -45.8]) chair(root, cx, -33.58, 0);
    addCollider(colliders, -48.25, -45.45, -33.85, -33.3, { cam: false });
    // vending machine beside the door on the visiting side
    const vend = createVendingMachineModel(0x2f5a3a); vend.position.set(-42.6, 0, -33.62); vend.rotation.y = Math.PI; root.add(vend);
    addCollider(colliders, -43.2, -42.0, -34.05, -33.2, { cam: false });
    // hand sanitiser stand by the door, clear of the doorway
    cyl(root, 0.16, 0.035, -41.65, 0.02, -33.55, darkMetal, 0, 0, 12);
    cyl(root, 0.024, 1.25, -41.65, 0.64, -33.55, steel);
    bx(root, 0.1, 0.18, 0.07, -41.65, 1.35, -33.55, white);
    bx(root, 0.035, 0.035, 0.07, -41.65, 1.46, -33.55, darkMetal);
    addCollider(colliders, -41.85, -41.45, -33.75, -33.35, { cam: false });
    // radiator and notice signs
    radiator(root, -45.6, -33.3, Math.PI, 10);
    addSign(root, 'No contact visits', -50.82, 3.1, -44.0, 1.8, 0.34, Math.PI / 2, '#17191c', '#d9b25c');
    put(root, decalPlane(stainTexture(41, '40,36,30'), 1.4, 1.8, -50.84, 1.4, -34.6, Math.PI / 2, 0.5));
  }

  // ════ 9. Graffiti, scratches and grime in the tunnel and showers ══════════
  {
    // tunnel east wall inner face is x -13.325; decals and the vent sit just in front of it
    put(tunnelRoot, decalPlane(graffitiTexture(3, '#d84a8a'), 1.6, 0.8, -13.345, 1.35, 18.5, -Math.PI / 2, 0.8));
    put(tunnelRoot, decalPlane(graffitiTexture(5, '#4aa8d8'), 1.5, 0.75, -16.64, 1.5, 9.0, Math.PI / 2, 0.75));
    put(tunnelRoot, decalPlane(graffitiTexture(7, '#d8c14a'), 1.4, 0.7, -13.345, 1.15, -5.0, -Math.PI / 2, 0.75));
    put(tunnelRoot, decalPlane(graffitiTexture(9, '#7ad86a'), 1.5, 0.75, -16.64, 1.6, 27.0, Math.PI / 2, 0.7));
    put(tunnelRoot, decalPlane(scratchTex[0], 0.9, 0.56, -16.64, 1.42, 14.6, Math.PI / 2, 0.75));
    put(tunnelRoot, decalPlane(scratchTex[1], 0.9, 0.56, -13.345, 1.46, 29.2, -Math.PI / 2, 0.7));
    vent(tunnelRoot, 0.9, 0.5, -13.35, 2.55, 22.0, -Math.PI / 2);
    floorGrate(tunnelRoot, 0.6, 0.6, -15.9, 2.0, 0.03, 0.2, rustMat);
    put(root, decalPlane(graffitiTexture(11, '#d8d8d0'), 1.5, 0.75, -39.82, 1.55, -12.6, Math.PI / 2, 0.7));
    // shower room south wall inner face is z -9.15; the radiator sits on it at x -35
    put(root, decalPlane(graffitiTexture(13, '#d87a4a'), 1.4, 0.7, -32.0, 1.6, -9.13, Math.PI, 0.7));
    radiator(root, -35.0, -9.32, Math.PI, 10);
  }
}
