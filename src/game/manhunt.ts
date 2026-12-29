import { rngFrom } from './systems';
import type {
  ManhuntAgency, ManhuntAgencyId, ManhuntEnv, ManhuntEvent, ManhuntLead, ManhuntLeadKind, ManhuntState, ManhuntStatus,
} from './types';

// ── Manhunt: independent police, regional and FBI investigations ──────────
// The agencies never know where the fugitive is. They collect leads, build case progress,
// watch districts and slowly tie the new identity to the old one.

export const MANHUNT_DISTRICTS: string[] = [
  'Downtown', 'West End', 'Dockside Industrial', 'Northside', 'Southside', 'Harbor Hill', 'Route 9 Strip', 'County Line',
];

const AGENCY_IDS: ManhuntAgencyId[] = ['police', 'regional', 'fbi'];
const AGENCY_NAMES: Record<ManhuntAgencyId, string> = {
  police: 'Metro Police',
  regional: 'Regional Fugitive Task Force',
  fbi: 'FBI Fugitive Task Force',
};
const STATUS_LABEL: Record<ManhuntStatus, string> = {
  none: 'No open case',
  local: 'Local police case',
  regional: 'Regional fugitive case',
  fbi: 'FBI fugitive case',
  national: 'National manhunt',
};
const STATUS_TEXT: Record<ManhuntStatus, string> = {
  none: 'The case is closed.',
  local: 'Metro Police carry the case. Patrol units have the intake photograph.',
  regional: 'The Regional Fugitive Task Force is now on the case.',
  fbi: 'The FBI has joined the search as a full partner.',
  national: 'The case is now a national manhunt. Every state line has the notice.',
};

const LEAD_TEXT: Record<ManhuntLeadKind, string[]> = {
  witness: [
    'A former cell mate gives a statement about the yard.',
    'A guard is interviewed about the night of the escape.',
    'A visitor remembers who was at the fence that evening.',
    'A clerk at the intake desk is asked to look at old forms.',
  ],
  evidence: [
    'The property room logs an item that was left behind.',
    'Technicians go back over the fence line for trace evidence.',
    'A locker is checked again and a list is written up.',
    'The intake photograph is sent out for a clearer copy.',
  ],
  sighting: [
    'A shopkeeper thinks a new face came through {district} lately.',
    'Someone in {district} reports a face that matches the notice.',
    'A driver tells officers about a passenger in {district}.',
    'A night clerk in {district} remembers a customer who paid cash.',
  ],
  identity: [
    'A records clerk finds a file that does not add up.',
    'An employment record is checked against state files.',
    'A landlord in {district} is asked about a new tenant.',
    'A database match is flagged for a closer look.',
  ],
  financial: [
    'A bank teller flags unusual cash movement.',
    'A pawn shop log is pulled for the week.',
    'Payments under the new name draw a second look.',
    'A deposit pattern is checked against the case file.',
  ],
  associate: [
    'An old contact is picked up for questioning.',
    'A known associate is watched for a few days.',
    'A phone call from a former friend is reviewed.',
    'People from the old neighbourhood are asked about a face.',
  ],
};

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const round1 = (v: number): number => Math.round(v * 10) / 10;

function closedAgency(): ManhuntAgency {
  return { opened: false, openedDay: 0, progress: 0, pressure: 0, leads: [], nextActionAt: 0 };
}

export function initManhunt(): ManhuntState {
  return {
    police: closedAgency(), regional: closedAgency(), fbi: closedAgency(),
    shared: [], publicWanted: 0, suspicion: 0, identityLink: 0,
    status: 'none', watch: {}, lastTickAt: 0, nextEventAt: 0, caseOpenedDay: 0,
  };
}

function pickWeighted<T>(r: () => number, items: [T, number][]): T {
  let total = 0;
  for (const [, w] of items) total += Math.max(0, w);
  let roll = r() * total;
  for (const [v, w] of items) {
    roll -= Math.max(0, w);
    if (roll <= 0) return v;
  }
  return items[items.length - 1][0];
}

function kindWeights(env: ManhuntEnv): [ManhuntLeadKind, number][] {
  return [
    ['witness', env.openWitnesses > 0 ? 2 : 0.6],
    ['evidence', env.openEvidence > 0 ? 1.5 : 0.4],
    ['sighting', 0.3 + Math.max(0, env.exposure) * 3 + (Math.max(0, env.districtWatch) / 100) * 2],
    ['identity', env.identityActive ? 0.4 + Math.max(0, env.identityRisk) * 3 : 0.05],
    ['financial', 0.2 + (env.notoriety > 10 ? 0.8 : 0) + (env.openCrimes > 0 ? 0.5 : 0)],
    ['associate', env.underworld > 10 ? 0.3 + env.underworld / 100 : 0.05],
  ];
}

