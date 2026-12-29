import * as THREE from 'three';
import type { HumanoidRig } from './humanoid';
import type { WeaponCategory } from './types';

// ── Fictional weapon and equipment catalog ────────────────────────────────
// All items are invented for the game world. Ammunition is an abstract stock of rounds.

export interface WeaponDef {
  id: string; name: string; desc: string; category: WeaponCategory | 'fists'; slot: 'hand' | 'body';
  damage: number; cooldown: number; reach: number; lethal: boolean; noise: number;
  maxDurability: number; ammoUse: number; value: number; illegal: boolean; prisonContraband: boolean;
  armor?: number; stun?: boolean; ranged?: boolean; glyph: string;
}

export const FISTS: WeaponDef = {
  id: 'fists', name: 'Bare hands', desc: 'Nothing in your hands.', category: 'fists', slot: 'hand',
  damage: 7, cooldown: 0.55, reach: 2.0, lethal: false, noise: 0.35, maxDurability: 0, ammoUse: 0, value: 0, illegal: false, prisonContraband: false, glyph: 'F',
};

export const WEAPON_DEFS: Record<string, WeaponDef> = {
  shank: { id: 'shank', name: 'Shank', desc: 'A flat strip of scrap, ground sharp and wrapped at one end in torn cloth. Made to be hidden.', category: 'improvised', slot: 'hand', damage: 21, cooldown: 0.7, reach: 2.0, lethal: true, noise: 0.25, maxDurability: 14, ammoUse: 0, value: 45, illegal: true, prisonContraband: true, glyph: 'S' },
  pipe: { id: 'pipe', name: 'Steel Pipe', desc: 'A short length of galvanised pipe with a taped grip. Heavy and blunt.', category: 'improvised', slot: 'hand', damage: 15, cooldown: 0.9, reach: 2.4, lethal: false, noise: 0.65, maxDurability: 30, ammoUse: 0, value: 30, illegal: false, prisonContraband: false, glyph: 'P' },
  crowbar: { id: 'crowbar', name: 'Crowbar', desc: 'A hex steel bar with a hooked claw. Pries crates, doors and people out of the way.', category: 'melee', slot: 'hand', damage: 16, cooldown: 0.95, reach: 2.4, lethal: false, noise: 0.6, maxDurability: 42, ammoUse: 0, value: 55, illegal: false, prisonContraband: false, glyph: 'C' },
  baton: { id: 'baton', name: 'Steel Baton', desc: 'A side-handle baton with a worn rubber grip. Standard issue, not that anyone checks.', category: 'melee', slot: 'hand', damage: 14, cooldown: 0.7, reach: 2.3, lethal: false, noise: 0.5, maxDurability: 40, ammoUse: 0, value: 85, illegal: false, prisonContraband: false, glyph: 'B' },
  tire_iron: { id: 'tire_iron', name: 'Tire Iron', desc: 'A long cross-bar lug wrench. One end is bent into a hook.', category: 'melee', slot: 'hand', damage: 18, cooldown: 0.95, reach: 2.5, lethal: false, noise: 0.6, maxDurability: 36, ammoUse: 0, value: 65, illegal: false, prisonContraband: false, glyph: 'T' },
  utility_knife: { id: 'utility_knife', name: 'Utility Knife', desc: 'A folding work knife with a locking blade. Quiet, and it does not need reloading.', category: 'melee', slot: 'hand', damage: 20, cooldown: 0.65, reach: 1.9, lethal: true, noise: 0.2, maxDurability: 18, ammoUse: 0, value: 95, illegal: true, prisonContraband: true, glyph: 'K' },
  machete: { id: 'machete', name: 'Machete', desc: 'A long brush blade with a riveted handle. Made for cane, and worse.', category: 'melee', slot: 'hand', damage: 24, cooldown: 0.8, reach: 2.2, lethal: true, noise: 0.25, maxDurability: 26, ammoUse: 0, value: 130, illegal: true, prisonContraband: true, glyph: 'X' },
  stun_baton: { id: 'stun_baton', name: 'Stun Baton', desc: 'A charged contact baton. It drops a person where they stand and makes a sharp crack.', category: 'utility', slot: 'hand', damage: 9, cooldown: 1.1, reach: 2.2, lethal: false, noise: 0.55, maxDurability: 22, ammoUse: 0, value: 340, illegal: false, prisonContraband: false, stun: true, glyph: 'Z' },
  taser: { id: 'taser', name: 'Taser', desc: 'A yellow duty taser with a single dart cartridge. One pull drops a person at close range.', category: 'utility', slot: 'hand', damage: 6, cooldown: 1.3, reach: 2.4, lethal: false, noise: 0.4, maxDurability: 24, ammoUse: 0, value: 280, illegal: false, prisonContraband: false, stun: true, glyph: 'Y' },
  pistol: { id: 'pistol', name: 'Compact Pistol', desc: 'A small blued pistol. Untraceable, loud, and it leaves a mark on the street.', category: 'firearm', slot: 'hand', damage: 26, cooldown: 0.8, reach: 15, lethal: true, noise: 0.95, maxDurability: 55, ammoUse: 1, value: 420, illegal: true, prisonContraband: true, ranged: true, glyph: 'P' },
  revolver: { id: 'revolver', name: 'Revolver', desc: 'A six-shot revolver with a heavy trigger. Slow, hard-hitting and deafening indoors.', category: 'firearm', slot: 'hand', damage: 38, cooldown: 1.2, reach: 18, lethal: true, noise: 1.0, maxDurability: 60, ammoUse: 1, value: 560, illegal: true, prisonContraband: true, ranged: true, glyph: 'R' },
  shotgun: { id: 'shotgun', name: 'Pump Shotgun', desc: 'A shortened pump shotgun. It ends most arguments in one shot and starts every police report.', category: 'firearm', slot: 'hand', damage: 55, cooldown: 1.6, reach: 10, lethal: true, noise: 1.0, maxDurability: 50, ammoUse: 2, value: 780, illegal: true, prisonContraband: true, ranged: true, glyph: 'G' },
  smg: { id: 'smg', name: 'Submachine Gun', desc: 'A boxy machine pistol with a stick magazine. Loud, fast and hungry for rounds.', category: 'firearm', slot: 'hand', damage: 20, cooldown: 0.34, reach: 13, lethal: true, noise: 0.92, maxDurability: 50, ammoUse: 1, value: 980, illegal: true, prisonContraband: true, ranged: true, glyph: 'M' },
  rifle: { id: 'rifle', name: 'Rifle', desc: 'A long-barrel rifle with iron sights and a box magazine. One round, one answer.', category: 'firearm', slot: 'hand', damage: 48, cooldown: 1.3, reach: 26, lethal: true, noise: 1.0, maxDurability: 55, ammoUse: 1, value: 1350, illegal: true, prisonContraband: true, ranged: true, glyph: 'I' },
  vest: { id: 'vest', name: 'Padded Vest', desc: 'Layered leather and hard pads under a plain jacket. Takes part of the force out of a blow.', category: 'protective', slot: 'body', damage: 0, cooldown: 0, reach: 0, lethal: false, noise: 0, maxDurability: 45, ammoUse: 0, value: 240, illegal: false, prisonContraband: false, armor: 0.4, glyph: 'V' },
  heavy_coat: { id: 'heavy_coat', name: 'Reinforced Coat', desc: 'A long work coat with stitched panels. It hides what you carry and softens a hit.', category: 'protective', slot: 'body', damage: 0, cooldown: 0, reach: 0, lethal: false, noise: 0, maxDurability: 55, ammoUse: 0, value: 170, illegal: false, prisonContraband: false, armor: 0.24, glyph: 'C' },
  riot_shield: { id: 'riot_shield', name: 'Riot Shield', desc: 'A clear polycarbonate shield with a steel rim and a viewport slit. It stops most of what comes at you.', category: 'protective', slot: 'body', damage: 0, cooldown: 0, reach: 0, lethal: false, noise: 0, maxDurability: 70, ammoUse: 0, value: 520, illegal: false, prisonContraband: false, armor: 0.55, glyph: 'H' },
};

