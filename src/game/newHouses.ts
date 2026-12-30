// New homes and small retail units on the south edge of Alder City (Garden Row).
// Runs at module load — before the Game is built — so the city builder, colliders, nav grid,
// map and listing signs all include the new buildings. Installed from main.ts.
import type { BuildingDef } from './types';
import { BUILDING_BY_ID, CITY_BUILDINGS, CITY_BOUNDS } from './data';

type Extra = Partial<BuildingDef>;
const mkHouse = (id: string, name: string, kind: 'house' | 'apartment' | 'store', interior: string, x: number, z: number, w: number, d: number, h: number, color: number, roofColor: number, description: string, extra: Extra = {}): BuildingDef => ({
  id, name, kind, zone: kind === 'store' ? 'commercial' : 'residential', district: 'Garden Row', x, z, w, d, h,
  color, roofColor, enterable: true, interior, description,
  signColor: kind === 'store' ? '#e0ad48' : '#e2a548', ...extra,
});

const ROW_Z = 170;
export const GARDEN_ROW: BuildingDef[] = [
  mkHouse('garden_2', '2 Garden Row', 'house', 'house', 136, ROW_Z, 16, 12, 7.5, 0xc9b79a, 0x7a4a3a, 'A small brick house with a new roof and a narrow front path.', { price: 4200, rent: 170 }),
  mkHouse('garden_4', '4 Garden Row', 'house', 'house', 162, ROW_Z, 16, 12, 8.5, 0xd6cbb4, 0x5c5148, 'A two-storey family house with a green door.', { price: 5400 }),
  mkHouse('garden_6', '6 Garden Row', 'house', 'house', 188, ROW_Z, 16, 12, 7.5, 0xb9a58c, 0x6b3f30, 'A quiet house at the end of the row. Price cut by the owner.', { price: 3800, rent: 150 }),
  mkHouse('garden_arcade', 'Garden Row Arcade', 'store', 'store', 214, ROW_Z, 16, 12, 6.5, 0x9aa3ad, 0x3d4650, 'A small empty shop unit with a roller sign and a back room. Lease it and open your own business.', { businessLot: true, businessRent: 480 }),
  mkHouse('garden_8', '8 Garden Row', 'house', 'house', 240, ROW_Z, 16, 12, 8, 0xcfc3ad, 0x74503c, 'A wide house with a porch and a good view of the south road.', { price: 6200 }),
  mkHouse('garden_10', '10 Garden Row', 'house', 'house', 266, ROW_Z, 16, 12, 7.5, 0xc2b294, 0x5a4638, 'A plain rental house. Cheap to rent, and it shows.', { price: 4600, rent: 160 }),
  mkHouse('garden_market', 'Garden Row Market Unit', 'store', 'store', 292, ROW_Z, 16, 12, 6.5, 0xa8a094, 0x4a4038, 'A corner retail unit with wide windows. A good spot for a shop.', { businessLot: true, businessRent: 520 }),
  mkHouse('garden_12', '12 Garden Row', 'house', 'house', 318, ROW_Z, 16, 12, 9, 0xd8ccb6, 0x6e4234, 'A tall family home with a garage door and a small garden.', { price: 7200, rent: 240 }),
  mkHouse('garden_14', '14 Garden Row', 'house', 'house', 344, ROW_Z, 16, 12, 8, 0xbfae93, 0x7a513a, 'A neat house with white frames and a tidy hedge.', { price: 5800 }),
  mkHouse('garden_16', '16 Garden Row', 'house', 'house', 366, ROW_Z, 16, 12, 7.5, 0xc7b89c, 0x5e4a3c, 'The last house on the row. Small, cheap and close to the road.', { price: 3600, rent: 140 }),
];

// Side effect at import time: runs before new Game() builds the city.
{
  const byId = new Set(CITY_BUILDINGS.map((b) => b.id));
  for (const b of GARDEN_ROW) if (!byId.has(b.id)) { (CITY_BUILDINGS as BuildingDef[]).push(b); (BUILDING_BY_ID as Record<string, BuildingDef>)[b.id] = b; }
  // Let the player walk the new row: widen the city bounds before the nav grid is built.
  (CITY_BOUNDS as any).maxZ = Math.max((CITY_BOUNDS as any).maxZ, 182);
}

export function installNewHouses(game: any): void {
  const g = game as any;
  if (!g) return;
  g.__newHouses = { row: GARDEN_ROW, count: GARDEN_ROW.length, bounds: CITY_BOUNDS };
}