function pickDistrict(r: () => number, m: ManhuntState, env: ManhuntEnv, kind: ManhuntLeadKind): string {
  if (kind === 'sighting' && env.exposure > 0.02) {
    const items = MANHUNT_DISTRICTS.map((d) => [d, 1 + (m.watch[d] ?? 0) + (d === env.district ? 2 : 0)] as [string, number]);
    return pickWeighted(r, items);
  }
  return MANHUNT_DISTRICTS[Math.floor(r() * MANHUNT_DISTRICTS.length) % MANHUNT_DISTRICTS.length];
}

function addLead(m: ManhuntState, agency: ManhuntAgencyId, kind: ManhuntLeadKind, env: ManhuntEnv, r: () => number): ManhuntLead {
  const district = pickDistrict(r, m, env, kind);
  const templates = LEAD_TEXT[kind];
  const text = templates[Math.floor(r() * templates.length) % templates.length].split('{district}').join(district);
  const strength = round1(4 + r() * 12);
  const lead: ManhuntLead = { id: `mh_${agency}_${env.abs}`, day: env.day, kind, text, district, strength };
  const ag = m[agency];
  ag.leads.unshift(lead);
  if (ag.leads.length > 10) ag.leads.length = 10;
  return lead;
}

function shareTop(m: ManhuntState, from: ManhuntAgency, n: number): void {
  const top = [...from.leads].sort((a, b) => b.strength - a.strength).slice(0, n);
  for (const l of top) if (!m.shared.includes(l.text)) m.shared.unshift(l.text);
  if (m.shared.length > 8) m.shared.length = 8;
}

function addWatch(m: ManhuntState, district: string, amount: number, currentDistrict: string, events: ManhuntEvent[]): void {
  const prev = m.watch[district] ?? 0;
  const next = clamp(prev + amount, 0, 100);
  m.watch[district] = next;
  if (prev < 55 && next >= 55 && currentDistrict === district) {
    events.push({ kind: 'checkpoint', agency: 'all', text: `Units are stopping people in ${district}.`, district });
  }
}

function nextStatus(m: ManhuntState): ManhuntStatus {
  if (!m.police.opened) return 'none';
  if (m.fbi.opened && (m.publicWanted >= 80 || m.fbi.progress >= 75)) return 'national';
  if (m.fbi.opened) {
    // National status can step back down when the pressure falls again.
    if (m.status === 'national' && m.publicWanted >= 60 && m.fbi.progress >= 60) return 'national';
    return 'fbi';
  }
  if (m.regional.opened) return 'regional';
  return 'local';
}

