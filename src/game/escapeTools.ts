import type { InventoryItem } from './types';

// ── Escape tools ──────────────────────────────────────────────────────────
// An escape step asks for a skill, not a named item. Any tool with that skill works:
// anything that digs opens a dig step, anything that breaks concrete opens a break step.
// The player is never told which skill a step needs or where a tool is kept.
// All content is fictional game fiction inside a game world.

export type ToolSkill =
  | 'dig'    // spoon, trowel, shovel: soil, sand, rubble, loose ground
  | 'break'  // ice pick, chisel, hammer, crowbar: concrete, brick, plaster, locks
  | 'cut'    // cutters, hacksaw, pliers: wire, straps, ties, chains, cloth
  | 'pry'    // crowbar, chisel, hammer, wrench, screwdriver: levering plates, grates, nails
  | 'turn'   // wrench, pliers, tool kit: bolts, nuts, collars, valves
  | 'screw'  // screwdriver, tool kit: screws, panels, brackets
  | 'pick'   // lockpick, bobby pin, paper clip, screwdriver: padlocks, drawers, cabinets
  | 'light'  // flashlight, lighter: reading and working in the dark, sparks
  | 'rope'   // rope, knotted sheet rope: climbing over walls and roofs
  | 'write'  // pen, pencil: filling in and signing papers
  | 'reach'; // coat hanger, paper clip: hooking things out of reach

export interface ToolItemDef {
  id: string; name: string; desc: string; skills: ToolSkill[]; value: number; weight: number; glyph: string;
}

/** New tools added to ITEM_DEFS by data.ts. */
export const TOOL_ITEMS: ToolItemDef[] = [
  { id: 'spoon', name: 'Cafeteria Spoon', desc: 'A steel spoon from the dining hall. The bowl bends, but the edge still digs.', skills: ['dig'], value: 2, weight: 0.06, glyph: '🥄' },
  { id: 'trowel', name: "Mason's Trowel", desc: 'A pointed steel trowel from the maintenance stores.', skills: ['dig', 'pry'], value: 18, weight: 0.3, glyph: '🔪' },
  { id: 'shovel', name: 'Folding Shovel', desc: 'A short folding entrenching shovel.', skills: ['dig'], value: 35, weight: 1.1, glyph: '🪏' },
  { id: 'ice_pick', name: 'Ice Pick', desc: 'A wooden-handled ice pick from the kitchen.', skills: ['break', 'pry'], value: 14, weight: 0.15, glyph: '🧊' },
  { id: 'chisel', name: 'Cold Chisel', desc: 'A short steel cold chisel for masonry.', skills: ['break', 'pry'], value: 20, weight: 0.35, glyph: '🔨' },
  { id: 'hammer', name: 'Claw Hammer', desc: 'A claw hammer with a taped handle.', skills: ['break', 'pry'], value: 22, weight: 0.6, glyph: '🔨' },
  { id: 'crowbar', name: 'Crowbar', desc: 'A flat steel bar with a hooked end.', skills: ['pry', 'break'], value: 34, weight: 1.2, glyph: '🪓' },
  { id: 'screwdriver', name: 'Screwdriver', desc: 'A flat-head screwdriver with a chipped handle.', skills: ['screw', 'pry', 'pick'], value: 12, weight: 0.12, glyph: '🪛' },
  { id: 'hacksaw', name: 'Hacksaw', desc: 'A small hacksaw with a worn blade.', skills: ['cut'], value: 26, weight: 0.5, glyph: '🪚' },
  { id: 'pliers', name: "Linesman's Pliers", desc: 'Steel pliers with taped grips.', skills: ['turn', 'cut'], value: 16, weight: 0.3, glyph: '🔧' },
  { id: 'bobby_pin', name: 'Bobby Pins', desc: 'A card of bent bobby pins. One is already straight.', skills: ['pick'], value: 3, weight: 0.02, glyph: '📎' },
  { id: 'paper_clip', name: 'Paper Clip', desc: 'A large paper clip, bent out of shape.', skills: ['pick', 'reach'], value: 1, weight: 0.01, glyph: '📎' },
  { id: 'coat_hanger', name: 'Wire Coat Hanger', desc: 'A steel wire coat hanger, good for hooking things that are out of reach.', skills: ['reach'], value: 4, weight: 0.08, glyph: '🪝' },
  { id: 'rope', name: 'Nylon Rope', desc: 'A coil of thin but strong nylon rope.', skills: ['rope'], value: 40, weight: 0.9, glyph: '🪢' },
  { id: 'sheet_rope', name: 'Knotted Sheet Rope', desc: 'A rope braided from torn bed sheets, knotted hard.', skills: ['rope'], value: 8, weight: 1.1, glyph: '🪢' },
  { id: 'pen', name: 'Ballpoint Pen', desc: 'A blue ballpoint pen with a clear barrel.', skills: ['write'], value: 2, weight: 0.02, glyph: '🖊️' },
  { id: 'pencil', name: 'Pencil Stub', desc: 'A short pencil worn down to the last inch.', skills: ['write'], value: 1, weight: 0.01, glyph: '✏️' },
];

/** Every item that counts as a tool, keyed by item id. Includes the tools the game already had. */
export const TOOL_SKILLS: Record<string, ToolSkill[]> = {
  wrench: ['turn', 'pry'],
  cutters: ['cut'],
  lockpick: ['pick'],
  flashlight: ['light'],
  tool_kit: ['turn', 'screw', 'pry'],
  lighter: ['light'],
  ...Object.fromEntries(TOOL_ITEMS.map((t) => [t.id, t.skills] as const)),
};

/** True when the bag holds at least one tool with this skill. */
export function bagHasSkill(inventory: Pick<InventoryItem, 'id' | 'qty'>[], skill: ToolSkill): boolean {
  for (const it of inventory) {
    if (it.qty > 0 && TOOL_SKILLS[it.id]?.includes(skill)) return true;
  }
  return false;
}
