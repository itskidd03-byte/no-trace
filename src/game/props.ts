import * as THREE from 'three';
import { std, boxMesh, mergeStatic } from './worldkit';

// ── Loot container models ──────────────────────────────────────────────────
// Multi-part models built from real geometry: lathed shells, rolled rims, rings,
// planks, hinges, wheels, dials and latches. Each model merges into a few meshes
// so the whole block still draws fast. Origin is the floor centre, front faces +Z.

const P = {
  steel: std(0x6d747b, 0.45, 0.6), steelDark: std(0x363c42, 0.5, 0.55), steelLight: std(0x9aa2a8, 0.4, 0.65),
  plasticGreen: std(0x2f6b4f, 0.72, 0.05), plasticBlue: std(0x2d5578, 0.72, 0.05),
  wood: std(0x8a6a45, 0.9), woodDark: std(0x5c4630, 0.9), woodLight: std(0xa8855c, 0.88),
  canvas: std(0xb8b09a, 0.96), linen: std(0xe6e1d4, 0.96), paper: std(0xd8d2c0, 0.95),
  rubber: std(0x1b1d20, 0.9), bag: std(0x24282d, 0.6), brass: std(0xc9aa5a, 0.35, 0.7),
  chrome: std(0xc4c8cc, 0.25, 0.85), red: std(0x9c2f2a, 0.5, 0.3), white: std(0xe3e0d8, 0.6),
  mirror: std(0xb7cfdc, 0.06, 0.6), dark: std(0x17191c, 0.6), label: std(0xd8c27a, 0.7),
  green: std(0x4c7a52, 0.7),
};

type Mesh = THREE.Mesh;
const put = (g: THREE.Group, m: Mesh, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Mesh => {
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
};
const bx = (g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Mesh =>
  put(g, boxMesh(w, h, d, 0, 0, 0, mat, true), x, y, z, rx, ry, rz);
const cy = (g: THREE.Group, rt: number, rb: number, h: number, seg: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Mesh =>
  put(g, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), x, y, z, rx, ry, rz);
const tor = (g: THREE.Group, r: number, tube: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2): Mesh =>
  put(g, new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 20, arc), mat), x, y, z, rx, ry, rz);
const sp = (g: THREE.Group, r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): Mesh => {
  const m = put(g, new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat), x, y, z); m.scale.set(sx, sy, sz); return m;
};

/** Ribbed plastic trash can. Lathed body with an inner lip, bag and rubbish on top. */
export function createTrashCan(color = 0x2f6b4f, withLid = false): THREE.Group {
  const g = new THREE.Group();
  const body = std(color, 0.72, 0.05);
  const bodyDark = std(new THREE.Color(color).multiplyScalar(0.7).getHex(), 0.76, 0.05);
  // one lathed shell gives the outside taper, the rolled rim and the inside wall
  const prof: THREE.Vector2[] = [
    new THREE.Vector2(0.205, 0.02), new THREE.Vector2(0.22, 0.05), new THREE.Vector2(0.255, 0.62), new THREE.Vector2(0.275, 0.70),
    new THREE.Vector2(0.262, 0.735), new THREE.Vector2(0.238, 0.735), new THREE.Vector2(0.232, 0.70), new THREE.Vector2(0.2, 0.08), new THREE.Vector2(0.185, 0.06),
  ];
  put(g, new THREE.Mesh(new THREE.LatheGeometry(prof, 22), body), 0, 0, 0);
  tor(g, 0.205, 0.02, bodyDark, 0, 0.035, 0, Math.PI / 2);
  for (const [y, r] of [[0.22, 0.222], [0.4, 0.238], [0.55, 0.252]] as [number, number][]) tor(g, r, 0.011, bodyDark, 0, y, 0, Math.PI / 2);
  // bag liner bulging over the rim and a little visible rubbish
  sp(g, 0.2, P.bag, 0.02, 0.72, 0.01, 1, 0.36, 1);
  tor(g, 0.15, 0.016, P.bag, 0.03, 0.75, 0.02, Math.PI / 2, 0, 0.2);
  sp(g, 0.07, P.paper, -0.1, 0.78, 0.06, 1, 0.75, 1);
  sp(g, 0.055, P.paper, 0.11, 0.77, -0.05, 1, 0.7, 1);
  bx(g, 0.16, 0.02, 0.2, P.paper, 0.02, 0.79, 0.08, 0, 0.5, 0.12);
  // side handles (half rings)
  tor(g, 0.06, 0.014, bodyDark, -0.275, 0.66, 0, 0, Math.PI / 2, 0, Math.PI);
  tor(g, 0.06, 0.014, bodyDark, 0.275, 0.66, 0, 0, Math.PI / 2, 0, Math.PI);
  if (withLid) {
    const lid = std(new THREE.Color(color).multiplyScalar(0.85).getHex(), 0.66, 0.08);
    cy(g, 0.295, 0.275, 0.05, 22, lid, 0, 0.77, 0);
    sp(g, 0.27, lid, 0, 0.795, 0, 1, 0.16, 1);
    tor(g, 0.085, 0.016, bodyDark, 0, 0.835, 0, 0, 0, 0, Math.PI);
    bx(g, 0.2, 0.03, 0.04, bodyDark, 0, 0.85, 0);
  }
  mergeStatic(g);
  return g;
}

/** Steel dumpster with sloped lids, pockets, ribs and wheels. */
export function createDumpster(color = 0x2f5c4a): THREE.Group {
  const g = new THREE.Group();
  const paint = std(color, 0.62, 0.35);
  const paintDark = std(new THREE.Color(color).multiplyScalar(0.7).getHex(), 0.66, 0.35);
  const w = 1.9, h = 1.1, d = 1.05;
  bx(g, w, h, d, paint, 0, 0.2 + h / 2, 0);
  bx(g, w + 0.08, 0.1, d + 0.08, paintDark, 0, 0.2 + h, 0);
  bx(g, w - 0.06, 0.14, d - 0.06, paintDark, 0, 0.2 + 0.06, 0);
  // vertical ribs on the front and back
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36;
    bx(g, 0.07, h - 0.12, 0.05, paintDark, x, 0.2 + h / 2, d / 2 + 0.03);
    bx(g, 0.07, h - 0.12, 0.05, paintDark, x, 0.2 + h / 2, -d / 2 - 0.03);
  }
  // sloping lid flaps hinged at the centre spine
  for (const s of [-1, 1]) {
    bx(g, w / 2 - 0.02, 0.06, d + 0.1, paint, s * (w / 4 + 0.03), 0.2 + h + 0.17, 0, 0, 0, -s * 0.22);
    bx(g, 0.05, 0.05, d + 0.06, paintDark, s * 0.06, 0.2 + h + 0.26, 0);
    tor(g, 0.045, 0.012, P.steelLight, s * 0.42, 0.2 + h + 0.055, 0, 0, Math.PI / 2, 0, Math.PI);
  }
  // fork pockets and lift bars
  for (const s of [-1, 1]) {
    bx(g, 0.14, 0.34, 0.3, paintDark, s * 0.62, 0.52, d / 2 + 0.1);
    bx(g, 0.06, 0.16, 0.06, P.rubber, s * 0.62, 0.52, d / 2 + 0.27);
  }
  // painted band and a stencil plate
  bx(g, w + 0.02, 0.16, d + 0.02, P.label, 0, 0.2 + h - 0.2, 0);
  bx(g, 0.5, 0.2, 0.03, P.dark, -0.55, 0.2 + h - 0.2, d / 2 + 0.03);
  // wheels
  for (const s of [-1, 1]) for (const zz of [-0.34, 0.34]) {
    cy(g, 0.1, 0.1, 0.08, 14, P.rubber, s * 0.74, 0.1, zz, 0, 0, Math.PI / 2);
    cy(g, 0.045, 0.045, 0.1, 10, P.steelLight, s * 0.74, 0.1, zz, 0, 0, Math.PI / 2);
    bx(g, 0.08, 0.14, 0.08, paintDark, s * 0.74, 0.18, zz);
  }
  mergeStatic(g);
  return g;
}

/** Tall steel locker with vents, hinges, a handle and a number plate. */
export function createLocker(color = 0x46586a): THREE.Group {
  const g = new THREE.Group();
  const paint = std(color, 0.55, 0.35);
  const paintDark = std(new THREE.Color(color).multiplyScalar(0.72).getHex(), 0.6, 0.35);
  const w = 0.62, h = 1.9, d = 0.52;
  bx(g, w, h, d, paint, 0, 0.06 + h / 2, 0);
  bx(g, w + 0.03, 0.06, d + 0.03, paintDark, 0, 0.06 + h, 0);
  bx(g, w - 0.04, 0.06, d - 0.04, paintDark, 0, 0.06, 0);
  // door with an inset panel and a slight bend
  bx(g, w - 0.08, h - 0.12, 0.03, paint, 0, 0.06 + h / 2, d / 2 + 0.02);
  bx(g, w - 0.2, h - 0.3, 0.02, paintDark, 0, 0.06 + h / 2, d / 2 + 0.035);
  bx(g, w - 0.22, h - 0.32, 0.024, paint, 0, 0.06 + h / 2, d / 2 + 0.042);
  // vent slits near the top and bottom
  for (let i = 0; i < 4; i++) {
    bx(g, w - 0.26, 0.025, 0.02, P.dark, 0, 0.06 + h - 0.24 - i * 0.06, d / 2 + 0.045);
    bx(g, w - 0.26, 0.025, 0.02, P.dark, 0, 0.24 + i * 0.06, d / 2 + 0.045);
  }
  // handle, lock and number plate
  bx(g, 0.045, 0.2, 0.05, P.steelLight, w / 2 - 0.13, 1.12, d / 2 + 0.06);
  cy(g, 0.03, 0.03, 0.05, 10, P.chrome, w / 2 - 0.13, 0.96, d / 2 + 0.055, Math.PI / 2);
  bx(g, 0.16, 0.08, 0.015, P.label, 0, 0.06 + h - 0.11, d / 2 + 0.04);
  // hinges on the left edge
  for (const yy of [0.34, 1.04, 1.7]) cy(g, 0.022, 0.022, 0.14, 8, P.steelLight, -w / 2 + 0.01, yy, d / 2 + 0.01);
  // feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.07, 0.07, 0.07, P.rubber, sx * (w / 2 - 0.06), 0.035, sz * (d / 2 - 0.06));
  mergeStatic(g);
  return g;
}

/** Wooden supply crate built from planks, steel corners and a stencilled label. */
export function createCrate(size = 0.85): THREE.Group {
  const g = new THREE.Group();
  const s = size;
  const core = std(0x6f5538, 0.94);
  bx(g, s - 0.08, s - 0.1, s - 0.08, core, 0, s / 2, 0);
  // horizontal planks on all four sides
  const plank = (y: number): void => {
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2;
      const m = bx(g, s - 0.02, s * 0.2, 0.035, side % 2 ? P.wood : P.woodLight, Math.sin(a) * (s / 2 - 0.02), y, Math.cos(a) * (s / 2 - 0.02), 0, a, 0);
      void m;
    }
  };
  plank(s * 0.14); plank(s * 0.5); plank(s * 0.86);
  // lid planks with a gap
  for (let i = 0; i < 4; i++) bx(g, s - 0.02, 0.035, s * 0.2, i % 2 ? P.woodLight : P.wood, 0, s - 0.03, -s / 2 + s * 0.14 + i * s * 0.24);
  bx(g, 0.06, 0.04, s - 0.04, P.woodDark, -s * 0.28, s - 0.015, 0);
  bx(g, 0.06, 0.04, s - 0.04, P.woodDark, s * 0.28, s - 0.015, 0);
  // steel corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bx(g, 0.06, s - 0.06, 0.06, P.steelDark, sx * (s / 2 - 0.03), s / 2 - 0.01, sz * (s / 2 - 0.03));
    bx(g, 0.1, 0.1, 0.1, P.steel, sx * (s / 2 - 0.045), s - 0.05, sz * (s / 2 - 0.045));
  }
  // diagonal brace and stencil plate on the front
  const diag = Math.hypot(s - 0.12, s - 0.1);
  bx(g, s * 0.12, diag, 0.028, P.woodDark, 0, s / 2, s / 2 - 0.01, 0, 0, Math.atan2(s - 0.1, s - 0.12));
  bx(g, s * 0.36, s * 0.2, 0.02, P.label, -s * 0.16, s * 0.5, s / 2 + 0.008);
  mergeStatic(g);
  return g;
}

