import * as THREE from 'three';

// ── Equipment and interactive prop library ────────────────────────────────
// Every entry builds a real low-poly mesh group whose base sits at y = 0 and whose
// size is in metres. Materials are cached by look so repeated builds share them.

export interface EquipmentDef {
  id: string; name: string;
  category: 'weapon' | 'tool' | 'contraband' | 'police' | 'federal' | 'medical' | 'cleaning' | 'security' | 'storage' | 'lighting' | 'accessory';
  build: () => THREE.Group;
}

// Shared palette, cached once.
const cache = new Map<string, THREE.MeshStandardMaterial>();
function M(color: number, rough = 0.7, metal = 0.2, emissive = 0, ei = 0, transparent = false, opacity = 1): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}|${emissive}|${ei}|${transparent ? 1 : 0}|${opacity}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, transparent, opacity });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    cache.set(key, m);
  }
  return m;
}
const C = {
  steel: M(0x9aa1a8, 0.4, 0.75), darkSteel: M(0x3a3f45, 0.45, 0.7), gunmetal: M(0x23272c, 0.38, 0.78),
  black: M(0x15161a, 0.82, 0.12), polymer: M(0x1d2024, 0.72, 0.08), rubber: M(0x1a1b1e, 0.96, 0.0),
  leather: M(0x3b2a1e, 0.9, 0.02), tan: M(0x8a6a45, 0.9, 0.02), cloth: M(0xb3a88e, 0.97, 0.0),
  navy: M(0x1d2c44, 0.9, 0.02), blue: M(0x2d5578, 0.72, 0.05), red: M(0xa5322b, 0.6, 0.15), white: M(0xe3e0d8, 0.6, 0.02),
  green: M(0x3f6b45, 0.85, 0.02), yellow: M(0xd9b021, 0.55, 0.15), orange: M(0xd2691e, 0.7, 0.05),
  brass: M(0xc2a04c, 0.35, 0.85), copper: M(0xb06a3a, 0.45, 0.75), wood: M(0x6a4b31, 0.88, 0.03),
  woodDark: M(0x3f2c1d, 0.9, 0.03), glass: M(0xa9cbdb, 0.08, 0.2), mirror: M(0xb7cfdc, 0.05, 0.65),
  paper: M(0xd8d2c0, 0.95, 0.0), greenGlow: M(0x63c8ff, 0.3, 0.2, 0x3aa8ff, 2.0), redGlow: M(0xff3b2f, 0.4, 0.1, 0xff2a1a, 2.2),
  amberGlow: M(0xffb347, 0.4, 0.1, 0xff9a1f, 1.8), lime: M(0x9be36a, 0.5, 0.1, 0x6fd13a, 1.4),
  screen: M(0x1b2c38, 0.25, 0.1, 0x2f7fa8, 0.9), monitor: M(0x0f1318, 0.35, 0.2),
};

function bx(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; g.add(mesh); return mesh;
}
function cy(g: THREE.Group, rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; g.add(mesh); return mesh;
}
function sph(g: THREE.Group, r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; g.add(mesh); return mesh;
}
function tor(g: THREE.Group, r: number, t: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 14), mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; g.add(mesh); return mesh;
}

export const EQUIPMENT: EquipmentDef[] = [];
function def(id: string, name: string, category: EquipmentDef['category'], build: () => THREE.Group): void {
  EQUIPMENT.push({ id, name, category, build });
}