export function tickManhunt(m: ManhuntState, env: ManhuntEnv, seed: number): ManhuntEvent[] {
  if (!env.escaped) return [];
  if (env.abs - m.lastTickAt < 60) return [];
  m.lastTickAt = env.abs;
  const events: ManhuntEvent[] = [];
  let leadEvents = 0;
  const r = rngFrom(`${seed}:mh:${env.abs}`);

  // 1. The local case opens on the first tick after the escape.
  if (!m.police.opened) {
    m.police.opened = true; m.police.openedDay = env.day; m.police.progress = Math.max(m.police.progress, 4);
    m.caseOpenedDay = env.day;
    m.police.nextActionAt = env.abs + 120;
    m.status = 'local';
    events.push({ kind: 'status', agency: 'police', text: 'The escape from Blackridge Penitentiary is logged. Metro Police open a case.' });
  }

  // 2. Each open agency takes one action when its timer is due.
  const picked: string[] = [];
  const takeAction = (id: ManhuntAgencyId): void => {
    const ag = m[id];
    if (!ag.opened || env.abs < ag.nextActionAt) return;
    ag.nextActionAt = Math.round(env.abs + 150 + r() * 120);
    let gain: number;
    if (id === 'police') {
      gain = (2.5 + r() * 3.5) * (1 + env.openEvidence * 0.6 + Math.min(3, env.openWitnesses) * 0.15
        + (env.abs - env.lastCrimeAbs < 360 ? 0.25 : 0) + Math.max(0, env.districtWatch) / 150 + Math.max(0, env.exposure) * 0.5);
    } else if (id === 'regional') {
      gain = (2 + r() * 3) * (1 + m.police.progress / 120 + m.publicWanted / 150 + Math.min(5, Math.max(0, env.day - env.escapedDay)) * 0.06);
    } else {
      gain = (2 + r() * 3) * (1 + Math.max(0, env.identityRisk) * 1.5 + m.identityLink / 120 + env.openEvidence * 0.4 + Math.max(0, env.notoriety) / 150);
    }
    gain = clamp(gain, 1, 10);
    ag.progress = clamp(ag.progress + gain, 0, 100);
    ag.pressure = clamp(ag.pressure + gain * 0.6 - (env.inPrison ? 3 : 0.6), 0, 100);
    const lead = addLead(m, id, pickWeighted(r, kindWeights(env)), env, r);
    if (lead.kind === 'sighting') {
      picked.push(lead.district);
      addWatch(m, lead.district, lead.strength * 0.6, env.district, events);
    }
    if (leadEvents < 2) {
      events.push({ kind: 'lead', agency: id, text: lead.text, district: lead.district, strength: lead.strength });
      leadEvents++;
    }
  };
  takeAction('police'); takeAction('regional'); takeAction('fbi');

  // 3. District watch decays where no sighting landed this tick.
  for (const d of Object.keys(m.watch)) {
    if (!picked.includes(d)) m.watch[d] = Math.max(0, m.watch[d] - 0.5);
    if (m.watch[d] <= 0.05) delete m.watch[d];
  }

  // 4. Regional and federal agencies join at their thresholds and share what they have.
  if (!m.regional.opened && (env.day - m.caseOpenedDay >= 1 || m.police.progress >= 25)) {
    m.regional.opened = true; m.regional.openedDay = env.day;
    m.regional.progress = Math.max(m.regional.progress, m.police.progress * 0.4);
    m.regional.nextActionAt = Math.round(env.abs + 90 + r() * 60);
    shareTop(m, m.police, 3);
  }
  if (!m.fbi.opened && (env.day - m.caseOpenedDay >= 2 || m.publicWanted >= 40 || m.regional.progress >= 40)) {
    m.fbi.opened = true; m.fbi.openedDay = env.day;
    m.fbi.progress = Math.max(m.fbi.progress, m.regional.progress * 0.4);
    m.fbi.nextActionAt = Math.round(env.abs + 90 + r() * 60);
    shareTop(m, m.police, 5); shareTop(m, m.regional, 5);
    events.push({ kind: 'fbi_open', agency: 'fbi', text: 'The FBI Fugitive Task Force opens its own file on the escape.' });
  }

  // 5. Shared information: every fourth tick a lagging agency gets a small boost.
  const tickIndex = Math.floor(env.abs / 60);
  if (tickIndex % 4 === 0) {
    for (const id of AGENCY_IDS) {
      if (!m[id].opened) continue;
      if (AGENCY_IDS.some((o) => o !== id && m[o].opened && m[o].progress > m[id].progress)) {
        m[id].progress = clamp(m[id].progress + 1, 0, 100);
      }
    }
  }

  // 6. National wanted status follows case progress and public notoriety.
  let progSum = 0, progCount = 0;
  for (const id of AGENCY_IDS) if (m[id].opened) { progSum += m[id].progress; progCount++; }
  const avgProg = progCount ? progSum / progCount : 0;
  const daysOpen = Math.max(0, env.day - m.caseOpenedDay);
  const targetWanted = clamp(avgProg * 0.75 + Math.max(0, env.notoriety) * 0.35 + (m.fbi.opened ? 12 : 0) + Math.min(6, daysOpen * 0.5), 0, 100);
  m.publicWanted = clamp(m.publicWanted + (targetWanted - m.publicWanted) * 0.08, 0, 100);

  // 7. The new identity slowly links back to the old one when it is thin or risky.
  const identityTarget = env.identityActive
    ? clamp(env.identityRisk * 70 + Math.max(0, env.notoriety) * 0.25 + Math.max(0, env.underworld) * 0.15
      + (env.consistency < 70 ? (70 - env.consistency) * 0.4 : 0) + m.suspicion * 0.25, 0, 100)
    : 0;
  m.identityLink = clamp(m.identityLink + (identityTarget - m.identityLink) * 0.2, 0, 100);
  if (env.identityActive && m.identityLink >= 60 && env.abs >= m.nextEventAt) {
    m.nextEventAt = env.abs + 720;
    events.push({
      kind: 'pressure', agency: m.fbi.opened ? 'fbi' : 'police',
      text: `Investigators are asking questions about the new name in ${env.district}.`, district: env.district,
    });
  }

  // 8. Current suspicion: how closely the fugitive looks like someone worth stopping.
  const suspicionTarget = clamp(
    Math.max(0, env.districtWatch) * 0.5 + Math.max(0, env.exposure) * 25 + (env.abs - env.lastCrimeAbs < 240 ? 20 : 0)
    + m.identityLink * 0.3 + Math.max(0, env.heat) * 0.25 - (env.inPrison ? 45 : 0), 0, 100,
  );
  m.suspicion = clamp(m.suspicion + (suspicionTarget - m.suspicion) * (env.inPrison ? 0.3 : 0.15), 0, 100);

  // 9. Wanted status.
  const next = nextStatus(m);
  if (next !== m.status) {
    const before = m.status;
    m.status = next;
    // A federal take-over is already announced by the fbi_open event above.
    if (!(before === 'regional' && next === 'fbi' && events.some((e) => e.kind === 'fbi_open'))) {
      events.push({ kind: 'status', agency: next === 'regional' ? 'regional' : (next === 'fbi' || next === 'national') ? 'fbi' : 'police', text: STATUS_TEXT[next] });
    }
  }

  return events.slice(0, 4);
}

