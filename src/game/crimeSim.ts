import * as THREE from 'three';
import * as DATA from './data';
import * as MH from './manhunt';
import * as AM from './manhuntAi';
import { rngFrom } from './systems';
import { genNpcInventory } from './loot';
import type {
  CrimeRecord, CrimeWorldState, GameState, IncidentKind, IncidentRecord, NPCDef, NpcCrimeState, Relationship, SightingReport, StashState, WitnessKind, WitnessMemory,
} from './types';

type PersonalityLike = { greed: number; aggression: number; friendliness: number; suspicion: number; honesty: number; ambition: number; charm: number };
type DefLike = { id: string; name: string; personality: PersonalityLike; mode: 'prison' | 'city' };

// ── NPC witness memory, wanted posters, incidents and the underground economy ──
// This module is pure world logic. It reads and changes the save state and reports to the
// player only through the context callbacks the game passes in.

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const round1 = (v: number): number => Math.round(v * 10) / 10;

export function initCrimeWorld(seed: number): CrimeWorldState {
  const stashes: Record<string, StashState> = {};
  for (const h of STASH_HOUSES) stashes[h.id] = { discovered: false, discoveredDay: 0, visits: 0, trust: 0, lastDay: 0, soldToday: 0, boughtToday: 0 };
  void seed;
  const cw: CrimeWorldState = {
    npcs: {}, posters: { active: false, sinceDay: 0, placedDay: 0 }, incidents: [], sightings: [], stashes,
    econ: { day: 0, mods: {}, notes: [] },
    riot: {
      active: false, level: 0, tension: 0, intensity: 0, startedAbs: 0, startDay: 0, endedAbs: 0,
      sections: {}, factions: [], participants: {}, nextStepAbs: 0, backupAt: 0, reinforcementsAt: 0, medicalAt: 0, lockdownUntil: 0,
      injuries: 0, damage: 0, deaths: 0, totalRiots: 0, history: [],
    },
    prisonRep: 0, bonds: {}, storage: {}, drops: {}, nextId: 1, lastTickAbs: 0, lastWitnessScanAbs: 0, lastRiotStepAbs: 0,
  };
  ensureNpcInventories(cw, DATA.NPCS);
  return cw;
}

/** Create every NPC's carrying inventory up front, when the world is built. */
export function ensureNpcInventories(cw: CrimeWorldState, defs: NPCDef[]): void {
  for (const def of defs) {
    let n = cw.npcs[def.id];
    if (!n) { n = blankNpc(); cw.npcs[def.id] = n; }
    if (!Array.isArray(n.inv) || !n.inv.length) n.inv = genNpcInventory(def);
  }
}

// ── Wanted poster sites ────────────────────────────────────────────────────
export interface PosterSite { id: string; label: string; x: number; z: number; yaw: number; district: string; kind: string; buildingId?: string; }

function siteKindFor(b: { id: string; name: string; kind: string }): string | null {
  const s = (b.id + ' ' + b.name + ' ' + b.kind).toLowerCase();
  if (/police|precinct|sheriff/.test(s)) return 'police';
  if (/fuel|gas|petrol/.test(s)) return 'gas';
  if (/post office|postal|mail/.test(s)) return 'post';
  if (/civic|city hall|courthouse|court|government|capitol|license/.test(s)) return 'gov';
  if (/news|herald|gazette|press|times\b|tribune/.test(s)) return 'news';
  if (/market|store|mart|pharmacy|shop|hardware|laundromat|liquor|pawn/.test(s)) return 'store';
  if (/transit|station|depot|library|school|college/.test(s)) return 'public';
  return null;
}

/** Posters go on a board beside the street door of public premises, plus bus stops and the park edge. */
export const POSTER_SITES: PosterSite[] = (() => {
  const out: PosterSite[] = [];
  const kindCount: Record<string, number> = {};
  for (const b of DATA.CITY_BUILDINGS) {
    const k = siteKindFor(b);
    if (!k) continue;
    kindCount[k] = (kindCount[k] ?? 0) + 1;
    if (kindCount[k] > 4) continue;
    out.push({ id: 'ps_' + b.id, label: `${b.name} — notice board`, x: b.x + b.w / 2 - 2.2, z: b.z + b.d / 2 + 1.0, yaw: 0, district: b.district, kind: k, buildingId: b.id });
  }
  const stops = DATA.BUS_STOPS.filter((_, i) => i % 2 === 0).slice(0, 4);
  for (const s of stops) out.push({ id: 'ps_stop_' + s.id, label: `${s.name} — poster column`, x: s.x + 1.7, z: s.z - 0.6, yaw: 0.6, district: 'Alder City', kind: 'board' });
  out.push({ id: 'ps_park', label: 'Memorial Park — community board', x: 149.2, z: -8.2, yaw: 0, district: 'West End', kind: 'board' });
  return out;
})();
export const POSTER_BY_ID: Record<string, PosterSite> = Object.fromEntries(POSTER_SITES.map((p) => [p.id, p]));

