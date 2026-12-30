import { BUSINESS_TYPES, BUILDING_BY_ID, CLIENT_NAMES, COMPANY_NAME_A, COMPANY_NAME_B, EMPLOYEE_NAMES, EMPLOYEE_TRAITS, FURNITURE, ITEM_DEFS, NPCS, NPC_BY_ID, VEHICLE_CATALOG } from './data';
import { addItem, countItem, pushLog, removeItem } from './state';
import type { BusinessState, BusinessTypeDef, CrimeRecord, Employee, GameState, OwnedVehicle } from './types';
import { CAR_MODEL_BY_ID } from './carList';

export function bizType(biz: BusinessState): BusinessTypeDef {
  return BUSINESS_TYPES.find((t) => t.id === biz.type) ?? BUSINESS_TYPES[0];
}

export function zoneTraffic(buildingId: string): number {
  const b = BUILDING_BY_ID[buildingId];
  if (!b) return 1;
  switch (b.zone) {
    case 'downtown': return 1.25;
    case 'commercial': return 1.1;
    case 'residential': return 0.92;
    case 'industrial': return 0.82;
    case 'rural': return 0.66;
  }
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rngFrom(seed: string): () => number {
  let a = hashStr(seed);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BizProjection {
  demandUnits: number; soldUnits: number; revenue: number; wages: number; rent: number; utilities: number; net: number;
  staffFactor: number; priceFactor: number; stockout: boolean; staffNeeded: number;
}

export function projectBusiness(state: GameState, biz: BusinessState, dayOffset = 0, variationOverride?: number): BizProjection {
  const t = bizType(biz);
  const needed = t.staffNeeded;
  let skillSum = 0, moraleMul = 0;
  for (const e of biz.employees) { skillSum += e.skill; moraleMul += 0.55 + (e.mood / 100) * 0.6; }
  const staffFactor = biz.employees.length === 0 ? 0.3 : Math.min(1.25, (skillSum / needed) * (moraleMul / Math.max(1, biz.employees.length)) * (0.35 + 0.65 * Math.min(1, biz.employees.length / needed)));
  const priceDelta = (biz.price - t.basePrice) / t.basePrice;
  const priceFactor = Math.max(0.12, Math.min(1.85, 1 - priceDelta * t.elastic));
  const quality = Math.max(1, Math.min(100, biz.quality));
  const qualityFactor = 0.66 + quality / 100 * 0.5 + biz.equipmentLevel * 0.035 + biz.decorLevel * 0.02;
  const repFactor = 0.62 + Math.max(0, Math.min(100, biz.reputation)) / 100 * 0.62;
  const r = rngFrom(`${state.seed}:${biz.id}:${state.time.day}:${biz.foundedDay + dayOffset}`);
  const variation = variationOverride ?? (0.84 + r() * 0.36);
  let demandUnits = t.baseDemand * zoneTraffic(biz.buildingId) * staffFactor * priceFactor * qualityFactor * repFactor * variation;
  if (biz.type === 'nightclub' && biz.decorLevel < 1) demandUnits *= 0.8;
  if (biz.type === 'tech' && biz.equipmentLevel < 1) demandUnits *= 0.82;
  demandUnits = Math.max(0, Math.floor(demandUnits));
  const soldUnits = Math.min(demandUnits, Math.floor(biz.inventory));
  const revenue = soldUnits * biz.price;
  const wages = biz.employees.reduce((s, e) => s + e.wage, 0);
  const rent = biz.weeklyRent / 7;
  const utilities = 16 + biz.equipmentLevel * 7 + biz.decorLevel * 4 + (biz.type === 'nightclub' || biz.type === 'factory' ? 14 : 0);
  const net = revenue - wages - rent - utilities;
  return { demandUnits, soldUnits, revenue, wages, rent, utilities, net, staffFactor, priceFactor, stockout: soldUnits >= biz.inventory && demandUnits > soldUnits, staffNeeded: needed };
}

export interface BizDayResult { bizId: string; name: string; net: number; revenue: number; sold: number; day: number; stockout: boolean; closed?: boolean; lossDays?: number; }

/** Consecutive settled days below zero before the business closes. One bad day is survivable. */
export const BIZ_LOSS_GRACE_DAYS = 3;

export function simulateBusinessDay(state: GameState, biz: BusinessState, day: number): BizDayResult {
  const t = bizType(biz);
  const proj = projectBusiness(state, biz, 0);
  // Deterministic replay per settlement day so fast-forward stays stable.
  const r = rngFrom(`${state.seed}:${biz.id}:settle:${day}`);
  const variation = 0.84 + r() * 0.36;
  const p = projectBusiness(state, biz, 0, variation);
  biz.inventory = Math.max(0, biz.inventory - p.soldUnits);
  const net = p.revenue - p.wages - p.rent - p.utilities;
  biz.capital += net;
  biz.totalRevenue += p.revenue;
  biz.totalExpenses += p.wages + p.rent + p.utilities;
  biz.lastSettledDay = day;
  // reputation drifts with price/value and stockouts
  let repDelta = 0;
  if (p.priceFactor > 0.55) repDelta += 0.6; else if (p.priceFactor < 0.3) repDelta -= 1.2;
  if (p.stockout) repDelta -= 2.2;
  if (businessHasQuality(biz)) repDelta += 0.4;
  biz.reputation = Math.max(0, Math.min(100, biz.reputation + repDelta));
  // staff mood drifts toward fair pay relative to their wage expectation
  for (const e of biz.employees) {
    const fair = 55 + e.skill * 35;
    const target = Math.max(10, Math.min(100, 60 + (e.wage - fair) * 1.2 + (e.personality === 'Ambitious' ? -6 : 0)));
    e.mood += (target - e.mood) * 0.25;
    if (e.mood < 25 && r() < 0.3) {
      biz.ledger.unshift({ day, label: `${e.name} called in sick (low morale)`, amount: 0 });
      // reduce productivity already reflected next day through mood
    }
  }
  biz.ledger.unshift({ day, label: `Sales — ${p.soldUnits} × $${biz.price}`, amount: p.revenue });
  if (p.wages > 0) biz.ledger.unshift({ day, label: 'Wages', amount: -p.wages });
  biz.ledger.unshift({ day, label: 'Rent & utilities', amount: -Math.round((p.rent + p.utilities) * 100) / 100 });
  if (biz.ledger.length > 24) biz.ledger.length = 24;
  biz.quality = Math.max(30, Math.min(95, biz.quality + (p.stockout ? -1.2 : 0.25) + (biz.equipmentLevel > 0 ? 0.15 : 0)));
  // keep unused fields referenced
  void t;
  return { bizId: biz.id, name: biz.name, net, revenue: p.revenue, sold: p.soldUnits, day, stockout: p.stockout, lossDays: biz.capital < 0 ? (biz.lossDays ?? 0) + 1 : 0 };
}

function businessHasQuality(biz: BusinessState): boolean {
  return biz.quality >= 55 || biz.equipmentLevel >= 1 || biz.decorLevel >= 1;
}

export function settleBusinesses(state: GameState, throughDay: number): BizDayResult[] {
  const results: BizDayResult[] = [];
  const failed: string[] = [];
  for (const biz of [...state.businesses]) {
    let day = biz.lastSettledDay + 1;
    let guard = 0;
    while (day <= throughDay && guard++ < 400) {
      const res = simulateBusinessDay(state, biz, day);
      results.push(res);
      day++;
      // A business can trade through a short bad patch. Its capital must not run on as an endless debt,
      // so the account gets a few days to recover before the business closes.
      biz.lossDays = res.lossDays;
      if (biz.capital < 0 && (biz.lossDays ?? 0) >= BIZ_LOSS_GRACE_DAYS) { failed.push(biz.id); res.closed = true; break; }
    }
  }
  if (failed.length) state.businesses = state.businesses.filter((b) => !failed.includes(b.id));
  return results;
}

export function generateCandidates(state: GameState, biz: BusinessState): Omit<Employee, 'id'>[] {
  const r = rngFrom(`${state.seed}:${biz.id}:cand:${state.time.day}:${biz.employees.length}`);
  const out: Omit<Employee, 'id'>[] = [];
  for (let i = 0; i < 4; i++) {
    const name = EMPLOYEE_NAMES[Math.floor(r() * EMPLOYEE_NAMES.length)];
    const skill = 0.35 + r() * 0.6;
    const reliability = 0.45 + r() * 0.55;
    const trait = EMPLOYEE_TRAITS[Math.floor(r() * EMPLOYEE_TRAITS.length)];
    const baseWage = Math.round((58 + skill * 70 + (trait === 'Ambitious' ? 14 : 0)) / 2) * 2;
    out.push({ name, skill: Math.round(skill * 100) / 100, reliability: Math.round(reliability * 100) / 100, personality: trait, wage: baseWage, shift: r() > 0.5 ? 'Morning (08:00–16:00)' : (r() > 0.5 ? 'Evening (16:00–00:00)' : 'Night (00:00–08:00)'), mood: 68 });
  }
  return out;
}

export function businessNameSuggestion(type: string, state: GameState): string {
  const r = rngFrom(`${state.seed}:name:${type}:${state.time.day}:${state.businesses.length}`);
  const a = COMPANY_NAME_A[Math.floor(r() * COMPANY_NAME_A.length)];
  const bList = COMPANY_NAME_B[type] ?? ['Company'];
  return `${a} ${bList[Math.floor(r() * bList.length)]}`;
}

export function ownedVehicleName(v: OwnedVehicle): string {
  const m = (v as { model?: string }).model;
  const d = VEHICLE_CATALOG.find((c) => c.kind === v.kind);
  return v.name || (m ? CAR_MODEL_BY_ID[m]?.name : '') || d?.name || 'Vehicle';
}

/** What one owned vehicle adds to net worth: the price of the model it was bought as, or 900 for other vehicles. */
export function ownedVehicleValue(v: OwnedVehicle): number {
  const m = (v as { model?: string }).model;
  return (m && CAR_MODEL_BY_ID[m]?.price) || 900;
}

// ── Crime & justice ─────────────────────────────────────────────────────
export function addCrime(state: GameState, data: { type: string; label: string; evidence: number; witnesses: number; district?: string; heat: number; investigation?: number; fine?: number; status?: CrimeRecord['status'] }): CrimeRecord {
  const rec: CrimeRecord = {
    id: `c${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`,
    type: data.type, label: data.label, day: state.time.day, evidence: Math.max(0, Math.min(1, data.evidence)),
    witnesses: data.witnesses, status: data.status ?? 'open', district: data.district ?? 'Alder City', fine: data.fine ?? 0,
  };
  state.records.crimes.unshift(rec);
  if (state.records.crimes.length > 40) state.records.crimes.length = 40;
  state.records.heat = Math.max(0, Math.min(100, state.records.heat + data.heat));
  state.records.investigation = Math.max(0, Math.min(100, state.records.investigation + (data.investigation ?? Math.round(data.evidence * 20))));
  state.records.wanted = state.records.heat >= 58 || state.records.crimes.some((c) => c.status === 'open' && c.evidence >= 0.6 && c.type === 'unlawful_escape');
  state.stats.crimesCommitted++;
  state.records.lastCrimeAt = state.time.day * 1440 + state.time.minutes;
  return rec;
}

export function openCaseStrength(state: GameState): { evidence: number; witnesses: number; open: number; pressure: number } {
  const open = state.records.crimes.filter((c) => c.status === 'open');
  const evidence = open.length ? Math.max(...open.map((c) => c.evidence)) : 0;
  const witnesses = open.reduce((s, c) => s + c.witnesses, 0);
  return { evidence, witnesses, open: open.length, pressure: open.reduce((s, c) => s + c.evidence * 10 + Math.min(4, c.witnesses) * 2, 0) };
}

export function recommendedSentence(rec: CrimeRecord, state: GameState): number {
  const base: Record<string, number> = {
    car_theft: 10, theft: 6, robbery: 24, bribery: 18, assault: 16, escape_attempt: 20, unlawful_escape: 30, contraband: 4,
    courier: 5, collection: 6, nighthaul: 9, informant: 3, ledger: 34, resisting: 8, fraud: 10, reckless_driving: 4,
  };
  let days = base[rec.type] ?? 7;
  days = Math.round(days * (0.55 + rec.evidence * 0.9) + (state.records.wanted ? 3 : 0));
  return Math.max(2, days);
}

export function applyRecordUpdate(state: GameState, recId: string, status: 'open' | 'cleared' | 'convicted'): void {
  const rec = state.records.crimes.find((c) => c.id === recId);
  if (rec) rec.status = status;
  state.records.wanted = state.records.heat >= 58 || state.records.crimes.some((c) => c.status === 'open' && c.evidence >= 0.6 && c.type === 'unlawful_escape');
}

export function creditLimit(state: GameState): number {
  return Math.max(0, Math.round((300 + Math.max(0, state.player.credit - 300) * 4 - state.player.debt * 0.8) / 50) * 50);
}

export function netWorth(state: GameState): number {
  let worth = state.player.cash + state.player.bank - state.player.debt;
  for (const p of state.properties) if (p.mode === 'owned') worth += p.purchasePrice;
  worth += state.businesses.reduce((s, b) => s + b.capital + b.inventory * bizType(b).unitCost, 0);
  worth += state.vehicles.reduce((n, v) => n + ownedVehicleValue(v), 0);
  return worth;
}

export function firstAvailableNpcName(state: GameState, exclude: string[] = []): string {
  const pool = NPCS.filter((n) => n.mode === 'city' && !n.isGuard && !exclude.includes(n.id));
  return pool[Math.floor(Math.random() * pool.length)]?.name ?? 'A stranger';
}

export function furnitureById(id: string) {
  return FURNITURE.find((f) => f.id === id);
}

export function ownedFurnitureSlots(furniture: string[]): Set<string> {
  const slots = new Set<string>();
  for (const id of furniture) { const f = furnitureById(id); if (f) slots.add(f.slot); }
  return slots;
}
