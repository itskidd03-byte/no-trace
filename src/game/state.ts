import { DEFAULT_APPEARANCE, GAME_VERSION, ITEM_DEFS, NPC_BY_ID, NPCS } from './data';
import { genNpcInventory } from './loot';
import type { Appearance, ExpansionState, GameMode, GameSettings, GameState, InventoryItem, LogEntry, Relationship, SaveMeta } from './types';
import { createRouteProgress, initEscapeExpansion } from './escapeRoutes';
import { initPrisonAi } from './prisonAi';
import { initManhunt } from './manhunt';
import { initIdentityNet } from './identityNet';
import { initCrew } from './crew';
import { initCareer } from './career';
import { initAdaptiveManhunt } from './manhuntAi';
import { initCameraNetwork } from './cameras';
import { initCrimeWorld, buildBonds, blankNpc } from './crimeSim';

export const SAVE_PREFIX = 'no_trace_save_v3_';
export const SETTINGS_KEY = 'no_trace_settings_v3';
export const CLOUD_CODE_KEY = 'no_trace_cloud_code';
export const SAVE_SLOTS = ['auto', '1', '2', '3'] as const;

export function defaultRelationship(): Relationship {
  return { trust: 0, suspicion: 0, familiarity: 0, met: false, lastTalk: -99999, memories: [], knownClaims: {}, relationship: 'stranger', hasFamily: false };
}

function createExpansion(seed: number, abs: number): ExpansionState {
  return { escape: initEscapeExpansion(), prisonAi: initPrisonAi(abs), manhunt: initManhunt(), identityNet: initIdentityNet(seed), crew: initCrew(), career: initCareer(), adaptive: initAdaptiveManhunt(), cameras: initCameraNetwork(), crime: initCrimeWorld(seed) };
}