// ── Stash houses ──────────────────────────────────────────────────────────
export interface StashHouseDef { id: string; buildingId: string; name: string; dealer: string; line: string; tier: number; }
export const STASH_HOUSES: StashHouseDef[] = [
  { id: 'northside', buildingId: 'northside_storage', name: 'Northside Storage', dealer: 'Vic', line: '“Storage unit 14. Knock twice, say you were sent.”', tier: 0 },
  { id: 'harbor', buildingId: 'harbor_freight', name: 'Harbor Freight Offices', dealer: 'Mags', line: '“Back office past the crates. Bring cash, leave questions outside.”', tier: 0 },
  { id: 'rustbelt', buildingId: 'rustbelt_parts', name: 'Rustbelt Parts', dealer: 'Dee', line: '“Through the parts store. The cage at the back is open.”', tier: 1 },
  { id: 'cobalt', buildingId: 'cobalt_works', name: 'Cobalt Works', dealer: 'Ossian', line: '“Side door by the loading dock. Tell him I sent you.”', tier: 1 },
  { id: 'millers', buildingId: 'millers_salvage', name: "Miller's Salvage", dealer: 'Bex', line: '“The shed behind the scrap stacks. She does not like strangers.”', tier: 2 },
];
export const STASH_BY_ID: Record<string, StashHouseDef> = Object.fromEntries(STASH_HOUSES.map((s) => [s.id, s]));
export const STASH_BY_BUILDING: Record<string, StashHouseDef> = Object.fromEntries(STASH_HOUSES.map((s) => [s.buildingId, s]));

// ── Social bonds (friends, family, colleagues) ─────────────────────────────
/** Deterministic bonds among named NPCs: each person has two friends or kin and their workplace contacts. */
export function buildBonds(): Record<string, string[]> {
  const named = DATA.NPCS;
  const city = named.filter((n) => n.mode === 'city' && n.street).map((n) => n.id);
  const bonds: Record<string, string[]> = {};
  const link = (a: string, b: string): void => { (bonds[a] ??= []); (bonds[b] ??= []); if (a !== b && !bonds[a].includes(b)) bonds[a].push(b); if (a !== b && !bonds[b].includes(a)) bonds[b].push(a); };
  for (const n of named) {
    const r = rngFrom('bond:' + n.id);
    if (n.mode === 'city' && n.street) {
      const others = city.filter((x) => x !== n.id);
      for (let k = 0; k < 2 && others.length; k++) link(n.id, others[Math.floor(r() * others.length) % others.length]);
    } else if (n.mode === 'prison') {
      const inmates = named.filter((x) => x.mode === 'prison' && !x.isGuard && x.id !== n.id);
      if (!n.isGuard && inmates.length) link(n.id, inmates[Math.floor(r() * inmates.length) % inmates.length].id);
    }
  }
  for (const b of DATA.CITY_BUILDINGS) for (const w of b.workers ?? []) if (DATA.NPC_BY_ID[w]) for (const o of b.workers ?? []) if (o !== w && DATA.NPC_BY_ID[o]) link(w, o);
  return bonds;
}

export function bondsOf(cw: CrimeWorldState, id: string): string[] { return cw.bonds[id] ?? []; }
export function isBonded(cw: CrimeWorldState, a: string, b: string): boolean { return (cw.bonds[a] ?? []).includes(b); }

// ── NPC state ──────────────────────────────────────────────────────────────
export function blankNpc(): NpcCrimeState {
  return {
    alive: true, health: 100, activity: 'calm', fear: 0, hostility: 0, posterAwareness: 0, suspicious: 0, recognizedDay: 0,
    reportAt: 0, reportKind: '', reportIncidentId: '', reportDistrict: '', reportedDay: 0,
    downUntil: 0, injuredUntil: 0, boundUntil: 0, ambushCount: 0,
    deathAbs: 0, deathDay: 0, deathX: 0, deathZ: 0, deathDistrict: '', deathCause: '', deathByPlayer: false,
    deathDiscovered: false, deathReported: false, missingNoticed: false,
    memories: [], reactionUntil: 0, lastFightAbs: 0, inv: [], searchedOnce: false,
  };
}

export function npcState(cw: CrimeWorldState, id: string): NpcCrimeState {
  let n = cw.npcs[id];
  if (!n) {
    n = blankNpc();
    const def = (DATA.NPC_BY_ID as Record<string, unknown>)[id];
    if (def) n.inv = genNpcInventory(def as never);
    cw.npcs[id] = n;
  }
  return n;
}

export function addMemory(n: NpcCrimeState, mem: Omit<WitnessMemory, 'id'> & { id?: string }): WitnessMemory {
  const m: WitnessMemory = { id: mem.id ?? 'm' + Math.floor(Math.random() * 1e9).toString(36), ...mem } as WitnessMemory;
  n.memories.unshift(m);
  if (n.memories.length > 14) n.memories.length = 14;
  return m;
}

// ── Context passed in by the game ──────────────────────────────────────────
export interface CrimeCtx {
  abs: number; day: number; seed: number;
  inCity: boolean; inInterior: boolean; inPrison: boolean; interiorBuildingId: string;
  playerX: number; playerZ: number; district: string;
  crouching: boolean; driving: boolean; outfit: string; identityActive: boolean; identityRisk: number; identityName: string;
  night: boolean;
  /** Invisibility cheat: nobody sees the player, so no witness memories and no poster recognition. */
  invisible?: boolean;
  cityNpcs: { id: string; x: number; z: number }[];
  posOf: (id: string) => { x: number; z: number } | null;
  log: (text: string, kind?: 'info' | 'good' | 'bad' | 'crime' | 'money') => void;
  toast: (text: string, kind?: 'info' | 'good' | 'bad' | 'crime' | 'money') => void;
}

function npcDef(id: string): DefLike | null { return (DATA.NPC_BY_ID as unknown as Record<string, DefLike>)[id] ?? null; }
function npcName(id: string): string { return npcDef(id)?.name ?? 'Someone'; }

