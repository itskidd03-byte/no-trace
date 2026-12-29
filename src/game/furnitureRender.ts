import * as THREE from 'three';
import { boxMesh, std } from './worldkit';

// ── Home furniture models ──────────────────────────────────────────────────
// Low-poly pieces built from the same box / cylinder / sphere parts as the rest of
// the game. Origin is the floor centre and the front faces +Z. Wall pieces (art,
// mirror, shelf_small, towel_rack) keep their back on the plane z = 0 and extend
// toward +Z. The caller places the piece and adds the collider.

export interface FxSpec { model: string; a: number; b: number; c: number; w: number; d: number; }

const WHITE = 0xe8e4dc;
const DARK = 0x1b1d20;
const BOOKS = [0x7a352c, 0x2f4d6b, 0x48623f, 0x8a6c2f, 0x5c3b5c];

function bx(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = boxMesh(w, h, d, 0, 0, 0, mat, true, true);
  m.position.set(x, y, z); g.add(m); return m;
}
function cy(g: THREE.Group, rt: number, rb: number, h: number, seg: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
function sp(g: THREE.Group, r: number, mat: THREE.Material, x: number, y: number, z: number, sy = 1): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat);
  m.position.set(x, y, z); m.scale.y = sy; m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
function bxr(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = bx(g, w, h, d, mat, x, y, z); m.rotation.set(rx, ry, rz); return m;
}
function spr(g: THREE.Group, r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = sp(g, r, mat, x, y, z, sy); m.scale.set(sx, sy, sz); return m;
}
/** Four corner legs for a w × d footprint. */
function legs(g: THREE.Group, w: number, d: number, h: number, mat: THREE.Material, inset = 0.08, thick = 0.07): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, thick, h, thick, mat, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset));
}
/** Book row: standing spines along x, alternating from the given colours. */
function books(g: THREE.Group, x0: number, x1: number, y: number, z: number, depth: number, top: number, seed: number): void {
  let x = x0;
  for (let i = 0; seed > 0 && x < x1; i++, seed--) {
    const bw = 0.055 + ((i * 37 + seed * 13) % 5) * 0.012;
    const bh = top * (0.72 + ((i * 17 + seed * 7) % 5) * 0.07);
    bx(g, Math.min(bw, x1 - x), bh, depth, std(BOOKS[(i + seed) % BOOKS.length], 0.9), x + bw / 2, y + bh / 2, z);
    x += bw + 0.012;
  }
}

function sofa(g: THREE.Group, spec: FxSpec, seats: number): void {
  const { w, d, a, b, c } = spec;
  const A = std(a, 0.86), B = std(b, 0.9), C = std(c, 0.6, 0.3);
  bx(g, w, 0.34, d, A, 0, 0.29, 0);                          // seat base
  bx(g, w, 0.62, 0.24, A, 0, 0.74, -d / 2 + 0.13);           // backrest
  bx(g, 0.24, 0.6, d, A, -w / 2 + 0.12, 0.56, 0);            // arms
  bx(g, 0.24, 0.6, d, A, w / 2 - 0.12, 0.56, 0);
  const inner = w - 0.52, cw = inner / seats;
  for (let i = 0; i < seats; i++) {
    bx(g, cw - 0.03, 0.14, d - 0.3, B, -inner / 2 + cw * (i + 0.5), 0.53, 0.06);
    bx(g, cw - 0.06, 0.42, 0.14, B, -inner / 2 + cw * (i + 0.5), 0.82, -d / 2 + 0.34);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.08, 0.13, 0.08, C, sx * (w / 2 - 0.14), 0.065, sz * (d / 2 - 0.14));
}

function table(g: THREE.Group, w: number, d: number, topY: number, thick: number, a: number, b: number): void {
  bx(g, w, thick, d, std(a, 0.82), 0, topY - thick / 2, 0);
  legs(g, w, d, topY - thick, std(b, 0.8), 0.08, 0.07);
}

function chair(g: THREE.Group, x: number, seatY: number, a: number, b: number, backZ: number): void {
  const A = std(a, 0.85), B = std(b, 0.8);
  bx(g, 0.44, 0.06, 0.44, A, x, seatY, 0);
  bx(g, 0.44, 0.5, 0.06, A, x, seatY + 0.28, backZ);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.05, seatY - 0.03, 0.05, B, x + sx * 0.18, (seatY - 0.03) / 2, sz * 0.18);
}

function stool(g: THREE.Group, x: number, a: number, b: number, c: number): void {
  const A = std(a, 0.85), B = std(b, 0.5, 0.4), C = std(c, 0.4, 0.6);
  cy(g, 0.19, 0.19, 0.07, 14, A, x, 0.72, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.04, 0.7, 0.04, B, x + sx * 0.15, 0.35, sz * 0.15);
  bx(g, 0.32, 0.03, 0.03, C, x, 0.24, 0.15); bx(g, 0.32, 0.03, 0.03, C, x, 0.24, -0.15);
  bx(g, 0.03, 0.03, 0.32, C, x + 0.15, 0.24, 0); bx(g, 0.03, 0.03, 0.32, C, x - 0.15, 0.24, 0);
}

function doorPair(g: THREE.Group, w: number, y0: number, y1: number, z: number, mat: THREE.Material, handle: THREE.Material, half: boolean): void {
  // Two doors on a +z face. half = split top/bottom drawer fronts instead.
  if (half) {
    for (const sx of [-1, 1]) for (const sy of [0, 1]) {
      const hh = (y1 - y0) / 2 - 0.03, yy = y0 + hh / 2 + (sy ? (y1 - y0) / 2 + 0.015 : 0);
      bx(g, w / 2 - 0.04, hh, 0.03, mat, sx * (w / 4), yy, z);
      cy(g, 0.025, 0.025, 0.03, 8, handle, sx * 0.05, yy, z + 0.025, Math.PI / 2);
    }
  } else {
    for (const sx of [-1, 1]) {
      bx(g, w / 2 - 0.03, y1 - y0, 0.03, mat, sx * (w / 4), (y0 + y1) / 2, z);
      bx(g, 0.03, 0.16, 0.04, handle, sx * 0.07, (y0 + y1) / 2, z + 0.025);
    }
  }
}

