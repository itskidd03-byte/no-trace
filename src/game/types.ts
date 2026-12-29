export type GameMode = 'prison' | 'city' | 'interior' | 'tunnel';
export type OutfitId = 'prison' | 'guard' | 'casual' | 'street' | 'business' | 'workwear' | 'luxury' | 'coat';
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow';
export type HairStyle = 'bald' | 'buzz' | 'short' | 'long' | 'bun' | 'mohawk';
export type FacialHair = 'none' | 'stubble' | 'mustache' | 'goatee' | 'beard';

export interface Appearance {
  skin: number;
  hairStyle: HairStyle;
  hairColor: number;
  facialHair: FacialHair;
  faceShape: 'round' | 'square' | 'long' | 'angular';
  build: number;
  height: number;
  glasses: boolean;
  accessory: 'none' | 'chain' | 'watch';
  tattoo: boolean;
  scar: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  desc: string;
  kind: 'tool' | 'contraband' | 'food' | 'clothing' | 'misc';
  qty: number;
  value: number;
  /** Weight of one unit in kg. Filled for loot items; older saves fall back to the loot table. */
  weight?: number;
  /** Small display glyph. */
  glyph?: string;
}

/** Loot categories shown in the search and storage interface. */
export type LootKind = 'money' | 'personal' | 'weapon' | 'equipment' | 'utility' | 'food' | 'medical' | 'document' | 'collectible' | 'contraband';
/** One item in an NPC's inventory, a storage container or a ground pile. Generated when the NPC is created and kept in the save. */
export interface NpcInvItem {
  uid: string;
  slot: 'cash' | 'ammo' | 'weapon' | 'item';
  /** Weapon id or item id. Empty for cash and ammo. */
  id: string;
  qty: number;
  /** Durability for weapons and protection. */
  cond?: number;
  name: string;
  desc: string;
  category: LootKind;
  /** kg per unit (cash is weightless). */
  weight: number;
  /** Value per unit. */
  value: number;
  glyph: string;
}
/** Stored items: a home trunk, business shelves, a vehicle trunk or a prison footlocker. */
export interface StorageState { name: string; items: NpcInvItem[]; }
/** Items left on the ground in one place. */
export interface DropState { name: string; world: string; x: number; z: number; items: NpcInvItem[]; }

export interface Memory {
  day: number;
  abs: number;
  text: string;
  kind: 'talk' | 'gift' | 'threat' | 'claim' | 'help' | 'crime' | 'work' | 'romance' | 'observed';
}

export interface Relationship {
  trust: number;
  suspicion: number;
  familiarity: number;
  met: boolean;
  lastTalk: number;
  memories: Memory[];
  knownClaims: Record<string, string>;
  relationship: 'stranger' | 'acquaintance' | 'friend' | 'partner' | 'spouse';
  hasFamily: boolean;
}

export interface Personality {
  greed: number;
  aggression: number;
  friendliness: number;
  suspicion: number;
  honesty: number;
  ambition: number;
  charm: number;
}

export interface ScheduleEntry {
  from: number;
  to: number;
  loc: string;
  activity?: string;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  mode: 'prison' | 'city';
  gender: 'm' | 'f';
  appearance: Appearance;
  outfit: OutfitId | 'inmate' | 'officer' | 'worker' | 'doctor' | 'bartender' | 'clerk';
  personality: Personality;
  bio: string;
  motivation: string;
  fear: string;
  schedule?: ScheduleEntry[];
  route?: string[];
  buildingId?: string;
  street?: boolean;
  district?: string;
  greeting: string[];
  smallTalk: string[];
  observation?: string;
  canEmploy?: { placeId: string; title: string; wage: number; shiftHours: number; minTrust?: number };
  sells?: string[];
  isDealer?: boolean;
  isUnderworld?: boolean;
  isGuard?: boolean;
  guardRoute?: string[];
}

export interface WorldTime {
  day: number;
  minutes: number;
  weather: WeatherKind;
  nextWeatherChange: number;
}

export interface PlayerNeeds {
  health: number;
  hunger: number;
  thirst: number;
  sleep: number;
  hygiene: number;
  stamina: number;
  stress: number;
  fitness: number;
}