// ── Wanted posters ─────────────────────────────────────────────────────────
export function syncPosters(cw: CrimeWorldState, s: GameState): boolean {
  const want = s.player.escaped;
  let changed = false;
  if (cw.posters.active !== want) { cw.posters.active = want; changed = true; }
  if (want && cw.posters.sinceDay === 0) { cw.posters.sinceDay = Math.max(1, s.player.escapedDay); changed = true; }
  if (want && cw.posters.placedDay === 0) { cw.posters.placedDay = Math.max(1, s.player.escapedDay + 0); changed = true; }
  return changed;
}

/** Canvas-drawn poster board: a paper notice on a low street hoarding. */
export function createPosterBoard(seed = 1): THREE.Group {
  const g = new THREE.Group(); g.name = 'poster_board_' + seed;
  const wd = new THREE.MeshStandardMaterial({ color: 0x2c2621, roughness: 0.9 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.5, metalness: 0.5 });
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.0, 0.09), frame); leg.position.set(-0.62, 1.0, 0); g.add(leg);
  const leg2 = leg.clone(); leg2.position.x = 0.62; g.add(leg2);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.85, 0.07), wd); board.position.set(0, 1.35, 0.02); g.add(board);
  const faceKind = seed % 3;
  const tex = (() => {
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 320; const x = c.getContext('2d')!;
      x.fillStyle = '#e8e1cf'; x.fillRect(0, 0, 256, 320);
      x.strokeStyle = '#2a2a2a'; x.lineWidth = 6; x.strokeRect(6, 6, 244, 308);
      x.fillStyle = '#141414'; x.textAlign = 'center'; x.font = 'bold 46px Georgia, serif'; x.fillText('WANTED', 128, 62);
      x.font = 'bold 15px Arial, sans-serif'; x.fillText('FEDERAL FUGITIVE NOTICE', 128, 86);
      x.fillStyle = '#5d5a52'; x.fillRect(44, 100, 168, 150);
      x.fillStyle = '#8f8c84'; x.beginPath(); x.arc(128, 158, 38, 0, Math.PI * 2); x.fill();
      x.fillRect(86, 196, 84, 54);
      x.fillStyle = '#1b1b1b';
      for (let i = 0; i < 5; i++) x.fillRect(28, 264 + i * 9, 200 - (i % 2) * 44, 3);
      x.font = 'bold 17px Arial, sans-serif'; x.fillText('REWARD $50,000', 128, 58 + 250);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    } catch { return null; }
  })();
  const paperMat = new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : 0xd8d0bc, roughness: 0.95 });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.48), paperMat); paper.position.set(0, 1.38, 0.065); g.add(paper);
  void faceKind;
  g.traverse((o) => { (o as THREE.Mesh).castShadow = false; });
  return g;
}

// ── Incidents: creation, witnesses, discovery, reports ─────────────────────
export interface ViolenceOpts {
  kind: IncidentKind; label: string; x: number; z: number; district: string;
  loud: boolean; severity: number; lethal: boolean; victimId?: string; buildingId?: string;
  /** Forced witnesses (prison personnel and inmates are listed by the game). */
  witnesses?: string[];
  /** The player was the one who acted. */
  byPlayer: boolean;
  noiseRadius?: number;
  /** True for prison incidents: no city 911, no patrol dispatch. */
  prison?: boolean; section?: string;
}

function personalityOf(id: string): PersonalityLike {
  return npcDef(id)?.personality ?? { greed: 0.4, aggression: 0.4, friendliness: 0.5, suspicion: 0.4, honesty: 0.5, ambition: 0.4, charm: 0.4 };
}

/** Will this person pass what they know to the police? Fear, friendship and personality all pull on it. */
function reportWill(cw: CrimeWorldState, s: GameState, id: string, fearBoost = 0): number {
  const p = personalityOf(id); const n = npcState(cw, id); const rel: Relationship | undefined = s.relationships[id];
  const trust = rel?.trust ?? 0;
  const helpful = p.friendliness * 0.7 + p.honesty * 0.5;
  const nosy = p.suspicion * 0.5 + p.ambition * 0.5;
  const greedy = p.greed * 0.7;
  const fear = clamp(n.fear / 100 + fearBoost, 0, 1);
  let will = 0.18 + helpful * 0.3 + nosy * 0.25 + greedy * 0.3 - fear * 0.3 - trust * 0.004;
  if (rel && (rel.relationship === 'friend' || rel.relationship === 'partner' || rel.relationship === 'spouse')) will -= 0.35;
  if (n.posterAwareness > 0.5 && (s.records.wanted || s.player.escaped)) will += 0.08;
  return clamp(will, 0.02, 0.95);
}