/** Merge an expansion block from an older save over a fresh one, so old saves keep working. */
function normalizeExpansion(raw: any, seed: number, abs: number): ExpansionState {
  const base = createExpansion(seed, abs);
  if (!raw || typeof raw !== 'object') return base;
  const escRaw = raw.escape ?? {};
  const routes: ExpansionState['escape']['routes'] = { ...base.escape.routes };
  for (const [id, rp] of Object.entries<any>(escRaw.routes ?? {})) {
    const def = createRouteProgress(id);
    routes[id] = {
      ...def, ...(rp ?? {}), id,
      steps: def.steps.map((st, i) => ({ a: { ...st.a, ...(rp?.steps?.[i]?.a ?? {}) }, b: { ...st.b, ...(rp?.steps?.[i]?.b ?? {}) } })),
    };
  }
  const pai = raw.prisonAi ?? {};
  const mh = raw.manhunt ?? {};
  const net = raw.identityNet ?? {};
  const crew = raw.crew ?? {};
  const agency = (key: 'police' | 'regional' | 'fbi') => ({ ...base.manhunt[key], ...(mh[key] ?? {}), leads: Array.isArray(mh[key]?.leads) ? mh[key].leads : [] });
  const cr = raw.crime ?? {};
  const cb = base.crime;
  const crimeNpcs: typeof cb.npcs = {};
  for (const [id, n] of Object.entries<any>(cr.npcs ?? {})) {
    const row = { ...blankNpc(), ...(n ?? {}), memories: Array.isArray(n?.memories) ? n.memories : [], reportKind: n?.reportKind ?? '' };
    // Carrying inventories exist at creation: a save without one gets the deterministic loadout for that person.
    if (!Array.isArray(n?.inv)) { const def = NPC_BY_ID[id]; row.inv = def ? genNpcInventory(def) : (Array.isArray(row.inv) ? row.inv : []); }
    row.searchedOnce = !!n?.searchedOnce;
    crimeNpcs[id] = row;
  }
  // NPCs the save has never touched yet still exist: give them their inventory now.
  for (const def of NPCS) {
    if (!crimeNpcs[def.id]) crimeNpcs[def.id] = { ...blankNpc(), inv: genNpcInventory(def) };
  }
  return {
    escape: { routes, lastAttempt: escRaw.lastAttempt ?? null, failures: escRaw.failures ?? 0 },
    prisonAi: { ...base.prisonAi, ...pai, memory: Array.isArray(pai.memory) ? pai.memory : [] },
    manhunt: {
      ...base.manhunt, ...mh, police: agency('police'), regional: agency('regional'), fbi: agency('fbi'),
      shared: Array.isArray(mh.shared) ? mh.shared : [], watch: { ...base.manhunt.watch, ...(mh.watch ?? {}) },
    },
    identityNet: { ...base.identityNet, ...net, vendors: Array.isArray(net.vendors) && net.vendors.length === base.identityNet.vendors.length ? net.vendors : base.identityNet.vendors, history: Array.isArray(net.history) ? net.history : [] },
    crew: { ...base.crew, ...crew, members: Array.isArray(crew.members) ? crew.members : [], enterprises: Array.isArray(crew.enterprises) ? crew.enterprises : [], territory: { ...(crew.territory ?? {}) } },
    career: { ...base.career, ...(raw.career ?? {}) },
    adaptive: {
      ...base.adaptive, ...(raw.adaptive ?? {}),
      memory: { ...base.adaptive.memory, ...(raw.adaptive?.memory ?? {}) },
      stagnation: { ...base.adaptive.stagnation, ...(raw.adaptive?.stagnation ?? {}) },
      investigators: Array.isArray(raw.adaptive?.investigators) && raw.adaptive.investigators.length ? raw.adaptive.investigators : base.adaptive.investigators,
      events: Array.isArray(raw.adaptive?.events) ? raw.adaptive.events : [],
    },
    cameras: {
      ...base.cameras, ...(raw.cameras ?? {}),
      prison: { ...(raw.cameras?.prison ?? {}) },
      pending: Array.isArray(raw.cameras?.pending) ? raw.cameras.pending : [],
      footage: Array.isArray(raw.cameras?.footage) ? raw.cameras.footage : [],
      incidents: Array.isArray(raw.cameras?.incidents) ? raw.cameras.incidents : [],
      owned: { ...(raw.cameras?.owned ?? {}) },
      cooldowns: { ...(raw.cameras?.cooldowns ?? {}) },
    },
    crime: {
      ...cb, ...cr,
      npcs: crimeNpcs,
      posters: { ...cb.posters, ...(cr.posters ?? {}) },
      incidents: Array.isArray(cr.incidents) ? cr.incidents : [],
      sightings: Array.isArray(cr.sightings) ? cr.sightings : [],
      stashes: { ...cb.stashes, ...(cr.stashes ?? {}) },
      econ: { ...cb.econ, ...(cr.econ ?? {}), mods: { ...(cr.econ?.mods ?? {}) }, notes: Array.isArray(cr.econ?.notes) ? cr.econ.notes : [] },
      riot: {
        ...cb.riot, ...(cr.riot ?? {}),
        sections: { ...(cr.riot?.sections ?? {}) },
        factions: Array.isArray(cr.riot?.factions) ? cr.riot.factions : [],
        participants: { ...(cr.riot?.participants ?? {}) },
        history: Array.isArray(cr.riot?.history) ? cr.riot.history : [],
      },
      bonds: cr.bonds && typeof cr.bonds === 'object' && Object.keys(cr.bonds).length ? cr.bonds : buildBonds(),
      storage: cr.storage && typeof cr.storage === 'object' ? cr.storage : {},
      drops: cr.drops && typeof cr.drops === 'object' ? cr.drops : {},
    },
  };
}