/** Steel laundry cart with a canvas bag, crossbar handle and castor wheels. */
export function createLaundryCart(): THREE.Group {
  const g = new THREE.Group();
  const w = 0.95, d = 0.72, h = 0.92;
  // frame legs and rails
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bx(g, 0.05, h, 0.05, P.steelLight, sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03));
    cy(g, 0.075, 0.075, 0.05, 12, P.rubber, sx * (w / 2 - 0.03), 0.075, sz * (d / 2 - 0.03), 0, 0, Math.PI / 2);
    cy(g, 0.03, 0.03, 0.06, 8, P.steelLight, sx * (w / 2 - 0.03), 0.075, sz * (d / 2 - 0.03), 0, 0, Math.PI / 2);
  }
  for (const yy of [h - 0.03, 0.3]) {
    bx(g, w, 0.045, 0.045, P.steelLight, 0, yy, d / 2 - 0.03); bx(g, w, 0.045, 0.045, P.steelLight, 0, yy, -d / 2 + 0.03);
    bx(g, 0.045, 0.045, d, P.steelLight, w / 2 - 0.03, yy, 0); bx(g, 0.045, 0.045, d, P.steelLight, -w / 2 + 0.03, yy, 0);
  }
  // handle at the back
  for (const sx of [-1, 1]) bx(g, 0.045, 0.5, 0.045, P.steelLight, sx * 0.3, h + 0.22, -d / 2 + 0.03);
  tor(g, 0.31, 0.026, P.steel, 0, h + 0.45, -d / 2 + 0.03, 0, 0, 0, Math.PI);
  // canvas bag with a folded rim and linen piled inside
  bx(g, w - 0.14, 0.62, d - 0.14, P.canvas, 0, 0.36, 0);
  for (const [sx, sz, ww, dd] of [[0, d / 2 - 0.1, w - 0.12, 0.05], [0, -d / 2 + 0.1, w - 0.12, 0.05], [w / 2 - 0.1, 0, 0.05, d - 0.12], [-w / 2 + 0.1, 0, 0.05, d - 0.12]] as [number, number, number, number][]) {
    bx(g, ww, 0.05, dd, P.linen, sx, 0.7, sz);
  }
  sp(g, 0.3, P.linen, -0.14, 0.72, 0.02, 1.3, 0.36, 1.0);
  sp(g, 0.26, P.white, 0.2, 0.71, -0.06, 1.2, 0.34, 0.95);
  bx(g, 0.5, 0.04, 0.36, P.white, 0.05, 0.8, 0.02, 0, 0.3, 0.08);
  // side pocket
  bx(g, 0.3, 0.26, 0.04, P.canvas, w / 2 - 0.1, 0.5, 0.2, 0, 0.0, 0);
  mergeStatic(g);
  return g;
}

/** Wall-mounted medicine cabinet with a mirror door, shelves and a small green cross. */
export function createMedicineCabinet(): THREE.Group {
  const g = new THREE.Group();
  // origin at the wall centre (back face on z = 0), front faces +Z
  bx(g, 0.64, 0.8, 0.14, P.white, 0, 0, 0.07);
  bx(g, 0.68, 0.05, 0.17, P.white, 0, 0.41, 0.075);
  bx(g, 0.68, 0.05, 0.17, P.white, 0, -0.41, 0.075);
  // shelves with a few boxes and bottles visible at the open side
  for (const yy of [-0.14, 0.12]) bx(g, 0.56, 0.025, 0.12, P.steelLight, 0, yy, 0.07);
  bx(g, 0.12, 0.18, 0.09, P.red, -0.18, 0.22, 0.075);
  cy(g, 0.035, 0.035, 0.12, 10, P.white, 0.12, 0.2, 0.08);
  bx(g, 0.14, 0.1, 0.08, P.label, -0.14, -0.05, 0.075);
  cy(g, 0.03, 0.03, 0.1, 10, P.steelLight, 0.08, -0.06, 0.08);
  // mirror door, hung slightly open on the right hinge
  const door = new THREE.Group(); door.position.set(-0.31, 0, 0.155); door.rotation.y = 0.32; g.add(door);
  bx(door, 0.62, 0.76, 0.03, P.white, 0.31, 0, 0);
  bx(door, 0.54, 0.68, 0.012, P.mirror, 0.31, 0, 0.02);
  cy(door, 0.016, 0.016, 0.06, 8, P.chrome, 0.57, 0, 0.035, 0, 0, 0);
  // green cross above
  bx(g, 0.16, 0.05, 0.02, P.green, 0, 0.5, 0.03); bx(g, 0.05, 0.16, 0.02, P.green, 0, 0.5, 0.03);
  mergeStatic(g);
  return g;
}

/** Two-door wooden wardrobe with a crown top, handles and a plinth. */
export function createWardrobe(): THREE.Group {
  const g = new THREE.Group();
  const w = 1.25, h = 2.05, d = 0.6;
  bx(g, w, h, d, P.woodDark, 0, h / 2 + 0.05, 0);
  // crown and plinth
  bx(g, w + 0.1, 0.09, d + 0.08, P.woodDark, 0, h + 0.1, 0);
  bx(g, w + 0.04, 0.04, d + 0.04, P.wood, 0, h + 0.03, 0);
  bx(g, w + 0.02, 0.12, d + 0.02, P.woodDark, 0, 0.06, 0);
  // doors with raised panels and knobs
  for (const s of [-1, 1]) {
    const cx = s * (w / 4 - 0.005);
    bx(g, w / 2 - 0.03, h - 0.2, 0.035, P.wood, cx, h / 2 + 0.06, d / 2 + 0.015);
    bx(g, w / 2 - 0.16, h * 0.36, 0.025, P.woodLight, cx, h * 0.7, d / 2 + 0.035);
    bx(g, w / 2 - 0.16, h * 0.3, 0.025, P.woodLight, cx, h * 0.28, d / 2 + 0.035);
    sp(g, 0.03, P.brass, s * 0.06, 1.02, d / 2 + 0.06, 1, 1, 0.8);
    cy(g, 0.012, 0.012, 0.05, 8, P.brass, s * 0.06, 1.02, d / 2 + 0.045, Math.PI / 2);
    for (const yy of [0.36, 1.72]) cy(g, 0.02, 0.02, 0.1, 8, P.brass, s * (w / 2 - 0.03), yy, d / 2 + 0.012);
  }
  // side panels with a grain inset
  for (const s of [-1, 1]) bx(g, 0.025, h - 0.3, d - 0.14, P.wood, s * (w / 2 + 0.012), h / 2 + 0.06, 0);
  mergeStatic(g);
  return g;
}

/** Steel toolbox with a hinged lid, carry handle and two latches. */
export function createToolbox(color = 0x9c2f2a): THREE.Group {
  const g = new THREE.Group();
  const paint = std(color, 0.45, 0.45);
  const paintDark = std(new THREE.Color(color).multiplyScalar(0.7).getHex(), 0.5, 0.45);
  const w = 0.52, h = 0.24, d = 0.26;
  bx(g, w, h, d, paint, 0, h / 2 + 0.02, 0);
  bx(g, w + 0.02, 0.035, d + 0.02, paintDark, 0, h + 0.02, 0);
  // seam line between body and lid
  bx(g, w + 0.006, 0.012, d + 0.006, P.dark, 0, h * 0.66 + 0.02, 0);
  // carry handle
  for (const s of [-1, 1]) bx(g, 0.035, 0.09, 0.035, P.steelLight, s * 0.11, h + 0.06, 0);
  cy(g, 0.022, 0.022, 0.26, 8, P.steelLight, 0, h + 0.1, 0, 0, 0, Math.PI / 2);
  tor(g, 0.055, 0.011, P.rubber, 0, h + 0.1, 0, 0, 0, Math.PI, Math.PI);
  // latches and a hasp
  for (const s of [-1, 1]) { bx(g, 0.05, 0.07, 0.02, P.chrome, s * 0.14, h * 0.86 + 0.02, d / 2 + 0.012); cy(g, 0.012, 0.012, 0.025, 8, P.dark, s * 0.14, h * 0.8 + 0.02, d / 2 + 0.02, Math.PI / 2); }
  bx(g, 0.05, 0.05, 0.015, P.label, 0, h * 0.86 + 0.02, d / 2 + 0.01);
  // tray poking out of one side and corner protectors
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.04, h + 0.01, 0.04, P.steelLight, sx * (w / 2 - 0.02), h / 2 + 0.02, sz * (d / 2 - 0.02));
  mergeStatic(g);
  return g;
}

/** Heavy floor safe with a dial, spoke handle, hinges and bolts. */
export function createSafe(): THREE.Group {
  const g = new THREE.Group();
  const body = std(0x3a4148, 0.5, 0.6);
  const bodyDark = std(0x2a3036, 0.55, 0.6);
  const w = 0.74, h = 0.78, d = 0.66;
  bx(g, w, h, d, body, 0, h / 2 + 0.06, 0);
  bx(g, w + 0.04, 0.06, d + 0.04, bodyDark, 0, h + 0.09, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.1, 0.07, 0.1, P.rubber, sx * (w / 2 - 0.08), 0.035, sz * (d / 2 - 0.08));
  // door
  bx(g, w - 0.1, h - 0.1, 0.05, bodyDark, 0, h / 2 + 0.06, d / 2 + 0.025);
  bx(g, w - 0.18, h - 0.18, 0.02, body, 0, h / 2 + 0.06, d / 2 + 0.055);
  // dial with numbers ring
  cy(g, 0.11, 0.11, 0.03, 20, P.steelLight, -0.08, h / 2 + 0.14, d / 2 + 0.075, Math.PI / 2);
  cy(g, 0.075, 0.075, 0.045, 16, P.chrome, -0.08, h / 2 + 0.14, d / 2 + 0.095, Math.PI / 2);
  bx(g, 0.018, 0.09, 0.02, P.dark, -0.08, h / 2 + 0.19, d / 2 + 0.115);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; sp(g, 0.011, P.dark, -0.08 + Math.cos(a) * 0.093, h / 2 + 0.14 + Math.sin(a) * 0.093, d / 2 + 0.092); }
  // spoke handle
  cy(g, 0.045, 0.045, 0.06, 12, P.chrome, 0.2, h / 2 + 0.06, d / 2 + 0.075, Math.PI / 2);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; bx(g, 0.2, 0.03, 0.03, P.chrome, 0.2, h / 2 + 0.06, d / 2 + 0.1, 0, 0, a); }
  // hinges and bolt heads
  for (const yy of [0.22, 0.62]) cy(g, 0.028, 0.028, 0.12, 10, P.steelLight, -w / 2 + 0.02, yy, d / 2 + 0.03);
  for (const sx of [-1, 1]) for (const yy of [0.24, 0.6]) sp(g, 0.022, P.steelLight, sx * (w / 2 - 0.06), yy, d / 2 + 0.03);
  mergeStatic(g);
  return g;
}

// ── World dressing: decal textures and small static models ──────────────────
// Everything below builds plain standard-material meshes only, so the city
// palette merge, mergeTree and mergeStatic fold them into the existing meshes.

const decalCache = new Map<string, THREE.Texture>();
function seeded(n: number): number { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
function makeDecal(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Texture {
  const hit = decalCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  decalCache.set(key, t);
  return t;
}

/** Soft water/grime stain with transparent edges, for walls and concrete. */
export function stainTexture(seed = 1, tint = '40,42,38'): THREE.Texture {
  return makeDecal(`stain:${seed}:${tint}`, 128, 160, (ctx, w, h) => {
    const base = ctx.createRadialGradient(w / 2, h * 0.3, 6, w / 2, h * 0.4, w * 0.64);
    base.addColorStop(0, `rgba(${tint},0.6)`); base.addColorStop(0.55, `rgba(${tint},0.3)`); base.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = w * 0.2 + seeded(seed * 3 + i) * w * 0.6, len = h * (0.3 + seeded(seed * 7 + i) * 0.5), wd = 2 + seeded(seed * 11 + i) * 5;
      const g = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.2 + len);
      g.addColorStop(0, `rgba(${tint},0.42)`); g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g; ctx.fillRect(x, h * 0.22, wd, len);
    }
    // mossy lower edge
    const foot = ctx.createLinearGradient(0, h * 0.78, 0, h);
    foot.addColorStop(0, `rgba(${tint},0)`); foot.addColorStop(1, `rgba(${tint},0.5)`);
    ctx.fillStyle = foot; ctx.fillRect(0, h * 0.78, w, h * 0.22);
  });
}

