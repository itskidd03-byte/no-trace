import type { EscapeRouteProgress, GameSettings, GameState, IdentityFields, IdentityNetState, Relationship } from './types';
import { ITEM_DEFS } from './data';
import { IDENTITY_PACKAGES } from './identityNet';
import { ROUTE_BY_ID, completedRouteCount } from './escapeRoutes';
import { hashStr, rngFrom } from './systems';

// ── Follow-up pack: small systems that sit beside the main game ─────────────
// Alarm tiers, exit sweeps, fence demand, extra papers, escape records and journal threads.
// Every function here is deterministic from the save seed so saves replay the same way.

// ── Alarm tiers ──────────────────────────────────────────────────────────────
export type AlarmTier = 0 | 1 | 2 | 3;
export const ALARM_LABELS = ['ROUTINE', 'ALERT', 'LOCKDOWN', 'BREACH'] as const;

export function alarmTier(alert: number, lockdownActive: boolean, detection: number): AlarmTier {
  if (detection >= 0.75) return 3;
  if (lockdownActive || alert >= 0.75) return 2;
  if (alert >= 0.35 || detection > 0.15) return 1;
  return 0;
}

// ── Guard sweep: one prison exit is closed for a short window now and then ───
export type PrisonExitId = 'front_gate' | 'service_gate' | 'tunnel';
export const EXIT_LABELS: Record<PrisonExitId, string> = {
  front_gate: 'Front gate', service_gate: 'Service gate', tunnel: 'Old tunnel hatch',
};
const EXIT_IDS: PrisonExitId[] = ['front_gate', 'service_gate', 'tunnel'];

export function exitForMethod(method: string): PrisonExitId | null {
  if (method === 'service_gate') return 'service_gate';
  if (method === 'tunnel' || method === 'underground' || method === 'infrastructure') return 'tunnel';
  if (method === 'front_gate' || method === 'disguise' || method === 'bribe') return 'front_gate';
  return ROUTE_BY_ID[method] ? 'front_gate' : null;
}

/** The exit under a security sweep right now, if any. Windows are 3 hours long, start 40 minutes in and last 45–110 minutes. */
export function exitClosureAt(seed: number, abs: number): { exit: PrisonExitId; until: number } | null {
  const block = Math.floor(abs / 180);
  const r = rngFrom(`${seed}:exitlock:${block}`);
  if (r() > 0.55) return null;
  const exit = EXIT_IDS[Math.floor(r() * EXIT_IDS.length) % EXIT_IDS.length];
  const start = block * 180 + 40;
  const len = 45 + Math.floor(r() * 65);
  const until = Math.min(block * 180 + 180, start + len);
  if (abs < start || abs >= until) return null;
  return { exit, until };
}

export function exitClosedFor(seed: number, abs: number, exit: PrisonExitId): { until: number } | null {
  const c = exitClosureAt(seed, abs);
  return c && c.exit === exit ? { until: c.until } : null;
}

// ── Fence demand ─────────────────────────────────────────────────────────────
const WANTED_POOL = ['cigarettes', 'phone', 'stolen_watch', 'stolen_camera', 'stolen_jewelry', 'smartphone'];
export const FENCE_BONUS = 0.35;
export const SECOND_BUYER_HEAT = 5;

export function wantedItemFor(stashId: string, day: number, seed: number): string {
  const pool = WANTED_POOL.filter((id) => !!ITEM_DEFS[id]);
  const r = rngFrom(`${seed}:wanted:${stashId}:${day}`);
  return pool[Math.floor(r() * pool.length) % pool.length] ?? 'cigarettes';
}

export function secondBuyerPrice(base: number, day: number, seed: number, itemId: string): number {
  const r = rngFrom(`${seed}:second:${day}:${itemId}`)();
  return Math.max(1, Math.round(base * (1.25 + r * 0.35)));
}

