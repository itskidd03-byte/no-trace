import { ITEM_DEFS } from './data';
import { TOOL_SKILLS, type ToolSkill } from './escapeTools';
import { addItem, countItem, pushLog, removeItem } from './state';
import type { GameState } from './types';

// ── Tool wear and crafting ────────────────────────────────────────────────
// Every escape tool has a number of uses. Each escape step that spends a tool costs one use.
// When the uses run out the tool breaks and leaves the bag. A few recipes turn junk into
// tools, and a tool can be restored for a small cash fee at the workbench or the shop.

/** Short names for the skills, used in the crafting list. */
export const SKILL_LABELS: Record<ToolSkill, string> = {
  dig: 'dig', break: 'break', cut: 'cut', pry: 'pry', turn: 'turn',
  screw: 'screw', pick: 'pick', light: 'light', rope: 'ropes', write: 'write', reach: 'reach',
};

/** Uses each tool type lasts. Sturdy steel lasts longer than bent wire and thin pins. */
export const MAX_USES: Record<string, number> = {
  // sturdy tools
  crowbar: 14, hammer: 12, wrench: 12, tool_kit: 14, shovel: 12, cutters: 12, hacksaw: 10, pliers: 10,
  // hand tools
  chisel: 9, screwdriver: 9, trowel: 9, lockpick: 8, flashlight: 10, ice_pick: 7, lighter: 10, rope: 8,
  // improvised
  spoon: 5, bobby_pin: 4, paper_clip: 2, coat_hanger: 4, sheet_rope: 4, pen: 4, pencil: 3,
};

export const DEFAULT_USES = 6;

export function maxUses(itemId: string): number {
  return MAX_USES[itemId] ?? DEFAULT_USES;
}

function wearMap(s: GameState): Record<string, number> {
  if (!s.flags.toolWear || typeof s.flags.toolWear !== 'object') s.flags.toolWear = {};
  return s.flags.toolWear as Record<string, number>;
}

/** Uses left before the next tool of this type breaks. A fresh tool starts at maxUses. */
export function toolUsesLeft(s: GameState, itemId: string): number {
  const raw = wearMap(s)[itemId];
  const max = maxUses(itemId);
  if (typeof raw !== 'number' || !isFinite(raw)) return max;
  return Math.max(0, Math.min(max, Math.floor(raw)));
}

/** Spend one use of a tool. Returns the uses left and whether the tool broke. */
export function wearTool(s: GameState, itemId: string): { broke: boolean; left: number } {
  if (countItem(s.player.inventory, itemId) <= 0) return { broke: false, left: 0 };
  const map = wearMap(s);
  const max = maxUses(itemId);
  const left = Math.max(0, toolUsesLeft(s, itemId) - 1);
  if (left > 0) { map[itemId] = left; return { broke: false, left }; }
  // The tool breaks: one copy leaves the bag. Another copy starts fresh.
  removeItem(s.player.inventory, itemId, 1);
  if (countItem(s.player.inventory, itemId) > 0) map[itemId] = max;
  else delete map[itemId];
  const name = ITEM_DEFS[itemId]?.name ?? itemId;
  pushLog(s, `The ${name} broke. It is worn out and gone from the bag.`, 'bad');
  return { broke: true, left: 0 };
}

/** Short condition line for the bag and crafting screens. */
export function toolConditionText(left: number, max: number): string {
  if (left <= 0) return 'Broken';
  const f = left / Math.max(1, max);
  if (f <= 0.25) return `Nearly broken (${left}/${max})`;
  if (f <= 0.6) return `Worn (${left}/${max})`;
  return `Good (${left}/${max})`;
}

// ── Crafting recipes ───────────────────────────────────────────────────────
export interface RecipeInput { itemId: string; qty: number; }
export interface RecipeDef {
  id: string; name: string; desc: string;
  inputs: RecipeInput[];
  output: { itemId: string; qty: number };
}

/** Every input and output is a real item id from ITEM_DEFS. */
export const Recipes: RecipeDef[] = [
  {
    id: 'lockpick_kit', name: 'Lockpick Set', desc: 'Two bent pins filed on concrete and taped into a cloth roll. Covers picking locks.',
    inputs: [{ itemId: 'bobby_pin', qty: 1 }, { itemId: 'paper_clip', qty: 1 }], output: { itemId: 'lockpick', qty: 1 },
  },
  {
    id: 'sheet_rope', name: 'Knotted Sheet Rope', desc: 'A work shirt and a jacket torn into strips and knotted hard. Covers climbing.',
    inputs: [{ itemId: 'work_shirt', qty: 2 }, { itemId: 'jacket', qty: 1 }], output: { itemId: 'sheet_rope', qty: 1 },
  },
  {
    id: 'ice_pick', name: 'Ice Pick', desc: 'A spoon handle and straightened hanger wire, bound tight. Covers breaking and prying.',
    inputs: [{ itemId: 'spoon', qty: 1 }, { itemId: 'coat_hanger', qty: 1 }], output: { itemId: 'ice_pick', qty: 1 },
  },
  {
    id: 'wire_clips', name: 'Paper Clips', desc: 'Snip a wire coat hanger into two stiff paper clips.',
    inputs: [{ itemId: 'coat_hanger', qty: 1 }], output: { itemId: 'paper_clip', qty: 2 },
  },
  {
    id: 'bent_pins', name: 'Bobby Pins', desc: 'Bend two paper clips into a pair of bobby pins.',
    inputs: [{ itemId: 'paper_clip', qty: 2 }], output: { itemId: 'bobby_pin', qty: 1 },
  },
  {
    id: 'tool_kit', name: 'Mechanic Tool Kit', desc: 'Roll a wrench, pliers and a screwdriver together in cloth. Covers turning, screws and prying.',
    inputs: [{ itemId: 'wrench', qty: 1 }, { itemId: 'pliers', qty: 1 }, { itemId: 'screwdriver', qty: 1 }], output: { itemId: 'tool_kit', qty: 1 },
  },
];