/** Spray-paint graffiti tag on a transparent background. */
export function graffitiTexture(seed = 1, color = '#d84a8a'): THREE.Texture {
  return makeDecal(`graffiti:${seed}:${color}`, 256, 128, (ctx, w, h) => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 5;
    for (let s = 0; s < 5; s++) {
      const gx = 14 + s * 36 + seeded(seed * 5 + s) * 8;
      ctx.lineWidth = 8 + seeded(seed * 2 + s) * 5;
      ctx.beginPath();
      ctx.moveTo(gx, h * 0.34 + seeded(seed *9 + s) * 14);
      ctx.bezierCurveTo(gx + 20 + seeded(seed * 6 + s) * 18, h * 0.16, gx - 14 + seeded(seed * 8 + s) * 28, h * 0.76, gx + 24 + seeded(seed * 3 + s) * 10, h * 0.64);
      ctx.stroke();
    }
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(16, h * 0.84); ctx.lineTo(w - 22, h * 0.82 + seeded(seed) * 8); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = color;
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(14 + seeded(seed * 13 + i) * (w - 28), h * 0.8 + seeded(seed * 17 + i) * h * 0.16, 1.5 + seeded(seed * 19 + i) * 2.4, 0, 6.3); ctx.fill(); }
  });
}

/** Scratched tally marks on a cell wall: four strokes and a slash, rows of days. */
export function tallyTexture(color = '#2a2622'): THREE.Texture {
  return makeDecal(`tally:${color}`, 128, 128, (ctx, w, h) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let r = 0; r < 6; r++) for (let g = 0; g < 4; g++) {
      const y0 = 14 + r * 18, x0 = 10 + g * 29;
      if (r === 5 && g > 1) break;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x0 + k * 5, y0 + (seeded(r * 9 + g * 3 + k) - 0.5) * 3); ctx.lineTo(x0 + k * 5 + (seeded(r + k) - 0.5) * 2, y0 + 11); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x0 - 2, y0 + 9); ctx.lineTo(x0 + 19, y0 + 2); ctx.stroke();
    }
  });
}

/** Translucent grime decal plane (shared look for walls). */
// Shared materials for street and interior dressing. One material for each look lets the static
// city merge collapse every prop that uses it into a single draw call.
const pStdCache = new Map<string, THREE.MeshStandardMaterial>();
function pStd(color: number, roughness = 0.85, metalness = 0.0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const e = extra ?? {};
  const key = `${color}|${roughness}|${metalness}|${e.side ?? 0}|${e.emissive ?? 0}|${e.emissiveIntensity ?? 0}|${e.transparent ? 1 : 0}|${e.opacity ?? 1}`;
  let m = pStdCache.get(key);
  if (!m) { m = std(color, roughness, metalness, null, e); pStdCache.set(key, m); }
  return m;
}
const pDecalCache = new Map<string, THREE.MeshStandardMaterial>();

export function decalPlane(tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rotY = 0, opacity = 0.85): THREE.Mesh {
  const dk = tex.uuid + '|' + opacity;
  let mat = pDecalCache.get(dk);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); pDecalCache.set(dk, mat); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 1;
  return m;
}

/** Ceiling pendant lamp. Origin at the ceiling anchor; the shade hangs below. */
export function createPendantLamp(color = 0xffe0b0, drop = 0.9): THREE.Group {
  const g = new THREE.Group();
  const shadeMat = pStd(0x2c3238, 0.5, 0.55);
  cy(g, 0.018, 0.018, drop, 6, P.dark, 0, -drop / 2, 0);
  cy(g, 0.07, 0.07, 0.05, 10, shadeMat, 0, -0.03, 0);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 16, 1, true), pStd(0x3a4046, 0.45, 0.6, { side: THREE.DoubleSide }));
  shade.position.y = -drop - 0.04; g.add(shade);
  const bulb = sp(g, 0.09, pStd(color, 0.4, 0, { emissive: color, emissiveIntensity: 2.1 }), 0, -drop - 0.12, 0);
  bulb.castShadow = false;
  return g;
}

/** Potted plant with a lathed pot, soil and a cluster of leaves. */
export function createPottedPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pot = pStd(0x9a5f48, 0.85); const leaf = pStd(0x3f6b45, 0.9); const leaf2 = pStd(0x4f7d50, 0.9);
  cy(g, 0.26, 0.19, 0.42, 14, pot, 0, 0.21, 0);
  cy(g, 0.285, 0.27, 0.06, 14, pStd(0x7d4b39, 0.85), 0, 0.43, 0);
  cy(g, 0.23, 0.23, 0.03, 12, pStd(0x33291f, 0.98), 0, 0.45, 0);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.16 + (i % 3) * 0.06;
    const m = sp(g, 0.24, i % 2 ? leaf : leaf2, Math.cos(a) * r, 0.78 + (i % 2) * 0.16, Math.sin(a) * r, 1, 0.62, 0.7);
    m.rotation.set(0.3 * (i % 2 ? 1 : -1), a, 0.4);
  }
  cy(g, 0.03, 0.04, 0.35, 6, pStd(0x4a3a2a, 0.9), 0, 0.6, 0);
  g.scale.setScalar(scale);
  mergeStatic(g);
  return g;
}

/** Coat rack with curved hooks and a hanging coat. */
export function createCoatRack(): THREE.Group {
  const g = new THREE.Group();
  const pole = pStd(0x4a3a2c, 0.7);
  cy(g, 0.035, 0.05, 1.8, 8, pole, 0, 0.9, 0);
  cy(g, 0.24, 0.28, 0.05, 12, pole, 0, 0.025, 0);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; const h = bx(g, 0.2, 0.035, 0.035, P.brass, Math.cos(a) * 0.12, 1.72, Math.sin(a) * 0.12, 0, -a, 0.5); h.castShadow = false; }
  bx(g, 0.34, 0.86, 0.14, pStd(0x3c4a5a, 0.95), 0.12, 1.22, 0.02, 0, 0.3, 0.02);
  bx(g, 0.3, 0.4, 0.12, pStd(0x2e3946, 0.95), -0.14, 1.42, -0.06, 0, -0.5, -0.03);
  mergeStatic(g);
  return g;
}

/** Round wall clock with a rim, face and two hands. Faces +Z before rotation. */
export function createWallClock(radius = 0.3): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.05, 20), P.dark); rim.rotation.x = Math.PI / 2; g.add(rim);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, 0.06, 20), P.white); face.rotation.x = Math.PI / 2; face.position.z = 0.005; g.add(face);
  bx(g, 0.022, radius * 0.6, 0.02, P.dark, 0, radius * 0.24, 0.04);
  bx(g, radius * 0.45, 0.022, 0.02, P.dark, radius * 0.18, 0, 0.045);
  sp(g, 0.035, P.brass, 0, 0, 0.055);
  mergeStatic(g);
  return g;
}

/** Street traffic light on a pole with three lenses (red lit amber, green dark). */
export function createTrafficLight(): THREE.Group {
  const g = new THREE.Group();
  const metal = pStd(0x2f3439, 0.55, 0.55);
  cy(g, 0.075, 0.11, 3.6, 8, metal, 0, 1.8, 0);
  cy(g, 0.2, 0.26, 0.3, 10, metal, 0, 0.15, 0);
  bx(g, 0.42, 1.15, 0.36, pStd(0x1b1f23, 0.6, 0.3), 0, 3.4, 0.2);
  const red = pStd(0xff4a3a, 0.4, 0, { emissive: 0xff2a1a, emissiveIntensity: 1.8 });
  const amber = pStd(0x4a3a12, 0.5, 0.2); const green = pStd(0x1f4a2c, 0.5, 0.2);
  const lens = (y: number, mat: THREE.Material): void => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), mat); m.rotation.x = Math.PI / 2; m.position.set(0, y, 0.39); g.add(m); };
  lens(3.76, red); lens(3.4, amber); lens(3.04, green);
  mergeStatic(g);
  return g;
}

/** Fire hydrant: a squat red barrel with side caps and a domed bonnet. */
export function createHydrant(): THREE.Group {
  const g = new THREE.Group();
  const red = pStd(0xa8382f, 0.6, 0.25); const redDark = pStd(0x7f2a23, 0.62, 0.25);
  cy(g, 0.19, 0.22, 0.08, 12, redDark, 0, 0.04, 0);
  cy(g, 0.13, 0.15, 0.5, 12, red, 0, 0.33, 0);
  cy(g, 0.17, 0.17, 0.06, 12, redDark, 0, 0.6, 0);
  sp(g, 0.13, red, 0, 0.66, 0, 1, 0.7, 1);
  cy(g, 0.035, 0.035, 0.1, 8, redDark, 0, 0.75, 0);
  for (const sx of [-1, 1]) cy(g, 0.07, 0.07, 0.14, 10, redDark, sx * 0.17, 0.4, 0, 0, 0, Math.PI / 2);
  cy(g, 0.075, 0.075, 0.14, 10, redDark, 0, 0.38, 0.16, Math.PI / 2);
  mergeStatic(g);
  return g;
}

/** Street newspaper box on a short leg. */
export function createNewsBox(color = 0x2d5578): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(color, 0.55, 0.35); const dark = pStd(0x22262a, 0.6, 0.3);
  bx(g, 0.5, 0.34, 0.42, dark, 0, 0.17, 0);
  bx(g, 0.56, 0.78, 0.46, body, 0, 0.72, 0);
  bx(g, 0.58, 0.06, 0.48, dark, 0, 1.12, 0);
  bx(g, 0.4, 0.34, 0.03, pStd(0xc9d3d8, 0.25, 0.15), 0, 0.82, 0.235);
  bx(g, 0.4, 0.1, 0.03, pStd(0xe0dcd0, 0.8), 0, 0.56, 0.235);
  mergeStatic(g);
  return g;
}

/** Concrete street planter with a low shrub. */
export function createPlanter(): THREE.Group {
  const g = new THREE.Group();
  const concrete = pStd(0x8f8c84, 0.95); const soil = pStd(0x3a2f24, 0.98); const leaf = pStd(0x4c7046, 0.92); const leaf2 = pStd(0x5d8252, 0.92);
  bx(g, 1.5, 0.62, 1.5, concrete, 0, 0.31, 0);
  bx(g, 1.62, 0.1, 1.62, pStd(0x7d7a72, 0.95), 0, 0.64, 0);
  bx(g, 1.3, 0.06, 1.3, soil, 0, 0.66, 0);
  for (let i = 0; i < 5; i++) { const a = i * 1.26; sp(g, 0.36 + (i % 2) * 0.08, i % 2 ? leaf : leaf2, Math.cos(a) * 0.3, 0.88 + (i % 2) * 0.1, Math.sin(a) * 0.3, 1, 0.78, 1); }
  mergeStatic(g);
  return g;
}