export function createInitialState(appearance: Appearance, first: string, last: string, seed = Math.floor(Math.random() * 1e9)): GameState {
  const relationships: Record<string, Relationship> = {};
  for (const npc of NPCS) relationships[npc.id] = defaultRelationship();
  return {
    version: GAME_VERSION,
    seed,
    createdAt: Date.now(),
    savedAt: Date.now(),
    playTime: 0,
    time: { day: 1, minutes: 430, weather: 'clear', nextWeatherChange: 780 },
    player: {
      intakeFirst: first.trim() || 'John',
      intakeLast: last.trim() || 'Doe',
      appearance: { ...DEFAULT_APPEARANCE, ...appearance },
      needs: { health: 100, hunger: 64, thirst: 62, sleep: 72, hygiene: 66, stamina: 100, stress: 34, fitness: 25 },
      cash: 0, bank: 0, debt: 0, credit: 560,
      outfit: 'prison', inventory: [],
      jobTitle: 'Unemployed', inPrison: true, escaped: false, escapedDay: 0, escapedAt: 0,
      prison: {
        life: true, security: 0.25, alert: 0, infractions: 0, sentenceDays: 0, servedDays: 37, solitaryUntil: -1,
        escapeAttempts: 0, escapeDetected: false, uniformStolen: false, hatchOpen: false, fenceCut: false,
        serviceGateOpen: false, tunnelDiscovered: false, lastCaughtReason: '', goods: [],
      },
      position: { x: -17.25, y: 0, z: -8.4 }, yaw: Math.PI, mode: 'prison', interiorBuildingId: '',
      returnPos: { x: 58, z: 0, yaw: -Math.PI / 2 },       insideTunnel: false, lastSleptDay: 0,
      weapons: [], equippedWeapon: '', ammo: 0, armor: null,
    },
    identity: {
      active: false, firstName: '', lastName: '', dob: '', hometown: '', occupation: '', backstory: '',
      consistency: 100, reputation: 0, notoriety: 0, underworld: 0, claimsHistory: [],
    },
    relationships,
    properties: [], businesses: [], vehicles: [],
    records: { heat: 0, investigation: 0, wanted: false, arrests: 0, convictions: 0, crimes: [], lastEncounter: -99999, lastCrimeAt: -99999, lawyer: false },
    jobs: {},
    flags: {},
    log: [],
    stats: { shiftsWorked: 0, mealsEaten: 0, conversations: 0, businessesFounded: 0, propertiesBought: 0, vehiclesBought: 0, escapes: 0, arrests: 0, daysSurvived: 0, dates: 0, crimesCommitted: 0, furnitureBought: 0 },
    turf: { harbor: 'Harbor Kings', downtown: 'Neutral', industrial: 'Iron Circle', lastEventDay: 0, rivalPressure: 12 },
    businessIds: 0, taxesAccrued: 0, lastTaxDay: 0, lastRentDay: 0, undercroftHistory: [],
    expansion: createExpansion(seed, 1440 + 430),
  };
}

export function absMinute(s: GameState): number {
  return s.time.day * 1440 + s.time.minutes;
}

export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function periodOfDay(minutes: number): 'night' | 'dawn' | 'day' | 'dusk' {
  const h = minutes / 60;
  if (h < 5 || h >= 21.5) return 'night';
  if (h < 7.2) return 'dawn';
  if (h < 18.5) return 'day';
  return 'dusk';
}

export function isLockdown(s: GameState): boolean {
  const m = s.time.minutes;
  return m >= 1290 || m < 360;
}

export function playerFullName(s: GameState): string {
  const id = s.identity;
  if (id.active && id.firstName.trim()) return `${id.firstName} ${id.lastName}`.trim();
  return `${s.player.intakeFirst} ${s.player.intakeLast}`;
}

export function moneyTotal(s: GameState): number {
  return s.player.cash + s.player.bank;
}

// ── Inventory ──────────────────────────────────────────────────────────
export function addItem(list: InventoryItem[], id: string, qty = 1): void {
  const def = ITEM_DEFS[id];
  if (!def) return;
  const found = list.find((i) => i.id === id);
  if (found) found.qty += qty;
  else list.push({ ...def, qty });
}

export function countItem(list: InventoryItem[], id: string): number {
  return list.find((i) => i.id === id)?.qty ?? 0;
}

export function removeItem(list: InventoryItem[], id: string, qty = 1): boolean {
  const found = list.find((i) => i.id === id);
  if (!found || found.qty < qty) return false;
  found.qty -= qty;
  if (found.qty <= 0) list.splice(list.indexOf(found), 1);
  return true;
}

export function pushLog(s: GameState, text: string, kind: LogEntry['kind'] = 'info'): void {
  s.log.unshift({ day: s.time.day, minutes: s.time.minutes, text, kind });
  if (s.log.length > 160) s.log.length = 160;
  s.undercroftHistory.unshift(text);
  if (s.undercroftHistory.length > 200) s.undercroftHistory.length = 200;
}

// ── Local save ─────────────────────────────────────────────────────────
export function saveLocal(state: GameState, slot: string): void {
  state.savedAt = Date.now();
  localStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(state));
}

export function readLocalRaw(slot: string): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_PREFIX + slot);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch (e) {
    console.warn('Save read failed', e);
    return null;
  }
}

export function loadLocal(slot: string): GameState | null {
  return readLocalRaw(slot);
}

export function deleteLocal(slot: string): void {
  localStorage.removeItem(SAVE_PREFIX + slot);
}

export function saveMetaFromState(state: GameState, slot: string): SaveMeta {
  return {
    slot, savedAt: state.savedAt || Date.now(), day: state.time.day,
    name: `${state.player.intakeFirst} ${state.player.intakeLast}`.trim(),
    mode: state.player.mode, money: state.player.cash, escaped: state.player.escaped,
    identity: state.identity.active ? `${state.identity.firstName} ${state.identity.lastName}`.trim() : 'No new identity',
  };
}