// ── Identity papers: makers, kept papers, burn, and the chance a paper fails ─
export interface MakerInfo {
  index: number; name: string; role: string; found: boolean; bought: boolean;
  pkgName: string; price: number; risk: number; consistency: number; summary: string;
}

export function makerTable(net: IdentityNetState): MakerInfo[] {
  return net.vendors.map((v) => {
    const p = IDENTITY_PACKAGES.find((x) => x.vendorIndex === v.index) ?? IDENTITY_PACKAGES[0];
    return {
      index: v.index, name: v.name, role: v.role, found: v.found, bought: v.bought,
      pkgName: p.name, price: p.price, risk: p.risk, consistency: p.consistency, summary: p.summary,
    };
  });
}

export interface SavedId {
  pkg: string; name: string; fields: IdentityFields; risk: number; consistency: number; maker: string; day: number;
}

export function fakeIds(s: GameState): SavedId[] {
  return Array.isArray(s.flags?.fakeIds) ? (s.flags.fakeIds as SavedId[]) : [];
}

/** Chance that a set of papers comes apart in a police records check. Better makers fail less. */
export function idFailChance(risk: number, consistency: number): number {
  return Math.max(0, Math.min(0.6, risk * 0.45 + Math.max(0, 70 - consistency) * 0.002));
}

// ── Escape records: time, rank and mastery, kept per device ─────────────────
export interface EscapeRecord {
  route: string; label: string; day: number; playSeconds: number; at: number; seed: number; mastery: string[];
}

const LB_KEY = 'no_trace_escape_records_v1';

export function loadEscapeRecords(): EscapeRecord[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LB_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as EscapeRecord[]) : [];
  } catch { return []; }
}

function saveEscapeRecords(list: EscapeRecord[]): void {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(LB_KEY, JSON.stringify(list.slice(0, 20))); } catch { /* ignore */ }
}

/** Add a finished escape. Returns the new table, this run's rank (1 = best) and whether it beat the old best for that route. */
export function recordEscape(rec: EscapeRecord): { list: EscapeRecord[]; rank: number; best: boolean; prevBest: number | null } {
  const list = loadEscapeRecords();
  const sameRoute = list.filter((r) => r.route === rec.route);
  const prevBest = sameRoute.length ? Math.min(...sameRoute.map((r) => r.playSeconds)) : null;
  const best = prevBest === null || rec.playSeconds < prevBest;
  list.push(rec);
  list.sort((a, b) => a.playSeconds - b.playSeconds);
  const cut = list.slice(0, 20);
  saveEscapeRecords(cut);
  const rank = cut.findIndex((r) => r.at === rec.at && r.playSeconds === rec.playSeconds) + 1;
  return { list: cut, rank, best, prevBest };
}

export function routeMastery(routeId: string, prog: EscapeRouteProgress | undefined): string[] {
  const out: string[] = [];
  if (!prog || !prog.completed) return out;
  out.push('Escaped');
  if (prog.attempts === 0) out.push('Ghost (no failed try)');
  if (prog.security === 0) out.push('Quiet (security unchanged)');
  return out;
}

// ── Daily and weekly challenge seeds ─────────────────────────────────────────
export function dateKey(d = new Date()): string { return d.toISOString().slice(0, 10); }

export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function dailySeed(d = new Date()): number { return hashStr('no-trace:daily:' + dateKey(d)) % 1000000000; }
export function weeklySeed(d = new Date()): number { return hashStr('no-trace:weekly:' + weekKey(d)) % 1000000000; }

/** A simple score for a challenge run: days taken, escapes, money and route progress all count. */
export function challengeScore(s: GameState): number {
  const routes = completedRouteCount(s.expansion.escape);
  return Math.max(0, Math.round(
    (s.player.escaped ? 2000 : 0)
    + routes * 400
    + Math.max(0, 900 - s.time.day * 18)
    + Math.max(0, Math.round((s.player.cash + s.player.bank + s.player.debt * -1) * 0.05))
    + s.stats.crimesCommitted * 4,
  ));
}

