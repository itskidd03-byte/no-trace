import { rngFrom } from './systems';
import { MANHUNT_DISTRICTS } from './manhunt';
import type {
  AdaptiveManhuntState, FootageBrief, Investigator, InvestigatorAgency, InvestigatorShift, ManhuntLead, ManhuntState,
} from './types';

// ── Adaptive manhunt: investigators who learn, remember and act on their own ──────────
// Nothing here teleports anyone or reads the player's position. Intelligence only grows from
// what happened in the world (exposure, suspicion, identity pressure), and every action an
// investigator takes has an in-world reason and a visible trace in the log or case file.

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const round1 = (v: number): number => Math.round(v * 10) / 10;

type InvestigatorBase = Omit<Investigator, 'memory' | 'relations' | 'mistakes' | 'lastActionDay' | 'lastAction' | 'active'>;

const INVESTIGATORS: InvestigatorBase[] = [
  { id: 'inv_cole', name: 'Det. Mara Cole', agency: 'police', role: 'Patrol detective', experience: 9, skill: 0.72, intelligence: 0.7, personality: 'Aggressive', motivation: 'Close the case before the press does', shift: 'day' },
  { id: 'inv_howard', name: 'Sgt. Elias Howard', agency: 'police', role: 'Watch commander', experience: 21, skill: 0.8, intelligence: 0.75, personality: 'Methodical', motivation: 'Keep the precinct steady', shift: 'swing' },
  { id: 'inv_briggs', name: 'Officer Tessa Briggs', agency: 'police', role: 'Junior officer', experience: 2, skill: 0.38, intelligence: 0.4, personality: 'Eager', motivation: 'Make detective first grade', shift: 'night' },
  { id: 'inv_navarro', name: 'Det. Luis Navarro', agency: 'police', role: 'Neighbourhood liaison', experience: 12, skill: 0.66, intelligence: 0.62, personality: 'Patient', motivation: 'The street talks when asked kindly', shift: 'day' },
  { id: 'inv_reese', name: 'SSA Diane Reese', agency: 'fbi', role: 'Fugitive task force lead', experience: 16, skill: 0.86, intelligence: 0.88, personality: 'Methodical', motivation: 'Build a case that holds in court', shift: 'day' },
  { id: 'inv_keller', name: 'SA Aaron Keller', agency: 'fbi', role: 'Case agent', experience: 7, skill: 0.6, intelligence: 0.55, personality: 'Aggressive', motivation: 'Be first through the door', shift: 'swing' },
  { id: 'inv_whitfield', name: 'SA June Whitfield', agency: 'fbi', role: 'Intelligence analyst', experience: 11, skill: 0.7, intelligence: 0.8, personality: 'Cautious', motivation: 'Patterns tell the truth', shift: 'night' },
];

export function initAdaptiveManhunt(): AdaptiveManhuntState {
  return {
    policeIntel: 6, fbiIntel: 0,
    memory: { locations: [], witnesses: [], evidence: [], associates: [], patterns: [], disproven: [], encounters: [] },
    stagnation: { lastProgressDay: 0, lastTipDay: -99, tips: 0, lastProgressKind: '' },
    investigators: INVESTIGATORS.map((d) => ({
      ...d, memory: [], relations: [], mistakes: 0, lastActionDay: 0, lastAction: 'Idle',
      active: d.agency === 'police',
    })),
    events: [], lastTickAt: 0, lastActionAbs: 0, intelDay: 0, policeGainToday: 0, fbiGainToday: 0,
  };
}

export function intelTier(v: number): string {
  return v >= 85 ? 'Sophisticated' : v >= 60 ? 'Coordinated' : v >= 30 ? 'Developing' : 'Limited';
}

export function investigatorShiftAt(hour: number): InvestigatorShift {
  return hour >= 7 && hour < 15 ? 'day' : hour >= 15 && hour < 23 ? 'swing' : 'night';
}

/** Record real life progress (a job, a course, a business, a home, a crew, new papers). This resets the stagnation clock. */
export function markProgress(am: AdaptiveManhuntState, day: number, kind: string): void {
  if (day < am.stagnation.lastProgressDay) return;
  am.stagnation.lastProgressDay = day;
  am.stagnation.lastProgressKind = kind;
}

