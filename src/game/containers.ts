import { ammoLootItem, cashLootItem, lootItemFromId, lootRng } from './loot';
import type { NpcInvItem } from './types';

// ── Loot containers: trash cans, dumpsters, lockers, crates, drawers, wardrobes… ──
// Contents are rolled once from a seed built from the container key. The result is
// stored in cw.storage['box:<key>'] the first time the container is opened, so a
// container never re-rolls and anything left inside stays there.

export type ContainerKind =
  | 'trash' | 'dumpster' | 'locker' | 'crate' | 'cart'
  | 'drawer' | 'fridge' | 'medicine' | 'wardrobe' | 'toolbox' | 'safe';

export interface ContainerRoll { key: string; kind: ContainerKind; rich?: number; }

// Tools hidden in prison containers. They are always there, so every escape route can be worked
// by a player who searches around and works out which tool fits which job. The bag keeps them.
const PRISON_TOOL_DROPS: Record<string, string[]> = {
  'box:prison:cell_bin': ['spoon', 'lighter'],
  'box:prison:corridor_bin_e': ['paper_clip'],
  'box:prison:corridor_bin_w': ['bobby_pin'],
  'box:prison:yard_bin_1': ['pen'],
  'box:prison:yard_bin_2': ['pencil'],
  'box:prison:yard_dumpster': ['shovel'],
  'box:prison:caf_bin_1': ['spoon'],
  'box:prison:caf_bin_2': ['bobby_pin'],
  'box:prison:kitchen_crate': ['ice_pick', 'spoon'],
  'box:prison:laundry_cart': ['bobby_pin', 'pen'],
  'box:prison:workshop_crate_1': ['chisel', 'hammer'],
  'box:prison:workshop_crate_2': ['screwdriver', 'hacksaw'],
  'box:prison:gym_locker': ['coat_hanger'],
  'box:prison:dock_dumpster': ['rope', 'crowbar'],
  'box:prison:dock_crate': ['rope'],
  'box:prison:checkpoint_locker': ['pliers', 'pen'],
  'box:prison:checkpoint_bin': ['paper_clip'],
  'box:prison:cutlery_tray': ['spoon'],
  'box:prison:maint_shelf': ['trowel', 'chisel'],
};

