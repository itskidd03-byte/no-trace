// Northgate Row: new clothing stores, car dealerships and gun stores on the north edge of Alder City.
// Runs at module load — before the Game is built — so the city builder, colliders, nav grid and map include them.
import type { BuildingDef } from './types';
import { BUILDING_BY_ID, CITY_BOUNDS, CITY_BUILDINGS } from './data';

export type StoreKind = 'clothing' | 'dealership' | 'armory';
export interface NewStoreDef extends BuildingDef { storeKind: StoreKind; blurb: string; }

const ROW_Z = -170;
const mkStore = (id: string, name: string, storeKind: StoreKind, interior: string, x: number, h: number, color: number, roofColor: number, blurb: string, signColor = '#e0ad48'): NewStoreDef => ({
  id, name, kind: storeKind === 'armory' ? 'store' : storeKind, zone: 'commercial', district: 'Northgate', x, z: ROW_Z,
  w: 21, d: 12, h, color, roofColor, enterable: true, interior, signColor, description: blurb, storeKind, blurb,
});

export const NEW_STORES: NewStoreDef[] = [
  mkStore('second_thread', 'Second Thread Thrift', 'clothing', 'clothing', 136, 8, 0xb08968, 0x5b4132, 'Cheap, clean second-hand clothes: casual wear and workwear.', '#e2a548'),
  mkStore('harbor_used_cars', 'Harbor Used Cars', 'dealership', 'dealership', 162, 8, 0x8a8f96, 0x40464e, 'Used bicycles, sedans, pickups and vans with honest miles.', '#7fc9ff'),
  mkStore('kickstart_street', 'Kickstart Streetwear', 'clothing', 'clothing', 188, 9, 0x4a5560, 0x2c3238, 'Street wear and heavy coats for the night.', '#ef8f5a'),
  mkStore('alder_armory', 'Alder Armory & Outfitters', 'armory', 'store', 214, 8, 0x6f5a45, 0x3c2f24, 'Tasers, stun batons and vests over the counter.', '#d9c08a'),
  mkStore('vesper_motors', 'Vesper Performance Motors', 'dealership', 'dealership', 240, 10, 0x3d4654, 0x222831, 'Motorcycles, coupes and fast sedans.', '#ef6a5a'),
  mkStore('verano_formal', 'Verano Formal House', 'clothing', 'clothing', 266, 11, 0x5b4a3a, 0x3a2e26, 'Business suits, long coats and luxury attire.', '#e8c878'),
  mkStore('ironworks_surplus', 'Ironworks Surplus', 'armory', 'store', 292, 8, 0x6b6f5c, 0x363a2e, 'Crowbars, tire irons, pipes and reinforced coats.', '#c8b070'),
  mkStore('civic_auto_exchange', 'Civic Auto Exchange', 'dealership', 'dealership', 318, 9, 0x9a8f7a, 0x4a4338, 'A wheel for every license: bicycles, vans, pickups, sedans and motorcycles.', '#9ad0a0'),
  mkStore('dockside_security', 'Dockside Security Supply', 'armory', 'store', 344, 9, 0x4e5a66, 0x2b3238, 'Stun batons, tasers, vests, coats and riot shields.', '#8fc8e0'),
];

export const CLOTHING_IDS = NEW_STORES.filter((b) => b.storeKind === 'clothing').map((b) => b.id);
export const DEALER_IDS = NEW_STORES.filter((b) => b.storeKind === 'dealership').map((b) => b.id);
export const ARMORY_IDS = NEW_STORES.filter((b) => b.storeKind === 'armory').map((b) => b.id);

// Side effect at import time: runs before new Game() builds the city.
{
  const byId = new Set(CITY_BUILDINGS.map((b) => b.id));
  for (const b of NEW_STORES) if (!byId.has(b.id)) { (CITY_BUILDINGS as BuildingDef[]).push(b); (BUILDING_BY_ID as Record<string, BuildingDef>)[b.id] = b; }
  // Let the player walk Northgate Row: widen the city bounds before the nav grid is built.
  (CITY_BOUNDS as any).minZ = Math.min((CITY_BOUNDS as any).minZ, -182);
}

export function installNewStores(game: any): void {
  const g = game as any; if (!g) return;
  g.__newStores = { stores: NEW_STORES, bounds: CITY_BOUNDS };
}