export const WEAPON_IDS = Object.keys(WEAPON_DEFS);
export const AMMO_PRICE = 34;   // price for a pack of 8 rounds
export const AMMO_PACK = 8;

export function weaponDef(id: string | null | undefined): WeaponDef {
  if (!id) return FISTS;
  return WEAPON_DEFS[id] ?? FISTS;
}

export function weaponCategoryLabel(c: WeaponDef['category']): string {
  switch (c) {
    case 'improvised': return 'Improvised';
    case 'melee': return 'Melee';
    case 'firearm': return 'Firearm';
    case 'protective': return 'Protection';
    case 'utility': return 'Utility';
    default: return 'Unarmed';
  }
}

/** Which weapon merchants may stock, by trust level (0 = anyone, 1 = returning customer, 2 = trusted). */
export function stashStock(trust: number): string[] {
  const basic = ['pipe', 'tire_iron', 'heavy_coat', 'shank', 'crowbar'];
  const mid = ['baton', 'utility_knife', 'vest', 'stun_baton', 'machete'];
  const heavy = ['pistol', 'revolver', 'shotgun', 'taser', 'smg', 'rifle', 'riot_shield'];
  return [...basic, ...(trust >= 1 ? mid : []), ...(trust >= 2 ? heavy : [])];
}