// ── Accessories, police gear and hand tools ─────────────────────────────────
const LEATHER_BELT = (): THREE.Group => {
  const g = new THREE.Group();
  tor(g, 0.2, 0.028, C.leather, 0, 0.5, 0, Math.PI / 2, 0, 0);
  bx(g, 0.06, 0.05, 0.02, C.brass, 0, 0.5, 0.215);
  bx(g, 0.11, 0.16, 0.06, C.leather, 0.19, 0.44, 0.03);
  bx(g, 0.045, 0.05, 0.045, C.black, 0.19, 0.55, 0.03);
  bx(g, 0.12, 0.11, 0.05, C.polymer, -0.17, 0.45, 0.06);
  bx(g, 0.06, 0.09, 0.04, C.black, -0.1, 0.46, -0.17);
  cy(g, 0.018, 0.018, 0.16, C.darkSteel, 0.1, 0.4, -0.18, 0, 0, 0.2);
  return g;
};
def('duty_belt', 'Duty Belt', 'police', LEATHER_BELT);
def('holster', 'Duty Holster', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.07, 0.2, 0.035, C.leather, 0, 0.1, 0);
  bx(g, 0.05, 0.06, 0.05, C.leather, 0, 0.21, 0.005);
  bx(g, 0.03, 0.12, 0.055, C.gunmetal, 0, 0.13, 0.012);
  bx(g, 0.024, 0.05, 0.04, C.black, 0, 0.235, 0.0, 0.25, 0, 0);
  tor(g, 0.011, 0.004, C.brass, 0, 0.19, 0.03, 0, 0, 0);
  return g;
});
def('badge', 'Police Badge', 'police', () => {
  const g = new THREE.Group();
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.008, 7), C.brass); shield.rotation.x = Math.PI / 2; shield.position.set(0, 0.09, 0); shield.castShadow = true; g.add(shield);
  cy(g, 0.03, 0.03, 0.012, C.steel, 0, 0.09, 0.0, Math.PI / 2, 0, 0);
  bx(g, 0.03, 0.008, 0.004, C.brass, 0, 0.105, 0.006);
  bx(g, 0.045, 0.008, 0.004, C.brass, 0, 0.085, 0.006);
  bx(g, 0.05, 0.035, 0.05, C.black, 0, 0.02, -0.02);
  return g;
});
def('police_radio', 'Police Radio', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.065, 0.14, 0.035, C.polymer, 0, 0.09, 0);
  bx(g, 0.05, 0.045, 0.037, C.black, 0, 0.125, 0);
  bx(g, 0.034, 0.022, 0.04, C.screen, 0, 0.075, 0.002);
  for (let i = 0; i < 4; i++) bx(g, 0.036, 0.006, 0.038, C.darkSteel, 0, 0.052 - i * 0.011, 0);
  cy(g, 0.008, 0.008, 0.13, C.black, 0.02, 0.21, 0, 0, 0, 0);
  cy(g, 0.011, 0.011, 0.02, C.darkSteel, 0.02, 0.28, 0);
  cy(g, 0.012, 0.012, 0.018, C.amberGlow, -0.018, 0.172, 0);
  bx(g, 0.03, 0.045, 0.02, C.black, 0, 0.09, -0.026);
  return g;
});
def('earpiece', 'Radio Earpiece', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.03, 0.045, 0.035, C.black, 0, 0.07, 0);
  cy(g, 0.012, 0.012, 0.018, C.polymer, 0, 0.1, 0);
  tor(g, 0.028, 0.006, C.darkSteel, 0, 0.06, 0.035, 0.5, 0, 0);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 6), C.black); wire.position.set(0.02, -0.09, -0.03); wire.rotation.set(0.3, 0, 0.2); g.add(wire);
  return g;
});
def('handcuffs', 'Steel Handcuffs', 'police', () => {
  const g = new THREE.Group();
  for (const sx of [-0.055, 0.055]) {
    tor(g, 0.045, 0.011, C.steel, sx, 0.05, 0, Math.PI / 2, 0, 0);
    tor(g, 0.041, 0.007, C.darkSteel, sx, 0.05, 0, Math.PI / 2, 0, 0);
    bx(g, 0.04, 0.03, 0.02, C.darkSteel, sx, 0.1, 0);
    cy(g, 0.008, 0.008, 0.014, C.brass, sx, 0.1, 0.025, Math.PI / 2, 0, 0);
  }
  for (let i = 0; i < 5; i++) tor(g, 0.011, 0.004, C.steel, -0.03 + i * 0.015, 0.028 - Math.sin(i / 4 * Math.PI) * 0.012, 0, 0, Math.PI / 2, 0);
  return g;
});
def('key_ring', 'Key Ring', 'accessory', () => {
  const g = new THREE.Group();
  tor(g, 0.045, 0.006, C.steel, 0, 0.06, 0, Math.PI / 2, 0, 0);
  const keys = [[-0.03, 0.5, C.brass], [0.0, 0.1, C.steel], [0.035, -0.3, C.brass]];
  keys.forEach(([x, rot, m], i) => {
    const k = new THREE.Group(); k.position.set(x as number, 0.02, 0.01 + i * 0.008); k.rotation.z = rot as number;
    bx(k, 0.018, 0.075, 0.006, m as THREE.Material, 0, -0.035, 0);
    bx(k, 0.012, 0.02, 0.007, m as THREE.Material, 0.012, -0.06, 0);
    bx(k, 0.012, 0.012, 0.007, m as THREE.Material, 0.012, -0.042, 0);
    g.add(k);
  });
  bx(g, 0.05, 0.075, 0.022, C.black, 0.16, 0.04, 0.02, 0, 0, 0.5);
  bx(g, 0.03, 0.018, 0.024, C.redGlow, 0.16, 0.075, 0.02, 0, 0, 0.5);
  return g;
});
def('flashlight', 'Flashlight', 'tool', () => {
  const g = new THREE.Group();
  cy(g, 0.022, 0.02, 0.22, C.darkSteel, 0, 0, 0.11, Math.PI / 2, 0, 0);
  cy(g, 0.03, 0.024, 0.07, C.polymer, 0, 0, 0.25, Math.PI / 2, 0, 0);
  cy(g, 0.028, 0.028, 0.012, C.amberGlow, 0, 0, 0.288, Math.PI / 2, 0, 0);
  cy(g, 0.025, 0.025, 0.05, C.rubber, 0, 0, 0.02, Math.PI / 2, 0, 0);
  cy(g, 0.024, 0.024, 0.012, C.rubber, 0, 0, 0.06, Math.PI / 2, 0, 0);
  bx(g, 0.014, 0.012, 0.03, C.black, 0, 0.024, 0.12);
  return g;
});
def('cctv_camera', 'CCTV Camera', 'security', () => {
  const g = new THREE.Group();
  bx(g, 0.12, 0.12, 0.34, C.white, 0, 0.36, 0.06, 0.12, 0, 0);
  bx(g, 0.13, 0.03, 0.36, C.darkSteel, 0, 0.43, 0.05, 0.12, 0, 0);
  cy(g, 0.045, 0.05, 0.06, C.black, 0, 0.335, 0.26, Math.PI / 2 + 0.12, 0, 0);
  cy(g, 0.03, 0.03, 0.012, C.glass, 0, 0.335, 0.295, Math.PI / 2 + 0.12, 0, 0);
  cy(g, 0.012, 0.012, 0.012, C.redGlow, 0.045, 0.4, 0.215);
  bx(g, 0.05, 0.2, 0.05, C.darkSteel, 0, 0.52, -0.02, 0.35, 0, 0);
  bx(g, 0.14, 0.035, 0.14, C.darkSteel, 0, 0.62, -0.07);
  for (const sx of [-0.045, 0.045]) for (const sz of [-0.045, 0.045]) cy(g, 0.008, 0.008, 0.016, C.steel, sx, 0.645, -0.07 + sz);
  return g;
});
def('phone', 'Smartphone', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 0.075, 0.155, 0.011, C.black, 0, 0.078, 0);
  bx(g, 0.066, 0.13, 0.004, C.screen, 0, 0.082, 0.007);
  bx(g, 0.02, 0.006, 0.004, C.darkSteel, 0, 0.148, 0.006);
  bx(g, 0.02, 0.006, 0.004, C.darkSteel, 0, 0.01, 0.006);
  bx(g, 0.022, 0.022, 0.008, C.monitor, 0.045, 0.12, -0.004);
  bx(g, 0.022, 0.022, 0.008, C.monitor, 0.045, 0.09, -0.004);
  return g;
});
def('burner_phone', 'Burner Phone', 'contraband', () => {
  const g = new THREE.Group();
  bx(g, 0.05, 0.12, 0.02, C.polymer, 0, 0.06, 0);
  bx(g, 0.038, 0.03, 0.004, C.screen, 0, 0.095, 0.012);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) bx(g, 0.01, 0.007, 0.004, C.darkSteel, -0.014 + c * 0.014, 0.07 - r * 0.014, 0.012);
  cy(g, 0.005, 0.005, 0.05, C.black, 0.03, 0.13, -0.005, 0, 0, -0.2);
  bx(g, 0.024, 0.012, 0.02, C.brass, 0, 0.025, 0);
  return g;
});
def('evidence_bag', 'Evidence Bag', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.24, 0.32, 0.07, C.paper, 0, 0.16, 0);
  bx(g, 0.245, 0.06, 0.075, C.amberGlow, 0, 0.3, 0);
  bx(g, 0.15, 0.09, 0.004, C.white, 0, 0.17, 0.038);
  bx(g, 0.12, 0.012, 0.004, C.polymer, 0, 0.19, 0.04);
  bx(g, 0.09, 0.012, 0.004, C.polymer, 0, 0.165, 0.04);
  bx(g, 0.11, 0.012, 0.004, C.polymer, 0, 0.14, 0.04);
  bx(g, 0.2, 0.03, 0.05, C.polymer, 0, 0.325, 0);
  return g;
});
def('first_aid_kit', 'First Aid Kit', 'medical', () => {
  const g = new THREE.Group();
  bx(g, 0.3, 0.22, 0.13, C.white, 0, 0.11, 0);
  bx(g, 0.3, 0.05, 0.13, C.red, 0, 0.2, 0);
  bx(g, 0.03, 0.09, 0.006, C.red, 0, 0.11, 0.066);
  bx(g, 0.09, 0.03, 0.006, C.red, 0, 0.11, 0.066);
  bx(g, 0.03, 0.012, 0.006, C.red, 0, 0.11, -0.066);
  bx(g, 0.09, 0.012, 0.006, C.red, 0, 0.11, -0.066);
  tor(g, 0.04, 0.009, C.polymer, 0, 0.235, 0, 0, 0, 0);
  bx(g, 0.05, 0.03, 0.02, C.black, 0.1, 0.225, 0.03);
  return g;
});
def('medical_bag', 'Medical Bag', 'medical', () => {
  const g = new THREE.Group();
  bx(g, 0.36, 0.24, 0.18, C.red, 0, 0.12, 0);
  bx(g, 0.3, 0.05, 0.14, C.navy, 0, 0.245, 0, 0, 0, 0);
  bx(g, 0.18, 0.12, 0.02, C.navy, 0, 0.12, 0.095);
  bx(g, 0.12, 0.02, 0.02, C.navy, 0, 0.12, -0.095);
  for (const sx of [-0.11, 0.11]) bx(g, 0.03, 0.12, 0.19, C.polymer, sx, 0.12, 0);
  for (const sx of [-0.08, 0.08]) tor(g, 0.035, 0.008, C.polymer, sx, 0.27, 0, 0, Math.PI / 2, 0);
  bx(g, 0.03, 0.08, 0.005, C.white, 0, 0.12, 0.108);
  bx(g, 0.08, 0.03, 0.005, C.white, 0, 0.12, 0.108);
  return g;
});
def('syringe', 'Syringe', 'medical', () => {
  const g = new THREE.Group();
  cy(g, 0.011, 0.011, 0.09, C.glass, 0, 0.015, 0.07, Math.PI / 2, 0, 0);
  cy(g, 0.008, 0.008, 0.05, C.greenGlow, 0, 0.015, 0.07, Math.PI / 2, 0, 0);
  cy(g, 0.013, 0.013, 0.012, C.white, 0, 0.015, 0.118, Math.PI / 2, 0, 0);
  cy(g, 0.004, 0.004, 0.03, C.steel, 0, 0.015, 0.135, Math.PI / 2, 0, 0);
  cy(g, 0.016, 0.016, 0.01, C.white, 0, 0.015, 0.02, Math.PI / 2, 0, 0);
  cy(g, 0.006, 0.006, 0.05, C.polymer, 0, 0.015, 0.0, Math.PI / 2, 0, 0);
  cy(g, 0.018, 0.018, 0.008, C.polymer, 0, 0.015, -0.03, Math.PI / 2, 0, 0);
  return g;
});
def('pill_bottle', 'Pill Bottle', 'medical', () => {
  const g = new THREE.Group();
  cy(g, 0.03, 0.03, 0.085, C.orange, 0, 0.042, 0, 0, 0, 0, 12);
  cy(g, 0.033, 0.033, 0.02, C.white, 0, 0.095, 0, 0, 0, 0, 12);
  bx(g, 0.045, 0.05, 0.004, C.paper, 0, 0.045, 0.03);
  bx(g, 0.03, 0.008, 0.005, C.polymer, 0, 0.05, 0.031);
  bx(g, 0.024, 0.008, 0.005, C.polymer, 0, 0.036, 0.031);
  return g;
});
def('stethoscope', 'Stethoscope', 'medical', () => {
  const g = new THREE.Group();
  tor(g, 0.06, 0.008, C.polymer, 0, 0.03, 0, Math.PI / 2, 0, 0);
  for (const sx of [-0.03, 0.03]) cy(g, 0.007, 0.007, 0.12, C.polymer, sx, 0.07, 0, 0, 0, sx < 0 ? -0.35 : 0.35);
  for (const sx of [-0.06, 0.06]) sph(g, 0.012, C.black, sx, 0.14, 0);
  tor(g, 0.035, 0.007, C.polymer, 0, 0.015, 0.07, 0.3, 0, 0);
  cy(g, 0.024, 0.024, 0.016, C.steel, 0, 0.01, 0.12, Math.PI / 2, 0, 0);
  cy(g, 0.018, 0.018, 0.01, C.darkSteel, 0, 0.01, 0.13, Math.PI / 2, 0, 0);
  return g;
});
// ── Medical furniture and cleaning equipment ────────────────────────────────
def('gurney', 'Hospital Gurney', 'medical', () => {
  const g = new THREE.Group();
  bx(g, 0.78, 0.07, 1.9, C.steel, 0, 0.78, 0);
  bx(g, 0.7, 0.07, 1.3, C.cloth, 0, 0.84, 0.18);
  bx(g, 0.6, 0.09, 0.34, C.white, 0, 0.89, -0.68);
  bx(g, 0.04, 0.5, 0.4, C.steel, 0, 0.55, 0.92);
  for (const sx of [-0.34, 0.34]) for (const sz of [-0.8, 0.8]) {
    cy(g, 0.022, 0.022, 0.62, C.steel, sx, 0.4, sz, 0, 0, 0, 8);
    cy(g, 0.085, 0.085, 0.05, C.polymer, sx, 0.085, sz, 0, 0, Math.PI / 2, 12);
    cy(g, 0.04, 0.04, 0.052, C.darkSteel, sx, 0.085, sz, 0, 0, Math.PI / 2, 10);
  }
  for (const sx of [-0.34, 0.34]) bx(g, 0.04, 0.04, 1.6, C.steel, sx, 0.4, 0);
  bx(g, 0.72, 0.04, 0.04, C.steel, 0, 0.4, 0.8);
  bx(g, 0.72, 0.04, 0.04, C.steel, 0, 0.4, -0.8);
  return g;
});
def('gurney_cover', 'Gurney with Sheet Cover', 'medical', () => {
  const g = new THREE.Group();
  const base = EQUIPMENT.find((e) => e.id === 'gurney')!.build(); g.add(base);
  const sheet = bx(g, 0.8, 0.18, 1.86, C.white, 0, 0.86, 0.02);
  sheet.scale.set(1.0, 1, 0.98);
  bx(g, 0.66, 0.14, 0.36, C.white, 0, 0.97, -0.7);
  bx(g, 0.4, 0.1, 0.2, C.white, 0, 0.99, 0.72, 0.15, 0, 0);
  bx(g, 0.09, 0.012, 0.5, C.polymer, 0.2, 0.955, 0.1, 0, 0.2, 0);
  bx(g, 0.09, 0.012, 0.5, C.polymer, -0.18, 0.955, -0.1, 0, 0.2, 0);
  return g;
});
def('wheelchair', 'Wheelchair', 'medical', () => {
  const g = new THREE.Group();
  bx(g, 0.46, 0.05, 0.44, C.polymer, 0, 0.5, 0);
  bx(g, 0.44, 0.42, 0.05, C.polymer, 0, 0.74, -0.22, -0.12, 0, 0);
  bx(g, 0.44, 0.05, 0.4, C.steel, 0, 0.53, 0.03);
  for (const sx of [-0.25, 0.25]) {
    tor(g, 0.3, 0.03, C.rubber, sx, 0.32, -0.06, 0, Math.PI / 2, 0);
    tor(g, 0.24, 0.012, C.steel, sx, 0.32, -0.06, 0, Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; bx(g, 0.012, 0.46, 0.012, C.steel, sx, 0.32, -0.06, 0, 0, a); }
    cy(g, 0.07, 0.07, 0.04, C.rubber, sx, 0.07, 0.26, 0, 0, Math.PI / 2);
    cy(g, 0.02, 0.02, 0.56, C.steel, sx, 0.6, -0.26, -0.12, 0, 0);
    bx(g, 0.05, 0.035, 0.34, C.polymer, sx, 0.9, -0.28, 0, 0, 0);
    bx(g, 0.04, 0.2, 0.04, C.steel, sx, 0.4, 0.26, 0.3, 0, 0);
    bx(g, 0.08, 0.02, 0.12, C.polymer, sx, 0.33, 0.32);
  }
  bx(g, 0.42, 0.04, 0.04, C.steel, 0, 0.44, 0.24);
  bx(g, 0.42, 0.04, 0.04, C.steel, 0, 0.16, 0.26);
  return g;
});
def('mop_and_bucket', 'Mop and Bucket', 'cleaning', () => {
  const g = new THREE.Group();
  cy(g, 0.17, 0.14, 0.32, C.yellow, 0, 0.16, 0, 0, 0, 0, 14);
  cy(g, 0.155, 0.155, 0.01, C.blue, 0, 0.27, 0, 0, 0, 0, 14);
  tor(g, 0.17, 0.012, C.darkSteel, 0, 0.32, 0, Math.PI / 2, 0, 0);
  tor(g, 0.15, 0.01, C.darkSteel, 0, 0.12, 0, Math.PI / 2, 0, 0);
  cy(g, 0.014, 0.014, 1.25, C.wood, 0.3, 0.65, 0.2, 0.22, 0, -0.2, 8);
  bx(g, 0.3, 0.05, 0.1, C.cloth, 0.43, 0.05, 0.34, 0, 0.4, 0);
  for (let i = -2; i <= 2; i++) cy(g, 0.02, 0.028, 0.12, C.cloth, 0.43 + i * 0.05, 0.035, 0.34 + i * 0.02, 0, 0, i * 0.1, 6);
  return g;
});
def('broom', 'Broom and Dustpan', 'cleaning', () => {
  const g = new THREE.Group();
  cy(g, 0.014, 0.014, 1.35, C.tan, 0, 0.7, 0, 0, 0, 0.06, 8);
  bx(g, 0.36, 0.06, 0.09, C.woodDark, 0.04, 0.1, 0, 0, 0, 0.06);
  for (let i = 0; i < 7; i++) bx(g, 0.025, 0.16, 0.05, C.polymer, -0.12 + i * 0.05, 0.03, 0, 0, 0, 0.06);
  bx(g, 0.28, 0.02, 0.26, C.polymer, -0.34, 0.02, 0.05, 0, 0.15, 0);
  bx(g, 0.28, 0.1, 0.02, C.polymer, -0.3, 0.05, 0.17, -0.5, 0.15, 0);
  cy(g, 0.012, 0.012, 0.5, C.polymer, -0.47, 0.3, 0.12, 0, 0, 0.25, 8);
  return g;
});
def('cleaning_cart', 'Janitor Cart', 'cleaning', () => {
  const g = new THREE.Group();
  bx(g, 0.62, 0.06, 1.05, C.yellow, 0, 0.34, 0);
  bx(g, 0.58, 0.04, 1.0, C.polymer, 0, 0.62, 0);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.48, 0.48]) {
    bx(g, 0.04, 0.6, 0.04, C.yellow, sx, 0.5, sz);
    cy(g, 0.06, 0.06, 0.04, C.rubber, sx, 0.06, sz, 0, 0, Math.PI / 2);
  }
  for (const sx of [-0.28, 0.28]) bx(g, 0.04, 0.04, 1.0, C.yellow, sx, 0.86, 0);
  bx(g, 0.6, 0.04, 0.04, C.darkSteel, 0, 0.86, 0.48);
  bx(g, 0.6, 0.04, 0.04, C.darkSteel, 0, 0.86, -0.48);
  bx(g, 0.34, 0.3, 0.34, C.blue, -0.1, 0.5, -0.26);
  bx(g, 0.3, 0.26, 0.3, C.red, 0.1, 0.5, 0.28);
  cy(g, 0.04, 0.04, 0.3, C.white, 0.2, 0.44, -0.05);
  cy(g, 0.035, 0.035, 0.28, C.green, 0.1, 0.43, 0.0);
  cy(g, 0.012, 0.012, 1.2, C.wood, 0.26, 1.0, 0.3, 0.12, 0, -0.05, 8);
  bx(g, 0.3, 0.26, 0.3, C.paper, -0.1, 0.82, 0.2);
  bx(g, 0.26, 0.04, 0.26, C.darkSteel, -0.1, 0.96, 0.2);
  return g;
});
def('fire_extinguisher', 'Fire Extinguisher', 'security', () => {
  const g = new THREE.Group();
  cy(g, 0.085, 0.085, 0.48, C.red, 0, 0.28, 0, 0, 0, 0, 14);
  sph(g, 0.085, C.red, 0, 0.52, 0, 1, 0.45, 1);
  cy(g, 0.03, 0.03, 0.08, C.darkSteel, 0, 0.6, 0, 0, 0, 0, 10);
  bx(g, 0.14, 0.03, 0.035, C.black, 0.02, 0.65, 0, 0, 0, 0.15);
  bx(g, 0.1, 0.025, 0.03, C.steel, -0.02, 0.64, 0, 0, 0, -0.25);
  tor(g, 0.025, 0.007, C.brass, 0, 0.62, 0.04, Math.PI / 2, 0, 0);
  cy(g, 0.013, 0.013, 0.3, C.black, 0.09, 0.46, 0.03, 0, 0, 0.5, 8);
  cy(g, 0.02, 0.02, 0.05, C.polymer, 0.16, 0.3, 0.08, 0.2, 0, 0.4, 8);
  bx(g, 0.09, 0.12, 0.006, C.paper, 0, 0.3, 0.087);
  return g;
});
def('electrical_panel', 'Electrical Panel', 'security', () => {
  const g = new THREE.Group();
  bx(g, 0.7, 0.9, 0.18, C.darkSteel, 0, 1.3, 0);
  bx(g, 0.64, 0.84, 0.03, C.steel, 0, 1.3, 0.1);
  bx(g, 0.56, 0.1, 0.02, C.yellow, 0, 1.64, 0.12);
  bx(g, 0.5, 0.06, 0.02, C.black, 0, 1.64, 0.13);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) bx(g, 0.055, 0.07, 0.03, C.polymer, -0.22 + c * 0.088, 1.44 - r * 0.09, 0.125);
  for (let i = 0; i < 3; i++) bx(g, 0.05, 0.07, 0.055, i === 1 ? C.red : C.black, -0.18 + i * 0.14, 0.98, 0.12, 0.3, 0, 0);
  for (const sx of [-0.35, 0.35]) cy(g, 0.025, 0.025, 1.6, C.darkSteel, sx, 1.0, -0.06, 0, 0, 0, 8);
  bx(g, 0.76, 0.06, 0.24, C.darkSteel, 0, 0.86, 0);
  cy(g, 0.035, 0.035, 0.05, C.amberGlow, 0.28, 1.7, 0.1, Math.PI / 2, 0, 0);
  return g;
});
// ── Storage, tools and contraband ───────────────────────────────────────────
def('workbench', 'Heavy Workbench', 'tool', () => {
  const g = new THREE.Group();
  bx(g, 1.9, 0.09, 0.8, C.wood, 0, 0.92, 0);
  bx(g, 1.94, 0.04, 0.84, C.steel, 0, 0.975, 0);
  for (const sx of [-0.86, 0.86]) for (const sz of [-0.32, 0.32]) bx(g, 0.08, 0.9, 0.08, C.darkSteel, sx, 0.45, sz);
  bx(g, 1.7, 0.04, 0.04, C.darkSteel, 0, 0.24, -0.32);
  bx(g, 1.7, 0.04, 0.04, C.darkSteel, 0, 0.24, 0.32);
  bx(g, 1.6, 0.04, 0.62, C.woodDark, 0, 0.26, 0);
  bx(g, 0.52, 0.42, 0.62, C.tan, 0.58, 0.49, 0);
  bx(g, 0.24, 0.03, 0.03, C.steel, 0.58, 0.4, 0.32);
  bx(g, 0.24, 0.03, 0.03, C.steel, 0.58, 0.58, 0.32);
  // vice clamped on the corner
  bx(g, 0.28, 0.12, 0.16, C.darkSteel, -0.7, 1.05, 0.26);
  bx(g, 0.2, 0.14, 0.1, C.steel, -0.82, 1.05, 0.26);
  cy(g, 0.022, 0.022, 0.3, C.steel, -0.7, 1.05, 0.4, 0, 0, Math.PI / 2, 8);
  cy(g, 0.012, 0.012, 0.2, C.steel, -0.94, 1.05, 0.4, 0, 0, 0, 6);
  // bench tools: hammer, wrench, box of screws
  cy(g, 0.018, 0.018, 0.3, C.wood, 0.1, 1.02, 0.14, Math.PI / 2, 0, 0, 8);
  bx(g, 0.1, 0.055, 0.055, C.darkSteel, 0.1, 1.02, -0.03);
  bx(g, 0.3, 0.02, 0.035, C.steel, 0.42, 1.01, 0.1, 0, 0.4, 0);
  bx(g, 0.14, 0.07, 0.1, C.blue, -0.2, 1.03, 0.14);
  bx(g, 0.05, 0.04, 0.1, C.yellow, 0.3, 1.0, -0.22);
  return g;
});
def('weapon_rack', 'Weapon Rack', 'police', () => {
  const g = new THREE.Group();
  bx(g, 1.6, 1.5, 0.06, C.woodDark, 0, 1.35, 0);
  for (const sx of [-0.7, 0.7]) bx(g, 0.08, 0.62, 0.3, C.darkSteel, sx, 0.31, 0);
  bx(g, 1.5, 0.07, 0.2, C.wood, 0, 0.72, 0.1);
  bx(g, 1.5, 0.07, 0.14, C.wood, 0, 1.38, 0.09);
  bx(g, 1.56, 0.06, 0.08, C.steel, 0, 2.12, 0.02);
  bx(g, 0.06, 0.05, 0.5, C.steel, 0.78, 1.7, 0.2);
  // lock clips and shadowed gun outlines
  for (let i = 0; i < 4; i++) {
    const x = -0.51 + i * 0.34;
    bx(g, 0.05, 0.1, 0.06, C.darkSteel, x, 1.42, 0.12);
    bx(g, 0.035, 0.34, 0.035, C.gunmetal, x, 1.2, 0.09, 0.05, 0, 0);
    bx(g, 0.03, 0.14, 0.05, C.polymer, x, 1.04, 0.08, 0.25, 0, 0);
    bx(g, 0.16, 0.03, 0.03, C.gunmetal, x + 0.05, 1.36, 0.08);
  }
  bx(g, 0.5, 0.07, 0.012, C.yellow, 0, 1.82, 0.035);
  return g;
});
def('evidence_locker', 'Evidence Locker', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.8, 1.9, 0.5, C.darkSteel, 0, 0.95, 0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    const x = -0.195 + c * 0.39; const y = 1.55 - r * 0.56;
    bx(g, 0.36, 0.46, 0.03, C.steel, x, y, 0.255);
    bx(g, 0.13, 0.07, 0.012, C.paper, x, y + 0.1, 0.275);
    bx(g, 0.08, 0.02, 0.012, C.amberGlow, x, y + 0.05, 0.275);
    bx(g, 0.08, 0.035, 0.035, C.polymer, x + 0.11, y - 0.02, 0.285);
    cy(g, 0.014, 0.014, 0.03, C.brass, x + 0.11, y - 0.02, 0.31, Math.PI / 2, 0, 0);
  }
  bx(g, 0.74, 0.09, 0.04, C.yellow, 0, 1.86, 0.255);
  bx(g, 0.5, 0.06, 0.02, C.black, 0, 1.86, 0.276);
  return g;
});
def('safe_box', 'Wall Safe', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.52, 0.52, 0.34, C.darkSteel, 0, 1.3, 0);
  bx(g, 0.42, 0.42, 0.03, C.gunmetal, 0, 1.3, 0.18);
  cy(g, 0.07, 0.07, 0.04, C.steel, 0.08, 1.3, 0.205, Math.PI / 2, 0, 0, 14);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bx(g, 0.02, 0.03, 0.02, C.darkSteel, 0.08 + Math.cos(a) * 0.05, 1.3 + Math.sin(a) * 0.05, 0.22, 0, 0, a); }
  bx(g, 0.05, 0.12, 0.045, C.steel, -0.12, 1.3, 0.205);
  bx(g, 0.04, 0.04, 0.05, C.brass, -0.12, 1.33, 0.215);
  for (const sx of [-0.2, 0.2]) for (const sy of [-0.2, 0.2]) cy(g, 0.018, 0.018, 0.02, C.steel, sx, 1.3 + sy, 0.19, Math.PI / 2, 0, 0, 6);
  return g;
});
def('storage_locker', 'Storage Locker', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.62, 1.95, 0.52, C.blue, 0, 0.975, 0);
  bx(g, 0.58, 1.9, 0.03, C.polymer, 0, 0.975, 0.26);
  for (let i = 0; i < 4; i++) bx(g, 0.4, 0.02, 0.03, C.darkSteel, 0, 1.72 - i * 0.05, 0.28);
  bx(g, 0.05, 0.16, 0.04, C.steel, 0.22, 1.02, 0.285);
  bx(g, 0.1, 0.05, 0.03, C.darkSteel, 0, 1.88, 0.28);
  bx(g, 0.2, 0.01, 0.02, C.black, 0, 1.7, 0.283);
  bx(g, 0.58, 0.05, 0.5, C.darkSteel, 0, 0.025, 0);
  bx(g, 0.04, 0.08, 0.04, C.greenGlow, 0, 0.76, 0.265);
  return g;
});
def('toolbox', 'Toolbox', 'tool', () => {
  const g = new THREE.Group();
  bx(g, 0.52, 0.22, 0.26, C.red, 0, 0.11, 0);
  bx(g, 0.54, 0.035, 0.28, C.darkSteel, 0, 0.225, 0);
  for (const sx of [-0.2, 0.2]) { bx(g, 0.04, 0.05, 0.04, C.darkSteel, sx, 0.26, 0); tor(g, 0.035, 0.009, C.steel, sx, 0.29, 0, 0, Math.PI / 2, 0); }
  bx(g, 0.05, 0.06, 0.03, C.steel, 0, 0.235, 0.15);
  for (const sx of [-0.18, 0.18]) bx(g, 0.03, 0.06, 0.02, C.steel, sx, 0.185, 0.135);
  cy(g, 0.014, 0.014, 0.1, C.darkSteel, 0.0, 0.12, -0.14, 0, 0, 0, 8);
  return g;
});
def('duffel_bag', 'Duffel Bag', 'storage', () => {
  const g = new THREE.Group();
  cy(g, 0.19, 0.19, 0.62, C.green, 0, 0.2, 0, 0, 0, Math.PI / 2, 12);
  sph(g, 0.19, C.green, -0.31, 0.2, 0, 0.45, 1, 1); sph(g, 0.19, C.green, 0.31, 0.2, 0, 0.45, 1, 1);
  for (const sx of [-0.2, 0.2]) {
    tor(g, 0.035, 0.012, C.leather, sx, 0.4, 0, 0, Math.PI / 2, 0);
    bx(g, 0.06, 0.012, 0.3, C.leather, sx, 0.398, 0);
    bx(g, 0.02, 0.24, 0.08, C.polymer, sx, 0.2, 0, 0, 0, 0);
    bx(g, 0.03, 0.03, 0.1, C.black, sx, 0.24, 0.06);
  }
  bx(g, 0.44, 0.012, 0.07, C.polymer, 0, 0.39, 0);
  bx(g, 0.12, 0.045, 0.012, C.paper, 0.06, 0.25, 0.185);
  return g;
});
def('backpack', 'Backpack', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.34, 0.46, 0.2, C.blue, 0, 0.26, 0, -0.06, 0, 0);
  bx(g, 0.3, 0.2, 0.08, C.navy, 0, 0.18, 0.13, -0.06, 0, 0);
  bx(g, 0.26, 0.2, 0.09, C.navy, 0, 0.36, -0.12, 0.12, 0, 0);
  bx(g, 0.02, 0.44, 0.012, C.amberGlow, 0, 0.27, 0.185, -0.06, 0, 0);
  for (const sx of [-0.1, 0.1]) { bx(g, 0.05, 0.42, 0.03, C.polymer, sx, 0.26, -0.2, -0.06, 0, 0); tor(g, 0.05, 0.012, C.polymer, sx, 0.47, 0.02, 0.2, Math.PI / 2, 0); }
  cy(g, 0.025, 0.025, 0.18, C.darkSteel, 0.15, 0.3, 0.02, 0, 0, 0, 8);
  bx(g, 0.04, 0.06, 0.04, C.black, 0.15, 0.41, 0.02);
  return g;
});
def('mail_bag', 'Mail Bag', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.42, 0.34, 0.3, C.tan, 0, 0.17, 0);
  bx(g, 0.44, 0.08, 0.32, C.cloth, 0, 0.38, 0);
  bx(g, 0.3, 0.06, 0.02, C.leather, 0, 0.4, 0.15);
  cy(g, 0.018, 0.018, 0.28, C.leather, 0, 0.5, 0, 0, 0, Math.PI / 2, 8);
  bx(g, 0.16, 0.1, 0.02, C.paper, -0.08, 0.2, 0.155, 0, 0, 0.1);
  bx(g, 0.14, 0.09, 0.02, C.paper, 0.1, 0.15, 0.155, 0, 0, -0.12);
  bx(g, 0.1, 0.012, 0.02, C.red, -0.08, 0.2, 0.166, 0, 0, 0.1);
  return g;
});
def('lockpick_set', 'Lockpick Set', 'tool', () => {
  const g = new THREE.Group();
  bx(g, 0.32, 0.02, 0.2, C.cloth, 0, 0.01, 0);
  bx(g, 0.06, 0.03, 0.2, C.leather, -0.15, 0.02, 0);
  bx(g, 0.06, 0.03, 0.2, C.leather, 0.15, 0.02, 0);
  const picks = [[-0.09, 0.1, C.steel], [-0.04, 0.08, C.steel], [0.01, 0.11, C.brass], [0.06, 0.07, C.steel], [0.1, 0.09, C.darkSteel]];
  picks.forEach(([x, len, m], i) => {
    bx(g, 0.018, 0.006, len as number, C.black, x as number, 0.03, 0.02);
    bx(g, 0.014, 0.005, 0.05, m as THREE.Material, x as number, 0.033, 0.05 + (len as number) / 2);
    bx(g, 0.022, 0.009, 0.02, C.yellow, x as number, 0.034, -0.03 + i * 0.006);
  });
  bx(g, 0.03, 0.02, 0.05, C.red, 0.13, 0.028, -0.06);
  return g;
});
def('spoon_shiv', 'Spoon Shiv', 'contraband', () => {
  const g = new THREE.Group();
  cy(g, 0.012, 0.012, 0.12, C.cloth, 0, 0.014, 0.0, Math.PI / 2, 0, 0, 8);
  bx(g, 0.02, 0.006, 0.16, C.steel, 0, 0.014, 0.14);
  bx(g, 0.03, 0.005, 0.09, C.steel, 0, 0.016, 0.25, 0.04, 0, 0.1);
  bx(g, 0.03, 0.005, 0.09, C.steel, 0, 0.012, 0.25, -0.04, 0, -0.1);
  bx(g, 0.014, 0.006, 0.07, C.steel, 0.008, 0.014, 0.33, 0, 0.25, 0);
  return g;
});
def('contraband_pack', 'Contraband Pack', 'contraband', () => {
  const g = new THREE.Group();
  bx(g, 0.26, 0.1, 0.2, C.polymer, 0, 0.05, 0);
  bx(g, 0.05, 0.02, 0.21, C.tan, -0.08, 0.11, 0);
  bx(g, 0.05, 0.02, 0.21, C.tan, 0.08, 0.11, 0);
  bx(g, 0.09, 0.035, 0.06, C.red, -0.05, 0.125, 0.04);
  bx(g, 0.06, 0.03, 0.045, C.amberGlow, 0.06, 0.122, -0.04);
  bx(g, 0.05, 0.025, 0.03, C.brass, 0.05, 0.115, 0.06);
  cy(g, 0.008, 0.008, 0.12, C.glass, -0.09, 0.12, -0.05, 0, 0, Math.PI / 2, 6);
  bx(g, 0.12, 0.05, 0.004, C.paper, 0, 0.05, 0.102);
  return g;
});
def('taser_cartridge', 'Taser Cartridge', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.05, 0.055, 0.055, C.black, 0, 0.028, 0);
  bx(g, 0.052, 0.02, 0.057, C.yellow, 0, 0.055, 0);
  for (const sx of [-0.013, 0.013]) { cy(g, 0.006, 0.006, 0.04, C.steel, sx, 0.03, 0.046, Math.PI / 2, 0, 0, 6); cy(g, 0.005, 0.005, 0.012, C.brass, sx, 0.03, 0.07, Math.PI / 2, 0, 0, 6); }
  bx(g, 0.02, 0.03, 0.005, C.paper, 0, 0.03, -0.03);
  return g;
});
def('armor_vest_display', 'Armor Vest (Display)', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.46, 0.56, 0.14, C.polymer, 0, 0.9, 0);
  bx(g, 0.4, 0.44, 0.05, C.darkSteel, 0, 0.9, 0.085);
  bx(g, 0.42, 0.12, 0.16, C.polymer, 0, 1.2, 0);
  for (const sx of [-0.27, 0.27]) bx(g, 0.1, 0.08, 0.16, C.polymer, sx, 1.2, 0, 0, 0, sx < 0 ? -0.2 : 0.2);
  for (const sx of [-0.16, 0.0, 0.16]) bx(g, 0.1, 0.1, 0.06, C.polymer, sx, 0.84, 0.1);
  bx(g, 0.16, 0.2, 0.05, C.black, 0, 1.02, 0.1);
  bx(g, 0.1, 0.08, 0.02, C.yellow, 0, 1.14, 0.075);
  bx(g, 0.36, 0.04, 0.18, C.black, 0, 0.72, 0);
  bx(g, 0.6, 0.06, 0.4, C.darkSteel, 0, 0.1, 0);
  cy(g, 0.03, 0.03, 0.6, C.steel, 0, 0.42, 0, 0, 0, 0, 8);
  return g;
});
def('swat_shield_display', 'Riot Shield (Display)', 'police', () => {
  const g = new THREE.Group();
  bx(g, 0.62, 1.06, 0.04, C.glass, 0, 0.62, 0.02).scale.set(1, 1, 1);
  for (const y of [0.09, 1.15]) bx(g, 0.66, 0.06, 0.07, C.steel, 0, y, 0.02);
  for (const x of [-0.31, 0.31]) bx(g, 0.055, 1.06, 0.07, C.steel, x, 0.62, 0.02);
  bx(g, 0.32, 0.1, 0.08, C.darkSteel, 0, 0.95, 0.02);
  bx(g, 0.44, 0.14, 0.07, C.polymer, 0, 0.5, -0.03);
  bx(g, 0.08, 0.22, 0.08, C.rubber, 0.1, 0.5, -0.09);
  bx(g, 0.36, 0.07, 0.05, C.cloth, 0, 0.26, 0.06);
  for (const x of [-0.2, 0.2]) bx(g, 0.04, 0.16, 0.09, C.steel, x, 0.3, 0.03);
  bx(g, 0.5, 0.08, 0.5, C.darkSteel, 0, 0.04, 0);
  return g;
});
def('radio_charger', 'Radio Charger Bank', 'security', () => {
  const g = new THREE.Group();
  bx(g, 0.5, 0.07, 0.28, C.polymer, 0, 0.035, 0);
  for (let i = 0; i < 4; i++) {
    const x = -0.18 + i * 0.12;
    bx(g, 0.085, 0.07, 0.09, C.black, x, 0.1, 0.03);
    cy(g, 0.008, 0.008, 0.09, C.black, x + 0.02, 0.17, 0.03, 0, 0, 0, 6);
    bx(g, 0.03, 0.016, 0.05, i < 3 ? C.lime : C.amberGlow, x, 0.075, 0.085);
  }
  bx(g, 0.4, 0.016, 0.06, C.darkSteel, 0, 0.075, -0.1);
  bx(g, 0.4, 0.035, 0.02, C.red, 0, 0.14, -0.13);
  cy(g, 0.008, 0.008, 0.3, C.black, 0.22, 0.1, -0.11, 0, 0, Math.PI / 2, 6);
  return g;
});
def('camera_tripod', 'Camera Tripod', 'security', () => {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = cy(g, 0.018, 0.025, 1.3, C.darkSteel, Math.sin(a) * 0.26, 0.6, Math.cos(a) * 0.26, 0, 0, 0, 8);
    leg.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
    cy(g, 0.032, 0.032, 0.02, C.rubber, Math.sin(a) * 0.52, 0.012, Math.cos(a) * 0.52, 0, 0, 0, 8);
  }
  cy(g, 0.035, 0.035, 0.1, C.steel, 0, 1.26, 0, 0, 0, 0, 10);
  bx(g, 0.2, 0.03, 0.2, C.darkSteel, 0, 1.33, 0);
  cy(g, 0.02, 0.02, 0.12, C.steel, 0, 1.4, 0, 0, 0, 0, 8);
  bx(g, 0.26, 0.2, 0.4, C.polymer, 0, 1.52, 0.02);
  cy(g, 0.075, 0.085, 0.12, C.black, 0, 1.52, 0.24, Math.PI / 2, 0, 0, 12);
  cy(g, 0.055, 0.055, 0.02, C.glass, 0, 1.52, 0.3, Math.PI / 2, 0, 0, 12);
  bx(g, 0.08, 0.05, 0.1, C.gunmetal, -0.1, 1.66, -0.02);
  cy(g, 0.012, 0.012, 0.02, C.redGlow, 0.08, 1.63, 0.12, 0, 0, 0, 6);
  return g;
});
// ── Security, lighting and street furniture ────────────────────────────────
def('security_monitor', 'Security Monitor Desk', 'security', () => {
  const g = new THREE.Group();
  bx(g, 1.3, 0.07, 0.7, C.polymer, 0, 0.74, 0);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.3, 0.3]) bx(g, 0.06, 0.72, 0.06, C.darkSteel, sx, 0.36, sz);
  bx(g, 0.4, 0.42, 0.42, C.darkSteel, 0.36, 0.36, 0);
  for (let i = 0; i < 3; i++) bx(g, 0.36, 0.03, 0.02, C.monitor, 0.36, 0.18 + i * 0.11, 0.21);
  for (let i = 0; i < 2; i++) {
    cy(g, 0.035, 0.035, 0.16, C.steel, -0.32 + i * 0.64, 0.86, -0.08, 0, 0, 0, 8);
    bx(g, 0.62, 0.42, 0.06, C.darkSteel, -0.32 + i * 0.64, 1.16, -0.08);
    bx(g, 0.54, 0.33, 0.02, C.screen, -0.32 + i * 0.64, 1.16, -0.045);
    for (let k = 0; k < 4; k++) bx(g, 0.11, 0.07, 0.005, C.monitor, -0.5 + i * 0.64 + (k % 2) * 0.12, 1.22 - Math.floor(k / 2) * 0.1, -0.033);
    bx(g, 0.03, 0.03, 0.01, i === 0 ? C.lime : C.redGlow, -0.05 + i * 0.64, 1.0, -0.05);
  }
  bx(g, 0.4, 0.03, 0.14, C.black, -0.05, 0.79, 0.2);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) bx(g, 0.035, 0.012, 0.035, C.darkSteel, -0.2 + c * 0.042, 0.8, 0.15 + r * 0.045);
  bx(g, 0.08, 0.035, 0.11, C.polymer, 0.42, 0.79, 0.17);
  cy(g, 0.012, 0.012, 0.22, C.black, -0.5, 0.82, 0.16, 0, 0, Math.PI / 2, 6);
  cy(g, 0.014, 0.014, 0.07, C.amberGlow, -0.62, 0.9, -0.05, 0, 0, 0.4, 8);
  return g;
});
def('water_cooler', 'Water Cooler', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 0.34, 0.95, 0.34, C.white, 0, 0.475, 0);
  bx(g, 0.3, 0.12, 0.03, C.darkSteel, 0, 0.84, 0.17);
  bx(g, 0.05, 0.05, 0.04, C.blue, -0.07, 0.85, 0.19);
  bx(g, 0.05, 0.05, 0.04, C.red, 0.07, 0.85, 0.19);
  bx(g, 0.2, 0.03, 0.08, C.darkSteel, 0, 0.76, 0.19);
  bx(g, 0.3, 0.02, 0.26, C.darkSteel, 0, 0.03, 0.02);
  cy(g, 0.14, 0.14, 0.4, C.blue, 0, 1.17, 0, 0, 0, 0, 14);
  cy(g, 0.12, 0.14, 0.03, C.blue, 0, 0.97, 0, 0, 0, 0, 14);
  sph(g, 0.14, C.blue, 0, 1.37, 0, 1, 0.35, 1);
  bx(g, 0.16, 0.1, 0.01, C.white, 0, 1.17, 0.14);
  bx(g, 0.1, 0.02, 0.012, C.blue, 0, 1.19, 0.142);
  return g;
});
def('vending_machine', 'Vending Machine', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 1.0, 1.9, 0.8, C.navy, 0, 0.95, 0);
  bx(g, 0.76, 1.14, 0.04, C.glass, -0.08, 1.16, 0.4);
  bx(g, 0.68, 0.06, 0.03, C.screen, -0.08, 1.79, 0.4);
  for (let r = 0; r < 5; r++) {
    bx(g, 0.72, 0.015, 0.03, C.darkSteel, -0.08, 1.66 - r * 0.22, 0.405);
    for (let c = 0; c < 6; c++) {
      const col = [C.red, C.yellow, C.green, C.orange, C.white][(r + c) % 5];
      cy(g, 0.028, 0.028, 0.13, col, -0.36 + c * 0.11, 1.57 - r * 0.22, 0.36, 0, 0, 0, 8);
    }
  }
  bx(g, 0.16, 0.26, 0.04, C.darkSteel, 0.38, 1.24, 0.4);
  bx(g, 0.08, 0.03, 0.04, C.lime, 0.38, 1.33, 0.42);
  bx(g, 0.06, 0.02, 0.04, C.amberGlow, 0.38, 1.2, 0.42);
  bx(g, 0.14, 0.05, 0.04, C.black, 0.38, 1.08, 0.42);
  bx(g, 0.56, 0.2, 0.06, C.black, -0.08, 0.42, 0.39);
  bx(g, 0.56, 0.04, 0.06, C.darkSteel, -0.08, 0.54, 0.41);
  bx(g, 0.84, 0.12, 0.02, C.red, 0, 0.14, 0.4);
  bx(g, 0.44, 0.08, 0.02, C.white, 0, 0.14, 0.41);
  return g;
});
def('arcade_machine', 'Arcade Machine', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 0.74, 1.78, 0.78, C.polymer, 0, 0.89, 0);
  bx(g, 0.66, 0.5, 0.06, C.screen, 0, 1.28, 0.38);
  bx(g, 0.66, 0.1, 0.05, C.red, 0, 1.58, 0.39);
  bx(g, 0.5, 0.12, 0.03, C.yellow, 0, 1.58, 0.42);
  bx(g, 0.72, 0.1, 0.34, C.red, 0, 1.0, 0.52, 0.18, 0, 0);
  cy(g, 0.02, 0.02, 0.12, C.steel, -0.14, 1.08, 0.56, 0, 0, 0, 8);
  sph(g, 0.04, C.red, -0.14, 1.15, 0.56);
  cy(g, 0.018, 0.018, 0.1, C.steel, 0.1, 1.07, 0.58, 0, 0, 0, 8);
  sph(g, 0.035, C.blue, 0.1, 1.13, 0.58);
  for (let i = 0; i < 3; i++) cy(g, 0.022, 0.022, 0.02, i === 0 ? C.lime : i === 1 ? C.yellow : C.red, -0.22 + i * 0.1, 1.06, 0.6, Math.PI / 2, 0, 0, 10);
  bx(g, 0.3, 0.12, 0.03, C.black, 0, 0.42, 0.38);
  for (const sx of [-0.34, 0.34]) bx(g, 0.04, 0.04, 0.4, C.polymer, sx, 0.04, 0.44);
  return g;
});
def('payphone', 'Payphone', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 0.3, 0.52, 0.2, C.darkSteel, 0, 1.34, 0);
  bx(g, 0.24, 0.18, 0.03, C.screen, 0, 1.46, 0.11);
  bx(g, 0.2, 0.05, 0.03, C.black, 0, 1.33, 0.11);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) bx(g, 0.04, 0.03, 0.02, C.white, -0.055 + c * 0.055, 1.26 - r * 0.045, 0.115);
  bx(g, 0.07, 0.03, 0.03, C.brass, 0.0, 1.1, 0.115);
  bx(g, 0.05, 0.16, 0.05, C.black, -0.19, 1.28, 0.04);
  cy(g, 0.008, 0.008, 0.3, C.darkSteel, -0.19, 1.12, 0.04, 0, 0, 0, 6);
  bx(g, 0.06, 0.03, 0.04, C.brass, -0.19, 1.42, 0.04);
  bx(g, 0.34, 0.05, 0.2, C.darkSteel, 0, 1.62, 0.02);
  bx(g, 0.14, 0.1, 0.02, C.blue, 0, 1.68, 0.02);
  return g;
});
def('street_sign', 'Street Sign', 'accessory', () => {
  const g = new THREE.Group();
  cy(g, 0.03, 0.035, 2.5, C.steel, 0, 1.25, 0, 0, 0, 0, 10);
  bx(g, 0.7, 0.22, 0.03, C.green, 0.28, 2.32, 0.04);
  bx(g, 0.6, 0.06, 0.012, C.white, 0.28, 2.35, 0.06);
  bx(g, 0.44, 0.05, 0.012, C.white, 0.2, 2.27, 0.06);
  bx(g, 0.3, 0.3, 0.02, C.white, 0, 2.0, 0.04, 0, 0, Math.PI / 4);
  bx(g, 0.24, 0.24, 0.022, C.red, 0, 2.0, 0.045, 0, 0, Math.PI / 4);
  bx(g, 0.12, 0.035, 0.024, C.white, 0, 2.0, 0.05, 0, 0, 0);
  bx(g, 0.035, 0.12, 0.024, C.white, 0, 2.0, 0.05, 0, 0, 0);
  cy(g, 0.05, 0.05, 0.06, C.darkSteel, 0, 2.4, 0.04, Math.PI / 2, 0, 0, 8);
  return g;
});
def('barrier_jersey', 'Concrete Barrier', 'accessory', () => {
  const g = new THREE.Group();
  bx(g, 2.0, 0.2, 0.7, C.darkSteel, 0, 0.1, 0);
  const mid = bx(g, 2.0, 0.42, 0.44, C.steel, 0, 0.41, 0); mid.material = M(0x8f8c84, 0.95, 0.02);
  const top = bx(g, 2.0, 0.24, 0.26, C.steel, 0, 0.74, 0); top.material = M(0x8f8c84, 0.95, 0.02);
  for (const x of [-0.6, 0, 0.6]) { bx(g, 0.36, 0.15, 0.015, C.yellow, x, 0.7, 0.135); for (const [dx, dy] of [[-0.09, 0.05], [0, 0.05], [0.09, 0.05], [-0.045, -0.01], [0.045, -0.01]]) bx(g, 0.075, 0.05, 0.014, C.black, x + dx, 0.7 + dy, 0.138, 0, 0, 0.5); }
  for (const x of [-0.7, 0.7]) { tor(g, 0.07, 0.02, C.steel, x, 0.98, 0, 0, Math.PI / 2, 0); }
  return g;
});
def('pallet', 'Wooden Pallet', 'storage', () => {
  const g = new THREE.Group();
  for (const z of [-0.42, 0, 0.42]) bx(g, 1.0, 0.09, 0.09, C.woodDark, 0, 0.045, z);
  for (let i = 0; i < 5; i++) bx(g, 0.14, 0.025, 0.95, C.wood, -0.42 + i * 0.21, 0.115, 0);
  for (let i = 0; i < 3; i++) bx(g, 0.96, 0.02, 0.13, C.wood, 0, 0.015, -0.42 + i * 0.42);
  return g;
});
def('crate_stack', 'Crate Stack', 'storage', () => {
  const g = new THREE.Group();
  bx(g, 0.8, 0.8, 0.8, C.tan, 0, 0.4, 0);
  for (const y of [0.05, 0.75]) { bx(g, 0.84, 0.06, 0.84, C.woodDark, 0, y, 0); }
  for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) bx(g, 0.06, 0.8, 0.06, C.woodDark, x, 0.4, z);
  bx(g, 0.8, 0.04, 0.06, C.woodDark, 0, 0.4, 0.41, 0, 0, 0.6);
  bx(g, 0.62, 0.62, 0.62, C.tan, 0.1, 1.11, 0.02, 0, 0.22, 0);
  for (const y of [0.84]) { bx(g, 0.66, 0.05, 0.66, C.woodDark, 0.1, y, 0.02, 0, 0.22, 0); }
  bx(g, 0.66, 0.05, 0.66, C.woodDark, 0.1, 1.4, 0.02, 0, 0.22, 0);
  bx(g, 0.18, 0.12, 0.02, C.paper, 0, 0.55, 0.41, 0, 0, 0);
  bx(g, 0.13, 0.04, 0.02, C.black, 0, 0.52, 0.42, 0, 0, 0);
  return g;
});


export function createEquipmentMesh(id: string): THREE.Group | null {
  const e = EQUIPMENT.find((x) => x.id === id);
  return e ? e.build() : null;
}
export function equipmentIds(): string[] { return EQUIPMENT.map((e) => e.id); }
