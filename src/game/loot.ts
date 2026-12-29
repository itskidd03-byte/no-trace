import * as DATA from './data';
import * as WP from './weapons';
import type { InventoryItem, LootKind, NPCDef, NpcInvItem } from './types';

// ── NPC inventories, loot metadata and carry weight ────────────────────────
// Every NPC gets its inventory when it is created. The generator is seeded from
// the NPC id, so the same person carries the same things on every load.
// Nothing here is random at search time: searching only moves items that exist.

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const round2 = (v: number): number => Math.round(v * 100) / 100;

export const BASE_CAPACITY = 12;       // kg before fitness is added
export const AMMO_ROUND_KG = 0.012;
export const AMMO_ROUND_VALUE = 4;

/** Small deterministic RNG (mulberry32) seeded from a string. */
export function lootRng(seed: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lootKindLabel(k: LootKind): string {
  switch (k) {
    case 'money': return 'Money';
    case 'personal': return 'Personal';
    case 'weapon': return 'Weapon';
    case 'equipment': return 'Protection';
    case 'utility': return 'Equipment';
    case 'food': return 'Food';
    case 'medical': return 'Medical';
    case 'document': return 'Document';
    case 'collectible': return 'Collectible';
    case 'contraband': return 'Contraband';
  }
}

// ── Item metadata for bag items ────────────────────────────────────────────
const KIND_WEIGHT: Record<string, number> = { food: 0.25, tool: 0.5, contraband: 0.2, clothing: 0.7, misc: 0.15 };
const KIND_LOOT: Record<string, LootKind> = { food: 'food', tool: 'utility', contraband: 'contraband', clothing: 'personal', misc: 'personal' };
const KIND_GLYPH: Record<string, string> = { food: '🥪', tool: '🔧', contraband: '💊', clothing: '👕', misc: '📦' };
// Overrides for the original item catalogue (no weight or glyph stored in old saves).
const ITEM_WEIGHT: Record<string, number> = {
  energy_bar: 0.07, water_bottle: 0.5, sandwich: 0.25, coffee: 0.25, cigarettes: 0.03, phone: 0.15, lockpick: 0.2,
  wrench: 1.8, cutters: 1.2, bandage: 0.1, painkillers: 0.05, flashlight: 0.15, tool_kit: 2.2,
  stolen_watch: 0.1, stolen_camera: 0.8, stolen_jewelry: 0.25,
};
const ITEM_LOOT: Record<string, LootKind> = { phone: 'personal', bandage: 'medical', painkillers: 'medical', flashlight: 'utility', stolen_watch: 'contraband', stolen_camera: 'contraband', stolen_jewelry: 'contraband' };
const ITEM_GLYPH: Record<string, string> = {
  energy_bar: '🍫', water_bottle: '💧', sandwich: '🥪', coffee: '☕', cigarettes: '🚬', phone: '📱', lockpick: '🗝',
  wrench: '🔧', cutters: '✂', bandage: '🩹', painkillers: '💊', flashlight: '🔦', tool_kit: '🧰',
  stolen_watch: '⌚', stolen_camera: '📷', stolen_jewelry: '💎',
};

export function bagItemWeight(id: string, kind: string): number {
  return DATA.ITEM_DEFS[id]?.weight ?? ITEM_WEIGHT[id] ?? KIND_WEIGHT[kind] ?? 0.2;
}
export function bagItemCategory(id: string, kind: string): LootKind {
  return ITEM_LOOT[id] ?? KIND_LOOT[kind] ?? 'personal';
}
export function bagItemGlyph(id: string, kind: string): string {
  return DATA.ITEM_DEFS[id]?.glyph ?? ITEM_GLYPH[id] ?? KIND_GLYPH[kind] ?? '📦';
}

/** Bag item -> loot row (for storing, dropping or inspecting). */
export function itemFromBag(it: InventoryItem): NpcInvItem {
  return {
    uid: '', slot: 'item', id: it.id, qty: Math.max(1, it.qty), name: it.name, desc: it.desc,
    category: bagItemCategory(it.id, it.kind), weight: bagItemWeight(it.id, it.kind), value: it.value, glyph: bagItemGlyph(it.id, it.kind),
  };
}

/** A fresh catalogue item -> loot row. */
export function lootItemFromId(id: string, qty = 1): NpcInvItem | null {
  const d = DATA.ITEM_DEFS[id]; if (!d) return null;
  const kind = d.kind;
  return {
    uid: '', slot: 'item', id, qty: Math.max(1, qty), name: d.name, desc: d.desc,
    category: bagItemCategory(id, kind), weight: bagItemWeight(id, kind), value: d.value, glyph: bagItemGlyph(id, kind),
  };
}

export function cashLootItem(amount: number): NpcInvItem {
  return { uid: '', slot: 'cash', id: '', qty: Math.max(1, Math.round(amount)), name: 'Cash', desc: 'Paper money, still folded where it sat in a pocket.', category: 'money', weight: 0, value: Math.max(1, Math.round(amount)), glyph: '💵' };
}

export function ammoLootItem(n: number): NpcInvItem {
  const qty = Math.max(1, Math.round(n));
  return { uid: '', slot: 'ammo', id: '', qty, name: qty + ' rounds', desc: 'Loose ammunition, rattling together in a pocket or pouch.', category: 'utility', weight: AMMO_ROUND_KG, value: AMMO_ROUND_VALUE, glyph: '••' };
}

export const WEAPON_WEIGHTS: Record<string, number> = {
  shank: 0.2, pipe: 1.6, baton: 0.9, tire_iron: 2.4, utility_knife: 0.15, stun_baton: 0.6,
  pistol: 0.9, revolver: 1.1, shotgun: 3.2, vest: 2.6, heavy_coat: 2.0,
};

function weaponLootKind(d: WP.WeaponDef): LootKind {
  if (d.slot === 'body' || d.category === 'protective') return 'equipment';
  if (d.category === 'utility') return 'utility';
  return 'weapon';
}

/** A carried weapon or protective item -> loot row. */
export function weaponLootItem(inst: { id: string; durability: number }): NpcInvItem | null {
  const d = WP.WEAPON_DEFS[inst.id]; if (!d) return null;
  const cond = clamp(Math.round(inst.durability), 0, d.maxDurability);
  const wear = 0.35 + 0.65 * (cond / Math.max(1, d.maxDurability));
  return {
    uid: '', slot: 'weapon', id: d.id, qty: 1, cond, name: d.name, desc: d.desc,
    category: weaponLootKind(d), weight: WEAPON_WEIGHTS[d.id] ?? 1, value: Math.round(d.value * wear), glyph: d.glyph,
  };
}

/** Total kg of one loot row. Cash is weightless. */
export function lootItemWeight(it: NpcInvItem): number {
  if (it.slot === 'cash') return 0;
  return round2(Math.max(0, it.weight) * Math.max(1, it.qty));
}

/** kg the player carries: bag items, weapons, worn protection and rounds. */
export function bagWeight(inv: InventoryItem[], weapons: { id: string; durability: number }[], armor: { id: string } | null, ammo: number): number {
  let w = 0;
  for (const it of inv) w += bagItemWeight(it.id, it.kind) * Math.max(1, it.qty);
  for (const wp of weapons) w += WEAPON_WEIGHTS[wp.id] ?? 1;
  if (armor) w += WEAPON_WEIGHTS[armor.id] ?? 1;
  w += Math.max(0, ammo) * AMMO_ROUND_KG;
  return Math.round(w * 10) / 10;
}

/** Carry limit in kg. Fitness adds up to 10 kg on top of the base. */
export function carryCapacity(fitness: number): number {
  return Math.round((BASE_CAPACITY + clamp(fitness, 0, 100) * 0.1) * 10) / 10;
}

/** Display price of a loot row (whole stack). */
export function lootStackValue(it: NpcInvItem): number { return it.slot === 'cash' ? Math.round(it.qty) : Math.round(it.value * Math.max(1, it.qty)); }

// ── Inventory generation ───────────────────────────────────────────────────
/**
 * Build the personal inventory of one NPC. Deterministic: same NPC id, same items.
 * Depends on occupation, wealth, personality, mode and known role flags.
 */
export function genNpcInventory(def: NPCDef, seed = 0): NpcInvItem[] {
  const rnd = lootRng('npc-inv:' + def.id + ':' + seed);
  const chance = (p: number): boolean => rnd() < p;
  const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const money = (lo: number, hi: number): number => Math.round(lo + rnd() * Math.max(0, hi - lo));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length) % arr.length];
  const out: NpcInvItem[] = [];

  const addItem = (id: string, qty = 1): void => {
    const row = lootItemFromId(id, qty); if (!row) return;
    const ex = out.find((i) => i.slot === 'item' && i.id === id);
    if (ex) { ex.qty += qty; return; }
    out.push(row);
  };
  const addWeapon = (id: string, condPct = 0.8): void => {
    const d = WP.WEAPON_DEFS[id]; if (!d) return;
    if (out.some((i) => i.slot === 'weapon' && i.id === id)) return;
    const cond = Math.max(1, Math.round(d.maxDurability * clamp(condPct + (rnd() - 0.5) * 0.24, 0.3, 1)));
    const row = weaponLootItem({ id, durability: cond }); if (row) out.push(row);
  };
  const addCash = (lo: number, hi: number): void => { const n = money(lo, hi); if (n >= 1) out.push(cashLootItem(n)); };
  const addAmmo = (lo: number, hi: number): void => { const n = int(lo, hi); if (n >= 1) out.push(ammoLootItem(n)); };

  const role = def.role.toLowerCase();
  const persona = def.personality ?? { greed: 0.4, aggression: 0.4 };
  const guard = !!def.isGuard || /officer|guard|captain|patrol|warden|sheriff|deputy|security/.test(role);
  const criminal = !!def.isUnderworld || !!def.isDealer || /hustler|dealer|thief|robber|enforcer|gang|bookie|fence|smuggler|runner/.test(role) || /contraband|smuggl|black market|shakedown/.test(def.bio.toLowerCase());
  const medical = /doctor|nurse|physician|medic|paramedic|dentist|surgeon|pharmacist/.test(role);
  const trades = /mechanic|garage|cook|chef|worker|dock|warehouse|electrician|plumber|carpenter|janitor|cleaner|mover|trucker|driver|builder|labourer|laborer|welder|painter|handyman|porter|delivery|kitchen|laundry|workshop|yard crew/.test(role);
  const white = /owner|manager|banker|broker|director|executive|agent|lawyer|attorney|accountant|pawnbroker|realtor|proprietor|boss|clothier/.test(role);
  const clerk = /clerk|attendant|cashier|barista|server|waiter|bartender|receptionist|sales|vendor|assistant/.test(role);
  const student = /student/.test(role);
  const retired = /retired|pensioner/.test(role);
  const senior = /captain|sergeant|lieutenant|chief|warden|inspector|manager|banker|owner|broker|director/.test(role) || def.id === 'dana';
  const wealth = clamp((persona.greed ?? 0.4) * 0.5 + (white ? 0.4 : 0) + (medical ? 0.3 : 0) + (def.isUnderworld ? 0.25 : 0) + (clerk ? 0.1 : 0) + (trades ? 0.05 : 0), 0, 1);
  const grit = clamp(persona.aggression ?? 0.4, 0, 1);

  if (guard) {
    // ── Officers and guards: workplace kit, cuffs, keys, a baton, lunch, a little personal money
    addCash(14, 48 + wealth * 45);
    if (chance(0.72)) addItem('keycard');
    if (chance(0.5)) addItem('keys_house');
    if (chance(0.45)) addItem('keys_car');
    addWeapon('baton', 0.78);
    if (chance(0.62)) addAmmo(2, 6);
    if (chance(0.45)) addItem('cuffs');
    if (chance(0.42)) addItem('flashlight');
    if (chance(0.35)) addItem('lighter');
    if (chance(0.32)) addItem('smartphone');
    if (chance(0.3)) addItem('watch_steel');
    if (chance(0.16)) addItem('sunglasses');
    if (chance(0.42)) addItem(pick(['coffee', 'sandwich', 'energy_bar']));
    if (chance(0.22)) addItem('first_aid');
    if (chance(0.28)) addItem('notebook');
    if (chance(0.1)) addItem(pick(['photo', 'letter', 'lucky_coin']));
    if (senior) {
      if (chance(0.7)) addWeapon('pistol', 0.85);
      addAmmo(int(4, 10), int(4, 10));
      if (chance(0.55)) addItem('business_docs');
      if (chance(0.35)) addItem('watch_gold');
    }
    if (chance(0.2)) addWeapon('stun_baton', 0.8);
    if (chance(0.1)) addWeapon('vest', 0.85);
  } else if (def.mode === 'prison') {
    // ── Inmates: limited personal belongings, trade goods and small contraband
    if (def.id !== 'dex') addCash(0, 10 + Math.round(wealth * 26));
    if (chance(0.55)) addItem('cigarettes', int(1, 3));
    if (chance(0.45)) addItem('lighter');
    if (chance(0.55)) addItem(pick(['ration_pack', 'energy_bar', 'chocolate_bar', 'apple', 'sandwich']));
    if (chance(0.55)) addItem(pick(['photo', 'letter', 'novel', 'notebook', 'lucky_coin', 'ticket_stub']));
    if (chance(0.4)) addItem('bandage', 1); else if (chance(0.22)) addItem('painkillers', 1);
    if (chance(0.13)) addItem('phone');
    if (chance(0.09)) addItem('lockpick');
    if (chance(0.15)) addItem('coins', int(1, 4));
    if (criminal || chance(0.12 + grit * 0.12)) {
      if (chance(0.55)) addWeapon('shank', 0.72); else if (chance(0.55)) addWeapon('pipe', 0.62);
    }
    if (def.id === 'dex') { addWeapon('shank', 0.88); addItem('cigarettes', 3); addItem('phone'); addCash(20, 70); }
    if (def.id === 'mo') { addItem('letter'); addItem('lucky_coin'); addItem('novel'); }
    if (def.id === 'viktor') addItem('wrench');
    if (def.id === 'ray') addItem('ration_pack', 2);
  } else {
    // ── City NPCs
    addCash(4 + Math.round(wealth * 30 + grit * 10), 26 + Math.round(wealth * 160 + grit * 30));
    if (white || clerk) {
      if (chance(0.75)) addItem('smartphone');
      if (chance(0.6)) addItem('wallet');
      if (chance(0.65)) addItem('keys_house');
      if (chance(0.45 + wealth * 0.25)) addItem('keys_car');
      if (white && chance(0.6)) addItem('business_docs'); else if (clerk && chance(0.4)) addItem('notebook');
      if (chance(0.28)) addItem('gift_card');
      if (chance(0.25 + wealth * 0.35)) addItem('watch_gold'); else if (chance(0.35)) addItem('watch_steel');
      if (chance(0.25)) addItem('sunglasses');
      if (chance(0.3)) addItem('coffee'); else if (chance(0.25)) addItem('sandwich');
      if (chance(0.22)) addItem('laptop');
      if (chance(0.35)) addItem('lighter');
    } else if (medical) {
      if (chance(0.78)) addItem('stethoscope');
      if (chance(0.6)) addItem('smartphone');
      if (chance(0.5)) addItem('first_aid');
      if (chance(0.45)) addItem('bandage', int(1, 3));
      if (chance(0.35)) addItem('painkillers', int(1, 2));
      if (chance(0.6)) addItem('keys_house');
      if (chance(0.4)) addItem('keys_car');
      if (chance(0.25)) addItem('watch_gold'); else if (chance(0.35)) addItem('watch_steel');
      if (chance(0.4)) addItem('coffee');
      if (chance(0.22)) addItem('notebook');
      if (chance(0.15)) addItem('lighter');
    } else if (trades && !retired) {
      if (chance(0.55)) addWeapon(pick(['tire_iron', 'pipe']), 0.66);
      if (chance(0.5)) addItem('tool_kit'); else if (chance(0.5)) addItem('wrench');
      if (chance(0.42)) addItem('keys_car');
      if (chance(0.45)) addItem('keys_house');
      if (chance(0.42)) addItem('lighter');
      if (chance(0.4)) addItem('smartphone');
      if (chance(0.35)) addItem('cigarettes');
      if (chance(0.45)) addItem(pick(['sandwich', 'coffee', 'ration_pack']));
      if (chance(0.25)) addItem('flashlight');
      if (chance(0.12)) addItem('sunglasses');
      if (chance(0.18)) addItem('bandage');
    } else {
      // Street walkers, students, retirees, couriers, artists, vendors
      if (chance(0.38)) addItem('smartphone'); else if (chance(0.3)) addItem('phone');
      if (chance(0.5)) addItem('keys_house');
      if (!student && !retired && chance(0.3)) addItem('keys_car');
      if (chance(0.32)) addItem('wallet');
      if (chance(0.25)) addItem('coins', int(1, 6));
      if (chance(0.22)) addItem('lighter');
      if (chance(0.25)) addItem('cigarettes');
      if (chance(0.18)) addItem('sunglasses');
      if (student) {
        if (chance(0.65)) addItem('notebook');
        if (chance(0.45)) addItem('novel');
        if (chance(0.3)) addItem('laptop');
        if (chance(0.3)) addItem('energy_bar');
        if (chance(0.3)) addItem('ticket_stub');
      }
      if (retired) {
        if (chance(0.45)) addItem('lucky_coin');
        if (chance(0.25)) addItem('medal');
        if (chance(0.3)) addItem('sandwich');
      }
      if (chance(0.35)) addItem(pick(['sandwich', 'apple', 'chocolate_bar', 'water_bottle', 'coffee']));
      if (chance(0.32)) addItem(pick(['photo', 'letter', 'novel', 'notebook', 'ticket_stub', 'lucky_coin', 'casino_chip']));
      if (chance(0.1)) addItem(pick(['bandage', 'painkillers']));
      if (chance(0.12 + wealth * 0.2)) addItem('watch_steel');
      if (chance(0.15)) addItem('canvas_bag');
      if (/courier|artist|musician|vendor|jogger/.test(role)) {
        if (chance(0.6)) addItem('canvas_bag');
        if (chance(0.5)) addItem('energy_bar'); else if (chance(0.4)) addItem('water_bottle');
      }
    }
    if (criminal) {
      // ── Underworld extras: a weapon, rounds, trade goods and stolen stock
      const roll = rnd();
      if (roll < 0.22) addWeapon('pistol', 0.76); else if (roll < 0.32) addWeapon('revolver', 0.72);
      else if (roll < 0.52) addWeapon('utility_knife', 0.76); else if (roll < 0.74) addWeapon('pipe', 0.76);
      else if (roll < 0.86) addWeapon('shank', 0.8); else if (roll < 0.94) addWeapon('baton', 0.75);
      if (chance(0.6)) addAmmo(2, 10);
      if (chance(0.55)) addItem('cigarettes');
      if (chance(0.45)) addItem('lighter');
      if (chance(0.55)) addItem(pick(['stolen_watch', 'stolen_jewelry', 'lockpick', 'phone', 'stolen_camera', 'jewelry_ring']));
      if (chance(0.35)) addItem(pick(['stolen_watch', 'coins', 'gift_card', 'casino_chip']));
      if (chance(0.35)) addItem('canvas_bag');
      if (chance(0.35)) addItem('smartphone');
      if (chance(0.28)) addItem('sunglasses');
      addCash(40, 120 + wealth * 260);
    }
    // Personal touches for a few known city residents.
    if (def.id === 'sal') { addItem('rare_stamp'); addItem('jewelry_ring'); addItem('stolen_watch'); }
    if (def.id === 'jonah') { addItem('tool_kit'); addItem('wrench'); addItem('work_shirt'); }
    if (def.id === 'maya') { addItem('business_docs'); addItem('sandwich'); }
    if (def.id === 'tara') { addItem('work_shirt'); addItem('wallet'); }
    if (def.id === 'kofi') { addItem('ticket_stub'); addItem('casino_chip'); }
    if (def.id === 'omar') { addItem('coins', 3); addItem('gift_card'); addItem('sandwich'); }
    if (def.id === 'bea') { addItem('water_bottle'); addItem('energy_bar'); }
    if (def.id === 'june') { addItem('notebook'); addItem('photo'); }
    if (def.id === 'lena') { addItem('first_aid'); addItem('bandage', 2); }
    if (def.id === 'walter') { addItem('business_docs'); addItem('watch_gold'); }
    if (def.id === 'nadia') { addItem('stethoscope'); addItem('first_aid'); }
  }

  if (!out.length) addItem('coins', int(1, 3));
  // Stable ids so the interface, storage and saves can point at one exact item.
  for (let i = 0; i < out.length; i++) out[i].uid = def.id + ':' + i;
  return out;
}