export interface PrisonState {
  security: number;
  alert: number;
  infractions: number;
  /** Always true: the player serves life without parole. There is no release date. */
  life: boolean;
  sentenceDays: number;
  servedDays: number;
  solitaryUntil: number;
  escapeAttempts: number;
  escapeDetected: boolean;
  uniformStolen: boolean;
  hatchOpen: boolean;
  fenceCut: boolean;
  serviceGateOpen: boolean;
  tunnelDiscovered: boolean;
  lastCaughtReason: string;
  /** Commissary goods kept in the cell (clothing, bedding, mail, radio and games). Each adds cell comfort. */
  goods: string[];
}

export interface IdentityState {
  active: boolean;
  firstName: string;
  lastName: string;
  dob: string;
  hometown: string;
  occupation: string;
  backstory: string;
  consistency: number;
  reputation: number;
  notoriety: number;
  underworld: number;
  claimsHistory: { field: string; oldValue: string; newValue: string; day: number }[];
}

export interface PropertyState {
  id: string;
  buildingId: string;
  name: string;
  mode: 'rent' | 'owned' | 'lease';
  weeklyCost: number;
  purchasePrice: number;
  sinceDay: number;
  furniture: string[];
  missedPayments: number;
  /** Renovation level (0 = as found, up to 3). */
  level?: number;
  /** Safehouse upgrade level (0 = as built, up to 3). Bought at the door of the home. */
  safeLevel?: number;
  /** Home build-menu choices: category id -> style index (0..9), set on the home computer. */
  design?: Record<string, number>;
  /** Tenant when the player rents out an owned property. */
  tenant?: TenantState | null;
}

export interface Employee {
  id: string;
  name: string;
  skill: number;
  wage: number;
  reliability: number;
  personality: string;
  shift: string;
  mood: number;
}

export interface LedgerEntry {
  day: number;
  label: string;
  amount: number;
}

export interface BusinessState {
  id: string;
  name: string;
  type: string;
  buildingId: string;
  logo: string;
  capital: number;
  price: number;
  inventory: number;
  maxInventory: number;
  quality: number;
  reputation: number;
  equipmentLevel: number;
  decorLevel: number;
  employees: Employee[];
  foundedDay: number;
  lastSettledDay: number;
  totalRevenue: number;
  totalExpenses: number;
  ledger: LedgerEntry[];
  weeklyRent: number;
  /** Consecutive settled days the account ended below zero. Used for the closure warning. */
  lossDays?: number;
}

export interface OwnedVehicle {
  id: string;
  name: string;
  kind: VehicleKind;
  color: string;
  fuel: number;
  damage: number;
  x: number;
  z: number;
  yaw: number;
  insuranceUntilDay: number;
}

export type VehicleKind = 'sedan' | 'pickup' | 'van' | 'sports' | 'motorcycle' | 'bicycle' | 'truck' | 'taxi';

export interface CrimeRecord {
  id: string;
  type: string;
  label: string;
  day: number;
  evidence: number;
  witnesses: number;
  status: 'open' | 'cleared' | 'convicted';
  district: string;
  fine: number;
}

export interface JobState {
  placeId: string;
  title: string;
  wage: number;
  shiftHours: number;
  startedDay: number;
}

export interface LogEntry {
  day: number;
  minutes: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'crime' | 'money';
}

export interface PlayerState {
  intakeFirst: string;
  intakeLast: string;
  appearance: Appearance;
  needs: PlayerNeeds;
  cash: number;
  bank: number;
  debt: number;
  credit: number;
  outfit: OutfitId;
  inventory: InventoryItem[];
  jobTitle: string;
  inPrison: boolean;
  escaped: boolean;
  escapedDay: number;
  escapedAt: number;
  prison: PrisonState;
  position: { x: number; y: number; z: number };
  yaw: number;
  mode: GameMode;
  interiorBuildingId: string;
  returnPos: { x: number; z: number; yaw: number };
  insideTunnel: boolean;
  lastSleptDay: number;
  /** Weapon inventory, equipped weapon, abstract ammunition stock and worn protection. */
  weapons: WeaponInstance[];
  equippedWeapon: string;
  ammo: number;
  armor: ArmorInstance | null;
}

export interface RecordsState {
  heat: number;
  investigation: number;
  wanted: boolean;
  arrests: number;
  convictions: number;
  crimes: CrimeRecord[];
  lastEncounter: number;
  lastCrimeAt: number;
  lawyer: boolean;
}

