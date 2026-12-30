// The dealer car list: four types (sedan, SUV, truck, sports car), five models each.
// Every model is a different body from the CC0 car library kayquer/rally-cars-low-poly-3d-models
// (see public/models/CREDITS.md); the GLB files are downloaded at build time (scripts/cars.json).
export type CarType = 'sedan' | 'suv' | 'truck' | 'sports';

export interface CarTypeDef {
  id: CarType; label: string; speed: number; fuelUse: number; halfW: number; halfL: number;
  /** Headlight positions [x, y] on the front of a car of this type. */
  lights: [number, number][];
}

export const CAR_TYPES: CarTypeDef[] = [
  { id: 'sedan', label: 'Sedan', speed: 26, fuelUse: 0.022, halfW: 0.95, halfL: 2.15, lights: [[-0.6, 0.74], [0.6, 0.74]] },
  { id: 'suv', label: 'SUV', speed: 24, fuelUse: 0.03, halfW: 1.04, halfL: 2.35, lights: [[-0.62, 0.95], [0.62, 0.95]] },
  { id: 'truck', label: 'Truck', speed: 22, fuelUse: 0.034, halfW: 1.06, halfL: 2.55, lights: [[-0.66, 1.0], [0.66, 1.0]] },
  { id: 'sports', label: 'Sports car', speed: 40, fuelUse: 0.036, halfW: 1.0, halfL: 2.2, lights: [[-0.58, 0.66], [0.58, 0.66]] },
];

export interface CarModel {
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
}

export const CAR_MODELS: CarModel[] = [
  // ── Sedan: five passenger body styles ─────────────────────────────────
  { id: 'rally_sedan_candeia', name: 'Candeia 30', type: 'sedan', body: 'Four-door saloon', price: 2400, seats: 4, color: '#c9c5bc', desc: 'A rear-wheel-drive four-door with a long bonnet.' },
  { id: 'street_hatchback_brigadeiro', name: 'Brigadeiro 1.8', type: 'sedan', body: 'Hatchback', price: 1900, seats: 4, color: '#b8bac2', desc: 'A mid-size hatchback with straight, angular lines.' },
  { id: 'street_wagon_rapadura', name: 'Rapadura 1.6', type: 'sedan', body: 'Estate wagon', price: 2500, seats: 4, color: '#b89461', desc: 'A long-roof estate for family and cargo.' },
  { id: 'street_minivan_pudim', name: 'Pudim 1.6', type: 'sedan', body: 'Minivan', price: 2800, seats: 5, color: '#d99938', desc: 'A tall one-box minivan with room for five.' },
  { id: 'rally_van_cafune', name: 'Cafuné 1.0', type: 'sedan', body: 'Panel van', price: 2300, seats: 2, color: '#e6e2da', desc: 'A compact delivery van with a boxy cargo body.' },
  // ── SUV: five different SUV builds, one per era ───────────────────────
  { id: 'rally_suv_cateto', name: 'Cateto', type: 'suv', body: 'Compact off-roader', price: 3400, seats: 4, color: '#8a8f6a', desc: 'A boxy two-door compact SUV from the late seventies.' },
  { id: 'rally_suv_macuco', name: 'Macuco', type: 'suv', body: 'Five-door SUV', price: 3800, seats: 5, color: '#4a6b4a', desc: 'A rear-wheel-drive five-door with a tall glasshouse.' },
  { id: 'rally_suv_caparao', name: 'Caparaó', type: 'suv', body: '4x4 SUV', price: 4600, seats: 5, color: '#c9a23a', desc: 'A turbocharged four-wheel-drive SUV for rough roads.' },
  { id: 'rally_suv_boreal', name: 'Boreal', type: 'suv', body: 'Modern SUV', price: 5200, seats: 5, color: '#3f6a8a', desc: 'A rounded modern SUV with wide arches and roof rails.' },
  { id: 'rally_suv_pamonha', name: 'Pamonha 1.6', type: 'suv', body: 'Compact crossover', price: 4200, seats: 5, color: '#d9d2c2', desc: 'A small front-wheel-drive crossover for city streets.' },
  // ── Truck: pickups of each cab and bed style, plus a raid truck ───────
  { id: 'rally_pickup_riacho', name: 'Riacho', type: 'truck', body: 'Compact pickup', price: 3200, seats: 2, color: '#d9c9a8', desc: 'A short-bed compact pickup with a simple cab.' },
  { id: 'rally_pickup_lenha', name: 'Lenha', type: 'truck', body: 'Sport pickup', price: 3800, seats: 2, color: '#3a4a66', desc: 'A rear-wheel-drive sport pickup with a low stance.' },
  { id: 'rally_pickup_jangada', name: 'Jangada', type: 'truck', body: 'Double-cab pickup', price: 4600, seats: 4, color: '#c9a23a', desc: 'A four-wheel-drive double cab with a full-size bed.' },
  { id: 'rally_pickup_ravina', name: 'Ravina', type: 'truck', body: 'Rally pickup', price: 5400, seats: 4, color: '#e0d2b8', desc: 'A lifted cross-country pickup with long-travel suspension.' },
  { id: 'rally_truck_brutamontes', name: 'Brutamontes', type: 'truck', body: 'Raid truck', price: 7200, seats: 2, color: '#5a7a3a', desc: 'A heavy two-axle rally raid truck with a tall cab.' },
  // ── Sports car: coupe, sports coupe, convertible, prototype, hot hatch
  { id: 'street_coupe_dengo', name: 'Dengo 1.6', type: 'sports', body: 'Two-door coupe', price: 6200, seats: 4, color: '#d94d14', desc: 'A mid-size two-door coupe from the late seventies.' },
  { id: 'rally_coupe_lampiao', name: 'Lampião 32', type: 'sports', body: 'Sports coupe', price: 9400, seats: 2, color: '#c9a23a', desc: 'A rear-wheel-drive sports coupe with a low, wide stance.' },
  { id: 'rally_convertible_fornalha', name: 'Fornalha 28', type: 'sports', body: 'Convertible', price: 8800, seats: 2, color: '#8a2f2f', desc: 'An open-top rear-wheel-drive roadster.' },
  { id: 'rally_exotic_vibora', name: 'Víbora', type: 'sports', body: 'Sports prototype', price: 18000, seats: 2, color: '#3d7a8a', desc: 'A two-seat wedge-shaped sports prototype.' },
  { id: 'rally_hatchback_rojao', name: 'Rojão 2.0', type: 'sports', body: 'Sports hatchback', price: 7400, seats: 4, color: '#e0b23c', desc: 'A tuned three-door hot hatch with a rear wing.' },
];

export const CAR_TYPE_BY_ID: Record<CarType, CarTypeDef> = Object.fromEntries(CAR_TYPES.map((t) => [t.id, t])) as Record<CarType, CarTypeDef>;
export const CAR_MODEL_BY_ID: Record<string, CarModel> = Object.fromEntries(CAR_MODELS.map((m) => [m.id, m]));

/** Models of one type, in list order. */
export function carModelsOfType(type: CarType): CarModel[] {
  return CAR_MODELS.filter((m) => m.type === type);
}

/** Every model including the extra non-car kinds sold at some dealers (bicycle, motorcycle). */
export const DEALER_EXTRAS: string[] = ['bicycle', 'motorcycle'];
