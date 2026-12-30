// The dealer car list: four types (sedan, SUV, truck, sports car), five models each.
// Every model is a different body from the CC0 car library kayquer/rally-cars-low-poly-3d-models
// (see public/models/CREDITS.md); the GLB files are downloaded at build time (scripts/cars.json).
export type CarType = 'sedan' | 'suv' | 'truck' | 'sports';

export interface CarTypeDef {
  id: CarType; label: string; halfW: number; halfL: number;
  /** Trunk space of the type, in kg. */
  trunkKg: number;
  /** Headlight positions [x, y] on the front of a car of this type. */
  lights: [number, number][];
}

export const CAR_TYPES: CarTypeDef[] = [
  { id: 'sedan', label: 'Sedan', halfW: 0.95, halfL: 2.15, trunkKg: 24, lights: [[-0.6, 0.74], [0.6, 0.74]] },
  { id: 'suv', label: 'SUV', halfW: 1.04, halfL: 2.35, trunkKg: 32, lights: [[-0.62, 0.95], [0.62, 0.95]] },
  { id: 'truck', label: 'Truck', halfW: 1.06, halfL: 2.55, trunkKg: 55, lights: [[-0.66, 1.0], [0.66, 1.0]] },
  { id: 'sports', label: 'Sports car', halfW: 1.0, halfL: 2.2, trunkKg: 10, lights: [[-0.58, 0.66], [0.58, 0.66]] },
];

interface CarModel {
  /** GLB file name (models/vehicles/<id>.glb). */
  id: string;
  name: string;
  type: CarType;
  /** Body style shown in the shop, e.g. "Estate wagon". */
  body: string;
  price: number;
  seats: number;
  /** Paint shown on the forecourt card and used while the GLB file loads. */
  color: string;
  desc: string;
  /** Top speed figure in game speed units (shown in the shop and used for the speed limit). */
  speed: number;
  /** Petrol use per second at full throttle. */
  fuelUse: number;
  /** Engine strength: picks up speed faster and reaches a higher top speed (1 = normal, 0.8 = lazy, 1.2 = eager). */
  accel: number;
  /** Stops harder (1 = normal). */
  brake: number;
}

export const CAR_MODELS: CarModel[] = [
  // ── Sedan: five passenger body styles ─────────────────────────────────
  { id: 'rally_sedan_candeia', name: 'Candeia 30', type: 'sedan', body: 'Four-door saloon', price: 2400, seats: 4, color: '#c9c5bc', desc: 'A rear-wheel-drive four-door with a long bonnet.', speed: 27, fuelUse: 0.022, accel: 1.0, brake: 1.0 },
  { id: 'street_hatchback_brigadeiro', name: 'Brigadeiro 1.8', type: 'sedan', body: 'Hatchback', price: 1900, seats: 4, color: '#b8bac2', desc: 'A mid-size hatchback with straight, angular lines.', speed: 26, fuelUse: 0.021, accel: 1.05, brake: 1.05 },
  { id: 'street_wagon_rapadura', name: 'Rapadura 1.6', type: 'sedan', body: 'Estate wagon', price: 2500, seats: 4, color: '#b89461', desc: 'A long-roof estate for family and cargo.', speed: 24, fuelUse: 0.024, accel: 0.9, brake: 0.95 },
  { id: 'street_minivan_pudim', name: 'Pudim 1.6', type: 'sedan', body: 'Minivan', price: 2800, seats: 5, color: '#d99938', desc: 'A tall one-box minivan with room for five.', speed: 23, fuelUse: 0.025, accel: 0.85, brake: 0.95 },
  { id: 'rally_van_cafune', name: 'Cafuné 1.0', type: 'sedan', body: 'Panel van', price: 2300, seats: 2, color: '#e6e2da', desc: 'A compact delivery van with a boxy cargo body.', speed: 22, fuelUse: 0.023, accel: 0.85, brake: 0.9 },
  // ── SUV: five different SUV builds, one per era ───────────────────────
  { id: 'rally_suv_cateto', name: 'Cateto', type: 'suv', body: 'Compact off-roader', price: 3400, seats: 4, color: '#8a8f6a', desc: 'A boxy two-door compact SUV from the late seventies.', speed: 21, fuelUse: 0.032, accel: 0.8, brake: 0.9 },
  { id: 'rally_suv_macuco', name: 'Macuco', type: 'suv', body: 'Five-door SUV', price: 3800, seats: 5, color: '#4a6b4a', desc: 'A rear-wheel-drive five-door with a tall glasshouse.', speed: 23, fuelUse: 0.031, accel: 0.85, brake: 0.95 },
  { id: 'rally_suv_caparao', name: 'Caparaó', type: 'suv', body: '4x4 SUV', price: 4600, seats: 5, color: '#c9a23a', desc: 'A turbocharged four-wheel-drive SUV for rough roads.', speed: 26, fuelUse: 0.033, accel: 1.0, brake: 1.05 },
  { id: 'rally_suv_boreal', name: 'Boreal', type: 'suv', body: 'Modern SUV', price: 5200, seats: 5, color: '#3f6a8a', desc: 'A rounded modern SUV with wide arches and roof rails.', speed: 25, fuelUse: 0.029, accel: 0.95, brake: 1.0 },
  { id: 'rally_suv_pamonha', name: 'Pamonha 1.6', type: 'suv', body: 'Compact crossover', price: 4200, seats: 5, color: '#d9d2c2', desc: 'A small front-wheel-drive crossover for city streets.', speed: 24, fuelUse: 0.027, accel: 0.95, brake: 1.0 },
  // ── Truck: pickups of each cab and bed style, plus a raid truck ───────
  { id: 'rally_pickup_riacho', name: 'Riacho', type: 'truck', body: 'Compact pickup', price: 3200, seats: 2, color: '#d9c9a8', desc: 'A short-bed compact pickup with a simple cab.', speed: 21, fuelUse: 0.033, accel: 0.85, brake: 0.9 },
  { id: 'rally_pickup_lenha', name: 'Lenha', type: 'truck', body: 'Sport pickup', price: 3800, seats: 2, color: '#3a4a66', desc: 'A rear-wheel-drive sport pickup with a low stance.', speed: 24, fuelUse: 0.034, accel: 1.0, brake: 1.0 },
  { id: 'rally_pickup_jangada', name: 'Jangada', type: 'truck', body: 'Double-cab pickup', price: 4600, seats: 4, color: '#c9a23a', desc: 'A four-wheel-drive double cab with a full-size bed.', speed: 22, fuelUse: 0.035, accel: 0.85, brake: 0.9 },
  { id: 'rally_pickup_ravina', name: 'Ravina', type: 'truck', body: 'Rally pickup', price: 5400, seats: 4, color: '#e0d2b8', desc: 'A lifted cross-country pickup with long-travel suspension.', speed: 23, fuelUse: 0.038, accel: 0.9, brake: 0.95 },
  { id: 'rally_truck_brutamontes', name: 'Brutamontes', type: 'truck', body: 'Raid truck', price: 7200, seats: 2, color: '#5a7a3a', desc: 'A heavy two-axle rally raid truck with a tall cab.', speed: 18, fuelUse: 0.045, accel: 0.7, brake: 0.8 },
  // ── Sports car: coupe, sports coupe, convertible, prototype, hot hatch
  { id: 'street_coupe_dengo', name: 'Dengo 1.6', type: 'sports', body: 'Two-door coupe', price: 6200, seats: 4, color: '#d94d14', desc: 'A mid-size two-door coupe from the late seventies.', speed: 34, fuelUse: 0.032, accel: 0.95, brake: 0.95 },
  { id: 'rally_coupe_lampiao', name: 'Lampião 32', type: 'sports', body: 'Sports coupe', price: 9400, seats: 2, color: '#c9a23a', desc: 'A rear-wheel-drive sports coupe with a low, wide stance.', speed: 42, fuelUse: 0.036, accel: 1.1, brake: 1.1 },
  { id: 'rally_convertible_fornalha', name: 'Fornalha 28', type: 'sports', body: 'Convertible', price: 8800, seats: 2, color: '#8a2f2f', desc: 'An open-top rear-wheel-drive roadster.', speed: 40, fuelUse: 0.038, accel: 1.05, brake: 1.05 },
  { id: 'rally_exotic_vibora', name: 'Víbora', type: 'sports', body: 'Sports prototype', price: 18000, seats: 2, color: '#3d7a8a', desc: 'A two-seat wedge-shaped sports prototype.', speed: 47, fuelUse: 0.04, accel: 1.2, brake: 1.2 },
  { id: 'rally_hatchback_rojao', name: 'Rojão 2.0', type: 'sports', body: 'Sports hatchback', price: 7400, seats: 4, color: '#e0b23c', desc: 'A tuned three-door hot hatch with a rear wing.', speed: 38, fuelUse: 0.033, accel: 1.15, brake: 1.1 },
];