export interface GameStats {
  shiftsWorked: number;
  mealsEaten: number;
  conversations: number;
  businessesFounded: number;
  propertiesBought: number;
  vehiclesBought: number;
  escapes: number;
  arrests: number;
  daysSurvived: number;
  dates: number;
  crimesCommitted: number;
  furnitureBought: number;
}

export interface TurfState {
  harbor: string;
  downtown: string;
  industrial: string;
  lastEventDay: number;
  rivalPressure: number;
}

export interface GameState {
  version: number;
  seed: number;
  createdAt: number;
  savedAt: number;
  playTime: number;
  time: WorldTime;
  player: PlayerState;
  identity: IdentityState;
  relationships: Record<string, Relationship>;
  properties: PropertyState[];
  businesses: BusinessState[];
  vehicles: OwnedVehicle[];
  records: RecordsState;
  jobs: Record<string, JobState>;
  flags: Record<string, any>;
  log: LogEntry[];
  stats: GameStats;
  turf: TurfState;
  businessIds: number;
  taxesAccrued: number;
  lastTaxDay: number;
  lastRentDay: number;
  undercroftHistory: string[];
  expansion: ExpansionState;
}

// ── Expansion state ──────────────────────────────────────────────────
// Escape routes: every step has two variants ('a' primary, 'b' alternate). A failed attempt
// permanently reinforces the variant that was being attempted; when both are sealed the route is dead.
export interface StepVariantState { done: boolean; reinforced: boolean; }
export interface EscapeRouteProgress {
  id: string;
  steps: { a: StepVariantState; b: StepVariantState }[];
  dead: boolean;
  completed: boolean;
  attempts: number;
  security: number;
  touched: boolean;
  lastFailStep: number;
}
export interface EscapeAttemptRef { route: string; step: number; variant: 'a' | 'b'; abs: number; }
export interface EscapeExpansionState {
  routes: Record<string, EscapeRouteProgress>;
  lastAttempt: EscapeAttemptRef | null;
  failures: number;
}

// Prison AI: counts, cell checks, searches and lockdowns.
export interface PrisonCountState { kind: 'count' | 'check' | 'search'; startedAt: number; endsAt: number; reported: boolean; }
export interface PrisonSearchState { x: number; z: number; label: string; until: number; }
export interface PrisonMemoryEntry { abs: number; text: string; weight: number; }
export interface PrisonAiState {
  count: PrisonCountState | null;
  nextCountAt: number;
  nextCheckAt: number;
  lockdownUntil: number;
  search: PrisonSearchState | null;
  suspicion: number;
  memory: PrisonMemoryEntry[];
  incidents: number;
  lastEvent: string;
  lastEventAt: number;
}

// Manhunt: independent police, regional and FBI investigations that share some leads.
export type ManhuntAgencyId = 'police' | 'regional' | 'fbi';
export type ManhuntLeadKind = 'witness' | 'evidence' | 'sighting' | 'identity' | 'financial' | 'associate';
export interface ManhuntLead { id: string; day: number; kind: ManhuntLeadKind; text: string; district: string; strength: number; }
export interface ManhuntAgency { opened: boolean; openedDay: number; progress: number; pressure: number; leads: ManhuntLead[]; nextActionAt: number; }
export type ManhuntStatus = 'none' | 'local' | 'regional' | 'fbi' | 'national';
export interface ManhuntState {
  police: ManhuntAgency;
  regional: ManhuntAgency;
  fbi: ManhuntAgency;
  shared: string[];
  publicWanted: number;
  suspicion: number;
  identityLink: number;
  status: ManhuntStatus;
  watch: Record<string, number>;
  lastTickAt: number;
  nextEventAt: number;
  caseOpenedDay: number;
}
export interface ManhuntEnv {
  abs: number; day: number; escaped: boolean; escapedDay: number;
  identityActive: boolean; consistency: number; identityRisk: number;
  notoriety: number; underworld: number; reputation: number;
  openCrimes: number; openEvidence: number; openWitnesses: number; lastCrimeAbs: number;
  heat: number; inPrison: boolean; district: string; districtWatch: number;
  exposure: number;
}
export interface ManhuntEvent {
  kind: 'lead' | 'status' | 'sighting' | 'checkpoint' | 'fbi_open' | 'pressure' | 'note';
  agency: ManhuntAgencyId | 'all';
  text: string;
  district?: string;
  strength?: number;
}