/** Low-poly parked car for the street (plain meshes so the city palette merge takes it). */
export function createStaticCar(kind: 'sedan' | 'pickup' | 'van' | 'sports', color: number): THREE.Group {
  const g = new THREE.Group();
  const paint = pStd(color, 0.42, 0.38); const dark = pStd(0x15181b, 0.5, 0.3); const glass = pStd(0x26333d, 0.14, 0.45, { emissive: 0x18222a, emissiveIntensity: 0.15 });
  const tire = pStd(0x17191c, 0.9); const hub = pStd(0x9aa0a6, 0.35, 0.7); const lamp = pStd(0xfff0cc, 0.3, 0, { emissive: 0xffe2a6, emissiveIntensity: 0.9 });
  const tail = pStd(0x8f1b16, 0.4, 0, { emissive: 0xff2a1c, emissiveIntensity: 0.6 });
  const wheel = (x: number, z: number, r: number): void => { cy(g, r, r, 0.24, 14, tire, x, r, z, 0, 0, Math.PI / 2); cy(g, r * 0.55, r * 0.55, 0.26, 10, hub, x, r, z, 0, 0, Math.PI / 2); };
  if (kind === 'van') {
    bx(g, 1.9, 1.75, 4.9, paint, 0, 1.36, -0.1);
    bx(g, 1.92, 0.62, 4.3, paint, 0, 2.46, -0.35);
    bx(g, 1.72, 0.6, 0.06, glass, 0, 2.05, 2.34, -0.18);
    for (const sx of [-1, 1]) bx(g, 0.04, 0.5, 1.4, glass, sx * 0.965, 2.05, 0.9), bx(g, 0.04, 0.5, 1.1, glass, sx * 0.965, 2.05, -1.3);
    bx(g, 1.94, 0.14, 0.16, dark, 0, 0.52, 2.36); bx(g, 1.94, 0.14, 0.16, dark, 0, 0.52, -2.56);
    for (const sx of [-0.66, 0.66]) { bx(g, 0.34, 0.18, 0.04, lamp, sx, 0.98, 2.45); bx(g, 0.28, 0.3, 0.04, tail, sx, 1.02, -2.57); }
    for (const sx of [-0.86, 0.86]) { wheel(sx, 1.55, 0.36); wheel(sx, -1.65, 0.36); }
  } else if (kind === 'pickup') {
    bx(g, 1.9, 0.72, 5.0, paint, 0, 0.94, 0);
    bx(g, 1.84, 0.72, 1.95, paint, 0, 1.66, 0.42);
    bx(g, 1.7, 0.52, 0.05, glass, 0, 1.74, 1.4, -0.22);
    for (const sx of [-1, 1]) { bx(g, 0.04, 0.44, 0.78, glass, sx * 0.93, 1.74, 0.62); bx(g, 0.12, 0.5, 2.0, paint, sx * 0.9, 1.36, -1.5); }
    bx(g, 1.7, 0.5, 2.0, pStd(0x2e3338, 0.8), 0, 1.32, -1.5);
    bx(g, 1.92, 0.16, 0.16, dark, 0, 0.56, 2.44); bx(g, 1.92, 0.16, 0.16, dark, 0, 0.56, -2.44);
    for (const sx of [-0.64, 0.64]) { bx(g, 0.32, 0.2, 0.04, lamp, sx, 0.98, 2.5); bx(g, 0.28, 0.26, 0.04, tail, sx, 1.02, -2.52); }
    for (const sx of [-0.86, 0.86]) { wheel(sx, 1.55, 0.38); wheel(sx, -1.55, 0.38); }
  } else {
    const low = kind === 'sports';
    const bodyH = low ? 0.54 : 0.66, bodyY = low ? 0.72 : 0.84, len = low ? 4.5 : 4.6;
    bx(g, 1.84, bodyH, len, paint, 0, bodyY, 0);
    bx(g, 1.74, 0.2, len - 0.5, paint, 0, bodyY + bodyH / 2 - 0.02, 0);
    const cabH = low ? 0.44 : 0.56;
    bx(g, 1.62, cabH, low ? 1.7 : 2.05, paint, 0, bodyY + bodyH / 2 + cabH / 2 - 0.04, low ? -0.15 : -0.22);
    bx(g, 1.5, cabH - 0.1, 0.05, glass, 0, bodyY + bodyH / 2 + cabH / 2 - 0.04, (low ? 0.72 : 0.83) - 0.02, low ? -0.42 : -0.32);
    bx(g, 1.5, cabH - 0.12, 0.05, glass, 0, bodyY + bodyH / 2 + cabH / 2 - 0.02, (low ? -1.02 : -1.27), low ? 0.36 : 0.3);
    for (const sx of [-1, 1]) bx(g, 0.04, cabH - 0.14, low ? 1.3 : 1.6, glass, sx * 0.815, bodyY + bodyH / 2 + cabH / 2 - 0.04, low ? -0.15 : -0.22);
    bx(g, 1.88, 0.14, 0.16, dark, 0, 0.5, len / 2 - 0.04); bx(g, 1.88, 0.14, 0.16, dark, 0, 0.5, -len / 2 + 0.04);
    for (const sx of [-0.62, 0.62]) { bx(g, 0.34, 0.18, 0.04, lamp, sx, bodyY + 0.04, len / 2 + 0.01); bx(g, 0.3, 0.2, 0.04, tail, sx, bodyY + 0.06, -len / 2 - 0.01); }
    const wr = low ? 0.33 : 0.35;
    for (const sx of [-0.85, 0.85]) { wheel(sx, len / 2 - 0.92, wr); wheel(sx, -(len / 2 - 0.9), wr); }
  }
  mergeStatic(g);
  return g;
}

/** Traffic cone for the yard and street works. */
export function createCone(): THREE.Group {
  const g = new THREE.Group();
  bx(g, 0.36, 0.04, 0.36, pStd(0x2a2c2f, 0.85), 0, 0.02, 0);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.56, 10), pStd(0xd8612a, 0.7)); cone.position.y = 0.31; g.add(cone);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.115, 0.1, 10), pStd(0xe6e2d8, 0.6)); band.position.y = 0.36; g.add(band);
  mergeStatic(g);
  return g;
}

// ── Interior, medical, cleaning and street prop models ─────────────────────
// Every factory returns a group with the origin at the centre of its floor footprint, facing +Z.