export const CAR_TYPE_BY_ID: Record<CarType, CarTypeDef> = Object.fromEntries(CAR_TYPES.map((t) => [t.id, t])) as Record<CarType, CarTypeDef>;
export const CAR_MODEL_BY_ID: Record<string, CarModel> = Object.fromEntries(CAR_MODELS.map((m) => [m.id, m]));

/** Every model including the extra non-car kinds sold at some dealers (bicycle, motorcycle). */
export const DEALER_EXTRAS: string[] = ['bicycle', 'motorcycle'];

/** Paint choices offered when a car is bought. The tint multiplies the body texture (white = stock). */
export interface CarPaint { id: string; label: string; tint: string; }
export const CAR_PAINTS: CarPaint[] = [
  { id: 'stock', label: 'Stock finish (as it comes)', tint: '#ffffff' },
  { id: 'crimson', label: 'Crimson', tint: '#ff6a5c' },
  { id: 'azure', label: 'Azure blue', tint: '#6aa4ff' },
  { id: 'sunburst', label: 'Sunburst yellow', tint: '#ffd45e' },
  { id: 'forest', label: 'Forest green', tint: '#78dd86' },
  { id: 'midnight', label: 'Midnight grey', tint: '#7b8196' },
];
export function carPaint(id?: string): CarPaint { return CAR_PAINTS.find((p) => p.id === id) ?? CAR_PAINTS[0]; }

/** Upgrades fitted at Ironworks. */
export const CAR_UPGRADES = {
  engine: { label: 'Engine kit', desc: '+10% engine power per level', costs: [700, 1500] as number[] },
  eco: { label: 'Economy tune', desc: 'Uses 25% less fuel', cost: 450 },
};

/** Trunk space in kg for an owned vehicle (by its model type; 24 kg for other cars). */
export function trunkKgFor(v: { model?: string; kind?: string }): number {
  const m = v?.model ? CAR_MODEL_BY_ID[v.model] : null;
  if (m) return CAR_TYPE_BY_ID[m.type].trunkKg;
  if (v?.kind === 'suv') return 32; if (v?.kind === 'truck') return 55; if (v?.kind === 'sports') return 10;
  return 24;
}