/** Whole days since the last meaningful step toward a new life. */
export function stagnationDays(am: AdaptiveManhuntState, day: number): number {
  return Math.max(0, day - am.stagnation.lastProgressDay);
}

function pushCap<T>(list: T[], item: T, cap: number): void {
  list.unshift(item);
  if (list.length > cap) list.length = cap;
}

export function rememberEvidence(am: AdaptiveManhuntState, day: number, text: string, strength = 5): void {
  pushCap(am.memory.evidence, { day, text, strength }, 12);
}
export function rememberWitness(am: AdaptiveManhuntState, day: number, text: string, district: string): void {
  pushCap(am.memory.witnesses, { day, text, district }, 12);
}
export function rememberAssociate(am: AdaptiveManhuntState, day: number, text: string): void {
  pushCap(am.memory.associates, { day, text }, 10);
}
export function rememberPattern(am: AdaptiveManhuntState, day: number, text: string): void {
  pushCap(am.memory.patterns, { day, text }, 10);
}
export function rememberEncounter(am: AdaptiveManhuntState, day: number, text: string): void {
  pushCap(am.memory.encounters, { day, text }, 10);
}
export function rememberLocation(am: AdaptiveManhuntState, day: number, district: string, strength: number): void {
  const existing = am.memory.locations.find((l) => l.district === district);
  if (existing) { existing.strength = round1(Math.min(30, Math.max(existing.strength, strength) + 2)); existing.day = day; return; }
  pushCap(am.memory.locations, { district, strength: round1(strength), day }, 10);
}

export interface AdaptiveEnv {
  abs: number; day: number; hour: number; escaped: boolean; inPrison: boolean; district: string;
  exposure: number; identityActive: boolean; identityLink: number; publicWanted: number; suspicion: number;
  /** Unreviewed camera footage. The game supplies fresh lists and records the review on the camera network. */
  syncFootage?: () => FootageBrief[];
  reviewFootage?: (id: string, investigator: string, agency: InvestigatorAgency, abs: number) => void;
}
export interface AdaptiveEvent {
  kind: 'tip' | 'activity' | 'coord' | 'false' | 'intel';
  agency: InvestigatorAgency | 'all';
  text: string;
  toast: boolean;
}

function watchedDistrict(m: ManhuntState, r: () => number): string | null {
  const keys = Object.keys(m.watch).filter((d) => m.watch[d] > 4);
  if (!keys.length) return null;
  return keys[Math.floor(r() * keys.length) % keys.length];
}

function agencyOf(m: ManhuntState, id: InvestigatorAgency): ManhuntState['police'] {
  return id === 'fbi' ? m.fbi : m.police;
}