export function registerSighting(m: ManhuntState, district: string, abs: number, strength = 1): ManhuntEvent | null {
  if (m.status === 'none') return null;
  void abs;
  addWatch(m, district, 9 * strength, '', []);
  return { kind: 'sighting', agency: 'all', text: `Someone put a face and a place together in ${district}.`, district, strength };
}

export function registerPublicAct(m: ManhuntState, kind: 'crime' | 'police_contact' | 'identity' | 'luxury' | 'charity', abs: number, weight = 1): void {
  void abs;
  switch (kind) {
    case 'crime':
      m.suspicion = clamp(m.suspicion + 8 * weight, 0, 100);
      for (const id of AGENCY_IDS) if (m[id].opened) m[id].progress = clamp(m[id].progress + 1.5 * weight, 0, 100);
      m.identityLink = clamp(m.identityLink + 2 * weight, 0, 100);
      break;
    case 'police_contact':
      m.suspicion = clamp(m.suspicion + 12 * weight, 0, 100);
      if (m.police.opened) m.police.progress = clamp(m.police.progress + 2 * weight, 0, 100);
      break;
    case 'identity':
      m.identityLink = clamp(m.identityLink + 4 * weight, 0, 100);
      break;
    case 'luxury':
      m.suspicion = clamp(m.suspicion + 2 * weight, 0, 100);
      m.publicWanted = clamp(m.publicWanted + 1 * weight, 0, 100);
      break;
    case 'charity':
      m.publicWanted = Math.max(0, m.publicWanted - 2 * weight);
      m.suspicion = Math.max(0, m.suspicion - 2 * weight);
      break;
  }
}

export interface AgencySummary {
  id: ManhuntAgencyId;
  name: string;
  open: boolean;
  progress: number;
  pressure: number;
  leads: ManhuntLead[];
}

export function caseSummary(m: ManhuntState): {
  status: ManhuntStatus; statusLabel: string; publicWanted: number; suspicion: number; identityLink: number;
  agencies: AgencySummary[]; shared: string[]; watchList: { district: string; level: number }[];
} {
  const agencies: AgencySummary[] = AGENCY_IDS.map((id) => ({
    id, name: AGENCY_NAMES[id], open: m[id].opened, progress: round1(m[id].progress), pressure: round1(m[id].pressure), leads: [...m[id].leads],
  }));
  const watchList = Object.keys(m.watch)
    .filter((d) => m.watch[d] > 5)
    .sort((a, b) => m.watch[b] - m.watch[a])
    .map((district) => ({ district, level: Math.round(m.watch[district]) }));
  return {
    status: m.status, statusLabel: STATUS_LABEL[m.status],
    publicWanted: Math.round(m.publicWanted), suspicion: Math.round(m.suspicion), identityLink: Math.round(m.identityLink),
    agencies, shared: [...m.shared], watchList,
  };
}

export function checkpointRisk(m: ManhuntState, district: string, publicPlace: boolean): number {
  if (m.status === 'none') return 0;
  const raw = (m.watch[district] ?? 0) / 140 + m.publicWanted / 300 + m.suspicion / 300;
  return clamp(raw * (publicPlace ? 1 : 0.35), 0, 0.9);
}