/** Roll the contents of one container. Deterministic for a given key. */
export function containerLoot(key: string, kind: ContainerKind, opts: { rich?: number } = {}): NpcInvItem[] {
  const rnd = lootRng('box:' + key);
  const chance = (p: number): boolean => rnd() < p;
  const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const money = (lo: number, hi: number): number => Math.round(lo + rnd() * Math.max(0, hi - lo));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length) % arr.length];
  const out: NpcInvItem[] = [];

  const item = (id: string, qty = 1): void => {
    const row = lootItemFromId(id, qty); if (!row) return;
    const ex = out.find((i) => i.slot === 'item' && i.id === id);
    if (ex) { ex.qty += qty; return; }
    out.push(row);
  };
  const cash = (lo: number, hi: number): void => { const n = money(lo, hi); if (n >= 1) out.push(cashLootItem(n)); };
  const ammo = (lo: number, hi: number): void => { const n = int(lo, hi); if (n >= 1) out.push(ammoLootItem(n)); };

  switch (kind) {
    case 'trash': {
      // prison bins and yard cans: wrappers, butts, loose change and the odd useful thing
      const n = int(2, 4);
      for (let i = 0; i < n; i++) item(pick(['ticket_stub', 'coins', 'lighter', 'cigarettes', 'chocolate_bar', 'apple', 'notebook', 'letter', 'energy_bar', 'novel']), 1);
      if (chance(0.3)) cash(1, 7);
      if (chance(0.1)) item(pick(['bandage', 'painkillers']));
      if (chance(0.07)) item(pick(['lockpick', 'phone']), 1);
      break;
    }
    case 'dumpster': {
      // big skip: heavier junk, thrown-out clothes and the occasional valuable
      const n = int(3, 6);
      for (let i = 0; i < n; i++) item(pick(['jacket', 'work_shirt', 'canvas_bag', 'wallet', 'energy_bar', 'ration_pack', 'water_bottle', 'coins', 'cigarettes', 'lighter', 'sunglasses', 'notebook', 'novel', 'ticket_stub']), 1);
      if (chance(0.35)) cash(2, 24);
      if (chance(0.2)) item(pick(['first_aid', 'bandage']));
      if (chance(0.12)) item(pick(['lockpick', 'phone', 'keys_house']), 1);
      if (chance(0.08)) item(pick(['stolen_watch', 'stolen_jewelry']));
      break;
    }
    case 'locker': {
      // gym and staff lockers: work clothes, wash bag, a little cash and a photo
      if (chance(0.7)) item(pick(['work_shirt', 'jacket']));
      if (chance(0.5)) item(pick(['lighter', 'cigarettes']));
      if (chance(0.4)) cash(2, 28);
      if (chance(0.35)) item(pick(['photo', 'letter', 'ticket_stub', 'notebook']));
      if (chance(0.25)) item(pick(['bandage', 'painkillers', 'first_aid']));
      if (chance(0.2)) item(pick(['watch_steel', 'sunglasses', 'coffee']));
      if (chance(0.12)) item(pick(['smartphone', 'keys_house', 'phone']), 1);
      if (chance(0.08)) item('lockpick');
      break;
    }
    case 'crate': {
      // supply crates: rations, water, medical stores and tools
      const n = int(2, 5);
      for (let i = 0; i < n; i++) item(pick(['ration_pack', 'water_bottle', 'energy_bar', 'bandage', 'first_aid', 'flashlight', 'wrench', 'tool_kit', 'coffee', 'work_shirt', 'sandwich']), 1);
      if (chance(0.3)) cash(3, 32);
      if (chance(0.15)) item('painkillers', int(1, 2));
      if (chance(0.1)) ammo(2, 6);
      if (chance(0.1)) item('cigarettes');
      break;
    }
    case 'cart': {
      // laundry cart: linen, uniforms and what fell out of pockets
      item('work_shirt', int(1, 2));
      if (chance(0.6)) item('jacket');
      if (chance(0.5)) item(pick(['coins', 'lighter', 'ticket_stub', 'letter']));
      if (chance(0.35)) cash(1, 18);
      if (chance(0.25)) item(pick(['cigarettes', 'bandage', 'notebook']));
      if (chance(0.12)) item(pick(['wallet', 'phone', 'watch_steel']), 1);
      break;
    }
    case 'drawer': {
      // kitchen drawers in a home: odd bits, receipts, batteries and a few notes
      const n = int(1, 4);
      for (let i = 0; i < n; i++) item(pick(['coins', 'lighter', 'notebook', 'letter', 'photo', 'ticket_stub', 'flashlight', 'cutters', 'novel']), 1);
      if (chance(0.7)) cash(4, 46 + (opts.rich ?? 0) * 25);
      if (chance(0.2)) item('gift_card');
      if (chance(0.15)) item(pick(['bandage', 'painkillers']));
      break;
    }
    case 'fridge': {
      const n = int(2, 5);
      for (let i = 0; i < n; i++) item(pick(['apple', 'sandwich', 'water_bottle', 'energy_bar', 'chocolate_bar', 'ration_pack', 'coffee']), 1);
      if (chance(0.3)) item('water_bottle', 2);
      break;
    }
    case 'medicine': {
      if (chance(0.85)) item('bandage', int(1, 2));
      if (chance(0.7)) item('painkillers', int(1, 2));
      if (chance(0.45)) item('first_aid');
      if (out.length === 0) item('bandage');
      break;
    }
    case 'wardrobe': {
      const n = int(2, 4);
      for (let i = 0; i < n; i++) item(pick(['jacket', 'work_shirt', 'sunglasses', 'canvas_bag', 'wallet', 'novel', 'photo', 'letter']), 1);
      if (chance(0.3)) item('watch_steel');
      if (chance(0.25)) cash(3, 30 + (opts.rich ?? 0) * 20);
      if (chance(0.14)) item('smartphone');
      if (chance(0.1)) item('jewelry_ring');
      break;
    }
    case 'toolbox': {
      const n = int(1, 3);
      for (let i = 0; i < n; i++) item(pick(['wrench', 'cutters', 'tool_kit', 'flashlight', 'lighter', 'coins']), 1);
      if (chance(0.25)) cash(2, 18);
      if (chance(0.15)) item('lockpick');
      if (chance(0.08)) ammo(2, 5);
      break;
    }
    case 'safe': {
      const r = opts.rich ?? 0;
      cash(60 + r * 45, 260 + r * 140);
      if (chance(0.5)) item(pick(['jewelry_ring', 'watch_gold']));
      if (chance(0.35)) item(pick(['rare_stamp', 'lucky_coin', 'casino_chip']));
      if (chance(0.3)) item('gift_card');
      if (chance(0.2)) item(pick(['lockpick', 'phone']), 1);
      if (chance(0.15)) item('business_docs');
      break;
    }
  }
  const fixed = PRISON_TOOL_DROPS[key];
  if (fixed) for (const id of fixed) item(id, 1);
  for (let i = 0; i < out.length; i++) out[i].uid = key + ':' + i;
  return out;
}
