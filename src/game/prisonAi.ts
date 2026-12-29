import type { PrisonAiState } from './types';
import { rngFrom } from './systems';

// ── Prison security brain ────────────────────────────────────────────────
// Scheduled counts, random cell checks, searches and lockdowns, driven by "abs minutes"
// (day * 1440 + minutes). Everything is deterministic so saves replay cleanly.

/** Minutes of the day when a full count is called (07:30, 12:30, 17:30, 21:00). */
const COUNT_MINUTES = [450, 750, 1050, 1260];
const COUNT_LEN = 12;
const CHECK_LEN = 4;
const CHECK_BASE_GAP = 240;
const SEARCH_LEN = 30;
const MEMORY_TTL = 2880;
const MAX_MEMORY = 24;
const DECAY_EVERY = 20;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

function nextCountAfter(abs: number): number {
  const base = Math.floor(abs / 1440) * 1440;
  for (let d = 0; d <= 1; d++) {
    for (const m of COUNT_MINUTES) {
      const t = base + d * 1440 + m;
      if (t > abs + 0.0001) return t;
    }
  }
  return base + 1440 + COUNT_MINUTES[0];
}

function jitter(abs: number, salt: string, span: number): number {
  return Math.round((rngFrom(`${Math.floor(abs)}:${salt}`)() * 2 - 1) * span);
}

export function initPrisonAi(abs: number): PrisonAiState {
  return {
    count: null,
    nextCountAt: nextCountAfter(abs),
    nextCheckAt: abs + 90 + Math.floor(rngFrom(`prison-ai:${Math.floor(abs)}`)() * 60),
    lockdownUntil: 0,
    search: null,
    suspicion: 0,
    memory: [],
    incidents: 0,
    lastEvent: '',
    lastEventAt: 0,
  };
}

export type PrisonAiEventKind =
  | 'count_start' | 'count_pass' | 'count_fail'
  | 'check_start' | 'check_pass' | 'check_fail'
  | 'search_start' | 'search_end'
  | 'lockdown_start' | 'lockdown_end';

export interface PrisonAiEvent {
  kind: PrisonAiEventKind;
  text: string;
  suspicion?: number;
  lockdownMinutes?: number;
  search?: { x: number; z: number; label: string };
}

export interface PrisonAiEnv {
  abs: number;
  day: number;
  inPrison: boolean;
  solitary: boolean;
  alert: number;
  security: number;
  x: number;
  z: number;
  area: string;
  inHousing: boolean;
  inRestricted: boolean;
  restrictedReason: string | null;
  guardNearby: boolean;
  busy: boolean;
}

// Gradual suspicion decay needs the previous sample time; kept beside the state so the save shape stays small.
const decayClock = new WeakMap<PrisonAiState, { lastAbs: number; carry: number }>();

function decay(ai: PrisonAiState, abs: number): void {
  const prev = decayClock.get(ai);
  decayClock.set(ai, { lastAbs: abs, carry: 0 });
  const memory = ai.memory.filter((m) => abs - m.abs <= MEMORY_TTL);
  if (memory.length !== ai.memory.length) ai.memory = memory;
  if (ai.suspicion <= 0) return;
  const clock = prev ?? { lastAbs: abs, carry: 0 };
  const dt = abs - clock.lastAbs;
  if (dt <= 0 || dt > 600) return; // first tick after a load or a long pause: start fresh
  let acc = clock.carry + dt;
  let points = 0;
  while (acc >= DECAY_EVERY && points < 6) { acc -= DECAY_EVERY; points++; }
  if (points > 0) ai.suspicion = Math.max(0, ai.suspicion - points);
  decayClock.set(ai, { lastAbs: abs, carry: ai.suspicion > 0 ? acc : 0 });
}

function remember(ai: PrisonAiState, abs: number, text: string, weight: number): void {
  ai.memory.push({ abs, text, weight });
  if (ai.memory.length > MAX_MEMORY) ai.memory.splice(0, ai.memory.length - MAX_MEMORY);
}

function addSuspicion(ai: PrisonAiState, abs: number, text: string, weight: number): number {
  ai.suspicion = clamp(ai.suspicion + weight, 0, 100);
  remember(ai, abs, text, weight);
  return ai.suspicion;
}

function remaining(abs: number, until: number): number {
  return Math.max(0, Math.ceil(until - abs));
}