// ── Journal threads: what is still open, in plain lines ─────────────────────
export interface Thread { title: string; text: string; done: boolean; }

export function journalThreads(s: GameState): Thread[] {
  const out: Thread[] = [];
  const esc = s.expansion?.escape;
  const started = esc ? Object.values(esc.routes).filter((r) => r.touched && !r.completed && !r.dead) : [];
  out.push({ title: 'Get out of Blackridge', text: s.player.escaped ? 'Done. The walls are behind you.' : started.length ? `${started.length} route${started.length === 1 ? '' : 's'} in progress. ${completedRouteCount(esc!)} finished.` : 'No route started yet. Watch the block and try things.', done: s.player.escaped });

  if (s.player.escaped && !s.identity.active) out.push({ title: 'Find a name', text: 'You are still the person on the poster. Five people in the city sell papers.', done: false });
  else if (s.identity.active) out.push({ title: 'Live the new name', text: `Known as ${s.identity.firstName} ${s.identity.lastName}. Consistency ${Math.round(s.identity.consistency)}%.`, done: true });

  const mh = s.expansion?.manhunt;
  if (mh && mh.status !== 'none') out.push({ title: 'Keep the case cold', text: `Manhunt status: ${mh.status}. Public wanted ${Math.round(mh.publicWanted)}%.`, done: false });

  const open = s.records.crimes.filter((c) => c.status === 'open');
  if (open.length) out.push({ title: 'Open cases', text: `${open.length} on file. Heat ${Math.round(s.records.heat)}.`, done: false });

  if (!s.properties.length) out.push({ title: 'Find a place to stay', text: 'Look for sale and rent signs around the city.', done: false });
  else out.push({ title: 'A roof of your own', text: `${s.properties.length} propert${s.properties.length === 1 ? 'y' : 'ies'}.`, done: true });

  const crew = s.expansion?.crew;
  if (crew && !crew.founded) out.push({ title: 'Build a crew', text: 'You need money and a name before people answer. Open Family & Crew in the pause menu.', done: false });
  else if (crew) out.push({ title: 'Run the crew', text: `${crew.members.filter((m) => m.status === 'active').length} members, ${crew.enterprises.filter((e) => e.active).length} operations.`, done: true });

  const net = s.expansion?.identityNet;
  if (net) out.push({ title: 'Paper sellers', text: `${net.vendors.filter((v) => v.found).length} / ${net.vendors.length} found in the city.`, done: net.complete });

  if (s.properties.length) {
    const bestSafe = bestSafehouseTier(s);
    out.push({ title: 'Upgrade a safehouse', text: bestSafe >= 3 ? 'Fully upgraded. A clean house, at last.' : bestSafe === 0 ? 'Your place has the locks it came with. Upgrades are at the door of your home.' : `Best safehouse level ${bestSafe} of 3. Upgrades are at the door of your home.`, done: bestSafe >= 3 });
  }

  // Rent deadlines: how long is left and how many missed weeks the player can still take.
  for (const prop of s.properties ?? []) {
    if (prop.weeklyCost <= 0) continue;
    const dueIn = (7 - (((s.time.day - prop.sinceDay) % 7) + 7) % 7) % 7;
    const miss = prop.missedPayments ? `${prop.missedPayments} missed week${prop.missedPayments === 1 ? '' : 's'} — one more and you are evicted. ` : '';
    out.push({ title: `Rent · ${prop.name}`, text: `${miss}$${Math.round(prop.weeklyCost)} due ${dueIn === 0 ? 'today' : `in ${dueIn} day${dueIn === 1 ? '' : 's'}`}.`, done: false });
  }

  return out;
}