function investigatorAct(
  am: AdaptiveManhuntState, m: ManhuntState, inv: Investigator, env: AdaptiveEnv, r: () => number,
): AdaptiveEvent | null {
  const intel = inv.agency === 'fbi' ? am.fbiIntel : am.policeIntel;
  const ag = agencyOf(m, inv.agency);
  if (!ag.opened) return null;
  const mem = am.memory;
  const aggressive = inv.personality === 'Aggressive';
  const options: string[] = ['canvass'];
  if (mem.witnesses.length) options.push('interview');
  if (mem.evidence.length) options.push('review');
  if (env.identityActive && intel >= 30) options.push('identity');
  if (aggressive || intel >= 45) options.push('pressure');
  if (inv.agency === 'fbi' && am.policeIntel >= 35) options.push('coordinate');
  if (intel < 55) options.push('false');
  if (aggressive) options.push('street');
  const footage = env.syncFootage ? env.syncFootage() : [];
  if (footage.length) options.push('footage');
  const act = options[Math.floor(r() * options.length) % options.length];
  let text = ''; let kind: AdaptiveEvent['kind'] = 'activity';

  if (act === 'canvass') {
    const district = r() < 0.5 ? env.district : (watchedDistrict(m, r) ?? MANHUNT_DISTRICTS[Math.floor(r() * MANHUNT_DISTRICTS.length)]);
    const found = r() < 0.2 + inv.skill * 0.35 + intel / 320;
    text = `${inv.name} canvasses ${district} door by door, asking who has moved in lately.`;
    if (found && !env.inPrison) {
      rememberLocation(am, env.day, district, 6 + inv.skill * 8);
      ag.progress = clamp(ag.progress + 0.6 + inv.skill, 0, 100);
      text += ' Someone remembers a face, but not a name.';
    } else {
      text += ' Doors close. Nothing new.';
      if (aggressive) inv.mistakes++;
    }
  } else if (act === 'interview') {
    const w = mem.witnesses[Math.floor(r() * mem.witnesses.length) % mem.witnesses.length];
    text = `${inv.name} goes back over a witness statement from ${w.district}.`;
    if (r() < 0.4 + inv.skill * 0.4) {
      ag.progress = clamp(ag.progress + 0.5, 0, 100);
      rememberEncounter(am, env.day, `${inv.name} took a longer statement from a witness in ${w.district}.`);
    }
  } else if (act === 'review') {
    text = `${inv.name} clears a table and reads the evidence file again, line by line.`;
    if (r() < 0.5 + inv.skill * 0.3) {
      ag.progress = clamp(ag.progress + 0.5, 0, 100);
      if (inv.agency === 'fbi') am.fbiIntel = clamp(am.fbiIntel + 0.3, 0, 100);
      else am.policeIntel = clamp(am.policeIntel + 0.3, 0, 100);
    }
  } else if (act === 'identity') {
    text = `${inv.name} pulls the records on the new name and holds them next to the old file.`;
    if (r() < 0.25 + intel / 260) {
      m.identityLink = clamp(m.identityLink + 0.8, 0, 100);
      rememberPattern(am, env.day, `${inv.name} found a small fault line in the new name's history.`);
    }
  } else if (act === 'pressure') {
    const district = watchedDistrict(m, r) ?? env.district;
    m.watch[district] = clamp((m.watch[district] ?? 0) + 6, 0, 100);
    text = `${inv.name} puts extra patrols on ${district} and tells officers to stop and ask.`;
    if (inv.agency === 'police') rememberLocation(am, env.day, district, 4);
  } else if (act === 'street') {
    text = `${inv.name} works the street for names, leaning on old contacts.`;
    if (r() < 0.35) rememberAssociate(am, env.day, `A contact of ${inv.name} says the escapee may have had help on the outside.`);
  } else if (act === 'coordinate') {
    text = 'The FBI and Metro Police spread both files on one table and compare leads.';
    const top = [...m.police.leads].sort((a, b) => b.strength - a.strength).slice(0, 2);
    for (const l of top) if (!m.shared.includes(l.text)) { m.shared.unshift(l.text); if (m.shared.length > 8) m.shared.length = 8; }
    m.police.progress = clamp(m.police.progress + 0.4, 0, 100);
    m.fbi.progress = clamp(m.fbi.progress + 0.4, 0, 100);
    kind = 'coord';
  } else if (act === 'footage') {
    const f = footage[Math.floor(r() * footage.length) % footage.length];
    const place = f.label.split(' — ')[0];
    text = `${inv.name} drives to ${place} and asks to see the security footage from day ${f.day}.`;
    env.reviewFootage?.(f.id, inv.name, inv.agency, env.abs);
    ag.progress = clamp(ag.progress + 0.5 + inv.skill * 0.6, 0, 100);
    const lead: ManhuntLead = { id: `ftrev_${f.id}_${inv.id}`, day: env.day, kind: 'sighting', district: f.district, strength: 5 + Math.round(inv.skill * 6), text: `Footage from ${place} is collected and compared with the case file.` };
    ag.leads.unshift(lead); if (ag.leads.length > 10) ag.leads.length = 10;
    rememberEvidence(am, env.day, `${inv.name} reviewed camera footage from ${place} (${f.grade}).`, 4);
  } else if (act === 'false') {
    const district = MANHUNT_DISTRICTS[Math.floor(r() * MANHUNT_DISTRICTS.length) % MANHUNT_DISTRICTS.length];
    ag.progress = clamp(ag.progress - 0.6, 0, 100);
    inv.mistakes++;
    pushCap(mem.disproven, { day: env.day, text: `${inv.name} followed a lead in ${district}. It came to nothing.` }, 10);
    text = `${inv.name} spends the shift chasing a lead in ${district}. It comes to nothing.`;
    kind = 'false';
  }
  inv.lastAction = text; inv.lastActionDay = env.day;
  pushCap(inv.memory, { day: env.day, text }, 8);
  return { kind, agency: inv.agency, text, toast: false };
}