/** Record a violent or noisy event. Returns the incident so the caller can attach prison logic. */
export function recordViolence(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, opts: ViolenceOpts): IncidentRecord {
  const inc: IncidentRecord = {
    id: 'inc' + (cw.nextId++), day: ctx.day, abs: ctx.abs, kind: opts.kind, label: opts.label, district: opts.district,
    x: opts.x, z: opts.z, buildingId: opts.buildingId, loud: opts.loud, severity: clamp(Math.round(opts.severity), 1, 5),
    lethal: opts.lethal, byPlayer: opts.byPlayer, victimId: opts.victimId, witnesses: [], evidence: 0.05,
    discovered: false, discoveredAbs: 0, discoveredBy: '', reported: false, reportedAbs: 0, reportCred: 0,
    policeAt: 0, policeOnScene: false, investigatedAbs: 0, closed: false, suspect: 'unknown', section: opts.section,
  };
  cw.incidents.unshift(inc);
  if (cw.incidents.length > 60) cw.incidents.length = 60;
  const lvl = opts.loud ? 'loud' : 'quiet';
  // Victim: bonds react at once when they see it. Others only later.
  const near = opts.prison || ctx.invisible ? [] : ctx.cityNpcs.filter((n) => !opts.prison && Math.hypot(n.x - opts.x, n.z - opts.z) <= (opts.loud ? (opts.noiseRadius ?? 22) : 9));
  const forced = ctx.invisible ? [] : (opts.witnesses ?? []);
  const seenIds = new Set<string>();
  const addWitness = (id: string, x: number, z: number, forcedWitness: boolean): void => {
    if (seenIds.has(id) || id === opts.victimId || id === 'dana') return;
    const n = npcState(cw, id);
    if (!n.alive) return;
    seenIds.add(id); inc.witnesses.push(id);
    const d = forcedWitness ? 5 : Math.hypot(x - opts.x, z - opts.z);
    const clarity = clamp(1 - d / (opts.loud ? 30 : 14), 0.25, 1) * (ctx.crouching && !opts.byPlayer ? 0.6 : 1);
    const strength = clamp((opts.lethal ? 0.9 : 0.72) * clarity * (0.75 + Math.random() * 0.3), 0.15, 1);
    const confidence = clamp(strength * (0.7 + personalityOf(id).honesty * 0.3), 0.1, 1);
    const kind: WitnessKind = opts.lethal ? 'death' : opts.kind === 'fight' || opts.kind === 'assault' ? 'fight' : opts.kind === 'robbery' ? 'crime' : 'disturbance';
    addMemory(n, { abs: ctx.abs, day: ctx.day, kind, text: opts.byPlayer ? `Saw what the player did: ${opts.label}.` : `Witnessed: ${opts.label}.`, strength: round1(strength), confidence: round1(confidence), reported: false });
    n.fear = clamp(n.fear + (opts.loud ? 34 : 20) + (opts.lethal ? 18 : 0), 0, 100);
    // Immediate reaction: run, hide, or stand up for someone they know.
    const p = personalityOf(id);
    const bonded = opts.victimId ? isBonded(cw, id, opts.victimId) : false;
    if (bonded && p.aggression > 0.45 && n.fear < 65) n.activity = 'help';
    else if (p.aggression > 0.7 && n.fear < 35 && Math.random() < 0.35) n.activity = 'help';
    else if (p.aggression > 0.55 && Math.random() < 0.3) n.activity = 'hide';
    else n.activity = 'flee';
    n.reactionUntil = ctx.abs + 18 + Math.floor(Math.random() * 20);
    n.hostility = clamp(n.hostility + (opts.byPlayer ? 12 + p.aggression * 22 : 4), 0, 100);
    if (n.reportAt <= ctx.abs) {
      const will = reportWill(cw, s, id, opts.loud ? 0.05 : 0);
      if (Math.random() < will) {
        const delay = opts.loud ? 2 + Math.random() * 7 : 35 + Math.random() * 230;
        n.reportAt = ctx.abs + Math.round(delay); n.reportKind = 'incident'; n.reportIncidentId = inc.id; n.reportDistrict = opts.district;
      }
    }
  };
  for (const f of forced) addWitness(f, 0, 0, true);
  for (const n of near) addWitness(n.id, n.x, n.z, false);
  // A loud incident with a caller becomes a report. A quiet one stays unknown until someone finds it.
  if (!opts.prison) {
    const callers = inc.witnesses.filter((id) => npcState(cw, id).reportKind === 'incident' && npcState(cw, id).reportIncidentId === inc.id);
    if (opts.loud && callers.length) { inc.discovered = true; inc.discoveredAbs = ctx.abs; inc.discoveredBy = callers[0]; }
  }
  inc.evidence = round1(clamp(0.05 + inc.witnesses.length * 0.05 + (opts.lethal ? 0.08 : 0) + (opts.loud ? 0.04 : 0), 0.05, 0.6));
  void lvl;
  return inc;
}

/** A witness, occupant or passer-by finds the scene. */
export function discoverIncident(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, inc: IncidentRecord, byId: string, how: string): void {
  if (inc.discovered || inc.reported) return;
  inc.discovered = true; inc.discoveredAbs = ctx.abs; inc.discoveredBy = byId;
  const n = npcState(cw, byId);
  addMemory(n, { abs: ctx.abs, day: ctx.day, kind: 'discovery', text: `Found the scene: ${inc.label}.`, strength: 0.8, confidence: 0.8, reported: false });
  n.fear = clamp(n.fear + 25, 0, 100);
  n.reactionUntil = ctx.abs + 16; if (n.alive && n.activity === 'calm') n.activity = 'flee';
  if (n.reportAt <= ctx.abs) {
    const will = Math.max(0.55, reportWill(cw, s, byId));
    if (Math.random() < will) { n.reportAt = ctx.abs + 5 + Math.round(Math.random() * 10); n.reportKind = 'incident'; n.reportIncidentId = inc.id; n.reportDistrict = inc.district; }
  }
  ctx.log(`${npcName(byId)} ${how}: ${inc.label}.`, 'crime');
}