// ── Guard patrol timetable: shifts, routes and the next stop for every guard ──
export interface PatrolRow {
  id: string; name: string; role: string; onDuty: boolean; shiftLabel: string; untilChange: number;
  area: string; nextStop: string; nextStopIndex: number;
  route: { id: string; label: string; x: number; z: number }[];
}
export interface PatrolGuard {
  id: string; name: string; role: string;
  schedule?: { from: number; to: number; loc: string }[];
  route?: string[]; goalIdx?: number;
}

const WAYPOINT_LABELS: Record<string, string> = {
  gw_cor_w: 'Cell block corridor W', gw_cor_m: 'Cell block corridor (mid)', gw_cor_e: 'Cell block corridor E', gw_cor_east: 'Corridor east end',
  gw_alley: 'Workshop alley', gw_alley_n: 'Workshop alley north', gw_court: 'Court', gw_court_e: 'East court',
  gw_west: 'West walk', gw_south_walk: 'South walk', gw_east_west: 'West-to-south walk', gw_yard_out: 'Yard gate',
  gw_yard_mid: 'Yard centre', gw_yard_s: 'Yard south', gw_yard_n: 'Yard north', gw_dock: 'Loading dock', gw_dock_n: 'Dock north',
  gw_service: 'Service gate', gw_caf_out: 'Cafeteria door', gw_workshop_out: 'Workshop door', gw_workshop_in: 'Workshop floor', gw_checkpoint_out: 'Checkpoint',
};

export function waypointLabel(id: string): string {
  return WAYPOINT_LABELS[id] ?? id.replace(/^gw_/, '').replace(/_/g, ' ');
}

function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** The guard's on-duty window in plain clock time, e.g. 20:00–06:00 (overnight). */
export function shiftText(schedule: PatrolGuard['schedule']): string {
  const work = (schedule ?? []).filter((e) => e.loc !== 'off');
  if (!work.length) return '';
  if (work.some((e) => e.from === 0 && e.to === 1440)) return '24 hours';
  const early = work.find((e) => e.from === 0);
  const late = work.find((e) => e.to === 1440);
  // A shift that runs over midnight is stored as two pieces: the evening part and the morning part.
  if (early && late && early !== late) return `${clock(late.from)}–${clock(early.to)} (overnight)`;
  const from = Math.min(...work.map((e) => e.from));
  const to = Math.max(...work.map((e) => e.to));
  return `${clock(from)}–${clock(to % 1440)}`;
}

/** One row for every guard: on or off duty, the shift, the next stop and the whole route. */
export function patrolRows(minutes: number, guards: PatrolGuard[], waypoints: Record<string, [number, number]>): PatrolRow[] {
  const m = ((minutes % 1440) + 1440) % 1440;
  return guards.map((g) => {
    const sch = g.schedule ?? [];
    let onDuty = false; let untilChange = 0; let firstBoundary = true;
    for (const e of sch) {
      if (m >= e.from && m < e.to) onDuty = e.loc !== 'off';
      for (const b of [e.from, e.to]) {
        const d = ((b - m) % 1440 + 1440) % 1440;
        if (d > 0 && (firstBoundary || d < untilChange)) { untilChange = d; firstBoundary = false; }
      }
    }
    if (!sch.length) { onDuty = true; untilChange = 0; }
    const route = (g.route ?? []).map((id) => {
      const wp = waypoints[id];
      return wp ? { id, label: waypointLabel(id), x: wp[0], z: wp[1] } : null;
    }).filter((w): w is { id: string; label: string; x: number; z: number } => !!w);
    const idx = route.length ? ((g.goalIdx ?? 0) % route.length + route.length) % route.length : -1;
    const nextStop = idx >= 0 ? route[idx].label : '';
    const area = !onDuty ? 'Off duty' : nextStop ? `On patrol · next: ${nextStop}` : 'Holding the front checkpoint';
    return {
      id: g.id, name: g.name, role: g.role, onDuty, shiftLabel: shiftText(sch), untilChange: Math.max(0, Math.round(untilChange)),
      area, nextStop, nextStopIndex: onDuty ? idx : -1, route,
    };
  });
}