/** Bed with frame, headboard, mattress, pillows and a blanket. */
function bedPiece(g: THREE.Group, spec: FxSpec, pillows: number): void {
  const { w, d, a, b, c } = spec;
  const A = std(a, 0.86), B = std(b, 0.92), C = std(c, 0.9);
  const frame = std(new THREE.Color(a).multiplyScalar(0.72).getHex(), 0.86);
  bx(g, w, 0.22, d, frame, 0, 0.2, 0);                                  // frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.09, 0.16, 0.09, frame, sx * (w / 2 - 0.08), 0.08, sz * (d / 2 - 0.08));
  bx(g, w + 0.04, 0.95, 0.1, A, 0, 0.48, -d / 2 + 0.05);              // headboard
  bx(g, w + 0.08, 0.08, 0.14, frame, 0, 0.98, -d / 2 + 0.05);
  bx(g, w - 0.12, 0.2, d - 0.16, B, 0, 0.41, 0.01);                    // mattress
  const inner = w - 0.24, pw = Math.min(0.62, inner / pillows - 0.06);
  for (let i = 0; i < pillows; i++) {
    const px = -inner / 2 + (inner / pillows) * (i + 0.5);
    spr(g, 0.2, std(WHITE, 0.96), px, 0.56, -d / 2 + 0.34, Math.max(1.4, pw / 0.28), 0.42, 1.15);
  }
  bx(g, w - 0.08, 0.07, d * 0.62, C, 0, 0.52, d * 0.17);               // blanket
  bx(g, w - 0.08, 0.05, 0.14, std(new THREE.Color(c).multiplyScalar(0.82).getHex(), 0.94), 0, 0.56, -d * 0.14);
}

/** Tall stool with a round seat and a foot ring. */
function barStool(g: THREE.Group, x: number, a: number, b: number, c: number, back = false): void {
  const A = std(a, 0.84), B = std(b, 0.45, 0.55), C = std(c, 0.4, 0.6);
  cy(g, 0.2, 0.2, 0.07, 14, A, x, 0.76, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.035, 0.73, 0.035, B, x + sx * 0.15, 0.365, sz * 0.15);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 5, 16), C); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.28, 0); ring.castShadow = true; g.add(ring);
  if (back) {
    bx(g, 0.03, 0.3, 0.03, B, x - 0.14, 0.94, -0.15); bx(g, 0.03, 0.3, 0.03, B, x + 0.14, 0.94, -0.15);
    bx(g, 0.34, 0.16, 0.045, A, x, 1.07, -0.15);
  }
}

/** Compact flat-screen television on a pedestal stand. */
function flatTv(g: THREE.Group, w: number, c: number): void {
  const sw = Math.min(1.45, Math.max(0.8, w * 0.8));
  bx(g, sw * 0.5, 0.035, 0.24, std(DARK, 0.5, 0.4), 0, 0.02, 0.02);
  bx(g, 0.09, 0.2, 0.05, std(DARK, 0.5, 0.4), 0, 0.13, -0.03);
  bx(g, sw + 0.06, sw * 0.6, 0.055, std(0x121417, 0.45, 0.45), 0, 0.24 + sw * 0.3, -0.02);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.04, sw * 0.56), new THREE.MeshStandardMaterial({ color: 0x121c24, emissive: c, emissiveIntensity: 0.35, roughness: 0.2 }));
  screen.position.set(0, 0.24 + sw * 0.3, 0.01); g.add(screen);
}