type SignOpts = { bg?: string; fg?: string; sub?: string; w?: number; h?: number };
/** Painted sign plate texture, cached per wording. */
export function signPlateTexture(text: string, opts: SignOpts = {}): THREE.Texture {
  const bg = opts.bg ?? '#1b3a63', fg = opts.fg ?? '#eef2f6', sub = opts.sub ?? '', w = opts.w ?? 256, h = opts.h ?? 96;
  return makeDecal(`sign:${text}:${bg}:${fg}:${sub}:${w}:${h}`, w, h, (ctx) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg; ctx.lineWidth = 5; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${sub ? h * 0.42 : h * 0.54}px Arial, sans-serif`;
    ctx.fillText(text, w / 2, sub ? h * 0.4 : h * 0.52, w - 24);
    if (sub) { ctx.font = `600 ${h * 0.2}px Arial, sans-serif`; ctx.fillText(sub, w / 2, h * 0.76, w - 24); }
  });
}

/** Desk radio: a black handset in a charging cradle with a wire aerial and speaker grille. */
export function createRadioProp(accent = 0xd9a62e): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(0x1d2024, 0.6, 0.25), dark = pStd(0x101214, 0.7, 0.2), gr = pStd(0x3a4046, 0.6, 0.35);
  bx(g, 0.24, 0.06, 0.2, dark, 0, 0.03, 0);
  bx(g, 0.14, 0.12, 0.07, body, -0.03, 0.12, 0, -0.12, 0, 0);
  for (let i = 0; i < 4; i++) bx(g, 0.1, 0.012, 0.012, gr, -0.03, 0.09 + i * 0.022, 0.072, -0.12, 0, 0);
  cy(g, 0.022, 0.02, 0.1, 10, body, 0.07, 0.11, 0.05);
  cy(g, 0.024, 0.024, 0.012, 10, pStd(accent, 0.4, 0.2), 0.07, 0.165, 0.05);
  cy(g, 0.006, 0.006, 0.34, 6, dark, 0.07, 0.3, 0.03, 0.08, 0, 0);
  sp(g, 0.016, pStd(0xff4a3a, 0.4, 0, { emissive: 0xff2a1a, emissiveIntensity: 1.4 }), 0.07, 0.15, 0.086);
  mergeStatic(g);
  return g;
}

/** Office desk phone with handset, keypad and coiled cord. */
export function createPhoneProp(color = 0x25292e): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(color, 0.6, 0.2), key = pStd(0x9aa0a6, 0.5, 0.2);
  bx(g, 0.22, 0.045, 0.2, body, 0, 0.025, 0, 0.1, 0, 0);
  bx(g, 0.06, 0.035, 0.21, pStd(0x16181b, 0.7, 0.15), -0.11, 0.075, -0.01, 0.1, 0, 0);
  for (const sz of [-0.085, 0.075]) bx(g, 0.065, 0.05, 0.045, body, -0.11, 0.06, sz);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) bx(g, 0.032, 0.012, 0.03, key, 0.0 + k * 0.045, 0.055, -0.06 + r * 0.042, 0.1, 0, 0);
  bx(g, 0.07, 0.018, 0.024, pStd(0x4c8a5a, 0.4, 0.1, { emissive: 0x2a6a3a, emissiveIntensity: 0.4 }), 0.06, 0.062, -0.08, 0.1, 0, 0);
  mergeStatic(g);
  return g;
}

/** Desktop computer monitor on a stem stand with a dark screen and power light. */
export function createMonitorProp(screen = 0x2a6a8a): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0x16181b, 0.5, 0.3), stand = pStd(0x2a2e33, 0.5, 0.4);
  bx(g, 0.3, 0.025, 0.2, stand, 0, 0.012, 0);
  bx(g, 0.05, 0.16, 0.04, stand, 0, 0.1, -0.03);
  bx(g, 0.56, 0.36, 0.045, shell, 0, 0.35, -0.01);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), pStd(screen, 0.2, 0.1, { emissive: screen, emissiveIntensity: 0.7 }));
  scr.position.set(0, 0.35, 0.014); g.add(scr);
  bx(g, 0.5, 0.03, 0.06, pStd(0x0f1113, 0.4, 0.3), 0, 0.3, 0.02);
  sp(g, 0.012, pStd(0x4fc8ff, 0.4, 0, { emissive: 0x3aa8ff, emissiveIntensity: 1.6 }), 0.23, 0.19, 0.022);
  mergeStatic(g);
  return g;
}

/** Snack vending machine with a lit front window and rows of products. */
export function createVendingMachineModel(bodyColor = 0x8a2f2a): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(bodyColor, 0.45, 0.3), dark = pStd(0x14161a, 0.5, 0.3), glass = pStd(0x8fb6cf, 0.08, 0.3, { emissive: 0xbcd8ea, emissiveIntensity: 0.55, transparent: true, opacity: 0.55 });
  bx(g, 1.0, 1.9, 0.8, body, 0, 0.95, 0);
  bx(g, 1.04, 0.08, 0.84, dark, 0, 0.04, 0);
  bx(g, 0.66, 1.26, 0.03, dark, -0.13, 1.22, 0.405);
  const cols = [0xd9532f, 0x2e7ab8, 0xe0b23a, 0x3f8a52, 0x8a4fa0, 0xd97a2f];
  for (let r = 0; r < 5; r++) {
    bx(g, 0.62, 0.02, 0.03, pStd(0x6d747b, 0.4, 0.5), -0.13, 0.68 + r * 0.235, 0.42);
    for (let k = 0; k < 5; k++) bx(g, 0.09, 0.14, 0.03, pStd(cols[(r * 2 + k) % cols.length], 0.6, 0.1), -0.39 + k * 0.13, 0.76 + r * 0.235, 0.42);
  }
  bx(g, 0.64, 1.28, 0.012, glass, -0.13, 1.22, 0.428);
  bx(g, 0.22, 0.36, 0.03, dark, 0.34, 1.42, 0.41);
  bx(g, 0.16, 0.06, 0.02, pStd(0x4c8a5a, 0.4, 0, { emissive: 0x3aa86a, emissiveIntensity: 1.2 }), 0.34, 1.54, 0.43);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) bx(g, 0.045, 0.03, 0.02, pStd(0xb9bec2, 0.4, 0.3), 0.28 + k * 0.06, 1.3 - r * 0.05, 0.43);
  bx(g, 0.5, 0.04, 0.04, dark, 0.34, 0.98, 0.44);
  bx(g, 0.56, 0.22, 0.04, dark, -0.13, 0.34, 0.41);
  bx(g, 1.02, 0.22, 0.02, pStd(new THREE.Color(bodyColor).multiplyScalar(0.7).getHex(), 0.5, 0.3), 0, 1.72, 0.41);
  mergeStatic(g);
  return g;
}

/** Water cooler with a glass bottle on top and two taps. */
export function createWaterCoolerModel(): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0xd6d4cd, 0.5, 0.25), dark = pStd(0x2a2e33, 0.6, 0.3), water = pStd(0x5fb4d8, 0.1, 0.2, { emissive: 0x2a7fa8, emissiveIntensity: 0.25, transparent: true, opacity: 0.7 });
  bx(g, 0.36, 0.95, 0.36, shell, 0, 0.475, 0);
  bx(g, 0.38, 0.08, 0.38, dark, 0, 0.04, 0);
  bx(g, 0.3, 0.28, 0.025, dark, 0, 0.66, 0.185);
  for (const sx of [-0.07, 0.07]) { bx(g, 0.05, 0.06, 0.06, pStd(sx < 0 ? 0xd04a3a : 0x3f7ac8, 0.5, 0.2), sx, 0.74, 0.21); bx(g, 0.09, 0.015, 0.08, dark, sx, 0.6, 0.24); }
  cy(g, 0.14, 0.14, 0.36, 14, water, 0, 1.13, 0);
  cy(g, 0.07, 0.14, 0.1, 14, water, 0, 1.36, 0);
  cy(g, 0.075, 0.075, 0.04, 12, pStd(0x3f7ac8, 0.5, 0.2), 0, 1.43, 0);
  mergeStatic(g);
  return g;
}

/** Wall payphone: steel case, handset, keypad and coin slot. */
export function createPayphoneModel(): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0x4a5560, 0.45, 0.5), dark = pStd(0x1a1c1f, 0.6, 0.3), key = pStd(0xb9bec2, 0.4, 0.5);
  bx(g, 0.42, 0.6, 0.14, shell, 0, 1.35, 0.09);
  bx(g, 0.3, 0.2, 0.03, dark, 0, 1.48, 0.175);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) bx(g, 0.04, 0.028, 0.02, key, -0.05 + k * 0.05, 1.32 - r * 0.042, 0.19);
  bx(g, 0.05, 0.03, 0.03, dark, 0.11, 1.18, 0.2);
  bx(g, 0.075, 0.24, 0.075, dark, -0.25, 1.36, 0.11);
  bx(g, 0.09, 0.07, 0.09, dark, -0.25, 1.24, 0.11); bx(g, 0.09, 0.07, 0.09, dark, -0.25, 1.48, 0.11);
  tor(g, 0.07, 0.012, dark, -0.25, 1.1, 0.1, 0, 0, 0, Math.PI);
  mergeStatic(g);
  return g;
}

/** Arcade cabinet with a lit marquee, screen, joystick and buttons. */
export function createArcadeModel(bodyColor = 0x2b3f6b, screen = 0x3fa8d8): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(bodyColor, 0.5, 0.25), dark = pStd(0x121417, 0.55, 0.3);
  bx(g, 0.72, 1.1, 0.7, body, 0, 0.55, 0);
  bx(g, 0.72, 0.52, 0.5, body, 0, 1.36, -0.1);
  bx(g, 0.72, 0.34, 0.24, body, 0, 1.75, 0.05, -0.16, 0, 0);
  bx(g, 0.64, 0.2, 0.03, pStd(0xffd27a, 0.4, 0.1, { emissive: 0xffb84a, emissiveIntensity: 1.2 }), 0, 1.86, 0.17, -0.16, 0, 0);
  bx(g, 0.58, 0.44, 0.04, dark, 0, 1.4, 0.145);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), pStd(screen, 0.2, 0.1, { emissive: screen, emissiveIntensity: 0.9 }));
  scr.position.set(0, 1.4, 0.168); scr.rotation.x = -0.1; g.add(scr);
  bx(g, 0.72, 0.06, 0.34, dark, 0, 1.08, 0.24, 0.22, 0, 0);
  cy(g, 0.014, 0.014, 0.12, 8, dark, -0.18, 1.16, 0.26, 0.2, 0, 0);
  sp(g, 0.035, pStd(0xc83a2a, 0.4, 0.1), -0.18, 1.23, 0.25);
  for (let i = 0; i < 3; i++) cy(g, 0.028, 0.028, 0.02, 10, pStd([0xe0b23a, 0x3fa8d8, 0x4fa86a][i], 0.4, 0.1), 0.02 + i * 0.075, 1.125, 0.25 + i * 0.012, 0.2, 0, 0);
  bx(g, 0.5, 0.36, 0.03, dark, 0, 0.42, 0.36);
  mergeStatic(g);
  return g;
}

/** Wheeled medical gurney with pillow, blanket and side rails. */
export function createGurneyModel(): THREE.Group {
  const g = new THREE.Group();
  const frame = pStd(0x8d969c, 0.35, 0.7), mat = pStd(0xdfe8ea, 0.85, 0.05), sheet = pStd(0x7fb6c8, 0.9, 0.02), dark = pStd(0x1b1d20, 0.8, 0.1);
  bx(g, 1.94, 0.07, 0.72, frame, 0, 0.64, 0);
  bx(g, 1.86, 0.14, 0.66, mat, 0, 0.74, 0);
  bx(g, 0.34, 0.08, 0.5, pStd(0xf2f0ea, 0.95), -0.74, 0.85, 0);
  bx(g, 1.1, 0.06, 0.66, sheet, 0.36, 0.83, 0);
  for (const sx of [-0.55, 0.55]) {
    bx(g, 0.04, 0.42, 0.04, frame, sx, 0.42, 0.3); bx(g, 0.04, 0.42, 0.04, frame, sx, 0.42, -0.3);
    bx(g, 0.04, 0.04, 0.64, frame, sx, 0.22, 0);
    cxWheel(g, sx, 0.13);
  }
  bx(g, 1.96, 0.035, 0.035, frame, 0, 1.02, 0.36); bx(g, 1.96, 0.035, 0.035, frame, 0, 1.02, -0.36);
  for (const sx of [-0.95, 0.95]) { bx(g, 0.035, 0.36, 0.035, frame, sx, 0.84, 0.36); bx(g, 0.035, 0.36, 0.035, frame, sx, 0.84, -0.36); }
  mergeStatic(g);
  return g;
}
/** Small rubber castor wheel (axis along x). */
function cxWheel(g: THREE.Group, x: number, y: number): void {
  for (const sz of [-0.26, 0.26]) cy(g, 0.1, 0.1, 0.05, 12, pStd(0x17191c, 0.9), x, y, sz, 0, 0, Math.PI / 2);
}

/** Folding wheelchair with big rear wheels, footrests and handles. */
export function createWheelchairModel(): THREE.Group {
  const g = new THREE.Group();
  const frame = pStd(0x9aa1a8, 0.35, 0.75), seat = pStd(0x2a3a52, 0.9, 0.05), tire = pStd(0x16181b, 0.9), hub = pStd(0x8d969c, 0.35, 0.7);
  bx(g, 0.46, 0.05, 0.44, seat, 0, 0.52, 0);
  bx(g, 0.44, 0.46, 0.05, seat, 0, 0.78, -0.21, 0.08, 0, 0);
  for (const sx of [-0.26, 0.26]) {
    cy(g, 0.3, 0.3, 0.045, 20, tire, sx, 0.32, -0.12, 0, 0, Math.PI / 2);
    cy(g, 0.24, 0.24, 0.05, 16, pStd(0xd9dde0, 0.5, 0.4), sx, 0.32, -0.12, 0, 0, Math.PI / 2);
    cy(g, 0.06, 0.06, 0.07, 10, hub, sx, 0.32, -0.12, 0, 0, Math.PI / 2);
    tor(g, 0.3, 0.012, frame, sx * 0.29, 0.32, -0.12, 0, Math.PI / 2, 0);
    bx(g, 0.035, 0.56, 0.035, frame, sx * 0.3, 0.72, -0.24);
    bx(g, 0.035, 0.035, 0.4, frame, sx * 0.3, 0.9, -0.4);
    cy(g, 0.028, 0.035, 0.1, 10, pStd(0x1b1d20, 0.8), sx * 0.3, 0.9, -0.62, Math.PI / 2, 0, 0);
    bx(g, 0.035, 0.42, 0.035, frame, sx * 0.2, 0.32, 0.26);
    bx(g, 0.035, 0.035, 0.26, frame, sx * 0.2, 0.12, 0.38);
    cy(g, 0.06, 0.06, 0.04, 10, tire, sx * 0.2, 0.06, 0.2, 0, 0, Math.PI / 2);
    bx(g, 0.1, 0.02, 0.16, pStd(0x1b1d20, 0.8), sx * 0.2, 0.13, 0.42);
  }
  bx(g, 0.42, 0.025, 0.025, frame, 0, 0.1, 0.5);
  mergeStatic(g);
  return g;
}

/** Wall medical cabinet with a red cross and two glass doors. */
export function createMedCabinetModel(): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0xe4e2dc, 0.5, 0.2), glass = pStd(0xbfd8e4, 0.08, 0.3, { emissive: 0x9fc0d0, emissiveIntensity: 0.2 }), cross = pStd(0xc83a2a, 0.5, 0.1);
  bx(g, 0.66, 0.72, 0.16, shell, 0, 1.5, 0.08);
  for (const sx of [-0.16, 0.16]) bx(g, 0.28, 0.6, 0.02, glass, sx, 1.5, 0.168);
  for (let r = 0; r < 3; r++) bx(g, 0.58, 0.02, 0.08, shell, 0, 1.26 + r * 0.2, 0.12);
  for (let k = 0; k < 4; k++) cy(g, 0.035, 0.035, 0.14, 8, pStd([0xe8e4dc, 0xd9a62e, 0x4c8a5a, 0xd04a3a][k], 0.6, 0.1), -0.2 + k * 0.13, 1.4, 0.12);
  bx(g, 0.14, 0.04, 0.02, cross, 0, 1.96, 0.065); bx(g, 0.04, 0.14, 0.02, cross, 0, 1.96, 0.065);
  mergeStatic(g);
  return g;
}

/** Upright broom leaning on a wall line, with a worn bristle head. */
export function createBroomModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = pStd(0xa8855c, 0.8), bristle = pStd(0xb99a4a, 0.95), band = pStd(0x8c2f2a, 0.6, 0.2);
  cy(g, 0.018, 0.022, 1.32, 8, wood, 0, 0.82, 0, 0, 0, 0.12);
  bx(g, 0.36, 0.2, 0.07, bristle, -0.085, 0.1, 0);
  bx(g, 0.38, 0.045, 0.085, band, -0.08, 0.2, 0);
  for (let i = 0; i < 5; i++) bx(g, 0.02, 0.15, 0.075, pStd(0x9c8036, 0.95), -0.215 + i * 0.065, 0.07, 0);
  mergeStatic(g);
  return g;
}

/** Yellow mop bucket on castors with a wringer and a mop leaning in it. */
export function createMopBucketModel(): THREE.Group {
  const g = new THREE.Group();
  const yellow = pStd(0xd9b021, 0.6, 0.05), dark = pStd(0x1b1d20, 0.85), steel = pStd(0x9aa1a8, 0.4, 0.7), head = pStd(0xd6d2c4, 0.95);
  bx(g, 0.36, 0.34, 0.4, yellow, 0, 0.25, 0);
  bx(g, 0.4, 0.07, 0.44, pStd(0xb9921a, 0.6, 0.05), 0, 0.44, 0);
  for (const sx of [-1, 1]) {
    bx(g, 0.03, 0.24, 0.28, yellow, sx * 0.19, 0.58, -0.04);
    cy(g, 0.045, 0.045, 0.03, 8, dark, sx * 0.14, 0.045, 0.16, 0, 0, Math.PI / 2);
    cy(g, 0.045, 0.045, 0.03, 8, dark, sx * 0.14, 0.045, -0.16, 0, 0, Math.PI / 2);
  }
  for (let i = 0; i < 3; i++) bx(g, 0.016, 0.05, 0.3, steel, -0.06 + i * 0.06, 0.66, -0.04);
  bx(g, 0.3, 0.03, 0.03, steel, 0, 0.74, -0.04);
  cy(g, 0.016, 0.018, 1.3, 8, steel, 0.24, 0.92, 0.1, 0.16, 0, -0.24);
  bx(g, 0.32, 0.09, 0.12, head, 0.42, 0.38, 0.2, 0.1, 0.3, -0.2);
  mergeStatic(g);
  return g;
}

/** Housekeeping cart: bag, shelves of bottles, towels and a mop clipped to the side. */
export function createCleaningCartModel(): THREE.Group {
  const g = new THREE.Group();
  const frame = pStd(0x8d969c, 0.4, 0.65), bag = pStd(0x3a4a5a, 0.85), towel = pStd(0xe6e1d4, 0.95), dark = pStd(0x1b1d20, 0.85);
  bx(g, 0.6, 0.06, 0.98, frame, 0, 0.32, 0);
  bx(g, 0.6, 0.05, 0.98, frame, 0, 0.86, 0);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.46, 0.46]) cy(g, 0.08, 0.08, 0.045, 10, dark, sx, 0.08, sz, 0, 0, Math.PI / 2);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.46, 0.46]) bx(g, 0.035, 0.9, 0.035, frame, sx, 0.74, sz);
  bx(g, 0.56, 0.56, 0.62, bag, 0, 1.16, -0.16);
  bx(g, 0.56, 0.08, 0.6, pStd(0x2c3a48, 0.85), 0, 1.46, -0.16);
  bx(g, 0.5, 0.2, 0.32, towel, 0, 0.99, 0.3);
  bx(g, 0.5, 0.16, 0.3, pStd(0xd9d2c0, 0.95), 0, 1.1, 0.3);
  for (let i = 0; i < 4; i++) cy(g, 0.045, 0.05, 0.2 + (i % 2) * 0.05, 8, pStd([0x3f8acf, 0x4fa86a, 0xd97a2f, 0xd9d2c0][i], 0.5, 0.1), -0.2 + i * 0.13, 1.5, -0.2);
  for (const sx of [-0.3, 0.3]) bx(g, 0.035, 0.04, 1.0, frame, sx, 0.98, 0);
  cy(g, 0.016, 0.018, 1.3, 8, pStd(0xa8855c, 0.8), 0.36, 1.2, 0.3, 0.1, 0, 0.12);
  mergeStatic(g);
  return g;
}

/** Red fire extinguisher with hose, gauge and wall bracket. */
export function createFireExtinguisherModel(wallMount = false): THREE.Group {
  const g = new THREE.Group();
  const red = pStd(0xb8322a, 0.45, 0.35), dark = pStd(0x1b1d20, 0.7, 0.2), steel = pStd(0xb9bec2, 0.35, 0.75);
  const y0 = wallMount ? 0.9 : 0;
  cy(g, 0.09, 0.1, 0.46, 14, red, 0, y0 + 0.25, 0);
  sp(g, 0.09, red, 0, y0 + 0.48, 0, 1, 0.55, 1);
  cy(g, 0.035, 0.04, 0.08, 10, steel, 0, y0 + 0.55, 0);
  bx(g, 0.14, 0.035, 0.045, dark, 0.03, y0 + 0.6, 0);
  bx(g, 0.05, 0.035, 0.045, dark, -0.06, y0 + 0.6, 0, 0, 0, -0.3);
  sp(g, 0.026, pStd(0xe8e4dc, 0.4, 0.2), 0.02, y0 + 0.52, 0.075);
  tor(g, 0.075, 0.016, dark, -0.1, y0 + 0.36, 0.02, 0.15, 0, 0.2, Math.PI * 1.1);
  bx(g, 0.1, 0.2, 0.02, pStd(0xe8e4dc, 0.8), 0, y0 + 0.25, 0.098);
  if (wallMount) { bx(g, 0.24, 0.04, 0.14, dark, 0, y0 + 0.34, -0.04); bx(g, 0.24, 0.04, 0.14, dark, 0, y0 + 0.1, -0.04); }
  mergeStatic(g);
  return g;
}

/** Wall electrical panel with open door, switch rows, breakers and a warning stripe. */
export function createElectricalPanelModel(): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0x6d757d, 0.45, 0.55), panel = pStd(0x2a2e33, 0.6, 0.3), dark = pStd(0x14161a, 0.5, 0.3), yellow = pStd(0xd9b021, 0.5, 0.1);
  bx(g, 0.62, 0.82, 0.16, shell, 0, 1.42, 0.08);
  bx(g, 0.54, 0.72, 0.02, panel, 0, 1.42, 0.165);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
    const on = (r + k) % 3 !== 0;
    bx(g, 0.05, 0.09, 0.035, pStd(on ? 0x2a2e33 : 0xc83a2a, 0.5, 0.2), -0.2 + k * 0.08, 1.56 - r * 0.2, 0.19);
    bx(g, 0.035, 0.04, 0.02, pStd(on ? 0x4c8a5a : 0x8a2f2a, 0.4, 0.1, { emissive: on ? 0x2a7a3a : 0x7a1a1a, emissiveIntensity: 0.4 }), -0.2 + k * 0.08, 1.56 - r * 0.2, 0.205);
  }
  for (let k = 0; k < 5; k++) bx(g, 0.06, 0.02, 0.03, pStd([0xd04a3a, 0x3f7ac8, 0xd9b021, 0x9a6ac8, 0x3a4046][k], 0.6, 0.1), -0.18 + k * 0.09, 1.2, 0.19);
  bx(g, 0.56, 0.07, 0.02, yellow, 0, 1.06, 0.172);
  bx(g, 0.5, 0.012, 0.015, dark, 0, 1.06, 0.183, 0, 0, 0.5);
  bx(g, 0.42, 0.74, 0.03, shell, 0.5, 1.4, 0.2, 0, -1.1, 0);
  bx(g, 0.06, 0.12, 0.04, dark, 0.32, 1.42, 0.16);
  mergeStatic(g);
  return g;
}

/** Heavy steel workbench: thick top, drawers, a vice, a pegboard of tools and a stool. */
export function createWorkbenchModel(): THREE.Group {
  const g = new THREE.Group();
  const top = pStd(0x5c6268, 0.5, 0.45), frame = pStd(0x2e4a66, 0.55, 0.4), wood = pStd(0x8a6a45, 0.85), steel = pStd(0xa9b0b6, 0.35, 0.75), dark = pStd(0x1b1d20, 0.7, 0.2);
  bx(g, 2.2, 0.07, 0.72, top, 0, 0.92, 0);
  bx(g, 2.16, 0.04, 0.68, pStd(0x3e4449, 0.6, 0.4), 0, 0.88, 0);
  for (const sx of [-1, 1]) { bx(g, 0.07, 0.86, 0.64, frame, sx * 1.03, 0.43, 0); }
  bx(g, 1.98, 0.06, 0.6, frame, 0, 0.12, 0);
  for (let i = 0; i < 3; i++) bx(g, 1.3, 0.24, 0.03, frame, -0.3, 0.3 + i * 0.25, 0.32);
  for (let i = 0; i < 3; i++) bx(g, 0.3, 0.03, 0.035, steel, -0.3, 0.34 + i * 0.25, 0.35);
  // pegboard and hanging tools
  for (const sx of [-1, 1]) bx(g, 0.06, 1.1, 0.06, frame, sx * 1.02, 1.45, -0.32);
  bx(g, 2.08, 1.0, 0.04, pStd(0x8a6f4c, 0.9), 0, 1.46, -0.32);
  for (let k = 0; k < 7; k++) cy(g, 0.02, 0.02, 0.03, 6, dark, -0.86 + k * 0.29, 1.76, -0.29, Math.PI / 2, 0, 0);
  bx(g, 0.05, 0.34, 0.03, steel, -0.86, 1.56, -0.29); bx(g, 0.16, 0.06, 0.04, dark, -0.86, 1.75, -0.29);
  bx(g, 0.24, 0.08, 0.035, steel, -0.57, 1.62, -0.29); bx(g, 0.035, 0.3, 0.035, dark, -0.57, 1.46, -0.29);
  bx(g, 0.05, 0.42, 0.035, wood, -0.28, 1.54, -0.29); bx(g, 0.14, 0.12, 0.06, dark, -0.28, 1.76, -0.29);
  for (let k = 0; k < 3; k++) bx(g, 0.05, 0.05, 0.14, steel, 0.02 + k * 0.08, 1.5, -0.33);
  bx(g, 0.34, 0.05, 0.03, pStd(0xd9b021, 0.5, 0.2), 0.6, 1.64, -0.29);
  bx(g, 0.06, 0.36, 0.05, wood, 0.86, 1.42, -0.3);
  // vice clamped on the right end
  bx(g, 0.2, 0.1, 0.2, pStd(0x3d5a78, 0.5, 0.5), 0.86, 1.0, 0.06);
  bx(g, 0.18, 0.14, 0.05, pStd(0x3d5a78, 0.5, 0.5), 0.86, 1.08, 0.16);
  bx(g, 0.18, 0.14, 0.05, pStd(0x3d5a78, 0.5, 0.5), 0.86, 1.08, -0.02);
  cy(g, 0.016, 0.016, 0.26, 8, steel, 0.86, 1.08, 0.1, 0, 0, Math.PI / 2);
  cy(g, 0.014, 0.014, 0.16, 6, steel, 1.02, 1.08, 0.1, Math.PI / 2, 0, 0);
  // bits and a tin on the top
  cy(g, 0.07, 0.075, 0.14, 12, pStd(0x8a2f2a, 0.6, 0.3), -0.6, 1.03, 0.12);
  for (let k = 0; k < 4; k++) cy(g, 0.012, 0.012, 0.16, 6, steel, -0.66 + k * 0.04, 1.08, 0.1 + (k % 2) * 0.03, 0.1, 0, 0.15);
  bx(g, 0.3, 0.05, 0.2, pStd(0xd9b021, 0.5, 0.3), 0.3, 0.98, 0.1);
  // under-bench stool
  cy(g, 0.17, 0.17, 0.05, 14, pStd(0x2e4a66, 0.6, 0.3), 0, 0.52, 0.72);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.03, 0.5, 0.03, steel, sx * 0.12, 0.26, 0.72 + sz * 0.12);
  mergeStatic(g);
  return g;
}

/** Locked weapon rack: upright slotted board with four long guns and two pistols on hooks. */
export function createWeaponRackModel(): THREE.Group {
  const g = new THREE.Group();
  const board = pStd(0x2a2f36, 0.7, 0.25), frame = pStd(0x6d757d, 0.45, 0.6), steel = pStd(0x30353b, 0.45, 0.7), wood = pStd(0x5a3f2a, 0.85), dark = pStd(0x14161a, 0.6, 0.3);
  bx(g, 1.8, 0.1, 0.5, frame, 0, 0.05, 0);
  bx(g, 1.8, 0.08, 0.24, frame, 0, 1.98, -0.1);
  for (const sx of [-0.87, 0.87]) bx(g, 0.07, 1.96, 0.3, frame, sx, 1.0, -0.1);
  bx(g, 1.7, 1.86, 0.04, board, 0, 1.0, -0.2);
  for (const sx of [-1, 1]) { bx(g, 0.05, 1.9, 0.04, dark, sx * 0.9, 1.0, 0.02); bx(g, 0.035, 1.9, 0.035, board, sx * 0.9, 1.0, 0.2); }
  for (let i = 0; i < 4; i++) { bx(g, 1.6, 0.022, 0.022, dark, 0, 1.3, 0.21); bx(g, 1.6, 0.022, 0.022, dark, 0, 0.55, 0.21); }
  // four long guns standing muzzle-up
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4, long = i < 2 ? 0.9 : 0.72;
    bx(g, 0.06, long, 0.07, i < 2 ? wood : steel, x, 0.98 + (long - 0.72) * 0.3, 0.06);
    bx(g, 0.045, 0.34, 0.05, steel, x, 0.56, 0.07);
    bx(g, 0.075, 0.16, 0.09, dark, x, 0.78, 0.06);
    bx(g, 0.04, 0.2, 0.2, i < 2 ? wood : steel, x, 1.54 + (long - 0.72) * 0.3, 0.02);
  }
  // two pistols on hooks and an ammo box
  for (const x of [-0.78, -0.66]) { bx(g, 0.035, 0.12, 0.05, steel, x, 1.62, 0.06); bx(g, 0.035, 0.1, 0.045, dark, x - 0.03, 1.54, 0.06); }
  bx(g, 0.3, 0.18, 0.2, pStd(0x4c5a3a, 0.6, 0.2), 0.66, 1.76, 0.04);
  bx(g, 0.32, 0.03, 0.22, pStd(0x3a4630, 0.6, 0.2), 0.66, 1.86, 0.04);
  bx(g, 0.3, 0.18, 0.2, pStd(0x4c5a3a, 0.6, 0.2), 0.66, 1.47, 0.04);
  bx(g, 0.55, 0.09, 0.02, pStd(0xe8e2cf, 0.8), 0.25, 1.44, 0.2);
  bx(g, 0.55, 0.05, 0.02, pStd(0xd04a3a, 0.8), 0.25, 1.36, 0.2);
  mergeStatic(g);
  return g;
}

/** Row of lockers (count 3 or 4) with vents, handles, number plates and a bench in front. */
export function createLockerBank(count = 4, color = 0x4a5a6b, bench = true): THREE.Group {
  const g = new THREE.Group();
  const paint = pStd(color, 0.55, 0.35), dark = pStd(0x1a1c1f, 0.6, 0.3), steel = pStd(0xb9bec2, 0.35, 0.7), wood = pStd(0x8a6a45, 0.85);
  const lw = 0.5, total = count * lw;
  bx(g, total + 0.06, 1.86, 0.6, pStd(new THREE.Color(color).multiplyScalar(0.75).getHex(), 0.6, 0.3), 0, 0.95, -0.02);
  bx(g, total + 0.1, 0.1, 0.64, dark, 0, 0.05, -0.02);
  for (let i = 0; i < count; i++) {
    const x = -total / 2 + lw * (i + 0.5);
    bx(g, lw - 0.03, 1.72, 0.04, paint, x, 1.0, 0.3);
    for (let k = 0; k < 4; k++) bx(g, 0.26, 0.022, 0.02, dark, x, 1.66 + k * 0.05, 0.325);
    for (let k = 0; k < 3; k++) bx(g, 0.26, 0.022, 0.02, dark, x, 0.5 + k * 0.05, 0.325);
    bx(g, 0.05, 0.16, 0.04, steel, x + 0.17, 1.04, 0.34);
    bx(g, 0.03, 0.1, 0.03, dark, x + 0.17, 0.94, 0.35);
    bx(g, 0.14, 0.08, 0.014, pStd(0xe3ded0, 0.85), x, 1.44, 0.326);
    if (i === 1) { bx(g, 0.2, 0.28, 0.02, pStd(0xd8d2c0, 0.9), x, 1.2, 0.328); }
  }
  if (bench) {
    bx(g, total, 0.06, 0.32, wood, 0, 0.45, 0.9);
    for (const sx of [-1, 1]) bx(g, 0.06, 0.42, 0.28, dark, sx * (total / 2 - 0.2), 0.22, 0.9);
  }
  mergeStatic(g);
  return g;
}

/** Evidence locker: steel shelving cage with numbered boxes, sealed bags and a locked door. */
export function createEvidenceLockerModel(): THREE.Group {
  const g = new THREE.Group();
  const frame = pStd(0x5c646c, 0.45, 0.55), mesh = pStd(0x2a2e33, 0.7, 0.3), dark = pStd(0x16181b, 0.6, 0.3), steel = pStd(0xb9bec2, 0.35, 0.7);
  bx(g, 1.54, 0.1, 0.62, frame, 0, 0.05, 0);
  bx(g, 1.54, 0.08, 0.62, frame, 0, 2.06, 0);
  for (const sx of [-0.74, 0.74]) for (const sz of [-0.27, 0.27]) bx(g, 0.06, 2.0, 0.06, frame, sx, 1.05, sz);
  for (let r = 1; r <= 4; r++) bx(g, 1.44, 0.04, 0.54, frame, 0, 0.1 + r * 0.4, 0);
  const boxes = [0xc9a878, 0xb89a6a, 0xd6d2c4, 0x8a6f4c];
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 3; k++) {
      const kind = (r * 3 + k) % 5;
      if (kind === 4) { sp(g, 0.13, pStd(0xc9c2ae, 0.9), -0.46 + k * 0.46, 0.34 + r * 0.4, 0, 1.2, 0.7, 1); continue; }
      bx(g, 0.34, 0.24 + (kind % 2) * 0.06, 0.34, pStd(boxes[(r + k) % 4], 0.9), -0.46 + k * 0.46, 0.25 + r * 0.4 + (kind % 2) * 0.03, 0);
      bx(g, 0.2, 0.09, 0.012, pStd(0xe8e2cf, 0.9), -0.46 + k * 0.46, 0.27 + r * 0.4, 0.175 + (kind % 2) * 0.03);
    }
  }
  bx(g, 1.44, 1.86, 0.03, pStd(0x4a5560, 0.5, 0.5), 0, 1.06, 0.3);
  for (let k = 0; k < 3; k++) bx(g, 0.04, 1.8, 0.04, frame, -0.5 + k * 0.5, 1.06, 0.33);
  bx(g, 0.06, 0.24, 0.05, steel, 0.56, 1.06, 0.35);
  bx(g, 0.2, 0.12, 0.02, pStd(0xd9b021, 0.5, 0.2), 0, 1.74, 0.33);
  bx(g, 0.16, 0.2, 0.04, dark, 0.6, 1.3, 0.33);
  mergeStatic(g);
  return g;
}

/** Soft duffel bag with straps, zipper line and a side pocket. */
export function createDuffelBagModel(color = 0x2c3a48): THREE.Group {
  const g = new THREE.Group();
  const cloth = pStd(color, 0.92), dark = pStd(new THREE.Color(color).multiplyScalar(0.6).getHex(), 0.9), steel = pStd(0xb9bec2, 0.4, 0.6);
  const b = sp(g, 0.3, cloth, 0, 0.26, 0, 1.55, 0.72, 0.78); b.scale.set(1.5, 0.72, 0.76);
  sp(g, 0.18, cloth, 0, 0.27, 0.02, 1.7, 0.68, 0.85);
  bx(g, 0.72, 0.028, 0.05, dark, 0, 0.45, 0.02);
  for (const sx of [-0.2, 0.2]) { tor(g, 0.15, 0.022, dark, sx, 0.44, 0.02, 0.2, 0, 0, Math.PI); }
  bx(g, 0.3, 0.02, 0.26, dark, 0.02, 0.5, 0);
  bx(g, 0.34, 0.16, 0.08, dark, 0.36, 0.24, 0);
  bx(g, 0.035, 0.05, 0.03, steel, 0.2, 0.48, 0.02);
  mergeStatic(g);
  return g;
}

/** Stackable plastic storage tote with a lid, handles and a label. */
export function createStorageToteModel(color = 0x5c6a78): THREE.Group {
  const g = new THREE.Group();
  const body = pStd(color, 0.6, 0.05), lid = pStd(new THREE.Color(color).multiplyScalar(0.82).getHex(), 0.62, 0.05), dark = pStd(0x1b1d20, 0.7, 0.1);
  bx(g, 0.6, 0.34, 0.42, body, 0, 0.17, 0);
  bx(g, 0.64, 0.06, 0.46, lid, 0, 0.37, 0);
  bx(g, 0.56, 0.05, 0.38, pStd(new THREE.Color(color).multiplyScalar(0.7).getHex(), 0.62), 0, 0.41, 0);
  for (const sx of [-1, 1]) { bx(g, 0.04, 0.08, 0.22, lid, sx * 0.315, 0.3, 0); }
  bx(g, 0.2, 0.1, 0.012, pStd(0xe8e2cf, 0.9), 0, 0.22, 0.215);
  bx(g, 0.6, 0.03, 0.42, dark, 0, 0.015, 0);
  mergeStatic(g);
  return g;
}

/** Timber pallet with three runners, top boards and gaps. */
export function createPalletModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = pStd(0xa88a62, 0.92), dark = pStd(0x8a6f4c, 0.92);
  for (const sz of [-0.46, 0, 0.46]) bx(g, 1.16, 0.09, 0.1, dark, 0, 0.045, sz);
  for (let i = 0; i < 6; i++) bx(g, 0.16, 0.03, 1.0, wood, -0.485 + i * 0.194, 0.105, 0);
  for (let i = 0; i < 3; i++) bx(g, 1.16, 0.025, 0.14, dark, 0, 0.012, -0.4 + i * 0.4);
  mergeStatic(g);
  return g;
}

/** Mixed stack of wooden crates and a tarp-covered bundle on a pallet. */
export function createCrateStackModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = pStd(0x8a6a45, 0.92), woodD = pStd(0x6d5236, 0.92), woodL = pStd(0xa8855c, 0.9), tarp = pStd(0x3a4f5a, 0.95);
  const crate = (x: number, y: number, z: number, s: number, mats: THREE.Material[]): void => {
    bx(g, s, s * 0.8, s, mats[0], x, y + s * 0.4, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.06, s * 0.8, 0.06, mats[1], x + sx * (s / 2 - 0.03), y + s * 0.4, z + sz * (s / 2 - 0.03));
    for (const yy of [0.05, 0.72]) bx(g, s, 0.06, s + 0.02, mats[1], x, y + s * 0.8 * yy, z);
  };
  crate(0, 0, 0, 0.85, [wood, woodD]);
  crate(0.9, 0, 0.05, 0.7, [woodL, woodD]);
  crate(0.15, 0.68, -0.03, 0.62, [wood, woodD]);
  bx(g, 0.6, 0.5, 0.55, tarp, -0.8, 0.25, 0.05, 0, 0.2, 0);
  sp(g, 0.3, tarp, -0.8, 0.52, 0.05, 1.1, 0.5, 1);
  bx(g, 0.66, 0.03, 0.03, pStd(0x1b1d20, 0.8), -0.8, 0.43, 0.05, 0, 0.2, 0);
  mergeStatic(g);
  return g;
}

/** Wall or roof air-conditioning unit with a fan grille, fins and a drip tray. */
export function createAcUnitModel(roof = false): THREE.Group {
  const g = new THREE.Group();
  const shell = pStd(0xb9bdc0, 0.5, 0.35), dark = pStd(0x2a2e33, 0.7, 0.25), gr = pStd(0x6d757d, 0.5, 0.5);
  bx(g, 0.9, 0.62, 0.36, shell, 0, 0.31, 0);
  bx(g, 0.94, 0.05, 0.4, dark, 0, 0.03, 0);
  cy(g, 0.24, 0.24, 0.03, 18, dark, -0.14, 0.32, 0.185, Math.PI / 2, 0, 0);
  for (let i = 0; i < 5; i++) tor(g, 0.05 + i * 0.04, 0.008, gr, -0.14, 0.32, 0.205, 0, 0, 0);
  cy(g, 0.035, 0.035, 0.03, 10, gr, -0.14, 0.32, 0.215, Math.PI / 2, 0, 0);
  for (let i = 0; i < 6; i++) bx(g, 0.012, 0.5, 0.02, gr, 0.16 + i * 0.038, 0.33, 0.185);
  bx(g, 0.9, 0.05, 0.02, gr, 0, 0.58, 0.185);
  bx(g, 0.7, 0.05, 0.3, dark, 0, -0.02, 0.02);
  if (roof) { for (const sx of [-0.34, 0.34]) bx(g, 0.08, 0.1, 0.3, dark, sx, -0.06, 0.02); }
  mergeStatic(g);
  return g;
}

/** Timber utility pole with two crossarms, insulators, a transformer and a foot step. */
export function createUtilityPoleModel(height = 8.5): THREE.Group {
  const g = new THREE.Group();
  const wood = pStd(0x5c4630, 0.94), woodL = pStd(0x6d543a, 0.94), steel = pStd(0x6d757d, 0.45, 0.6), insul = pStd(0x9aa8b0, 0.3, 0.2), dark = pStd(0x1b1d20, 0.8);
  cy(g, 0.11, 0.17, height, 10, wood, 0, height / 2, 0);
  cy(g, 0.19, 0.19, 0.14, 10, steel, 0, 0.07, 0);
  for (const [yy, wdt] of [[height - 0.55, 2.2], [height - 1.25, 1.7]] as [number, number][]) {
    bx(g, wdt, 0.11, 0.12, woodL, 0, yy, 0.09);
    for (const sx of [-1, -0.5, 0, 0.5, 1]) if (Math.abs(sx) < 0.99 || wdt > 2) { cy(g, 0.035, 0.045, 0.12, 8, insul, sx * (wdt / 2 - 0.14), yy + 0.12, 0.09); cy(g, 0.055, 0.055, 0.03, 8, insul, sx * (wdt / 2 - 0.14), yy + 0.19, 0.09); }
    bx(g, 0.05, 0.3, 0.05, steel, 0.3, yy - 0.16, 0.09, 0, 0, 0.6); bx(g, 0.05, 0.3, 0.05, steel, -0.3, yy - 0.16, 0.09, 0, 0, -0.6);
  }
  for (let i = 0; i < 6; i++) bx(g, 0.03, 0.05, 0.28, steel, (i % 2 ? 1 : -1) * 0.14, 1.6 + i * 0.42, 0);
  // transformer can with cooling fins and a fuse cutout
  cy(g, 0.24, 0.24, 0.62, 14, pStd(0x707880, 0.5, 0.5), 0.36, height - 2.2, 0);
  for (let i = 0; i < 5; i++) cy(g, 0.27, 0.27, 0.025, 14, steel, 0.36, height - 2.42 + i * 0.11, 0);
  cy(g, 0.06, 0.07, 0.14, 8, pStd(0xd6d2c4, 0.4, 0.15), 0.36, height - 1.82, 0);
  bx(g, 0.1, 0.34, 0.06, steel, 0.3, height - 2.55, 0);
  cy(g, 0.05, 0.05, 0.18, 8, pStd(0xe3ded0, 0.5, 0.2), 0.52, height - 1.94, 0.04, 0, 0, -0.23);
  bx(g, 0.36, 0.05, 0.05, dark, 0.36, height - 2.53, 0);
  cy(g, 0.045, 0.035, 0.3, 8, insul, -0.4, height - 2.5, 0);
  mergeStatic(g);
  return g;
}

const signMatCache = new Map<string, THREE.MeshStandardMaterial>();
/** Street sign on a steel post: sign plate with painted lettering, a finial and post cap. */
export function createStreetSignModel(text = 'MAIN ST', sub = '', bg = '#1b5a3a', fg = '#f2f2ea', height = 2.5, color = 0x4a5560): THREE.Group {
  const g = new THREE.Group();
  const metal = pStd(color, 0.45, 0.6), steel = pStd(0x9aa1a8, 0.4, 0.7);
  cy(g, 0.035, 0.045, height, 8, metal, 0, height / 2, 0);
  cy(g, 0.07, 0.09, 0.06, 10, pStd(0x6d757d, 0.5, 0.5), 0, 0.03, 0);
  sp(g, 0.055, steel, 0, height + 0.03, 0);
  const tex = signPlateTexture(text, { bg, fg, sub, w: 384, h: 120 });
  const key = tex.uuid;
  let mat = signMatCache.get(key);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.25 }); signMatCache.set(key, mat); }
  bx(g, 0.78, 0.26, 0.025, pStd(0xd6d8da, 0.5, 0.3), 0, height - 0.28, 0.045);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.24), mat); plate.position.set(0, height - 0.28, 0.06); g.add(plate);
  bx(g, 0.1, 0.05, 0.06, steel, 0, height - 0.28, 0.035);
  mergeStatic(g, (m) => m.material === mat);
  return g;
}

/** Concrete jersey barrier with a chamfered base and yellow reflector strip. */
export function createBarricadeModel(stripes = true): THREE.Group {
  const g = new THREE.Group();
  const concrete = pStd(0x9a968c, 0.95), concreteD = pStd(0x827e75, 0.95);
  bx(g, 2.0, 0.28, 0.62, concreteD, 0, 0.14, 0);
  bx(g, 2.0, 0.42, 0.4, concrete, 0, 0.46, 0);
  bx(g, 1.94, 0.32, 0.22, concrete, 0, 0.8, 0, 0, 0, 0);
  bx(g, 1.86, 0.06, 0.16, concreteD, 0, 0.98, 0);
  for (const sx of [-1, 1]) bx(g, 0.02, 0.3, 0.4, concreteD, sx * 0.86, 0.5, 0);
  if (stripes) for (let i = 0; i < 4; i++) bx(g, 0.3, 0.12, 0.02, pStd(0xd9b021, 0.55, 0.1), -0.66 + i * 0.44, 0.68, 0.115);
  mergeStatic(g);
  return g;
}

/** Steel bollard with a reflective collar and rounded cap. */
export function createBollardModel(color = 0x3a4148): THREE.Group {
  const g = new THREE.Group();
  const steel = pStd(color, 0.5, 0.55), band = pStd(0xd9b021, 0.5, 0.15);
  cy(g, 0.09, 0.1, 0.9, 12, steel, 0, 0.45, 0);
  cy(g, 0.11, 0.11, 0.05, 12, pStd(0x2a2e33, 0.6, 0.4), 0, 0.025, 0);
  cy(g, 0.095, 0.095, 0.08, 12, band, 0, 0.74, 0);
  sp(g, 0.09, steel, 0, 0.9, 0, 1, 0.6, 1);
  mergeStatic(g);
  return g;
}

/** Coin parking meter on a short post with a display and dome head. */
export function createParkingMeterModel(): THREE.Group {
  const g = new THREE.Group();
  const steel = pStd(0x6d757d, 0.45, 0.55), dark = pStd(0x262b30, 0.5, 0.4), red = pStd(0xb8322a, 0.5, 0.25);
  cy(g, 0.045, 0.06, 1.1, 8, steel, 0, 0.55, 0);
  cy(g, 0.12, 0.14, 0.06, 12, dark, 0, 0.03, 0);
  bx(g, 0.2, 0.3, 0.16, dark, 0, 1.24, 0);
  sp(g, 0.115, dark, 0, 1.42, 0, 1, 0.72, 0.85);
  bx(g, 0.13, 0.07, 0.02, pStd(0x9fe0c0, 0.3, 0.1, { emissive: 0x3aa86a, emissiveIntensity: 0.7 }), 0, 1.3, 0.085);
  bx(g, 0.05, 0.04, 0.02, red, 0, 1.2, 0.085);
  cy(g, 0.02, 0.02, 0.02, 8, steel, 0.06, 1.18, 0.085, Math.PI / 2, 0, 0);
  mergeStatic(g);
  return g;
}

/** Curbside collection mailbox on four legs with a rounded top and a front slot. */
export function createMailboxModel(color = 0x2f4a6b): THREE.Group {
  const g = new THREE.Group();
  const paint = pStd(color, 0.55, 0.35), dark = pStd(0x1b1d20, 0.6, 0.3), white = pStd(0xe8e4dc, 0.7);
  bx(g, 0.56, 0.62, 0.5, paint, 0, 0.86, 0);
  cy(g, 0.28, 0.28, 0.5, 14, paint, 0, 1.17, 0, Math.PI / 2, 0, 0);
  bx(g, 0.42, 0.06, 0.03, dark, 0, 1.1, 0.255);
  bx(g, 0.3, 0.2, 0.02, dark, 0, 0.86, 0.255);
  bx(g, 0.2, 0.1, 0.012, white, 0, 0.76, 0.26);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.06, 0.56, 0.06, dark, sx * 0.22, 0.28, sz * 0.18);
  bx(g, 0.5, 0.05, 0.42, dark, 0, 0.05, 0);
  mergeStatic(g);
  return g;
}

/** Small dome tent for a homeless camp, with a ridge pole, door flap and guy lines. */
export function createTentModel(color = 0x4a5a3a): THREE.Group {
  const g = new THREE.Group();
  const cloth = pStd(color, 0.95), clothD = pStd(new THREE.Color(color).multiplyScalar(0.75).getHex(), 0.95), pole = pStd(0x9aa1a8, 0.4, 0.65), dark = pStd(0x1b1d20, 0.85);
  bx(g, 2.0, 0.03, 1.5, clothD, 0, 0.02, 0);
  // two curved hoops as faceted arcs
  for (const sz of [-0.66, 0, 0.66]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 6, 12, Math.PI), pole);
    arc.rotation.y = Math.PI / 2; arc.position.set(0, 0.05, sz); arc.castShadow = true; g.add(arc);
  }
  const body = sp(g, 0.9, cloth, 0, 0.06, 0, 1.1, 0.72, 0.84); body.scale.set(1.12, 0.78, 0.86);
  for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.85), pStd(new THREE.Color(color).multiplyScalar(0.9).getHex(), 0.95, 0, { side: THREE.DoubleSide })); side.position.set(sx * 0.86, 0.42, 0); side.rotation.y = sx * -0.55; side.rotation.z = sx * 0.5; side.castShadow = true; g.add(side); }
  bx(g, 0.5, 0.62, 0.03, dark, 0, 0.34, 0.85, -0.3, 0, 0);
  bx(g, 0.02, 0.5, 0.02, clothD, 0.22, 0.34, 0.87, -0.3, 0, 0);
  for (const [sx, sz] of [[-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]] as [number, number][]) {
    cy(g, 0.008, 0.008, 0.9, 4, pStd(0xd9b021, 0.7), sx * 1.15, 0.45, sz, 0.3 * sz, 0, sx * -0.35);
  }
  mergeStatic(g);
  return g;
}

/** Timber or steel fence post strung with three strands of barbed wire. */
export function createBarbedWirePostModel(height = 2.6, steel = false): THREE.Group {
  const g = new THREE.Group();
  const post = pStd(steel ? 0x5c646c : 0x5c4630, 0.6, steel ? 0.5 : 0.05), wire = pStd(0x3a3f45, 0.5, 0.6);
  if (steel) { cy(g, 0.03, 0.03, height, 8, post, 0, height / 2, 0); } else { bx(g, 0.1, height, 0.1, post, 0, height / 2, 0); bx(g, 0.09, 0.12, 0.09, pStd(0x4a3826, 0.92), 0, height + 0.04, 0); }
  for (let i = 0; i < 3; i++) {
    const yy = height - 0.3 - i * 0.32;
    bx(g, 0.95, 0.012, 0.012, wire, 0, yy, 0);
    for (const sx of [-0.34, -0.12, 0.12, 0.34]) { bx(g, 0.06, 0.06, 0.014, wire, sx, yy, 0, 0, 0, 0.5); bx(g, 0.06, 0.06, 0.014, wire, sx, yy, 0, 0, 0, -0.5); }
  }
  if (!steel) { bx(g, 0.16, 0.16, 0.16, pStd(0x6d747b, 0.5, 0.5), 0, 0.08, 0); }
  mergeStatic(g);
  return g;
}

/** Small security or gate booth: glazed box with a counter, roof overhang, door and a lit sign. */
export function createGuardBoothModel(color = 0x4a5a52, label = 'SECURITY'): THREE.Group {
  const g = new THREE.Group();
  const wall = pStd(color, 0.6, 0.25), trim = pStd(0xd6d4cd, 0.55, 0.3), dark = pStd(0x1b1d20, 0.6, 0.3), glass = pStd(0x7fa8c0, 0.08, 0.3, { emissive: 0x9fc4d8, emissiveIntensity: 0.32, transparent: true, opacity: 0.55 });
  bx(g, 2.2, 0.3, 2.0, pStd(0x7d7a72, 0.95), 0, 0.15, 0);
  bx(g, 2.0, 0.95, 1.8, wall, 0, 0.78, 0);
  for (const sx of [-0.94, 0.94]) { bx(g, 0.12, 2.1, 0.12, wall, sx, 1.32, 0.84); bx(g, 0.12, 2.1, 0.12, wall, sx, 1.32, -0.84); }
  bx(g, 1.7, 0.06, 0.08, trim, 0, 0.9, 0.86); bx(g, 1.7, 0.06, 0.08, trim, 0, 1.3, 0.86);
  for (const sx of [-0.94, 0.94]) { bx(g, 0.08, 1.9, 0.06, trim, sx * 0.88, 1.42, 0); bx(g, 0.07, 1.9, 0.07, wall, sx, 1.42, 0); }
  bx(g, 1.76, 0.07, 0.07, trim, 0, 2.36, 0.86);
  bx(g, 1.74, 1.38, 0.03, glass, 0, 1.72, 0.85);
  for (const sz of [-0.5, 0.5]) { bx(g, 0.03, 1.38, 0.82, glass, -0.94, 1.72, sz); bx(g, 0.03, 1.38, 0.82, glass, 0.94, 1.72, sz); }
  bx(g, 1.8, 0.06, 0.04, trim, 0, 1.72, 0.86); bx(g, 0.05, 1.38, 0.04, trim, 0, 1.72, 0.87);
  bx(g, 2.5, 0.14, 2.3, dark, 0, 2.47, 0);
  bx(g, 2.3, 0.1, 2.1, trim, 0, 2.56, 0);
  // interior counter and chair silhouette
  bx(g, 1.6, 0.07, 0.5, pStd(0x8a6a45, 0.85), 0, 1.08, 0.42);
  bx(g, 0.44, 0.42, 0.42, pStd(0x2a3038, 0.8), 0, 1.36, -0.25); bx(g, 0.44, 0.46, 0.06, pStd(0x2a3038, 0.8), 0, 1.72, -0.48);
  // door on the back wall
  bx(g, 0.86, 1.95, 0.05, pStd(0x3a5a78, 0.55, 0.3), 0, 1.28, -0.905);
  sp(g, 0.035, pStd(0xd9b021, 0.4, 0.5), 0.3, 1.25, -0.94);
  // sign box above the glazing
  const tex = signPlateTexture(label, { bg: '#14202c', fg: '#e8c25a', w: 384, h: 96 });
  let mat = signMatCache.get(tex.uuid);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }); signMatCache.set(tex.uuid, mat); }
  bx(g, 1.5, 0.36, 0.05, dark, 0, 2.18, 0.86);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.32), mat); sign.position.set(0, 2.18, 0.89); g.add(sign);
  mergeStatic(g, (m) => m.material === mat);
  return g;
}

// @@PROPS-END@@