// ── Night-only shops and the moving black market ─────────────────────────────
export function inClockWindow(minutes: number, from: number, to: number): boolean {
  const m = ((minutes % 1440) + 1440) % 1440;
  return from < to ? m >= from && m < to : m >= from || m < to;
}

export function clockWindowText(from: number, to: number): string {
  return `${clock(from)}–${clock(to)}`;
}

export interface NightShopDef { id: string; name: string; kicker: string; buildingId: string; side: number; from: number; to: number; blurb: string; }

/** Small after-hours hatches that open only at night. */
export const NIGHT_SHOPS: NightShopDef[] = [
  {
    id: 'pharmacy_night', name: 'Night window', kicker: 'Corner Pharmacy · after hours', buildingId: 'corner_pharmacy', side: 1,
    from: 22 * 60, to: 5 * 60 + 30,
    blurb: 'A small lit hatch in the side door. Ring the bell and a tired pharmacist slides what you need through the gap, at a night price.',
  },
  {
    id: 'pawn_night', name: 'Night slot', kicker: 'Second Chance Pawn · back door', buildingId: 'second_chance_pawn', side: -1,
    from: 21 * 60 + 30, to: 4 * 60 + 30,
    blurb: 'A brass slot in the back door with a handwritten sign: RING ONCE. Sal does not open the front after dark, but the slot still takes goods and pays cash.',
  },
];

export interface ShopStockRow { itemId: string; price: number; }

export const NIGHT_SHOP_STOCK: Record<string, ShopStockRow[]> = {
  pharmacy_night: [
    { itemId: 'bandage', price: 22 }, { itemId: 'painkillers', price: 28 }, { itemId: 'first_aid', price: 52 },
    { itemId: 'energy_bar', price: 9 }, { itemId: 'water_bottle', price: 6 }, { itemId: 'coffee', price: 7 },
  ],
  pawn_night: [
    { itemId: 'lockpick', price: 155 }, { itemId: 'flashlight', price: 52 }, { itemId: 'phone', price: 245 },
    { itemId: 'cutters', price: 170 }, { itemId: 'wrench', price: 150 }, { itemId: 'energy_bar', price: 11 },
  ],
};

export function nightShopOpen(def: NightShopDef, minutes: number): boolean { return inClockWindow(minutes, def.from, def.to); }

export function nightShopClosedText(def: NightShopDef, minutes: number): string {
  return `${def.name} at ${def.kicker.split(' · ')[0]} is shut. It opens at ${clock(def.from)}. It is ${clock(minutes)} now.`;
}

export function nightShopStatus(def: NightShopDef, minutes: number): string {
  return nightShopOpen(def, minutes) ? `open now · closes ${clock(def.to)}` : `closed · opens ${clock(def.from)}`;
}

/** The black market opens at 21:00 and packs up at 04:00. After midnight it is still the same night. */
export const MARKET_FROM = 21 * 60;
export const MARKET_TO = 4 * 60;

export function blackMarketOpen(minutes: number): boolean { return inClockWindow(minutes, MARKET_FROM, MARKET_TO); }
export function blackMarketNight(day: number, minutes: number): number { return ((minutes % 1440) + 1440) % 1440 < MARKET_TO ? day - 1 : day; }

export function blackMarketClosedText(minutes: number): string {
  return `The night market is packed up. It opens again at ${clock(MARKET_FROM)}. It is ${clock(minutes)} now.`;
}

export function blackMarketCountdown(minutes: number): number {
  const m = ((minutes % 1440) + 1440) % 1440;
  return blackMarketOpen(minutes) ? ((MARKET_TO - m) % 1440 + 1440) % 1440 : ((MARKET_FROM - m) % 1440 + 1440) % 1440;
}

export interface MarketSpotDef { id: string; name: string; buildingId: string; side: number; }