export function tickPrisonAi(ai: PrisonAiState, env: PrisonAiEnv): PrisonAiEvent[] {
  const out: PrisonAiEvent[] = [];
  const abs = env.abs;
  const emit = (ev: PrisonAiEvent): void => {
    out.push(ev);
    ai.lastEvent = ev.text;
    ai.lastEventAt = abs;
  };

  // Lockdown end (once)
  if (ai.lockdownUntil > 0 && abs >= ai.lockdownUntil) {
    ai.lockdownUntil = 0;
    emit({ kind: 'lockdown_end', text: 'The lockdown is lifted.' });
  }
  // Search wind-down
  if (ai.search && abs >= ai.search.until) {
    ai.search = null;
    ai.suspicion = Math.max(0, ai.suspicion - 12);
    emit({ kind: 'search_end', text: 'The search winds down.' });
  }
  decay(ai, abs);

  // Counts and checks only apply on the inside.
  if (!env.inPrison || env.solitary) {
    if (ai.count) ai.count = null;
    if (ai.nextCountAt <= abs) ai.nextCountAt = nextCountAfter(abs);
    if (ai.nextCheckAt <= abs) ai.nextCheckAt = abs + 60;
    return out;
  }

  // Resolve an active count / cell check.
  if (ai.count) {
    const c = ai.count;
    if (abs < c.endsAt) {
      if (env.inHousing && !env.inRestricted) c.reported = true;
      return out;
    }
    ai.count = null;
    const label = env.restrictedReason ?? env.area;
    if (c.kind === 'count') {
      if (c.reported) {
        ai.suspicion = Math.max(0, ai.suspicion - 2);
        emit({ kind: 'count_pass', text: 'You are in your cell when the count is checked.' });
      } else {
        const s = addSuspicion(ai, abs, 'Missed count: ' + label, 14);
        ai.incidents++;
        const mins = env.inRestricted ? 45 : 25;
        const search = { x: env.x, z: env.z, label };
        ai.search = { ...search, until: abs + SEARCH_LEN };
        ai.lockdownUntil = abs + mins;
        emit({ kind: 'count_fail', text: 'Your cell was empty at count.', suspicion: s, lockdownMinutes: mins, search });
        emit({ kind: 'lockdown_start', text: `Lockdown. ${mins} minutes.`, lockdownMinutes: mins });
        emit({ kind: 'search_start', text: `Guards are searching ${label}.`, search });
      }
    } else {
      if (c.reported) {
        emit({ kind: 'check_pass', text: 'The cell check passes without a word.' });
      } else if (env.inRestricted || env.guardNearby || ai.suspicion >= 30) {
        const s = addSuspicion(ai, abs, 'Bunk empty during a check: ' + label, 9);
        ai.incidents++;
        const mins = env.inRestricted ? 25 : 0;
        const search = { x: env.x, z: env.z, label };
        ai.search = { ...search, until: abs + SEARCH_LEN - 6 };
        if (mins > 0) ai.lockdownUntil = abs + mins;
        emit({ kind: 'check_fail', text: 'A guard finds your bunk empty during a check.', suspicion: s, lockdownMinutes: mins, search });
        emit({ kind: 'search_start', text: `Guards are searching ${label}.`, search });
        if (mins > 0) emit({ kind: 'lockdown_start', text: `Lockdown. ${mins} minutes.`, lockdownMinutes: mins });
      } else {
        emit({ kind: 'check_pass', text: 'The check passes. Nobody marks you absent.' });
      }
    }
    return out;
  }

  // Nothing starts during a lockdown or a search.
  if (abs < ai.lockdownUntil || ai.search) return out;

  if (abs >= ai.nextCountAt) {
    if (env.security >= 0.95) {
      ai.nextCountAt = nextCountAfter(abs);
    } else {
      ai.count = { kind: 'count', startedAt: abs, endsAt: abs + COUNT_LEN, reported: env.inHousing && !env.inRestricted };
      ai.nextCountAt = nextCountAfter(abs + COUNT_LEN);
      emit({ kind: 'count_start', text: 'Count is called. Everyone back to their blocks.' });
      return out;
    }
  }

  if (abs >= ai.nextCheckAt) {
    ai.count = { kind: 'check', startedAt: abs, endsAt: abs + CHECK_LEN, reported: env.inHousing && !env.inRestricted };
    ai.nextCheckAt = abs + CHECK_BASE_GAP + jitter(abs, 'check', 60);
    emit({ kind: 'check_start', text: 'A guard walks the block, counting heads.' });
  }
  return out;
}

/** Record a suspicious observation. Guards remember it for two days and it raises suspicion. */
export function noteSuspicious(ai: PrisonAiState, abs: number, text: string, weight: number): void {
  ai.suspicion = clamp(ai.suspicion + weight, 0, 100);
  remember(ai, abs, text, weight);
}

/** Force a lockdown. Returns the event when this request extends the current lockdown. */
export function startLockdown(ai: PrisonAiState, abs: number, minutes: number, text: string): PrisonAiEvent | null {
  const until = abs + Math.max(1, minutes);
  if (ai.lockdownUntil >= until) return null;
  ai.lockdownUntil = until;
  ai.lastEvent = text;
  ai.lastEventAt = abs;
  return { kind: 'lockdown_start', text, lockdownMinutes: minutes };
}

/** Where guards should converge while a search is active. */
export function guardSearchGoal(ai: PrisonAiState, abs: number): { x: number; z: number; label: string } | null {
  if (!ai.search || abs >= ai.search.until) return null;
  return { x: ai.search.x, z: ai.search.z, label: ai.search.label };
}

/** HUD lines for the active security state (lockdown > search > count > check). */
export function alertSummary(ai: PrisonAiState, abs: number): { label: string; detail: string } | null {
  if (ai.lockdownUntil > 0 && abs < ai.lockdownUntil) {
    return { label: `LOCKDOWN · ${remaining(abs, ai.lockdownUntil)}m`, detail: 'Return to your cell.' };
  }
  if (ai.search && abs < ai.search.until) {
    return { label: `SEARCH · ${ai.search.label}`, detail: 'Guards are searching.' };
  }
  if (ai.count) {
    if (ai.count.kind === 'count') {
      return { label: 'COUNT IN PROGRESS', detail: ai.count.reported ? 'Stay in your cell.' : 'Report to your cell.' };
    }
    return { label: 'CELL CHECK', detail: ai.count.reported ? 'Stay where you are.' : 'Return to your cell.' };
  }
  return null;
}

export function hudStatus(ai: PrisonAiState, abs: number): { label: string; detail: string } | null {
  return alertSummary(ai, abs);
}