/** A witness report or discovery becomes a crime record, a manhunt lead and a police dispatch. */
export function fileIncidentReport(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, inc: IncidentRecord, credibility: number, inPrison = false): void {
  if (inc.reported) return;
  const cred = clamp(credibility, 0.1, 1);
  inc.reported = true; inc.reportedAbs = ctx.abs; inc.reportCred = round1(cred);
  if (!inc.discovered) { inc.discovered = true; inc.discoveredAbs = ctx.abs; inc.discoveredBy = inc.discoveredBy || 'caller'; }
  const evid = round1(clamp(0.12 + inc.evidence * 0.5 + cred * 0.3 + inc.witnesses.length * 0.03, 0.08, 0.9));
  const rec: CrimeRecord = {
    id: 'cr' + (cw.nextId++), type: inc.kind === 'homicide' ? 'homicide' : inc.kind, label: inc.label, day: inc.day,
    evidence: evid, witnesses: inc.witnesses.length, status: 'open', district: inc.district, fine: 0,
  };
  s.records.crimes.unshift(rec); if (s.records.crimes.length > 40) s.records.crimes.length = 40;
  s.records.investigation = clamp(s.records.investigation + Math.round(5 + inc.severity * 3 * cred), 0, 100);
  s.stats.crimesCommitted += 0;
  if (inPrison || ctx.inPrison) {
    ctx.log(`A report goes on file: ${inc.label}.`, 'crime');
    return;
  }
  s.records.heat = clamp(s.records.heat + Math.round(5 + inc.severity * 4 * cred), 0, 100);
  if (s.records.heat >= 58 || inc.lethal && cred > 0.4) s.records.wanted = true;
  s.records.lastCrimeAt = ctx.abs;
  const m = s.expansion.manhunt; const am = s.expansion.adaptive; const day = ctx.day;
  if (m.police.opened) {
    MH.registerPublicAct(m, 'crime', ctx.abs, clamp(inc.severity * 0.5 * cred, 0.25, 2));
    if (cred > 0.22) MH.registerSighting(m, inc.district, ctx.abs, 0.3 + cred * 0.6);
    AM.rememberEvidence(am, day, `${inc.label} — reported in ${inc.district}.`, 4 + Math.round(inc.severity * cred * 3));
    AM.rememberWitness(am, day, `A witness in ${inc.district} described what happened: ${inc.label}.`, inc.district);
    AM.rememberLocation(am, day, inc.district, 3 + Math.round(inc.severity * cred * 2));
    AM.markProgress(am, day, 'witness');
  }
  // Dispatch: officers must drive there. Distance and credibility set the delay.
  inc.policeAt = ctx.abs + 14 + Math.round((1 - cred) * 18) + inc.severity * 2;
  ctx.log(`A report reaches the police: ${inc.label}${cred < 0.38 ? ' (the caller sounded unsure)' : ''}.`, 'crime');
  ctx.toast(`Police receive a report: ${inc.label}.`, 'crime');
  if (inc.witnesses.length) { inc.suspect = cred > 0.5 ? 'player_fit' : 'unknown'; }
}

function resolveNpcReports(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, inPrison = false): void {
  for (const [id, n] of Object.entries(cw.npcs)) {
    if (!n.reportAt || n.reportAt > ctx.abs) continue;
    const kind = n.reportKind; const incId = n.reportIncidentId; const district = n.reportDistrict;
    n.reportAt = 0; n.reportKind = ''; n.reportIncidentId = '';
    if (!n.alive) continue;
    const p = personalityOf(id); const def = npcDef(id);
    if (kind === 'incident') {
      const inc = cw.incidents.find((x) => x.id === incId); if (!inc || inc.reported) continue;
      const mem = n.memories.find((mm) => mm.reported === false && (mm.kind === 'fight' || mm.kind === 'death' || mm.kind === 'crime' || mm.kind === 'disturbance' || mm.kind === 'discovery'));
      if (!mem) continue;
      // Fear makes people recant. A friend of the victim does not.
      const recant = n.fear > 82 && p.honesty < 0.6 && Math.random() < 0.45;
      if (recant) { n.memories = n.memories.filter((x) => x !== mem); mem.recanted = true; n.memories.unshift({ ...mem, recanted: true }); ctx.log(`${def?.name ?? 'A witness'} tells the police they saw nothing after all.`, 'info'); continue; }
      mem.reported = true; n.reportedDay = ctx.day; n.fear = clamp(n.fear - 10, 0, 100);
      const cred = clamp((0.35 + mem.confidence * 0.45) * (0.65 + p.honesty * 0.45) * (p.friendliness > 0.6 ? 1.05 : 1), 0.15, 0.95);
      if (inPrison) { inc.reported = true; inc.reportedAbs = ctx.abs; inc.reportCred = round1(cred); continue; }
      fileIncidentReport(cw, s, ctx, inc, cred);
      ctx.log(`${def?.name ?? 'A witness'} gives a statement to the police: ${inc.label}.`, 'crime');
    } else if (kind === 'sighting' || kind === 'false') {
      const honesty = p.honesty; const aware = n.posterAwareness;
      let cred = clamp((0.3 + honesty * 0.45 + aware * 0.3) * (n.suspicious / 100), 0.12, 0.95);
      const falseReport = kind === 'false';
      if (falseReport) cred *= 0.25;
      const believed = !falseReport && cred >= 0.38 && Math.random() < 0.35 + cred * 0.55;
      const rep: SightingReport = { id: 'sg' + (cw.nextId++), abs: ctx.abs, day: ctx.day, npcId: id, npcName: def?.name ?? 'Caller', district, credibility: round1(cred), believed, falseReport };
      cw.sightings.unshift(rep); if (cw.sightings.length > 30) cw.sightings.length = 30;
      n.reportedDay = ctx.day;
      if (inPrison) continue;
      const m = s.expansion.manhunt; const am = s.expansion.adaptive;
      if (believed && m.police.opened) {
        MH.registerSighting(m, district, ctx.abs, 0.4 + cred * 0.7);
        AM.rememberWitness(am, ctx.day, `${def?.name ?? 'A caller'} reports the person on the poster came through ${district}.`, district);
        AM.rememberLocation(am, ctx.day, district, 2 + Math.round(cred * 3));
        ctx.log(`${npcName(id)} tells the police the person on the poster came through ${district}.`, 'crime');
        ctx.toast(`A caller reports a face like the poster in ${district}.`, 'crime');
      } else if (believed && !m.police.opened) {
        ctx.log(`${npcName(id)} calls the police about the poster, but no case is open yet.`, 'info');
      } else if (falseReport) {
        if (Math.random() < 0.5) ctx.log(`A caller gives the police an address in ${district}. Officers find nothing there.`, 'info');
      } else {
        ctx.log(`Police discount a shaky sighting from ${npcName(id)}.`, 'info');
      }
    }
  }
}