/** Fixed places the stall can stand. It picks one for each night from the save seed. */
export const BLACK_MARKET_SPOTS: MarketSpotDef[] = [
  { id: 'cobalt', name: 'Cobalt Works side lot', buildingId: 'cobalt_works', side: -1 },
  { id: 'harbor', name: 'Harbor freight lane', buildingId: 'harbor_freight', side: 1 },
  { id: 'northside', name: 'Northside storage lane', buildingId: 'northside_storage', side: 1 },
  { id: 'rustbelt', name: 'Rustbelt back alley', buildingId: 'rustbelt_parts', side: -1 },
  { id: 'titan', name: 'Titan truck lay-by', buildingId: 'titan_trucking', side: 1 },
  { id: 'blackwater', name: 'Blackwater loading bay', buildingId: 'blackwater_warehouse', side: -1 },
  { id: 'millers', name: "Miller's scrap yard gate", buildingId: 'millers_salvage', side: 1 },
];

export function blackMarketSpotIndex(seed: number, night: number, count = BLACK_MARKET_SPOTS.length): number {
  const n = Math.max(1, count);
  const r = rngFrom(`${seed}:blackmarket:${night}`);
  let idx = Math.floor(r() * n) % n;
  // Never stand on the same spot two nights running when there is somewhere else to go.
  if (n > 1) {
    const prev = Math.floor(rngFrom(`${seed}:blackmarket:${night - 1}`)() * n) % n;
    if (idx === prev) idx = (idx + 1 + Math.floor(r() * (n - 1))) % n;
  }
  return idx;
}

export function blackMarketStock(): ShopStockRow[] {
  return [
    { itemId: 'lockpick', price: 110 }, { itemId: 'phone', price: 190 }, { itemId: 'cigarettes', price: 12 },
    { itemId: 'painkillers', price: 24 }, { itemId: 'energy_bar', price: 9 }, { itemId: 'flashlight', price: 40 },
    { itemId: 'first_aid', price: 40 }, { itemId: 'cutters', price: 130 },
  ].filter((r) => !!ITEM_DEFS[r.itemId]);
}

const MARKET_DEALS = ['lockpick', 'phone', 'flashlight', 'cutters', 'first_aid'];

/** The item the stall discounts tonight. */
export function blackMarketDeal(seed: number, night: number): string {
  const r = rngFrom(`${seed}:marketdeal:${night}`);
  return MARKET_DEALS[Math.floor(r() * MARKET_DEALS.length) % MARKET_DEALS.length] ?? 'lockpick';
}

/** Stall price: about 15% over the shop price, 20% off for tonight's deal. */
export function blackMarketPrice(base: number, itemId: string, deal: string): number {
  const raw = itemId === deal ? base * 0.8 : base * 1.15;
  return Math.max(1, Math.round(raw));
}

/** Items the stall buys on the spot, and the share of their value it pays. */
export const MARKET_BUYS = ['stolen_watch', 'stolen_camera', 'stolen_jewelry', 'smartphone'];
export const MARKET_BUY_RATE = 0.62;

// ── NPC attitude: the relationship plus what the record says about you ───────
export type AttitudeKey = 'warm' | 'friendly' | 'respected' | 'neutral' | 'wary' | 'hostile' | 'feared';
export interface NpcAttitude { key: AttitudeKey; label: string; cls: string; note: string; }

