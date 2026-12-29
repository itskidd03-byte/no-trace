// Uniform gear for GLB people: the library people wear ordinary clothes, so the uniform styles get extra pieces
// (cap, vest, badge, coat...) from the game. Each piece is parented to the bone it should move with.
import * as THREE from 'three';

// ── Uniform gear for GLB people ─────────────────────────────────────────
// The library people wear ordinary clothes, so the uniform styles get extra pieces (cap, vest, badge, coat...) from
// the game. Each piece is sized from the model height and the skeleton joint positions, then parented to the bone it
// should move with (head, chest, hips), so it follows every animation. Geometry and materials are shared by all people.
export type GearPiece = 'cap' | 'helmet' | 'nurseCap' | 'badge' | 'belt' | 'radio' | 'glasses' | 'vestTac' | 'vestHiVis' | 'coat' | 'robe' | 'steth' | 'idCard';
export const STYLE_GEAR: Partial<Record<string, { pieces: GearPiece[]; main: number; trim: number }>> = {
  officer: { pieces: ['cap', 'badge', 'belt', 'radio'], main: 0x18243a, trim: 0x2b3a52 },
  guard: { pieces: ['cap', 'badge', 'belt', 'radio'], main: 0x18243a, trim: 0x2b3a52 },
  corrections: { pieces: ['cap', 'badge', 'belt', 'radio'], main: 0x3c4654, trim: 0x8e99a6 },
  fbi: { pieces: ['glasses', 'badge', 'belt', 'radio'], main: 0x161a21, trim: 0x8c1f2a },
  swat: { pieces: ['helmet', 'vestTac', 'belt', 'radio'], main: 0x1b222c, trim: 0x303b49 },
  doctor: { pieces: ['coat', 'steth', 'idCard'], main: 0xe4e4de, trim: 0x84a9c4 },
  nurse: { pieces: ['nurseCap', 'idCard', 'steth'], main: 0xf2f3f0, trim: 0x2f8c98 },
  paramedic: { pieces: ['vestHiVis', 'cap'], main: 0xd9e33c, trim: 0x1d3a5c },
  judge: { pieces: ['robe'], main: 0x14151a, trim: 0xe8e6df },
  lawyer: { pieces: [], main: 0, trim: 0 },
};

const gearMats = new Map<string, THREE.MeshStandardMaterial>();
function gearMat(color: number, rough = 0.7, metal = 0.1, doubleSide = false): THREE.MeshStandardMaterial {
  const key = `${color}:${rough}:${metal}:${doubleSide ? 1 : 0}`;
  let m = gearMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide });
    m.name = 'glb-gear';
    gearMats.set(key, m);
  }
  return m;
}

const gearGeos = new Map<string, THREE.BufferGeometry>();
function gearGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = gearGeos.get(key);
  if (!g) { g = make(); gearGeos.set(key, g); }
  return g;
}