/** Build one furniture piece. Unknown models fall back to a plain cabinet. */
export function createFurniturePiece(spec: FxSpec): THREE.Group {
  const g = new THREE.Group();
  const { a, b, c, w, d } = spec;
  const A = std(a, 0.84), B = std(b, 0.86), C = std(c, 0.6, 0.35);
  switch (spec.model) {
    case 'sofa': sofa(g, spec, 3); break;
    case 'armchair': sofa(g, spec, 1); break;
    case 'pouf':
      cy(g, w / 2, w / 2 - 0.03, 0.36, 16, A, 0, 0.19, 0);
      cy(g, w / 2 - 0.03, w / 2 - 0.03, 0.06, 16, B, 0, 0.4, 0);
      cy(g, 0.03, 0.03, 0.02, 8, C, 0, 0.44, 0);
      break;
    case 'table_low': table(g, w, d, 0.42, 0.07, a, b); bx(g, w - 0.3, 0.05, d - 0.3, B, 0, 0.16, 0); break;
    case 'side_table':
      table(g, w, d, 0.55, 0.06, a, b);
      bx(g, w - 0.22, 0.16, 0.03, C, 0, 0.42, d / 2 - 0.06);
      cy(g, 0.025, 0.025, 0.04, 8, C, 0, 0.42, d / 2 - 0.04, Math.PI / 2);
      break;
    case 'table_round': {
      const r = 0.62;
      cy(g, r, r, 0.07, 22, A, 0, 0.78, 0);
      cy(g, 0.09, 0.2, 0.74, 10, B, 0, 0.38, 0);
      cy(g, 0.36, 0.4, 0.05, 14, B, 0, 0.03, 0);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + 0.5;
        const cg = new THREE.Group();
        chair(cg, 0, 0.46, c, c, -0.2);
        cg.position.set(Math.cos(ang) * 0.86, 0, Math.sin(ang) * 0.86);
        cg.rotation.y = Math.PI / 2 - ang;
        g.add(cg);
      }
      break;
    }
    case 'chair': chair(g, 0, 0.46, a, b, -d / 2 + 0.05); break;
    case 'chair_pair': chair(g, -0.3, 0.46, a, b, -d / 2 + 0.05); chair(g, 0.3, 0.46, a, b, -d / 2 + 0.05); break;
    case 'stool': stool(g, 0, a, b, c); break;
    case 'stool_pair': stool(g, -0.3, a, b, c); stool(g, 0.3, a, b, c); break;
    case 'tv': {
      const sw = w - 0.1;
      bx(g, sw, 0.42, d - 0.08, A, 0, 0.25, 0);
      bx(g, sw / 2 - 0.06, 0.28, 0.03, B, -sw / 4 + 0.01, 0.25, d / 2 - 0.03);
      bx(g, sw / 2 - 0.06, 0.28, 0.03, B, sw / 4 - 0.01, 0.25, d / 2 - 0.03);
      for (const sx of [-1, 1]) bx(g, 0.34, 0.06, 0.06, C, sx * 0.5, 0.49, 0);
      bx(g, 1.78, 1.02, 0.07, std(DARK, 0.5, 0.5), 0, 1.03, -0.02);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.9, 0.02), new THREE.MeshStandardMaterial({ color: 0x16242e, emissive: c, emissiveIntensity: 0.55, roughness: 0.25 }));
      screen.position.set(0, 1.03, 0.03); g.add(screen);
      break;
    }
    case 'lamp':
      cy(g, 0.2, 0.24, 0.05, 14, A, 0, 0.025, 0);
      cy(g, 0.025, 0.025, 1.5, 8, B, 0, 0.78, 0);
      cy(g, 0.14, 0.3, 0.34, 14, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45, roughness: 0.6 }), 0, 1.64, 0);
      break;
    case 'lamp_small':
      cy(g, 0.14, 0.17, 0.04, 12, A, 0, 0.02, 0);
      cy(g, 0.02, 0.02, 0.9, 8, A, 0, 0.48, 0);
      cy(g, 0.1, 0.2, 0.24, 12, new THREE.MeshStandardMaterial({ color: b, emissive: b, emissiveIntensity: 0.45, roughness: 0.6 }), 0, 1.12, 0);
      break;
    case 'bookshelf': {
      const h = 2.1;
      for (const sx of [-1, 1]) bx(g, 0.05, h, d, A, sx * (w / 2 - 0.025), h / 2, -0.01);
      bx(g, w, 0.05, d, A, 0, h - 0.025, -0.01);
      bx(g, w, 0.06, d, A, 0, 0.03, -0.01);
      bx(g, w, h, 0.03, A, 0, h / 2, -d / 2 + 0.015);
      for (let i = 1; i <= 4; i++) bx(g, w - 0.1, 0.04, d - 0.04, A, 0, 0.08 + i * 0.42, 0);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) if ((k + r) % 3 !== 2) bx(g, 0.13, 0.3, d - 0.12, ((k + r) % 2 ? B : C), -w / 2 + 0.16 + k * 0.175, 0.25 + r * 0.42, 0);
      break;
    }
    case 'shelf_small':
      bx(g, w, 0.8, d, A, 0, 1.52, d / 2);
      bx(g, w - 0.1, 0.34, 0.02, std(0x2a2d31, 0.2, 0.3), 0, 1.36, d + 0.005);
      for (let i = 0; i < 5; i++) {
        const bx0 = -w / 2 + 0.12 + i * ((w - 0.24) / 4);
        cy(g, 0.04, 0.045, 0.2 + (i % 3) * 0.04, 8, i % 2 ? B : C, bx0, 1.22, d - 0.02);
      }
      bx(g, w - 0.1, 0.02, 0.02, B, 0, 1.7, d - 0.03);
      break;
    case 'cabinet':
      bx(g, w, 0.78, d, A, 0, 0.5, 0);
      bx(g, w + 0.06, 0.05, d + 0.06, B, 0, 0.915, 0);
      doorPair(g, w - 0.06, 0.13, 0.86, d / 2 + 0.005, C, std(0xc9aa5a, 0.3, 0.75), false);
      legs(g, w, d, 0.12, std(DARK, 0.6, 0.4), 0.07, 0.06);
      break;
    case 'dresser':
      bx(g, w, 0.84, d, A, 0, 0.52, 0);
      bx(g, w + 0.04, 0.04, d + 0.04, A, 0, 0.96, 0);
      doorPair(g, w - 0.08, 0.14, 0.92, d / 2 + 0.005, B, std(c, 0.4, 0.6), true);
      legs(g, w, d, 0.11, std(DARK, 0.6, 0.4), 0.08, 0.07);
      break;
    case 'wardrobe': {
      const h = 2.2;
      bx(g, w, h - 0.1, d, A, 0, h / 2 + 0.05, 0);
      bx(g, w + 0.06, 0.1, d + 0.06, std(new THREE.Color(a).multiplyScalar(0.7).getHex(), 0.86), 0, 0.05, 0);
      bx(g, w + 0.06, 0.07, d + 0.06, A, 0, h + 0.02, 0);
      doorPair(g, w - 0.04, 0.16, h - 0.12, d / 2 + 0.01, B, C, false);
      break;
    }
    case 'desk':
      bx(g, w, 0.06, d, A, 0, 0.76, 0);
      bx(g, 0.06, 0.73, d - 0.1, B, -w / 2 + 0.05, 0.365, 0);
      bx(g, 0.06, 0.73, d - 0.1, B, w / 2 - 0.05, 0.365, 0);
      bx(g, 0.42, 0.5, d - 0.16, C, w / 2 - 0.32, 0.48, 0);
      for (const yy of [0.36, 0.58]) bx(g, 0.04, 0.03, 0.03, std(0xc9aa5a, 0.3, 0.75), w / 2 - 0.32, yy, d / 2 - 0.07);
      bx(g, w - 0.06, 0.34, 0.05, A, 0, 0.97, -d / 2 + 0.05);
      bx(g, w - 0.3, 0.02, 0.14, A, 0, 1.13, -d / 2 + 0.1);
      bx(g, 0.36, 0.24, 0.02, std(0x203342, 0.15, 0.4, null, { emissive: 0x1f4a66, emissiveIntensity: 0.7 }), 0.25, 0.98, -d / 2 + 0.08);
      break;
    case 'bench':
      bx(g, w, 0.16, d, A, 0, 0.4, 0);
      bx(g, w + 0.04, 0.04, d + 0.04, std(new THREE.Color(a).multiplyScalar(0.75).getHex(), 0.88), 0, 0.3, 0);
      legs(g, w, d, 0.3, B, 0.08, 0.06);
      break;
    case 'plant': {
      const r = Math.min(w, d) / 2 - 0.04;
      cy(g, r * 0.72, r * 0.55, 0.5, 12, B, 0, 0.25, 0);
      cy(g, r * 0.8, r * 0.74, 0.06, 12, B, 0, 0.52, 0);
      for (let i = 0; i < 7; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, 1.15 + (i % 3) * 0.12, 5), A);
        leaf.position.set(Math.sin(i * 1.9) * r * 0.4, 1.1 + (i % 3) * 0.14, Math.cos(i * 1.9) * r * 0.35);
        leaf.rotation.z = Math.sin(i * 2.3) * 0.42; leaf.rotation.x = Math.cos(i * 1.7) * 0.32;
        leaf.castShadow = true; g.add(leaf);
      }
      break;
    }
    case 'rug':
      bx(g, w, 0.022, d, std(a, 0.98), 0, 0.012, 0);
      bx(g, w - 0.4, 0.012, d - 0.4, std(b, 0.98), 0, 0.026, 0);
      break;
    case 'art': {
      const h = 0.75;
      bx(g, w, h, d * 0.6, A, 0, 1.52, d * 0.3);
      bx(g, w - 0.14, h - 0.14, 0.02, B, 0, 1.52, d * 0.62);
      bx(g, (w - 0.3) * 0.45, (h - 0.3) * 0.5, 0.02, std(c, 0.9), -w * 0.14, 1.56, d * 0.635);
      bx(g, (w - 0.3) * 0.3, (h - 0.3) * 0.7, 0.02, std(new THREE.Color(c).multiplyScalar(0.6).getHex(), 0.9), w * 0.17, 1.48, d * 0.635);
      break;
    }
    case 'mirror': {
      const h = 1.6;
      bx(g, w, h, d * 0.5, A, 0, 1.15, d * 0.25);
      const glass = new THREE.MeshStandardMaterial({ color: b, roughness: 0.08, metalness: 0.45, emissive: b, emissiveIntensity: 0.12 });
      bx(g, w - 0.12, h - 0.12, 0.02, glass, 0, 1.15, d * 0.52);
      break;
    }
    case 'towel_rack':
      for (const yy of [1.62, 1.76]) {
        bx(g, w, 0.04, 0.04, A, 0, yy, 0.08);
        for (const sx of [-1, 1]) bx(g, 0.05, 0.05, 0.08, C, sx * (w / 2 - 0.04), yy, 0.04);
      }
      for (const sx of [-1, 1]) {
        bx(g, w * 0.36, 0.52, 0.05, B, sx * w * 0.22, 1.44, 0.11);
        bx(g, w * 0.36, 0.04, 0.07, std(new THREE.Color(b).multiplyScalar(0.8).getHex(), 0.96), sx * w * 0.22, 1.19, 0.11);
      }
      break;
    case 'hamper': {
      const r = Math.min(w, d) / 2 - 0.02;
      cy(g, r, r * 0.86, 0.56, 14, A, 0, 0.28, 0);
      cy(g, r * 0.9, r * 0.9, 0.07, 14, B, 0, 0.6, 0);
      cy(g, r * 0.99, r * 0.97, 0.05, 14, C, 0, 0.16, 0);
      cy(g, r * 0.94, r * 0.92, 0.04, 14, C, 0, 0.44, 0);
      break;
    }
    case 'vanity': {
      bx(g, w, 0.62, d, A, 0, 0.48, 0);
      bx(g, w + 0.05, 0.05, d + 0.05, B, 0, 0.82, 0);
      bx(g, w / 2 - 0.08, 0.4, 0.03, std(new THREE.Color(a).multiplyScalar(0.75).getHex(), 0.86), -w / 4 + 0.02, 0.48, d / 2 + 0.005);
      bx(g, w / 2 - 0.08, 0.4, 0.03, std(new THREE.Color(a).multiplyScalar(0.75).getHex(), 0.86), w / 4 - 0.02, 0.48, d / 2 + 0.005);
      bx(g, w * 0.56, 0.09, d * 0.6, std(WHITE, 0.4), 0, 0.89, 0);
      cy(g, 0.02, 0.02, 0.2, 8, C, 0, 1.0, -d / 2 + 0.1);
      bx(g, 0.08, 0.04, 0.12, C, 0, 1.1, -d / 2 + 0.14);
      legs(g, w, d, 0.17, std(DARK, 0.6, 0.4), 0.07, 0.06);
      bx(g, w - 0.1, 0.8, 0.05, C, 0, 1.52, -d / 2 + 0.025);
      const glass = new THREE.MeshStandardMaterial({ color: 0xa8c4d4, roughness: 0.08, metalness: 0.45, emissive: 0x6f93a3, emissiveIntensity: 0.15 });
      bx(g, w - 0.24, 0.66, 0.02, glass, 0, 1.52, -d / 2 + 0.055);
      break;
    }
    case 'kitchen_island':
      bx(g, w, 0.76, d, A, 0, 0.49, 0);
      bx(g, w + 0.08, 0.06, d + 0.08, B, 0, 0.9, 0);
      for (let i = 0; i < 2; i++) bx(g, w - 0.16, 0.03, 0.03, B, 0, 0.26 + i * 0.3, d / 2 - 0.01);
      bx(g, w - 0.16, 0.32, 0.02, std(new THREE.Color(a).multiplyScalar(0.72).getHex(), 0.86), 0, 0.54, d / 2 - 0.005);
      bx(g, w * 0.5, 0.04, 0.04, C, 0, 0.74, d / 2 + 0.04);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.07, 0.11, 0.07, std(DARK, 0.6, 0.4), sx * (w / 2 - 0.1), 0.055, sz * (d / 2 - 0.1));
      break;
    case 'bar_cart': {
      bx(g, w, 0.05, d, A, 0, 0.34, 0);
      bx(g, w, 0.05, d, A, 0, 0.78, 0);
      bx(g, w + 0.04, 0.05, d + 0.04, B, 0, 0.83, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        bx(g, 0.04, 0.8, 0.04, C, sx * (w / 2 - 0.04), 0.45, sz * (d / 2 - 0.04));
        cy(g, 0.05, 0.05, 0.04, 10, std(DARK, 0.9), sx * (w / 2 - 0.04), 0.05, sz * (d / 2 - 0.04), 0, Math.PI / 2);
      }
      bx(g, w - 0.14, 0.02, 0.02, C, 0, 0.56, d / 2 - 0.02);
      for (const [ox, hh] of [[-0.2, 0.26], [-0.08, 0.2], [0.2, 0.28]] as [number, number][]) {
        cy(g, 0.035, 0.045, hh, 8, C, ox, 0.86 + hh / 2, 0);
        cy(g, 0.015, 0.015, 0.08, 6, C, ox, 0.9 + hh, 0);
      }
      break;
    }
    case 'globe': {
      cy(g, 0.2, 0.24, 0.05, 14, C, 0, 0.025, 0);
      cy(g, 0.035, 0.05, 0.85, 10, C, 0, 0.46, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 6, 20), std(b, 0.4, 0.6));
      ring.position.set(0, 1.1, 0); ring.rotation.z = 0.4; ring.castShadow = true; g.add(ring);
      sp(g, 0.22, A, 0, 1.1, 0, 1);
      cy(g, 0.09, 0.12, 0.06, 12, C, 0, 0.9, 0);
      break;
    }
    // ── New living room / bedroom / kitchen / office models ──
    case 'recliner': {
      sofa(g, { ...spec, w: Math.max(0.86, w), d: Math.max(0.86, d) }, 1);
      bx(g, 0.5, 0.1, 0.42, B, 0, 0.2, d / 2 + 0.16);                 // footrest pad
      for (const sx of [-1, 1]) bx(g, 0.05, 0.16, 0.36, C, sx * 0.22, 0.12, d / 2 + 0.18);
      bx(g, 0.035, 0.3, 0.035, std(DARK, 0.5, 0.5), w / 2 + 0.04, 0.52, 0.1);
      sp(g, 0.035, C, w / 2 + 0.04, 0.68, 0.1);
      bx(g, w - 0.6, 0.36, 0.12, B, 0, 1.02, -d / 2 + 0.3);              // head pad
      break;
    }
    case 'tv_stand':
      bx(g, w, 0.42, d, A, 0, 0.28, 0);
      bx(g, w + 0.05, 0.05, d + 0.05, B, 0, 0.515, 0);
      bx(g, w - 0.12, 0.26, 0.02, std(DARK, 0.4, 0.3), 0, 0.28, d / 2 + 0.006);
      bx(g, w * 0.4, 0.1, 0.05, std(0x1b1d20, 0.5, 0.4), 0, 0.3, -d / 2 + 0.2);
      legs(g, w, d, 0.1, std(DARK, 0.6, 0.4), 0.08, 0.06);
      break;
    case 'tv_flat': flatTv(g, w, c); break;
    case 'computer_desk': {
      bx(g, w, 0.055, d, A, 0, 0.75, 0);
      for (const sx of [-1, 1]) bx(g, 0.06, 0.72, d - 0.08, B, sx * (w / 2 - 0.05), 0.36, 0);
      bx(g, w - 0.2, 0.14, 0.04, B, 0, 0.6, -d / 2 + 0.06);
      // monitor + stand
      bx(g, 0.22, 0.025, 0.16, std(DARK, 0.5, 0.4), -0.1, 0.79, -d / 2 + 0.16);
      bx(g, 0.05, 0.16, 0.04, std(DARK, 0.5, 0.4), -0.1, 0.88, -d / 2 + 0.14);
      bx(g, 0.6, 0.38, 0.04, std(0x121417, 0.4, 0.4), -0.1, 1.14, -d / 2 + 0.13);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.33), new THREE.MeshStandardMaterial({ color: 0x16242e, emissive: c, emissiveIntensity: 0.6, roughness: 0.2 }));
      scr.position.set(-0.1, 1.14, -d / 2 + 0.155); g.add(scr);
      // keyboard, mouse and tower
      bx(g, 0.42, 0.025, 0.14, std(0x24282c, 0.6, 0.3), -0.1, 0.79, d / 2 - 0.2);
      spr(g, 0.045, std(0x24282c, 0.6, 0.3), 0.22, 0.8, d / 2 - 0.2, 1, 0.55, 1.3);
      bx(g, 0.2, 0.44, 0.44, std(0x1e2126, 0.5, 0.4), w / 2 - 0.2, 0.24, 0.02);
      for (let i = 0; i < 3; i++) bx(g, 0.14, 0.015, 0.02, std(0x3a4046, 0.5, 0.4), w / 2 - 0.2, 0.4 - i * 0.05, 0.245);
      sp(g, 0.016, std(c, 0.4, 0.2, null, { emissive: c, emissiveIntensity: 1.2 }), w / 2 - 0.27, 0.44, 0.24);
      // office chair in front
      cy(g, 0.03, 0.03, 0.34, 8, std(DARK, 0.5, 0.5), -0.1, 0.24, d / 2 + 0.35);
      for (let i = 0; i < 5; i++) { const a2 = i * Math.PI * 0.4; bxr(g, 0.26, 0.03, 0.045, std(DARK, 0.5, 0.5), -0.1 + Math.cos(a2) * 0.14, 0.06, d / 2 + 0.35 + Math.sin(a2) * 0.14, 0, -a2, 0); }
      bx(g, 0.44, 0.07, 0.42, C, -0.1, 0.45, d / 2 + 0.35);
      bx(g, 0.42, 0.42, 0.06, C, -0.1, 0.7, d / 2 + 0.55);
      bx(g, 0.05, 0.28, 0.05, std(DARK, 0.5, 0.5), -0.1, 0.5, d / 2 + 0.53);
      break;
    }
    case 'fridge': {
      const fw = Math.max(0.68, w), fd = Math.max(0.62, d), fh = 1.82;
      const shell = std(0xb9bdc0, 0.38, 0.55), trim = std(0x8c9195, 0.4, 0.5);
      bx(g, fw, fh, fd, shell, 0, fh / 2 + 0.02, 0);
      bx(g, fw + 0.02, 0.03, fd + 0.02, trim, 0, 0.03, 0);
      bx(g, fw - 0.02, 0.025, 0.02, std(DARK, 0.6, 0.3), 0, 1.22, fd / 2 + 0.005);
      bx(g, fw - 0.02, 0.025, 0.02, std(DARK, 0.6, 0.3), 0, 0.4, fd / 2 + 0.005);
      bx(g, 0.035, 0.42, 0.05, trim, fw / 2 - 0.09, 1.46, fd / 2 + 0.035);
      bx(g, 0.035, 0.56, 0.05, trim, fw / 2 - 0.09, 0.82, fd / 2 + 0.035);
      // magnets and a note on the freezer door
      bx(g, 0.14, 0.18, 0.01, std(0xd9d2bd, 0.9), -0.14, 1.46, fd / 2 + 0.012);
      sp(g, 0.022, std(0xc2412f, 0.6), -0.2, 1.56, fd / 2 + 0.02);
      sp(g, 0.022, std(0x2f6b9c, 0.6), -0.07, 1.36, fd / 2 + 0.02);
      break;
    }
    case 'stove': {
      const sw = Math.max(0.7, w), sd = Math.max(0.6, d);
      const body = std(0xd0cec8, 0.45, 0.35), darkM = std(0x1c1e21, 0.5, 0.35), steelM = std(0x9aa0a6, 0.35, 0.7);
      bx(g, sw, 0.86, sd, body, 0, 0.45, 0);
      bx(g, sw + 0.03, 0.05, sd + 0.03, darkM, 0, 0.9, 0);
      bx(g, sw, 0.26, 0.08, body, 0, 1.05, -sd / 2 + 0.05);
      for (let i = 0; i < 4; i++) cy(g, 0.028, 0.028, 0.04, 8, darkM, -sw / 2 + 0.14 + i * ((sw - 0.28) / 3), 1.06, -sd / 2 + 0.1, Math.PI / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        cy(g, 0.11, 0.11, 0.025, 14, darkM, sx * sw * 0.24, 0.935, sz * sd * 0.22);
        cy(g, 0.07, 0.07, 0.03, 12, std(0x44484d, 0.7, 0.4), sx * sw * 0.24, 0.94, sz * sd * 0.22);
      }
      bx(g, sw - 0.14, 0.04, 0.05, steelM, 0, 0.76, sd / 2 + 0.04);      // oven handle
      for (const sx of [-1, 1]) bx(g, 0.05, 0.05, 0.05, steelM, sx * (sw / 2 - 0.14), 0.76, sd / 2 + 0.025);
      bx(g, sw - 0.22, 0.34, 0.02, std(0x14171a, 0.2, 0.3, null, { emissive: 0x2a1a0a, emissiveIntensity: 0.35 }), 0, 0.48, sd / 2 + 0.012);
      bx(g, sw - 0.3, 0.28, 0.015, std(0x2c3236, 0.3, 0.3), 0, 0.48, sd / 2 + 0.02);
      bx(g, sw - 0.06, 0.14, 0.02, body, 0, 0.12, sd / 2 - 0.01);       // bottom drawer
      break;
    }
    case 'microwave': {
      const mw = Math.max(0.46, w), md = Math.max(0.32, d), mh = 0.3;
      const shell = std(0x2a2d31, 0.5, 0.4), glass = std(0x15181b, 0.2, 0.35, null, { emissive: 0x1c2630, emissiveIntensity: 0.25 });
      bx(g, mw, mh, md, shell, 0, mh / 2, 0);
      bx(g, mw * 0.6, mh * 0.68, 0.02, glass, -mw * 0.12, mh / 2, md / 2 + 0.006);
      bx(g, 0.03, mh * 0.8, 0.03, std(0x8c9195, 0.4, 0.6), mw * 0.26, mh / 2, md / 2 + 0.02);
      bx(g, mw * 0.16, mh * 0.22, 0.015, std(0x0f1113, 0.3, 0.2, null, { emissive: 0x3a6b4a, emissiveIntensity: 0.5 }), mw * 0.37, mh * 0.74, md / 2 + 0.012);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) bx(g, 0.035, 0.028, 0.015, std(0x6d747b, 0.5, 0.4), mw * 0.31 + k * 0.06, mh * 0.48 - r * 0.055, md / 2 + 0.012);
      break;
    }
    case 'washer': case 'dryer': {
      const body = std(WHITE, 0.4, 0.25), panel = std(0xbfc3c6, 0.4, 0.3), darkM = std(0x1a1c1f, 0.5, 0.3), glass = std(0x3a4e5c, 0.08, 0.5, null, { emissive: 0x22303a, emissiveIntensity: 0.2 });
      const ww = Math.max(0.6, w), wd = Math.max(0.58, d), wh = 0.9;
      bx(g, ww, wh, wd, body, 0, wh / 2 + 0.02, 0);
      bx(g, ww + 0.01, 0.13, 0.03, panel, 0, wh - 0.09, wd / 2 + 0.005);
      bx(g, ww * 0.42, 0.06, 0.02, darkM, -ww * 0.16, wh - 0.09, wd / 2 + 0.022);
      cy(g, 0.035, 0.035, 0.04, 12, panel, ww * 0.32, wh - 0.09, wd / 2 + 0.03, Math.PI / 2);
      sp(g, 0.012, std(spec.model === 'washer' ? 0x4fa76a : 0xd9822b, 0.4, 0.1, null, { emissive: spec.model === 'washer' ? 0x2a8a4a : 0xa85a12, emissiveIntensity: 1.0 }), ww * 0.14, wh - 0.09, wd / 2 + 0.022);
      const drumY = wh * 0.46;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 22), panel); ring.position.set(0, drumY, wd / 2 + 0.02); ring.castShadow = true; g.add(ring);
      cy(g, 0.19, 0.19, 0.025, 20, glass, 0, drumY, wd / 2 + 0.02, Math.PI / 2);
      bx(g, 0.05, 0.05, 0.04, darkM, 0.19, drumY, wd / 2 + 0.06);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(g, 0.035, 0.04, 0.04, 8, darkM, sx * (ww / 2 - 0.07), 0.02, sz * (wd / 2 - 0.07));
      break;
    }
    case 'floor_lamp':
      cy(g, 0.2, 0.24, 0.05, 14, A, 0, 0.025, 0);
      cy(g, 0.025, 0.03, 1.62, 8, B, 0, 0.84, 0);
      cy(g, 0.16, 0.3, 0.36, 14, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.6 }), 0, 1.78, 0);
      cy(g, 0.2, 0.2, 0.02, 14, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, roughness: 0.4 }), 0, 1.6, 0);
      break;
    case 'ceiling_light': {
      // Flush ceiling bowl. Origin is the ceiling anchor; the bowl hangs below it.
      cy(g, 0.26, 0.28, 0.05, 18, std(WHITE, 0.5, 0.4), 0, -0.025, 0);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfff3da, emissive: 0xffe6b8, emissiveIntensity: 1.1, roughness: 0.4 }));
      bowl.position.y = -0.04; g.add(bowl);
      break;
    }
    case 'wall_art': {
      const h = 0.72;
      bx(g, w, h, d * 0.5, A, 0, 1.52, d * 0.25);
      bx(g, w - 0.12, h - 0.12, 0.02, B, 0, 1.52, d * 0.52);
      bx(g, (w - 0.28) * 0.5, (h - 0.3) * 0.55, 0.02, std(c, 0.9), -w * 0.13, 1.57, d * 0.535);
      bx(g, (w - 0.28) * 0.28, (h - 0.3) * 0.75, 0.02, std(new THREE.Color(c).multiplyScalar(0.6).getHex(), 0.9), w * 0.18, 1.46, d * 0.535);
      spr(g, 0.06, std(new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.4).getHex(), 0.8), w * 0.02, 1.66, d * 0.54, 1, 1, 0.4);
      break;
    }
    case 'curtain': {
      const A2 = std(a, 0.86), rod = std(DARK, 0.5, 0.5);
      const cw = Math.max(0.9, w);
      bx(g, cw + 0.24, 0.045, 0.045, rod, 0, 2.24, 0.09);
      for (const sx of [-1, 1]) sp(g, 0.05, B, sx * (cw / 2 + 0.14), 2.24, 0.09);
      for (const sx of [-1, 1]) {
        const panelW = cw * 0.42, cx = sx * (cw / 2 - panelW / 2 - 0.02);
        bx(g, panelW, 0.04, 0.06, A2, cx, 2.2, 0.09);
        for (let i = -1; i <= 1; i++) bx(g, panelW * 0.3, 1.95 - (i === 0 ? 0.04 : 0), 0.055 + (i === 0 ? 0.03 : 0), std(new THREE.Color(a).multiplyScalar(i === 0 ? 0.92 : 1).getHex(), 0.94), cx + i * panelW * 0.33, 1.2, 0.1);
      }
      break;
    }
    case 'carpet':
      bx(g, w, 0.024, d, std(a, 0.99), 0, 0.012, 0);
      bx(g, w - 0.22, 0.014, d - 0.22, std(b, 0.99), 0, 0.028, 0);
      bx(g, w - 0.6, 0.012, d - 0.6, std(c, 0.99), 0, 0.036, 0);
      for (let i = 0; i < 12; i++) { const fx = -w / 2 + 0.16 + i * ((w - 0.32) / 11); bx(g, 0.03, 0.02, 0.12, std(b, 0.99), fx, 0.012, d / 2 + 0.07); bx(g, 0.03, 0.02, 0.12, std(b, 0.99), fx, 0.012, -d / 2 - 0.07); }
      break;
    case 'bed_single': bedPiece(g, { ...spec, w: Math.max(0.95, w), d: Math.max(1.9, d) }, 1); break;
    case 'bed_double': bedPiece(g, { ...spec, w: Math.max(1.55, w), d: Math.max(2.0, d) }, 2); break;
    case 'mattress': {
      const B2 = std(b, 0.94);
      bx(g, w, 0.22, d, B2, 0, 0.13, 0);
      bx(g, w + 0.02, 0.04, d + 0.02, std(new THREE.Color(b).multiplyScalar(0.88).getHex(), 0.94), 0, 0.23, 0);
      for (let i = 1; i < 5; i++) bx(g, w - 0.04, 0.012, 0.02, std(new THREE.Color(b).multiplyScalar(0.74).getHex(), 0.94), 0, 0.255, -d / 2 + (d / 5) * i);
      bx(g, w - 0.1, 0.02, d - 0.1, std(WHITE, 0.96), 0, 0.255, 0);
      break;
    }
    case 'shelf_unit': {
      const h = 2.0;
      for (const sx of [-1, 1]) bx(g, 0.055, h, d, A, sx * (w / 2 - 0.0275), h / 2, 0);
      bx(g, w, h, 0.04, A, 0, h / 2, -d / 2 + 0.02);
      for (let r = 0; r <= 5; r++) bx(g, w - 0.04, 0.045, d - 0.03, r === 0 || r === 5 ? A : A, 0, 0.03 + r * ((h - 0.06) / 5), 0);
      books(g, -w / 2 + 0.1, -w / 2 + 0.1 + w * 0.36, 0.1, 0.02, d - 0.18, 0.34, 6);
      bx(g, 0.34, 0.26, d - 0.2, B, w / 2 - 0.28, 0.2, 0);
      bx(g, 0.3, 0.22, d - 0.2, C, w / 2 - 0.3, 0.62, 0);
      books(g, -w / 2 + 0.1, w / 2 - 0.5, 0.9, 0.02, d - 0.18, 0.3, 3);
      spr(g, 0.11, std(0x3f6b45, 0.9), -w / 2 + 0.24, 1.38, 0, 1, 1.1, 1);
      bx(g, 0.4, 0.24, d - 0.2, B, w / 2 - 0.3, 1.28, 0);
      bx(g, 0.26, 0.2, d - 0.22, C, -w / 2 + 0.36, 1.72, 0);
      books(g, -w / 2 + 0.78, w / 2 - 0.2, 1.72, 0.02, d - 0.2, 0.24, 2);
      break;
    }
    case 'bookcase': {
      const h = 2.05, A2 = std(a, 0.82), B2 = std(b, 0.84);
      for (const sx of [-1, 1]) bx(g, 0.055, h, d, A2, sx * (w / 2 - 0.0275), h / 2, 0);
      bx(g, w, 0.06, d, A2, 0, h - 0.03, 0);
      bx(g, w, 0.08, d, A2, 0, 0.04, 0);
      bx(g, w, h, 0.035, A2, 0, h / 2, -d / 2 + 0.018);
      for (let r = 1; r <= 4; r++) bx(g, w - 0.1, 0.04, d - 0.04, A2, 0, 0.08 + r * 0.42, 0.01);
      for (let r = 0; r < 4; r++) books(g, -w / 2 + 0.09, w / 2 - 0.05, 0.1 + r * 0.42, d / 2 - 0.12, d - 0.22, 0.3, 5 - (r % 2));
      // glass doors folded open
      for (const sx of [-1, 1]) { bxr(g, 0.03, h - 0.14, 0.02, B2, sx * (w / 2 + 0.03), h / 2, d / 2 - 0.02, 0, sx * 0.9, 0); }
      break;
    }
    case 'file_cabinet': {
      const fw = Math.min(0.5, w), fd = Math.max(0.5, d), fh = 1.35;
      const body = std(0x6d747b, 0.45, 0.55), front = std(0x7d858c, 0.45, 0.5), pull = std(0xc9aa5a, 0.3, 0.75);
      bx(g, fw, fh, fd, body, 0, fh / 2 + 0.02, 0);
      bx(g, fw + 0.02, 0.04, fd + 0.02, body, 0, 0.02, 0);
      for (let i = 0; i < 3; i++) {
        const dy = 0.25 + i * 0.42;
        bx(g, fw - 0.06, 0.36, 0.03, front, 0, dy, fd / 2 + 0.012);
        bx(g, 0.16, 0.035, 0.045, pull, 0, dy + 0.05, fd / 2 + 0.045);
        bx(g, 0.16, 0.08, 0.012, std(0xe3ded0, 0.9), 0, dy - 0.08, fd / 2 + 0.03);
      }
      bx(g, fw - 0.04, 0.02, 0.03, std(DARK, 0.5, 0.4), 0, 0.14, fd / 2 + 0.01);
      break;
    }
    case 'counter': {
      bx(g, w, 0.82, d, A, 0, 0.45, 0);
      bx(g, w + 0.06, 0.06, d + 0.08, B, 0, 0.9, 0.02);
      bx(g, w - 0.04, 0.1, d - 0.08, std(DARK, 0.7, 0.3), 0, 0.05, 0);
      const bays = Math.max(2, Math.round(w / 0.6));
      for (let i = 0; i < bays; i++) {
        const bxp = -w / 2 + (w / bays) * (i + 0.5);
        bx(g, w / bays - 0.06, 0.62, 0.025, std(new THREE.Color(a).multiplyScalar(i % 2 ? 0.94 : 0.86).getHex(), 0.84), bxp, 0.44, d / 2 + 0.008);
        bx(g, 0.16, 0.025, 0.04, C, bxp, 0.7, d / 2 + 0.035);
      }
      break;
    }
    case 'bar_stool': barStool(g, 0, a, b, c, false); break;
    case 'bar_stool_back': barStool(g, 0, a, b, c, true); break;
    case 'bench_wood': {
      const A2 = std(a, 0.88), B2 = std(b, 0.72);
      for (let i = 0; i < 5; i++) bx(g, w, 0.045, d / 5 - 0.02, A2, 0, 0.46, -d / 2 + (d / 5) * (i + 0.5));
      bx(g, w, 0.05, 0.08, A2, 0, 0.86, -d / 2 + 0.06);
      for (let i = 0; i < 2; i++) bx(g, w, 0.05, 0.07, A2, 0, 0.72 + i * 0.14, -d / 2 + 0.06);
      for (const sx of [-1, 1]) {
        bx(g, 0.08, 0.46, 0.08, B2, sx * (w / 2 - 0.09), 0.23, d / 2 - 0.1);
        bx(g, 0.08, 0.9, 0.08, B2, sx * (w / 2 - 0.09), 0.45, -d / 2 + 0.1);
        bx(g, 0.07, 0.05, d - 0.1, B2, sx * (w / 2 - 0.09), 0.63, 0);
      }
      break;
    }
    case 'wall_shelf': {
      bx(g, w, 0.045, d, A, 0, 1.3, 0);
      for (const sx of [-1, 1]) bx(g, 0.03, 0.2, d * 0.8, B, sx * (w / 2 - 0.14), 1.19, 0);
      books(g, -w / 2 + 0.08, -w / 2 + 0.08 + w * 0.32, 1.33, 0.02, d - 0.08, 0.26, 4);
      spr(g, 0.1, std(0x4c8a5a, 0.9), w / 2 - 0.3, 1.42, 0, 1, 0.9, 1);
      cy(g, 0.06, 0.085, 0.14, 10, std(0xa05a3a, 0.8), w / 2 - 0.3, 1.4, 0);
      bx(g, 0.22, 0.16, d - 0.08, C, w * 0.1, 1.41, 0);
      break;
    }
    case 'plant_large':
      cy(g, 0.3, 0.22, 0.5, 14, B, 0, 0.25, 0);
      cy(g, 0.325, 0.3, 0.07, 14, B, 0, 0.52, 0);
      cy(g, 0.24, 0.24, 0.03, 12, std(0x33291f, 0.98), 0, 0.54, 0);
      cy(g, 0.06, 0.09, 1.1, 7, std(0x4a3a2a, 0.9), 0, 1.05, 0);
      for (let i = 0; i < 10; i++) {
        const a2 = i * 0.63, r = 0.2 + (i % 3) * 0.12, ang = i * 1.3;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.75, 5), std(i % 2 ? 0x3f6b45 : 0x4f7d50, 0.9));
        leaf.position.set(Math.cos(a2) * r, 1.62 + (i % 4) * 0.16, Math.sin(a2) * r); leaf.rotation.set(Math.sin(ang) * 0.7, a2, Math.cos(ang) * 0.7); leaf.castShadow = true; g.add(leaf);
      }
      spr(g, 0.36, std(0x3f6b45, 0.9), 0, 1.78, 0, 1, 1.15, 1);
      spr(g, 0.3, std(0x4f7d50, 0.9), 0.16, 2.14, 0.08, 1, 1.05, 1);
      break;
    case 'crate_furniture': {
      const A2 = std(a, 0.92), B2 = std(b, 0.9);
      bx(g, w, 0.62, d, A2, 0, 0.31, 0);
      for (const sx of [-1, 1]) { bx(g, 0.07, 0.7, 0.07, B2, sx * (w / 2 - 0.05), 0.35, d / 2 + 0.035); bx(g, 0.07, 0.7, 0.07, B2, sx * (w / 2 - 0.05), 0.35, -d / 2 - 0.035); bx(g, 0.07, 0.07, d + 0.14, B2, sx * (w / 2 - 0.05), 0.7, 0); }
      for (const sz of [-1, 1]) { bx(g, w + 0.14, 0.07, 0.07, B2, 0, 0.03, sz * (d / 2 - 0.05)); bx(g, w + 0.14, 0.07, 0.07, B2, 0, 0.67, sz * (d / 2 - 0.05)); }
      bx(g, w - 0.02, 0.02, 0.05, std(new THREE.Color(b).multiplyScalar(0.7).getHex(), 0.9), 0, 0.42, d / 2 + 0.005);
      break;
    }
    case 'safe_big': {
      const body = std(0x2c3238, 0.5, 0.6), door = std(0x3a4148, 0.45, 0.65), steelM = std(0xb9bec2, 0.3, 0.8);
      const sw2 = Math.max(0.7, w), sd2 = Math.max(0.66, d), sh2 = 1.15;
      bx(g, sw2, sh2, sd2, body, 0, sh2 / 2 + 0.04, 0);
      bx(g, sw2 + 0.06, 0.08, sd2 + 0.06, std(DARK, 0.6, 0.4), 0, 0.04, 0);
      bx(g, sw2 - 0.08, sh2 - 0.14, 0.05, door, 0, sh2 / 2 + 0.04, sd2 / 2 + 0.025);
      cy(g, 0.09, 0.09, 0.05, 16, steelM, -0.12, sh2 * 0.62, sd2 / 2 + 0.07, Math.PI / 2);
      cy(g, 0.045, 0.045, 0.06, 12, std(DARK, 0.5, 0.5), -0.12, sh2 * 0.62, sd2 / 2 + 0.085, Math.PI / 2);
      bx(g, 0.05, 0.26, 0.05, steelM, 0.2, sh2 * 0.62, sd2 / 2 + 0.075);
      for (const sx of [-1, 1]) bx(g, 0.04, 0.16, 0.06, steelM, 0.14 + sx * 0.04, sh2 * 0.62, sd2 / 2 + 0.07);
      for (const sy of [0.2, 0.9]) cy(g, 0.035, 0.035, 0.26, 8, steelM, -sw2 / 2 + 0.06, sy, sd2 / 2 + 0.06);
      break;
    }
    default:
      bx(g, w, 0.78, d, A, 0, 0.44, 0);
      bx(g, w + 0.06, 0.05, d + 0.06, B, 0, 0.855, 0);
      doorPair(g, w - 0.06, 0.12, 0.8, d / 2 + 0.005, C, std(0xc9aa5a, 0.3, 0.75), false);
      legs(g, w, d, 0.1, std(DARK, 0.6, 0.4), 0.07, 0.06);
      break;
  }
  return g;
}

/** Every model name createFurniturePiece supports. */
export const FURNITURE_MODELS: string[] = [
  'sofa', 'armchair', 'recliner', 'pouf', 'table_low', 'side_table', 'table_round', 'chair', 'chair_pair', 'stool', 'stool_pair',
  'bar_stool', 'bar_stool_back', 'bench', 'bench_wood', 'tv', 'tv_stand', 'tv_flat', 'lamp', 'lamp_small', 'floor_lamp', 'ceiling_light',
  'bookshelf', 'bookcase', 'shelf_unit', 'shelf_small', 'wall_shelf', 'cabinet', 'dresser', 'wardrobe', 'file_cabinet', 'desk', 'computer_desk',
  'plant', 'plant_large', 'rug', 'carpet', 'art', 'wall_art', 'mirror', 'towel_rack', 'hamper', 'curtain', 'vanity', 'kitchen_island', 'bar_cart',
  'counter', 'crate_furniture', 'safe_big', 'globe', 'fridge', 'stove', 'microwave', 'washer', 'dryer', 'bed_single', 'bed_double', 'mattress',
];