export function npcAttitude(s: GameState, rel: Relationship, opts: { underworld?: boolean; guard?: boolean } = {}): NpcAttitude {
  const heat = s.records?.heat ?? 0;
  const wanted = !!s.records?.wanted || (s.expansion?.manhunt?.publicWanted ?? 0) >= 60;
  const open = s.records?.crimes?.filter((c) => c.status === 'open').length ?? 0;
  const rep = s.expansion?.crime?.prisonRep ?? 0;
  const noto = s.identity?.notoriety ?? 0;
  const uw = s.identity?.underworld ?? 0;
  // Close bonds and real friends do not change their mind because of a file.
  if (rel.relationship === 'spouse' || rel.relationship === 'partner') {
    return { key: 'warm', label: rel.relationship === 'spouse' ? 'Spouse' : 'Partner', cls: 'warm', note: 'They are on your side, whatever the record says.' };
  }
  if (rel.trust >= 35 && rel.suspicion < 25) {
    return { key: 'friendly', label: 'Friendly', cls: 'warm', note: 'They count you as a friend. The record has not changed that.' };
  }
  if (rel.trust < -15 || rel.suspicion > 55) {
    return { key: 'hostile', label: 'Hostile', cls: 'hostile', note: 'They do not trust you, and they do not hide it.' };
  }
  const baseWary = rel.trust < 8 || rel.suspicion > 25;
  if (opts.underworld && (uw >= 25 || noto >= 30 || rep >= 30) && rel.trust >= -5) {
    return { key: 'respected', label: 'Respected', cls: 'warm', note: 'They know your name in the life. That buys you a hearing.' };
  }
  if (!opts.guard && rep >= 35 && rel.trust < 0) {
    return { key: 'feared', label: 'Afraid', cls: 'hostile', note: 'They have heard what happens to people who cross you.' };
  }
  if (wanted) {
    return { key: 'wary', label: 'Wary', cls: 'wary', note: 'They have seen the poster with your face on it. They keep their distance.' };
  }
  if (opts.guard) {
    return baseWary
      ? { key: 'wary', label: 'Wary', cls: 'wary', note: 'A guard sizes you up like a count to be made.' }
      : { key: 'neutral', label: 'Neutral', cls: '', note: 'A guard watches you the way guards watch everyone.' };
  }
  if (heat >= 55) return { key: 'wary', label: 'Wary', cls: 'wary', note: 'The street talks about you. They watch the door while you talk.' };
  if (open > 0 && heat >= 30 && !baseWary) return { key: 'neutral', label: 'Neutral', cls: '', note: 'They have heard the police have been asking about you.' };
  if (baseWary) return { key: 'wary', label: 'Wary', cls: 'wary', note: 'They are not sure about you yet.' };
  return { key: 'neutral', label: rel.met ? 'Acquaintance' : 'Neutral', cls: '', note: rel.met ? 'They know your face a little.' : 'You have not met before.' };
}

// ── Safehouse upgrades: bought at the door of a home you own or rent ─────────
export interface SafehouseTierDef { tier: number; name: string; price: number; desc: string; effect: string; }

export const SAFEHOUSE_TIERS: SafehouseTierDef[] = [
  { tier: 1, name: 'Reinforced door', price: 800, desc: 'A steel-core door, a deadbolt and a chain.', effect: 'Sleep here restores 15% more rest and lowers more stress. Each night here drops heat by 3.' },
  { tier: 2, name: 'Bolt-hole', price: 1700, desc: 'A back room with a second way out and no windows.', effect: 'A police chase ends when you reach this home, with no extra heat. Each night here drops heat by 6.' },
  { tier: 3, name: 'Clean house', price: 3200, desc: 'New locks, a quiet alarm, and a street that asks no questions.', effect: 'Patrol checks in the city are half as likely. Quick travel here ignores heat. Each night here drops heat by 10.' },
];

export function safehouseTier(prop: { safeLevel?: number } | undefined | null): number {
  return Math.max(0, Math.min(3, Math.round(prop?.safeLevel ?? 0)));
}

export function nextSafehouseTier(prop: { safeLevel?: number } | undefined | null): SafehouseTierDef | null {
  const t = safehouseTier(prop);
  return t >= 3 ? null : SAFEHOUSE_TIERS.find((d) => d.tier === t + 1) ?? null;
}

/** Extra sleep recovery as a fraction (0.15 = 15% more). */
export function safehouseSleepBonus(tier: number): number {
  return tier <= 0 ? 0 : tier === 1 ? 0.15 : tier === 2 ? 0.25 : 0.35;
}

