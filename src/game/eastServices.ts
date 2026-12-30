// Eastgate services: a clothing shop, an armory and a car dealership on Eastgate Row (z=-170, east of Northgate Row).
// Runs at module load so the city builder, colliders, nav grid and map include them. Installed from main.ts,
// which also adds the Eastgate Lofts cash machine (eastAtm.ts) and hiring managers (eastJobs.ts).
import type { Game } from './game';
import type { BuildingDef } from './types';
import { BUILDING_BY_ID, CITY_BUILDINGS } from './data';
import { NEW_STORES, type NewStoreDef } from './newStores';
import { buildEastWorld } from './eastWorld';
import { installEastAtm } from './eastAtm';
import { installEastJobs } from './eastJobs';

const ROW_Z = -170;
const mkSvc = (id: string, name: string, storeKind: NewStoreDef['storeKind'], interior: string, x: number, h: number, color: number, roofColor: number, blurb: string, signColor: string): NewStoreDef => ({
  id, name, kind: storeKind === 'armory' ? 'store' : storeKind, zone: 'commercial', district: 'Eastgate', x, z: ROW_Z,
  w: 19, d: 12, h, color, roofColor, enterable: true, interior, signColor, description: blurb, storeKind, blurb,
});

export const EAST_SERVICES: NewStoreDef[] = [
  mkSvc('eastgate_threads', 'Eastgate Threads', 'clothing', 'clothing', 366, 9, 0x8a6a58, 0x4a352c, 'Everyday clothes, workwear and coats for the east side.', '#e2a548'),
  mkSvc('eastgate_outfitters', 'Eastgate Outfitters', 'armory', 'store', 388, 8, 0x6b5c4a, 0x372e26, 'Tasers, batons, vests and pipes over the counter.', '#d9c08a'),
  mkSvc('eastgate_motors', 'Eastgate Motors', 'dealership', 'dealership', 408, 10, 0x4a5560, 0x272e36, 'Bicycles, sedans, pickups, vans and motorcycles on the east side.', '#7fc9ff'),
];

// Side effect at import time: runs before new Game() builds the city (newStores is imported first).
{
  const byId = new Set(CITY_BUILDINGS.map((b) => b.id));
  for (const b of EAST_SERVICES) {
    if (!byId.has(b.id)) { (CITY_BUILDINGS as BuildingDef[]).push(b); (BUILDING_BY_ID as Record<string, BuildingDef>)[b.id] = b; }
    if (!NEW_STORES.some((s) => s.id === b.id)) NEW_STORES.push(b);
  }
}

export function installEastServices(game: Game): void {
  const g = game as any; if (!g || !g.engine) return;
  if (g.__eastServicesInstalled) return; g.__eastServicesInstalled = true;
  try { if (g.cityWorld) buildEastWorld(g.cityWorld, EAST_SERVICES); } catch (e) { console.warn('east services build', e); }
  installEastAtm(g);
  installEastJobs(g);
  g.__eastServices = { buildings: EAST_SERVICES };
}
