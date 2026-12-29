import { hashStr, rngFrom } from './systems';
import { designValue, furnitureValue } from './homedesign';
import type { CareerState, CareerTrack, GameState, PropertyState, TenantState } from './types';

// ── Career tracks ────────────────────────────────────────────────────
type RankTrack = Exclude<CareerTrack, 'none'>;

export const CAREER_RANKS: Record<RankTrack, { rank: number; title: string; xp: number }[]> = {
  law: [
    { rank: 0, title: 'Paralegal', xp: 0 },
    { rank: 1, title: 'Junior Associate', xp: 120 },
    { rank: 2, title: 'Associate', xp: 320 },
    { rank: 3, title: 'Senior Associate', xp: 650 },
    { rank: 4, title: 'Partner', xp: 1100 },
    { rank: 5, title: 'Named Partner', xp: 1700 },
  ],
  medicine: [
    { rank: 0, title: 'Orderly', xp: 0 },
    { rank: 1, title: 'Care Aide', xp: 100 },
    { rank: 2, title: 'Nurse', xp: 280 },
    { rank: 3, title: 'Practitioner', xp: 600 },
    { rank: 4, title: 'Senior Practitioner', xp: 1000 },
  ],
  trades: [
    { rank: 0, title: 'Apprentice', xp: 0 },
    { rank: 1, title: 'Journeyman', xp: 90 },
    { rank: 2, title: 'Foreman', xp: 260 },
    { rank: 3, title: 'Master', xp: 560 },
    { rank: 4, title: 'Site Boss', xp: 950 },
  ],
  hospitality: [
    { rank: 0, title: 'Dishwasher', xp: 0 },
    { rank: 1, title: 'Line Cook', xp: 80 },
    { rank: 2, title: 'Shift Lead', xp: 220 },
    { rank: 3, title: 'Manager', xp: 480 },
    { rank: 4, title: 'Owner Operator', xp: 850 },
  ],
  business: [
    { rank: 0, title: 'Clerk', xp: 0 },
    { rank: 1, title: 'Analyst', xp: 90 },
    { rank: 2, title: 'Manager', xp: 250 },
    { rank: 3, title: 'Director', xp: 520 },
    { rank: 4, title: 'Executive', xp: 900 },
  ],
};

const CAREER_LABELS: Record<CareerTrack, string> = {
  none: 'No career', law: 'Law', medicine: 'Medicine', trades: 'Trades', hospitality: 'Hospitality', business: 'Business',
};

/** Workplaces that let the player pick up law-track shifts (legal clinic, clerk work, notary desk). */
export const LEGAL_PLACES = ['first_ledger', 'crosstown_services', 'palmer_strip', 'lumen_ent'];

export function initCareer(): CareerState {
  return { track: 'none', xp: 0, rank: 0, shifts: 0, firmName: '' };
}

export function careerTrackFor(placeId: string, jobTitle: string, businessType?: string | null): CareerTrack {
  const title = (jobTitle || '').toLowerCase();
  const type = businessType || '';
  const place = placeId || '';
  if (type === 'lawfirm' || title.includes('law') || title.includes('legal') || title.includes('paralegal') || title.includes('attorney')) return 'law';
  if (place === 'st_annes_clinic' || type === 'clinic') return 'medicine';
  if (['apex_motors', 'ironworks_garage', 'yard_9', 'kessler_fab', 'ridgeway_warehouse', 'dockside_depot', 'blackwater_warehouse', 'southgate_grain'].includes(place)
    || ['garage', 'construction', 'warehouse', 'factory'].includes(type)) return 'trades';
  if (['maya_kitchen', 'night_owl_diner', 'corner_bistro', 'velvet_room', 'grandview_hotel', 'rosewood_motel'].includes(place)
    || ['restaurant', 'nightclub'].includes(type)) return 'hospitality';
  if (['first_ledger', 'metro_police', 'civic_tower', 'atrium_offices', 'meridian_workspace', 'lumen_ent', 'crosstown_services', 'palmer_strip', 'threadline', 'freshway_market'].includes(place)
    || ['retail', 'tech', 'entertainment', 'service'].includes(type)) return 'business';
  return 'none';
}

function rankFor(track: RankTrack, xp: number): number {
  let rank = 0;
  for (const r of CAREER_RANKS[track]) if (xp >= r.xp) rank = r.rank;
  return rank;
}

export interface CareerStep { track: CareerTrack; rank: number; title: string; xp: number; nextXp: number; promoted: boolean; }

/** Add experience for one worked shift (or an owned business day). Switches track when it differs. */
export function addCareerXp(career: CareerState, track: CareerTrack, xp: number): CareerStep | null {
  if (track === 'none' || xp <= 0) return null;
  if (career.track !== track && career.track !== 'none') { career.xp = 0; career.rank = 0; }
  career.track = track;
  const oldRank = career.rank;
  career.xp += xp;
  career.shifts++;
  const table = CAREER_RANKS[track];
  const rank = rankFor(track, career.xp);
  career.rank = rank;
  const cur = table.find((r) => r.rank === rank) ?? table[0];
  const next = table.find((r) => r.rank === rank + 1);
  return { track, rank, title: cur.title, xp: career.xp, nextXp: next ? next.xp : -1, promoted: rank > oldRank };
}

