// Eastgate: town expansion east of Alder City — 12 new buildings, a new street, sidewalks, lamps and trees.
// Runs at module load so the city builder, nav grid and map include the district. Installed from main.ts.
import type { BuildingDef } from './types';
import { BUILDING_BY_ID, CITY_BOUNDS, CITY_BUILDINGS } from './data';
import { buildEastWorld } from './eastWorld';
import { drawEastMap } from './eastMap';

type Extra = Partial<BuildingDef>;
const mk = (id: string, name: string, kind: string, zone: BuildingDef['zone'], interior: string, x: number, z: number, d: number, h: number, color: number, roof: number, desc: string, extra: Extra = {}): BuildingDef => ({
  id, name, kind, zone, district: 'Eastgate', x, z, w: 17, d, h, color, roofColor: roof, enterable: true, interior, description: desc,
  signColor: zone === 'residential' ? '#e2a548' : '#e0ad48', ...extra,
});

export const EAST_BUILDINGS: BuildingDef[] = [
  mk('eastgate_2', '2 Eastgate Way', 'house', 'residential', 'house', 446, -130, 12, 8, 0xc9b79a, 0x7a4a3a, 'A new two-storey house on the east side of town.', { price: 4400, rent: 180 }),
  mk('eastgate_4', '4 Eastgate Way', 'house', 'residential', 'house', 466, -130, 12, 8, 0xd6ccb4, 0x5c5148, 'A tidy house with a new roof and a short drive.', { price: 5200 }),
  mk('eastgate_workshop', 'Eastgate Workshop', 'warehouse', 'industrial', 'business', 446, -78, 16, 9, 0x8a8f96, 0x40464e, 'An empty workshop with a roller door and a lease sign.', { businessLot: true, businessRent: 560 }),
  mk('eastgate_6', '6 Eastgate Way', 'house', 'residential', 'house', 466, -78, 12, 7.5, 0xc2b294, 0x5a4638, 'A small family house for rent or sale.', { price: 4700, rent: 190 }),
  mk('eastgate_lofts', 'Eastgate Lofts', 'apartment', 'residential', 'apartment', 446, -26, 16, 12, 0xcfc3ad, 0x74503c, 'New walk-up flats with a bright lobby.', { price: 5600, rent: 260 }),
  mk('eastgate_retail', 'Eastgate Retail Unit', 'store', 'commercial', 'store', 466, -26, 12, 7, 0x9aa3ad, 0x3d4650, 'An empty shop unit on the corner of Eastgate Way.', { businessLot: true, businessRent: 520 }),
  mk('eastgate_8', '8 Eastgate Way', 'house', 'residential', 'house', 446, 26, 12, 7.5, 0xb9a58c, 0x6b3f30, 'A quiet house at the end of the row.', { price: 3900, rent: 160 }),
  mk('eastgate_10', '10 Eastgate Way', 'house', 'residential', 'house', 466, 26, 12, 9, 0xd8ccb6, 0x6e4234, 'A tall family home with a garage door.', { price: 6100 }),
  mk('eastgate_depot', 'Eastgate Depot', 'warehouse', 'industrial', 'business', 446, 78, 16, 10, 0x7d858b, 0x3a4147, 'A long depot with a loading yard. Lease it for a business.', { businessLot: true, businessRent: 620 }),
  mk('eastgate_12', '12 Eastgate Way', 'house', 'residential', 'house', 466, 78, 12, 8.5, 0xbfae93, 0x7a513a, 'A wide house with white frames and a tidy hedge.', { price: 6600, rent: 230 }),
  mk('eastgate_14', '14 Eastgate Way', 'house', 'residential', 'house', 446, 130, 12, 8, 0xc7b89c, 0x5e4a3c, 'A neat house close to the south road.', { price: 4800 }),
  mk('eastgate_16', '16 Eastgate Way', 'house', 'residential', 'house', 466, 130, 12, 7.5, 0xb08968, 0x5b4132, 'The last house on Eastgate Way.', { price: 4200, rent: 170 }),
];

// Side effect at import time: runs before new Game() builds the city.
{
  const byId = new Set(CITY_BUILDINGS.map((b) => b.id));
  for (const b of EAST_BUILDINGS) if (!byId.has(b.id)) { (CITY_BUILDINGS as BuildingDef[]).push(b); (BUILDING_BY_ID as Record<string, BuildingDef>)[b.id] = b; }
  // Let the player walk Eastgate: widen the city bounds before the nav grid is built.
  (CITY_BOUNDS as any).maxX = Math.max((CITY_BOUNDS as any).maxX, 492);
}

export function installEastDistrict(game: any): void {
  const g = game as any; if (!g || !g.engine) return;
  if (g.__eastDistrictInstalled) return; g.__eastDistrictInstalled = true;
  try { if (g.cityWorld) buildEastWorld(g.cityWorld, EAST_BUILDINGS); } catch (e) { console.warn('east district build', e); }
  // Draw Eastgate on the city map right after the game's own map pass (the old town has nothing east of x = 408).
  if (g.ui) {
    const origDraw = g.ui.drawMap.bind(g.ui);
    g.ui.drawMap = (info: any): void => { origDraw(info); try { drawEastMap(info, g); } catch (e) { console.warn('east map', e); } };
  }
  g.__eastDistrict = { buildings: EAST_BUILDINGS, bounds: CITY_BOUNDS };
}
