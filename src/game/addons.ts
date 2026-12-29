import type { CrimeRecord, GameState, InventoryItem } from './types';
import { ITEM_DEFS } from './data';
import { hashStr, rngFrom } from './systems';

// ── Add-ons: police desk, lawyers, inmate trade and prison factions ─────────
// Pure helpers with no DOM and no three.js so the game layer can call them freely.

// ── Lawyers ────────────────────────────────────────────────────────────────
export interface LawyerTier { tier: number; name: string; fee: number; defence: number; blurb: string; }

export const LAWYER_TIERS: LawyerTier[] = [
  { tier: 1, name: 'Local attorney', fee: 450, defence: 0.12, blurb: 'A neighbourhood lawyer with a small office over a laundromat. He finds the gaps in the file.' },
  { tier: 2, name: 'Top defence attorney', fee: 1800, defence: 0.26, blurb: 'The lawyer who gets officials out of trouble. Costs a lot, finds more holes, and knows the prosecutor by name.' },
];

/** The defence bonus the current lawyer gives in court. Zero with no lawyer hired. */
export function lawyerDefence(s: GameState): number {
  if (!s.records.lawyer) return 0;
  const tier = Math.max(1, Math.min(2, Number(s.flags.lawyerTier ?? 1)));
  return LAWYER_TIERS.find((t) => t.tier === tier)?.defence ?? 0.12;
}

export function lawyerName(s: GameState): string {
  if (!s.records.lawyer) return '';
  const tier = Math.max(1, Math.min(2, Number(s.flags.lawyerTier ?? 1)));
  return LAWYER_TIERS.find((t) => t.tier === tier)?.name ?? 'Local attorney';
}

// ── Police desk: fines and paperwork ───────────────────────────────────────
/** Cash fine that closes one open case at the duty desk. */
export function closeFine(c: CrimeRecord): number {
  const base = Math.max(60, Math.round((c.fine > 0 ? c.fine : 80) * (0.6 + c.evidence * 0.8)));
  return Math.round(base / 5) * 5;
}

export const CLERK_BRIBE_COST = 250;
export const CLERK_BRIBE_HEAT = 12;

/** Heat relief when the player pays the desk clerk to lose a little paperwork. */
export function bribeEffect(day: number): { ok: boolean; msg: string } {
  return { ok: true, msg: `Day ${day}: the file has a few pages fewer.` };
}

// ── Inmate trade ───────────────────────────────────────────────────────────
export interface TradeOffer { itemId: string; name: string; price: number; qty: number; }

const TRADE_POOL = ['energy_bar', 'water_bottle', 'sandwich', 'coffee', 'cigarettes', 'bandage', 'painkillers', 'lighter', 'chocolate_bar', 'ration_pack', 'flashlight', 'lockpick'];

/** What an inmate will sell today. Deterministic from the save seed, day and inmate id. */
export function inmateOffers(seed: number, day: number, npcId: string): TradeOffer[] {
  const r = rngFrom(`${seed}:inmate:${npcId}:${day}`);
  const pool = TRADE_POOL.filter((id) => !!ITEM_DEFS[id]);
  const out: TradeOffer[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (out.length < 4 && guard++ < 40 && pool.length) {
    const id = pool[Math.floor(r() * pool.length) % pool.length];
    if (used.has(id)) continue;
    used.add(id);
    const def = ITEM_DEFS[id];
    const markup = def.kind === 'contraband' ? 1.35 : 1.25;
    out.push({ itemId: id, name: def.name, price: Math.max(3, Math.round(def.value * markup)), qty: 1 });
  }
  return out;
}

/** What an inmate pays for one of the player's things: 65% of value, more for contraband. */
export function sellPrice(it: InventoryItem): number {
  const def = ITEM_DEFS[it.id];
  const rate = (def?.kind ?? it.kind) === 'contraband' ? 0.75 : 0.55;
  return Math.max(2, Math.round(it.value * rate));
}

export const TRADE_DAILY_LIMIT = 2;

export function tradeKey(npcId: string): string { return `trade:${npcId}`; }

/** Buys made from this inmate today. */
export function tradesToday(s: GameState, npcId: string): number {
  const log = s.flags.tradeLog && typeof s.flags.tradeLog === 'object' ? (s.flags.tradeLog as Record<string, number>) : {};
  return log[tradeKey(npcId)] === s.time.day ? (log[tradeKey(npcId) + ':n'] ?? 0) : 0;
}

export function noteTrade(s: GameState, npcId: string): void {
  if (!s.flags.tradeLog || typeof s.flags.tradeLog !== 'object') s.flags.tradeLog = {};
  const log = s.flags.tradeLog as Record<string, number>;
  const k = tradeKey(npcId);
  const n = log[k] === s.time.day ? (log[k + ':n'] ?? 0) : 0;
  log[k] = s.time.day; log[k + ':n'] = n + 1;
}

// ── Prison factions ────────────────────────────────────────────────────────
export interface FactionDef { id: string; name: string; blurb: string; gift: string[]; calm: number; }

export const FACTIONS: FactionDef[] = [
  { id: 'kings', name: 'North Block Kings', blurb: 'They run the card tables on A block. Join them and your bunk stays safe.', gift: ['energy_bar', 'cigarettes'], calm: 4 },
  { id: 'foundry', name: 'The Foundry Crew', blurb: 'The workshop hands. They know where every spare tool is kept.', gift: ['bandage', 'ration_pack'], calm: 4 },
  { id: 'chapel', name: 'Chapel Circle', blurb: 'The quiet ones who meet on Sundays. They keep the peace, and they keep count.', gift: ['coffee', 'sandwich'], calm: 6 },
];

export function factionById(id: string): FactionDef | undefined { return FACTIONS.find((f) => f.id === id); }

export function currentFaction(s: GameState): FactionDef | undefined {
  const id = typeof s.flags.faction === 'string' ? s.flags.faction : '';
  return id ? factionById(id) : undefined;
}

/** Total bonus to the daily crew gift roll (kept simple: one gift per day, nothing random). */
export function factionSeed(seed: number, day: number, npcId: string, salt: string): number {
  return hashStr(`${seed}:${salt}:${day}:${npcId}`);
}