/** One 30-minute step of the adaptive investigation. */
function adaptiveStep(am: AdaptiveManhuntState, m: ManhuntState, env: AdaptiveEnv, seed: number): { tip: AdaptiveEvent | null; action: AdaptiveEvent | null } {
  let tip: AdaptiveEvent | null = null; let action: AdaptiveEvent | null = null;
  const stepMin = 30;
  const r = rngFrom(`${seed}:adapt:${env.abs}`);
  if (am.intelDay !== env.day) { am.intelDay = env.day; am.policeGainToday = 0; am.fbiGainToday = 0; }
  const fbiActive = m.fbi.opened;

  // 1. Intelligence grows only from what the player actually exposed (capped per day).
  if (!env.inPrison) {
    const pWant = clamp(env.exposure * 0.9 + env.suspicion / 160 + m.suspicion / 300 + (m.identityLink > 30 ? 0.15 : 0), 0, 1.2) * (stepMin / 120);
    const pGain = Math.min(pWant, Math.max(0, 4 - am.policeGainToday));
    if (pGain > 0.001) { am.policeIntel = clamp(am.policeIntel + pGain, 0, 100); am.policeGainToday += pGain; }
    if (fbiActive) {
      const fWant = clamp(am.policeIntel / 420 + m.identityLink / 320 + m.publicWanted / 420 + (env.identityActive ? 0.12 : 0), 0, 1) * (stepMin / 120) * 0.8;
      const fGain = Math.min(fWant, Math.max(0, 3 - am.fbiGainToday));
      if (fGain > 0.001) { am.fbiIntel = clamp(am.fbiIntel + fGain, 0, 100); am.fbiGainToday += fGain; }
    }
  }

  // 2. Seven-day stagnation rule: a hidden, inactive life draws an anonymous tip.
  //    The tip names a possible area only, never an address. Sometimes it is simply wrong.
  const streak = stagnationDays(am, env.day);
  if (!env.inPrison && streak >= 7 && env.day - am.stagnation.lastTipDay >= 7) {
    am.stagnation.lastTipDay = env.day; am.stagnation.tips++;
    const truth = r() < 0.7;
    const district = truth ? env.district : MANHUNT_DISTRICTS[Math.floor(r() * MANHUNT_DISTRICTS.length) % MANHUNT_DISTRICTS.length];
    const text = `An anonymous caller says someone has been keeping to themselves in ${district}.`;
    const lead: ManhuntLead = { id: `tip_${env.abs}`, day: env.day, kind: 'witness', text, district, strength: truth ? 10 : 5 };
    m.police.leads.unshift(lead); if (m.police.leads.length > 10) m.police.leads.length = 10;
    rememberWitness(am, env.day, text, district);
    m.watch[district] = clamp((m.watch[district] ?? 0) + (truth ? 26 : 12), 0, 100);
    if (fbiActive && (am.fbiIntel >= 40 || m.status === 'fbi' || m.status === 'national')) {
      const fLead: ManhuntLead = { ...lead, id: `tip_fbi_${env.abs}` };
      m.fbi.leads.unshift(fLead); if (m.fbi.leads.length > 10) m.fbi.leads.length = 10;
      if (!m.shared.includes(text)) { m.shared.unshift(text); if (m.shared.length > 8) m.shared.length = 8; }
    }
    if (!truth) {
      pushCap(am.memory.disproven, { day: env.day, text: `Anonymous tip about ${district}: nobody there matched the description.` }, 10);
      m.police.progress = clamp(m.police.progress - 1.5, 0, 100);
    }
    tip = { kind: 'tip', agency: 'all', text: `A tip line call points patrols toward ${district}.`, toast: true };
    pushCap(am.events, { day: env.day, abs: env.abs, agency: 'all', text, kind: 'tip' }, 16);
  }

  // 3. One investigator action an hour, by whoever is on shift.
  if (env.abs - am.lastActionAbs >= 60) {
    am.lastActionAbs = env.abs;
    const shift = investigatorShiftAt(env.hour);
    const pool = am.investigators.filter((i) => (i.agency === 'police' || fbiActive) && i.shift === shift);
    if (pool.length) {
      const inv = pool[Math.floor(r() * pool.length) % pool.length];
      const ev = investigatorAct(am, m, inv, env, r);
      if (ev) {
        action = ev;
        pushCap(am.events, { day: env.day, abs: env.abs, agency: inv.agency, text: ev.text, kind: ev.kind }, 16);
      }
    }
  }

  // 4. Federal personnel come on strength once the federal file opens.
  if (fbiActive) for (const i of am.investigators) if (i.agency === 'fbi') i.active = true;
  return { tip, action };
}