const RECIPE_BY_ID: Record<string, RecipeDef> = Object.fromEntries(Recipes.map((r) => [r.id, r]));

export function recipeById(id: string): RecipeDef | undefined { return RECIPE_BY_ID[id]; }

export function canCraft(s: GameState, recipeId: string): { ok: boolean; reason: string } {
  const r = RECIPE_BY_ID[recipeId];
  if (!r) return { ok: false, reason: 'No such recipe.' };
  if (!ITEM_DEFS[r.output.itemId]) return { ok: false, reason: 'That item cannot be made.' };
  for (const inp of r.inputs) {
    const have = countItem(s.player.inventory, inp.itemId);
    if (have < inp.qty) {
      const name = ITEM_DEFS[inp.itemId]?.name ?? inp.itemId;
      return { ok: false, reason: `Needs ${name} x${inp.qty} (you have ${have}).` };
    }
  }
  return { ok: true, reason: '' };
}

export function craftItem(s: GameState, recipeId: string): { ok: boolean; msg: string } {
  const r = RECIPE_BY_ID[recipeId];
  const check = canCraft(s, recipeId);
  if (!check.ok || !r) return { ok: false, msg: check.reason || 'You cannot make that.' };
  for (const inp of r.inputs) removeItem(s.player.inventory, inp.itemId, inp.qty);
  addItem(s.player.inventory, r.output.itemId, r.output.qty);
  // A freshly made tool starts at full condition.
  const map = wearMap(s);
  delete map[r.output.itemId];
  const name = ITEM_DEFS[r.output.itemId]?.name ?? r.output.itemId;
  const msg = `Made ${name}${r.output.qty > 1 ? ' x' + r.output.qty : ''}.`;
  pushLog(s, msg, 'good');
  return { ok: true, msg };
}

// ── Restore a worn tool for cash ────────────────────────────────────────────
/** Small fee to bring a tool back to full condition. Under $40. */
export function sharpenCost(itemId: string): number {
  const def = ITEM_DEFS[itemId];
  const v = def ? def.value : 10;
  return Math.max(2, Math.min(38, Math.round(v * 0.2) + 3));
}

/** Top up the uses of a tool if the player can pay. `pay` returns true when the money left the player. */
export function restoreTool(s: GameState, itemId: string, pay: (amount: number) => boolean): { ok: boolean; msg: string } {
  const name = ITEM_DEFS[itemId]?.name ?? itemId;
  if (!TOOL_SKILLS[itemId] || countItem(s.player.inventory, itemId) <= 0) return { ok: false, msg: `You have no ${name} in the bag.` };
  const max = maxUses(itemId);
  const left = toolUsesLeft(s, itemId);
  if (left >= max) return { ok: false, msg: `The ${name} is already in good condition (${left}/${max}).` };
  const cost = sharpenCost(itemId);
  if (!pay(cost)) return { ok: false, msg: `Fixing the ${name} costs $${cost}. You cannot cover it.` };
  wearMap(s)[itemId] = max;
  const msg = `The ${name} is fixed up and ready (${max}/${max}). Cost $${cost}.`;
  pushLog(s, msg, 'info');
  return { ok: true, msg };
}

// ── Display rows for the crafting panel ────────────────────────────────────
export interface RecipeRow {
  id: string; name: string; desc: string;
  inputs: { itemId: string; name: string; qty: number; have: number; enough: boolean }[];
  outputId: string; outputName: string; outputQty: number; outputSkills: ToolSkill[];
  outputUses: number; ok: boolean; reason: string;
}

export function recipeRows(s: GameState): RecipeRow[] {
  return Recipes.map((r) => {
    const check = canCraft(s, r.id);
    return {
      id: r.id, name: r.name, desc: r.desc,
      inputs: r.inputs.map((i) => {
        const have = countItem(s.player.inventory, i.itemId);
        return { itemId: i.itemId, name: ITEM_DEFS[i.itemId]?.name ?? i.itemId, qty: i.qty, have, enough: have >= i.qty };
      }),
      outputId: r.output.itemId, outputName: ITEM_DEFS[r.output.itemId]?.name ?? r.output.itemId, outputQty: r.output.qty,
      outputSkills: TOOL_SKILLS[r.output.itemId] ?? [], outputUses: maxUses(r.output.itemId),
      ok: check.ok, reason: check.reason,
    };
  });
}

/** Rows for tools in the bag that can be restored, with their condition and fee. */
export interface WearRow { itemId: string; name: string; qty: number; left: number; max: number; text: string; cost: number; canFix: boolean; }

export function wearRows(s: GameState): WearRow[] {
  const out: WearRow[] = [];
  for (const it of s.player.inventory) {
    if (!TOOL_SKILLS[it.id] || (it.qty ?? 0) <= 0) continue;
    const max = maxUses(it.id);
    const left = toolUsesLeft(s, it.id);
    out.push({ itemId: it.id, name: it.name, qty: it.qty, left, max, text: toolConditionText(left, max), cost: sharpenCost(it.id), canFix: left < max });
  }
  return out;
}