export interface CareerInfo {
  track: CareerTrack; trackLabel: string; title: string; rank: number; xp: number; nextXp: number; shifts: number; maxRank: number;
}

export function careerInfo(career: CareerState): CareerInfo {
  const track = career.track;
  if (track === 'none') {
    return { track, trackLabel: CAREER_LABELS.none, title: 'Unemployed', rank: 0, xp: 0, nextXp: -1, shifts: career.shifts, maxRank: 0 };
  }
  const table = CAREER_RANKS[track];
  const rank = Math.min(career.rank, table.length - 1);
  const next = table.find((r) => r.rank === rank + 1);
  return {
    track, trackLabel: CAREER_LABELS[track], title: table[rank].title, rank, xp: career.xp,
    nextXp: next ? next.xp : -1, shifts: career.shifts, maxRank: table[table.length - 1].rank,
  };
}

/** A law firm can be founded once the player reaches Senior Associate. */
export function canOpenLawFirm(career: CareerState): boolean {
  return career.track === 'law' && career.rank >= 3;
}

// ── Rental estate ────────────────────────────────────────────────────
export const TENANT_NAMES: string[] = [
  'Marta Ellison', 'Devon Pryce', 'Ruth Calder', 'Isaac Moreau', 'Tanya Boone', 'Owen Hartley',
  'Priya Nair', 'Caleb Strong', 'Nora Whitfield', 'Sergio Vela', 'Hannah Locke', 'Miles Redfern',
];

export function propertyLevel(prop: PropertyState): number {
  return Math.max(0, Math.min(3, Math.round(prop.level ?? 0)));
}

/** Cost to renovate from `level` to `level + 1`; 0 when the property is at the top level. */
export function renovationCost(level: number): number {
  const l = Math.max(0, Math.min(3, Math.round(level)));
  return l === 0 ? 900 : l === 1 ? 1800 : l === 2 ? 3400 : 0;
}

export function renovateProperty(prop: PropertyState): boolean {
  const l = propertyLevel(prop);
  if (l >= 3) return false;
  prop.level = l + 1;
  return true;
}

function toNumSeed(seed: string | number): number {
  return typeof seed === 'number' ? seed : hashStr(seed);
}

export function marketValue(prop: PropertyState, seed: number, day: number): number {
  if (prop.mode !== 'owned') return 0;
  const r = rngFrom(`${seed}:estate:${prop.id}:${day}`)();
  const raw = (prop.purchasePrice + designValue(prop) + furnitureValue(prop.furniture)) * (1 + propertyLevel(prop) * 0.16) * (0.92 + 0.16 * r);
  return Math.round(raw / 50) * 50;
}

export function suggestedRent(prop: PropertyState, seed: number, day: number): number {
  const r = rngFrom(`${seed}:rent:${prop.id}:${day}`)();
  const raw = (prop.purchasePrice + (designValue(prop) + furnitureValue(prop.furniture)) * 0.5) * 0.0045 * (1 + propertyLevel(prop) * 0.18) * (0.94 + 0.12 * r);
  return Math.max(40, Math.round(raw / 5) * 5);
}

export function rentOutProperty(prop: PropertyState, seed: string | number, day: number): TenantState | null {
  if (prop.mode !== 'owned' || prop.tenant) return null;
  const numSeed = toNumSeed(seed);
  const r = rngFrom(`${seed}:tenant:${prop.id}:${day}`);
  const name = TENANT_NAMES[Math.floor(r() * TENANT_NAMES.length) % TENANT_NAMES.length];
  const tenant: TenantState = {
    name,
    rent: suggestedRent(prop, numSeed, day),
    sinceDay: day,
    happiness: 72 + Math.floor(r() * 15),
  };
  prop.tenant = tenant;
  return tenant;
}

export function endTenancy(prop: PropertyState): TenantState | null {
  const old = prop.tenant ?? null;
  prop.tenant = null;
  return old;
}

export function sellProperty(prop: PropertyState, seed: number, day: number): number {
  if (prop.mode !== 'owned') return 0;
  const value = marketValue(prop, seed, day);
  prop.tenant = null;
  return value;
}

/** Weekly rent collection for owned properties that have a tenant. The caller adds the income. */
export function settleEstate(state: GameState, throughDay: number, lastSettledDay: number): { income: number; events: string[] } {
  let income = 0;
  const events: string[] = [];
  if (throughDay - lastSettledDay < 7) return { income, events };
  for (const prop of state.properties) {
    if (prop.mode !== 'owned' || !prop.tenant) continue;
    const tenant = prop.tenant;
    if (throughDay - tenant.sinceDay < 7) continue;
    income += tenant.rent;
    if (events.length < 6) events.push(`Collected $${tenant.rent} rent from ${prop.name}.`);
    const target = 60 + propertyLevel(prop) * 10;
    tenant.happiness += (target - tenant.happiness) * 0.25;
    if (tenant.happiness < 25) {
      if (events.length < 6) events.push(`${tenant.name} moved out of ${prop.name}.`);
      prop.tenant = null;
    }
  }
  return { income: Math.round(income * 100) / 100, events };
}