// Hidden identity network: five vendors in the city (four limited packages, one complete backdated identity).
export interface IdentityFields { firstName: string; lastName: string; dob: string; hometown: string; occupation: string; backstory: string; }
export interface IdentityVendorState { index: number; npcId: string; name: string; role: string; door: string; spot: [number, number]; found: boolean; bought: boolean; }
export interface IdentityNetState { vendors: IdentityVendorState[]; boughtPackage: string; complete: boolean; risk: number; history: string[]; }

// Crime family / crew.
export type CrewRole = 'boss' | 'muscle' | 'runner' | 'lookout' | 'collector' | 'bookkeeper';
export interface CrewMember { id: string; name: string; role: CrewRole; loyalty: number; ambition: number; skill: number; joinedDay: number; status: 'active' | 'arrested' | 'left' | 'betrayed'; lastEventDay: number; }
export interface CrewEnterprise { id: string; name: string; district: string; income: number; risk: number; active: boolean; sinceDay: number; }
export interface CrewState {
  founded: boolean;
  name: string;
  hq: string;
  members: CrewMember[];
  enterprises: CrewEnterprise[];
  influence: number;
  respect: number;
  heat: number;
  territory: Record<string, number>;
  lastTickDay: number;
}
export interface CrewEvent { kind: 'income' | 'arrest' | 'betrayal' | 'quit' | 'pressure' | 'info'; text: string; amount?: number; memberId?: string; }

// Career track and rental estate helpers.
export type CareerTrack = 'none' | 'law' | 'medicine' | 'trades' | 'hospitality' | 'business';
export interface CareerState { track: CareerTrack; xp: number; rank: number; shifts: number; firmName: string; }
export interface TenantState { name: string; rent: number; sinceDay: number; happiness: number; }

// Adaptive manhunt: intelligence levels, investigation memory, stagnation clock and named investigators.
export type InvestigatorAgency = 'police' | 'fbi';
export type InvestigatorShift = 'day' | 'swing' | 'night';
export interface Investigator {
  id: string; name: string; agency: InvestigatorAgency; role: string;
  experience: number; skill: number; intelligence: number; personality: string; motivation: string;
  shift: InvestigatorShift; memory: { day: number; text: string }[]; relations: { id: string; bond: number }[];
  mistakes: number; lastActionDay: number; lastAction: string; active: boolean;
}
export interface ManhuntMemory {
  locations: { district: string; strength: number; day: number }[];
  witnesses: { day: number; text: string; district: string }[];
  evidence: { day: number; text: string; strength: number }[];
  associates: { day: number; text: string }[];
  patterns: { day: number; text: string }[];
  disproven: { day: number; text: string }[];
  encounters: { day: number; text: string }[];
}
export interface StagnationState { lastProgressDay: number; lastTipDay: number; tips: number; lastProgressKind: string; }
export interface AdaptiveManhuntState {
  policeIntel: number; fbiIntel: number;
  memory: ManhuntMemory; stagnation: StagnationState;
  investigators: Investigator[];
  events: { day: number; abs: number; agency: InvestigatorAgency | 'all'; text: string; kind: string }[];
  lastTickAt: number; lastActionAbs: number; intelDay: number; policeGainToday: number; fbiGainToday: number;
}

// Security cameras: prison network, city network, delayed footage reports and player-owned systems.
export type CameraStatus = 'active' | 'offline' | 'damaged';
export type FootageGrade = 'unidentified' | 'possible' | 'confirmed' | 'strong';
export interface PrisonCameraRun { status: CameraStatus; detected: number; lastIncidentDay: number; }
export interface PendingFootage {
  id: string; cameraId: string; label: string; buildingId: string; kind: 'visit' | 'suspicious';
  recordedAbs: number; processAt: number; quality: number; district: string; factors: string[];
}
export interface FootageResult {
  id: string; cameraId: string; label: string; buildingId: string; district: string; kind: 'visit' | 'suspicious';
  day: number; recordedAbs: number; processedAbs: number; quality: number; grade: FootageGrade; factors: string[];
  agency: InvestigatorAgency | 'none'; notified: boolean; reviewed: boolean; reviewedBy: string; reviewedAbs: number;
}
export interface FootageBrief { id: string; label: string; district: string; day: number; grade: FootageGrade; }
export interface PrisonCameraIncident { abs: number; day: number; cameraId: string; label: string; reason: string; }
export interface OwnedCamera { id: string; kind: 'interior' | 'exterior'; status: CameraStatus; installedAbs: number; }
export interface OwnedCameraEvent { abs: number; cameraId: string; text: string; }
export interface OwnedSecurity { cameras: OwnedCamera[]; recording: boolean; storageDays: number; events: OwnedCameraEvent[]; }
export interface CameraNetworkState {
  prison: Record<string, PrisonCameraRun>;
  pending: PendingFootage[];
  footage: FootageResult[];
  incidents: PrisonCameraIncident[];
  owned: Record<string, OwnedSecurity>;
  cooldowns: Record<string, number>;
  lastProcessedAbs: number;
  nextId: number;
}