/** Heat taken off after a night in this safehouse (8 hours). */
export function safehouseHeatRelief(tier: number): number {
  return tier <= 0 ? 0 : tier === 1 ? 3 : tier === 2 ? 6 : 10;
}

export function bestSafehouseTier(s: GameState): number {
  return (s.properties ?? []).reduce((m, p) => Math.max(m, safehouseTier(p)), 0);
}

// ── Police chase risk ────────────────────────────────────────────────────────
export function chaseRisk(s: GameState, driving: boolean): number {
  const m = s.expansion?.manhunt; if (!s.player?.escaped || s.player?.inPrison || !m || m.status === 'none') return 0;
  let risk = (s.records.wanted ? 0.45 : 0) + (s.records.heat ?? 0) / 200 + (m.publicWanted ?? 0) / 260;
  if (driving) risk *= 1.3;
  return Math.max(0, Math.min(1, risk));
}

/** Minimum risk before a patrol car will start a chase. */
export const CHASE_MIN_RISK = 0.15;

// ── Challenge score leaderboard (kept on this device) ────────────────────────
export type ChallengeKind = 'daily' | 'weekly' | 'seed';
export interface ChallengeScoreEntry { kind: ChallengeKind; key: string; seed: number; score: number; day: number; escaped: boolean; at: number; }

const CH_KEY = 'no_trace_challenge_scores_v1';

export function challengeRunInfo(seed: number): { kind: ChallengeKind; key: string } {
  if (seed === dailySeed()) return { kind: 'daily', key: dateKey() };
  if (seed === weeklySeed()) return { kind: 'weekly', key: weekKey() };
  return { kind: 'seed', key: 'seed:' + seed };
}

export function loadChallengeScores(): ChallengeScoreEntry[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CH_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as ChallengeScoreEntry[]).filter((e) => e && typeof e.score === 'number' && typeof e.seed === 'number') : [];
  } catch { return []; }
}

function saveChallengeScores(list: ChallengeScoreEntry[]): void {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(CH_KEY, JSON.stringify(list.slice(0, 60))); } catch { /* ignore */ }
}

/** Keep only the best score for each challenge (kind + key + seed). Returns the new table, rank in it (1 = best) and whether it beat the stored score. */
export function submitChallengeScore(s: GameState): { list: ChallengeScoreEntry[]; rank: number; best: boolean; entry: ChallengeScoreEntry } | null {
  const seed = Number(s.flags?.challengeSeed ?? 0); if (!seed) return null;
  const info = challengeRunInfo(seed); const score = challengeScore(s);
  const list = loadChallengeScores();
  const entry: ChallengeScoreEntry = { kind: info.kind, key: info.key, seed, score, day: s.time.day, escaped: !!s.player.escaped, at: Date.now() };
  const i = list.findIndex((e) => e.kind === entry.kind && e.key === entry.key && e.seed === seed);
  const prevBest = i >= 0 ? list[i].score : -1;
  const best = score > prevBest;
  if (i >= 0) { if (best) list[i] = entry; } else list.push(entry);
  list.sort((a, b) => b.score - a.score || a.at - b.at);
  const cut = list.slice(0, 60); saveChallengeScores(cut);
  const rank = cut.findIndex((e) => e.kind === entry.kind && e.key === entry.key && e.seed === seed) + 1;
  return { list: cut, rank, best, entry };
}

export function challengeLeaderboard(kind?: ChallengeKind): ChallengeScoreEntry[] {
  return loadChallengeScores().filter((e) => !kind || e.kind === kind);
}

// ── Display settings (text size and colour-blind palette) ───────────────────
export function applyDisplaySettings(st: Partial<GameSettings>): void {
  if (typeof document === 'undefined' || !document.body) return;
  const b = document.body;
  b.classList.toggle('text-large', st.textSize === 'large');
  b.classList.toggle('text-xlarge', st.textSize === 'xlarge');
  b.dataset.cb = st.colorBlind ?? 'off';
}