// ── City scan: poster recognition, witness memories, scene discovery ───────
/** Runs every few game minutes while the player is in the city. */
export function recognitionScan(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx): void {
  if (!ctx.inCity && !ctx.inInterior) return;
  if (ctx.invisible) return;
  const poster = cw.posters.active;
  const idn = s.identity; const m = s.expansion.manhunt;
  const outfitPenalty = ctx.outfit === 'prison' ? 1.0 : 0.72;
  const crouchPenalty = ctx.crouching ? 0.55 : 1;
  for (const c of ctx.cityNpcs) {
    const n = npcState(cw, c.id); if (!n.alive) continue;
    if (n.activity === 'down' || n.activity === 'flee' || n.activity === 'help') continue;
    const d = Math.hypot(c.x - ctx.playerX, c.z - ctx.playerZ);
    if (d < 45) n.posterAwareness = clamp(n.posterAwareness + 0.0015, 0, 0.95);
    if (d > 14 || n.reportAt > ctx.abs) continue;
    // Standing in the open with a weapon out draws eyes even before recognition.
    const armed = !!s.player.equippedWeapon && !ctx.driving && ['shank', 'utility_knife', 'pistol', 'revolver', 'shotgun', 'stun_baton'].includes(s.player.equippedWeapon);
    if (armed && Math.random() < 0.02 && n.hostility < 20) {
      const p = personalityOf(c.id);
      if (n.reportAt <= ctx.abs && Math.random() < 0.25 + p.suspicion * 0.3) {
        n.reportAt = ctx.abs + 6 + Math.round(Math.random() * 12); n.reportKind = 'sighting';
        n.reportDistrict = ctx.district; n.suspicious = clamp(n.suspicious + 30, 0, 100);
        n.reactionUntil = ctx.abs + 14; n.activity = 'flee';
        addMemory(n, { abs: ctx.abs, day: ctx.day, kind: 'suspicious', text: 'Saw the player carrying a weapon in the open.', strength: 0.7, confidence: 0.8, reported: false });
      }
    }
    if (!poster || !s.player.escaped || ctx.driving) continue;
    if (n.posterAwareness < 0.14) continue;
    const disguise = (idn.active ? 0.4 + (ctx.identityRisk * 0.55) : 1) * outfitPenalty * crouchPenalty * (ctx.night ? 0.8 : 1);
    // Close up and in plain sight is far riskier than a glimpse across the street.
    const closeness = d <= 6 ? 1 : d <= 10 ? 0.6 : 0.35;
    const chance = 0.085 * n.posterAwareness * disguise * closeness * (1 + Math.min(0.5, m.suspicion / 200));
    if (Math.random() > chance) continue;
    // Recognised. Now decide what kind of person they are.
    n.suspicious = clamp(75 + Math.random() * 25, 0, 100); n.recognizedDay = ctx.day;
    const p = personalityOf(c.id); const rel: Relationship | undefined = s.relationships[c.id];
    const trust = rel?.trust ?? 0; const close = rel && (rel.relationship === 'friend' || rel.relationship === 'partner' || rel.relationship === 'spouse');
    addMemory(n, { abs: ctx.abs, day: ctx.day, kind: 'poster', text: 'Recognised the face on the wanted poster.', strength: 0.85, confidence: round1(0.5 + p.honesty * 0.4), reported: false });
    if (close || trust >= 25) { ctx.log(`${npcName(c.id)} looks at you, then at the poster, and says nothing.`, 'info'); continue; }
    const nosy = p.suspicion * 0.5 + p.ambition * 0.5;
    const helpful = p.friendliness * 0.6 + p.honesty * 0.4;
    const fear = n.fear / 100;
    let will = 0.2 + nosy * 0.3 + helpful * 0.25 + p.greed * 0.25 - fear * 0.35 - trust * 0.004;
    will = clamp(will, 0.05, 0.95);
    if (Math.random() < will) {
      const falseReport = p.honesty < 0.36 && p.greed > 0.55 && Math.random() < 0.55;
      n.reportAt = ctx.abs + 4 + Math.round(Math.random() * 12);
      n.reportKind = falseReport ? 'false' : 'sighting';
      const others = MH.MANHUNT_DISTRICTS.filter((x) => x !== ctx.district);
      n.reportDistrict = falseReport ? others[Math.floor(Math.random() * others.length)] : ctx.district;
    } else {
      // Says nothing this time, but avoids the player.
      n.fear = clamp(n.fear + 18, 0, 100); n.reactionUntil = ctx.abs + 16; n.activity = 'flee';
    }
    ctx.log(`${npcName(c.id)} stares at you a little too long.`, 'info');
  }
}