// ── Crime sandbox: wanted posters, witnesses, incidents, stashes, combat and prison riot ──
export type WeaponCategory = 'improvised' | 'melee' | 'firearm' | 'protective' | 'utility';
export interface WeaponInstance { id: string; durability: number; }
export interface ArmorInstance { id: string; durability: number; }
export type IncidentKind = 'assault' | 'fight' | 'robbery' | 'homicide' | 'shooting' | 'disturbance' | 'riot' | 'death' | 'stash';
export type WitnessKind = 'crime' | 'fight' | 'injury' | 'disturbance' | 'identity' | 'suspicious' | 'riot' | 'death' | 'poster' | 'discovery';
export interface WitnessMemory { id: string; abs: number; day: number; kind: WitnessKind; text: string; strength: number; confidence: number; reported: boolean; recanted?: boolean; }
export type NpcActivity = 'calm' | 'fight' | 'flee' | 'hide' | 'help' | 'surrender' | 'down' | 'dead';
export interface NpcCrimeState {
  alive: boolean; health: number; activity: NpcActivity;
  /** Fear of the player and hostility toward the player, 0..100. */
  fear: number; hostility: number;
  /** How well this NPC knows the face on the wanted poster, 0..1. */
  posterAwareness: number; suspicious: number; recognizedDay: number;
  /** Pending report: when it happens, about what, and where the caller says the person was. */
  reportAt: number; reportKind: '' | 'incident' | 'sighting' | 'false'; reportIncidentId: string; reportDistrict: string; reportedDay: number;
  downUntil: number; injuredUntil: number;
  /** Takedown restraint: tied up and out of action until this abs minute (0 = not tied). */
  boundUntil: number;
  /** How many times this person has been jumped from behind or knocked out by the player. */
  ambushCount: number;
  deathAbs: number; deathDay: number; deathX: number; deathZ: number; deathDistrict: string; deathCause: string; deathByPlayer: boolean;
  deathDiscovered: boolean; deathReported: boolean; missingNoticed: boolean;
  memories: WitnessMemory[];
  /** Short-lived reaction window (abs minutes) for flee / hide / help. */
  reactionUntil: number;
  lastFightAbs: number;
  /** Merchant memory for stash dealers. */
  merchantTrust?: number; merchantVisits?: number; merchantLastDay?: number;
  /** Items this person carries. Generated once when the NPC is created; changes stay in the save. */
  inv: NpcInvItem[];
  /** True after the player has gone through this person's pockets once. */
  searchedOnce: boolean;
}
export interface WantedPosterState { active: boolean; sinceDay: number; placedDay: number; }
export interface IncidentRecord {
  id: string; day: number; abs: number; kind: IncidentKind; label: string; district: string; x: number; z: number; buildingId?: string;
  loud: boolean; severity: number; lethal: boolean; byPlayer: boolean; victimId?: string;
  witnesses: string[]; evidence: number;
  discovered: boolean; discoveredAbs: number; discoveredBy: string;
  reported: boolean; reportedAbs: number; reportCred: number;
  policeAt: number; policeOnScene: boolean; investigatedAbs: number; closed: boolean;
  suspect: 'unknown' | 'player_fit';
  /** For prison incidents: the section where it happened. */
  section?: string;
}
export interface SightingReport { id: string; abs: number; day: number; npcId: string; npcName: string; district: string; credibility: number; believed: boolean; falseReport: boolean; }
export interface StashState { discovered: boolean; discoveredDay: number; visits: number; trust: number; lastDay: number; soldToday: number; boughtToday: number; }
export interface RiotFaction { id: number; name: string; members: string[]; hostileToPlayer: number; }
export interface RiotParticipant { npcId: string; side: 'inmate' | 'guard'; mode: 'fight' | 'flee' | 'group' | 'guard' | 'down' | 'aid' | 'hold'; targetId?: string; attackT: number; lastStrikeAbs: number; }
export interface RiotState {
  active: boolean; level: number; tension: number; intensity: number;
  startedAbs: number; startDay: number; endedAbs: number;
  sections: Record<string, number>;
  factions: RiotFaction[];
  participants: Record<string, RiotParticipant>;
  nextStepAbs: number; backupAt: number; reinforcementsAt: number; medicalAt: number; lockdownUntil: number;
  injuries: number; damage: number; deaths: number; totalRiots: number;
  history: string[];
}
export interface CrimeWorldState {
  npcs: Record<string, NpcCrimeState>;
  posters: WantedPosterState;
  incidents: IncidentRecord[];
  sightings: SightingReport[];
  stashes: Record<string, StashState>;
  econ: { day: number; mods: Record<string, number>; notes: string[] };
  riot: RiotState;
  /** Prison reputation: fear and standing among inmates, -100..100. */
  prisonRep: number;
  /** Social bonds: friends, family and colleagues who react to a death. */
  bonds: Record<string, string[]>;
  /** Player storage containers keyed prop:<id>, biz:<id>, trunk:<vehicleId>, cell. */
  storage: Record<string, StorageState>;
  /** Items left on the ground, keyed by world and place. */
  drops: Record<string, DropState>;
  nextId: number;
  lastTickAbs: number;
  lastWitnessScanAbs: number;
  lastRiotStepAbs: number;
}