export function listLocalMetas(): Record<string, SaveMeta | null> {
  const out: Record<string, SaveMeta | null> = {};
  for (const slot of SAVE_SLOTS) {
    const s = readLocalRaw(slot);
    out[slot] = s ? saveMetaFromState(s, slot) : null;
  }
  return out;
}

export function normalizeState(raw: any): GameState {
  // Forward-compatible merge over a fresh blank state.
  const base = createInitialState(raw?.player?.appearance ?? DEFAULT_APPEARANCE, raw?.player?.intakeFirst ?? 'John', raw?.player?.intakeLast ?? 'Doe', raw?.seed ?? 1);
  const s: GameState = {
    ...base, ...raw,
    version: GAME_VERSION,
    time: { ...base.time, ...(raw.time ?? {}) },
    player: {
      ...base.player, ...(raw.player ?? {}),
      needs: { ...base.player.needs, ...(raw.player?.needs ?? {}) },
      prison: { ...base.player.prison, ...(raw.player?.prison ?? {}), goods: Array.isArray(raw.player?.prison?.goods) ? raw.player.prison.goods.filter((g: unknown) => typeof g === 'string') : [] },
      appearance: { ...base.player.appearance, ...(raw.player?.appearance ?? {}) },
      position: { ...base.player.position, ...(raw.player?.position ?? {}) },
      returnPos: { ...base.player.returnPos, ...(raw.player?.returnPos ?? {}) },
      inventory: Array.isArray(raw.player?.inventory) ? raw.player.inventory : [],
      weapons: Array.isArray(raw.player?.weapons) ? raw.player.weapons : [],
      equippedWeapon: typeof raw.player?.equippedWeapon === 'string' ? raw.player.equippedWeapon : '',
      ammo: typeof raw.player?.ammo === 'number' ? raw.player.ammo : 0,
      armor: raw.player?.armor && typeof raw.player.armor === 'object' ? raw.player.armor : null,
    },
    identity: { ...base.identity, ...(raw.identity ?? {}), claimsHistory: raw.identity?.claimsHistory ?? [] },
    records: { ...base.records, ...(raw.records ?? {}), crimes: raw.records?.crimes ?? [] },
    stats: { ...base.stats, ...(raw.stats ?? {}) },
    turf: { ...base.turf, ...(raw.turf ?? {}) },
    relationships: { ...base.relationships },
    properties: (raw.properties ?? []).map((p: any) => ({ ...p, safeLevel: typeof p?.safeLevel === 'number' ? p.safeLevel : 0 })), businesses: raw.businesses ?? [], vehicles: raw.vehicles ?? [],
    jobs: raw.jobs ?? {}, flags: raw.flags ?? {}, log: raw.log ?? [], undercroftHistory: raw.undercroftHistory ?? [],
    expansion: normalizeExpansion(raw.expansion, raw?.seed ?? 1, (raw?.time?.day ?? 1) * 1440 + (raw?.time?.minutes ?? 430)),
  };
  for (const npc of NPCS) {
    s.relationships[npc.id] = { ...defaultRelationship(), ...(raw.relationships?.[npc.id] ?? {}) };
  }
  // Older saves do not carry the restraint fields of the combat expansion.
  for (const n of Object.values(s.expansion.crime.npcs) as any[]) {
    if (typeof n.boundUntil !== 'number') n.boundUntil = 0;
    if (typeof n.ambushCount !== 'number') n.ambushCount = 0;
  }
  // Repair corrupted mode after hot reload / old saves.
  if (s.player.prison.solitaryUntil > 0) s.player.mode = 'prison';
  // The life sentence is fixed: no older save may carry a release date into the game.
  s.player.prison.life = true; s.player.prison.sentenceDays = 0;
  return s;
}

export function readSettings(): GameSettings {
  try {
    return { ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return {} as GameSettings;
  }
}

export function writeSettings(settings: GameSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getCloudCode(): string {
  return localStorage.getItem(CLOUD_CODE_KEY) || '';
}

export function setCloudCode(code: string): void {
  if (code.trim()) localStorage.setItem(CLOUD_CODE_KEY, code.trim());
  else localStorage.removeItem(CLOUD_CODE_KEY);
}

export function modeLabel(mode: GameMode): string {
  return mode === 'prison' ? 'Blackridge Penitentiary' : mode === 'tunnel' ? 'Service Tunnel' : mode === 'interior' ? 'Interior' : 'Alder City';
}