/** Scene discovery by passers-by and property occupants. No fixed alert timer exists. */
function discoveryTick(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, inPrison: boolean): void {
  for (const inc of cw.incidents) {
    if (inc.discovered || inc.reported || inc.closed || inc.section) continue;
    if (inPrison) {
      // Prison scenes are found by guards on their rounds when the area is quiet.
      if (inc.day === ctx.day && Math.random() < 0.004) {
        const guard = DATA.NPCS.find((g) => g.isGuard);
        if (guard) discoverIncident(cw, s, ctx, inc, guard.id, 'found the scene on a round');
      }
      continue;
    }
    if (ctx.inPrison) continue;
    // A walking NPC who comes within sight of the scene.
    for (const c of ctx.cityNpcs) {
      const n = cw.npcs[c.id]; if (!n || !n.alive) continue;
      if (Math.hypot(c.x - inc.x, c.z - inc.z) < 9 && Math.random() < 0.012) {
        discoverIncident(cw, s, ctx, inc, c.id, 'comes across the scene');
        break;
      }
    }
    // A partner, family member or colleague notices that the victim never came home or to work.
    if (inc.victimId && !inc.discovered) {
      for (const b of bondsOf(cw, inc.victimId)) {
        const bn = cw.npcs[b]; if (!bn || !bn.alive) continue;
        if (Math.random() < 0.0007) { discoverIncident(cw, s, ctx, inc, b, `noticed ${npcName(inc.victimId)} was missing and went looking`); break; }
      }
    }
  }
}

/** Master tick: resolves due reports, discovery, police presence and scene investigation. */
export function tickWorld(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, inPrison = false): void {
  resolveNpcReports(cw, s, ctx, inPrison);
  discoveryTick(cw, s, ctx, inPrison);
  for (const inc of cw.incidents) {
    if (inc.closed) continue;
    // Officers arrive after their drive. The scene is then worked for a while.
    if (inc.policeAt && !inc.policeOnScene && !inPrison && ctx.abs >= inc.policeAt && !ctx.inPrison) {
      inc.policeOnScene = true; inc.investigatedAbs = ctx.abs + 28 + Math.round(Math.random() * 22);
      ctx.toast(`Police are at the scene: ${inc.district}.`, 'crime');
      ctx.log(`Patrol units arrive at ${inc.district} and cordon off the area.`, 'crime');
    }
    if (inc.policeOnScene && inc.investigatedAbs && ctx.abs >= inc.investigatedAbs && !inPrison) {
      // Statements are collected from whoever is willing to talk. Witnesses can be unsure.
      let statements = 0; let strong = 0;
      for (const wid of inc.witnesses) {
        const wn = cw.npcs[wid]; if (!wn || !wn.alive) continue;
        const mem = wn.memories.find((mm) => mm.reported && !mm.recanted);
        if (mem && mem.strength * mem.confidence > 0.25) { statements++; strong += mem.confidence; }
        else if (Math.random() < 0.3) { addMemory(wn, { abs: ctx.abs, day: ctx.day, kind: 'crime', text: `Gave a formal statement about ${inc.label}.`, strength: 0.6, confidence: 0.7, reported: true }); statements++; strong += 0.4; }
      }
      inc.evidence = round1(clamp(inc.evidence + 0.06 + statements * 0.05 + strong * 0.05, 0, 0.95));
      const rec = s.records.crimes.find((c) => c.label === inc.label && c.status === 'open');
      if (rec) { rec.evidence = round1(clamp(Math.max(rec.evidence, inc.evidence), 0, 1)); rec.witnesses = Math.max(rec.witnesses, statements); }
      const am = s.expansion.adaptive;
      if (s.expansion.manhunt.police.opened && statements) {
        AM.rememberEvidence(am, ctx.day, `${inc.label}: officers collect ${statements} statement${statements === 1 ? '' : 's'} at the scene.`, 3 + statements);
        if (strong > 1.1) AM.rememberPattern(am, ctx.day, `The same description is coming up around ${inc.district}.`);
      }
      inc.closed = true;
      ctx.log(`Officers finish at the scene of ${inc.label.toLowerCase()}. ${statements ? statements + ' statement' + (statements === 1 ? '' : 's') + ' taken.' : 'Nobody there would talk.'}`, 'info');
    }
    // Quiet scenes that nobody reports are left alone by the police. They stay on file.
    void s;
  }
}