export function addUniformGear(style: string, model: THREE.Group, allBox: THREE.Box3): void {
  const cfg = STYLE_GEAR[style];
  if (!cfg || !cfg.pieces.length) return;
  model.updateMatrixWorld(true);
  const joint = (name: string): THREE.Vector3 | null => {
    const b = model.getObjectByName(name);
    return b ? b.getWorldPosition(new THREE.Vector3()) : null;
  };
  const hip = joint('Quadril'), chest = joint('Peito'), neck = joint('Pescoco'), head = joint('Cabeca');
  if (!hip || !chest || !neck || !head) return;
  // Everything below is in the model's own units (the caller sets model.scale afterwards, which scales the gear too):
  // u = 1.0 for a 1.75 m person, so the pieces stay proportional to the person they sit on.
  const u = allBox.max.y / 1.75;
  const top = allBox.max.y;
  const hcY = top - 0.135 * u;          // head centre height
  const toeZ = head.z;                  // head joint sits on the body centre line
  const black = gearMat(0x0e1116, 0.55, 0.2), dark = gearMat(0x14161a, 0.7, 0.1);
  const gold = gearMat(0xd8b03a, 0.35, 0.8), silver = gearMat(0xc9cdd2, 0.4, 0.6);
  const main = gearMat(cfg.main, style === 'swat' ? 0.5 : 0.75, style === 'swat' ? 0.3 : 0.05);
  const trim = gearMat(cfg.trim, 0.6, 0.1);
  const attach = (boneName: string, obj: THREE.Object3D): void => {
    const b = model.getObjectByName(boneName);
    if (!b) return;
    const o = obj as THREE.Mesh;
    o.castShadow = true; o.receiveShadow = false;
    o.updateMatrix();
    obj.matrix.premultiply(new THREE.Matrix4().copy(b.matrixWorld).invert());
    obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
    b.add(obj);
  };
  const piece = (geoKey: string, makeGeo: () => THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Mesh => {
    const m = new THREE.Mesh(gearGeo(geoKey, makeGeo), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    return m;
  };
  const boxG = (key: string, w: number, h: number, d: number): THREE.BufferGeometry => gearGeo(key, () => new THREE.BoxGeometry(w, h, d));
  const has = (p: GearPiece): boolean => cfg.pieces.includes(p);

  if (has('cap')) {
    const crown = piece(`cap-crown:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.112 * u, 0.128 * u, 0.09 * u, 16), main, head.x, top - 0.025 * u, toeZ + 0.012 * u);
    const band = piece(`cap-band:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.129 * u, 0.129 * u, 0.028 * u, 16), black, head.x, top - 0.075 * u, toeZ + 0.012 * u);
    const visor = piece(`cap-visor:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.21 * u, 0.022 * u, 0.13 * u), gearMat(0x0d1117, 0.45, 0.15), head.x, top - 0.082 * u, toeZ + 0.125 * u, 0.22, 0, 0);
    // Badge on the front of the crown for officers (gold shield plate).
    const capBadge = has('badge') ? piece(`cap-badge:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.04 * u, 0.035 * u, 0.012 * u), gold, head.x, top - 0.022 * u, toeZ + 0.123 * u) : null;
    attach('Cabeca', crown); attach('Cabeca', band); attach('Cabeca', visor); if (capBadge) attach('Cabeca', capBadge);
  }
  if (has('helmet')) {
    const dome = piece(`helmet-dome:${u.toFixed(3)}`, () => new THREE.SphereGeometry(0.142 * u, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), main, head.x, top - 0.125 * u, toeZ);
    const rim = piece(`helmet-rim:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.146 * u, 0.15 * u, 0.035 * u, 16, 1, true), trim, head.x, top - 0.118 * u, toeZ);
    attach('Cabeca', dome); attach('Cabeca', rim);
  }
  if (has('nurseCap')) {
    const cap = piece(`ncap:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.17 * u, 0.05 * u, 0.115 * u), main, head.x, top + 0.008 * u, toeZ);
    const cross = piece(`ncap-cross:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.036 * u, 0.036 * u, 0.008 * u), trim, head.x, top + 0.01 * u, toeZ + 0.06 * u);
    attach('Cabeca', cap); attach('Cabeca', cross);
  }
  if (has('glasses')) {
    const lens = piece(`glasses:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.175 * u, 0.036 * u, 0.022 * u), gearMat(0x0a0b0e, 0.15, 0.4), head.x, hcY + 0.022 * u, toeZ + 0.108 * u);
    attach('Cabeca', lens);
  }
  if (has('badge')) {
    const badge = piece(`badge:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.046 * u, 0.06 * u, 0.012 * u), gold, chest.x + 0.105 * u, chest.y + 0.165 * u, chest.z + 0.142 * u);
    attach('Peito', badge);
  }
  if (has('belt')) {
    const ring = piece(`belt-ring:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.195 * u, 0.2 * u, 0.058 * u, 16, 1, true), gearMat(0x121418, 0.6, 0.2, true), hip.x, hip.y + 0.025 * u, hip.z, 0, 0, 0, 1, 1, 0.68);
    const buckle = piece(`belt-buckle:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.055 * u, 0.05 * u, 0.022 * u), silver, hip.x, hip.y + 0.025 * u, hip.z + 0.137 * u);
    attach('Quadril', ring); attach('Quadril', buckle);
  }
  if (has('radio')) {
    const body = piece(`radio:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.036 * u, 0.078 * u, 0.024 * u), black, chest.x - 0.1 * u, chest.y + 0.225 * u, chest.z + 0.135 * u);
    const ant = piece(`radio-ant:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.006 * u, 0.006 * u, 0.065 * u, 6), black, chest.x - 0.1 * u, chest.y + 0.285 * u, chest.z + 0.135 * u);
    attach('Peito', body); attach('Peito', ant);
  }
  if (has('vestTac')) {
    const vest = piece(`vest:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.44 * u, 0.42 * u, 0.33 * u), main, chest.x, chest.y + 0.07 * u, chest.z);
    const p1 = piece(`pouch:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.095 * u, 0.12 * u, 0.05 * u), trim, chest.x - 0.125 * u, chest.y + 0.02 * u, chest.z + 0.175 * u);
    const p2 = piece(`pouch:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.095 * u, 0.12 * u, 0.05 * u), trim, chest.x, chest.y + 0.02 * u, chest.z + 0.175 * u);
    const p3 = piece(`pouch:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.095 * u, 0.12 * u, 0.05 * u), trim, chest.x + 0.125 * u, chest.y + 0.02 * u, chest.z + 0.175 * u);
    const tag = piece(`tac-tag:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.11 * u, 0.05 * u, 0.014 * u), silver, chest.x - 0.11 * u, chest.y + 0.2 * u, chest.z + 0.17 * u);
    attach('Peito', vest); attach('Peito', p1); attach('Peito', p2); attach('Peito', p3); attach('Peito', tag);
  }
  if (has('vestHiVis')) {
    const vest = piece(`hivis:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.44 * u, 0.42 * u, 0.33 * u), main, chest.x, chest.y + 0.07 * u, chest.z);
    const s1 = piece(`hivis-stripe-a:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.445 * u, 0.05 * u, 0.335 * u), silver, chest.x, chest.y + 0.0 * u, chest.z);
    const s2 = piece(`hivis-stripe-b:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.445 * u, 0.05 * u, 0.335 * u), silver, chest.x, chest.y + 0.12 * u, chest.z);
    attach('Peito', vest); attach('Peito', s1); attach('Peito', s2);
  }
  if (has('coat') || has('robe')) {
    // A knee-length coat (doctor) or robe (judge): one closed shell from the shoulders to just above the knees,
    // hanging from the chest bone. The lapel strip on the front gives the open-coat line.
    const coatTop = neck.y - 0.045 * u, coatBot = hip.y - 0.42 * u;
    const ch = coatTop - coatBot, cy = (coatTop + coatBot) / 2;
    const cw = (has('robe') ? 0.5 : 0.45) * u, cd = (has('robe') ? 0.36 : 0.34) * u;
    attach('Peito', piece(`coat:${u.toFixed(3)}:${ch.toFixed(3)}:${cw.toFixed(3)}`, () => new THREE.BoxGeometry(cw, ch, cd), main, chest.x, cy, chest.z));
    if (has('robe')) {
      attach('Peito', piece(`robe-tab:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.075 * u, 0.06 * u, 0.02 * u), trim, chest.x, neck.y - 0.08 * u, chest.z + cd / 2 + 0.006 * u));
    } else {
      // Doctor: a pale shirt collar and a row of buttons down the front so the coat reads as worn open over the chest.
      attach('Peito', piece(`coat-placket:${u.toFixed(3)}:${ch.toFixed(3)}`, () => new THREE.BoxGeometry(0.05 * u, ch * 0.86, 0.012 * u), gearMat(0xcfd2d0, 0.8, 0), chest.x, cy + 0.01 * u, chest.z + cd / 2 + 0.006 * u));
      attach('Peito', piece(`coat-btn:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.028 * u, 0.028 * u, 0.012 * u), silver, chest.x, cy + 0.12 * u, chest.z + cd / 2 + 0.014 * u));
      attach('Peito', piece(`coat-btn2:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.028 * u, 0.028 * u, 0.012 * u), silver, chest.x, cy - 0.06 * u, chest.z + cd / 2 + 0.014 * u));
    }
  }
  if (has('steth')) {
    attach('Pescoco', piece(`steth-ring:${u.toFixed(3)}`, () => new THREE.TorusGeometry(0.105 * u, 0.014 * u, 6, 18), gearMat(0x23272c, 0.5, 0.2), neck.x, neck.y - 0.005 * u, neck.z, Math.PI / 2, 0, 0));
    attach('Peito', piece(`steth-head:${u.toFixed(3)}`, () => new THREE.CylinderGeometry(0.034 * u, 0.034 * u, 0.022 * u, 12), silver, chest.x + 0.075 * u, chest.y + 0.19 * u, chest.z + 0.15 * u, Math.PI / 2, 0, 0));
  }
  if (has('idCard')) {
    const card = piece(`idcard:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.052 * u, 0.07 * u, 0.01 * u), gearMat(0xf2f2ee, 0.6, 0), chest.x + 0.1 * u, chest.y + 0.12 * u, chest.z + 0.146 * u);
    const strip = piece(`idcard-strip:${u.toFixed(3)}`, () => new THREE.BoxGeometry(0.052 * u, 0.022 * u, 0.006 * u), trim, chest.x + 0.1 * u, chest.y + 0.143 * u, chest.z + 0.152 * u);
    attach('Peito', card); attach('Peito', strip);
  }
}
