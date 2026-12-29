import type { CrewEnterprise, CrewEvent, CrewMember, CrewRole, CrewState } from './types';
import { rngFrom } from './systems';

export const MAX_CREW_MEMBERS = 8;
export const MAX_ENTERPRISES = 6;

/** Roles a crew member can hold. The player is always the boss. */
export const CREW_ROLES: { id: CrewRole; name: string; desc: string; dailyPay: number }[] = [
  { id: 'boss', name: 'Boss', desc: 'You. The crew answers to one name.', dailyPay: 0 },
  { id: 'muscle', name: 'Muscle', desc: 'Handles pressure and protection.', dailyPay: 45 },
  { id: 'runner', name: 'Runner', desc: 'Moves goods and messages.', dailyPay: 30 },
  { id: 'lookout', name: 'Lookout', desc: 'Watches streets and warns the crew.', dailyPay: 28 },
  { id: 'collector', name: 'Collector', desc: 'Gathers debts and dues.', dailyPay: 40 },
  { id: 'bookkeeper', name: 'Bookkeeper', desc: 'Cleans the books and hides income.', dailyPay: 50 },
];

function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}

export function initCrew(): CrewState {
  return {
    founded: false, name: '', hq: '', members: [], enterprises: [],
    influence: 0, respect: 0, heat: 0, territory: {}, lastTickDay: 0,
  };
}

export function foundCrew(crew: CrewState, name: string, hq: string, day: number): void {
  crew.founded = true;
  crew.name = name.trim() || 'The Family';
  crew.hq = hq.trim();
  crew.lastTickDay = day;
}

export function activeMembers(crew: CrewState): CrewMember[] {
  return crew.members.filter((m) => m.status === 'active');
}

export function canRecruit(crew: CrewState): boolean {
  return crew.founded && activeMembers(crew).length < MAX_CREW_MEMBERS;
}

export function roleName(role: CrewRole): string {
  return CREW_ROLES.find((r) => r.id === role)?.name ?? role;
}

export function recruitMember(
  crew: CrewState,
  input: { id: string; name: string; skill: number; ambition: number; loyalty?: number },
  role: CrewRole,
  day: number,
): CrewMember | null {
  if (!crew.founded || !canRecruit(crew)) return null;
  if (crew.members.some((m) => m.id === input.id)) return null;
  const skill = clamp(input.skill, 0, 1);
  const member: CrewMember = {
    id: input.id,
    name: input.name.trim() || 'A stranger',
    role: role === 'boss' ? 'runner' : role,
    loyalty: clamp(input.loyalty ?? (45 + skill * 20), 20, 85),
    ambition: clamp(input.ambition, 0, 100),
    skill,
    joinedDay: day,
    status: 'active',
    lastEventDay: 0,
  };
  crew.members.push(member);
  return member;
}

export function assignRole(crew: CrewState, memberId: string, role: CrewRole): boolean {
  if (role === 'boss') return false;
  const m = crew.members.find((x) => x.id === memberId && x.status === 'active');
  if (!m) return false;
  m.role = role;
  return true;
}

export function dismissMember(crew: CrewState, memberId: string): boolean {
  const m = crew.members.find((x) => x.id === memberId && x.status === 'active');
  if (!m) return false;
  m.status = 'left';
  return true;
}

export function addEnterprise(
  crew: CrewState,
  input: { name: string; district: string; income: number; risk: number },
  day: number,
): CrewEnterprise | null {
  if (!crew.founded) return null;
  if (crew.enterprises.filter((e) => e.active).length >= MAX_ENTERPRISES) return null;
  const e: CrewEnterprise = {
    id: `ce${crew.enterprises.length + 1}_${day}`,
    name: input.name.trim() || 'Backroom operation',
    district: input.district,
    income: Math.max(0, Math.round(input.income)),
    risk: clamp(input.risk, 0, 1),
    active: true,
    sinceDay: day,
  };
  crew.enterprises.push(e);
  crew.influence = clamp(crew.influence + 3, 0, 100);
  return e;
}

/** Roles that lift enterprise takings, and by how much. */
const ROLE_BONUS: Partial<Record<CrewRole, number>> = { muscle: 0.08, collector: 0.08, lookout: 0.08, bookkeeper: 0.1 };

export function crewIncome(crew: CrewState): number {
  const active = activeMembers(crew);
  const ents = crew.enterprises.filter((e) => e.active);
  if (!ents.length) return 0;
  const avgSkill = active.length ? active.reduce((s, m) => s + m.skill, 0) / active.length : 0;
  const skillFactor = 0.6 + 0.4 * Math.min(1, avgSkill);
  const held = new Set(active.map((m) => m.role));
  let roleBonus = 0;
  for (const role of Object.keys(ROLE_BONUS) as CrewRole[]) if (held.has(role)) roleBonus += ROLE_BONUS[role] ?? 0;
  const factor = skillFactor * Math.min(1.5, 1 + roleBonus);
  return Math.round(ents.reduce((s, e) => s + e.income, 0) * factor);
}

export function crewUpkeep(crew: CrewState): number {
  return activeMembers(crew).reduce((s, m) => s + (CREW_ROLES.find((r) => r.id === m.role)?.dailyPay ?? 0), 0);
}

export function loyaltyLabel(l: number): string {
  if (l >= 75) return 'Devoted';
  if (l >= 55) return 'Loyal';
  if (l >= 35) return 'Uneasy';
  if (l >= 20) return 'Slipping';
  return 'Ready to turn';
}

/**
 * Advance the crew by one day. Returns the day's events (income first, at most five).
 * Wallet changes are left to the caller: positive amounts are takings, negative amounts are losses.
 */