// ── Daily tick: poster awareness, fading memories, healing, the underground market ──
export function dailyTick(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx): void {
  syncPosters(cw, s);
  // People see posters on their way to work. Awareness grows with time and with the size of the manhunt.
  if (cw.posters.active) {
    const heatFactor = 0.02 + Math.min(0.03, s.expansion.manhunt.publicWanted / 2500);
    for (const [id, n] of Object.entries(cw.npcs)) {
      const def = npcDef(id); if (!def || !n.alive) continue;
      if (def.mode !== 'city') continue;
      const p = personalityOf(id);
      n.posterAwareness = clamp(n.posterAwareness + heatFactor * (0.6 + p.suspicion * 0.8), 0, 0.96);
    }
  }
  for (const [id, n] of Object.entries(cw.npcs)) {
    // Memories fade: strength drops each day and weak ones are forgotten completely.
    for (const mem of n.memories) { mem.strength = round1(mem.strength - 0.035); mem.confidence = round1(mem.confidence - 0.02); }
    n.memories = n.memories.filter((mem) => mem.strength > 0.08 && mem.confidence > 0.05);
    // Fear cools off, suspicion cools slower, hostility very slowly.
    n.fear = clamp(n.fear - 6, 0, 100); n.suspicious = clamp(n.suspicious - 4, 0, 100); n.hostility = clamp(n.hostility - 1, 0, 100);
    if (n.activity === 'flee' || n.activity === 'hide' || n.activity === 'help' || n.activity === 'surrender') n.activity = 'calm';
    if (n.alive) {
      const tied = n.boundUntil > ctx.abs;
      if (n.activity === 'down' && n.downUntil && ctx.abs >= n.downUntil && !tied) n.activity = 'calm';
      if (n.health < 100) { n.health = clamp(n.health + (n.activity === 'down' ? 12 : 26), 0, 100); if (n.activity === 'down' && n.health > 35 && !tied) n.activity = 'calm'; }
      if (n.injuredUntil && ctx.abs >= n.injuredUntil) n.injuredUntil = 0;
    }
    if (n.boundUntil && ctx.abs >= n.boundUntil) { n.boundUntil = 0; if (n.activity === 'down') { n.downUntil = 0; n.activity = 'calm'; } }
  }
  // The market shifts a little every day and the dealers remember who kept coming back.
  cw.econ.day = ctx.day; cw.econ.notes = [];
  for (const hid of Object.keys(cw.stashes)) {
    const st = cw.stashes[hid];
    if (st.lastDay < ctx.day) { st.soldToday = 0; st.boughtToday = 0; }
    const r = rngFrom(`${s.seed}:econ:${hid}:${ctx.day}`);
    if (r() < 0.22) {
      const items = ['pistol', 'vest', 'stun_baton', 'cigarettes', 'phone', 'revolver'];
      const it = items[Math.floor(r() * items.length)];
      cw.econ.notes.push(`${STASH_BY_ID[hid]?.dealer ?? 'A dealer'}: ${it} is ${r() < 0.5 ? 'scarce' : 'moving fast'} this week.`);
    }
  }
  // Posters are papered over a district over the first day after the escape.
  if (cw.posters.active && cw.posters.placedDay === 0) cw.posters.placedDay = ctx.day;
  // A quiet scene with no reporter and no passer-by stays on file; an occupant may still mention it later.
  for (const inc of cw.incidents) {
    if (inc.discovered || inc.reported || inc.closed) continue;
    if (inc.buildingId) {
      const b = DATA.BUILDING_BY_ID[inc.buildingId];
      const staff = (b?.workers ?? []).filter((w) => (cw.npcs[w]?.alive ?? true));
      if (staff.length && Math.random() < 0.45) {
        const w = staff[Math.floor(Math.random() * staff.length)];
        discoverIncident(cw, s, ctx, inc, w, `arrived for a shift and found the scene at ${b?.name ?? 'the premises'}`);
      }
    }
  }
}

// ── Poster reading helper ──────────────────────────────────────────────────
export function posterText(s: GameState, siteLabel: string): string {
  const name = dataName(s);
  const idn = s.identity;
  const reward = s.expansion.manhunt.publicWanted > 40 || s.records.heat > 70 ? '$100,000' : '$50,000';
  return `<p>A fresh sheet is pasted over older ones on ${siteLabel.toLowerCase()}. <strong>WANTED</strong> in heavy block letters. <strong>FEDERAL FUGITIVE NOTICE.</strong> Reward: <strong>${reward}</strong>.</p>
    <p>Below it is the photograph from the intake desk at Blackridge State Penitentiary: your face, taken on the day you arrived under the name <strong>${name}</strong>. Under the picture: <em>“Escaped. Consider armed. Do not approach. Call Metro Police.”</em></p>
    ${idn.active && idn.firstName ? `<p>Nobody who looks at this paper sees <strong>${escapeText(idn.firstName + ' ' + idn.lastName)}</strong>. They see the man in the photograph, and they will look twice at anyone who has his jaw, his walk, or his eyes.</p>` : '<p>Anyone can look at it. Anyone can remember it. People do.</p>'}`;
}
function escapeText(t: string): string { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function dataName(s: GameState): string { return `${s.player.intakeFirst} ${s.player.intakeLast}`.trim(); }

// ── Stash economy helpers ──────────────────────────────────────────────────
/** Price multiplier for a stash house item on a given day. Demand is seeded, so it survives save and load. */
export function stashMod(cw: CrimeWorldState, s: GameState, stashId: string, itemId: string, day: number): number {
  const r = rngFrom(`${s.seed}:stash:${stashId}:${day}:${itemId}`);
  const base = 0.84 + r() * 0.34;
  const st = cw.stashes[stashId];
  const buyPush = st && st.lastDay === day ? Math.min(0.25, st.boughtToday * 0.05) : 0;
  const sellPush = st && st.lastDay === day ? Math.min(0.3, st.soldToday * 0.06) : 0;
  return clamp(base + buyPush - sellPush, 0.6, 1.3);
}

export function stashTrustDiscount(st: StashState): number {
  return st.trust >= 4 ? 0.15 : st.trust >= 2 ? 0.08 : 0;
}

export function discoverStash(cw: CrimeWorldState, s: GameState, ctx: CrimeCtx, stashId: string, via: string): boolean {
  const st = cw.stashes[stashId]; const h = STASH_BY_ID[stashId]; if (!st || !h || st.discovered) return false;
  st.discovered = true; st.discoveredDay = ctx.day; st.lastDay = ctx.day;
  ctx.log(`A side door at ${h.name}: ${h.line}`, 'crime');
  ctx.toast(`You know where to find a dealer at ${h.name}.`, 'crime');
  void s; void via;
  return true;
}

export { npcState as getNpcCrime };