export interface ExpansionState {
  escape: EscapeExpansionState;
  prisonAi: PrisonAiState;
  manhunt: ManhuntState;
  identityNet: IdentityNetState;
  crew: CrewState;
  career: CareerState;
  adaptive: AdaptiveManhuntState;
  cameras: CameraNetworkState;
  crime: CrimeWorldState;
}

export interface GameSettings {
  quality: 'low' | 'medium' | 'high';
  lowMemory: boolean;
  sensitivity: number;
  volume: number;
  showFps: boolean;
  /** Interface text size. */
  textSize: 'normal' | 'large' | 'xlarge';
  /** Colour-blind palette filter. */
  colorBlind: 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'highcontrast';
  /** Custom combat keys (KeyboardEvent.code). Left mouse always attacks, right mouse always blocks. */
  keyAttack: string;
  keyBlock: string;
  keyDodge: string;
  keyTakedown: string;
  keyFinish: string;
}

export interface SaveMeta {
  slot: string;
  savedAt: number;
  day: number;
  name: string;
  mode: GameMode;
  money: number;
  escaped: boolean;
  identity: string;
}

export interface BusinessTypeDef {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  unitCost: number;
  baseDemand: number;
  staffNeeded: number;
  maxInventory: number;
  licenseFee: number;
  equipmentCost: number;
  decorCost: number;
  elastic: number;
  service: boolean;
  icon: string;
}

export type FurnitureRoom = 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office';

export interface FurnitureDef {
  id: string;
  name: string;
  price: number;
  desc: string;
  slot: 'living' | 'media' | 'sleep' | 'kitchen' | 'decor' | 'office';
  /** Store department. */
  room?: FurnitureRoom;
  /** 3D model name (see furnitureRender.ts). Items with no model keep a hand-built look. */
  model?: string;
  /** Colours: main, second, accent (0xRRGGBB). */
  a?: number;
  b?: number;
  c?: number;
  /** Footprint in metres (x by z). */
  w?: number;
  d?: number;
  /** Extra home value in dollars. */
  value?: number;
  /** Town standing points. */
  standing?: number;
  /** Mounted on a wall instead of standing on the floor. */
  wall?: boolean;
  /** Flat on the floor: no collider. */
  flat?: boolean;
}

export interface VehicleDef {
  kind: VehicleKind;
  name: string;
  price: number;
  speed: number;
  fuelUse: number;
  seats: number;
  desc: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  kind: string;
  zone: 'downtown' | 'residential' | 'industrial' | 'commercial' | 'rural';
  district: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
  roofColor: number;
  enterable: boolean;
  interior?: string;
  description: string;
  price?: number;
  rent?: number;
  businessLot?: boolean;
  businessRent?: number;
  workers?: string[];
  signColor?: string;
  seed?: number;
}