export function tickCrew(
  crew: CrewState,
  env: { day: number; abs: number; heat: number; investigation: number; seed: number; district: string },
  treasury: number,
): CrewEvent[] {
  if (!crew.founded || env.day <= crew.lastTickDay) return [];
  crew.lastTickDay = env.day;
  const r = rngFrom(`${env.seed}:crew:${crew.name}:${env.day}`);
  const events: CrewEvent[] = [];
  const active = activeMembers(crew);
  const ents = crew.enterprises.filter((e) => e.active);

  // 1. Daily takings and upkeep.
  const net = crewIncome(crew) - crewUpkeep(crew);
  events.push({ kind: 'income', text: 'Crew takings for the day.', amount: net });
  const riskSum = ents.reduce((s, e) => s + e.risk, 0);
  crew.heat = clamp(crew.heat + riskSum * 2 + (net > 400 ? 1.5 : 0.5), 0, 100);

  // 2. Standing in the underworld.
  crew.respect = clamp(crew.respect + active.length * 0.6 + ents.length * 1.2 - crew.heat * 0.03, 0, 100);
  crew.influence = clamp(crew.influence + 0.5 + ents.length * 0.4 - (env.investigation > 50 ? 0.6 : 0), 0, 100);

  // 3. Members drift, get arrested, betray or quit.
  for (const m of active) {
    const target = 60 + m.skill * 20 - m.ambition * 0.25 + (net > 0 ? 5 : -8) - crew.heat * 0.15;
    m.loyalty = clamp(m.loyalty + (target - m.loyalty) * 0.25, 0, 100);
    const riskyRole = m.role === 'runner' || m.role === 'muscle';
    const arrestChance = clamp(0.004 + crew.heat * 0.0012 + env.heat * 0.06 + env.investigation * 0.0009 + (riskyRole ? 0.004 : 0), 0, 0.35);
    if (r() < arrestChance) {
      m.status = 'arrested'; m.lastEventDay = env.day;
      events.push({ kind: 'arrest', memberId: m.id, text: `${m.name} was picked up by police.` });
      crew.heat = clamp(crew.heat + 8, 0, 100);
      crew.respect = clamp(crew.respect - 4, 0, 100);
      continue;
    }
    if (m.loyalty < 35 && m.ambition > 55) {
      const betrayChance = 0.25 + (35 - m.loyalty) * 0.01;
      if (r() < betrayChance) {
        m.status = 'betrayed'; m.lastEventDay = env.day;
        const loss = Math.min(Math.max(0, treasury) * 0.1, 400);
        events.push({ kind: 'betrayal', memberId: m.id, text: `${m.name} sold what they knew and vanished.`, amount: -Math.round(loss) });
        crew.heat = clamp(crew.heat + 12, 0, 100);
        continue;
      }
    }
    if (m.loyalty < 22 && r() < 0.3) {
      m.status = 'left'; m.lastEventDay = env.day;
      events.push({ kind: 'quit', memberId: m.id, text: `${m.name} walked away from the crew.` });
    }
  }

  // 4. A risky enterprise gets shut down for the day.
  for (const e of ents) {
    if (e.risk >= 0.4 && r() < 0.08 + crew.heat * 0.001) {
      events.push({ kind: 'pressure', text: `Police shut down ${e.name} for the day.`, amount: -Math.round(e.income * 0.6) });
    }
  }

  // 5. Open heat invites attention.
  if (crew.heat >= 60 && r() < 0.3) {
    events.push({ kind: 'pressure', text: 'Detectives are asking about the crew.' });
    crew.heat = clamp(crew.heat - 3, 0, 100);
  }

  // Cool down and hold ground in the district.
  crew.heat = clamp(crew.heat * 0.94, 0, 100);
  crew.territory[env.district] = clamp((crew.territory[env.district] ?? 0) + 1.5 - crew.heat * 0.01, 0, 100);

  if (events.length > 5) events.length = 5;
  return events;
}

export function crewSummary(crew: CrewState): {
  founded: boolean; name: string; hq: string;
  members: { id: string; name: string; role: CrewRole; roleName: string; loyalty: number; loyaltyLabel: string; status: CrewMember['status']; skill: number }[];
  enterprises: CrewEnterprise[];
  income: number; upkeep: number; influence: number; respect: number; heat: number;
  territory: { district: string; value: number }[];
} {
  return {
    founded: crew.founded,
    name: crew.name,
    hq: crew.hq,
    members: crew.members.map((m) => ({
      id: m.id, name: m.name, role: m.role, roleName: roleName(m.role),
      loyalty: Math.round(m.loyalty), loyaltyLabel: loyaltyLabel(m.loyalty), status: m.status, skill: m.skill,
    })),
    enterprises: crew.enterprises.map((e) => ({ ...e })),
    income: crewIncome(crew),
    upkeep: crewUpkeep(crew),
    influence: Math.round(crew.influence),
    respect: Math.round(crew.respect),
    heat: Math.round(crew.heat),
    territory: Object.keys(crew.territory).map((district) => ({ district, value: Math.round(crew.territory[district]) })),
  };
}

/** Operations a crew can start. Each costs cash up front and carries its own risk. */
export const CREW_ENTERPRISE_TYPES: { id: string; name: string; desc: string; cost: number; income: number; risk: number }[] = [
  { id: 'numbers', name: 'Back-room card game', desc: 'A table, a dealer and a door that keeps its own hours.', cost: 800, income: 150, risk: 0.3 },
  { id: 'fence', name: 'Fenced goods', desc: 'Crates that change hands without paperwork.', cost: 1700, income: 300, risk: 0.45 },
  { id: 'protection', name: 'Protection round', desc: 'Shop owners on three streets pay for a quiet life.', cost: 2800, income: 480, risk: 0.6 },
];