// ── Low-poly 3D weapon models (held in the right hand, pointing along +Z) ──
// One material per look is reused for every model, so repeated spawns do not leak materials.
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: number, rough = 0.7, metal = 0.25, emissive = 0, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}|${emissive}|${emissiveIntensity}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = emissiveIntensity; }
    matCache.set(key, m);
  }
  return m;
}

/** Shared paint palette for the weapon models. */
const PAL = {
  steel: mat(0x9aa1a8, 0.4, 0.75), darkSteel: mat(0x3a3f45, 0.45, 0.7), gunmetal: mat(0x23272c, 0.38, 0.78),
  black: mat(0x15161a, 0.8, 0.15), polymer: mat(0x1d2024, 0.72, 0.08), rubber: mat(0x1a1b1e, 0.96, 0.0),
  wood: mat(0x5a3f2a, 0.85, 0.05), woodDark: mat(0x3f2c1d, 0.88, 0.05), woodLight: mat(0x8a5f3c, 0.8, 0.05),
  wrap: mat(0x2c3238, 0.95, 0.0), cloth: mat(0xb3a88e, 0.97, 0.0), brass: mat(0xc2a04c, 0.35, 0.85),
  yellow: mat(0xd9b021, 0.55, 0.15), copper: mat(0xb06a3a, 0.45, 0.75), glass: mat(0x9fc3d6, 0.1, 0.3),
  glowBlue: mat(0x63c8ff, 0.3, 0.2, 0x3aa8ff, 2.2), leather: mat(0x3b2a1e, 0.9, 0.02),
  fabricVest: mat(0x30363d, 0.94, 0.02), pad: mat(0x22262b, 0.9, 0.02), coat: mat(0x5a4a38, 0.92, 0.02),
};
const glowMat = PAL.glowBlue;