/**
 * Advance the adaptive investigation. Called every frame by the game; it only does work every
 * 30 game minutes. A long sleep, work shift or bus ride skips many hours in one call, so the
 * missing half hours are replayed one at a time: intelligence and investigator shifts follow
 * game time, not frame time. Returns events of note (tips, coordination) for the game to show.
 */
export function tickAdaptive(am: AdaptiveManhuntState, m: ManhuntState, env: AdaptiveEnv, seed: number): AdaptiveEvent[] {
  if (!env.escaped) return [];
  if (env.abs - am.lastTickAt < 30) return [];
  if (am.lastTickAt > env.abs) { am.lastTickAt = 0; am.lastActionAbs = Math.min(am.lastActionAbs, env.abs); } // the clock never runs backwards
  const MAX_STEPS = 96; // replay at most 48 hours in one call
  const nextDue = am.lastTickAt <= 0 ? 0 : am.lastTickAt + 30;
  let tickAbs = nextDue === 0 || env.abs - nextDue > MAX_STEPS * 30 ? env.abs - 30 : nextDue;
  am.lastTickAt = env.abs;
  const tips: AdaptiveEvent[] = []; const acts: AdaptiveEvent[] = [];
  let guard = 0;
  while (tickAbs <= env.abs && guard++ < MAX_STEPS) {
    const stepAbs = tickAbs; tickAbs += 30;
    const day = Math.floor(stepAbs / 1440);
    const hour = Math.floor((stepAbs - day * 1440) / 60);
    const ev = adaptiveStep(am, m, { ...env, abs: stepAbs, day, hour }, seed);
    if (ev.tip) tips.push(ev.tip);
    if (ev.action) acts.push(ev.action);
  }
  // Always report tips; keep the log readable by showing only the last two other actions.
  return [...tips, ...acts.slice(-2)].slice(0, 4);
}

/** Compact view for the case file panel. */
export function adaptiveSummary(am: AdaptiveManhuntState, m: ManhuntState, day: number): {
  policeIntel: number; fbiIntel: number; policeTier: string; fbiTier: string; tips: number; quietDays: number;
  witnesses: number; evidence: number; associates: number; patterns: number; disproven: number; locations: number;
  investigators: { id: string; name: string; agency: InvestigatorAgency; role: string; experience: number; skill: number; personality: string; shift: string; active: boolean; lastAction: string; lastActionDay: number; mistakes: number }[];
  events: { day: number; agency: string; text: string; kind: string }[];
} {
  return {
    policeIntel: Math.round(am.policeIntel), fbiIntel: Math.round(am.fbiIntel),
    policeTier: intelTier(am.policeIntel), fbiTier: intelTier(am.fbiIntel),
    tips: am.stagnation.tips, quietDays: stagnationDays(am, day),
    witnesses: am.memory.witnesses.length, evidence: am.memory.evidence.length, associates: am.memory.associates.length,
    patterns: am.memory.patterns.length, disproven: am.memory.disproven.length, locations: am.memory.locations.length,
    investigators: am.investigators.map((i) => ({
      id: i.id, name: i.name, agency: i.agency, role: i.role, experience: i.experience, skill: i.skill, personality: i.personality,
      shift: i.shift, active: i.active && (i.agency === 'police' || m.fbi.opened), lastAction: i.lastAction, lastActionDay: i.lastActionDay, mistakes: i.mistakes,
    })),
    events: am.events.slice(0, 8).map((e) => ({ day: e.day, agency: e.agency, text: e.text, kind: e.kind })),
  };
}