export function createWeaponMesh(id: string): THREE.Group {
  const g = new THREE.Group(); g.name = 'weapon:' + id;
  const { steel, darkSteel, gunmetal, black, polymer, rubber, wood, woodDark, woodLight, wrap, cloth, brass, yellow, copper, glass, leather, fabricVest, pad, coat } = PAL;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; g.add(mesh);
  };
  const cylZ = (r: number, len: number, seg = 8, r2 = r): THREE.BufferGeometry => { const c = new THREE.CylinderGeometry(r2, r, len, seg); c.rotateX(Math.PI / 2); return c; };
  const cylX = (r: number, len: number, seg = 10, r2 = r): THREE.BufferGeometry => { const c = new THREE.CylinderGeometry(r2, r, len, seg); c.rotateZ(Math.PI / 2); return c; };
  const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
  const triggerGuard = (z: number, y = -0.02, scale = 1): void => {
    add(new THREE.TorusGeometry(0.026 * scale, 0.006 * scale, 5, 9, Math.PI), darkSteel, 0, y, z, 0, 0, Math.PI);
    add(box(0.01 * scale, 0.03 * scale, 0.008 * scale), steel, 0, y + 0.012 * scale, z - 0.008 * scale, 0.3, 0, 0);
  };

  switch (id) {
    case 'shank': {
      // Cloth-wrapped grip, flat filed scrap blade, sharpened point.
      add(cylZ(0.021, 0.14, 7), cloth, 0, 0.002, 0.03);
      add(cylZ(0.023, 0.03, 7), wrap, 0, 0.002, 0.08);
      add(box(0.026, 0.05, 0.26), steel, 0, 0.004, 0.22, 0.05, 0, 0);
      add(box(0.012, 0.018, 0.24), darkSteel, 0, 0.031, 0.22, 0.05, 0, 0);
      add(new THREE.ConeGeometry(0.024, 0.1, 4), steel, 0, 0.012, 0.39, Math.PI / 2, 0, 0);
      add(box(0.006, 0.06, 0.02), darkSteel, 0.017, 0.004, 0.12);
      break;
    }
    case 'pipe': {
      add(cylZ(0.022, 0.66, 10), steel, 0, 0, 0.3);
      add(cylZ(0.028, 0.03, 10), darkSteel, 0, 0, 0.63);
      add(box(0.075, 0.075, 0.1), steel, 0, 0, 0.655);
      add(cylZ(0.026, 0.16, 10), wrap, 0, 0, 0.02);
      add(cylZ(0.026, 0.02, 10), rubber, 0, 0, 0.1);
      break;
    }
    case 'crowbar': {
      // Hex shaft, flat chisel end, curved claw.
      add(cylZ(0.019, 0.62, 6), darkSteel, 0, 0, 0.28);
      add(cylZ(0.022, 0.11, 6), rubber, 0, 0, 0.02);
      add(box(0.03, 0.022, 0.07), steel, 0, 0.004, 0.59, 0.5, 0, 0);
      const claw = new THREE.TorusGeometry(0.06, 0.017, 6, 8, Math.PI * 0.9); claw.rotateY(Math.PI / 2);
      add(claw, darkSteel, 0, -0.055, 0.02, 0.2, 0, 0);
      add(box(0.02, 0.03, 0.06), steel, 0, -0.1, 0.075, -0.3, 0, 0);
      add(box(0.035, 0.035, 0.03), steel, 0, 0, -0.03);
      break;
    }
    case 'baton': {
      add(cylZ(0.017, 0.5, 10), darkSteel, 0, 0, 0.24);
      add(cylZ(0.02, 0.04, 10), steel, 0, 0, 0.49);
      add(cylZ(0.026, 0.13, 10), rubber, 0, 0, 0.0);
      add(cylZ(0.028, 0.02, 10), black, 0, 0, 0.065);
      add(cylZ(0.019, 0.11, 8), polymer, 0, -0.005, -0.02);
      add(box(0.14, 0.028, 0.032), polymer, 0, 0, -0.02);
      add(box(0.03, 0.04, 0.03), black, 0.075, 0, -0.02);
      break;
    }
    case 'tire_iron': {
      add(cylZ(0.019, 0.58, 8), darkSteel, 0, 0, 0.27);
      add(box(0.05, 0.03, 0.16), darkSteel, 0, 0.065, 0.55);
      add(box(0.16, 0.035, 0.05), darkSteel, 0, 0.11, 0.61);
      for (const sx of [-0.075, 0.075]) add(new THREE.ConeGeometry(0.026, 0.07, 6), steel, sx, 0.17, 0.61, 0, 0, sx < 0 ? 0.4 : -0.4);
      add(cylZ(0.022, 0.08, 8), wrap, 0, 0, 0.03);
      break;
    }
    case 'utility_knife': {
      // Handle with open slot and screw, locking blade with bevel.
      add(box(0.03, 0.038, 0.14), polymer, 0, 0, 0.03);
      add(box(0.032, 0.02, 0.1), yellow, 0, 0.008, 0.03);
      add(cylX(0.008, 0.036), steel, 0, 0, 0.002);
      add(cylX(0.006, 0.036), steel, 0, 0, 0.09);
      add(box(0.016, 0.03, 0.2), steel, 0, 0.002, 0.2);
      add(box(0.008, 0.012, 0.2), darkSteel, 0.006, 0.017, 0.2);
      add(new THREE.ConeGeometry(0.026, 0.08, 4), steel, 0, 0.002, 0.33, Math.PI / 2, 0, Math.PI / 4);
      break;
    }
    case 'machete': {
      add(box(0.034, 0.1, 0.035), steel, 0, 0.03, 0.05);
      add(box(0.036, 0.034, 0.15), woodDark, 0, 0, 0.0);
      for (const z of [-0.045, 0.0, 0.045]) add(cylX(0.007, 0.04), brass, 0, 0, z);
      add(box(0.016, 0.075, 0.44), steel, 0, 0.04, 0.28);
      add(box(0.01, 0.022, 0.42), darkSteel, 0.004, 0.083, 0.28);
      add(new THREE.ConeGeometry(0.056, 0.12, 4), steel, 0, 0.062, 0.55, Math.PI / 2, 0, 0.0);
      add(cylZ(0.012, 0.03, 8), black, 0, 0, -0.085);
      break;
    }
    case 'stun_baton': {
      add(cylZ(0.022, 0.44, 10), polymer, 0, 0, 0.2);
      for (const z of [0.02, 0.05, 0.08, 0.11]) add(new THREE.TorusGeometry(0.023, 0.005, 5, 10), rubber, 0, 0, z);
      add(cylZ(0.026, 0.06, 10), darkSteel, 0, 0, -0.04);
      add(cylZ(0.022, 0.03, 10), yellow, 0, 0, -0.08);
      add(box(0.03, 0.02, 0.035), black, 0, 0.03, 0.06);
      add(cylZ(0.026, 0.07, 10), steel, 0, 0, 0.44);
      add(cylZ(0.027, 0.03, 10), glowMat, 0, 0, 0.485);
      add(new THREE.TorusGeometry(0.032, 0.007, 5, 10), glowMat, 0, 0, 0.41);
      add(new THREE.TorusGeometry(0.032, 0.007, 5, 10), glowMat, 0, 0, 0.46);
      break;
    }
    case 'taser': {
      // Yellow body, black grip, single dart cartridge, trigger, laser nub.
      add(box(0.034, 0.07, 0.15), yellow, 0, 0.03, 0.08);
      add(box(0.036, 0.02, 0.12), black, 0, 0.062, 0.08);
      add(box(0.032, 0.13, 0.055), polymer, 0, -0.045, 0.0, 0.2, 0, 0);
      add(box(0.03, 0.02, 0.05), rubber, 0, -0.05, 0.0, 0.2, 0, 0);
      add(box(0.05, 0.055, 0.055), black, 0, 0.032, 0.175);
      add(cylZ(0.006, 0.03, 6), brass, -0.013, 0.04, 0.21);
      add(cylZ(0.006, 0.03, 6), brass, 0.013, 0.04, 0.21);
      add(box(0.012, 0.012, 0.05), PAL.glowBlue, 0, 0.068, 0.13);
      triggerGuard(0.065, -0.025, 0.9);
      add(box(0.02, 0.012, 0.012), yellow, 0.018, 0.06, 0.15, 0, 0, 0);
      add(box(0.012, 0.012, 0.012), mat(0xff3b2f, 0.4, 0.1, 0xff2a1a, 2.0), 0, 0.07, 0.02);
      break;
    }
    case 'pistol': {
      // Slide with front and rear serrations, frame with rail, trigger guard, grip panels, sights.
      add(box(0.032, 0.045, 0.215), gunmetal, 0, 0.052, 0.1);
      add(box(0.035, 0.012, 0.2), darkSteel, 0, 0.079, 0.1);
      for (const z of [-0.005, 0.005, 0.015, 0.185, 0.195]) add(box(0.036, 0.036, 0.006), darkSteel, 0, 0.052, z);
      add(box(0.03, 0.03, 0.2), polymer, 0, 0.022, 0.095);
      add(box(0.022, 0.012, 0.07), polymer, 0, 0.0, 0.16);
      add(cylZ(0.011, 0.06, 8), gunmetal, 0, 0.045, 0.235);
      add(cylZ(0.008, 0.012, 8), black, 0, 0.045, 0.268);
      add(box(0.026, 0.125, 0.055), polymer, 0, -0.045, 0.005, 0.24, 0, 0);
      add(box(0.034, 0.085, 0.04), darkSteel, 0, -0.045, 0.005, 0.24, 0, 0);
      for (const y of [-0.07, -0.035, 0.0]) add(box(0.036, 0.012, 0.042), mat(0x2b2f34, 0.9, 0.05), 0, y, 0.005 + (y + 0.045) * -0.24);
      add(box(0.018, 0.012, 0.03), darkSteel, 0, 0.086, 0.195);
      add(box(0.028, 0.012, 0.018), darkSteel, 0, 0.086, 0.0);
      add(box(0.008, 0.022, 0.02), darkSteel, 0, 0.062, 0.02, 0.4, 0, 0);
      triggerGuard(0.075, -0.012, 1.0);
      break;
    }
    case 'revolver': {
      // Fluted cylinder, hammer spur, vent rib barrel, wooden service grip.
      add(box(0.036, 0.075, 0.16), steel, 0, 0.035, 0.06);
      const drum = new THREE.CylinderGeometry(0.04, 0.04, 0.085, 12); drum.rotateX(Math.PI / 2);
      add(drum, darkSteel, 0, 0.04, 0.1);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(box(0.012, 0.01, 0.07), black, Math.cos(a) * 0.036, 0.04 + Math.sin(a) * 0.036, 0.1, 0, 0, a); }
      add(cylZ(0.015, 0.2, 10), steel, 0, 0.05, 0.24);
      add(box(0.014, 0.02, 0.2), steel, 0, 0.072, 0.24);
      add(box(0.022, 0.018, 0.03), darkSteel, 0, 0.045, 0.345);
      add(box(0.012, 0.012, 0.02), steel, 0, 0.085, 0.33);
      add(box(0.03, 0.04, 0.05), darkSteel, 0, 0.068, -0.02, -0.5, 0, 0);
      add(box(0.012, 0.05, 0.06), woodDark, 0, 0.085, -0.045, -0.7, 0, 0);
      add(box(0.04, 0.13, 0.062), wood, 0, -0.04, -0.035, 0.32, 0, 0);
      add(box(0.042, 0.05, 0.066), woodLight, 0, -0.02, -0.02, 0.32, 0, 0);
      add(cylX(0.013, 0.044), brass, 0, -0.07, -0.05);
      triggerGuard(0.065, -0.015, 1.0);
      break;
    }
    case 'shotgun': {
      // Short pump shotgun: double tube, ribbed fore-end, stock with recoil pad, shell carrier.
      add(cylZ(0.021, 0.56, 12), gunmetal, 0, 0.052, 0.34);
      add(cylZ(0.02, 0.46, 12), darkSteel, 0, 0.006, 0.3);
      add(box(0.05, 0.052, 0.22), polymer, 0, 0.006, 0.26);
      for (const z of [0.17, 0.21, 0.25, 0.29, 0.33, 0.37]) add(box(0.054, 0.056, 0.012), black, 0, 0.006, z);
      add(box(0.048, 0.075, 0.26), gunmetal, 0, 0.005, 0.02);
      add(box(0.05, 0.05, 0.09), black, 0, 0.008, 0.07);
      for (let i = 0; i < 4; i++) add(cylX(0.011, 0.012, 8), mat(0xa53a2c, 0.6, 0.1), 0.03, 0.01, dateOffset(i));
      add(box(0.05, 0.08, 0.3), wood, 0, -0.005, -0.24, 0.14, 0, 0);
      add(box(0.052, 0.13, 0.04), rubber, 0, -0.045, -0.4, 0.14, 0, 0);
      add(box(0.046, 0.06, 0.11), wood, 0, 0.008, -0.06, 0.14, 0, 0);
      add(box(0.014, 0.012, 0.03), steel, 0, 0.074, 0.6);
      add(box(0.036, 0.04, 0.06), steel, 0, 0.04, -0.1, 0.14, 0, 0);
      triggerGuard(0.12, -0.03, 1.15);
      break;
    }
    case 'smg': {
      // Boxy receiver, stick magazine, folding wire stock, top rail, sight.
      add(box(0.044, 0.07, 0.26), gunmetal, 0, 0.045, 0.1);
      add(box(0.046, 0.022, 0.22), darkSteel, 0, 0.088, 0.1);
      for (const z of [0.0, 0.05, 0.1, 0.15, 0.2]) add(box(0.05, 0.016, 0.018), darkSteel, 0, 0.104, z);
      add(cylZ(0.013, 0.14, 10), gunmetal, 0, 0.05, 0.28);
      add(cylZ(0.018, 0.035, 10), black, 0, 0.05, 0.355);
      add(box(0.034, 0.16, 0.052), polymer, 0, -0.06, 0.15, -0.14, 0, 0);
      add(box(0.036, 0.022, 0.055), black, 0, -0.135, 0.14, -0.14, 0, 0);
      add(box(0.03, 0.13, 0.05), polymer, 0, -0.05, 0.0, 0.3, 0, 0);
      add(box(0.03, 0.1, 0.035), brass, 0, -0.03, 0.225, 0.35, 0, 0);
      add(box(0.02, 0.02, 0.02), darkSteel, 0, 0.122, 0.3);
      add(box(0.008, 0.03, 0.01), darkSteel, 0, 0.125, 0.3);
      add(box(0.01, 0.03, 0.02), darkSteel, 0, 0.125, 0.0);
      // folding wire stock
      add(cylZ(0.008, 0.2, 6), darkSteel, -0.018, 0.045, -0.12);
      add(cylZ(0.008, 0.2, 6), darkSteel, 0.018, 0.045, -0.12);
      add(box(0.048, 0.06, 0.016), rubber, 0, 0.035, -0.225);
      add(box(0.05, 0.02, 0.03), gunmetal, 0, 0.085, 0.0);
      triggerGuard(0.065, -0.012, 1.0);
      break;
    }
    case 'rifle': {
      // Long barrel, handguard, pistol grip, fixed stock, magazine, iron sights with carry handle.
      add(box(0.042, 0.07, 0.34), gunmetal, 0, 0.045, 0.1);
      add(box(0.046, 0.022, 0.3), darkSteel, 0, 0.088, 0.1);
      for (const z of [0.0, 0.06, 0.12, 0.18, 0.24]) add(box(0.048, 0.012, 0.014), slabDetail(), 0, 0.104, z);
      add(box(0.052, 0.058, 0.26), wood, 0, 0.045, 0.38);
      for (const z of [0.28, 0.34, 0.4, 0.46]) add(box(0.056, 0.062, 0.016), woodDark, 0, 0.045, z);
      add(cylZ(0.014, 0.36, 10), gunmetal, 0, 0.048, 0.66);
      add(cylZ(0.019, 0.05, 10), darkSteel, 0, 0.048, 0.86);
      add(box(0.02, 0.03, 0.03), darkSteel, 0, 0.085, 0.86);
      add(box(0.02, 0.04, 0.02), darkSteel, 0, 0.092, 0.3);
      add(box(0.03, 0.03, 0.03), darkSteel, 0, 0.092, 0.0);
      add(box(0.03, 0.07, 0.05), gunmetal, 0, -0.015, 0.1);
      add(box(0.036, 0.17, 0.07), gunmetal, 0, -0.075, 0.138, -0.2, 0, 0);
      add(box(0.036, 0.02, 0.075), black, 0, -0.16, 0.125, -0.2, 0, 0);
      add(box(0.03, 0.13, 0.05), polymer, 0, -0.055, -0.01, 0.32, 0, 0);
      add(box(0.05, 0.09, 0.34), wood, 0, 0.0, -0.24, 0.1, 0, 0);
      add(box(0.052, 0.13, 0.04), rubber, 0, -0.03, -0.41, 0.1, 0, 0);
      add(box(0.054, 0.03, 0.1), woodDark, 0, 0.045, -0.06, 0.1, 0, 0);
      add(box(0.014, 0.022, 0.11), steel, 0, 0.05, 0.7);
      triggerGuard(0.06, -0.012, 1.0);
      break;
    }
    case 'vest': {
      // Folded padded vest display (body item).
      add(box(0.42, 0.06, 0.5), leather, 0, 0.03, 0);
      add(box(0.4, 0.05, 0.3), pad, 0, 0.085, -0.06);
      for (const x of [-0.12, 0, 0.12]) add(box(0.1, 0.05, 0.26), leather, x, 0.13, -0.06);
      add(box(0.48, 0.02, 0.06), mat(0x22252a, 0.9, 0.05), 0, 0.065, 0.2);
      add(box(0.05, 0.02, 0.05), brass, 0, 0.07, 0.2);
      break;
    }
    case 'heavy_coat': {
      // Folded long work coat display (body item).
      add(box(0.5, 0.07, 0.42), coat, 0, 0.035, 0);
      add(box(0.48, 0.06, 0.3), mat(0x4a3d2e, 0.94, 0.02), 0, 0.1, 0.02);
      add(box(0.1, 0.08, 0.34), mat(0x43372a, 0.94, 0.02), -0.2, 0.09, 0.0);
      add(box(0.1, 0.08, 0.34), mat(0x43372a, 0.94, 0.02), 0.2, 0.09, 0.0);
      for (const z of [-0.06, 0.02, 0.1]) add(box(0.03, 0.012, 0.03), brass, 0, 0.135, z);
      break;
    }
    case 'riot_shield': {
      // Clear shield with steel rim, viewport slit, handle and forearm strap; held out front.
      const shield = new THREE.Group(); shield.name = 'shield';
      const rim = steel;
      shield.add(new THREE.Mesh(box(0.56, 0.98, 0.03), mat(0xb9d4e2, 0.12, 0.1)));
      const clear = new THREE.MeshStandardMaterial({ color: 0xcfe6f1, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.42 });
      const pane = shield.children[0] as THREE.Mesh;
      pane.material = clear; pane.castShadow = false;
      const frameTop = new THREE.Mesh(box(0.6, 0.05, 0.05), rim); frameTop.position.set(0, 0.49, 0);
      const frameBot = new THREE.Mesh(box(0.6, 0.05, 0.05), rim); frameBot.position.set(0, -0.49, 0);
      const frameL = new THREE.Mesh(box(0.05, 0.98, 0.05), rim); frameL.position.set(-0.28, 0, 0);
      const frameR = new THREE.Mesh(box(0.05, 0.98, 0.05), rim); frameR.position.set(0.28, 0, 0);
      const slit = new THREE.Mesh(box(0.3, 0.09, 0.06), darkSteel); slit.position.set(0, 0.3, 0);
      const band = new THREE.Mesh(box(0.44, 0.12, 0.04), fabricVest); band.position.set(0, 0.02, 0.035);
      const handle = new THREE.Mesh(box(0.05, 0.2, 0.07), rubber); handle.position.set(0.08, 0.0, -0.06);
      const boltT = new THREE.Mesh(cylX(0.02, 0.06), brass); boltT.position.set(0.08, 0.08, -0.05);
      const boltB = new THREE.Mesh(cylX(0.02, 0.06), brass); boltB.position.set(0.08, -0.08, -0.05);
      shield.add(frameTop, frameBot, frameL, frameR, slit, band, handle, boltT, boltB);
      const word = new THREE.Mesh(box(0.34, 0.06, 0.012), mat(0xd9dde0, 0.6, 0.1)); word.position.set(0, -0.3, 0.02); shield.add(word);
      shield.position.set(0, 0.15, 0.34); shield.rotation.x = -0.06;
      g.add(shield);
      break;
    }
    default:
      // Bare hands: an empty group.
      break;
  }
  return g;
}

function dateOffset(i: number): number { return 0.0 + i * 0.018; }
function slabDetail(): THREE.Material { return PAL.darkSteel; }

/** Show or hide the weapon held in a character's right hand. */
export function setHeldWeapon(rig: HumanoidRig, id: string | null): void {
  const arm = rig.armR as THREE.Group & { userData: { held?: THREE.Object3D } };
  if (!arm) return;
  if (arm.userData.held) { arm.remove(arm.userData.held); arm.userData.held = undefined; }
  if (!id) return;
  const def = WEAPON_DEFS[id];
  if (!def || def.slot !== 'hand') return;
  const mesh = createWeaponMesh(id);
  mesh.position.set(0, -0.6, 0.05);
  mesh.userData.noMerge = true;
  arm.add(mesh);
  arm.userData.held = mesh;
}
