import * as THREE from 'three';
import { Engine } from './engine';
import { UI, type DialogueChoice, type HudExtra, type LootRowVM, type MapInfo, type ShopItemVM, type ShopVM } from './ui';
import { buildPrison, type PrisonBuildResult } from './prison';
import { buildCity, type CityWorld } from './city';
import { buildInterior, type InteriorRuntime } from './interiors';
import { createHumanoid, createHumanoidProcedural, type HumanoidRig, type HumanoidPose, type HumanoidStyle } from './humanoid';
import { presetById, createPresetRig } from './characters';
import { createVehicleMesh } from './vehicleModel';
import { collides, raycast2D, resolveCircle, boxMesh, std, addCollider, type Collider, type Interactable, type ModeData } from './worldkit';
import * as CR from './crimeSim';
import * as RIOT from './riot';
import * as WP from './weapons';
import * as CB from './combat';
import * as SFX from './sfx';
import * as DATA from './data';
import * as ST from './state';
import * as SYS from './systems';
import * as ESC from './escapeRoutes';
import * as ET from './escapeTools';
import * as PAI from './prisonAi';
import * as MH from './manhunt';
import * as IDN from './identityNet';
import * as CREW from './crew';
import * as CAR from './career';
import * as AM from './manhuntAi';
import * as CAM from './cameras';
import * as LOOT from './loot';
import * as CONTAINER from './containers';
import * as FU from './followups';
import * as HD from './homedesign';
import * as CM from './commissary';
import * as CRAFT from './crafting';
import * as ADD from './addons';
import { pushCloudSave, pullCloudSave, listCloudSaves } from './cloud';
import type {
  Appearance, BuildingDef, BusinessState, BusinessTypeDef, CareerTrack, CrewRole, CrimeRecord, GameMode, GameSettings, GameState, IncidentKind, InventoryItem, LootKind, ManhuntEnv, NPCDef, NpcCrimeState, NpcInvItem, OutfitId, OwnedVehicle, PropertyState, Relationship, VehicleKind, WeatherKind,
} from './types';

interface Target {
  kind: 'static' | 'npc' | 'vehicle' | 'tunnelBack';
  id: string;
  label: string;
  action: () => void | Promise<void>;
}
interface NpcRuntime {
  id: string; def: NPCDef; rig: HumanoidRig;
  x: number; z: number; yaw: number; active: boolean;
  locKey: string; goalIdx: number; path: [number, number][]; pathIdx: number;
  repathT: number; waitT: number; speed: number; kind: 'prison' | 'street';
  anchorX: number; anchorZ: number; wanderX: number; wanderZ: number; wanderT: number;
  district: string;
  pose: HumanoidPose; ambient: boolean;
  /** Crime runtime: attack/stagger animation until (abs minutes) and next think time. */
  atkT?: number; hitT?: number; aiT?: number;
  /** Unarmed combat runtime: guard up until, slip until, counter window until (abs minutes). */
  guardT?: number; dodgeT?: number; counterT?: number;
}
interface VehicleInst {
  ownedId?: string; name: string; kind: VehicleKind; color: string;
  x: number; z: number; yaw: number; fuel: number; damage: number; owned: boolean; stolen: boolean;
  mesh: ReturnType<typeof createVehicleMesh>;
  steerVis?: number; pitchVis?: number;
}
interface TrafficCar { group: THREE.Group; mesh: ReturnType<typeof createVehicleMesh>; axis: 'x' | 'z'; lane: number; pos: number; dir: number; speed: number; kind: VehicleKind; }

const TIME_RATE = 0.8; // game minutes per real second
const SPAWN_CELL = { x: -17.25, z: -8.4, yaw: Math.PI };
const SOLITARY_SPAWN = { x: -43.8, z: 33.4, yaw: Math.PI };
const SHIFT_WINDOWS: [number, number][] = [[825, 870], [1305, 1350]];
const CAR_COLORS: Record<VehicleKind, string> = { bicycle: '#3d7a8a', sedan: '#56616d', pickup: '#4a5d52', van: '#d6d3cb', sports: '#a52f2b', motorcycle: '#2e2f33', truck: '#6f7478', taxi: '#d9a62e' };
const CLOTHING_STYLE: Record<OutfitId, HumanoidStyle> = { prison: 'prison', guard: 'guard', casual: 'casual', street: 'street', business: 'business', workwear: 'workwear', luxury: 'luxury', coat: 'coat' };
const PRISON_WORK: Record<string, { name: string; mins: number; pay: number }> = {
  laundry: { name: 'Laundry detail', mins: 120, pay: 18 }, workshop: { name: 'Workshop detail', mins: 120, pay: 24 },
  kitchen: { name: 'Kitchen detail', mins: 120, pay: 20 }, library: { name: 'Library detail', mins: 120, pay: 16 }, yard: { name: 'Yard crew', mins: 120, pay: 22 },
};

function clamp(n: number, a: number, b: number): number { return Math.max(a, Math.min(b, n)); }
function canAffordText(can: boolean, yes: string): string { return can ? yes : 'You cannot afford this right now.'; }
function angleLerp(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}
function fwd(yaw: number): [number, number] { return [Math.sin(yaw), Math.cos(yaw)]; }

export class Game {
  container: HTMLElement;
  engine: Engine;
  ui!: UI;
  settings: GameSettings;
  state: GameState;
  playing = false;
  worldMode: GameMode = 'prison';
  data!: ModeData;
  interior: InteriorRuntime | null = null;
  prisonWorld: PrisonBuildResult;
  cityWorld: CityWorld;
  playerRig: HumanoidRig;
  private playerRigApp = '';
  playerPos = new THREE.Vector3();
  yaw = Math.PI; charYaw = Math.PI; pitch = -0.2; camDist = 4.2; camPos = new THREE.Vector3(); camReady = false;
  crouching = false; moveSpeed = 0;
  driving: { inst: VehicleInst; speed: number } | null = null;
  cityVehicles: VehicleInst[] = [];
  traffic: TrafficCar[] = [];
  prisonNpcs: NpcRuntime[] = [];
  cityNpcs: NpcRuntime[] = [];
  npcRigById = new Map<string, NpcRuntime>();
  target: Target | null = null;
  detection = 0; caughtT = 0;
  blackoutUntil = 0;
  private lastFrame = 0; private hudT = 0; private autoT = 0; private titleT = 0;
  private npcThinkT = 0; private camT = 0;
  private targetScanT = 0; private catchCooldown = 0; private collapsing = false;
  private trafficT = 0;
  // Expansion runtime: recent public exposure, last seen crime, last failed-route note shown on a catch.
  private exposure = 0; private lastCrimeSeen = ''; private lastEncounterSeen = -99999;   private lastCatchFail = ''; private lastManhuntToast = -99999;
  // Crime sandbox runtime: melee timing, poster boards, police response scene prop, scan timers.
  private playerAtkUntil = 0; private strikeReadyAt = 0; private dodgeUntil = 0; private dodgeReadyAt = 0; private touchBlock = false; private playerBlocking = false;
  private crimeT = 0; private scanT = 0; private heldWeaponId = ''; private posterGroup: THREE.Group | null = null; private posterBoards: THREE.Object3D[] = [];
  private hitIncidentAt = new Map<string, number>(); private responseGroup: THREE.Group | null = null; private responseFor = ''; private lastRiotLevel = 0; private alarmOn = false;
  // Unarmed combat runtime: combo chain, counter window, guard timing, takedown and finishing scene.
  private comboStep = 0; private comboUntil = 0; private counterUntil = 0; private perfectBlockAt = -999; private guardBreakUntil = 0; private wasBlocking = false;
  private playerAtkPose: HumanoidPose = 'attack'; private poseOverride: HumanoidPose | null = null; private poseUntil = 0;
  private mouseBlock = false; private grappleId = ''; private grappleUntil = 0; private takedownReadyAt = 0; private lastTakedownId = ''; private lastExecId = '';
  private cinematic: { kind: 'takedown' | 'execution'; targetId: string; t: number; dur: number; playerPose: HumanoidPose; victimPose: HumanoidPose; cam: string; hit?: boolean; onDone: () => void } | null = null;
  // Body search: a short staged action that ends in the search panel. Interrupted by damage, attacks or the target getting away.
  private search: { npcId: string; t: number; dur: number; nextWatch: number } | null = null;
  // Open search / storage panel: what is being looked at and which rows are selected.
  private loot: { kind: 'npc' | 'storage' | 'drop'; key: string; sel: string; bagSel: string; inspect: string } | null = null;
  /** Real seconds to game minutes. */
  private static readonly SEC = 0.8;
  private puffGeo: THREE.BufferGeometry | null = null;
  private puffPts: THREE.Points | null = null;
  private puffPos = new Float32Array(60 * 3);
  private puffCol = new Float32Array(60 * 3);
  private puffVel = new Float32Array(60 * 3);
  private puffLife = new Float32Array(60);
  private puffHead = 0; private puffAccum = 0;
  // Follow-up pack runtime: footsteps, music zone, map fog and zone heat.
  private footT = 0; private musicZone = ''; private fogT = 0; private debugEl: HTMLElement | null = null; private debugT = 0;
  private zoneKey = ''; private zoneHeatSince = 0;
  // Leftover follow-up pack runtime: the police chase, the moving night market and the night-only hatches.
  private chase: { mesh: ReturnType<typeof createVehicleMesh>; group: THREE.Group; x: number; z: number; yaw: number; speed: number; hiddenT: number; caughtT: number; stuckT: number; lightT: number; redMat: THREE.MeshStandardMaterial; blueMat: THREE.MeshStandardMaterial } | null = null;
  private nextChaseAt = 0;
  private nightShops: { def: FU.NightShopDef; group: THREE.Group }[] = [];
  private market: { group: THREE.Group; interact: Interactable } | null = null;
  private marketKey = '';
  /** Street-side extras (exterior style, add-on garage) for each home the player holds, keyed by building id. */
  private homeOverlays = new Map<string, { group: THREE.Group; colliders: Collider[] }>();
  private homeDesignCat: HD.DesignCat = 'bedroom';
  // Stealth, disguise and close-call runtime.
  private hiddenAt = ''; private noiseRadius = 0; private guardIdT = 0; private stealthSprint = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.settings = { ...DATA.DEFAULT_SETTINGS, ...ST.readSettings() };
    FU.applyDisplaySettings(this.settings);
    this.engine = new Engine(container, this.settings);
    this.state = ST.createInitialState(DATA.DEFAULT_APPEARANCE, '', '', 1);
    this.prisonWorld = buildPrison({ action: (name, data) => this.onWorldAction(name, data) });
    this.cityWorld = buildCity({ action: (name, data) => this.onWorldAction(name, data) });
    this.engine.scene.add(this.prisonWorld.prison.root, this.prisonWorld.tunnel.root, this.cityWorld.data.root);
    this.engine.setNightMats(this.cityWorld.nightMats);
    this.engine.setWeatherMats(this.cityWorld.weather);
    this.playerRig = createHumanoidProcedural(this.state.player.appearance, 'prison', 3);
    this.playerRigApp = JSON.stringify(this.state.player.appearance);
    this.engine.scene.add(this.playerRig.group);
    this.playerRig.group.visible = false;
    this.buildPrisonNpcs();
    this.buildCityNpcs();
    this.buildCityAmbient();
    this.buildRoleNpcs();
    this.buildCityVehicles();
    this.buildTraffic();
    this.buildIdentityVendors();
    this.buildRouteSteps();
    this.buildCameraProps();
    this.applyCameraVisuals();
    this.buildCrimeProps();
    this.buildNightProps();
    this.setMode('prison');
    this.engine.setFocus(0, 0);
    this.ui = new UI(this);
    this.engine.onKey = (e) => this.onKey(e);
    this.engine.onMouse = (button, down) => this.onMouse(button, down);
    this.engine.onPointerLock = (locked) => {
      if (!this.playing) return;
      if (!locked && !this.ui.isModalOpen() && !this.engine.isTouch && !this.driving) this.ui.openPause();
    };
    window.addEventListener('beforeunload', () => { if (this.playing) this.saveAuto(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.saveAuto(); });
    this.ui.showTitle(!!ST.readLocalRaw('auto'));
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ── Mode & world visuals ─────────────────────────────────────────────
  private setMode(mode: GameMode): void {
    this.worldMode = mode;
    const prisonRoot = this.prisonWorld.prison.root;
    const tunnelRoot = this.prisonWorld.tunnel.root;
    const cityRoot = this.cityWorld.data.root;
    prisonRoot.visible = mode === 'prison';
    tunnelRoot.visible = mode === 'tunnel';
    cityRoot.visible = mode === 'city';
    if (this.interior) this.interior.root.visible = mode === 'interior';
    // Prison rigs sit at the scene root (near the origin), so hide them outside the prison; interiors use the same origin.
    if (mode !== 'prison') { for (const rt of this.prisonNpcs) rt.rig.group.visible = false; }
    if (mode === 'prison') {
      this.data = this.prisonWorld.prison; this.engine.setWorldMode(); this.engine.setLamps(this.data.lamps); this.engine.setLampScale(1);
    } else if (mode === 'tunnel') {
      this.data = this.prisonWorld.tunnel; this.engine.setInteriorMode(); this.engine.setLamps(this.data.lamps); this.engine.setLampScale(1.25);
    } else if (mode === 'city') {
      this.data = this.cityWorld.data; this.engine.setWorldMode(); this.engine.setLamps(this.data.lamps); this.engine.setLampScale(1.15);
    } else if (mode === 'interior' && this.interior) {
      this.data = { key: 'interior', root: this.interior.root, colliders: this.interior.colliders, interactables: this.interior.interactables, nav: this.prisonWorld.prison.nav, bounds: this.interior.bounds, lamps: this.interior.lamps };
      this.engine.setInteriorMode(); this.engine.setLamps(this.data.lamps); this.engine.setLampScale(1);
    }
    this.syncDrops(this.data.interactables);
    if (mode === 'city') this.syncTrunks();
  }

  private applyWorldFlags(): void {
    const p = this.state.player;
    this.prisonWorld.serviceGate.mesh.visible = !p.prison.serviceGateOpen;
    this.prisonWorld.serviceGate.collider.enabled = !p.prison.serviceGateOpen;
    this.prisonWorld.hatch.lid.visible = !p.prison.hatchOpen;
    const sol = this.data.colliders.find((c) => c.id === 'solitary_door');
    if (sol) sol.enabled = this.isSolitary();
    const owned = new Set(this.state.properties.map((x) => x.buildingId));
    for (const b of DATA.CITY_BUILDINGS) {
      const sign = this.cityWorld.listingSigns[b.id];
      if (sign) sign.visible = !owned.has(b.id);
    }
    // listing signs, property closed etc.
  }

  isSolitary(): boolean { return this.state.player.inPrison && this.state.player.prison.solitaryUntil > ST.absMinute(this.state); }

  private removeInteriorRoot(): void {
    if (this.interior) {
      for (const w of this.interior.workers) w.dispose();
      this.engine.scene.remove(this.interior.root);
      this.interior = null;
    }
  }

  /** Rebuild the player model when the loaded state has a different appearance. */
  private refreshPlayerRig(): void {
    const app = this.state.player.appearance;
    const key = JSON.stringify(app);
    if (key === this.playerRigApp) return;
    this.playerRigApp = key;
    const old = this.playerRig;
    old.group.removeFromParent();
    const rig = createHumanoidProcedural(app, old.style, 3);
    rig.group.position.copy(old.group.position); rig.group.rotation.copy(old.group.rotation); rig.group.visible = old.group.visible;
    rig.setPose(old.pose);
    old.dispose();
    this.playerRig = rig;
    this.engine.scene.add(rig.group);
  }

  private buildInteriorNow(b: BuildingDef, overrideType?: string): void {
    this.removeInteriorRoot();
    const def = overrideType ? { ...b, interior: overrideType } : b;
    this.interior = buildInterior(def, this.state, { action: (name, data) => this.onWorldAction(name, data) });
    this.engine.scene.add(this.interior.root);
  }

  /** Items left on the floor of the current world become pick-up points in this world's interactable list. */
  private currentWorldKey(): string {
    if (this.worldMode === 'city') return 'city';
    if (this.worldMode === 'prison') return 'prison';
    if (this.worldMode === 'interior' && this.state.player.interiorBuildingId) return 'interior:' + this.state.player.interiorBuildingId;
    return this.worldMode;
  }
  private syncDrops(list: Interactable[]): void {
    for (let i = list.length - 1; i >= 0; i--) { if (list[i].tag === 'drop') list.splice(i, 1); }
    const wk = this.currentWorldKey();
    for (const [key, d] of Object.entries(this.state.expansion.crime.drops)) {
      if (d.world !== wk || !d.items.length) continue;
      const it: Interactable = { id: 'drop:' + key, label: `Pick up dropped items (${d.items.length})`, pos: new THREE.Vector3(d.x, 0.6, d.z), radius: 1.8, tag: 'drop', action: () => { this.openLootFor('drop', key); } };
      list.push(it);
    }
  }
  /** Vehicle trunks in the city: one interactable at each owned vehicle that has a trunk. */
  private syncTrunks(): void {
    const list = this.cityWorld.data.interactables;
    for (let i = list.length - 1; i >= 0; i--) { if (list[i].tag === 'trunk') list.splice(i, 1); }
    for (const v of this.state.vehicles) {
      if (v.kind === 'bicycle' || v.kind === 'motorcycle') continue;
      const inst = this.cityVehicles.find((c) => c.ownedId === v.id); if (!inst) continue;
      const it: Interactable = { id: 'trunk:' + v.id, label: 'Open the trunk of ' + v.name, pos: new THREE.Vector3(inst.x, 0.9, inst.z), radius: 2.5, tag: 'trunk', action: () => { this.openStorageKey('trunk:' + v.id); } };
      list.push(it);
    }
  }

  async enterInterior(buildingId: string, interiorOverride?: string): Promise<void> {
    const b = DATA.BUILDING_BY_ID[buildingId];
    if (!b || !b.enterable) return;
    // A door closes a police chase. A level-2 safehouse has a bolt-hole; any other door still ends it, but the patrol notes the address.
    if (this.chase) {
      const own = this.state.properties.find((pp) => pp.buildingId === buildingId);
      if (FU.safehouseTier(own) >= 2) this.endChase('bolthole', `You pull the door shut behind you. ${own?.name ?? 'The house'} has a way out the back, and the patrol car has already lost the trail.`);
      else {
        this.state.records.heat = clamp(this.state.records.heat + 3, 0, 100);
        this.endChase('interior', 'The patrol car cannot follow you inside. It idles at the kerb, then moves on. Heat +3.');
      }
    }
    // Entering a monitored premises gives its cameras a clean recording of the visit.
    this.recordBuildingCameras(buildingId);
    await this.ui.showFade(() => {
      const rp = this.state.player.returnPos;
      if (this.worldMode === 'city') { rp.x = this.playerPos.x; rp.z = this.playerPos.z; rp.yaw = this.yaw; }
      this.buildInteriorNow(b, interiorOverride);
      const bz = this.interior!.bounds.maxZ;
      this.playerPos.set(0, 0, bz - 2.1); this.yaw = Math.PI; this.pitch = -0.12; this.crouching = false; this.camReady = false;
      this.state.player.mode = 'interior'; this.state.player.interiorBuildingId = buildingId;
      this.setMode('interior');
      this.target = null;
    });
  }

  async exitInterior(): Promise<void> {
    if (!this.interior) return;
    await this.ui.showFade(() => {
      this.removeInteriorRoot();
      const rp = this.state.player.returnPos;
      this.playerPos.set(rp.x, 0, rp.z); this.yaw = rp.yaw; this.crouching = false; this.camReady = false;
      this.state.player.mode = 'city'; this.state.player.interiorBuildingId = '';
      this.setMode('city'); this.target = null;
    });
  }

  private refreshInterior(): void {
    if (this.worldMode !== 'interior' || !this.state.player.interiorBuildingId) return;
    const b = DATA.BUILDING_BY_ID[this.state.player.interiorBuildingId];
    if (!b) return;
    this.buildInteriorNow(b, CR.STASH_BY_BUILDING[b.id] ? 'stash' : undefined);
    this.setMode('interior');
  }

  // ── Save / load ──────────────────────────────────────────────────────
  getLocalMetas(): Record<string, import('./types').SaveMeta | null> { return ST.listLocalMetas(); }
  deleteLocalSlot(slot: string): void { ST.deleteLocal(slot); }

  saveAuto(): void {
    if (!this.playing) return;
    this.syncStateFromPlayer();
    try { ST.saveLocal(this.state, 'auto'); } catch (e) { console.warn('Autosave failed', e); }
  }

  private syncStateFromPlayer(): void {
    const p = this.state.player;
    if (p.mode === 'interior' || p.mode === 'city' || p.mode === 'prison' || p.mode === 'tunnel') {
      p.position = { x: this.playerPos.x, y: 0, z: this.playerPos.z };
      p.yaw = this.yaw; p.mode = this.worldMode;
    }
    if (this.driving?.inst.ownedId) {
      const v = this.state.vehicles.find((x) => x.id === this.driving!.inst.ownedId);
      if (v) { v.x = this.driving.inst.x; v.z = this.driving.inst.z; v.yaw = this.driving.inst.yaw; v.fuel = this.driving.inst.fuel; v.damage = this.driving.inst.damage; }
    }
    for (const inst of this.cityVehicles) {
      if (!inst.ownedId) continue;
      const v = this.state.vehicles.find((x) => x.id === inst.ownedId);
      if (v && this.driving?.inst !== inst) { v.x = inst.x; v.z = inst.z; v.yaw = inst.yaw; v.fuel = inst.fuel; v.damage = inst.damage; }
    }
  }

  async saveToSlot(slot: string, cloudCode?: string): Promise<void> {
    if (!this.playing) throw new Error('There is nothing to save yet.');
    this.syncStateFromPlayer();
    ST.saveLocal(this.state, slot);
    if (cloudCode !== undefined) await pushCloudSave(cloudCode, slot, this.state);
  }

  async listCloudMetas(code: string): Promise<Record<string, import('./types').SaveMeta>> {
    return listCloudSaves(code);
  }

  async loadFromSlot(slot: string, cloudCode?: string): Promise<void> {
    let s: GameState | null = null;
    if (cloudCode !== undefined) {
      const pulled = await pullCloudSave(cloudCode, slot);
      if (!pulled) throw new Error('No save found in the cloud for that slot.');
      s = pulled.state; ST.saveLocal(s, slot);
    } else s = ST.loadLocal(slot);
    if (!s) throw new Error('That slot is empty.');
    if (this.driving) this.driving = null;
    this.ui.closeModal();
    await this.loadState(s);
  }

  async continueAuto(): Promise<void> {
    const s = ST.loadLocal('auto');
    if (!s) { this.ui.toast('No autosave yet.', 'info'); return; }
    if (this.driving) this.driving = null;
    await this.loadState(s);
  }

  private async loadState(s: GameState): Promise<void> {
    await this.ui.showFade(() => {
      // Normalize here too, so saves from any source (local, cloud, older builds) always carry every system block.
      this.state = ST.normalizeState(s);
      this.playing = false;
      if (this.chase) this.endChase('out'); this.nextChaseAt = 0;
      this.detection = 0; this.driving = null; this.target = null; this.crouching = false; this.camReady = false;
      this.search = null; this.loot = null; this.cinematic = null; this.poseOverride = null; this.poseUntil = 0;
      const p = this.state.player;
      this.playerPos.set(p.position.x, 0, p.position.z);
      this.yaw = p.yaw; this.pitch = -0.2; this.camDist = 4.2;
      this.refreshPlayerRig();
      this.playerRig.setOutfit(CLOTHING_STYLE[p.outfit] ?? 'casual');
      const sol = p.prison.solitaryUntil;
      const nowAbs = ST.absMinute(this.state);
      if (sol > 0 && sol <= nowAbs) p.prison.solitaryUntil = -1;
      if (p.mode === 'interior' && p.interiorBuildingId && DATA.BUILDING_BY_ID[p.interiorBuildingId]) {
        this.buildInteriorNow(DATA.BUILDING_BY_ID[p.interiorBuildingId], CR.STASH_BY_BUILDING[p.interiorBuildingId] ? 'stash' : undefined);
        this.setMode('interior');
      } else {
        this.removeInteriorRoot();
        const mode: GameMode = p.mode === 'interior' ? 'city' : p.mode;
        this.setMode(mode);
      }
      this.applyWorldFlags();
      this.applyCameraVisuals();
      this.applyCrimeVisuals();
      this.rebuildOwnedVehicles();
      this.syncTrunks();
      this.syncDrops(this.data.interactables);
      this.syncHomeExteriors();
      this.ui.hideTitle();
      this.ui.setHudVisible(true);
      this.playerRig.group.visible = true;
      this.playing = true;
      this.lastFrame = performance.now();
    });
    this.engine.pointerLockWanted = true;
  }

  async startNewGame(appearance: Appearance, first: string, last: string, slot: string, seed?: number): Promise<void> {
    const s = ST.createInitialState(appearance, first, last, seed);
    s.flags.challengeSeed = typeof seed === 'number' ? seed : 0;
    ST.saveLocal(s, slot);
    if (this.driving) this.driving = null;
    await this.loadState(s);
    ST.pushLog(this.state, 'Booked into Blackridge Penitentiary. Life without parole.', 'info');
    this.ui.openConsequence({
      kicker: 'DAY 1 · 07:10 · BLACKRIDGE STATE PENITENTIARY',
      title: 'A life built on a lie.',
      html: `<p>The bus doors fold shut behind you and the engine pulls away. A guard checks a clipboard against your face, then a second guard leads you through two electric gates and into a concrete corridor.</p>
        <p>Your file says <strong>${this.escapeHtml(first)} ${this.escapeHtml(last)}</strong>. It says <strong>life without parole</strong>. No release date. No parole hearing. No reduction for good conduct. Nothing else worth knowing.</p>
        <p>By the time the bars close behind you, nobody has told you what happens next. Nobody is going to. The door behind you is the only way out that exists, and it is not going to open by itself.</p>
        <p><strong>First you escape Blackridge.</strong> Alder City lies beyond the wall, and you do not get to see it until you are out.</p>`,
      choices: [{ label: 'Take in your surroundings', primary: true, action: () => this.ui.closeModal() }],
    });
    this.saveAuto();
  }

  async returnToTitle(): Promise<void> {
    this.saveAuto();
    this.playing = false;
    if (this.chase) this.endChase('out');
    this.driving = null;
    await this.ui.showFade(() => {
      this.engine.exitLock();
      this.removeInteriorRoot();
      this.setMode('prison');
      this.playerRig.group.visible = false;
      this.ui.setHudVisible(false);
      this.ui.showTitle(!!ST.readLocalRaw('auto'));
      this.detection = 0; this.target = null;
    });
  }

  applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    FU.applyDisplaySettings(settings);
    SFX.setSfxVolume(settings.volume);
    this.engine.applyQuality(settings);
    ST.writeSettings(settings);
  }

  onModalClosed(): void {
    if (this.loot && !this.ui.isModalOpen()) { this.loot = null; this.saveAuto(); }
    if (this.playing) this.engine.pointerLockWanted = true;
  }

  // ── Input ────────────────────────────────────────────────────────────
  private onKey(e: KeyboardEvent): void {
    if (!this.playing || !this.ui) return;
    if (this.ui.isModalOpen()) {
      if (e.code === 'Escape') { this.ui.closeTopModal(); return; }
      if (this.loot) { this.onLootKey(e); return; }
      return;
    }
    switch (e.code) {
      case 'KeyE': void this.doInteract(); break;
      case 'KeyF': if (this.driving) this.exitVehicle(); else void this.tryEnterVehicle(); break;
      case 'KeyC': this.toggleCrouch(); break;
      case 'KeyB': this.openCraftingPanel(); break;
      case 'KeyI': this.ui.openInventory(); break;
      case 'KeyJ': this.ui.openIdentity(); break;
      case 'KeyK': this.ui.openFinances('bank'); break;
      case 'KeyM': this.ui.openMap(); break;
      case 'F3': this.toggleDebug(); break;
      case 'F9': void this.quickReload(); break;
      case 'Escape': this.ui.openPause(); break;
      default: {
        const b = this.settings;
        if (e.code === b.keyAttack) this.playerAttack();
        else if (e.code === b.keyDodge) this.playerDodge();
        else if (e.code === b.keyTakedown) this.playerTakedown();
        else if (e.code === b.keyFinish) this.playerFinish();
        break;
      }
    }
  }

  /** Left mouse = attack, right mouse (held) = guard. Only fires once the pointer is locked to the scene. */
  private onMouse(button: number, down: boolean): void {
    if (button === 2) { this.mouseBlock = down && this.playing && !this.driving && !this.ui.isModalOpen(); return; }
    if (button === 0 && down && this.playing && !this.driving && !this.ui.isModalOpen()) this.playerAttack();
  }

  /** Short label for a key binding, shown in the HUD and the settings panel. */
  private keyLabel(code: string): string {
    if (!code) return '?';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code === 'Space') return 'Space';
    if (code.startsWith('Arrow')) return code.slice(5);
    return code.replace(/^(Left|Right)/, '');
  }

  toggleCrouch(): void {
    if (this.driving || !this.playing) return;
    this.crouching = !this.crouching;
  }

  escapeHtml(s: string): string { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ── NPC population ───────────────────────────────────────────────────
  private buildPrisonNpcs(): void {
    let i = 0;
    for (const def of DATA.NPCS) {
      if (def.mode !== 'prison') continue;
      const rig = createHumanoid(def.appearance, def.outfit as HumanoidStyle, i * 17 + 5);
      rig.group.visible = false; rig.group.position.set(0, 0, 0);
      this.engine.scene.add(rig.group);
      const rt: NpcRuntime = {
        id: def.id, def, rig, x: 0, z: 0, yaw: 0, active: false, locKey: '', goalIdx: 0, path: [], pathIdx: 0, repathT: 0, waitT: 0,
        speed: def.isGuard ? 1.55 : 1.05, kind: 'prison', anchorX: 0, anchorZ: 0, wanderX: 0, wanderZ: 0, wanderT: 0, district: '', pose: 'stand', ambient: false,
      };
      this.prisonNpcs.push(rt); this.npcRigById.set(def.id, rt);
      i++;
    }
  }

  private buildCityNpcs(): void {
    const zones: Record<string, [number, number]> = { residential: [170, 52], downtown: [276, 0], commercial: [224, 52], industrial: [328, 52], rural: [224, 130] };
    const root = this.cityWorld.data.root;
    let i = 0;
    for (const def of DATA.NPCS) {
      if (def.mode !== 'city' || !def.street) continue;
      const rig = createHumanoid(def.appearance, def.outfit as HumanoidStyle, i * 23 + 9);
      const rng = SYS.rngFrom(def.id + ':anchor'); const [zx, zz] = zones[def.district ?? 'commercial'] ?? zones.commercial;
      const ax = zx + (rng() - 0.5) * 36, az = zz + (rng() - 0.5) * 28;
      const spot = this.cityWorld.data.nav.nearestFree(ax, az, 14);
      const rt: NpcRuntime = {
        id: def.id, def, rig, x: spot[0], z: spot[1], yaw: rng() * Math.PI * 2, active: true, locKey: '', goalIdx: 0, path: [], pathIdx: 0, repathT: 0.5,
        waitT: 0.5, speed: 1.05 + rng() * 0.35, kind: 'street', anchorX: spot[0], anchorZ: spot[1], wanderX: spot[0], wanderZ: spot[1], wanderT: 0, district: def.district ?? 'commercial', pose: 'stand', ambient: false,
      };
      rig.group.position.set(rt.x, 0, rt.z); rig.group.rotation.y = rt.yaw; root.add(rig.group);
      this.cityNpcs.push(rt); this.npcRigById.set(def.id, rt);
      i++;
    }
  }

  /** Extra city people with fixed activities: sitting on benches and bus stops, talking pairs, leaning, working. */
  private buildCityAmbient(): void {
    const root = this.cityWorld.data.root;
    const base = DATA.NPCS.filter((d) => d.mode === 'city' && d.street);
    if (!base.length) return;
    const spots: { x: number; z: number; yaw: number; pose: HumanoidPose }[] = [];
    // park and plaza benches (bench definitions in city.ts); a seated person faces away from the backrest
    const benches: [number, number, number][] = [[146, -15.6, Math.PI], [139.2, -26, Math.PI / 2], [146, -36.4, 0], [160.2, -22.8, -Math.PI / 2], [259.2, 69.5, Math.PI / 2]];
    for (const [bx, bz, rot] of benches) spots.push({ x: bx + Math.sin(rot) * 0.06, z: bz + Math.cos(rot) * 0.06, yaw: rot + Math.PI, pose: 'sit' });
    // bus stop benches (bench sits at local x -0.1, z 0.24 and faces -z)
    for (const s of DATA.BUS_STOPS) if (s.id === 'west_end' || s.id === 'southside') spots.push({ x: s.x - 0.1, z: s.z + 0.24, yaw: Math.PI, pose: 'sit' });
    // two people talking by the park entrance, facing each other
    spots.push({ x: 149.6, z: -9.4, yaw: -Math.PI / 2, pose: 'stand' }, { x: 150.7, z: -9.4, yaw: Math.PI / 2, pose: 'stand' });
    // someone leaning by the park arch and a worker at the fuel pumps
    spots.push({ x: 148.45, z: -8.15, yaw: 0.35, pose: 'lean' });
    // a worker checking the fuel pumps
    spots.push({ x: 342.3, z: -6.2, yaw: -Math.PI / 2, pose: 'work' });
    spots.forEach((sp, k) => {
      const def = base[k % base.length];
      const rig = createHumanoid(def.appearance, def.outfit as HumanoidStyle, 400 + k * 31);
      const rt: NpcRuntime = {
        id: 'amb_' + k, def, rig, x: sp.x, z: sp.z, yaw: sp.yaw, active: true, locKey: '', goalIdx: 0, path: [], pathIdx: 0, repathT: 0, waitT: 0,
        speed: 0, kind: 'street', anchorX: sp.x, anchorZ: sp.z, wanderX: sp.x, wanderZ: sp.z, wanderT: 0, district: '', pose: sp.pose, ambient: true,
      };
      rig.setPose(sp.pose);
      rig.group.position.set(rt.x, 0, rt.z); rig.group.rotation.y = rt.yaw; root.add(rig.group);
      this.cityNpcs.push(rt);
    });
  }

  /** Role-dressed people at key places: officers, federal agents, SWAT, paramedics, lawyers, gang members and more. */
  private buildRoleNpcs(): void {
    const root = this.cityWorld.data.root;
    const base = DATA.NPCS.find((d) => d.mode === 'city' && d.street);
    if (!base) return;
    const door = (id: string): { x: number; z: number } | null => {
      const it = this.cityWorld.data.interactables.find((i) => i.id === 'door_' + id);
      return it ? { x: it.pos.x, z: it.pos.z } : null;
    };
    const spots: { preset: string; x: number; z: number; yaw: number; pose: HumanoidPose }[] = [];
    const add = (preset: string, at: { x: number; z: number } | null, dx: number, dz: number, yaw: number, pose: HumanoidPose = 'stand'): void => {
      if (at) spots.push({ preset, x: at.x + dx, z: at.z + dz, yaw, pose });
    };
    const police = door('metro_police');
    add('police_patrol', police, -2.6, 1.4, Math.PI * 0.15);
    add('police_sergeant', police, 2.2, 1.8, -Math.PI * 0.2);
    add('swat_assaulter', police, 8.6, 2.6, Math.PI * 0.5, 'lean');
    add('fbi_tactical', police, 9.8, 3.4, -Math.PI * 0.4);
    add('fbi_suit', police, -4.4, 2.6, Math.PI * 0.9);
    const clinic = door('st_annes_clinic');
    add('staff_paramedic', clinic, -2.4, 1.6, Math.PI * 0.2);
    add('staff_nurse', clinic, 2.0, 1.8, -Math.PI * 0.3);
    const civic = door('civic_tower');
    add('fbi_suit_woman', civic, -2.8, 1.6, Math.PI * 0.1);
    add('legal_judge', civic, 2.6, 1.9, -Math.PI * 0.25);
    const bank = door('first_ledger');
    add('legal_lawyer', bank, -2.2, 1.5, Math.PI * 0.1);
    add('police_detective', bank, 2.4, 1.6, -Math.PI * 0.15);
    const hotel = door('grandview_hotel');
    add('civ_business_f', hotel, -2.6, 1.6, Math.PI * 0.12);
    add('civ_luxury', hotel, 2.2, 1.7, -Math.PI * 0.2);
    const rust = door('rustbelt_parts');
    add('gang_leader', rust, -2.6, 1.6, Math.PI * 0.2, 'lean');
    add('gang_runner', rust, 1.6, 2.0, Math.PI * 0.85);
    // homeless camp in Alder Park
    spots.push({ preset: 'homeless_man', x: 133.2, z: -31.6, yaw: Math.PI, pose: 'stand' });
    spots.forEach((sp, k) => {
      if (!presetById(sp.preset)) return;
      const rig = createPresetRig(sp.preset, 900 + k * 37);
      const spot = this.cityWorld.data.nav.nearestFree(sp.x, sp.z, 5);
      const rt: NpcRuntime = {
        id: 'role_' + k, def: base, rig, x: spot[0], z: spot[1], yaw: sp.yaw, active: true, locKey: '', goalIdx: 0, path: [], pathIdx: 0, repathT: 0, waitT: 0,
        speed: 0, kind: 'street', anchorX: spot[0], anchorZ: spot[1], wanderX: spot[0], wanderZ: spot[1], wanderT: 0, district: '', pose: sp.pose, ambient: true,
      };
      rig.setPose(sp.pose);
      rig.group.position.set(rt.x, 0, rt.z); rig.group.rotation.y = rt.yaw; root.add(rig.group);
      this.cityNpcs.push(rt);
    });
  }

  private buildTraffic(): void {
    const root = this.cityWorld.data.root;
    const roadXs = [120, 172, 224, 276, 328, 380]; const roadZs = [-156, -104, -52, 0, 52, 104, 156];
    const kinds: VehicleKind[] = ['sedan', 'van', 'pickup', 'taxi', 'sedan', 'sports'];
    const colors = ['#7a2e2a', '#d4d2cb', '#3f5b6d', '#d9a62e', '#4a4f57', '#b7b9b5', '#59624e', '#8e6a2b'];
    const rng = SYS.rngFrom('traffic:' + this.state.seed);
    for (let i = 0; i < 14; i++) {
      const kind = kinds[i % kinds.length]; const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
      const dir = rng() > 0.5 ? 1 : -1;
      const lane = axis === 'x' ? roadZs[(i >> 1) % roadZs.length] : roadXs[(i >> 1) % roadXs.length];
      const vm = createVehicleMesh(kind, colors[i % colors.length]);
      const pos = axis === 'x' ? 115 + rng() * 270 : -160 + rng() * 320;
      const off = axis === 'x' ? lane + dir * 2.6 : lane - dir * 2.6;
      const group = vm.group; group.position.set(axis === 'x' ? pos : off, 0, axis === 'x' ? off : pos);
      group.rotation.y = axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      root.add(group);
      this.traffic.push({ group, mesh: vm, axis, lane: off, pos, dir, speed: 6 + rng() * 4.5, kind });
    }
  }

  private updateTraffic(dt: number): void {
    if (this.worldMode !== 'city') return;
    this.trafficT += dt;
    if (this.trafficT > 0.4) {
      this.trafficT = 0;
      const dark = this.engine.lightsOn;
      for (const t of this.traffic) {
        t.mesh.beams.visible = false;
        t.mesh.headLamp.intensity = dark ? 3.5 : 0;
        t.mesh.headMat.emissiveIntensity = dark ? 1.7 : 0.75;
        t.mesh.tailMat.emissiveIntensity = dark ? 1.1 : 0.45;
      }
    }
    for (const t of this.traffic) {
      t.pos += t.dir * t.speed * dt;
      if (t.axis === 'x') { if (t.pos > 386) t.pos = 116; if (t.pos < 116) t.pos = 386; t.group.position.set(t.pos, 0, t.lane); }
      else { if (t.pos > 160) t.pos = -160; if (t.pos < -160) t.pos = 160; t.group.position.set(t.lane, 0, t.pos); }
      t.group.visible = Math.hypot(t.group.position.x - this.playerPos.x, t.group.position.z - this.playerPos.z) < 150;
    }
  }

  // ── Vehicles ─────────────────────────────────────────────────────────
  private buildCityVehicles(): void {
    const root = this.cityWorld.data.root;
    let i = 0;
    for (const sp of this.cityWorld.parkedSpots) {
      const mesh = createVehicleMesh(sp.kind, sp.color);
      mesh.group.position.set(sp.x, 0, sp.z); mesh.group.rotation.y = sp.yaw; root.add(mesh.group);
      this.cityVehicles.push({
        name: (sp.kind === 'sedan' ? 'Grey Sedan' : sp.kind === 'van' ? 'White Van' : sp.kind === 'pickup' ? 'Dented Pickup' : sp.kind === 'sports' ? 'Red Coupe' : 'Dark Motorcycle') + ' · ' + String.fromCharCode(65 + (i % 26)),
        kind: sp.kind, color: sp.color, x: sp.x, z: sp.z, yaw: sp.yaw, fuel: 55 + ((i * 13) % 40), damage: (i * 7) % 15, owned: false, stolen: false, mesh,
      });
      i++;
    }
    this.rebuildOwnedVehicles();
  }

  private rebuildOwnedVehicles(): void {
    const root = this.cityWorld.data.root;
    for (const inst of this.cityVehicles.filter((v) => v.owned)) root.remove(inst.mesh.group);
    this.cityVehicles = this.cityVehicles.filter((v) => !v.owned);
    for (const v of this.state.vehicles) {
      if (this.driving?.inst.ownedId === v.id) { this.cityVehicles.push(this.driving.inst); continue; }
      const mesh = createVehicleMesh(v.kind, v.color);
      mesh.group.position.set(v.x, 0, v.z); mesh.group.rotation.y = v.yaw; root.add(mesh.group);
      this.cityVehicles.push({ ownedId: v.id, name: v.name, kind: v.kind, color: v.color, x: v.x, z: v.z, yaw: v.yaw, fuel: v.fuel, damage: v.damage, owned: true, stolen: false, mesh });
    }
  }

  private nearestVehicle(maxDist: number): VehicleInst | null {
    if (this.worldMode !== 'city') return null;
    let best: VehicleInst | null = null; let bd = maxDist;
    for (const v of this.cityVehicles) {
      const d = Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  private async tryEnterVehicle(): Promise<void> {
    if (this.driving || this.worldMode !== 'city') return;
    const inst = this.nearestVehicle(3.2);
    if (!inst) return;
    if (inst.damage >= 99) { this.ui.toast('It is wrecked. It will not start.', 'bad'); return; }
    this.enterVehicle(inst);
  }

  private enterVehicle(inst: VehicleInst): void {
    this.driving = { inst, speed: 0 };
    inst.mesh.group.rotation.order = 'YXZ';
    inst.steerVis = 0; inst.pitchVis = 0; this.clearPuffs();
    this.playerRig.group.visible = false; this.camReady = false; this.target = null; this.crouching = false;
    this.playerRig.setPose('stand');
    this.yaw = inst.yaw; this.pitch = -0.28;
    if (!inst.owned && !inst.stolen) {
      inst.stolen = true;
      SYS.addCrime(this.state, { type: 'car_theft', label: 'Took a vehicle that did not belong to them', evidence: 0.2 + Math.random() * 0.12, witnesses: Math.random() < 0.55 ? 1 : 0, district: this.cityAreaName(inst.x, inst.z), heat: 9, investigation: 5 });
      ST.pushLog(this.state, 'Hot-wired a parked vehicle and pulled away.', 'crime');
      this.ui.toast('The engine catches. Someone may have seen you.', 'crime');
    } else this.ui.toast(inst.owned ? `You get into the ${inst.name}.` : `You get back into the ${inst.name}.`, 'info');
  }

  exitVehicle(): void {
    if (!this.driving) return;
    const inst = this.driving.inst;
    const [fx, fz] = fwd(inst.yaw);
    const rx = -fz, rz = fx;
    const tries: [number, number][] = [[rx * 2.2, rz * 2.2], [-rx * 2.2, -rz * 2.2], [-fx * 2.6, -fz * 2.6], [fx * 2.6, fz * 2.6]];
    let px = inst.x, pz = inst.z;
    for (const [ox, oz] of tries) {
      const tx = inst.x + ox, tz = inst.z + oz;
      if (!collides(this.data.colliders, tx, tz, 0.4)) {
        const r = resolveCircle(this.data.colliders, tx, tz, 0.36); px = r.x; pz = r.z; break;
      }
    }
    this.playerPos.set(px, 0, pz); this.yaw = inst.yaw; this.charYaw = inst.yaw; this.pitch = -0.2;
    this.driving = null; this.camReady = false;
    this.playerRig.group.visible = true;
    inst.mesh.group.rotation.set(0, inst.yaw, 0, 'YXZ');
    inst.mesh.beams.visible = false; inst.mesh.headLamp.intensity = 0;
    inst.mesh.headMat.emissiveIntensity = 0.8; inst.mesh.tailMat.emissiveIntensity = 0.45;
    for (const w of inst.mesh.frontWheels) w.rotation.y = 0;
    this.clearPuffs();
    if (inst.ownedId) {
      const v = this.state.vehicles.find((x) => x.id === inst.ownedId);
      if (v) { v.x = inst.x; v.z = inst.z; v.yaw = inst.yaw; v.fuel = Math.round(inst.fuel * 10) / 10; v.damage = Math.round(inst.damage * 10) / 10; }
    }
    this.saveAuto();
  }

  // ── Frame loop ───────────────────────────────────────────────────────
  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    if (!this.playing) {
      this.titleT += dt;
      const a = this.titleT * 0.075 + 0.7;
      const cam = this.engine.camera;
      cam.position.set(Math.cos(a) * 54 + 8, 23 + Math.sin(a * 0.7) * 3, Math.sin(a) * 54 + 4);
      cam.lookAt(0, 5, 0);
      this.engine.render(dt, this.state.time.minutes, this.state.time.weather, 1);
      return;
    }
    const modal = this.ui.isModalOpen();
    if (modal) this.mouseBlock = false;
    if (!modal) this.update(dt);
    else if (this.playerRig.group.visible) { this.applyLootPose(); this.playerRig.update(dt, 0); }
    this.engine.pointerLockWanted = !modal && !this.engine.isTouch;
    this.engine.render(dt, this.state.time.minutes, this.state.time.weather, this.worldMode === 'city' ? 1.15 : this.worldMode === 'tunnel' ? 1.25 : 1);
  }

  private update(dt: number): void {
    this.state.playTime += dt;
    this.applyLook();
    this.updateCinematic(dt);
    this.updateSearch(dt);
    if (this.driving) this.updateDriving(dt); else this.updatePlayer(dt);
    this.updateTraffic(dt);
    if (this.worldMode === 'prison') this.updatePrisonNpcs(dt);
    else if (this.worldMode === 'city') this.updateCityNpcs(dt);
    // Tower searchlights sweep slowly around the yard
    if (this.worldMode === 'prison') {
      const t = this.engine.time;
      for (let i = 0; i < this.prisonWorld.searchlights.length; i++) {
        const sl = this.prisonWorld.searchlights[i];
        sl.rotation.y = (sl.userData.baseYaw ?? 0) + Math.sin(t * 0.5 + i * 1.7) * 0.8;
      }
    }
    this.updateSurveillance(dt);
    this.updatePrisonExpansion();
    this.updateManhunt(dt);
    this.updateCameras(dt);
    this.updateCrime(dt);
    this.updateFollowups(dt);
    this.advanceTime(dt * TIME_RATE, { passive: true });
    this.updateCamera(dt);
    this.scanTarget(dt);
    this.checkDaySummary();
    this.updateHud(dt);
    if (this.worldMode === 'prison' && this.state.player.inPrison) {
      // guards ignore a disguised guard unless very close and acting suspiciously
      const sol = this.data.colliders.find((c) => c.id === 'solitary_door');
      if (sol) sol.enabled = this.isSolitary();
      if (!this.isSolitary() && this.state.player.prison.solitaryUntil > 0 && this.state.player.prison.solitaryUntil <= ST.absMinute(this.state)) {
        this.state.player.prison.solitaryUntil = -1;
        this.ui.toast('The cell door unlocks. Your time in the hole is over.', 'info');
      }
    }
    this.autoT += dt; if (this.autoT > 20) { this.autoT = 0; this.saveAuto(); }
  }

  private applyLook(): void {
    const l = this.engine.consumeLook();
    if (!l.dx && !l.dy) return;
    if (this.cinematic || this.search) return;
    const sens = this.settings.sensitivity;
    this.yaw -= l.dx * 0.0022 * sens;
    this.pitch = clamp(this.pitch - l.dy * 0.0019 * sens, -0.85, 0.4);
  }

  private updatePlayer(dt: number): void {
    const k = this.engine.keys; const needs = this.state.player.needs;
    let f = 0, s = 0;
    if (this.engine.isTouch) {
      f = this.engine.touchMove.y; s = this.engine.touchMove.x;
      if (Math.abs(f) < 0.14) f = 0; if (Math.abs(s) < 0.14) s = 0;
    } else {
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
    }
    if (this.cinematic || this.search) { f = 0; s = 0; }
    const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
    const [fx, fz] = fwd(this.yaw); const rx = -fz, rz = fx;
    const mx = fx * f + rx * s, mz = fz * f + rz * s;
    const mag = Math.hypot(mx, mz); const moving = mag > 0.06;
    const wantSprint = (k.has('ShiftLeft') || k.has('ShiftRight') || this.engine.touchSprint) && f > 0.2 && !this.crouching && needs.stamina > 4;
    const sprint = wantSprint && moving;
    let speed = this.worldMode === 'interior' ? 3.0 : this.worldMode === 'tunnel' ? 3.3 : 3.9;
    if (sprint) speed = 6.3 * (0.9 + Math.min(0.25, needs.fitness / 300));
    if (this.crouching) speed *= 0.5;
    if (this.worldMode === 'tunnel') speed *= 0.85;
    if (needs.health < 25) speed *= 0.68;
    if (sprint && moving) needs.stamina = clamp(needs.stamina - 13 * dt, 0, 100);
    else needs.stamina = clamp(needs.stamina + (this.cinematic ? 0 : this.playerBlocking || this.state.playTime < this.comboUntil ? 5 : 9) * dt, 0, 100);
    if (moving) {
      const nx = this.playerPos.x + mx * speed * dt, nz = this.playerPos.z + mz * speed * dt;
      const res = resolveCircle(this.data.colliders, nx, nz, 0.36);
      const b = this.data.bounds;
      this.playerPos.x = clamp(res.x, b.minX + 0.25, b.maxX - 0.25);
      this.playerPos.z = clamp(res.z, b.minZ + 0.25, b.maxZ - 0.25);
      this.charYaw = angleLerp(this.charYaw, Math.atan2(mx, mz), dt * 11);
    }
    this.moveSpeed = moving ? speed : 0;
    // Stealth: how far your footsteps carry, and moving gives away a hiding spot.
    this.noiseRadius = !moving ? 0 : sprint ? 9 : this.crouching ? 1.4 : 4.2;
    this.stealthSprint = sprint;
    if (this.hiddenAt && (moving || !this.state.player.inPrison || this.worldMode !== 'prison')) {
      this.hiddenAt = ''; if (moving) this.ui.toast('You step out of the hiding place.', 'info');
    }
    // In the tunnel the corridor is narrow: keep the player off the walls
    if (this.worldMode === 'tunnel') this.playerPos.x = clamp(this.playerPos.x, -16.15, -13.85);
    this.playerRig.group.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.group.rotation.y = this.charYaw;
    const absP = ST.absMinute(this.state);
    const wantBlock = k.has(this.settings.keyBlock) || k.has('KeyG') || this.touchBlock || this.mouseBlock;
    this.playerBlocking = !this.driving && !this.cinematic && !this.search && absP >= this.guardBreakUntil && wantBlock;
    if (this.playerBlocking) {
      if (!this.wasBlocking) this.perfectBlockAt = absP;
      needs.stamina = clamp(needs.stamina - 4 * dt, 0, 100);
      if (needs.stamina <= 0) { this.guardBreakUntil = absP + 1.4; this.ui.toast('Your arms drop. You are too tired to guard.', 'bad'); }
    }
    this.wasBlocking = this.playerBlocking;
    let pose: HumanoidPose = this.crouching ? 'crouch' : 'stand';
    if (this.cinematic) pose = this.cinematic.playerPose;
    else if (this.search) { const sn = this.state.expansion.crime.npcs[this.search.npcId]; pose = !sn || !sn.alive ? 'searchDead' : (sn.activity !== 'down' && (sn.boundUntil ?? 0) <= absP ? 'searchHigh' : 'searchLow'); }
    else if (absP < this.poseUntil && this.poseOverride) pose = this.poseOverride;
    else if (absP < this.playerAtkUntil) pose = this.playerAtkPose;
    else if (this.playerBlocking) pose = 'block';
    else if (absP < this.dodgeUntil) pose = 'dodgeP';
    this.playerRig.setPose(pose);
    this.playerRig.update(dt, this.moveSpeed);
  }

  private updateDriving(dt: number): void {
    const d = this.driving!; const inst = d.inst; const k = this.engine.keys;
    let accel = 0, steer = 0;
    if (this.engine.isTouch) {
      accel = Math.abs(this.engine.touchMove.y) > 0.14 ? this.engine.touchMove.y : 0;
      steer = Math.abs(this.engine.touchMove.x) > 0.14 ? -this.engine.touchMove.x : 0;
    } else {
      if (k.has('KeyW') || k.has('ArrowUp')) accel += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) accel -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) steer += 1;
      if (k.has('KeyD') || k.has('ArrowRight')) steer -= 1;
    }
    const def = DATA.VEHICLE_CATALOG.find((c) => c.kind === inst.kind);
    let maxSpeed = (def?.speed ?? 22) * 1.15 * (1 - inst.damage / 220);
    if (maxSpeed < 6) maxSpeed = 6;
    const hasFuel = inst.kind === 'bicycle' || inst.fuel > 0;
    const prevSpeed = d.speed;
    if (accel > 0) d.speed += (hasFuel ? 8.5 : 2.5) * accel * dt;
    else if (accel < 0) d.speed += (hasFuel ? 12 : 3) * accel * dt;
    d.speed -= d.speed * (accel === 0 ? 1.1 : 0.5) * dt;
    if (Math.abs(d.speed) < 0.04) d.speed = 0;
    d.speed = clamp(d.speed, -maxSpeed * 0.35, maxSpeed);
    if (steer) inst.yaw += steer * 1.9 * clamp(Math.abs(d.speed) / 8, 0, 1) * Math.sign(d.speed || 1) * dt;
    const [fx, fz] = fwd(inst.yaw);
    let nx = inst.x + fx * d.speed * dt, nz = inst.z + fz * d.speed * dt;
    const radius = inst.kind === 'bicycle' || inst.kind === 'motorcycle' ? 0.55 : 1.05;
    let crashed = false;
    const cols = this.data.colliders;
    if (collides(cols, nx, inst.z, radius, true)) { crashed = true; nx = inst.x; }
    if (collides(cols, nx, nz, radius, true)) { crashed = true; nz = inst.z; }
    if (nx < 57 || nx > 399 || nz < -169 || nz > 171) { crashed = true; nx = inst.x; nz = inst.z; }
    if (crashed) {
      if (Math.abs(d.speed) > 4.5) {
        inst.damage = clamp(inst.damage + Math.min(18, Math.abs(d.speed) * 0.7), 0, 100);
        if (Math.abs(d.speed) > 14) this.ui.toast('Metal grinds. Something bends.', 'bad');
      }
      d.speed *= -0.25;
    } else { inst.x = nx; inst.z = nz; }
    if (hasFuel && inst.kind !== 'bicycle') {
      const use = (def?.fuelUse ?? 0.02);
      inst.fuel = clamp(inst.fuel - (Math.abs(d.speed) * use * 0.42 + (Math.abs(d.speed) > 0.2 ? 0.012 : 0)) * dt, 0, 100);
      if (inst.fuel <= 0) { inst.fuel = 0; if (Math.abs(d.speed) > 0.5) this.ui.toast('The engine coughs and dies. Out of fuel.', 'bad'); }
      if (inst.fuel < 12 && inst.fuel > 0 && !inst.ownedId) { /* rental tanks are always low-ish */ }
    }
    // ── Motion feel: steering wheels, body roll and pitch ────────────────
    const speedFrac = clamp(Math.abs(d.speed) / Math.max(4, maxSpeed), 0, 1);
    inst.steerVis = (inst.steerVis ?? 0) + (steer - (inst.steerVis ?? 0)) * Math.min(1, dt * 8);
    const pitchTarget = clamp(((prevSpeed - d.speed) / Math.max(dt, 0.001)) * 0.0045, -0.05, 0.05) + (crashed ? -0.035 : 0);
    inst.pitchVis = (inst.pitchVis ?? 0) + (pitchTarget - (inst.pitchVis ?? 0)) * Math.min(1, dt * 7);
    const roll = clamp(-(inst.steerVis ?? 0) * speedFrac * 0.075 * Math.sign(d.speed || 1), -0.085, 0.085);
    inst.mesh.group.position.set(inst.x, 0, inst.z);
    inst.mesh.group.rotation.set(inst.pitchVis ?? 0, inst.yaw, roll, 'YXZ');
    for (const w of inst.mesh.wheels) w.rotation.x -= d.speed * dt * 1.4;
    const steerAngle = ((inst.kind === 'bicycle' || inst.kind === 'motorcycle') ? 0.34 : 0.42) * (inst.steerVis ?? 0);
    for (const w of inst.mesh.frontWheels) w.rotation.y = steerAngle;
    // ── Lights: headlight beams and brake lights ─────────────────────────
    const dark = this.engine.lightsOn;
    const beams = dark && hasFuel && inst.kind !== 'bicycle';
    inst.mesh.beams.visible = beams;
    inst.mesh.headLamp.intensity = beams ? 8 : 0;
    inst.mesh.headMat.emissiveIntensity = dark ? 2.0 : 0.8;
    const braking = accel < -0.1 && d.speed > 0.3;
    inst.mesh.tailMat.emissiveIntensity = braking ? 3.2 : dark ? 1.2 : 0.45;
    this.updatePuffs(dt, inst, accel);
    this.yaw = angleLerp(this.yaw, inst.yaw, dt * 2.2);
    this.playerPos.x = inst.x; this.playerPos.z = inst.z;
  }

  /** Exhaust and tyre dust puffs behind a moving vehicle (one Points draw call). */
  private updatePuffs(dt: number, inst: VehicleInst, accel: number): void {
    if (!this.puffPts) {
      this.puffGeo = new THREE.BufferGeometry();
      for (let i = 0; i < 60; i++) this.puffPos[i * 3 + 1] = -50;
      this.puffGeo.setAttribute('position', new THREE.BufferAttribute(this.puffPos, 3));
      this.puffGeo.setAttribute('color', new THREE.BufferAttribute(this.puffCol, 3));
      this.puffPts = new THREE.Points(this.puffGeo, new THREE.PointsMaterial({ size: 0.55, transparent: true, opacity: 0.34, depthWrite: false, vertexColors: true }));
      this.puffPts.frustumCulled = false;
      this.engine.scene.add(this.puffPts);
    }
    const speed = Math.abs(this.driving?.speed ?? 0);
    const [fx, fz] = fwd(inst.yaw); const rx = -fz, rz = fx;
    const dust = speed > 10;
    const exhaust = accel > 0.1 && speed > 0.3 && inst.kind !== 'bicycle' && inst.kind !== 'motorcycle';
    this.puffAccum += dt;
    if (this.puffAccum > 0.055 && (exhaust || dust)) {
      this.puffAccum = 0;
      const n = dust ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const i = this.puffHead; this.puffHead = (this.puffHead + 1) % 60;
        const side = Math.random() < 0.5 ? -1 : 1;
        const back = dust ? inst.mesh.size.halfL * 0.8 : inst.mesh.size.halfL + 0.08;
        this.puffPos[i * 3] = inst.x - fx * back + rx * side * (dust ? 0.75 : 0.3);
        this.puffPos[i * 3 + 1] = dust ? 0.12 : 0.3;
        this.puffPos[i * 3 + 2] = inst.z - fz * back + rz * side * (dust ? 0.75 : 0.3);
        this.puffVel[i * 3] = -fx * (dust ? 1.4 : 0.8) + (Math.random() - 0.5) * 0.5;
        this.puffVel[i * 3 + 1] = dust ? 0.5 + Math.random() * 0.4 : 0.7 + Math.random() * 0.3;
        this.puffVel[i * 3 + 2] = -fz * (dust ? 1.4 : 0.8) + (Math.random() - 0.5) * 0.5;
        this.puffCol[i * 3] = dust ? 0.72 : 0.62; this.puffCol[i * 3 + 1] = dust ? 0.66 : 0.62; this.puffCol[i * 3 + 2] = dust ? 0.54 : 0.64;
        this.puffLife[i] = dust ? 0.5 : 0.42;
      }
    }
    for (let i = 0; i < 60; i++) {
      if (this.puffLife[i] <= 0) continue;
      this.puffLife[i] -= dt;
      if (this.puffLife[i] <= 0) { this.puffPos[i * 3 + 1] = -50; continue; }
      this.puffPos[i * 3] += this.puffVel[i * 3] * dt; this.puffPos[i * 3 + 1] += this.puffVel[i * 3 + 1] * dt; this.puffPos[i * 3 + 2] += this.puffVel[i * 3 + 2] * dt;
      this.puffVel[i * 3] *= 0.96; this.puffVel[i * 3 + 2] *= 0.96;
    }
    (this.puffGeo!.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.puffGeo!.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  private clearPuffs(): void {
    for (let i = 0; i < 60; i++) { this.puffLife[i] = 0; this.puffPos[i * 3 + 1] = -50; }
    if (this.puffGeo) (this.puffGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const cam = this.engine.camera;
    let tx = this.playerPos.x, tz = this.playerPos.z, ty = 1.55, dist = this.camDist, pitch = this.pitch;
    if (this.cinematic) {
      // Staged camera for a takedown or finishing move: closes in on the pair, lower, higher or pushed in.
      const rt = this.npcRigById.get(this.cinematic.targetId);
      if (rt) { tx = (this.playerPos.x + rt.x) / 2; tz = (this.playerPos.z + rt.z) / 2; }
      const mode = this.cinematic.cam;
      ty = mode === 'low' ? 0.95 : mode === 'high' ? 2.35 : 1.35;
      dist = this.camDist * (mode === 'push' ? 0.52 : mode === 'side' ? 0.78 : 0.66);
      pitch = clamp(this.pitch - (mode === 'low' ? 0.24 : mode === 'high' ? -0.12 : 0.06), -0.85, 0.4);
    } else if (this.search) {
      // Search camera: pull in over the shoulder and drop toward the hands.
      const rt = this.npcRigById.get(this.search.npcId); const sn = this.state.expansion.crime.npcs[this.search.npcId];
      const dead = !sn || !sn.alive; const low = dead || sn.activity === 'down';
      if (rt) { tx = (this.playerPos.x + rt.x) / 2; tz = (this.playerPos.z + rt.z) / 2; }
      ty = dead ? 0.6 : low ? 0.74 : 1.25; dist = this.camDist * (dead ? 0.54 : 0.6); pitch = clamp(this.pitch - (low ? 0.2 : 0.08), -0.85, 0.4);
    } else if (this.driving) {
      tx = this.driving.inst.x; tz = this.driving.inst.z; ty = 1.45;
      dist = 6.6 + Math.min(1.4, Math.abs(this.driving.speed) * 0.05); pitch = clamp(this.pitch - 0.06, -0.75, 0.25);
    } else if (this.crouching) ty = 1.1;
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const lx = Math.sin(this.yaw) * cosP, ly = sinP, lz = Math.cos(this.yaw) * cosP;
    const t = raycast2D(this.data.colliders, tx, tz, tx - lx * dist, tz - lz * dist, 0.28, true);
    if (t < 1) dist = Math.max(1.0, dist * t - 0.12);
    if (!this.driving) this.playerRig.group.visible = dist > 1.3;
    const dx = tx - lx * dist, dz = tz - lz * dist, dy = Math.max(0.42, ty - ly * dist);
    if (!this.camReady) { this.camPos.set(dx, dy, dz); this.camReady = true; }
    else { const k = 1 - Math.exp(-dt * 14); this.camPos.x += (dx - this.camPos.x) * k; this.camPos.y += (dy - this.camPos.y) * k; this.camPos.z += (dz - this.camPos.z) * k; }
    cam.position.copy(this.camPos); cam.lookAt(tx, ty + 0.12, tz);
    this.engine.setFocus(tx, tz);
  }

  // ── Time, needs, day rollover ────────────────────────────────────────
  private advanceTime(minutes: number, opts: { passive?: boolean } = {}): void {
    if (minutes <= 0) return;
    if (opts.passive) this.applyPassiveNeeds(minutes);
    let remaining = minutes; let guard = 0;
    while (guard++ < 40) {
      const left = 1440 - this.state.time.minutes;
      if (remaining < left) { this.state.time.minutes += remaining; remaining = 0; break; }
      remaining -= left; this.state.time.minutes = 0; this.onNewDay();
    }
    this.state.time.minutes = clamp(this.state.time.minutes, 0, 1439.99);
    if (this.state.expansion?.crime?.riot?.active) this.simRiotUpTo(ST.absMinute(this.state));
    if (ST.absMinute(this.state) >= this.state.time.nextWeatherChange) this.rollWeather();
  }

  private applyPassiveNeeds(mins: number): void {
    const n = this.state.player.needs; const p = this.state.player;
    n.hunger = clamp(n.hunger - 0.07 * mins, 0, 100);
    n.thirst = clamp(n.thirst - 0.088 * mins, 0, 100);
    n.sleep = clamp(n.sleep - 0.05 * mins, 0, 100);
    n.hygiene = clamp(n.hygiene - 0.038 * mins, 0, 100);
    n.stress = clamp(n.stress + (0.011 + (p.inPrison ? 0.006 : 0)) * mins, 0, 100);
    // Health does not depend on hunger, thirst or sleep. These needs still tick, but they no longer hurt or heal health.
    if (n.stress < 95 && n.health < 100) n.health = clamp(n.health + 0.028 * mins, 0, 100);
    if (n.stress >= 95 && !this.isInvincible()) n.health = clamp(n.health - 0.04 * mins, 0, 100);
    if (n.health <= 0 && !this.collapsing && !this.isInvincible()) void this.collapse();
  }

  private rollWeather(): void {
    const table: WeatherKind[] = ['clear', 'clear', 'clear', 'cloudy', 'cloudy', 'rain', 'rain', 'fog', 'storm', 'snow', 'snow'];
    const next = table[Math.floor(Math.random() * table.length)];
    const prev = this.state.time.weather;
    this.state.time.weather = next;
    this.state.time.nextWeatherChange = ST.absMinute(this.state) + 110 + Math.floor(Math.random() * 230);
    if (prev !== next && this.playing) {
      const text = next === 'rain' ? 'Rain begins to fall.' : next === 'storm' ? 'Thunder rolls across the sky.' : next === 'fog' ? 'Fog settles over the streets.' : next === 'snow' ? 'Snow begins to fall over Alder City.' : next === 'cloudy' ? 'Clouds gather overhead.' : 'The sky clears.';
      this.ui.toast(text, 'info');
    }
  }

  private onNewDay(): void {
    const s = this.state; s.time.day++; s.stats.daysSurvived++;
    const day = s.time.day; const notes: { text: string; kind: 'info' | 'good' | 'bad' | 'money' }[] = [];
    // Offline business settlement through yesterday.
    if (s.businesses.length) {
      const results = SYS.settleBusinesses(s, day - 1);
      const agg = new Map<string, { name: string; net: number; stockout: boolean; closed: boolean; days: number; lossDays: number }>();
      for (const r of results) {
        const a = agg.get(r.bizId) ?? { name: r.name, net: 0, stockout: false, closed: false, days: 0, lossDays: 0 };
        a.net += r.net; a.stockout = a.stockout || r.stockout; a.closed = a.closed || !!r.closed; a.days++; a.lossDays = Math.max(a.lossDays, r.lossDays ?? 0); agg.set(r.bizId, a);
      }
      for (const a of agg.values()) {
        notes.push({ text: `${a.name}: trading net ${a.net >= 0 ? '+' : '-'}$${Math.abs(Math.round(a.net))}${a.days > 1 ? ' over ' + a.days + ' days' : ''}`, kind: a.net >= 0 ? 'money' : 'bad' });
        if (a.stockout) notes.push({ text: `${a.name} ran out of stock and turned customers away.`, kind: 'bad' });
        if (a.closed) notes.push({ text: `${a.name} could not cover its bills for ${SYS.BIZ_LOSS_GRACE_DAYS} days and closed.`, kind: 'bad' });
        else if (a.lossDays > 0) notes.push({ text: `${a.name} is in the red (losing day ${a.lossDays} of ${SYS.BIZ_LOSS_GRACE_DAYS}). Put capital in before it closes.`, kind: 'bad' });
      }
    }
    // Sentence clock: the sentence is life. Days served are recorded, and nothing else happens.
    const p = s.player; const pr = p.prison;
    if (p.inPrison && !p.escaped) {
      pr.servedDays++;
      // Commissary goods kept in the cell ease the stress of the block.
      const comfort = CM.comfortOf(pr.goods);
      if (comfort > 0) {
        const before = p.needs.stress; p.needs.stress = clamp(p.needs.stress - CM.comfortRelief(comfort), 0, 100);
        const cut = Math.round((before - p.needs.stress) * 10) / 10;
        if (cut >= 0.5) notes.push({ text: `Your things in the cell make the block easier to take. Stress -${cut.toFixed(1)}.`, kind: 'good' });
      }
    }
    // Rent falls due every seven days from the day the place was rented (the first week is paid up front).
    for (const prop of [...s.properties]) {
      if (prop.weeklyCost <= 0) continue;
      const due = day - prop.sinceDay;
      if (due <= 0 || due % 7 !== 0) continue;
      if (this.spend(prop.weeklyCost, false)) notes.push({ text: `Rent paid for ${prop.name}: -$${Math.round(prop.weeklyCost)}`, kind: 'money' });
      else {
        prop.missedPayments++;
        if (prop.missedPayments >= 2) {
          s.properties = s.properties.filter((x) => x.id !== prop.id);
          this.syncHomeExteriors();
          notes.push({ text: `Evicted from ${prop.name} after missed payments.`, kind: 'bad' });
        } else notes.push({ text: `Missed rent at ${prop.name}. One more missed week and you lose it.`, kind: 'bad' });
      }
    }
    // Interest, taxes and the city's own weekly clock.
    while (day - s.lastRentDay >= 7) {
      s.lastRentDay += 7;
      if (p.debt > 0) p.debt = Math.round(p.debt * 1.015 * 100) / 100;
    }
    while (day - s.lastTaxDay >= 7) {
      s.lastTaxDay += 7;
      const base = Math.max(8, Math.round((p.cash + p.bank) * 0.006 + s.properties.length * 6 + s.businesses.length * 12));
      const tax = base + Math.round(s.taxesAccrued);
      if (this.spend(tax, false)) { s.taxesAccrued = 0; notes.push({ text: `City tax paid: -$${tax}`, kind: 'money' }); }
      else { s.taxesAccrued = tax; notes.push({ text: `City tax of $${tax} could not be paid and is carried over.`, kind: 'bad' }); }
      if (p.debt <= SYS.creditLimit(s) * 0.25 && p.bank > 200) p.credit = Math.min(850, p.credit + 2);
      else if (p.debt > SYS.creditLimit(s)) p.credit = Math.max(300, p.credit - 4);
    }
    // Rival crews shift the mood of the street.
    if (p.escaped && day % 5 === 0) {
      s.turf.rivalPressure = clamp(s.turf.rivalPressure + Math.round((Math.random() - 0.35) * 18), 0, 100);
      if (s.turf.rivalPressure > 58) {
        const district = DATA.DISTRICTS_TURF[Math.floor(Math.random() * DATA.DISTRICTS_TURF.length)];
        const cur = s.turf[district];
        const others = DATA.TURF_FACTIONS.filter((f) => f !== cur && f !== 'Neutral');
        const next = Math.random() < 0.3 ? 'Neutral' : others[Math.floor(Math.random() * others.length)];
        if (next !== cur) { s.turf[district] = next; notes.push({ text: `Word on the street: ${next} ${next === 'Neutral' ? 'have pulled back from' : 'are moving in on'} ${district}.`, kind: 'info' }); }
        s.turf.rivalPressure = Math.max(20, s.turf.rivalPressure - 28);
      }
      s.turf.lastEventDay = day;
    }
    // Expansion: crew takings, member events, and rented property income.
    const crew = s.expansion.crew;
    if (crew.founded) {
      const crewPos = this.playerCityPos();
      const evs = CREW.tickCrew(crew, { day, abs: day * 1440 + 6 * 60, heat: s.records.heat, investigation: s.records.investigation, seed: s.seed, district: this.manhuntDistrict(crewPos.x, crewPos.z) }, p.cash + p.bank);
      for (const ev of evs) {
        if (ev.amount) {
          if (ev.amount > 0) p.cash += Math.round(ev.amount);
          else this.spend(Math.min(Math.round(-ev.amount), Math.floor(p.cash + p.bank)), true);
        }
        const bad = ev.kind === 'arrest' || ev.kind === 'betrayal' || ev.kind === 'quit' || ev.kind === 'pressure' || (ev.amount ?? 0) < 0;
        notes.push({ text: ev.text + (ev.amount ? ` (${ev.amount > 0 ? '+' : '-'}$${Math.abs(Math.round(ev.amount))})` : ''), kind: bad ? 'bad' : ev.kind === 'income' ? 'money' : 'info' });
      }
    }
    if (s.properties.some((prop) => prop.tenant)) {
      if (typeof s.flags.estateSettledDay !== 'number') s.flags.estateSettledDay = day;
      const est = CAR.settleEstate(s, day, s.flags.estateSettledDay);
      if (est.events.length) {
        if (est.income > 0) p.bank += est.income;
        s.flags.estateSettledDay = day;
        for (const text of est.events) notes.push({ text, kind: 'money' });
      }
    }
    // Security camera network: guards replace a damaged prison camera, and the player's own systems log the day.
    const fixedCam = CAM.repairPrisonCameras(s.expansion.cameras, day, s.seed);
    if (fixedCam) { notes.push({ text: `Maintenance replaced a damaged camera: ${fixedCam}.`, kind: 'info' }); this.applyCameraVisuals(); }
    for (const [key, sec] of Object.entries(s.expansion.cameras.owned)) {
      if (!sec.recording) continue;
      const activeCams = sec.cameras.filter((c) => c.status === 'active');
      if (!activeCams.length) continue;
      const owner = key.startsWith('biz:') ? s.businesses.find((b) => 'biz:' + b.id === key) : s.properties.find((x) => 'prop:' + x.id === key);
      if (!owner) continue;
      const r = SYS.rngFrom(`${s.seed}:owncam:${key}:${day}`);
      const cam = activeCams[Math.floor(r() * activeCams.length) % activeCams.length];
      const hh = String(Math.floor(6 + r() * 17)).padStart(2, '0'); const mm = String(Math.floor(r() * 60)).padStart(2, '0');
      const staff = 'employees' in owner ? owner.employees : [];
      const lines = staff.length
        ? [`${staff[0].name} checked the monitor at opening. All cameras recording.`, `Counter camera logged a customer at ${hh}:${mm}. No incident.`]
        : [`Entrance camera logged a visitor at ${hh}:${mm}. Nothing taken.`, `Door camera logged a delivery at ${hh}:${mm}.`];
      const at = day * 1440 + parseInt(hh, 10) * 60;
      for (const text of lines) sec.events.unshift({ abs: at, cameraId: cam.id, text });
      sec.events = sec.events.filter((e) => day - Math.floor(e.abs / 1440) <= sec.storageDays).slice(0, 24);
    }
    // Town standing: an expensive house and a good job make you known. That can cool heat or feed it.
    const town = HD.standingInfo(s);
    if (Math.abs(town.heat) >= 0.05) {
      const beforeHeat = Math.round(s.records.heat);
      s.records.heat = clamp(Math.round((s.records.heat + town.heat) * 10) / 10, 0, 100);
      if (Math.abs(town.heat) >= 0.3) notes.push({ text: town.heatText, kind: town.heat > 0 ? 'bad' : 'good' });
      if (Math.round(s.records.heat) !== beforeHeat) ST.pushLog(s, `Town standing (${town.label}): heat ${town.heat > 0 ? '+' : ''}${town.heat} → ${Math.round(s.records.heat)}.`, town.heat > 0 ? 'bad' : 'good');
    }
    // Prison faction: the crew looks after its own each morning.
    const fac = p.inPrison && !p.escaped ? ADD.currentFaction(s) : undefined;
    if (fac) {
      const gift = fac.gift.find((id) => !!DATA.ITEM_DEFS[id]);
      if (gift) { ST.addItem(p.inventory, gift, 1); notes.push({ text: `${fac.name}: a ${DATA.ITEM_DEFS[gift].name.toLowerCase()} is left by your bunk.`, kind: 'good' }); }
      p.needs.stress = clamp(p.needs.stress - fac.calm, 0, 100);
      s.expansion.crime.prisonRep = clamp(s.expansion.crime.prisonRep + 1, -100, 100);
      notes.push({ text: `${fac.name} has your back on the block. Stress -${fac.calm}.`, kind: 'good' });
    }
    // Day summary: kept for the summary screen that shows when the new day starts.
    s.flags.pendingSummary = { day, notes: notes.map((n) => ({ text: n.text, kind: n.kind })), cash: Math.round(p.cash), bank: Math.round(p.bank), heat: Math.round(s.records.heat) };
    for (const nt of notes) { ST.pushLog(s, nt.text, nt.kind === 'bad' ? 'bad' : nt.kind === 'good' ? 'good' : nt.kind === 'money' ? 'money' : 'info'); if (this.ui) this.ui.toast(nt.text, nt.kind); }
    // Crime world daily tick: poster awareness, fading memories, healing, market drift, missing persons.
    CR.dailyTick(s.expansion.crime, s, this.crimeCtx());
    if (p.inPrison && !p.escaped) RIOT.addTension(s.expansion.crime, this.riotCtx(), 1 + s.player.prison.alert * 2.5, 'Another tense day on the block');
    ST.pushLog(s, `Day ${day} begins.`, 'info');
    if (this.playing) this.saveAuto();
  }

  private spend(amount: number, preferCash = true, allowPartial = false): boolean {
    const p = this.state.player; if (amount <= 0) return true;
    if (p.cash + p.bank < amount) {
      if (!allowPartial) return false;
      const all = p.cash + p.bank; p.cash = 0; p.bank = 0; void all; return false;
    }
    if (preferCash) {
      const fromCash = Math.min(p.cash, amount); p.cash -= fromCash; p.bank -= (amount - fromCash);
    } else {
      const fromBank = Math.min(p.bank, amount); p.bank -= fromBank; p.cash -= (amount - fromBank);
    }
    return true;
  }
  private canAfford(amount: number): boolean { return this.state.player.cash + this.state.player.bank >= amount; }

  private async collapse(): Promise<void> {
    if (this.isInvincible()) { this.state.player.needs.health = Math.max(this.state.player.needs.health, 1); return; }
    if (this.collapsing) return; this.collapsing = true;
    const inPrison = this.state.player.inPrison;
    if (this.ui.isModalOpen()) this.ui.closeModal();
    await this.ui.showFade(() => {
      const n = this.state.player.needs; const p = this.state.player;
      this.driving = null; this.playerBlocking = false; this.touchBlock = false;
      for (const cn of Object.values(this.state.expansion.crime.npcs)) if (cn.activity !== 'down' && cn.activity !== 'dead') cn.activity = 'calm';
      n.health = 42; n.sleep = Math.max(n.sleep, 55); n.hunger = Math.max(n.hunger, 25); n.thirst = Math.max(n.thirst, 25); n.hygiene = 30; n.stress = Math.max(10, n.stress - 15);
      if (inPrison) {
        this.state.player.prison.solitaryUntil = -1;
        this.playerPos.set(-2, 0, 28); this.yaw = Math.PI; this.charYaw = Math.PI;
        this.state.player.mode = 'prison'; this.setMode('prison'); this.applyWorldFlags();
        ST.pushLog(this.state, 'Collapsed in the block. Woke up in the medical wing.', 'bad');
      } else {
        const b = DATA.BUILDING_BY_ID['st_annes_clinic'];
        this.removeInteriorRoot();
        this.playerPos.set(b.x + b.w / 2 + 3, 0, b.z); this.yaw = -Math.PI / 2; this.charYaw = -Math.PI / 2;
        this.state.player.mode = 'city'; this.setMode('city');
        if (this.canAfford(60)) this.spend(60, true);
        ST.pushLog(this.state, 'Collapsed in the street. Woke up in St. Anne\'s Clinic, $60 lighter.', 'bad');
      }
      this.camReady = false; this.crouching = false; this.playerRig.group.visible = true;
      this.advanceTime(210);
    });
    this.collapsing = false;
    this.ui.toast(inPrison ? 'You wake on a cot in the medical wing.' : 'You wake in a clinic bed. A bill for $60 sits on the table.', 'bad');
    this.saveAuto();
  }

  private resetPrisonEscapeFlags(): void {
    const pr = this.state.player.prison;
    pr.hatchOpen = false; pr.fenceCut = false; pr.serviceGateOpen = false; pr.uniformStolen = false; pr.tunnelDiscovered = false;
    pr.alert = 0.25; pr.solitaryUntil = -1;
    this.state.flags.gateBribed = false;
    this.applyWorldFlags();
  }

  // ── NPC simulation ───────────────────────────────────────────────────
  private updatePrisonNpcs(dt: number): void {
    const minutes = this.state.time.minutes; const nav = this.prisonWorld.prison.nav;
    for (const rt of this.prisonNpcs) {
      const def = rt.def;
      let loc = 'off';
      if (def.schedule) for (const e of def.schedule) if (minutes >= e.from && minutes < e.to) { loc = e.loc; break; }
      if (loc === 'off') { rt.active = false; rt.rig.group.visible = false; rt.path = []; rt.pathIdx = 0; rt.locKey = ''; continue; }
      rt.active = true; rt.rig.group.visible = true;
      if (this.prisonNpcOverride(rt, dt, nav)) continue;
      const isGuard = !!def.isGuard;
      if (rt.locKey !== loc) { rt.locKey = loc; rt.goalIdx = 0; rt.path = []; rt.pathIdx = 0; rt.waitT = 0; rt.repathT = 0; }
      let gx = 0, gz = 0;
      if (isGuard) {
        if (def.guardRoute && def.guardRoute.length) { const wp = DATA.PRISON_WAYPOINTS[def.guardRoute[rt.goalIdx % def.guardRoute.length]]; gx = wp[0]; gz = wp[1]; }
        else if (def.id === 'guard_reyes') { gx = 47.6; gz = 0.3; }
        else { gx = 0; gz = -15; }
        // A search pulls every guard on patrol toward the searched area.
        const search = def.id === 'guard_reyes' ? null : PAI.guardSearchGoal(this.state.expansion.prisonAi, ST.absMinute(this.state));
        if (search) {
          const sx = search.x + ((SYS.hashStr(def.id) % 7) - 3) * 0.9, sz = search.z + ((SYS.hashStr(def.id + 'z') % 7) - 3) * 0.9;
          const free = nav.nearestFree(sx, sz, 4); gx = free[0]; gz = free[1];
        }
      } else {
        const spots = loc === 'cell' ? DATA.PRISON_SPOTS.corridor : (DATA.PRISON_SPOTS[loc] ?? DATA.PRISON_SPOTS.corridor);
        const idx = SYS.hashStr(def.id + ':' + loc) % spots.length; gx = spots[idx][0]; gz = spots[idx][1];
      }
      if (rt.x === 0 && rt.z === 0) {
        const free = nav.nearestFree(gx, gz, 4); rt.x = free[0]; rt.z = free[1]; rt.path = []; rt.pathIdx = 0; rt.waitT = 0.4; rt.repathT = 0.9;
      }
      if (def.id === 'guard_reyes') {
        rt.yaw = angleLerp(rt.yaw, -Math.PI / 2, dt * 4);
        rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.y = rt.yaw; rt.rig.setPose('stand'); rt.rig.update(dt, 0);
        continue;
      }
      let moved = 0;
      if (rt.waitT > 0) {
        rt.waitT -= dt;
        if (rt.waitT <= 0) { if (isGuard && def.guardRoute) rt.goalIdx = (rt.goalIdx + 1) % def.guardRoute.length; rt.repathT = 0; rt.path = []; rt.pathIdx = 0; }
      } else {
        rt.repathT -= dt;
        if ((rt.path.length === 0 || rt.pathIdx >= rt.path.length) && rt.repathT <= 0) {
          const dGoal = Math.hypot(rt.x - gx, rt.z - gz);
          const farFromPlayer = Math.hypot(rt.x - this.playerPos.x, rt.z - this.playerPos.z) > 26;
          if (dGoal > 0.6) {
            if (dGoal > 30 && farFromPlayer) { const free = nav.nearestFree(gx, gz, 4); rt.x = free[0]; rt.z = free[1]; }
            rt.path = nav.findPath(rt.x, rt.z, gx, gz, true); rt.pathIdx = 0;
          } else rt.path = [[gx, gz]];
          rt.repathT = 2.2;
        }
        if (rt.path.length && rt.pathIdx < rt.path.length) {
          const wp = rt.path[rt.pathIdx]; const dx = wp[0] - rt.x, dz = wp[1] - rt.z; const dist = Math.hypot(dx, dz);
          if (dist < 0.34) {
            rt.pathIdx++;
            if (rt.pathIdx >= rt.path.length) {
              rt.path = []; rt.pathIdx = 0;
              rt.waitT = isGuard ? 1.4 + (SYS.hashStr(def.id + ':' + this.state.time.day + ':' + rt.goalIdx) % 18) * 0.12 : 2.4 + (SYS.hashStr(def.id + ':' + loc + ':' + this.state.time.day) % 34) * 0.14;
            }
          } else {
            const step = Math.min(dist, rt.speed * dt);
            rt.x += (dx / dist) * step; rt.z += (dz / dist) * step;
            rt.yaw = angleLerp(rt.yaw, Math.atan2(dx, dz), dt * 7); moved = rt.speed;
          }
        }
      }
      rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.y = rt.yaw;
      rt.rig.setPose(!isGuard && rt.waitT > 0 && loc === 'cafeteria' ? 'work' : 'stand');
      rt.rig.update(dt, moved);
    }
  }

  private updateCityNpcs(dt: number): void {
    const nav = this.cityWorld.data.nav; const root = this.cityWorld.data.root;
    for (const rt of this.cityNpcs) {
      if (!rt.active) continue;
      const far = Math.hypot(rt.x - this.playerPos.x, rt.z - this.playerPos.z) > 95;
      rt.rig.group.visible = root.visible && !far;
      if (far) continue;
      if (this.cityNpcOverride(rt, dt, nav, root)) continue;
      if (rt.ambient) {
        rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.y = rt.yaw; rt.rig.setPose(rt.pose); rt.rig.update(dt, 0);
        continue;
      }
      let moved = 0;
      if (rt.waitT > 0) rt.waitT -= dt;
      else {
        rt.repathT -= dt;
        if (rt.repathT <= 0) {
          rt.repathT = 2.6 + Math.random() * 2.2;
          if (!rt.path.length || rt.pathIdx >= rt.path.length) {
            let tx = rt.anchorX, tz = rt.anchorZ;
            for (let tries = 0; tries < 7; tries++) {
              const a = Math.random() * Math.PI * 2, r = 7 + Math.random() * 22;
              tx = rt.anchorX + Math.cos(a) * r; tz = rt.anchorZ + Math.sin(a) * r;
              if (nav.inBounds(tx, tz) && !nav.isBlocked(tx, tz) && tx > 114 && tx < 396 && tz > -160 && tz < 160) break;
            }
            if (nav.inBounds(tx, tz) && !nav.isBlocked(tx, tz)) { rt.path = nav.findPath(rt.x, rt.z, tx, tz, true); rt.pathIdx = 0; rt.wanderT++; }
            else rt.path = [];
          }
        }
        if (rt.path.length && rt.pathIdx < rt.path.length) {
          const wp = rt.path[rt.pathIdx]; const dx = wp[0] - rt.x, dz = wp[1] - rt.z; const dist = Math.hypot(dx, dz);
          if (dist < 0.35) { rt.pathIdx++; if (rt.pathIdx >= rt.path.length) { rt.path = []; rt.waitT = 2.5 + Math.random() * 5; } }
          else { const step = Math.min(dist, rt.speed * dt); rt.x += (dx / dist) * step; rt.z += (dz / dist) * step; rt.yaw = angleLerp(rt.yaw, Math.atan2(dx, dz), dt * 6); moved = rt.speed; }
        }
      }
      rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.y = rt.yaw; rt.rig.update(dt, moved);
    }
    // Patrol officer approach
    const dana = this.npcRigById.get('dana');
    const danaState = CR.npcState(this.state.expansion.crime, 'dana');
    if (dana && dana.active && danaState.alive && danaState.activity === 'calm' && !this.driving && !this.ui.isModalOpen() && dana.rig.group.visible && !this.isInvisible()) {
      const dist = Math.hypot(dana.x - this.playerPos.x, dana.z - this.playerPos.z);
      const abs = ST.absMinute(this.state);
      if (dist < 2.7 && abs - this.state.records.lastEncounter > 240) void this.openPoliceEncounter('dana');
    }
  }

  // ── Prison surveillance & discipline ─────────────────────────────────
  isMealTime(): boolean { const m = this.state.time.minutes; return (m >= 420 && m <= 510) || (m >= 720 && m <= 810) || (m >= 1020 && m <= 1110); }

  private restrictedNotice(x: number, z: number): string | null {
    const inCellhouse = x > -24 && x < 19 && z > -28 && z < -2;
    if ((this.state.expansion.crime.riot.lockdownUntil ?? 0) > ST.absMinute(this.state) && !inCellhouse) return 'Out of your cell during a riot lockdown';
    if (ST.isLockdown(this.state)) return inCellhouse ? null : 'Out of your cell during lockdown';
    if (x > 43.5 && z > 5 && z < 43) return 'Somewhere you are not assigned near the loading dock';
    if (x > 24 && x < 44 && z > -47 && z < -33) return 'Inside the workshop without a work assignment';
    if (x > -25 && x < -8 && z > 22 && z < 43) return 'Inside the maintenance shed';
    if (x > -52 && x < -33 && z > 20) return 'Inside the solitary wing';
    if (x > -52 && x < -27 && z > -47 && z < -31) return 'Inside the administration block';
    if (x > 32 && x < 52 && z > -32 && z < -21 && !this.isMealTime()) return 'Behind the serving line in the kitchen';
    return null;
  }

  private updateSurveillance(dt: number): void {
    if (this.catchCooldown > 0) { this.catchCooldown -= dt; this.detection = 0; return; }
    if (this.isInvisible()) { this.detection = 0; return; }
    if (this.worldMode !== 'prison' || !this.state.player.inPrison || this.isSolitary()) { this.detection = Math.max(0, this.detection - dt * 0.5); return; }
    const p = this.state.player; const px = this.playerPos.x, pz = this.playerPos.z; const abs = ST.absMinute(this.state);
    const masked = p.outfit === 'guard';
    if (this.hiddenAt) { this.detection = Math.max(0, this.detection - dt * 0.6); this.guardIdT = 0; return; }
    const notice = this.restrictedNotice(px, pz);
    const blackout = abs < this.blackoutUntil;
    let seen = false; let closest = 99; let heard = false;
    for (const rt of this.prisonNpcs) {
      if (!rt.def.isGuard || !rt.active) continue;
      const dx = px - rt.x, dz = pz - rt.z; const d = Math.hypot(dx, dz); if (d > 17) continue;
      const [gx, gz] = fwd(rt.yaw); const dot = d > 0.01 ? (dx * gx + dz * gz) / d : 1;
      const facing = dot > (d < 3.4 ? -0.25 : 0.35) || d < 2.2;
      if (!facing) {
        // A guard facing away can still hear running feet nearby.
        if (this.noiseRadius > 0 && d < this.noiseRadius && raycast2D(this.data.colliders, rt.x, rt.z, px, pz, 0.05) >= 0.999) heard = true;
        continue;
      }
      const los = raycast2D(this.data.colliders, rt.x, rt.z, px, pz, 0.05) >= 0.999;
      if (los) { seen = true; if (d < closest) closest = d; }
    }
    // Disguise depth: a guard who studies the uniform for too long sees through it.
    if (masked) {
      if (seen && closest < 6.2) this.guardIdT += dt; else this.guardIdT = Math.max(0, this.guardIdT - dt * 0.5);
      if (this.guardIdT > 3.2) { this.guardIdT = 0; this.detection = 0; void this.caughtByGuard('A guard asks your name and the uniform does not answer'); return; }
    } else this.guardIdT = 0;
    let reason = '';
    const pr = p.prison;
    if (masked) {
      if (seen && closest < 4.4) reason = 'A guard takes a second look at your uniform';
      else if (seen && closest < 6.2 && (this.crouching || this.noiseRadius > 5 || p.inventory.some((i) => i.kind === 'contraband'))) reason = 'A guard watches the "officer" who does not act like one';
    }
    else if (notice && seen && (closest < 12.5 || this.detection > 0.12)) reason = notice;
    else if (pr.alert > 0.6 && seen) reason = 'The block is on alert';
    else if (p.inventory.some((i) => i.kind === 'contraband') && seen && closest < 5.5) reason = 'Carrying contraband in plain view';
    else if (this.noiseRadius > 0 && seen && closest < this.noiseRadius) reason = this.noiseRadius > 5 ? 'Running footsteps draw a guard\'s eye' : 'A guard hears you moving';
    if (reason) {
      const rate = clamp(1.15 - closest / 26, 0.25, 1.0) * (!masked && blackout ? 0.55 : 1) * (this.crouching ? 0.62 : 1);
      this.detection += dt * rate * 0.52;
      if (this.detection >= 1) { this.detection = 0; void this.caughtByGuard(reason); }
    } else if (heard) {
      // Sound alone: a guard with his back turned follows running feet nearby.
      this.detection += dt * 0.16;
      if (this.detection >= 1) { this.detection = 0; void this.caughtByGuard('A guard follows the sound of footsteps'); }
    } else this.detection = Math.max(0, this.detection - dt * 0.45);
    if (pr.alert > 0.25 && !seen) pr.alert = Math.max(0.25, pr.alert - dt * 0.002);
  }

  private async caughtByGuard(reason: string): Promise<void> {
    if (this.isInvisible()) return;
    if (this.catchCooldown > 0 || this.collapsing) return;
    this.catchCooldown = 6; this.detection = 0;
    const p = this.state.player; const pr = p.prison; const abs = ST.absMinute(this.state);
    pr.infractions++; pr.escapeAttempts++; pr.lastCaughtReason = reason; pr.alert = 1;
    pr.security = clamp(pr.security + 0.08, 0, 1);
    // A failed escape permanently reinforces the step that was being attempted.
    const fail = ESC.failEscapeAttempt(this.state.expansion.escape, abs);
    if (fail) { this.lastCatchFail = fail.text; ST.pushLog(this.state, fail.text, 'bad'); PAI.noteSuspicious(this.state.expansion.prisonAi, abs, 'Caught where they had no reason to be', 22); }
    else this.lastCatchFail = '';
    const hours = p.outfit === 'guard' ? 8 : 6;
    pr.solitaryUntil = abs + hours * 60;
    p.inventory = p.inventory.filter((it) => it.kind !== 'tool' && it.kind !== 'contraband');
    // A search finds every weapon a prisoner should not have.
    p.weapons = p.weapons.filter((w) => { const wd = WP.WEAPON_DEFS[w.id]; if (wd && (wd.prisonContraband || wd.illegal)) { ST.pushLog(this.state, `A guard bags your ${wd.name.toLowerCase()}.`, 'bad'); return false; } return true; });
    if (p.equippedWeapon && !p.weapons.some((w) => w.id === p.equippedWeapon)) { p.equippedWeapon = ''; WP.setHeldWeapon(this.playerRig, null); this.heldWeaponId = ''; }
    if (p.outfit === 'guard') { p.outfit = 'prison'; this.playerRig.setOutfit('prison'); }
    this.state.flags.gateBribed = false;
    ST.pushLog(this.state, `Caught: ${reason}. ${hours} hours in solitary.`, 'bad');
    await this.sendToSolitary(reason, hours);
  }

  private async sendToSolitary(reason: string, hours: number): Promise<void> {
    if (this.ui.isModalOpen()) this.ui.closeModal();
    await this.ui.showFade(() => {
      this.driving = null; this.removeInteriorRoot();
      const p = this.state.player;
      p.inPrison = true; p.outfit = 'prison'; p.mode = 'prison'; p.insideTunnel = false;
      this.playerRig.setOutfit('prison'); this.playerRig.group.visible = true;
      this.prisonWorld.hatch.lid.visible = !p.prison.hatchOpen;
      this.prisonWorld.serviceGate.mesh.visible = !p.prison.serviceGateOpen;
      this.prisonWorld.serviceGate.collider.enabled = !p.prison.serviceGateOpen;
      this.setMode('prison');
      const sol = this.data.colliders.find((c) => c.id === 'solitary_door'); if (sol) sol.enabled = true;
      this.playerPos.set(SOLITARY_SPAWN.x, 0, SOLITARY_SPAWN.z); this.yaw = Math.PI / 2; this.charYaw = Math.PI / 2; this.pitch = -0.2; this.camReady = false; this.crouching = false;
    });
    const pr = this.state.player.prison;
    pr.solitaryUntil = ST.absMinute(this.state) + hours * 60;
    this.ui.openConsequence({
      kicker: 'DISCIPLINARY REPORT', title: 'The hole.',
      html: `<p>${this.escapeHtml(reason)}. Hands pull you back from the wire and walk you across the yard between two officers who do not speak.</p>
        <p>The door closes on a concrete room with a steel cot. <strong>${hours} hours</strong> of solitary. Security has been tightened across the block. The tools and anything else you were carrying are gone. The sentence is still life. It only ends one way now.</p>
        ${this.lastCatchFail ? `<p><strong>${this.escapeHtml(this.lastCatchFail)}</strong></p>` : ''}
        <p>The cell door unlocks when the hours are up. You can wait it out on the cot.</p>`,
      choices: [{ label: 'Sit down on the cot', primary: true, action: () => this.ui.closeModal() }],
    });
    this.lastCatchFail = '';
    this.saveAuto();
  }

  // ── Targeting & HUD ──────────────────────────────────────────────────
  private scanTarget(_dt: number): void {
    if (this.driving) { this.target = null; return; }
    const px = this.playerPos.x, pz = this.playerPos.z; const [fx, fz] = fwd(this.yaw);
    let best: Target | null = null; let bestScore = 1e9;
    const consider = (t: Target, dist: number, dot: number, bias: number, radius: number): void => {
      if (dist > radius + 0.35) return;
      if (dist > 1.15 && dot < -0.12) return;
      const score = dist - dot * 0.9 + bias;
      if (score < bestScore) { bestScore = score; best = t; }
    };
    const cols = this.data.colliders;
    for (const it of this.data.interactables) {
      if (it.active && !it.active()) continue;
      const dx = it.pos.x - px, dz = it.pos.z - pz; const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      consider({ kind: 'static', id: it.id, label: it.label, action: () => it.action() }, dist, dot, 0, it.radius);
    }
    if (this.worldMode === 'tunnel' && pz > 34.8) {
      const dist = Math.hypot(px + 15, pz - 35.8);
      consider({ kind: 'tunnelBack', id: 'tunnel_back', label: 'Climb back up into the hatch', action: () => this.exitTunnelBack() }, dist, 1, -0.1, 2.2);
    }
    if (this.worldMode === 'prison') {
      for (const rt of this.prisonNpcs) {
        if (!rt.active || !rt.rig.group.visible) continue;
        const cn = CR.npcState(this.state.expansion.crime, rt.id);
        const dx = rt.x - px, dz = rt.z - pz; const dist = Math.hypot(dx, dz); if (dist > 2.9) continue;
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
        const los = raycast2D(cols, px, pz, rt.x, rt.z, 0.05) >= 0.999;
        if (!los && dist > 1.25) continue;
        if (this.searchable(cn)) consider({ kind: 'npc', id: rt.id, label: 'Search ' + rt.def.name, action: () => this.beginSearch(rt.id) }, dist, dot, -0.4, 2.6);
        else if (cn.alive && cn.activity !== 'down') consider({ kind: 'npc', id: rt.id, label: 'Talk to ' + rt.def.name, action: () => this.talkToNpc(rt.id) }, dist, dot, -0.25, 2.6);
      }
    } else if (this.worldMode === 'city') {
      for (const rt of this.cityNpcs) {
        if (!rt.active || !rt.rig.group.visible || rt.ambient) continue;
        const cn = CR.npcState(this.state.expansion.crime, rt.id);
        const dx = rt.x - px, dz = rt.z - pz; const dist = Math.hypot(dx, dz); if (dist > 3.0) continue;
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
        const los = raycast2D(cols, px, pz, rt.x, rt.z, 0.05) >= 0.999;
        if (!los && dist > 1.25) continue;
        if (this.searchable(cn)) consider({ kind: 'npc', id: rt.id, label: 'Search ' + rt.def.name, action: () => this.beginSearch(rt.id) }, dist, dot, -0.4, 2.7);
        else if (cn.alive && cn.activity !== 'down') consider({ kind: 'npc', id: rt.id, label: 'Talk to ' + rt.def.name, action: () => this.talkToNpc(rt.id) }, dist, dot, -0.25, 2.7);
      }
      for (const v of this.cityVehicles) {
        const dx = v.x - px, dz = v.z - pz; const dist = Math.hypot(dx, dz); if (dist > 3.4) continue;
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
        const inst = v;
        consider({ kind: 'vehicle', id: inst.name, label: (inst.owned ? 'Enter ' : 'Get into ') + inst.name, action: () => { if (inst.damage >= 99) { this.ui.toast('It is wrecked. It will not start.', 'bad'); return; } this.enterVehicle(inst); } }, dist, dot, -0.15, 3.0);
      }
    }
    this.target = best;
  }

  private prisonAreaName(x: number, z: number): string {
    if (this.isSolitary() || (x < -34 && z > 20)) return 'Solitary Confinement';
    if (x < -27 && z < -8) return z < -30 ? 'Administration' : 'Showers & Laundry';
    if (x > 24 && x < 52 && z > -32 && z < -5) return 'Cafeteria';
    if (x > 24 && x < 44 && z < -33) return 'Workshop';
    if (x > 24 && x < 44 && z > 6 && z < 42) return 'Yard';
    if (x > -27 && x < -14 && z > 5 && z < 20) return 'Commissary';
    if (x < -27 && z > 4 && z < 22) return 'Gym';
    if (x > -16 && x < 3 && z > 4 && z < 22) return 'Library';
    if (x > -6 && x < 13 && z > 22) return 'Medical Wing';
    if (x > -23 && x < -8 && z > 22) return 'Maintenance';
    if (x > 44 && x < 54 && z > 10 && z < 38) return 'Loading Dock';
    if (x > 43 && x < 54 && z > -5 && z < 6) return 'Checkpoint';
    if (x > -24 && x < 19 && z > -28 && z < -2) return 'Cell Block A';
    return 'Blackridge Penitentiary';
  }

  private cityAreaName(x: number, z: number): string {
    let best: BuildingDef | null = null; let bd = 999;
    for (const b of DATA.CITY_BUILDINGS) {
      const d = Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(z - b.z) - b.d / 2);
      if (d < bd) { bd = d; best = b; }
    }
    if (best && bd < 2.0) return best.name;
    if (best && bd < 11) { const zoneLabel = best.zone[0].toUpperCase() + best.zone.slice(1); return best.district.toLowerCase() === best.zone ? best.district : `${best.district} · ${zoneLabel}`; }
    if (x < 118) return 'Prison Road';
    const near = DATA.BUS_STOPS.find((s) => Math.hypot(s.x - x, s.z - z) < 5);
    if (near) return near.name;
    if (z > 150) return 'County Line';
    return 'Alder City Streets';
  }

  private currentLocation(): string {
    if (this.worldMode === 'prison') return this.prisonAreaName(this.playerPos.x, this.playerPos.z);
    if (this.worldMode === 'tunnel') return 'Service Tunnel';
    if (this.worldMode === 'interior' && this.interior) { const b = DATA.BUILDING_BY_ID[this.interior.buildingId]; return b ? b.name : 'Interior'; }
    return this.driving ? this.cityAreaName(this.driving.inst.x, this.driving.inst.z) : this.cityAreaName(this.playerPos.x, this.playerPos.z);
  }

  private updateHud(dt: number): void {
    this.hudT += dt; if (this.hudT < 0.08) return; this.hudT = 0;
    const s = this.state;
    let prompt: string | null = null; let promptKey = 'E';
    if (this.driving) { prompt = this.engine.isTouch ? null : 'Leave ' + this.driving.inst.name; promptKey = 'F'; }
    else if (this.target) prompt = this.target.label;
    let confinement: string | null = null;
    if (this.isSolitary()) {
      const remain = Math.max(0, s.player.prison.solitaryUntil - ST.absMinute(s));
      const h = Math.floor(remain / 60); const m = Math.floor(remain % 60);
      confinement = `SOLITARY CONFINEMENT — ${h}h ${String(m).padStart(2, '0')}m REMAINING`;
    } else if (this.worldMode === 'prison' && s.player.inPrison && s.expansion.crime.riot.active) {
      const r = s.expansion.crime.riot;
      confinement = `RIOT — LEVEL ${r.level} · ${RIOT.LEVEL_NAMES[r.level].toUpperCase()}${r.lockdownUntil > ST.absMinute(s) ? ' · LOCKDOWN' : ''}`;
    } else if (this.worldMode === 'prison' && s.player.inPrison && s.expansion.crime.riot.lockdownUntil > ST.absMinute(s)) {
      const remain = Math.ceil(s.expansion.crime.riot.lockdownUntil - ST.absMinute(s));
      confinement = `RIOT LOCKDOWN — ${Math.floor(remain / 60)}h ${String(remain % 60).padStart(2, '0')}m`;
    }
    // Weapon line: what is in your hand, how much life is left in it, rounds, and worn protection.
    const eqd = WP.weaponDef(s.player.equippedWeapon); const eqi = eqd.id === 'fists' ? null : s.player.weapons.find((w) => w.id === eqd.id);
    let weaponTag: string | null = null;
    if (eqd.id !== 'fists' && eqi) weaponTag = `${eqd.name} ${eqi.durability}/${eqd.maxDurability}${eqd.ammoUse ? ` · ${s.player.ammo} rds` : ''}`;
    const ad = s.player.armor ? WP.WEAPON_DEFS[s.player.armor.id] : null;
    if (ad) weaponTag = (weaponTag ? weaponTag + ' · ' : '') + `${ad.name} ${s.player.armor!.durability}`;
    // Context hint: what the combat keys do right now.
    if (this.worldMode === 'city' || this.worldMode === 'prison') {
      const near = this.findStrikeTarget(2.4, false);
      if (near) {
        const nn = CR.npcState(s.expansion.crime, near.id);
        if (nn.alive && (nn.activity === 'down' || nn.activity === 'surrender')) weaponTag = (weaponTag ? weaponTag + ' · ' : '') + `Finish [${this.keyLabel(this.settings.keyFinish)}]`;
        else if (nn.alive && eqd.id === 'fists') weaponTag = (weaponTag ? weaponTag + ' · ' : '') + `Takedown [${this.keyLabel(this.settings.keyTakedown)}]`;
      }
    }
    const absNow = ST.absMinute(s);
    const lockdownNow = s.player.inPrison && (s.expansion.prisonAi.lockdownUntil > absNow || !!s.expansion.prisonAi.search);
    const tier = FU.alarmTier(s.player.prison.alert, lockdownNow, this.worldMode === 'prison' ? this.detection : 0);
    const alarm = s.player.inPrison && (this.worldMode === 'prison' || this.worldMode === 'tunnel') ? { tier, label: FU.ALARM_LABELS[tier] as string } : null;
    const extra: HudExtra = {
      location: this.currentLocation(), prompt, promptKey, promptSub: '', detection: this.worldMode === 'prison' ? this.detection : 0,
      wanted: s.records.wanted, fps: this.engine.fps, alarm,
      driving: this.driving ? { name: this.driving.inst.name, speed: Math.abs(this.driving.speed) * 2.237, fuel: this.driving.inst.fuel, damage: this.driving.inst.damage } : null,
      confinement, weaponTag, search: this.target?.kind === 'npc' && this.searchable(s.expansion.crime.npcs[this.target.id]),
      chase: !!this.chase,
      cheatTags: this.cheatTags(),
      stealth: this.worldMode === 'prison' && s.player.inPrison ? { hidden: !!this.hiddenAt, noise: this.noiseRadius, crouching: this.crouching, sprint: this.stealthSprint, masked: s.player.outfit === 'guard' } : null,
    };
    this.ui.updateHUD(s, extra);
  }

  async doInteract(): Promise<void> {
    if (!this.playing || !this.ui || this.ui.isModalOpen()) return;
    if (this.driving) { this.exitVehicle(); return; }
    const t = this.target; if (!t) return;
    await t.action();
  }

  // ── World action router ──────────────────────────────────────────────
  private async onWorldAction(name: string, data?: string): Promise<void> {
    if (this.ui.isModalOpen() || !this.playing) return;
    switch (name) {
      // Prison
      case 'sleep': this.openSleep(); break;
      case 'toilet': this.useToilet(false); break;
      case 'shower': this.useShower(false); break;
      case 'uniform_rack': this.takeUniform(); break;
      case 'laundry_cart': this.flavor('Laundry cart', 'Warm linen', '<p>The cart is heaped with clean sheets and towels, still warm from the dryers. Underneath, a canvas laundry bag lies folded. Nothing in it belongs to you.</p>'); break;
      case 'visitor_phone': this.useVisitorPhone(); break;
      case 'warden_desk': this.inspectWardenDesk(); break;
      case 'case_files': this.inspectCaseFiles(); break;
      case 'take_tool': this.takePrisonTool(data ?? ''); break;
      case 'work': this.prisonWork(data ?? ''); break;
      case 'prison_meal': this.prisonMeal(); break;
      case 'commissary': this.openCommissary(); break;
      case 'duty_roster': this.inspectRoster(); break;
      case 'front_gate': this.frontGate(); break;
      case 'basketball': this.playBasketball(); break;
      case 'workout': this.workout(false); break;
      case 'punching_bag': this.workout(true); break;
      case 'bleachers': this.restAwhile('bleachers', 20); break;
      case 'laundry_truck': this.flavor('Laundry truck', 'Blackridge Laundry', '<p>The truck bed is stacked with strapped canvas bags. The driver sits in the cab with the engine running, watching the yard gate in his mirror. He does not look at you.</p>'); break;
      case 'service_gate': await this.serviceGateAction(); break;
      case 'read': this.readBooks(); break;
      case 'medical_cot': this.medicalCot(); break;
      case 'medicine_cabinet': this.medicineCabinet(); break;
      case 'breaker': this.breakerAction(); break;
      case 'hatch': await this.hatchAction(); break;
      case 'serve_time': this.serveTime(); break;
      case 'hide_spot': this.toggleHideSpot(data ?? ''); break;
      case 'tunnel_exit': this.tunnelExitAction(); break;
      // City exterior
      case 'enter_building': await this.enterBuildingAction(data ?? ''); break;
      case 'generic_door': this.genericDoor(data ?? ''); break;
      case 'rest_bench': this.restAwhile('bench', 20); break;
      case 'bus_stop': this.ui.openTransit(); break;
      case 'fuel_pump': this.fuelPump(); break;
      // Interiors
      case 'exit_interior': await this.exitInterior(); break;
      case 'storage': this.openStorageKey(data ?? ''); break;
      case 'container': this.openContainer(data ?? ''); break;
      case 'talk_npc': this.talkToNpc(data ?? ''); break;
      case 'work_city': this.workCity(data ?? ''); break;
      case 'sleep_home': this.openSleep(); break;
      case 'fridge': this.fridgeSnack(); break;
      case 'home_catalog': this.openFurnitureCatalog(false); break;
      case 'safehouse_upgrade': this.openSafehousePanel(data ?? ''); break;
      case 'home_design': this.openHomeDesign(data ?? ''); break;
      case 'shower_home': this.useShower(true); break;
      case 'restaurant_buy': this.restaurantOrder(); break;
      case 'clothing_shop': this.openClothingShop(); break;
      case 'garage_service': this.openGarageService(); break;
      case 'vehicle_shop': this.openVehicleShop(); break;
      case 'bank_terminal': this.ui.openFinances('bank'); break;
      case 'clinic_heal': this.clinicHeal(); break;
      case 'business_computer': this.ui.openBusinessComputer(data ?? ''); break;
      case 'shop_buy': this.openStoreShop(data ?? ''); break;
      case 'furniture_show_catalog': this.openFurnitureCatalog(true); break;
      case 'bar_drink': this.openBar(); break;
      case 'rent_room': this.rentRoom(data ?? ''); break;
      case 'transit_menu': this.ui.openTransit(); break;
      case 'pawn_shop': this.openPawnShop(); break;
      case 'police_records': this.policeRecords(); break;
      case 'case_board': this.policeBoard(); break;
      case 'police_desk': this.policeDesk(); break;
      case 'police_holding': this.policeHolding(); break;
      // Security cameras
      case 'security_monitor': this.ui.openSecurityMonitor(data ?? ''); break;
      case 'camera_tamper': this.tamperCamera(data ?? ''); break;
      // Stash houses
      case 'stash_shop': this.openStashShop(data ?? ''); break;
      default: break;
    }
  }

  private flavor(kicker: string, title: string, html: string, logText?: string): void {
    if (logText) { ST.pushLog(this.state, logText, 'info'); }
    this.ui.openChoiceModal({ kicker, title, html, choices: [{ label: 'Step away', action: () => this.ui.closeModal() }] });
  }

  // ── Prison actions ───────────────────────────────────────────────────
  private anyGuardSpots(range: number): boolean {
    if (this.isInvisible()) return false;
    const px = this.playerPos.x, pz = this.playerPos.z;
    for (const rt of this.prisonNpcs) {
      if (!rt.def.isGuard || !rt.active) continue;
      const dx = px - rt.x, dz = pz - rt.z; const d = Math.hypot(dx, dz); if (d > range) continue;
      const [gx, gz] = fwd(rt.yaw); const dot = d > 0.01 ? (dx * gx + dz * gz) / d : 1;
      if (dot < 0.05 && d > 3) continue;
      if (raycast2D(this.data.colliders, rt.x, rt.z, px, pz, 0.05) >= 0.999) return true;
    }
    return false;
  }

  private openSleep(): void {
    if (this.inUnownedHome()) { this.ui.toast('The bed belongs to the people who live here. You need a place of your own.', 'info'); return; }
    const inCell = this.state.player.inPrison;
    const html = inCell ? '<p>The bunk is thin, the blanket is rough, and the corridor light never quite goes out. Sleep passes the hours and settles the noise in your head.</p>' : '<p>Your own bed. The door locks from the inside. Sleep passes the hours and takes the edge off the day.</p>';
    this.ui.openChoiceModal({
      kicker: inCell ? 'Bunk' : 'Bed', title: 'Sleep', html,
      choices: [
        { label: 'Sleep for 8 hours', desc: 'Wake rested. Time passes and the day turns over.', primary: true, action: () => { this.ui.closeModal(); this.doSleep(8); } },
        { label: 'Sleep for 4 hours', desc: 'A shorter rest.', action: () => { this.ui.closeModal(); this.doSleep(4); } },
        { label: 'Stay awake', action: () => this.ui.closeModal() },
      ],
    });
  }

  private doSleep(hours: number): void {
    const n = this.state.player.needs;
    // A safehouse upgrade makes sleep go further: more rest, more stress gone, and a night off the street cools police heat.
    const home = this.currentHomeProp(); const safe = FU.safehouseTier(home);
    n.sleep = clamp(n.sleep + hours * 12 * (1 + FU.safehouseSleepBonus(safe)), 0, 100);
    n.stress = clamp(n.stress - hours * 3.2 * (1 + (safe >= 1 ? 0.2 : 0)), 0, 100);
    n.health = clamp(n.health + hours * 1.3, 0, 100);
    n.hunger = clamp(n.hunger - hours * 2.1, 0, 100);
    n.thirst = clamp(n.thirst - hours * 2.6, 0, 100);
    n.hygiene = clamp(n.hygiene - hours * 0.8, 0, 100);
    this.state.player.lastSleptDay = this.state.time.day;
    this.advanceTime(hours * 60);
    ST.pushLog(this.state, `Slept for ${hours} hours.`, 'info');
    this.ui.toast(`You slept for ${hours} hours.`, 'good');
    if (safe > 0) {
      const relief = Math.round(FU.safehouseHeatRelief(safe) * Math.min(1, hours / 8) * 10) / 10;
      const before = this.state.records.heat;
      this.state.records.heat = clamp(before - relief, 0, 100);
      if (this.state.records.heat < before) {
        ST.pushLog(this.state, `Rested behind the safehouse door: heat -${Math.round((before - this.state.records.heat) * 10) / 10}.`, 'good');
        this.ui.toast(`A night in ${home?.name ?? 'your safehouse'} takes the edge off. Heat down a little.`, 'good');
      }
    }
    this.saveAuto();
  }

  private useToilet(home: boolean): void {
    this.advanceTime(4); this.state.player.needs.hygiene = clamp(this.state.player.needs.hygiene + 4, 0, 100); this.state.player.needs.stress = clamp(this.state.player.needs.stress - 1, 0, 100);
    this.ui.toast(home ? 'You feel a little better.' : 'A few minutes of privacy behind a steel door.', 'info');
  }

  private useShower(home: boolean): void {
    if (home && this.inUnownedHome()) { this.ui.toast('The bathroom belongs to the people who live here.', 'info'); return; }
    const n = this.state.player.needs; if (n.hygiene >= 97) { this.ui.toast('You are already clean.', 'info'); return; }
    const mins = home ? 15 : 12; this.advanceTime(mins); n.hygiene = 100; n.stress = clamp(n.stress - (home ? 6 : 4), 0, 100);
    ST.pushLog(this.state, home ? 'Took a hot shower at home.' : 'Showered under the cold prison heads.', 'info');
    this.ui.toast('Clean, at least for now.', 'good');
  }

  private takeUniform(): void {
    const p = this.state.player; const pr = p.prison;
    if (p.outfit === 'guard') { this.ui.toast('You are already wearing a uniform.', 'info'); return; }
    if (pr.uniformStolen) { this.ui.toast('There is a gap on the rack where one uniform used to hang.', 'info'); return; }
    this.ui.openChoiceModal({
      kicker: 'Uniform rack', title: 'Clean guard uniforms',
      html: '<p>Three navy uniforms hang from a rail at the end of the laundry, each sealed in clear plastic. A guard shirt with three gold stripes and a badge. Nobody is counting them today. They will count them at inspection.</p>',
      choices: [
        { label: 'Take one and change quickly', desc: 'About 8 minutes, alone behind the washers.', primary: true, action: () => {
          this.ui.closeModal();
          if (pr.uniformStolen) return;
          pr.uniformStolen = true; p.outfit = 'guard'; this.playerRig.setOutfit('guard');
          this.advanceTime(8); ST.pushLog(this.state, 'Took a guard uniform from the laundry rack and put it on.', 'crime');
          this.ui.toast('The uniform fits well enough. Keep your nerve.', 'crime'); this.saveAuto();
        } },
        { label: 'Leave it on the rack', action: () => this.ui.closeModal() },
      ],
    });
  }

  private useVisitorPhone(): void {
    const s = this.state; const abs = ST.absMinute(s);
    if (s.flags.phoneDay === s.time.day) { this.ui.toast('The handset clicks dead. Try again tomorrow.', 'info'); return; }
    s.flags.phoneDay = s.time.day; this.advanceTime(12); s.player.needs.stress = clamp(s.player.needs.stress - 7, 0, 100);
    ST.pushLog(s, 'Held the visitor phone to your ear. It rang until it went to nothing.', 'info');
    this.ui.openChoiceModal({ kicker: 'Visitor phone', title: 'A voice on the line', html: '<p>For half a minute there is a voice you almost recognize, and then a click. The handset hums in your hand. For the rest of the afternoon the block feels a little quieter.</p>', choices: [{ label: 'Hang up', action: () => this.ui.closeModal() }] });
  }

  private inspectRoster(): void {
    this.advanceTime(3);
    this.ui.openChoiceModal({
      kicker: 'Checkpoint wall', title: 'Duty roster',
      html: '<p>A clipboard hangs beside the checkpoint door. Shifts run in two blocks: day and night. The front gate is logged open only for staff rotation at <strong>14:00</strong> and <strong>22:00</strong>, when the day and night officers change posts.</p><p>At the bottom, in red pen: <em>Gate open only during shift change. No exceptions.</em></p>',
      choices: [{ label: 'Step away', action: () => this.ui.closeModal() }],
    });
  }

  private inspectWardenDesk(): void {
    const p = this.state.player; const pr = p.prison;
    this.ui.openChoiceModal({
      kicker: 'Administration', title: 'The warden\'s desk',
      html: `<p>The chair is empty. A neat stack of incident reports sits in the tray, each one stamped and initialled. One report has your cell number at the top.</p><p><strong>Sentence on the books:</strong> life without parole · served ${pr.servedDays} days<br><strong>Release date:</strong> none<br><strong>Security level:</strong> ${Math.round(pr.security * 100)}% · <strong>Alert:</strong> ${pr.alert > 0.7 ? 'block on alert' : pr.alert > 0.4 ? 'tense' : 'routine'}<br><strong>Incidents on file:</strong> ${pr.infractions}</p><p>There is no parole sheet, no reduction form, no date to circle on a calendar. Every incident on that sheet is another guard, another camera, another round. The only way out of Blackridge is the one you make yourself.</p>`,
      choices: [{ label: 'Step away', action: () => { this.advanceTime(2); this.ui.closeModal(); } }],
    });
  }

  private inspectCaseFiles(): void {
    const s = this.state; const p = s.player; const pr = p.prison;
    this.ui.openChoiceModal({
      kicker: 'Administration', title: 'Case files',
      html: `<p>Your file is near the front. A photograph from intake, a list of dates, and a line at the bottom: <strong>${this.escapeHtml(p.intakeFirst)} ${this.escapeHtml(p.intakeLast)} · life without parole · served ${pr.servedDays} days · no release date</strong>.</p><p>${pr.lastCaughtReason ? `<em>Most recent disciplinary note:</em> ${this.escapeHtml(pr.lastCaughtReason)}.` : '<em>Most recent disciplinary note:</em> none.'}</p><p>On top of the cabinet sits the incident log for the whole block. More incidents means more fences, more cameras, more guards.</p>`,
      choices: [{ label: 'Close the drawer', action: () => { this.advanceTime(3); this.ui.closeModal(); } }],
    });
  }

  private takePrisonTool(tool: string): void {
    const p = this.state.player; const def = DATA.ITEM_DEFS[tool];
    if (!def) return;
    if (ST.countItem(p.inventory, tool) > 0) { this.ui.toast('You already have one of those tucked away.', 'info'); return; }
    if (this.anyGuardSpots(15)) { void this.caughtByGuard('Caught taking a tool from the workshop rack'); return; }
    ST.addItem(p.inventory, tool, 1); this.advanceTime(4);
    p.prison.alert = clamp(p.prison.alert + 0.12, 0, 1); p.prison.security = clamp(p.prison.security + 0.01, 0, 1);
    ST.pushLog(this.state, `Took the ${def.name.toLowerCase()} from the workshop rack.`, 'crime');
    this.ui.toast(`The ${def.name.toLowerCase()} disappears inside your clothes.`, 'crime');
  }

  private prisonWork(kind: string): void {
    if (this.state.expansion.crime.riot.active && this.state.expansion.crime.riot.level >= 3) { this.ui.toast('The wing is locked down. No work details while the riot is on.', 'bad'); return; }
    const info = PRISON_WORK[kind]; if (!info) return;
    this.advanceTime(info.mins);
    const n = this.state.player.needs;
    n.hunger = clamp(n.hunger - 14, 0, 100); n.thirst = clamp(n.thirst - 16, 0, 100); n.sleep = clamp(n.sleep - 8, 0, 100);
    n.hygiene = clamp(n.hygiene - 10, 0, 100); n.stress = clamp(n.stress + 2, 0, 100); n.stamina = clamp(n.stamina - 12, 0, 100);
    this.state.player.cash += info.pay; this.state.player.jobTitle = info.name; this.state.stats.shiftsWorked++;
    ST.pushLog(this.state, `Worked ${info.name} for two hours: +$${info.pay}.`, 'money');
    this.ui.toast(`Shift done. $${info.pay} added to your account.`, 'money');
  }

  private prisonMeal(): void {
    if (!this.isMealTime()) { this.flavor('Serving counter', 'Shutters down', '<p>The serving shutters are down and the dining hall is empty. A chalkboard by the kitchen door lists the meal hours in worn yellow chalk: breakfast, lunch, dinner.</p>'); return; }
    this.advanceTime(18);
    const n = this.state.player.needs; n.hunger = clamp(n.hunger + 42, 0, 100); n.thirst = clamp(n.thirst + 14, 0, 100); n.stress = clamp(n.stress - 3, 0, 100); this.state.stats.mealsEaten++;
    ST.pushLog(this.state, 'Ate a meal in the cafeteria.', 'good');
    this.ui.toast('A tray of food, eaten quickly at a steel table.', 'good');
  }

  private playBasketball(): void {
    this.advanceTime(30);
    const n = this.state.player.needs; n.fitness = clamp(n.fitness + 0.35, 0, 100); n.stress = clamp(n.stress - 6, 0, 100); n.hunger = clamp(n.hunger - 7, 0, 100); n.thirst = clamp(n.thirst - 9, 0, 100); n.hygiene = clamp(n.hygiene - 8, 0, 100); n.stamina = clamp(n.stamina - 18, 0, 100);
    ST.pushLog(this.state, 'Played basketball in the yard until the ball went flat.', 'info');
    this.ui.toast('It felt good to sweat for a reason. Fitness improved.', 'good');
  }

  private workout(bag: boolean): void {
    const mins = bag ? 18 : 35; this.advanceTime(mins);
    const n = this.state.player.needs;
    n.fitness = clamp(n.fitness + (bag ? 0.2 : 0.6), 0, 100); n.stress = clamp(n.stress - (bag ? 8 : 6), 0, 100);
    n.stamina = clamp(n.stamina - (bag ? 12 : 22), 0, 100); n.hygiene = clamp(n.hygiene - (bag ? 6 : 13), 0, 100);
    n.hunger = clamp(n.hunger - (bag ? 3 : 7), 0, 100); n.thirst = clamp(n.thirst - (bag ? 4 : 9), 0, 100);
    if (!bag) n.health = clamp(n.health + 1, 0, 100);
    ST.pushLog(this.state, bag ? 'Worked the punching bag until your knuckles ached.' : 'Trained with the weights.', 'info');
    this.ui.toast(bag ? 'The noise in your chest goes quiet for a minute.' : 'Fitness improved.', 'good');
  }

  private restAwhile(label: string, mins: number): void {
    this.advanceTime(mins);
    const n = this.state.player.needs; n.stress = clamp(n.stress - 5, 0, 100); n.stamina = clamp(n.stamina + 22, 0, 100); n.sleep = clamp(n.sleep + 3, 0, 100);
    this.ui.toast(label === 'bench' ? 'You sit on the bench and watch the city go by.' : 'You rest for a while.', 'info');
  }

  private readBooks(): void {
    this.advanceTime(28);
    const n = this.state.player.needs; n.stress = clamp(n.stress - 8, 0, 100); n.sleep = clamp(n.sleep + 3, 0, 100);
    this.state.flags.reads = (this.state.flags.reads || 0) + 1;
    ST.pushLog(this.state, 'Spent a while reading in the library.', 'info');
    this.ui.toast('For half an hour the walls were somewhere else.', 'good');
  }

  private medicalCot(): void {
    this.advanceTime(50);
    const n = this.state.player.needs; n.health = clamp(n.health + 38, 0, 100); n.stress = clamp(n.stress - 8, 0, 100);
    ST.pushLog(this.state, 'Let the medical wing patch you up.', 'good');
    this.ui.toast('Clean bandages, a paper cup of water, and a cot that does not shake.', 'good');
  }

  private medicineCabinet(): void {
    const s = this.state;
    if (s.flags.medDay === s.time.day) { this.ui.toast('The cabinet has been counted for today.', 'info'); return; }
    if (this.anyGuardSpots(13)) { void this.caughtByGuard('Caught going through the medicine cabinet'); return; }
    s.flags.medDay = s.time.day; ST.addItem(s.player.inventory, 'bandage', 1); this.advanceTime(3); s.player.prison.alert = clamp(s.player.prison.alert + 0.05, 0, 1);
    ST.pushLog(s, 'Took a roll of bandages from the medicine cabinet.', 'crime');
    this.ui.toast('A roll of bandages goes into your pocket.', 'crime');
  }

  private breakerAction(): void {
    const abs = ST.absMinute(this.state);
    const dark = abs < this.blackoutUntil;
    this.ui.openChoiceModal({
      kicker: 'Breaker panel', title: 'A labelled switch',
      html: dark ? '<p>The panel is warm under your hand. Every light in the east wing is already off. The guards are still finding their torches.</p>' : '<p>A grey steel box hums on the maintenance wall. One breaker is labelled with tape: <strong>EAST WING / ISOLATED CELLS</strong>. Beside it, a smaller switch marked <strong>YARD LIGHTS</strong>.</p><p>Pull a breaker and lights die across the east side. Guards will be busy with torches and radios for a while. They will also want to know who did it.</p>',
      choices: dark ? [{ label: 'Step away', action: () => this.ui.closeModal() }] : [
        { label: 'Pull the east wing breaker', desc: 'About 6 minutes. ~30 minutes of darkness.', primary: true, action: () => {
          this.ui.closeModal();
          if (this.anyGuardSpots(13)) { void this.caughtByGuard('Caught tampering with the breaker panel'); return; }
          this.advanceTime(6); this.blackoutUntil = ST.absMinute(this.state) + 34; this.state.player.prison.alert = clamp(this.state.player.prison.alert + 0.15, 0, 1);
          ST.pushLog(this.state, 'Pulled the east wing breaker. The lights went out.', 'crime');
          this.ui.toast('The lights across the east wing gutter and go dark. Somewhere a radio crackles.', 'crime');
        } },
        { label: 'Leave it alone', action: () => this.ui.closeModal() },
      ],
    });
  }

  private async hatchAction(): Promise<void> {
    const p = this.state.player; const pr = p.prison;
    if (!pr.hatchOpen) {
      if (ST.countItem(p.inventory, 'wrench') <= 0) {
        this.flavor('Floor hatch', 'Bolted down', '<p>A steel hatch sits flush with the concrete floor. Four heavy bolts hold the lid down, each one rusted solid. A pry bar might move them. Bare hands will not.</p>');
        return;
      }
      this.advanceTime(18);
      if (this.anyGuardSpots(17)) { await this.caughtByGuard('Caught prying open the maintenance hatch'); return; }
      pr.hatchOpen = true; pr.tunnelDiscovered = true; pr.alert = clamp(pr.alert + 0.25, 0, 1);
      this.prisonWorld.hatch.lid.visible = false;
      ST.pushLog(this.state, 'Opened the floor hatch in the maintenance shed.', 'crime');
      this.ui.toast('The last bolt gives with a groan. Cold, stale air rises from the dark below.', 'crime');
      this.saveAuto();
      return;
    }
    this.ui.openChoiceModal({
      kicker: 'Floor hatch', title: 'A way down',
      html: '<p>The hatch hangs open. A ladder drops into darkness that smells of wet stone and old iron. Whatever is down there has been under Blackridge longer than the prison has.</p>',
      choices: [
        { label: 'Climb down into the dark', primary: true, action: () => { this.ui.closeModal(); void this.enterTunnel(); } },
        { label: 'Leave it open and step back', action: () => this.ui.closeModal() },
      ],
    });
  }

  private async enterTunnel(): Promise<void> {
    await this.ui.showFade(() => {
      this.playerPos.set(this.prisonWorld.tunnelSpawn.x, 0, this.prisonWorld.tunnelSpawn.z);
      this.yaw = Math.PI; this.charYaw = Math.PI; this.pitch = -0.1; this.camReady = false; this.crouching = false;
      this.state.player.mode = 'tunnel'; this.state.player.insideTunnel = true; this.setMode('tunnel'); this.target = null;
    });
    ST.pushLog(this.state, 'Climbed down into the old service tunnel.', 'info');
    this.ui.toast('The hatch closes over your head. Brick walls, pipes, and a long corridor into the dark.', 'info');
    this.saveAuto();
  }

  private tunnelExitAction(): void {
    this.ui.openChoiceModal({
      kicker: 'End of the tunnel', title: 'A ladder into the night',
      html: '<p>The tunnel ends at a rusted ladder bolted to the north wall. Above it, a hatch opens onto a sky full of stars and the far-off hum of a road. There is nobody up there. There is also no way back through Blackridge once you climb out.</p>',
      choices: [
        { label: 'Climb up and leave Blackridge behind', primary: true, danger: true, action: () => { this.ui.closeModal(); void this.finishEscape('tunnel'); } },
        { label: 'Stay below and step back', action: () => this.ui.closeModal() },
      ],
    });
  }

  private exitTunnelBack(): void {
    void this.ui.showFade(() => {
      this.playerPos.set(-15, 0, 39.6); this.yaw = Math.PI; this.charYaw = Math.PI; this.camReady = false;
      this.state.player.mode = 'prison'; this.state.player.insideTunnel = false; this.setMode('prison'); this.target = null;
    });
  }

  private serveTime(): void {
    const s = this.state;
    if (!this.isSolitary()) { this.ui.toast('The door is unlocked. You can walk out whenever you like.', 'info'); return; }
    const pr = s.player.prison; const remain = Math.max(0, pr.solitaryUntil - ST.absMinute(s));
    if (remain > 0) {
      this.advanceTime(remain);
      const n = s.player.needs; n.sleep = clamp(n.sleep + 45, 0, 100); n.hunger = clamp(n.hunger - 8, 0, 100); n.thirst = clamp(n.thirst - 10, 0, 100); n.stress = clamp(n.stress - 4, 0, 100);
      pr.solitaryUntil = -1; pr.alert = 0.35;
      const sol = this.data.colliders.find((c) => c.id === 'solitary_door'); if (sol) sol.enabled = false;
      ST.pushLog(s, 'Served the hours in solitary. The door unlocked.', 'bad');
      this.ui.toast('The bolt slides back. You step out into the block.', 'info');
      this.saveAuto();
    } else {
      pr.solitaryUntil = -1; const sol = this.data.colliders.find((c) => c.id === 'solitary_door'); if (sol) sol.enabled = false;
      this.ui.toast('The door is unlocked. You can walk out whenever you like.', 'info');
    }
  }

  // ── Escape methods ───────────────────────────────────────────────────
  private frontGate(): void {
    const s = this.state; const p = s.player; const mins = s.time.minutes;
    // Freedom Gift cheat: the front gate always lets you walk out. No disguise, no bribe, no hour and no sweep check.
    if (this.hasFreedom()) {
      this.ui.openChoiceModal({
        kicker: 'Front checkpoint', title: 'The front gate stands open',
        html: '<p>The steel gate is open. Officer Reyes looks straight through you as if you were not there, and so do the two officers by the barrier. The road out runs east toward the city lights. Nothing will stop you walking out of Blackridge this way, whatever happened the last time.</p>',
        choices: [
          { label: 'Walk out of the front gate', desc: 'Leave Blackridge by the front road. No route, no disguise, no bribe and no wait.', primary: true, danger: true, action: () => { this.ui.closeModal(); void this.finishEscape('freedom'); } },
          { label: 'Step back', action: () => this.ui.closeModal() },
        ],
      });
      return;
    }
    const inWindow = SHIFT_WINDOWS.some(([a, b]) => mins >= a && mins <= b);
    const wearing = p.outfit === 'guard'; const bribed = !!s.flags.gateBribed;
    if (!wearing && !bribed) {
      this.ui.openChoiceModal({
        kicker: 'Front checkpoint', title: 'A locked gate',
        html: '<p>Officer Reyes watches you from behind the glass of the checkpoint. The gate behind him is steel mesh and the only road out of Blackridge. He taps two fingers on the counter: <em>state your business, or step back.</em></p>',
        choices: [
          { label: 'Talk to Officer Reyes', desc: 'He decides who counts as staff, and who counts as a departure.', action: () => { this.ui.closeModal(); this.talkToNpc('guard_reyes'); } },
          { label: 'Step away from the gate', action: () => this.ui.closeModal() },
        ],
      });
      return;
    }
    if (!inWindow) {
      const why = wearing ? 'The gate is shut. Two officers stand at the checkpoint, and neither of them is moving for anyone until the shift changes. The roster by the checkpoint lists when that happens.' : 'Reyes does not look up. “Not yet,” he says, almost under his breath. “Shift change. Like we said.”';
      this.ui.openChoiceModal({
        kicker: 'Front checkpoint', title: 'Not yet', html: `<p>${why}</p>`,
        choices: [
          { label: 'Wait nearby', desc: 'Kill half an hour, then try the gate again.', action: () => { this.ui.closeModal(); this.advanceTime(30); this.ui.toast('Half an hour passes. The checkpoint is still shut.', 'info'); } },
          { label: 'Step away', action: () => this.ui.closeModal() },
        ],
      });
      return;
    }
    const html = wearing
      ? '<p>Two officers cross the yard behind you toward the checkpoint. The gate is open and the desk is empty. The officer on duty glances at your stripes and says, “You are clear. Go on.”</p>'
      : '<p>Reyes lifts the barrier without looking at you and tips his head toward the open gate. “You did not come through here,” he says. “Go.”</p>';
    this.ui.openChoiceModal({
      kicker: 'Front checkpoint', title: 'The gate is open', html,
      choices: [
        { label: 'Walk through the checkpoint and do not stop', primary: true, danger: true, action: () => { this.ui.closeModal(); void this.finishEscape(wearing ? 'disguise' : 'bribe'); } },
        { label: 'Step back', action: () => this.ui.closeModal() },
      ],
    });
  }

  private async serviceGateAction(): Promise<void> {
    const s = this.state; const pr = s.player.prison;
    if (!pr.serviceGateOpen) {
      if (ST.countItem(s.player.inventory, 'cutters') <= 0) {
        this.flavor('Service gate', 'Chain-link and a heavy chain', '<p>A double layer of chain-link closes off the service lane. A thick steel chain runs through both gates, bound with a heavy padlock. The fence has been patched more than once. It would take more than hands to get through.</p>');
        return;
      }
      this.advanceTime(22);
      if (this.anyGuardSpots(18)) { await this.caughtByGuard('Caught cutting through the service gate'); return; }
      pr.serviceGateOpen = true; pr.fenceCut = true; pr.alert = clamp(pr.alert + 0.35, 0, 1); pr.security = clamp(pr.security + 0.02, 0, 1);
      this.prisonWorld.serviceGate.mesh.visible = false; this.prisonWorld.serviceGate.collider.enabled = false;
      ST.pushLog(s, 'Cut a gap through the chain-link service gate on the east wall.', 'crime');
      this.ui.toast('The chain-link parts with a soft metallic sigh. There is an opening now.', 'crime');
      this.saveAuto();
      return;
    }
    this.ui.openChoiceModal({
      kicker: 'Service gate', title: 'An opening in the wire',
      html: '<p>Cool night air moves through the cut chain-link. Beyond the gap is a dark service lane, a low fence, and open ground running east toward the lights of the city. Nobody has noticed yet.</p>',
      choices: [
        { label: 'Slip through the gap and do not look back', primary: true, danger: true, action: () => { this.ui.closeModal(); void this.finishEscape('service_gate'); } },
        { label: 'Stay inside', action: () => this.ui.closeModal() },
      ],
    });
  }

  private async finishEscape(method: string): Promise<void> {
    if (this.collapsing) return;
    const s = this.state; const p = s.player;
    // Guard sweeps seal one exit now and then. Check before the escape goes through.
    const exitId = FU.exitForMethod(method);
    const sweep = exitId ? FU.exitClosedFor(s.seed, ST.absMinute(s), exitId) : null;
    if (sweep && p.inPrison) {
      const left = Math.max(1, Math.ceil(sweep.until - ST.absMinute(s)));
      this.ui.toast(`${FU.EXIT_LABELS[exitId!]} is sealed for a guard sweep. Try again in ${left} minutes.`, 'bad');
      return;
    }
    let escapeRec: ReturnType<typeof FU.recordEscape> | null = null;
    const routeDef = ESC.ROUTE_BY_ID[method] ?? null;
    const routeSt = routeDef ? ESC.routeStatus(s.expansion.escape, method) : null;
    const spawn = method === 'service_gate' ? { x: 58, z: 31, yaw: Math.PI / 2 } : (method === 'tunnel' || method === 'underground' || method === 'infrastructure') ? { x: 62, z: -46, yaw: Math.PI / 2 } : routeDef ? { x: 58, z: 31, yaw: Math.PI / 2 } : { x: 60, z: 0, yaw: Math.PI / 2 };
    const labels: Record<string, string> = { service_gate: 'Through the service gate', tunnel: 'Out through the old service tunnel', disguise: 'Walked out in a guard uniform', bribe: 'Walked through the checkpoint', freedom: 'Walked out of the front gate' };
    const label = labels[method] ?? 'Unlawful escape from Blackridge Penitentiary';
    const baseEv = routeDef ? clamp(0.34 + (routeSt?.security ?? 0) * 0.03, 0.3, 0.66) : method === 'tunnel' ? 0.34 : method === 'service_gate' ? 0.52 : method === 'bribe' ? 0.44 : 0.62;
    // Prison cameras that flagged the escape in the last twelve hours add to the escape report.
    const camIncidents = s.expansion.cameras.incidents.filter((i) => ST.absMinute(s) - i.abs <= 720).length;
    const ev = clamp(baseEv + camIncidents * 0.01, 0.3, 0.75);
    await this.ui.showFade(() => {
      this.driving = null; this.removeInteriorRoot();
      p.inPrison = false; p.escaped = true; p.escapedDay = s.time.day; p.escapedAt = ST.absMinute(s); p.insideTunnel = false; p.mode = 'city';
      p.prison.escapeDetected = true;
      s.stats.escapes++;
      if (method === 'disguise') { p.outfit = 'guard'; this.playerRig.setOutfit('guard'); }
      else if (p.outfit === 'guard' && method !== 'bribe') { p.outfit = 'prison'; this.playerRig.setOutfit('prison'); }
      this.playerPos.set(spawn.x, 0, spawn.z); this.yaw = spawn.yaw; this.charYaw = spawn.yaw; this.pitch = -0.2; this.camReady = false; this.crouching = false;
      s.player.returnPos = { x: spawn.x, z: spawn.z, yaw: spawn.yaw };
      this.setMode('city'); this.applyWorldFlags(); this.detection = 0;
      SYS.addCrime(s, { type: 'unlawful_escape', label: 'Unlawful escape from Blackridge Penitentiary — ' + label, evidence: ev, witnesses: method === 'tunnel' ? 0 : 1, district: 'Blackridge Penitentiary', heat: 22, investigation: 30, status: 'open' });
      s.records.wanted = true;
      s.expansion.adaptive.stagnation.lastProgressDay = s.time.day; s.expansion.adaptive.stagnation.lastTipDay = -99;
      if (routeDef) { ESC.escapeViaRoute(s.expansion.escape, method); this.exposure = 0.5; MH.registerPublicAct(s.expansion.manhunt, 'crime', ST.absMinute(s), 2); ST.pushLog(s, 'Left Blackridge by a way nobody had counted on.', 'crime'); }
      ST.pushLog(s, label + '. The wire is behind you.', 'crime');
      escapeRec = FU.recordEscape({ route: method, label, day: s.time.day, playSeconds: Math.round(s.playTime), at: Date.now(), seed: s.seed, mastery: routeDef ? FU.routeMastery(method, s.expansion.escape.routes[method]) : [] });
    });
    const dressed = p.outfit === 'guard';
    this.ui.openConsequence({
      kicker: 'ESCAPED · DAY ' + s.time.day, title: 'No walls. No name.',
      html: `<p>${routeDef ? 'You leave Blackridge behind by a way nobody had counted on. The wall falls away into the dark, and the city lights ahead do not know your name yet.' : method === 'tunnel' ? 'You pull yourself out of a rusted grate into wet grass. The wall of Blackridge rises behind you, floodlights sweeping the ground you are no longer standing on.' : method === 'service_gate' ? 'You squeeze through the cut wire and drop onto the service road. Nobody shouts. Nobody has looked yet.' : method === 'bribe' ? 'Reyes lifts the barrier without meeting your eyes. You walk past him, past the sign, and onto the road.' : method === 'freedom' ? 'The front gate stands open as you reach it. Nobody looks up. Nobody calls out. The steel mesh closes behind you on the yard you are leaving for good.' : 'You walk through the checkpoint with your chin level and your heart hammering. The officer at the desk glances up, sees the uniform, and looks back down.'}</p>
        <p>The road runs east toward a city full of lights. You have <strong>${dressed ? 'a stolen uniform' : 'a prison jumpsuit'}</strong>, <strong>$${Math.round(p.cash).toLocaleString('en-US')}</strong>, and whatever you are carrying. By morning your face and your intake record will be on every police desk in Alder City.</p>
        <p>Nobody is going to give you a new name. Nobody is going to tell you what to do next.</p>`,
      choices: [{ label: 'Start walking', primary: true, action: () => this.ui.closeModal() }],
    });
    if (escapeRec) {
      const r = escapeRec as ReturnType<typeof FU.recordEscape>;
      const mins = Math.floor(s.playTime / 60);
      this.ui.toast(r.best ? `New best escape time: ${mins} minutes played.` : `Escape recorded at rank ${r.rank > 0 ? '#' + r.rank : 'outside the top 20'}: ${mins} minutes played.`, r.best ? 'good' : 'info');
    }
    // A challenge run records its score on the local leaderboard when the player breaks out.
    if (s.flags.challengeSeed) {
      const ch = FU.submitChallengeScore(s);
      if (ch) { const msg = `Challenge score recorded: ${ch.entry.score.toLocaleString('en-US')} pts (rank #${ch.rank}).`; ST.pushLog(s, msg, ch.best ? 'good' : 'info'); this.ui.toast(msg, 'good'); }
    }
    this.saveAuto();
  }

  // ── Expansion: escape routes, prison AI, manhunt, identity sellers, crew, career ──
  private manhuntDistrict(x: number, z: number): string {
    const list: [string, number, number][] = [
      ['Downtown', 276, -26], ['West End', 198, 26], ['Dockside Industrial', 340, 26], ['Northside', 170, -130],
      ['Southside', 224, 100], ['Harbor Hill', 146, 100], ['Route 9 Strip', 330, 130], ['County Line', 250, 166],
    ];
    let best = list[0][0], bd = Infinity;
    for (const [name, ax, az] of list) { const d = Math.hypot(x - ax, z - az); if (d < bd) { bd = d; best = name; } }
    return best;
  }

  /** The player's place in the city. Inside a building, that is the street door, not the room coordinates. */
  private playerCityPos(): { x: number; z: number } {
    if (this.worldMode === 'interior') return { x: this.state.player.returnPos.x, z: this.state.player.returnPos.z };
    if (this.driving) return { x: this.driving.inst.x, z: this.driving.inst.z };
    return { x: this.playerPos.x, z: this.playerPos.z };
  }

  /** True while the player stands in a house or apartment that they do not own or rent. */
  private inUnownedHome(): boolean {
    if (this.worldMode !== 'interior' || !this.interior) return false;
    const b = DATA.BUILDING_BY_ID[this.interior.buildingId];
    return !!b && (b.kind === 'house' || b.kind === 'apartment') && !this.state.properties.some((p) => p.buildingId === b.id);
  }

  /** Hidden identity sellers: ordinary street faces with a talk point. Never listed on the map or in a menu. */
  private buildIdentityVendors(): void {
    const net = this.state.expansion.identityNet;
    const root = this.cityWorld.data.root; const nav = this.cityWorld.data.nav;
    for (const def of IDN.VENDOR_DEFS) {
      const vs = net.vendors.find((v) => v.index === def.index); if (!vs) continue;
      const spot = nav.nearestFree(vs.spot[0], vs.spot[1], 9);
      const rig = createHumanoid(def.appearance, def.outfit, 700 + def.index * 13);
      const npcDef = { id: def.npcId, name: def.name, role: def.role, mode: 'city', gender: def.gender, appearance: def.appearance, outfit: def.outfit, district: '', street: true } as unknown as NPCDef;
      const rt: NpcRuntime = {
        id: def.npcId, def: npcDef, rig, x: spot[0], z: spot[1], yaw: 0.4 + def.index * 1.17, active: true, locKey: '', goalIdx: 0, path: [], pathIdx: 0, repathT: 99,
        waitT: 99, speed: 0.9, kind: 'street', anchorX: spot[0], anchorZ: spot[1], wanderX: spot[0], wanderZ: spot[1], wanderT: 0, district: '', pose: 'stand', ambient: true,
      };
      rig.group.position.set(rt.x, 0, rt.z); rig.group.rotation.y = rt.yaw; root.add(rig.group);
      this.cityNpcs.push(rt);
      this.cityWorld.data.interactables.push({ id: 'talk_' + def.npcId, label: 'Talk to ' + def.name, pos: new THREE.Vector3(rt.x, 1.1, rt.z), radius: 2.6, action: () => this.talkVendor(def.index) });
    }
  }

  /** One interaction point beside an existing prop for every escape-route step. Only the current step of a live route shows up. */
  private buildRouteSteps(): void {
    const list = this.prisonWorld.prison.interactables;
    for (const def of Object.values(ESC.STEP_BY_ID)) {
      const anchor = list.find((it) => it.id === def.anchor);
      if (!anchor) continue;
      const a = (SYS.hashStr(def.id) % 628) / 100;
      list.push({
        id: 'step:' + def.id, label: def.label, radius: 1.6,
        pos: new THREE.Vector3(anchor.pos.x + Math.cos(a) * 0.5, 1.1, anchor.pos.z + Math.sin(a) * 0.5),
        active: () => ESC.isStepActive(this.state.expansion.escape, def.id),
        action: () => this.routeStepAction(def.id),
      });
    }
  }

  /** A discovered route step: no route name, no step number, no hint about what comes next. */
  private routeStepAction(stepId: string): void {
    const s = this.state; const esc = s.expansion.escape; const abs = ST.absMinute(s); const p = s.player;
    const res = ESC.tryStep(esc, stepId, { abs, hasSkill: (sk) => ET.bagHasSkill(p.inventory, sk), trust: (npcId) => s.relationships[npcId]?.trust ?? 0 });
    const def = res.def; if (!def) return;
    if (res.outcome === 'done' || res.outcome === 'final') {
      this.advanceTime(4);
      ST.pushLog(s, def.text, 'crime'); this.ui.toast(def.text, 'crime');
      // Some steps leave a useful item behind. It goes straight into the bag.
      if (def.gives) {
        ST.addItem(p.inventory, def.gives, 1);
        const gd = DATA.ITEM_DEFS[def.gives];
        if (gd) { const msg = gd.name + ' — in your bag.'; ST.pushLog(s, msg, 'info'); this.ui.toast(msg, 'good'); }
      }
      // Using a tool costs it one use. A worn-out tool breaks and leaves the bag.
      if (def.needSkill) {
        const toolId = p.inventory.find((it) => (ET.TOOL_SKILLS[it.id] ?? []).includes(def.needSkill as ET.ToolSkill))?.id;
        if (toolId) {
          const w = CRAFT.wearTool(s, toolId); const tn = DATA.ITEM_DEFS[toolId]?.name ?? 'The tool';
          if (w.broke) this.ui.toast(`${tn} broke.`, 'bad'); else if (w.left <= 1) this.ui.toast(`${tn} is nearly worn out.`, 'info');
        }
      }
      // Working a step can draw a guard. Higher risk means a better chance that a patrol notices something out of place.
      const guardNear = this.anyGuardSpots(14);
      const risk = clamp(def.risk * (guardNear ? 1.25 : 0.6) * (this.crouching ? 0.75 : 1), 0, 0.9);
      PAI.noteSuspicious(s.expansion.prisonAi, abs, def.observe, 3 + risk * 12);
      p.prison.alert = clamp(p.prison.alert + risk * 0.3, 0, 1);
      if (!this.isInvisible() && risk > 0 && Math.random() < risk * 0.35) { this.ui.toast('A guard is walking this way.', 'info'); void this.caughtByGuard('Caught where you had no business being — ' + def.observe.toLowerCase()); return; }
      if (res.outcome === 'final') { void this.finishEscape(def.route); return; }
      this.saveAuto();
      return;
    }
    if (res.outcome === 'not_next' || res.outcome === 'blocked' || res.outcome === 'completed' || res.outcome === 'dead' || res.outcome === 'unknown') return;
    this.flavor(def.label, def.label, `<p>${this.escapeHtml(res.message || 'Nothing here gives way yet.')}</p>`);
  }

  private updatePrisonExpansion(): void {
    const s = this.state; const ai = s.expansion.prisonAi; const p = s.player; const abs = ST.absMinute(s);
    const x = this.playerPos.x, z = this.playerPos.z;
    const inPrisonWorld = p.inPrison && (this.worldMode === 'prison' || this.worldMode === 'tunnel');
    const inHousing = x > -24 && x < 19 && z > -28 && z < -2;
    const restricted = this.restrictedNotice(x, z);
    const events = PAI.tickPrisonAi(ai, {
      abs, day: s.time.day, inPrison: inPrisonWorld, solitary: this.isSolitary(), alert: p.prison.alert, security: p.prison.security, x, z,
      area: this.prisonAreaName(x, z), inHousing, inRestricted: !!restricted, restrictedReason: restricted ?? '',
      guardNearby: this.anyGuardSpots(9), busy: false,
    });
    for (const e of events) this.applyPrisonAiEvent(e);
    // Zone heat: lingering in a restricted area draws attention even when no guard is close.
    const key = this.worldMode + ':' + (restricted ?? '');
    if (inPrisonWorld && restricted && !this.isSolitary() && !this.isInvisible()) {
      if (this.zoneKey !== key) { this.zoneKey = key; this.zoneHeatSince = abs; }
      if (abs - this.zoneHeatSince >= 30) {
        this.zoneHeatSince = abs;
        const before = p.prison.alert;
        const lockBefore = ai.lockdownUntil > abs;
        p.prison.alert = clamp(p.prison.alert + 0.28, 0, 1);
        PAI.noteSuspicious(ai, abs, 'Lingered too long: ' + restricted, 8);
        this.ui.toast(`You have been in ${restricted.toLowerCase()} too long. The guards are noticing.`, 'bad');
        const tierNow = FU.alarmTier(p.prison.alert, lockBefore, this.detection);
        if (tierNow > FU.alarmTier(before, lockBefore, this.detection) || tierNow >= 2) this.screenAlarm(tierNow);
        ST.pushLog(s, `Lingered in ${restricted.toLowerCase()}. Alert is rising.`, 'bad');
      }
    } else { this.zoneKey = ''; this.zoneHeatSince = abs; }
    // A search turns out pockets: contraband found during an active search is taken.
    if (ai.search && inPrisonWorld && !this.isSolitary() && !this.isInvisible()) {
      const near = Math.hypot(x - ai.search.x, z - ai.search.z) < 15 && this.anyGuardSpots(12);
      if (near) {
        const found = p.inventory.filter((it) => it.kind === 'contraband');
        if (found.length) {
          p.inventory = p.inventory.filter((it) => it.kind !== 'contraband');
          p.prison.alert = clamp(p.prison.alert + 0.15, 0, 1);
          const names = found.map((it) => it.name).join(', ');
          ST.pushLog(s, `A search turned out your pockets: ${names} confiscated.`, 'bad');
          this.ui.toast(`A guard finds your ${names}. It is gone.`, 'bad');
          this.screenAlarm(2);
          this.saveAuto();
        }
      }
    }
  }

  private applyPrisonAiEvent(e: PAI.PrisonAiEvent): void {
    const s = this.state;
    if (e.kind === 'check_start') return;
    if (e.kind === 'lockdown_start') { s.player.prison.alert = Math.max(s.player.prison.alert, 0.75); this.ui.toast(e.text, 'bad'); ST.pushLog(s, e.text, 'bad'); return; }
    if (e.kind === 'count_start' || e.kind === 'search_start') { ST.pushLog(s, e.text, 'info'); this.ui.toast(e.text, 'info'); return; }
    if (e.kind === 'count_fail' || e.kind === 'check_fail') { ST.pushLog(s, e.text, 'bad'); this.ui.toast(e.text, 'bad'); return; }
    ST.pushLog(s, e.text, 'info');
  }

  private updateManhunt(dt: number): void {
    const s = this.state; const m = s.expansion.manhunt; const p = s.player; const idn = s.identity; const abs = ST.absMinute(s);
    // A new crime or a police conversation raises the profile and the recent exposure.
    const newest = s.records.crimes[0]?.id ?? '';
    if (newest && newest !== this.lastCrimeSeen) {
      if (this.lastCrimeSeen) {
        this.exposure = clamp(this.exposure + 0.45, 0, 1); MH.registerPublicAct(m, 'crime', abs, 1);
        const c = s.records.crimes[0];
        AM.rememberEvidence(s.expansion.adaptive, s.time.day, `${c?.type === 'unlawful_escape' ? 'Escape report' : 'Incident report'}: ${(c?.label ?? 'incident').slice(0, 90)}`, 6);
      }
      this.lastCrimeSeen = newest;
    }
    if (s.records.lastEncounter !== this.lastEncounterSeen) {
      if (this.lastEncounterSeen > -99999) {
        this.exposure = clamp(this.exposure + 0.3, 0, 1); MH.registerPublicAct(m, 'police_contact', abs, 1);
        AM.rememberEncounter(s.expansion.adaptive, s.time.day, 'An officer spoke with someone who fits the description and let them walk.');
      }
      this.lastEncounterSeen = s.records.lastEncounter;
    }
    this.exposure = clamp(this.exposure - dt * 0.01, 0, 1);
    const cp = this.playerCityPos();
    const district = this.manhuntDistrict(cp.x, cp.z);
    const open = s.records.crimes.filter((c) => c.status === 'open');
    const net = s.expansion.identityNet;
    const env: ManhuntEnv = {
      abs, day: s.time.day, escaped: p.escaped, escapedDay: p.escapedDay,
      identityActive: idn.active, consistency: idn.consistency,
      identityRisk: idn.active ? (net.complete ? net.risk : Math.max(net.risk, 0.22)) : 0,
      notoriety: idn.notoriety, underworld: idn.underworld, reputation: idn.reputation,
      openCrimes: open.length, openEvidence: open.length ? Math.max(...open.map((c) => c.evidence)) : 0,
      openWitnesses: open.reduce((a, c) => a + c.witnesses, 0), lastCrimeAbs: s.records.lastCrimeAt,
      heat: s.records.heat, inPrison: p.inPrison, district, districtWatch: m.watch[district] ?? 0, exposure: this.exposure,
    };
    const events = MH.tickManhunt(m, env, s.seed);
    for (const e of events) {
      if (e.kind === 'lead' || e.kind === 'note') { ST.pushLog(s, e.text, 'info'); continue; }
      ST.pushLog(s, e.text, e.kind === 'fbi_open' || e.kind === 'status' ? 'bad' : 'info');
      if (e.kind !== 'sighting' || abs - this.lastManhuntToast > 240) this.ui.toast(e.text, e.kind === 'fbi_open' || e.kind === 'status' ? 'bad' : 'info');
      if (e.kind === 'sighting' || e.kind === 'status' || e.kind === 'fbi_open') this.lastManhuntToast = abs;
    }
    // Adaptive investigation: intelligence, memory, investigator work and the seven-day stagnation rule.
    const am = s.expansion.adaptive;
    const aEvents = AM.tickAdaptive(am, m, {
      abs, day: s.time.day, hour: Math.floor(s.time.minutes / 60), escaped: p.escaped, inPrison: p.inPrison, district,
      exposure: this.exposure, identityActive: idn.active, identityLink: m.identityLink, publicWanted: m.publicWanted, suspicion: m.suspicion,
      // Investigators can pull and review camera footage that has already been processed.
      syncFootage: () => CAM.unreviewedFootage(s.expansion.cameras),
      reviewFootage: (id, investigator, agency, atAbs) => {
        const f = CAM.reviewFootage(s.expansion.cameras, id, investigator, atAbs);
        if (f) s.expansion.manhunt[agency].pressure = clamp(s.expansion.manhunt[agency].pressure + 1.5, 0, 100);
      },
    }, s.seed);
    for (const e of aEvents) {
      ST.pushLog(s, e.text, e.kind === 'tip' ? 'bad' : 'info');
      if (e.toast) this.ui.toast(e.text, e.kind === 'tip' ? 'bad' : 'info');
    }
    // Watched districts carry checkpoints: the higher the risk, the more likely a patrol stops you.
    if (p.escaped && !p.inPrison && !this.driving && this.worldMode === 'city' && abs - s.records.lastEncounter > 150 && m.status !== 'none' && !this.isInvisible()) {
      const risk = MH.checkpointRisk(m, district, true);
      const safeMul = FU.bestSafehouseTier(s) >= 3 ? 0.5 : 1;
      if (risk > 0 && Math.random() < dt * 0.010 * risk * safeMul) {
        const res = MH.registerSighting(m, district, abs, 0.6);
        if (res) { ST.pushLog(s, res.text, 'info'); AM.rememberWitness(am, s.time.day, res.text, district); AM.rememberLocation(am, s.time.day, district, 5); }
        if (idn.active) {
          const failChance = FU.idFailChance(net.risk, idn.consistency);
          if (failChance > 0 && Math.random() < failChance) {
            s.records.heat = clamp(s.records.heat + 8, 0, 100);
            ST.pushLog(s, 'The officer studied the papers a second too long. They did not hold up.', 'bad');
            this.ui.toast('The papers do not hold up. The officer reaches for the radio.', 'bad');
            this.screenAlarm(2);
          }
        }
        void this.openPoliceEncounter('dana');
      }
    }
  }

  // ── Crime sandbox runtime: props, contexts, combat, stash houses ─────
  /** Poster boards, hidden loot caches and the loose scrap under the bunk. Built once at startup. */
  private buildCrimeProps(): void {
    const root = this.cityWorld.data.root;
    this.posterGroup = new THREE.Group(); this.posterGroup.name = 'wanted_posters'; this.posterGroup.visible = false; root.add(this.posterGroup);
    CR.POSTER_SITES.forEach((site, i) => {
      const board = CR.createPosterBoard(i + 1); board.position.set(site.x, 0, site.z); board.rotation.y = site.yaw; board.userData.noMerge = true;
      this.posterGroup!.add(board); this.posterBoards.push(board);
      this.cityWorld.data.interactables.push({ id: 'poster_' + site.id, label: 'Read the wanted poster', pos: new THREE.Vector3(site.x, 1.3, site.z), radius: 2.1, active: () => this.state.expansion.crime.posters.active, action: () => { this.openPoster(site.id); } });
    });
    // Hidden world containers: crates tucked into side alleys behind industrial buildings.
    const crateMat = std(0x5b4a37, 0.92);
    const cacheBuildings = ['harbor_freight', 'rustbelt_parts', 'skyline_hangar', 'millers_salvage', 'titan_trucking', 'northside_storage', 'cobalt_works', 'blackwater_warehouse'];
    cacheBuildings.forEach((bid, i) => {
      const b = DATA.BUILDING_BY_ID[bid]; if (!b) return;
      const side = i % 2 === 0 ? -1 : 1; const x = b.x + side * (b.w / 2 + 1.1), z = b.z + b.d * 0.22;
      const crate = boxMesh(0.85, 0.62, 0.66, x, 0.31, z, crateMat, true, true); crate.name = 'loot_cache_' + i; crate.userData.noMerge = true; root.add(crate);
      const lid = boxMesh(0.9, 0.07, 0.7, x, 0.66, z, std(0x4a3a2a, 0.9), false, false); lid.userData.noMerge = true; root.add(lid);
      this.cityWorld.data.interactables.push({ id: 'loot_' + i, label: 'Search the old crate', pos: new THREE.Vector3(x, 0.6, z), radius: 1.8, action: () => { this.searchLoot('c' + i); } });
    });
    // A loose bed-frame plate in the cell hides a shank on some days.
    const bunk = this.prisonWorld.prison.interactables.find((it) => it.id === 'bunk');
    if (bunk) {
      const plate = boxMesh(0.5, 0.04, 0.34, bunk.pos.x, 0.035, bunk.pos.z + 1.1, std(0x6d7176, 0.5, 0.6), false, false); plate.userData.noMerge = true; this.prisonWorld.prison.root.add(plate);
      this.prisonWorld.prison.interactables.push({ id: 'loose_plate', label: 'Check the gap under the bed frame', pos: new THREE.Vector3(bunk.pos.x, 0.4, bunk.pos.z + 1.1), radius: 1.5, action: () => { this.searchLoosePlate(); } });
    }
  }

  /** Re-apply saved crime state to visible objects after a load (posters, held weapon, dead workers). */
  private applyCrimeVisuals(): void {
    const cw = this.state.expansion.crime;
    if (this.posterGroup) this.posterGroup.visible = cw.posters.active;
    this.heldWeaponId = '';
    WP.setHeldWeapon(this.playerRig, this.state.player.equippedWeapon || null); this.heldWeaponId = this.state.player.equippedWeapon;
    this.playerAtkUntil = 0; this.dodgeUntil = 0; this.strikeReadyAt = 0; this.playerBlocking = false; this.alarmOn = false; SFX.sfxAlarm(false);
    this.hitIncidentAt.clear();
    // Dead named NPCs start hidden; their overrides place them correctly when the city is shown.
    for (const rt of this.cityNpcs) { const n = cw.npcs[rt.id]; if (n && !n.alive) { rt.rig.group.visible = false; } }
  }

  private crimeCtx(): CR.CrimeCtx {
    const s = this.state; const cw = s.expansion.crime; const abs = ST.absMinute(s); const p = s.player;
    const cp = this.playerCityPos();
    const cityNpcs = this.worldMode === 'city' ? this.cityNpcs.filter((rt) => rt.active && !rt.ambient).map((rt) => ({ id: rt.id, x: rt.x, z: rt.z })) : [];
    return {
      abs, day: s.time.day, seed: s.seed, inCity: this.worldMode === 'city', inInterior: this.worldMode === 'interior', inPrison: this.worldMode === 'prison' || this.worldMode === 'tunnel',
      interiorBuildingId: p.interiorBuildingId, playerX: this.playerPos.x, playerZ: this.playerPos.z, district: this.manhuntDistrict(cp.x, cp.z),
      crouching: this.crouching, driving: !!this.driving, outfit: p.outfit, identityActive: s.identity.active, identityRisk: s.expansion.identityNet.risk,
      invisible: this.isInvisible(),
      identityName: `${s.identity.firstName} ${s.identity.lastName}`.trim(), night: s.time.minutes < 360 || s.time.minutes >= 1200,
      cityNpcs,
      posOf: (id) => { const rt = this.cityNpcs.find((r) => r.id === id); if (rt && rt.active) return { x: rt.x, z: rt.z }; const n = cw.npcs[id]; return n && !n.alive ? { x: n.deathX, z: n.deathZ } : null; },
      log: (text, kind) => { ST.pushLog(s, text, kind ?? 'info'); },
      toast: (text, kind) => { this.ui.toast(text, kind ?? 'info'); },
    };
  }

  /** Which part of Blackridge a set of prison coordinates belongs to (used by the riot simulation). */
  private prisonAreaSection(x: number, z: number): string {
    if (this.isSolitary() || (x < -34 && z > 20)) return 'cellhouse';
    if (x > 24 && x < 52 && z > -32 && z < -5) return 'cafeteria';
    if (x > 24 && x < 44 && z < -33) return 'workshop';
    if (x > 24 && x < 44 && z > 6 && z < 42) return 'yard';
    if (x > 44 && x < 54 && z > 5 && z < 43) return 'yard';
    if (x < -27 && z > 4 && z < 22) return 'gym';
    if (x > -16 && x < 3 && z > 4 && z < 22) return 'cellhouse';
    if (x > -6 && x < 13 && z > 22) return 'medical';
    if (x > -23 && x < -8 && z > 22) return 'yard';
    if (x > -52 && x < -27 && z < -8) return 'admin';
    if (x < -27) return 'cellhouse';
    if (x > -24 && x < 19 && z > -28 && z < -2) return 'cellhouse';
    return 'corridor';
  }

  private prisonNpcSection(rt: NpcRuntime): string {
    if (rt.x === 0 && rt.z === 0) return 'cellhouse';
    return this.prisonAreaSection(rt.x, rt.z);
  }

  private riotCtx(absOverride?: number): RIOT.RiotCtx {
    const s = this.state; const abs = absOverride ?? ST.absMinute(s);
    return {
      abs, day: s.time.day, seed: s.seed,
      sectionOf: (id) => { const rt = this.npcRigById.get(id); return rt ? this.prisonNpcSection(rt) : 'corridor'; },
      playerSection: this.worldMode === 'prison' && s.player.inPrison && !this.isSolitary() ? this.prisonAreaSection(this.playerPos.x, this.playerPos.z) : '',
      inmatesIn: (section) => this.prisonNpcs.filter((rt) => rt.active && !rt.def.isGuard && this.prisonNpcSection(rt) === section).map((rt) => rt.id),
      guardsIn: (section) => this.prisonNpcs.filter((rt) => rt.active && rt.def.isGuard && (section === '__all__' || this.prisonNpcSection(rt) === section)).map((rt) => rt.id),
      log: (text, kind) => { ST.pushLog(s, text, kind ?? 'info'); },
      toast: (text, kind) => { this.ui.toast(text, kind ?? 'info'); },
      onDown: () => { /* rigs follow the saved activity state on the next frame */ },
    };
  }

  /** Advance the riot simulation up to the current game time. Long sleeps catch up step by step. */
  private simRiotUpTo(absNow: number): void {
    const cw = this.state.expansion.crime; const riot = cw.riot; if (!riot) return;
    let guard = 0;
    while (riot.active && riot.nextStepAbs > 0 && riot.nextStepAbs <= absNow && guard++ < 60) {
      RIOT.stepRiot(cw, this.riotCtx(riot.nextStepAbs));
      if (this.worldMode === 'prison' && riot.active && guard % 2 === 0) SFX.sfxCrowd(0.4 + riot.level * 0.15);
    }
    const alarm = riot.active && riot.level >= 3 && this.worldMode === 'prison' && this.state.player.inPrison;
    if (alarm !== this.alarmOn) { this.alarmOn = alarm; SFX.sfxAlarm(alarm); }
    if (riot.level !== this.lastRiotLevel) { this.lastRiotLevel = riot.level; }
  }

  /** Main crime tick: posters, witness scans, reports, discovery, riot and medical collapse. */
  private updateCrime(dt: number): void {
    const s = this.state; const cw = s.expansion.crime; if (!cw) return;
    const abs = ST.absMinute(s);
    CR.syncPosters(cw, s);
    if (this.posterGroup && this.posterGroup.visible !== cw.posters.active) this.posterGroup.visible = cw.posters.active;
    const wantHeld = s.player.equippedWeapon;
    if (wantHeld !== this.heldWeaponId) { this.heldWeaponId = wantHeld; WP.setHeldWeapon(this.playerRig, wantHeld || null); }
    this.crimeT += dt;
    if (this.crimeT >= 0.5) {
      this.crimeT = 0; CR.tickWorld(cw, s, this.crimeCtx(), this.worldMode === 'prison');
      if (this.worldMode === 'prison') this.guardsFindTied(abs);
      if (this.worldMode === 'city') this.syncTrunks();
    }
    this.scanT += dt;
    if (this.scanT >= 1.1) { this.scanT = 0; if (this.worldMode === 'city') CR.recognitionScan(cw, s, this.crimeCtx()); }
    this.simRiotUpTo(abs);
    this.updateResponseScene();
    if (s.player.needs.health <= 0 && !this.collapsing && !this.isInvincible()) void this.collapse();
  }

  /** A prison guard who walks past a tied-up inmate cuts them loose. That puts the incident on file. */
  private guardsFindTied(abs: number): void {
    const s = this.state; const cw = s.expansion.crime;
    for (const g of this.prisonNpcs) {
      if (!g.active || !g.def.isGuard || !g.rig.group.visible) continue;
      for (const rt of this.prisonNpcs) {
        if (rt === g || !rt.active) continue;
        const n = cw.npcs[rt.id]; if (!n || !n.alive || (n.boundUntil ?? 0) <= abs) continue;
        if (Math.hypot(rt.x - g.x, rt.z - g.z) > 8) continue;
        n.boundUntil = 0; n.downUntil = 0; n.activity = 'calm'; n.health = Math.max(n.health, 40); n.fear = clamp(n.fear + 12, 0, 100);
        this.recordPlayerViolence({ kind: 'fight', label: `Inmate found tied up in the block`, x: rt.x, z: rt.z, loud: false, severity: 3, lethal: false, victimId: rt.id });
        ST.pushLog(s, `A guard cuts ${rt.def.name} loose. It is on file now.`, 'bad'); this.ui.toast(`A guard finds ${rt.def.name} tied up.`, 'bad');
      }
    }
  }

  /** Two officers and a patrol car stand at a reported scene while it is being worked. */
  private updateResponseScene(): void {
    const cw = this.state.expansion.crime;
    const inc = cw.incidents.find((i) => i.policeOnScene && !i.closed && i.policeAt > 0);
    if (!inc) { if (this.responseGroup) this.responseGroup.visible = false; this.responseFor = ''; return; }
    const root = this.cityWorld.data.root;
    if (!this.responseGroup) {
      const g = new THREE.Group(); g.name = 'police_response';
      const base = DATA.NPC_BY_ID['dana'];
      if (base) {
        const a = createHumanoid(base.appearance, 'officer', 501); a.setPose('work'); a.update(0.016, 0); a.group.position.set(-0.8, 0, 1.0); a.group.rotation.y = Math.PI; g.add(a.group);
        const b = createHumanoid(base.appearance, 'officer', 502); b.group.position.set(1.1, 0, -0.5); b.group.rotation.y = -0.7; g.add(b.group);
      }
      const bodyMat = std(0xe4e4df, 0.45, 0.3); const barMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 1.8, roughness: 0.4 });
      g.add(boxMesh(1.9, 0.6, 4.2, 0, 0.62, 0, bodyMat, false, false));
      g.add(boxMesh(1.7, 0.5, 2.0, 0, 1.15, 0.1, std(0x1b2530, 0.3, 0.4), false, false));
      g.add(boxMesh(1.96, 0.28, 0.5, 0, 0.62, 0.0, std(0x22314a, 0.5, 0.3), false, false));
      g.add(boxMesh(1.2, 0.13, 0.3, 0, 1.47, 0.1, barMat, false, false));
      g.add(boxMesh(1.2, 0.13, 0.3, 0, 1.47, 0.1, new THREE.MeshStandardMaterial({ color: 0x3a7bff, emissive: 0x3a7bff, emissiveIntensity: 1.6, roughness: 0.4 }), false, false));
      g.visible = false; root.add(g); this.responseGroup = g;
    }
    if (this.responseFor !== inc.id) {
      this.responseFor = inc.id;
      const free = this.cityWorld.data.nav.nearestFree(inc.x + 2.8, inc.z + 2.4, 8);
      this.responseGroup.position.set(free[0], 0, free[1]);
    }
    this.responseGroup.visible = this.state.player.escaped && !this.state.player.inPrison;
  }

  // ── Player violence: weapons, striking, blocking, dodging ────────────
  private giveWeapon(id: string, durability?: number): boolean {
    const def = WP.WEAPON_DEFS[id]; if (!def) return false;
    const p = this.state.player;
    if (def.slot === 'body') { p.armor = { id, durability: durability ?? def.maxDurability }; return true; }
    p.weapons.push({ id, durability: durability ?? def.maxDurability }); return true;
  }

  /** Equip a weapon from the inventory, or empty hands with ''. Called by the inventory panel. */
  equipWeapon(id: string): string {
    const p = this.state.player;
    if (!id) { p.equippedWeapon = ''; WP.setHeldWeapon(this.playerRig, null); this.heldWeaponId = ''; return 'You lower your hands.'; }
    const def = WP.WEAPON_DEFS[id]; const inst = p.weapons.find((w) => w.id === id);
    if (!def || !inst) return 'You do not have that.';
    if (def.slot !== 'hand') return 'That is worn, not held.';
    if (inst.durability <= 0) return 'It is worn out and no use in a fight.';
    p.equippedWeapon = id; WP.setHeldWeapon(this.playerRig, id); this.heldWeaponId = id;
    SFX.sfxBlip();
    return `You take the ${def.name.toLowerCase()} in your hand.`;
  }

  setTouchBlock(on: boolean): void { this.touchBlock = on; }

  /** Nearest person in front of the player, inside reach. Firearms also need a clear line. */
  private findStrikeTarget(reach: number, ranged: boolean): NpcRuntime | null {
    const s = this.state; const [fx, fz] = fwd(this.yaw); const px = this.playerPos.x, pz = this.playerPos.z;
    const list: NpcRuntime[] = [];
    if (this.worldMode === 'city') { for (const rt of this.cityNpcs) { if (rt.active && !rt.ambient && rt.rig.group.visible) list.push(rt); } }
    else if (this.worldMode === 'prison') { for (const rt of this.prisonNpcs) { if (rt.active && rt.rig.group.visible) list.push(rt); } }
    let best: NpcRuntime | null = null; let bd = reach;
    for (const rt of list) {
      const n = CR.npcState(s.expansion.crime, rt.id); if (!n.alive) continue;
      const dx = rt.x - px, dz = rt.z - pz; const d = Math.hypot(dx, dz); if (d > bd) continue;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (d > 1.25 && dot < (ranged ? 0.6 : 0.05)) continue;
      if (ranged && raycast2D(this.data.colliders, px, pz, rt.x, rt.z, 0.05) < 0.999) continue;
      bd = d; best = rt;
    }
    return best;
  }

  /** R / left click: strike the nearest person in reach. Empty hands run the unarmed combo. */
  playerAttack(): void {
    if (!this.playing || this.driving || this.ui.isModalOpen() || this.collapsing || this.cinematic) return;
    if (this.search) { this.cancelSearch('You break off the search.'); return; }
    const s = this.state; const p = s.player; const needs = p.needs; const abs = ST.absMinute(s);
    if (abs < this.strikeReadyAt) return;
    const def = WP.weaponDef(p.equippedWeapon);
    if (def.id === 'fists') { this.unarmedAttack(abs); return; }
    if (needs.stamina < 6) { this.ui.toast('You are too winded to swing.', 'bad'); return; }
    const inst = p.weapons.find((w) => w.id === def.id);
    if (!inst || inst.durability <= 0) { const m = this.equipWeapon(''); this.ui.toast(`You have nothing left to swing. ${m}`, 'bad'); return; }
    if (def.ranged && p.ammo < def.ammoUse) { this.ui.toast('No rounds left for it.', 'bad'); return; }
    const target = this.findStrikeTarget(def.ranged ? def.reach : def.reach + 0.5, !!def.ranged);
    const counter = abs < this.counterUntil;
    this.playerAtkPose = 'attack'; this.poseOverride = null;
    this.playerAtkUntil = abs + 0.32;
    if (!target) {
      this.strikeReadyAt = abs + (def.ranged ? def.cooldown : Math.max(0.35, def.cooldown * 0.6)) * Game.SEC;
      needs.stamina = clamp(needs.stamina - 4, 0, 100);
      if (def.ranged) { p.ammo -= def.ammoUse; SFX.sfxGunshot(); this.onLoudNoise(this.playerPos.z); }
      return;
    }
    // A quicker fighter may slip a weapon swing too.
    const tn = CR.npcState(s.expansion.crime, target.id);
    if ((tn.activity === 'fight' || tn.activity === 'help') && abs >= (target.dodgeT ?? 0) && Math.random() < CB.profileFor(target.def).skill * 0.12) {
      target.dodgeT = abs + 0.5; this.strikeReadyAt = abs + def.cooldown * Game.SEC; needs.stamina = clamp(needs.stamina - 6, 0, 100);
      if (def.ranged) p.ammo -= def.ammoUse;
      this.ui.toast(`${target.def.name} slips aside.`, 'info'); SFX.sfxDodge(); return;
    }
    if (counter) this.counterUntil = 0;
    this.strikeReadyAt = abs + def.cooldown * Game.SEC;
    needs.stamina = clamp(needs.stamina - (def.ranged ? 4 : 9), 0, 100);
    inst.durability -= 1;
    if (inst.durability <= 0) { p.weapons = p.weapons.filter((w) => w !== inst); if (p.equippedWeapon === inst.id) this.equipWeapon(''); ST.pushLog(s, `Your ${def.name.toLowerCase()} breaks and is useless.`, 'bad'); }
    if (def.ranged) p.ammo -= def.ammoUse;
    this.applyPlayerHit(target, def, !!def.ranged, counter ? 1.6 : 1);
  }

  /** Empty-hand attack: jab → cross → hook → uppercut, or a kick, sweep or hold move. Nonlethal by design. */
  private unarmedAttack(abs: number): void {
    const s = this.state; const needs = s.player.needs; const k = this.engine.keys;
    if (needs.stamina < 5) { this.ui.toast('You are too winded to throw a punch.', 'bad'); return; }
    let moveId: CB.UnarmedMove;
    const held = this.grappleId && abs < this.grappleUntil ? this.npcRigById.get(this.grappleId) : null;
    if (held && CR.npcState(s.expansion.crime, held.id).alive) moveId = Math.random() < 0.5 ? 'knee' : 'elbow';
    else if (this.crouching) { moveId = 'sweep'; this.comboStep = 0; }
    else if (k.has('ShiftLeft') || k.has('ShiftRight') || this.engine.touchSprint) { moveId = 'hook'; this.comboStep = 0; }
    else {
      if (s.playTime < this.comboUntil && this.comboStep < CB.COMBO_CHAIN.length - 1) this.comboStep += 1; else this.comboStep = 0;
      moveId = CB.COMBO_CHAIN[this.comboStep];
    }
    this.grappleId = '';
    const mv = CB.MOVES[moveId];
    if (this.playerBlocking && !this.crouching && this.comboStep === 0 && moveId === 'jabL') {
      // Guard raised and then attack: a shove instead of a punch.
      moveId = 'push';
    }
    const real = CB.MOVES[moveId];
    const target = this.findStrikeTarget(real.reach + 0.35, false);
    const counter = abs < this.counterUntil;
    this.playerAtkPose = real.pose; this.poseOverride = null;
    this.playerAtkUntil = abs + (real.heavy ? 0.48 : 0.34);
    this.comboUntil = s.playTime + CB.COMBO_WINDOW;
    if (!target) {
      this.strikeReadyAt = abs + real.cooldown * (real.heavy ? 0.8 : 0.64) * Game.SEC;
      needs.stamina = clamp(needs.stamina - Math.round(real.stamina * 0.6), 0, 100);
      return;
    }
    this.strikeReadyAt = abs + real.cooldown * Game.SEC;
    needs.stamina = clamp(needs.stamina - real.stamina, 0, 100);
    if (counter) this.counterUntil = 0;
    void mv;
    // A trained or wary person may slip the blow.
    const n = CR.npcState(s.expansion.crime, target.id); const prof = CB.profileFor(target.def);
    if ((n.activity === 'fight' || n.activity === 'help') && abs >= (target.dodgeT ?? 0) && Math.random() < prof.skill * 0.2) {
      target.dodgeT = abs + 0.55; target.hitT = abs + 0.3;
      this.ui.toast(`${target.def.name} slips the ${real.name}.`, 'info'); SFX.sfxDodge();
      // A miss leaves the player open for a moment.
      this.strikeReadyAt = abs + real.cooldown * 0.6 * Game.SEC;
      return;
    }
    this.applyUnarmedHit(target, real, counter, abs);
  }

  /** Q: a short step back with a brief window where blows miss. */
  playerDodge(): void {
    if (!this.playing || this.driving || this.ui.isModalOpen() || this.collapsing) return;
    if (this.search) { this.cancelSearch('You break off the search.'); return; }
    const s = this.state; const needs = s.player.needs; const abs = ST.absMinute(s);
    if (abs < this.dodgeReadyAt || needs.stamina < 12) return;
    needs.stamina = clamp(needs.stamina - 12, 0, 100);
    this.dodgeUntil = abs + 0.42; this.dodgeReadyAt = abs + 0.95;
    const [fx, fz] = fwd(this.yaw); const nx = this.playerPos.x - fx * 1.5, nz = this.playerPos.z - fz * 1.5;
    if (this.worldMode !== 'prison' || this.state.player.inPrison) {
      const res = resolveCircle(this.data.colliders, nx, nz, 0.36); const b = this.data.bounds;
      this.playerPos.x = clamp(res.x, b.minX + 0.25, b.maxX - 0.25); this.playerPos.z = clamp(res.z, b.minZ + 0.25, b.maxZ - 0.25);
    }
    SFX.sfxDodge();
  }

  /** One unarmed blow landing on a person: damage, knockback, guard checks, knockdowns and their reaction. */
  private applyUnarmedHit(target: NpcRuntime, mv: CB.MoveDef, counter: boolean, abs: number): void {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, target.id);
    if (!n.alive) return;
    const prof = CB.profileFor(target.def); const inPrison = this.worldMode === 'prison'; const isGuard = !!target.def.isGuard; const name = target.def.name;
    const px = this.playerPos.x, pz = this.playerPos.z;
    const dx = target.x - px, dz = target.z - pz; const dist = Math.max(0.1, Math.hypot(dx, dz)); const ux = dx / dist, uz = dz / dist;
    this.charYaw = Math.atan2(ux, uz);
    const wasDown = n.activity === 'down'; const wasSurrender = n.activity === 'surrender';
    // Guard only works standing up. A held or surrendered person cannot block.
    const guarding = !wasDown && !wasSurrender && abs < (target.guardT ?? 0);
    let dmg = mv.dmg * (0.9 + Math.random() * 0.2) * (0.82 + s.player.needs.fitness * 0.0045);
    if (counter) dmg *= 1.7;
    if (wasDown) dmg *= 1.3;
    if (wasSurrender) dmg *= 1.15;
    if (mv.id === 'push') dmg = 0.5;
    dmg /= prof.tough * (isGuard ? 1.12 : 1);
    const blocked = guarding && Math.random() < 0.78;
    if (blocked) { dmg *= 0.22; target.guardT = Math.max(target.guardT ?? 0, abs + 0.4); }
    n.health = clamp(n.health - dmg, -20, 100); n.lastFightAbs = abs; target.hitT = abs + (blocked ? 0.34 : 0.4);
    if (blocked) SFX.sfxStagger(); else { SFX.sfxHit(); if (dmg > 8) SFX.sfxStagger(); }
    n.hostility = clamp(n.hostility + (blocked ? 14 : 26), 0, 100);
    // Shove: the target slides back unless a wall is in the way.
    const shove = blocked ? mv.shove * 0.3 : mv.shove + (counter ? 0.35 : 0);
    if (shove > 0.01 && !wasDown) {
      const nx = target.x + ux * shove, nz = target.z + uz * shove;
      if (!collides(this.data.colliders, nx, nz, 0.3, false)) { target.x = nx; target.z = nz; }
      target.x = clamp(target.x, this.data.bounds.minX + 0.3, this.data.bounds.maxX - 0.3);
      target.z = clamp(target.z, this.data.bounds.minZ + 0.3, this.data.bounds.maxZ - 0.3);
    }
    if (mv.id === 'push') {
      target.guardT = 0;
      if (n.activity === 'fight') { target.aiT = Math.max(target.aiT ?? 0, abs + 0.5); }
      return;
    }
    // Knockdown / knockout chance. Bare hands never kill; a clean heavy blow or a sweep can drop a person.
    let drop = false;
    if (!blocked) {
      const koChance = (mv.knock + (counter ? 0.32 : 0) + (wasDown ? 0.25 : 0)) * (n.health < 45 ? 1.3 : 1) * (isGuard ? 0.62 : 1) * (1 - prof.tough * 0.22);
      drop = n.health <= 0 || (n.health < 62 && Math.random() < koChance) || (mv.id === 'sweep' && Math.random() < mv.knock);
    }
    const fresh = abs - (this.hitIncidentAt.get(target.id) ?? -9999) > 25;
    if (drop) {
      n.activity = 'down'; n.downUntil = abs + (n.health < 30 ? 150 : 70) + Math.floor(Math.random() * 60); n.health = Math.max(6, n.health);
      if (fresh) {
        this.hitIncidentAt.set(target.id, abs);
        this.recordPlayerViolence({ kind: wasSurrender || wasDown ? 'assault' : 'fight', label: wasSurrender ? `${name} knocked out after surrendering` : `${name} knocked out${inPrison ? ' in the block' : ''}`, x: target.x, z: target.z, loud: mv.noise >= 0.6 && !inPrison, severity: wasSurrender ? 4 : 3, lethal: false, victimId: target.id });
        if (!inPrison) s.identity.notoriety = clamp(s.identity.notoriety + 1, 0, 100);
      }
      ST.pushLog(s, `${name} goes down${inPrison ? ' in the block' : ''}.`, 'crime'); this.ui.toast(`${name} goes down.`, 'crime');
      // Friends and family may jump in.
      for (const b of CR.bondsOf(cw, target.id)) {
        const bn = cw.npcs[b]; if (!bn || !bn.alive || bn.activity !== 'calm') continue;
        const bp = CB.profileFor(DATA.NPC_BY_ID[b]);
        if (bp.skill > 0.28 && bn.fear < 65 && Math.random() < 0.2 + bp.skill * 0.4) { bn.activity = 'help'; bn.reactionUntil = abs + 45; }
      }
      return;
    }
    if (fresh && !blocked) {
      this.hitIncidentAt.set(target.id, abs);
      this.recordPlayerViolence({ kind: wasSurrender ? 'assault' : 'fight', label: wasSurrender ? `${name} attacked after surrendering` : `Fight with ${name}${inPrison ? ' in the block' : ''}`, x: target.x, z: target.z, loud: mv.noise >= 0.6 && !inPrison, severity: wasSurrender ? 3 : 2, lethal: false, victimId: target.id });
      if (!inPrison) s.identity.reputation = clamp(s.identity.reputation - (wasSurrender ? 2 : 1), -100, 100);
    }
    n.ambushCount = n.ambushCount ?? 0;
    // Blocked: a trained blocker may answer straight away.
    if (blocked) {
      if (Math.random() < 0.2 + prof.skill * 0.5) {
        target.counterT = abs + 2.2; target.aiT = 0;
        if (n.activity === 'calm' || n.activity === 'surrender') { n.activity = 'fight'; n.reactionUntil = abs + 45; }
        this.ui.toast(`${name} catches the blow and swings back.`, 'bad');
      }
      return;
    }
    if (isGuard) { n.activity = 'fight'; n.reactionUntil = abs + 90; target.aiT = Math.min(target.aiT ?? abs, abs + 0.6); return; }
    const p = target.def.personality;
    n.fear = clamp(n.fear + 18, 0, 100);
    if (n.activity === 'fight' || n.activity === 'help') {
      // Retreat: hurt and frightened fighters back off instead of swinging until they drop.
      if (n.health < 30 && n.fear > 40 && Math.random() < 0.35) { n.activity = 'flee'; n.reactionUntil = abs + 20 + Math.random() * 10; this.ui.toast(`${name} backs off.`, 'info'); }
      return;
    }
    const nerve = (n.hostility / 100) * 0.5 + p.aggression * 0.5 + prof.skill * 0.3 - n.fear / 170 + (inPrison ? 0.15 : 0) + (n.health > 55 ? 0.08 : -0.22);
    if (n.health < 40 && n.fear > 50 && Math.random() < 0.5) {
      n.activity = 'surrender'; n.reactionUntil = abs + 75;
      ST.pushLog(s, `${name} raises both hands.`, 'info'); this.ui.toast(`${name} puts their hands up.`, 'info');
    } else if (wasSurrender) {
      n.activity = Math.random() < 0.5 ? 'flee' : 'hide'; n.reactionUntil = abs + 25 + Math.random() * 10;
    } else if (nerve > 0.48 && Math.random() < 0.5 + nerve * 0.35) {
      n.activity = 'fight'; n.reactionUntil = abs + 45; target.aiT = abs + 0.85;
      this.ui.toast(`${name} squares up.`, 'info');
    } else {
      n.activity = Math.random() < 0.5 ? 'flee' : 'hide'; n.reactionUntil = abs + 20 + Math.random() * 12;
      if (Math.random() < 0.45) this.npcCallForHelp(target, n, abs);
    }
  }

  /** Shout, call friends and guards. Allies step in, guards come running, others get out of the way. */
  private npcCallForHelp(rt: NpcRuntime, n: NpcCrimeState, abs: number): void {
    const cw = this.state.expansion.crime; const inPrison = this.worldMode === 'prison';
    const list = inPrison ? this.prisonNpcs : this.cityNpcs; let helped = 0;
    const ownFaction = RIOT.factionOf(cw.riot, rt.id);
    for (const o of list) {
      if (o.id === rt.id || !o.active || !o.rig.group.visible) continue;
      if (Math.hypot(o.x - rt.x, o.z - rt.z) > 14) continue;
      const on = cw.npcs[o.id]; if (!on || !on.alive || on.activity === 'down' || on.activity === 'fight' || on.activity === 'help' || on.activity === 'surrender') continue;
      const prof = CB.profileFor(o.def);
      const ally = CR.isBonded(cw, o.id, rt.id) || (!!ownFaction && RIOT.factionOf(cw.riot, o.id) === ownFaction);
      if ((ally && prof.skill > 0.2) || (on.hostility > 30 && prof.skill > 0.35)) { on.activity = 'help'; on.reactionUntil = abs + 45; o.aiT = abs + 1.2; helped++; }
      else if (o.def.isGuard) { on.activity = 'fight'; on.reactionUntil = abs + 70; o.aiT = abs + 0.8; helped++; }
    }
    void n;
    if (helped) this.ui.toast(inPrison ? 'Voices rise around you.' : 'Someone shouts for help.', 'bad');
  }

  /** Pose for a fighting NPC: hit reaction, raised guard, their own swing, or surrender. */
  private npcPose(rt: NpcRuntime, n: NpcCrimeState, abs: number, base: HumanoidPose): HumanoidPose {
    if (!n.alive || n.activity === 'down') return base;
    if (abs < (rt.hitT ?? 0)) return abs < (rt.guardT ?? 0) ? 'blockHit' : 'stagger';
    if (n.activity === 'surrender') return 'surrender';
    if (n.activity === 'fight' || n.activity === 'help') {
      if (abs < (rt.atkT ?? 0)) return 'attack';
      if (abs < (rt.guardT ?? 0)) return 'block';
    }
    return base;
  }

  // ── Stealth takedowns and finishing moves ────────────────────────────
  /** T (context): grab the nearest person. Unaware targets are taken down silently and tied up; aware ones fight back if the grab fails. */
  playerTakedown(): void {
    if (!this.playing || this.driving || this.ui.isModalOpen() || this.collapsing || this.cinematic) return;
    if (this.search) { this.cancelSearch('You break off the search.'); return; }
    const s = this.state; const p = s.player; const abs = ST.absMinute(s); const cw = s.expansion.crime;
    if (abs < this.takedownReadyAt) return;
    const target = this.findStrikeTarget(2.4, false);
    if (!target) { this.ui.toast('There is nobody close enough to grab.', 'info'); return; }
    const n = CR.npcState(cw, target.id); if (!n.alive) return;
    if (n.activity === 'down' || n.activity === 'surrender') { this.playerFinish(); return; }
    if (p.needs.stamina < 8) { this.ui.toast('You are too winded to grab anyone.', 'bad'); return; }
    const prof = CB.profileFor(target.def); const inPrison = this.worldMode === 'prison';
    const dx = target.x - this.playerPos.x, dz = target.z - this.playerPos.z; const d = Math.max(0.1, Math.hypot(dx, dz));
    const [tfx, tfz] = fwd(target.yaw); const toPx = -dx / d, toPz = -dz / d;
    const tDot = tfx * toPx + tfz * toPz;                       // how much the target faces the player
    const behind = tDot < 0.35;
    const unawareState = n.activity === 'calm' || n.activity === 'hide';
    const unaware = unawareState && (behind || (this.crouching && tDot < 0.85));
    const chance = CB.takedownChance({ unaware, behind, skill: prof.skill, size: prof.size, fear: n.fear, health: n.health, fitness: p.needs.fitness, crouching: this.crouching, darkness: 0 });
    const indoor = this.worldMode === 'interior';
    const td = CB.pickTakedown({ behind, unaware, indoor, size: prof.size, lastId: this.lastTakedownId });
    this.lastTakedownId = td.id;
    p.needs.stamina = clamp(p.needs.stamina - 8, 0, 100);
    this.takedownReadyAt = abs + 4.2;
    this.comboStep = 0; this.counterUntil = 0;
    const success = Math.random() < chance;
    this.startCinematic('takedown', target, td.playerPose, td.victimPose, td.duration, behind ? 'side' : 'push', () => { this.resolveTakedown(target, td, success, unaware, inPrison, abs); });
  }

  private resolveTakedown(target: NpcRuntime, td: CB.TakedownDef, success: boolean, unaware: boolean, inPrison: boolean, _abs0: number): void {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, target.id); const abs = ST.absMinute(s); const name = target.def.name; const cx = target.x, cz = target.z;
    if (!n.alive) return; const isGuard = !!target.def.isGuard;
    if (success) {
      const tied = td.restrain && !isGuard;
      n.activity = 'down';
      n.downUntil = Math.max(n.downUntil, abs + (unaware ? 120 : 90) + Math.floor(Math.random() * 60));
      if (tied) n.boundUntil = Math.max(n.boundUntil ?? 0, abs + 300 + Math.floor(Math.random() * 240));
      n.health = Math.max(8, n.health - (unaware ? 6 : 14)); n.fear = clamp(n.fear + 26, 0, 100); n.hostility = clamp(n.hostility + (isGuard ? 40 : 30), 0, 100);
      n.ambushCount = (n.ambushCount ?? 0) + 1; n.lastFightAbs = abs; n.reactionUntil = 0;
      const sawPlayer = !unaware || n.posterAwareness > 0.5 || n.hostility > 20;
      const district = inPrison ? 'Blackridge Penitentiary' : this.manhuntDistrict(cx, cz);
      // The victim always remembers. Whether the police ever hear about it depends on what they saw.
      CR.addMemory(n, { abs, day: s.time.day, kind: 'fight', text: unaware ? (sawPlayer ? 'The player jumped them from behind and tied them up.' : 'Someone jumped them from behind. They never saw the face.') : 'The player overpowered them and left them on the ground.', strength: 0.9, confidence: sawPlayer ? 0.85 : 0.45, reported: false });
      if (!inPrison) {
        // A quiet incident on file. Nobody has found it yet; the victim reports it when they come round.
        const inc = CR.recordViolence(cw, s, this.crimeCtx(), { kind: 'fight', label: `${name} found bound and beaten${tied ? '' : ' (knocked out)'}`, x: cx, z: cz, loud: false, severity: tied ? 3 : 2, lethal: false, byPlayer: true, victimId: target.id, district, witnesses: [] });
        if (sawPlayer && n.reportAt <= abs) { n.reportAt = abs + 22 + Math.floor(Math.random() * 55); n.reportKind = 'incident'; n.reportIncidentId = inc.id; n.reportDistrict = district; }
        s.identity.notoriety = clamp(s.identity.notoriety + 1, 0, 100);
        if (!unaware) s.identity.reputation = clamp(s.identity.reputation - 1, -100, 100);
      } else {
        cw.prisonRep = clamp(cw.prisonRep + (isGuard ? 6 : 2), -100, 100);
        if (isGuard) { s.player.prison.security = clamp(s.player.prison.security + 0.04, 0, 1); }
      }
      const rel = s.relationships[target.id]; if (rel) { rel.trust -= unaware ? 12 : 20; rel.suspicion = clamp(rel.suspicion + 15, 0, 100); }
      ST.pushLog(s, `${name}: ${td.line}${tied ? ' They are tied up.' : ''}`, 'crime');
      this.ui.toast(unaware ? `${name} never made a sound.` : `${name} is down.`, 'crime');
      // Seen by someone? Then it is an incident with witnesses; unseen, the block and the street stay quiet.
      this.recordTakedownWitnesses(target, cx, cz, inPrison, tied);
      this.saveAuto();
    } else {
      n.hostility = clamp(n.hostility + 22, 0, 100); n.fear = clamp(n.fear + 8, 0, 100); n.lastFightAbs = abs;
      this.ui.toast(`${name} breaks free.`, 'bad'); ST.pushLog(s, `${name} twists out of the hold.`, 'crime');
      if (!isGuard && n.health < 35 && n.fear > 55 && Math.random() < 0.4) { n.activity = 'surrender'; n.reactionUntil = abs + 50; }
      else { n.activity = 'fight'; n.reactionUntil = abs + 60; }
      this.npcCallForHelp(target, n, abs);
      target.aiT = abs + 0.9;
      this.recordPlayerViolence({ kind: 'fight', label: `${name} broke free from a grab${inPrison ? ' in the block' : ''}`, x: cx, z: cz, loud: false, severity: 2, lethal: false, victimId: target.id });
    }
  }

  /** A takedown in front of others becomes a witnessed incident. With no witnesses, nothing is reported now. */
  private recordTakedownWitnesses(target: NpcRuntime, x: number, z: number, inPrison: boolean, tied: boolean): void {
    const cw = this.state.expansion.crime; const radius = inPrison ? 12 : 8;
    const list = inPrison ? this.prisonNpcs : this.cityNpcs;
    const others = list.filter((rt) => rt.active && rt.id !== target.id && rt.rig.group.visible && Math.hypot(rt.x - x, rt.z - z) <= radius && CR.npcState(cw, rt.id).alive);
    if (!others.length) return;
    this.recordPlayerViolence({ kind: 'fight', label: tied ? `${target.def.name} tied up and left${inPrison ? ' in the block' : ''}` : `${target.def.name} taken down${inPrison ? ' in the block' : ''}`, x, z, loud: false, severity: tied ? 3 : 2, lethal: false, victimId: target.id });
  }

  /** X (finish): choose what happens to a downed or surrendering person. Never automatic. */
  playerFinish(): void {
    if (!this.playing || this.driving || this.ui.isModalOpen() || this.collapsing || this.cinematic) return;
    if (this.search) { this.cancelSearch('You break off the search.'); return; }
    const s = this.state; const cw = s.expansion.crime; const abs = ST.absMinute(s);
    const target = this.findStrikeTarget(2.35, false);
    const n = target ? CR.npcState(cw, target.id) : null;
    if (!target || !n || !n.alive || (n.activity !== 'down' && n.activity !== 'surrender')) { this.ui.toast('There is nobody helpless within reach.', 'info'); return; }
    const name = target.def.name; const bound = (n.boundUntil ?? 0) > abs; const surrendered = n.activity === 'surrender';
    const choices: DialogueChoice[] = [];
    choices.push({ label: 'Leave them where they are', action: () => { this.ui.closeModal(); } });
    if (!bound && !surrendered) {
      choices.push({ label: 'Tie them up and leave them', desc: 'Nonlethal. They stay out of action for hours and cannot follow, warn anyone, or fight.', action: () => {
        n.boundUntil = Math.max(n.boundUntil ?? 0, abs + 300 + Math.floor(Math.random() * 240)); n.downUntil = Math.max(n.downUntil, n.boundUntil); n.reactionUntil = 0;
        this.ui.closeModal(); ST.pushLog(s, `Tied up ${name} and left them.`, 'crime'); this.ui.toast(`${name} is tied up.`, 'crime');
        this.recordTakedownWitnesses(target, target.x, target.z, this.worldMode === 'prison', true); this.saveAuto();
      } });
    }
    choices.push({ label: 'Finish it — lethal', desc: 'A finishing move. Kills them. This is murder even if nobody saw it yet.', danger: true, action: () => { this.ui.closeModal(); this.startExecution(target); } });
    const html = surrendered
      ? `<p><strong>${this.escapeHtml(name)}</strong> has both hands up. They are not fighting any more.</p><p>You can walk away, or you can end it here.</p>`
      : `<p><strong>${this.escapeHtml(name)}</strong> is down and not moving${bound ? ', tied up' : ''}.</p><p>You can walk away, tie them up${bound ? ' (already done)' : ''}, or end it here.</p>`;
    this.ui.openChoiceModal({ kicker: 'They are helpless', title: `${name} is ${surrendered ? 'surrendering' : 'down'}`, html, choices, danger: true });
  }

  /** Play a fictional finishing move, then kill the victim. The player chose this. */
  private startExecution(target: NpcRuntime): void {
    const s = this.state; const p = s.player; const abs = ST.absMinute(s); const cw = s.expansion.crime;
    const wdef = p.equippedWeapon ? WP.WEAPON_DEFS[p.equippedWeapon] : null;
    const method = CB.finishMethodOf(p.equippedWeapon, wdef ? { category: wdef.category, lethal: wdef.lethal, ranged: wdef.ranged } : null);
    const env: CB.FinishEnv = this.worldMode === 'prison' ? 'prison' : this.worldMode === 'interior' ? 'indoor' : 'street';
    const ex = CB.pickExecution({ method, env, lastId: this.lastExecId }); this.lastExecId = ex.id;
    const n = CR.npcState(cw, target.id); const bound = (n.boundUntil ?? 0) > abs; const surrendered = n.activity === 'surrender'; const name = target.def.name;
    this.startCinematic('execution', target, ex.playerPose, ex.victimPose, ex.duration, ex.camera, () => {
      if (!n.alive) return;
      const gun = ex.sfx === 'gunshot' && method === 'firearm';
      if (gun) { p.ammo = Math.max(0, p.ammo - 1); }
      // The weapon in hand is the weapon that does it; bare hands use fists.
      const used = wdef ?? WP.FISTS;
      this.killNpc(target, used, true, { cause: ex.cause + (bound ? ' (bound)' : surrendered ? ' (surrendering)' : ''), loud: gun });
      this.ui.toast(`${ex.name}. ${ex.line}`, 'crime'); ST.pushLog(s, `Finishing move — ${ex.name}: ${name}.`, 'crime');
      if (bound || surrendered) { s.identity.reputation = clamp(s.identity.reputation - 4, -100, 100); s.identity.notoriety = clamp(s.identity.notoriety + 2, 0, 100); if (this.worldMode === 'prison') { cw.prisonRep = clamp(cw.prisonRep - 4, -100, 100); } }
      this.saveAuto();
    });
  }

  /** Start a short staged scene between the player and one NPC. Movement and attacks are locked while it plays. */
  private startCinematic(kind: 'takedown' | 'execution', target: NpcRuntime, playerPose: HumanoidPose, victimPose: HumanoidPose, dur: number, cam: string, onDone: () => void): void {
    if (this.cinematic) return;
    const abs = ST.absMinute(this.state);
    const dx = target.x - this.playerPos.x, dz = target.z - this.playerPos.z; const d = Math.max(0.1, Math.hypot(dx, dz)); const ux = dx / d, uz = dz / d;
    const gap = playerPose === 'choke' ? 0.85 : 1.05;
    this.playerPos.x = target.x - ux * gap; this.playerPos.z = target.z - uz * gap;
    this.charYaw = Math.atan2(ux, uz); this.yaw = this.charYaw;
    target.yaw = Math.atan2(-ux, -uz);
    this.cinematic = { kind, targetId: target.id, t: 0, dur, playerPose, victimPose, cam, onDone };
    this.comboStep = 0; this.counterUntil = 0; this.grappleId = ''; this.playerAtkUntil = 0; this.poseUntil = 0;
    this.strikeReadyAt = abs + dur * 1.15;
    SFX.sfxDodge();
  }

  /** Advance the takedown or finishing scene: keep both characters lined up and in pose, accent the hit, then resolve. */
  private updateCinematic(dt: number): void {
    const c = this.cinematic; if (!c) return;
    c.t += dt;
    const rt = this.npcRigById.get(c.targetId);
    const u = Math.min(1, c.t / c.dur);
    if (rt) {
      const dx = rt.x - this.playerPos.x, dz = rt.z - this.playerPos.z; const d = Math.max(0.1, Math.hypot(dx, dz)); const ux = dx / d, uz = dz / d;
      const gap = (c.playerPose === 'choke' ? 0.85 : 1.05) - Math.sin(u * Math.PI) * 0.16;
      this.playerPos.x = rt.x - ux * gap; this.playerPos.z = rt.z - uz * gap;
      this.charYaw = Math.atan2(ux, uz); this.yaw = this.charYaw;
      rt.rig.group.visible = true; rt.rig.group.position.set(rt.x, 0.05, rt.z); rt.rig.group.rotation.set(0, rt.yaw, 0);
      rt.rig.setPose(u > 0.85 && c.kind === 'takedown' ? 'stagger' : c.victimPose); rt.rig.update(dt, 0);
      if (!c.hit && u > 0.5) { c.hit = true; SFX.sfxHit(); }
    }
    this.playerRig.group.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.group.rotation.y = this.charYaw;
    this.playerRig.setPose(c.playerPose); this.playerRig.update(dt, 0);
    if (c.t >= c.dur) { const done = c.onDone; this.cinematic = null; this.poseUntil = 0; done(); }
  }

  // ── Body searching, looting and storage ────────────────────────────────
  /** True when this person can be searched: dead, knocked out, tied up or surrendered. */
  private searchable(n: NpcCrimeState | undefined): boolean {
    if (!n) return false;
    if (!n.alive) return true;
    return n.activity === 'down' || n.activity === 'surrender' || (n.boundUntil ?? 0) > ST.absMinute(this.state);
  }

  /** Touch Search button: search whoever the current target is. */
  searchCurrent(): void {
    if (!this.playing || !this.target || this.target.kind !== 'npc') return;
    this.beginSearch(this.target.id);
  }

  /** Start the search action: step in, face the person, play the pose, then open their items. */
  private beginSearch(id: string): void {
    if (!this.playing || this.driving || this.ui.isModalOpen() || this.collapsing || this.cinematic || this.search) return;
    const rt = this.npcRigById.get(id); if (!rt) return;
    const n = CR.npcState(this.state.expansion.crime, id);
    if (!this.searchable(n)) { this.ui.toast('There is nothing to search right now.', 'info'); return; }
    const dx = rt.x - this.playerPos.x, dz = rt.z - this.playerPos.z; const d = Math.max(0.1, Math.hypot(dx, dz)); const ux = dx / d, uz = dz / d;
    const gap = 1.02;
    if (d > gap) {
      const res = resolveCircle(this.data.colliders, rt.x - ux * gap, rt.z - uz * gap, 0.34);
      const b = this.data.bounds;
      this.playerPos.x = clamp(res.x, b.minX + 0.25, b.maxX - 0.25); this.playerPos.z = clamp(res.z, b.minZ + 0.25, b.maxZ - 0.25);
    }
    this.charYaw = Math.atan2(ux, uz); this.yaw = this.charYaw;
    this.crouching = false; this.comboStep = 0; this.counterUntil = 0; this.playerAtkUntil = 0; this.poseUntil = 0; this.grappleId = '';
    const standing = n.alive && n.activity !== 'down';
    this.search = { npcId: id, t: 0, dur: standing ? 2.0 : 2.2, nextWatch: 0.2 };
    this.target = null;
    SFX.sfxDodge();
    if (standing) this.ui.toast(`You reach for ${rt.def.name}'s pockets.`, 'info');
  }

  /** Advance the search action. It ends early if the target wakes up, gets up or moves out of reach. */
  private updateSearch(dt: number): void {
    const s = this.search; if (!s) return;
    const rt = this.npcRigById.get(s.npcId); const n = this.state.expansion.crime.npcs[s.npcId];
    const ok = !!rt && rt.active && rt.rig.group.visible && this.searchable(n) && Math.hypot(rt.x - this.playerPos.x, rt.z - this.playerPos.z) <= 3.4;
    if (!ok) { this.cancelSearch('You stop searching.'); return; }
    s.t += dt;
    if (s.t >= s.nextWatch) {
      s.nextWatch = s.t + 0.3;
      if (this.searchInterrupted(rt, n)) return;
    }
    if (s.t >= s.dur) { this.search = null; this.finishSearch(s.npcId); }
  }

  /**
   * Living people who see the search while it runs. A guard, an officer or an aggressive onlooker
   * stops it on the spot; others may bolt and remember it. The person being searched is ignored.
   */
  private searchInterrupted(rt: NpcRuntime, n: NpcCrimeState): boolean {
    if (!this.search) return false;
    if (this.isInvisible()) return false;
    const s = this.state; const cw = s.expansion.crime; const abs = ST.absMinute(s);
    const inPrison = this.worldMode === 'prison'; const dead = !n.alive; const name = rt.def.name;
    const people = inPrison ? this.prisonNpcs : this.cityNpcs;
    for (const o of people) {
      if (o === rt || o.ambient || !o.active || !o.rig.group.visible) continue;
      const on = CR.npcState(cw, o.id); if (!on.alive || on.activity === 'down' || on.activity === 'surrender' || on.boundUntil > abs) continue;
      if (Math.hypot(o.x - rt.x, o.z - rt.z) > 6.5) continue;
      const guard = !!o.def.isGuard || o.id === 'dana'; const anger = o.def.personality?.aggression ?? 0.4;
      const confront = guard || (!dead && anger > 0.6 && on.fear < 55 && Math.random() < 0.5);
      if (confront) {
        on.activity = 'fight'; on.reactionUntil = abs + 60; o.aiT = abs + 0.7;
        on.suspicious = clamp(on.suspicious + 18, 0, 100); on.fear = clamp(on.fear + 8, 0, 100);
        CR.addMemory(on, { abs, day: s.time.day, kind: 'crime', text: dead ? `Caught the player going through ${name}'s body.` : `Caught the player going through ${name}'s pockets.`, strength: 70, confidence: 85, reported: false });
        const rel = s.relationships[o.id]; if (rel) rel.suspicion = clamp(rel.suspicion + 14, 0, 100);
        ST.pushLog(s, dead ? `${o.def.name} catches you searching ${name}'s body.` : `${o.def.name} catches you going through ${name}'s pockets.`, 'bad');
        this.cancelSearch(guard ? `${o.def.name} grabs your arm. The search is over.` : `${o.def.name} pulls you away from ${name}.`);
        // The search never finished, so nothing was taken: this is only an attempted search on file.
        if (!n.searchedOnce) {
          const inc = this.recordPlayerViolence({ kind: 'assault', label: dead ? `Tried to search the body of ${name}` : `Tried to go through ${name}'s pockets`, x: rt.x, z: rt.z, loud: false, severity: 2, lethal: false, victimId: rt.id });
          if (inc && !inPrison) inc.evidence = clamp(inc.evidence + 0.08, 0, 1);
        }
        return true;
      }
      if (on.activity === 'calm' && Math.random() < 0.3) {
        on.activity = 'flee'; on.reactionUntil = abs + 14 + Math.random() * 10; on.fear = clamp(on.fear + 18, 0, 100); on.suspicious = clamp(on.suspicious + 8, 0, 100);
        if (on.memories.length < 12) CR.addMemory(on, { abs, day: s.time.day, kind: 'crime', text: `Saw the player start going through ${name}'s pockets.`, strength: 50, confidence: 70, reported: false });
        this.ui.toast(`${o.def.name} sees you and backs away.`, 'bad');
      }
    }
    return false;
  }

  private cancelSearch(msg: string): void {
    if (!this.search) return;
    this.search = null; this.poseUntil = 0;
    this.ui.toast(msg, 'info');
  }

  private finishSearch(id: string): void {
    const rt = this.npcRigById.get(id); const n = this.state.expansion.crime.npcs[id]; if (!rt || !n) return;
    this.searchWitnesses(rt, n);
    this.openLootFor('npc', id);
  }

  /** People nearby notice the search: suspicion, fear, reports, fights or flight, and a quiet incident on file. */
  private searchWitnesses(rt: NpcRuntime, n: NpcCrimeState): void {
    const s = this.state; const cw = s.expansion.crime; const abs = ST.absMinute(s);
    const inPrison = this.worldMode === 'prison'; const dead = !n.alive; const name = rt.def.name;
    const first = !n.searchedOnce; n.searchedOnce = true;
    const people = this.isInvisible() ? [] : (inPrison ? this.prisonNpcs : this.cityNpcs);
    const radius = inPrison ? 11 : 10;
    let noticed = 0;
    for (const o of people) {
      if (o === rt || o.ambient || !o.active || !o.rig.group.visible) continue;
      const on = CR.npcState(cw, o.id); if (!on.alive || on.activity === 'down' || on.activity === 'surrender') continue;
      if (Math.hypot(o.x - rt.x, o.z - rt.z) > radius) continue;
      const guard = !!o.def.isGuard || o.id === 'dana'; const anger = o.def.personality?.aggression ?? 0.4;
      noticed++;
      on.suspicious = clamp(on.suspicious + (first ? 14 : 6), 0, 100);
      on.fear = clamp(on.fear + 6, 0, 100);
      if (on.activity === 'calm') {
        if (guard) { on.activity = 'fight'; on.reactionUntil = abs + 60; o.aiT = abs + 0.9; }
        else if (anger > 0.55 && on.fear < 45 && !dead && Math.random() < 0.35) { on.activity = 'fight'; on.reactionUntil = abs + 40; o.aiT = abs + 1.3; }
        else if (Math.random() < 0.55) { on.activity = 'flee'; on.reactionUntil = abs + 14 + Math.random() * 10; }
      } else if (on.activity === 'fight' || on.activity === 'help') { on.reactionUntil = Math.max(on.reactionUntil, abs + 30); }
      const rel = s.relationships[o.id]; if (rel) rel.suspicion = clamp(rel.suspicion + (first ? 10 : 4), 0, 100);
      CR.addMemory(on, { abs, day: s.time.day, kind: 'crime', text: dead ? `Saw the player go through ${name}'s body.` : `Saw the player go through ${name}'s pockets.`, strength: 55, confidence: 70, reported: false });
    }
    const district = inPrison ? '' : this.manhuntDistrict(rt.x, rt.z);
    const publicSpot = !inPrison;
    if (first) {
      ST.pushLog(s, dead ? `You search ${name}'s body.` : `You search ${name}.`, 'crime');
      if (!inPrison || noticed > 0) {
        const inc = this.recordPlayerViolence({ kind: 'robbery', label: dead ? `Searched the body of ${name}${publicSpot ? ' in public' : ''}` : `Went through ${name}'s pockets`, x: rt.x, z: rt.z, loud: false, severity: dead ? 3 : 2, lethal: false, victimId: rt.id });
        // A public place gives the police extra evidence to work from.
        if (inc && publicSpot) inc.evidence = clamp(inc.evidence + 0.12, 0, 1);
        // A victim who wakes up remembers the hands in their pockets and reports it later.
        if (inc && n.alive && n.hostility > 15 && n.reportAt <= abs && (n.reportKind === '' || n.reportKind === 'sighting')) {
          n.reportAt = abs + 18 + Math.floor(Math.random() * 35); n.reportKind = 'incident'; n.reportIncidentId = inc.id; n.reportDistrict = district;
        }
        if (inPrison && !dead && n.alive) cw.prisonRep = clamp(cw.prisonRep - 2, -100, 100);
      }
      if (noticed === 0 && inPrison) ST.pushLog(s, 'Nobody is close enough to see it.', 'info');
      if (noticed > 0) this.ui.toast(noticed === 1 ? 'Someone saw you do it.' : `${noticed} people saw you do it.`, 'bad');
    }
  }

  /** Open (or refresh) the search / storage panel for one source. */
  private openLootFor(kind: 'npc' | 'storage' | 'drop', key: string): void {
    const same = this.loot && this.loot.kind === kind && this.loot.key === key;
    this.loot = { kind, key, sel: same ? this.loot!.sel : '', bagSel: same ? this.loot!.bagSel : '', inspect: same ? this.loot!.inspect : '' };
    this.refreshLoot();
    this.saveAuto();
  }

  private lootSource(): NpcInvItem[] | null {
    const l = this.loot; if (!l) return null; const cw = this.state.expansion.crime;
    if (l.kind === 'npc') return cw.npcs[l.key]?.inv ?? null;
    if (l.kind === 'storage') return cw.storage[l.key]?.items ?? null;
    return cw.drops[l.key]?.items ?? null;
  }

  private storageLabel(key: string): string {
    const s = this.state;
    if (key === 'cell') return 'Cell Footlocker';
    if (key.startsWith('prop:')) { const p = s.properties.find((x) => x.id === key.slice(5)); return (p?.name ?? 'Home') + ' Trunk'; }
    if (key.startsWith('biz:')) { const b = s.businesses.find((x) => x.id === key.slice(4)); return (b?.name ?? 'Business') + ' Storage'; }
    if (key.startsWith('trunk:')) { const v = s.vehicles.find((x) => x.id === key.slice(6)); return (v?.name ?? 'Vehicle') + ' Trunk'; }
    return 'Storage';
  }

  /** Open a storage container: a home trunk, business shelves, a vehicle trunk or the cell footlocker. */
  openStorageKey(key: string): void {
    if (!key || !this.playing || this.driving || this.ui.isModalOpen()) return;
    const cw = this.state.expansion.crime; if (!cw) return;
    const name = this.storageLabel(key);
    if (!cw.storage[key]) cw.storage[key] = { name, items: [] };
    else cw.storage[key].name = name;
    this.openLootFor('storage', key);
  }

  /** Open a lootable container (bin, crate, locker, drawer, wardrobe…). Contents roll once, then persist. */
  openContainer(data: string): void {
    if (!data || !this.playing || this.driving || this.ui.isModalOpen()) return;
    const parts = data.split('|'); const key = parts[0] || ''; const label = parts[1] || 'Container'; const kind = parts[2] || 'trash'; const rich = Number(parts[3]) || 0;
    const cw = this.state.expansion.crime; if (!cw || !key) return;
    const name = label.charAt(0).toUpperCase() + label.slice(1);
    if (!cw.storage[key]) cw.storage[key] = { name, items: CONTAINER.containerLoot(key, kind as CONTAINER.ContainerKind, { rich }) };
    else cw.storage[key].name = name;
    this.openLootFor('storage', key);
  }

  /** Pose for the player while the search / storage panel is open: reaching down, or holding an item up to look at it. */
  private applyLootPose(): void {
    const l = this.loot; if (!l) return;
    let pose: HumanoidPose | null = null;
    if (l.kind === 'npc') {
      const n = this.state.expansion.crime.npcs[l.key];
      pose = l.inspect ? 'inspect' : (!n || !n.alive ? 'searchDead' : (n.activity === 'down' ? 'searchLow' : 'searchHigh'));
    } else if (l.inspect) pose = 'inspect';
    if (pose && this.playerRig.pose !== pose) this.playerRig.setPose(pose);
  }

  private kilos(): number {
    const p = this.state.player;
    return LOOT.bagWeight(p.inventory, p.weapons, p.armor, p.ammo);
  }

  private lootRowVM(it: NpcInvItem, uid: string, category: LootKind, sel: boolean): LootRowVM {
    const parts: string[] = [];
    if (it.slot === 'cash') parts.push('ready to take'); else parts.push(`qty ${it.qty}`);
    const w = LOOT.lootItemWeight(it);
    parts.push(w > 0 ? `${w.toFixed(2)} kg` : 'no weight');
    parts.push(`$${LOOT.lootStackValue(it)}`);
    if (it.cond != null) { const d = WP.WEAPON_DEFS[it.id]; parts.push(`condition ${it.cond}${d ? '/' + d.maxDurability : ''}`); }
    return { uid, name: it.name, glyph: it.glyph || '📦', category: LOOT.lootKindLabel(category), desc: it.desc, qty: it.qty, weight: w, value: LOOT.lootStackValue(it), cond: it.cond, meta: parts.join(' · '), sel };
  }

  /** The player's side of the panel: bag items, weapons, worn protection and rounds. */
  private bagRows(selUid: string): LootRowVM[] {
    const p = this.state.player; const rows: LootRowVM[] = [];
    for (const it of p.inventory) {
      const row = LOOT.itemFromBag(it); const uid = 'bag:' + it.id;
      const usable = it.kind === 'food' || it.id === 'bandage' || it.id === 'painkillers' || it.id === 'first_aid' || CM.isUsable(it.id);
      rows.push({ ...this.lootRowVM(row, uid, row.category, uid === selUid), use: usable });
    }
    p.weapons.forEach((w, i) => {
      const row = LOOT.weaponLootItem(w); if (!row) return; const uid = 'bw:' + i;
      rows.push({ ...this.lootRowVM(row, uid, row.category, uid === selUid), equip: p.equippedWeapon !== w.id && w.durability > 0 });
    });
    if (p.armor) { const row = LOOT.weaponLootItem(p.armor); if (row) rows.push(this.lootRowVM(row, 'ba:0', row.category, 'ba:0' === selUid)); }
    if (p.ammo > 0) { const row = LOOT.ammoLootItem(p.ammo); rows.push(this.lootRowVM(row, 'bm:ammo', row.category, 'bm:ammo' === selUid)); }
    return rows;
  }

  /** Resolve one row of the player's bag so it can be stored or dropped. */
  private bagItemByUid(uid: string): { item: NpcInvItem; remove: () => void } | null {
    const p = this.state.player;
    if (uid.startsWith('bag:')) {
      const id = uid.slice(4); const it = p.inventory.find((x) => x.id === id); if (!it) return null;
      const row = LOOT.itemFromBag(it); row.uid = uid;
      return { item: row, remove: () => { ST.removeItem(p.inventory, id, it.qty); } };
    }
    if (uid.startsWith('bw:')) {
      const i = Number(uid.slice(3)); const w = p.weapons[i]; if (!w) return null;
      const row = LOOT.weaponLootItem(w); if (!row) return null; row.uid = uid;
      return { item: row, remove: () => { p.weapons.splice(i, 1); if (p.equippedWeapon === row.id) this.equipWeapon(''); } };
    }
    if (uid === 'ba:0') {
      if (!p.armor) return null; const row = LOOT.weaponLootItem(p.armor); if (!row) return null; row.uid = uid;
      return { item: row, remove: () => { p.armor = null; } };
    }
    if (uid === 'bm:ammo') {
      if (p.ammo <= 0) return null; const row = LOOT.ammoLootItem(p.ammo); row.uid = uid;
      return { item: row, remove: () => { p.ammo = 0; } };
    }
    return null;
  }

  private pushStack(list: NpcInvItem[], item: NpcInvItem): void {
    const ex = item.slot === 'item' ? list.find((i) => i.slot === 'item' && i.id === item.id) : undefined;
    if (ex) { ex.qty += item.qty; return; }
    item.uid = 'p' + (list.length + 1).toString(36) + Math.floor(Math.random() * 1679616).toString(36);
    list.push(item);
  }

  /** Move one row from the open source into the player's inventory. Cash and rounds go into the pocket money and ammo stock. */
  private takeLoot(uid: string, quiet: boolean): boolean {
    const list = this.lootSource(); if (!list) return false;
    const idx = list.findIndex((i) => i.uid === uid); if (idx < 0) return false;
    const it = list[idx]; const p = this.state.player;
    if (it.slot === 'cash') {
      p.cash = Math.round((p.cash + it.qty) * 100) / 100; list.splice(idx, 1);
      if (!quiet) this.ui.toast(`You pocket $${it.qty}.`, 'money');
      return true;
    }
    if (it.slot === 'ammo') {
      const capA = LOOT.carryCapacity(p.needs.fitness);
      if (this.kilos() + it.qty * LOOT.AMMO_ROUND_KG > capA + 0.001) { if (!quiet) this.ui.toast(`Too heavy. You can carry ${capA.toFixed(1)} kg.`, 'bad'); return false; }
      p.ammo += it.qty; list.splice(idx, 1);
      if (!quiet) this.ui.toast(`You take ${it.qty} rounds.`, 'info');
      return true;
    }
    const w = LOOT.lootItemWeight(it); const cap = LOOT.carryCapacity(p.needs.fitness);
    if (this.kilos() + w > cap + 0.001) { if (!quiet) this.ui.toast(`Too heavy. You can carry ${cap.toFixed(1)} kg.`, 'bad'); return false; }
    if (it.slot === 'weapon') {
      const d = WP.WEAPON_DEFS[it.id]; if (!d) return false;
      if (d.slot === 'body') {
        if (p.armor) { if (!quiet) this.ui.toast('You are already wearing protection. Store or drop it first.', 'bad'); return false; }
        p.armor = { id: d.id, durability: it.cond ?? d.maxDurability };
      } else {
        if (p.weapons.some((x) => x.id === d.id)) { if (!quiet) this.ui.toast(`You already carry a ${d.name}.`, 'info'); return false; }
        p.weapons.push({ id: d.id, durability: it.cond ?? d.maxDurability });
      }
      list.splice(idx, 1);
      if (!quiet) this.ui.toast(`You take the ${d.name.toLowerCase()}.`, 'good');
      return true;
    }
    list.splice(idx, 1);
    ST.addItem(p.inventory, it.id, it.qty);
    const def = DATA.ITEM_DEFS[it.id]; const bagRow = p.inventory.find((x) => x.id === it.id);
    if (def && bagRow) { bagRow.weight = LOOT.bagItemWeight(it.id, def.kind); bagRow.glyph = LOOT.bagItemGlyph(it.id, def.kind); }
    if (!quiet) this.ui.toast(`You take the ${it.name.toLowerCase()}.`, 'good');
    return true;
  }

  private actTake(uid: string): void {
    const l = this.loot; if (!l) return;
    if (!this.takeLoot(uid, false)) return;
    const list = this.lootSource();
    if (l.kind === 'drop' && (!list || !list.length)) {
      delete this.state.expansion.crime.drops[l.key]; this.loot = null; this.syncDrops(this.data.interactables);
      this.ui.closeModal(); this.saveAuto(); return;
    }
    if (l.sel === uid) l.sel = '';
    this.refreshLoot(); this.saveAuto();
  }

  private takeAllLoot(): void {
    const l = this.loot; if (!l) return; const list = this.lootSource(); if (!list) return;
    let n = 0;
    for (const it of [...list]) { if (this.takeLoot(it.uid, true)) n++; }
    if (!n) {
      const left = this.lootSource();
      if (left && left.length) this.ui.toast('Nothing more fits in your bag.', 'bad'); else this.ui.toast('Nothing left to take.', 'info');
      return;
    }
    this.ui.toast(`You collect ${n} ${n === 1 ? 'item' : 'items'}.`, 'good');
    const after = this.lootSource();
    if (l.kind === 'drop' && (!after || !after.length)) {
      delete this.state.expansion.crime.drops[l.key]; this.loot = null; this.syncDrops(this.data.interactables);
      this.ui.closeModal(); this.saveAuto(); return;
    }
    l.sel = ''; this.refreshLoot(); this.saveAuto();
  }

  /** Move one row from the player's bag into the open container. */
  private storeFromBag(uid: string): void {
    const l = this.loot; if (!l || l.kind === 'npc') return; const list = this.lootSource(); if (!list) return;
    const got = this.bagItemByUid(uid); if (!got) return;
    got.remove(); this.pushStack(list, got.item);
    l.sel = got.item.uid; l.bagSel = '';
    this.ui.toast(`You put the ${got.item.name.toLowerCase()} away.`, 'info');
    this.refreshLoot(); this.saveAuto();
  }

  /** Drop one bag item on the ground where the player stands. */
  dropBagItem(id: string): string {
    if (!id || !this.playing) return '';
    const p = this.state.player; const it = p.inventory.find((x) => x.id === id); if (!it) return '';
    const row = LOOT.itemFromBag(it); ST.removeItem(p.inventory, id, it.qty);
    const cw = this.state.expansion.crime; if (!cw) return '';
    const wk = this.currentWorldKey(); const x = this.playerPos.x, z = this.playerPos.z;
    const key = wk + ':' + Math.floor(x / 2) + '_' + Math.floor(z / 2);
    const pile = cw.drops[key] ?? (cw.drops[key] = { name: 'Dropped items', world: wk, x, z, items: [] });
    pile.x = x; pile.z = z; pile.name = 'Dropped items';
    this.pushStack(pile.items, row);
    this.syncDrops(this.data.interactables);
    this.saveAuto();
    return `${it.name} dropped here.`;
  }

  private refreshLoot(): void {
    const l = this.loot; if (!l) return;
    const cw = this.state.expansion.crime; const p = this.state.player; const list = this.lootSource();
    if (!list) { this.loot = null; return; }
    let kicker = 'Storage'; let title = 'Storage'; let desc = ''; let srcLabel = 'Items'; let srcEmpty = 'Nothing here.';
    if (l.kind === 'npc') {
      const rt = this.npcRigById.get(l.key); const n = cw.npcs[l.key]; const dead = !!n && !n.alive;
      kicker = dead ? 'Search · Body' : 'Search · Pockets'; title = rt?.def.name ?? 'Search';
      desc = dead ? 'They are gone. What they carried is still on them.' : 'They are out of action. Their pockets are open to you.';
      srcLabel = (rt?.def.name ?? 'Their') + (dead ? ' · body' : ' · pockets'); srcEmpty = 'Nothing is left on them.';
    } else if (l.kind === 'storage') {
      const st = cw.storage[l.key]; kicker = 'Storage'; title = st?.name ?? this.storageLabel(l.key);
      desc = 'Anything you keep here stays here between visits.'; srcLabel = 'Stored items'; srcEmpty = 'Nothing is stored here yet.';
    } else {
      kicker = 'On the ground'; title = 'Dropped items'; desc = 'Items left here stay where you put them.';
      srcLabel = 'On the ground'; srcEmpty = 'Nothing is left here.';
    }
    if (l.sel && !list.some((i) => i.uid === l.sel)) l.sel = '';
    const src = list.map((it) => this.lootRowVM(it, it.uid, it.category, it.uid === l.sel));
    const bag = this.bagRows(l.bagSel);
    if (l.bagSel && !bag.some((r) => r.uid === l.bagSel)) l.bagSel = '';
    const all = [...src, ...bag]; const insp = l.inspect ? all.find((r) => r.uid === l.inspect) : undefined;
    const inspectHtml = insp
      ? `<span class="li-name">${this.escapeHtml(insp.glyph)} ${this.escapeHtml(insp.name)}</span><br>${this.escapeHtml(insp.desc)}<br><span>${this.escapeHtml(insp.category)} · ${insp.qty > 1 ? 'quantity ' + insp.qty + ' · ' : ''}${insp.weight > 0 ? insp.weight.toFixed(2) + ' kg' : 'no weight'} · value $${insp.value}${insp.cond != null ? ' · condition ' + insp.cond : ''}</span>`
      : 'Select an item to inspect it. Nothing is taken until you press Collect or drag it across.';
    const kg = this.kilos(); const cap = LOOT.carryCapacity(p.needs.fitness);
    const touch = this.engine.isTouch;
    const hint = touch
      ? 'Tap an item, then press Collect. Tap Store to put a bag item into the container. Tap Close when you are done.'
      : 'Drag an item into your bag, or select it and press Collect. Keys 1–9 select, E collects, I inspects, Tab switches list, Esc closes.' + (l.kind !== 'npc' ? ' Drag a bag item back to store it.' : '');
    this.applyLootPose();
    this.ui.openLoot({
      kicker, title, desc, srcLabel, srcEmpty, src, bagLabel: 'Your bag', bagEmpty: 'Your bag is empty.', bag, inspectHtml,
      moneyLabel: '$' + Math.round(p.cash), weightLabel: `${kg.toFixed(1)} / ${cap.toFixed(1)} kg`, weightPct: kg / Math.max(1, cap),
      allowStore: l.kind !== 'npc', hint, touch,
      onSelect: (uid, side) => { if (!this.loot) return; if (side === 'src') { this.loot.sel = uid; this.loot.bagSel = ''; } else { this.loot.bagSel = uid; this.loot.sel = ''; } this.loot.inspect = uid; this.refreshLoot(); },
      onTake: (uid) => this.actTake(uid),
      onStore: (uid) => this.storeFromBag(uid),
      onInspect: (uid) => { if (this.loot) { this.loot.inspect = uid; this.refreshLoot(); } },
      onTakeAll: () => this.takeAllLoot(),
      onEquip: (uid) => {
        const got = this.bagItemByUid(uid); if (!got) return;
        const msg = this.equipWeapon(got.item.slot === 'weapon' ? got.item.id : '');
        if (msg) this.ui.toast(msg, 'info');
        this.refreshLoot(); this.saveAuto();
      },
      onUse: (uid) => {
        const got = this.bagItemByUid(uid); if (!got || got.item.slot !== 'item') return;
        const res = this.useItem(got.item.id); if (res) this.ui.toast(res, 'good');
        this.refreshLoot(); this.saveAuto();
      },
      onClose: () => { this.loot = null; this.ui.closeModal(); },
    });
  }

  /** Keyboard shortcuts in the search / storage panel. */
  private onLootKey(e: KeyboardEvent): void {
    const l = this.loot; if (!l) return;
    const src = this.lootSource();
    if (e.code === 'Tab') {
      e.preventDefault(); if (!src) return;
      if (e.shiftKey) {
        const bag = this.bagRows(l.bagSel);
        if (bag.length) { const idx = Math.max(0, bag.findIndex((r) => r.uid === l.bagSel)); l.bagSel = bag[(idx + (l.bagSel ? 1 : 0)) % bag.length].uid; l.sel = ''; }
      } else if (src.length) {
        const idx = Math.max(0, src.findIndex((i) => i.uid === l.sel)); l.sel = src[(idx + (l.sel ? 1 : 0)) % src.length].uid; l.bagSel = '';
      }
      this.refreshLoot(); return;
    }
    if (/^Digit[1-9]$/.test(e.code)) {
      const k = Number(e.code.slice(5)) - 1;
      if (src && src[k]) { l.sel = src[k].uid; l.bagSel = ''; l.inspect = l.sel; this.refreshLoot(); }
      return;
    }
    if (e.code === 'KeyE' || e.code === 'Enter') {
      if (l.sel) this.actTake(l.sel);
      else if (l.bagSel && l.kind !== 'npc') this.storeFromBag(l.bagSel);
      return;
    }
    if (e.code === 'KeyI') { const uid = l.sel || l.bagSel; if (uid) { l.inspect = uid; this.refreshLoot(); } }
  }

  /** A noise loud enough to be heard down the street or across the block (a gunshot). */
  private onLoudNoise(z: number): void {
    if (this.worldMode !== 'city') return;
    const s = this.state; const cw = s.expansion.crime; const ctx = this.crimeCtx();
    let best: { id: string; d: number } | null = null;
    for (const c of ctx.cityNpcs) { const d = Math.hypot(c.x - this.playerPos.x, c.z - this.playerPos.z); if (d < 30 && (!best || d < best.d)) best = { id: c.id, d }; }
    if (best) { const n = CR.npcState(cw, best.id); n.fear = clamp(n.fear + 25, 0, 100); if (n.activity === 'calm') { n.activity = Math.random() < 0.5 ? 'flee' : 'hide'; n.reactionUntil = ctx.abs + 16; } }
    void z;
  }

  /** Incoming damage. Dodging avoids it, a raised guard cuts it, armor absorbs part and wears out. */
  private damagePlayer(amount: number, _attacker: NpcRuntime | null, opts: { blocked?: boolean } = {}): void {
    const s = this.state; const needs = s.player.needs; const abs = ST.absMinute(s);
    if (this.isInvincible()) return;
    if (abs < this.dodgeUntil) { this.ui.toast('You slip the blow.', 'info'); SFX.sfxDodge(); return; }
    if (this.search) this.cancelSearch('You are hit and break off the search.');
    let dmg = amount * (0.9 + Math.random() * 0.25);
    if (opts.blocked) { needs.stamina = clamp(needs.stamina - 7, 0, 100); SFX.sfxStagger(); }
    const armor = s.player.armor;
    const adef = armor ? WP.WEAPON_DEFS[armor.id] : undefined;
    if (armor && adef?.armor) { dmg *= 1 - adef.armor; armor.durability -= 1; if (armor.durability <= 0) { s.player.armor = null; ST.pushLog(s, `Your ${adef.name.toLowerCase()} is beaten and falls apart.`, 'bad'); this.ui.toast('Your protection falls apart.', 'bad'); } }
    needs.health = clamp(needs.health - dmg, this.isInvincible() ? 1 : 0, 100); needs.stress = clamp(needs.stress + 4, 0, 100);
    if (dmg > 3) { this.poseOverride = 'stagger'; this.poseUntil = abs + 0.4; }
    SFX.sfxHit(); if (dmg > 8) this.ui.toast(`You are hit. Health ${Math.round(needs.health)}.`, 'bad');
    if (needs.health <= 0 && !this.collapsing) void this.collapse();
  }

  /** An NPC swings at the player: guard timing, counters, and power from their build and skill. */
  private npcStrikePlayer(rt: NpcRuntime, base: number): void {
    const s = this.state; const abs = ST.absMinute(s);
    if (this.isInvisible() || this.isInvincible()) return;
    if ((rt.aiT ?? 0) > abs || this.cinematic || this.collapsing) return;
    const n = CR.npcState(s.expansion.crime, rt.id); const prof = CB.profileFor(rt.def);
    const countering = abs < (rt.counterT ?? 0);
    rt.aiT = abs + (rt.def.isGuard ? 1.0 : 1.25) - prof.skill * 0.3 + Math.random() * 0.5;
    rt.atkT = abs + 0.34;
    if (countering) rt.counterT = 0;
    n.lastFightAbs = abs;
    let dmg = base * prof.power * (countering ? 1.5 : 1);
    let blocked = false;
    if (this.playerBlocking && abs >= this.guardBreakUntil) {
      blocked = true;
      const fresh = abs - this.perfectBlockAt <= 0.4;
      if (fresh && !countering) {
        // Guard raised just before the blow lands: almost no damage, and a short window to hit back.
        this.counterUntil = abs + 1.6; this.perfectBlockAt = -999; dmg *= 0.1;
        this.ui.toast('You catch the blow. Hit back now.', 'good');
        rt.aiT = Math.max(rt.aiT, abs + 0.6);
      } else {
        dmg *= 0.4; rt.aiT = Math.max(rt.aiT, abs + 0.25);
        if (rt.def.isGuard && s.player.needs.stamina < 18 && Math.random() < 0.5) { this.guardBreakUntil = abs + 1.3; this.ui.toast('Your guard is forced open.', 'bad'); }
      }
    }
    this.damagePlayer(dmg, rt, { blocked });
  }

  /** A violent act by the player becomes a world incident. City: witnesses react through crimeSim. Prison: guards and inmates react here. */
  private recordPlayerViolence(opts: { kind: IncidentKind; label: string; x: number; z: number; loud: boolean; severity: number; lethal: boolean; victimId?: string }): ReturnType<typeof CR.recordViolence> {
    const s = this.state; const cw = s.expansion.crime; const ctx = this.crimeCtx();
    RIOT.ensureFactions(cw, DATA.NPCS);
    if (this.worldMode === 'prison') {
      const sec = this.prisonAreaSection(opts.x, opts.z);
      const witnesses = ctx.invisible ? [] : this.prisonNpcs.filter((rt) => rt.active && rt.id !== opts.victimId && Math.hypot(rt.x - opts.x, rt.z - opts.z) <= (opts.loud ? 26 : 13)).map((rt) => rt.id);
      const inc = CR.recordViolence(cw, s, ctx, { ...opts, district: 'Blackridge Penitentiary', prison: true, section: sec, witnesses, byPlayer: true });
      const pr = s.player.prison; pr.alert = clamp(pr.alert + (opts.lethal ? 0.3 : 0.16) + witnesses.length * 0.01, 0, 1); pr.security = clamp(pr.security + 0.015, 0, 1);
      const guardWitness = witnesses.some((id) => this.npcRigById.get(id)?.def.isGuard);
      if (guardWitness || opts.loud) CR.fileIncidentReport(cw, s, ctx, inc, 0.78, true);
      for (const wid of witnesses) {
        const rt = this.npcRigById.get(wid); const wn = CR.npcState(cw, wid); if (!rt || !wn.alive) continue;
        if (rt.def.isGuard) { wn.activity = 'fight'; wn.reactionUntil = ctx.abs + 70; rt.aiT = ctx.abs + 1.0; continue; }
        const rel = s.relationships[wid];
        const f = RIOT.factionOf(cw.riot, wid); const vf = opts.victimId ? RIOT.factionOf(cw.riot, opts.victimId) : null;
        const sameCrew = !!f && f === vf && wid !== opts.victimId;
        if (sameCrew || CR.isBonded(cw, wid, opts.victimId ?? '')) { wn.hostility = clamp(wn.hostility + 30, 0, 100); if (wn.fear < 70) { wn.activity = 'fight'; wn.reactionUntil = ctx.abs + 50; rt.aiT = ctx.abs + 1.4; } }
        if (rel) rel.trust -= 8;
      }
      const victimAlive = opts.victimId ? CR.npcState(cw, opts.victimId).alive : true;
      RIOT.addTension(cw, this.riotCtx(), victimAlive ? (opts.lethal ? 16 : 9) : 22, opts.label, sec);
      return inc;
    }
    const district = this.manhuntDistrict(opts.x, opts.z);
    return CR.recordViolence(cw, s, ctx, { ...opts, district, byPlayer: true });
  }

  /** Apply one player strike to a person. The weapon's lethality decides between a knockout and a death. */
  private applyPlayerHit(target: NpcRuntime, def: WP.WeaponDef, ranged: boolean, bonus = 1): void {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, target.id);
    if (!n.alive) return;
    const abs = ST.absMinute(s); const inPrison = this.worldMode === 'prison'; const isGuard = !!target.def.isGuard;
    let dmg = def.damage * (0.9 + Math.random() * 0.25) * bonus;
    if (ranged) dmg *= clamp(1.15 - Math.hypot(target.x - this.playerPos.x, target.z - this.playerPos.z) / (def.reach + 4), 0.35, 1);
    if (isGuard) dmg *= 0.78;
    if (def.id === 'fists') dmg += s.player.needs.fitness * 0.04;
    if (def.stun) dmg = Math.max(dmg, 46);
    n.health = clamp(n.health - dmg, -50, 100); n.lastFightAbs = abs; target.hitT = abs + 0.3; target.atkT = abs + 0.45;
    if (def.ranged) SFX.sfxGunshot(); else if (def.stun) SFX.sfxStun(); else SFX.sfxHit();
    n.hostility = clamp(n.hostility + 30, 0, 100);
    const before = n.health + dmg; const wasDown = n.activity === 'down';
    const dead = n.health <= 0 && (def.lethal || def.ranged || wasDown || n.health <= -15 || before <= 0);
    const name = target.def.name;
    const lastAt = this.hitIncidentAt.get(target.id) ?? -9999;
    const fresh = abs - lastAt > 25;
    if (fresh) this.hitIncidentAt.set(target.id, abs);
    if (dead) { this.killNpc(target, def, true); return; }
    if (n.health <= 0 || (def.stun && n.health <= 50)) {
      n.activity = 'down'; n.downUntil = abs + (def.stun ? 90 : 180) + Math.floor(Math.random() * 60); n.health = Math.max(6, n.health);
      this.ui.toast(`${name} goes down.`, 'crime'); ST.pushLog(s, `${name} is knocked out${inPrison ? ' in the block' : ''}.`, 'crime');
    } else if (def.ranged) {
      n.activity = 'flee'; n.reactionUntil = abs + 24; n.fear = clamp(n.fear + 40, 0, 100);
    } else {
      const p = target.def.personality;
      if (n.activity === 'surrender' || n.boundUntil > abs) {
        // Struck again after giving up, or while tied up: they break and run.
        n.activity = 'flee'; n.reactionUntil = abs + 22 + Math.random() * 10;
      } else if (inPrison) {
        if (isGuard) { n.activity = 'fight'; n.reactionUntil = abs + 80; target.aiT = abs + 1.0; }
        else if (n.activity !== 'help') {
          // Inmates decide for themselves: fight back, hide, or run. Friends of the victim are already in 'help'.
          if (p.aggression > 0.45 && n.health > 35 && n.fear < 70) { n.activity = 'fight'; n.reactionUntil = abs + 45; target.aiT = abs + 1.3; }
          else { n.activity = 'flee'; n.reactionUntil = abs + 18 + Math.random() * 12; }
        }
      } else if (n.activity !== 'help') {
        if (p.aggression > 0.5 && n.health > 45 && Math.random() < 0.35 + p.aggression * 0.4) { n.activity = 'fight'; n.reactionUntil = abs + 36; target.aiT = abs + 1.3; }
        else if (Math.random() < 0.45) { n.activity = 'hide'; n.reactionUntil = abs + 20; }
        else { n.activity = 'flee'; n.reactionUntil = abs + 18 + Math.random() * 12; }
      }
      n.fear = clamp(n.fear + 22, 0, 100);
    }
    if (fresh) {
      const kind: IncidentKind = def.ranged ? 'shooting' : 'assault';
      const label = def.ranged ? `Shots fired — ${name} hit` : `${name} attacked${inPrison ? ' in the block' : ''}`;
      const sev = def.ranged ? 5 : def.lethal ? 4 : def.stun ? 3 : 2;
      this.recordPlayerViolence({ kind, label, x: target.x, z: target.z, loud: def.noise >= 0.7 || !!def.ranged, severity: sev, lethal: false, victimId: target.id });
      if (!inPrison) { s.identity.reputation = clamp(s.identity.reputation - 2, -100, 100); s.identity.notoriety = clamp(s.identity.notoriety + 1, 0, 100); }
    }
  }

  /** The person dies. Their state is permanent, their bonds remember, and the death becomes a world incident. */
  private killNpc(target: NpcRuntime, def: WP.WeaponDef, byPlayer: boolean, opts: { cause?: string; loud?: boolean } = {}): void {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, target.id); const abs = ST.absMinute(s);
    if (!n.alive) return;
    const inPrison = this.worldMode === 'prison'; const x = target.x, z = target.z; const name = target.def.name;
    n.alive = false; n.activity = 'dead'; n.health = 0; n.boundUntil = 0;
    n.deathAbs = abs; n.deathDay = s.time.day; n.deathX = x; n.deathZ = z; n.deathDistrict = inPrison ? 'Blackridge Penitentiary' : this.manhuntDistrict(x, z);
    n.deathCause = opts.cause ?? `Killed with ${def.name.toLowerCase()}`; n.deathByPlayer = byPlayer; n.deathDiscovered = false; n.deathReported = false; n.missingNoticed = false;
    const label = inPrison ? `${name} killed in the block` : `Homicide of ${name}`;
    this.recordPlayerViolence({ kind: def.ranged ? 'shooting' : 'homicide', label, x, z, loud: opts.loud ?? (def.noise >= 0.6 || !!def.ranged), severity: 5, lethal: true, victimId: target.id });
    ST.pushLog(s, `Killed ${name}: ${label}.`, 'crime'); this.ui.toast(`${name} is dead.`, 'crime'); SFX.sfxStagger();
    if (inPrison) {
      cw.prisonRep = clamp(cw.prisonRep + (target.def.isGuard ? -15 : 7), -100, 100);
      if (target.def.isGuard) { s.player.prison.alert = 1; s.player.prison.security = clamp(s.player.prison.security + 0.1, 0, 1); ST.pushLog(s, 'An officer is down. The whole block is on alert.', 'bad'); }
      if (cw.riot.active) RIOT.riotPlayerHit(cw, target.id);
    } else {
      s.identity.reputation = clamp(s.identity.reputation - 8, -100, 100); s.identity.notoriety = clamp(s.identity.notoriety + 3, 0, 100);
    }
    // Friends and family take it badly whether or not they saw it. Absence is noticed by the household later.
    for (const b of CR.bondsOf(cw, target.id)) {
      const bn = cw.npcs[b]; if (!bn || !bn.alive) continue;
      bn.hostility = clamp(bn.hostility + 12, 0, 100); bn.fear = clamp(bn.fear + 14, 0, 100);
      const rel = s.relationships[b]; if (rel) { rel.trust -= 10; rel.suspicion = clamp(rel.suspicion + 15, 0, 100); }
    }
    this.saveAuto();
  }

  // ── NPC reactions in the world (flee, hide, fight, help) ─────────────
  /** Walk or run an NPC toward a point. Returns the speed it moved at (0 when already there). */
  private moveRtToward(rt: NpcRuntime, tx: number, tz: number, speed: number, dt: number, nav: ModeData['nav']): number {
    const dx = tx - rt.x, dz = tz - rt.z; const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return 0;
    rt.repathT -= dt;
    if (dist > 2.4 && (rt.repathT <= 0 || !rt.path.length || rt.pathIdx >= rt.path.length)) {
      rt.path = nav.findPath(rt.x, rt.z, tx, tz, true); rt.pathIdx = 0; rt.repathT = 0.7;
    }
    if (dist > 2.4 && rt.path.length && rt.pathIdx < rt.path.length) {
      const wp = rt.path[rt.pathIdx]; const wx = wp[0] - rt.x, wz = wp[1] - rt.z; const wd = Math.hypot(wx, wz);
      if (wd < 0.4) { rt.pathIdx++; return 0.01; }
      const step = Math.min(wd, speed * dt); rt.x += (wx / wd) * step; rt.z += (wz / wd) * step; rt.yaw = angleLerp(rt.yaw, Math.atan2(wx, wz), dt * 8);
      return speed;
    }
    const step = Math.min(dist, speed * dt); rt.x += (dx / dist) * step; rt.z += (dz / dist) * step; rt.yaw = angleLerp(rt.yaw, Math.atan2(dx, dz), dt * 8);
    return speed;
  }

  /** City NPC override: dead bodies stay where they fell, the injured lie still, the frightened run or hide, the brave swing back. */
  private cityNpcOverride(rt: NpcRuntime, dt: number, nav: ModeData['nav'], root: THREE.Object3D): boolean {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, rt.id); const abs = ST.absMinute(s);
    const px = this.playerPos.x, pz = this.playerPos.z; const distP = Math.hypot(px - rt.x, pz - rt.z);
    // A takedown or finishing scene is driving this character's rig.
    if (this.cinematic?.targetId === rt.id) return true;
    if (!n.alive) {
      const d = Math.hypot(rt.x - px, rt.z - pz); rt.rig.group.visible = root.visible && d < 110;
      rt.rig.group.position.set(rt.x, 0.22, rt.z); rt.rig.group.rotation.set(-Math.PI / 2, rt.yaw, 0);
      rt.rig.setPose('stand'); rt.rig.update(dt, 0);
      return true;
    }
    if (n.activity === 'down') {
      // Tied up: out of action until the restraint is cut or wears off, whatever downUntil says.
      if ((n.boundUntil ?? 0) > abs) {
        rt.rig.group.visible = root.visible; rt.rig.group.position.set(rt.x, 0.22, rt.z); rt.rig.group.rotation.set(-Math.PI / 2, rt.yaw, 0);
        rt.rig.setPose('stand'); rt.rig.update(dt, 0);
        return true;
      }
      if (abs >= n.downUntil) { n.activity = 'calm'; n.health = Math.max(n.health, 30); n.fear = clamp(n.fear + 15, 0, 100); this.ui.toast(`${rt.def.name} gets back to their feet.`, 'info'); }
      else {
        rt.rig.group.visible = root.visible; rt.rig.group.position.set(rt.x, 0.22, rt.z); rt.rig.group.rotation.set(-Math.PI / 2, rt.yaw, 0);
        rt.rig.setPose('stand'); rt.rig.update(dt, 0);
        return true;
      }
    }
    rt.rig.group.rotation.x = 0; rt.rig.group.position.y = 0;
    const near = distP < 32;
    // Invisibility: nobody picks a fight with someone they cannot see.
    if (this.isInvisible() && (n.activity === 'fight' || n.activity === 'help')) { n.activity = 'calm'; return false; }
    if (near && (n.activity === 'flee' || n.activity === 'hide' || n.activity === 'help' || n.activity === 'fight' || n.activity === 'surrender')) {
      if (abs >= n.reactionUntil && (n.activity !== 'fight' || distP > 9)) { n.activity = 'calm'; return false; }
    }
    let moved = 0; let handled = false;
    if (near && n.activity === 'flee') {
      const dx = rt.x - px, dz = rt.z - pz; const d = Math.max(0.1, Math.hypot(dx, dz));
      if (d < 30) { const free = nav.nearestFree(rt.x + (dx / d) * 6, rt.z + (dz / d) * 6, 3); moved = this.moveRtToward(rt, free[0], free[1], 3.4, dt, nav); }
      rt.rig.setPose('stand'); handled = true;
    } else if (near && n.activity === 'hide') {
      rt.rig.setPose('crouch'); handled = true;
    } else if (near && n.activity === 'surrender') {
      rt.rig.setPose('surrender'); handled = true;
    } else if (near && (n.activity === 'fight' || n.activity === 'help')) {
      if (distP > 1.75) moved = this.moveRtToward(rt, px, pz, 2.5, dt, nav);
      const prof = CB.profileFor(rt.def);
      // Trained or wary fighters raise their guard between swings.
      if (distP < 2.4 && abs > (rt.atkT ?? 0) && Math.random() < dt * (0.3 + prof.skill * 1.5)) rt.guardT = abs + 0.5 + Math.random() * 0.4;
      if (distP < 2.2) this.npcStrikePlayer(rt, Math.max(3, 5 + rt.def.personality.aggression * 7 + (n.activity === 'help' ? 3 : 0) - (n.fear > 60 ? 2 : 0)));
      rt.rig.setPose(this.npcPose(rt, n, abs, 'stand'));
      handled = true;
    }
    if (handled) {
      rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.set(0, rt.yaw, 0); rt.rig.update(dt, moved);
    }
    return handled;
  }

  /** Prison override: riot behaviour, knockdowns, fights with the player, and the dead taken away. Returns true when it took over the NPC. */
  private prisonNpcOverride(rt: NpcRuntime, dt: number, nav: ModeData['nav']): boolean {
    const s = this.state; const cw = s.expansion.crime; const n = CR.npcState(cw, rt.id); const abs = ST.absMinute(s); const riot = cw.riot;
    const px = this.playerPos.x, pz = this.playerPos.z; const distP = Math.hypot(px - rt.x, pz - rt.z);
    const isGuard = !!rt.def.isGuard; const part = riot.active ? riot.participants[rt.id] : undefined;
    if (this.cinematic?.targetId === rt.id) return true;
    // Dead: the body is taken away and the cell or post stands empty.
    if (!n.alive) { rt.active = false; rt.rig.group.visible = false; return true; }
    if (n.activity === 'down') {
      if ((n.boundUntil ?? 0) > abs) {
        // Tied up in the block: still lying there until a guard cuts them loose.
        rt.rig.group.visible = true; rt.rig.group.position.set(rt.x, 0.22, rt.z); rt.rig.group.rotation.set(-Math.PI / 2, rt.yaw, 0);
        rt.rig.setPose('stand'); rt.rig.update(dt, 0);
        return true;
      }
      if (abs >= n.downUntil) { n.activity = 'calm'; n.health = Math.max(n.health, 35); }
      else {
        rt.rig.group.visible = true; rt.rig.group.position.set(rt.x, 0.22, rt.z); rt.rig.group.rotation.set(-Math.PI / 2, rt.yaw, 0);
        rt.rig.setPose('stand'); rt.rig.update(dt, 0);
        return true;
      }
    }
    rt.rig.group.rotation.x = 0; rt.rig.group.position.y = 0;
    const active = rt.active || !!part || n.activity === 'fight' || n.activity === 'help' || n.activity === 'flee' || n.activity === 'hide' || n.activity === 'surrender';
    if (!active) return false;
    const sec = this.prisonNpcSection(rt); const hot = riot.active && (riot.sections[sec] ?? 0) >= 25;
    let moved = 0; let pose: HumanoidPose = 'stand'; let atk = abs < (rt.atkT ?? 0);
    if (riot.active && hot && !part) {
      // Calm people in a hot section: run, fight back if they were already angry, or keep their heads down.
      if (distP < 24 && n.activity === 'flee') {
        const dx = rt.x - px, dz = rt.z - pz; const d = Math.max(0.1, Math.hypot(dx, dz)); const free = nav.nearestFree(rt.x + (dx / d) * 6, rt.z + (dz / d) * 6, 3);
        moved = this.moveRtToward(rt, free[0], free[1], 3.2, dt, nav); pose = 'stand';
      } else if (distP < 24 && (n.activity === 'fight' || n.activity === 'help') && !this.isInvisible()) {
        if (distP > 1.75) moved = this.moveRtToward(rt, px, pz, 2.6, dt, nav);
        if (distP < 2.2) this.npcStrikePlayer(rt, 5 + rt.def.personality.aggression * 5);
        pose = this.npcPose(rt, n, abs, 'stand');
      } else if (n.activity === 'surrender') { pose = 'surrender'; } else { pose = isGuard ? 'stand' : 'crouch'; }
    } else if (part) {
      if (part.side === 'guard') {
        if (part.targetId) {
          const t = this.npcRigById.get(part.targetId);
          if (t && t.active && t.rig.group.visible && Math.hypot(t.x - rt.x, t.z - rt.z) > 1.7) moved = this.moveRtToward(rt, t.x, t.z, 2.8, dt, nav);
        } else if (hot) {
          const c = this.prisonNpcs.find((x) => x.active && riot.participants[x.id]?.side === 'inmate' && (riot.participants[x.id].mode === 'fight' || riot.participants[x.id].mode === 'group') && this.prisonNpcSection(x) === sec);
          if (c) moved = this.moveRtToward(rt, c.x, c.z, 2.5, dt, nav);
        }
        pose = atk ? 'attack' : 'stand';
      } else if (part.mode === 'flee') {
        const free = nav.nearestFree(rt.x + (rt.x > 0 ? -7 : 7), rt.z > 0 ? rt.z - 7 : rt.z + 7, 4);
        moved = this.moveRtToward(rt, free[0], free[1], 3.0, dt, nav);
      } else if (part.mode === 'hold') {
        if (Math.hypot(rt.x + 12, rt.z + 20) > 2.5) moved = this.moveRtToward(rt, -12, -20, 2.2, dt, nav);
        pose = 'crouch';
      } else if (part.mode === 'fight' || part.mode === 'group') {
        if (part.targetId === 'player') {
          if (this.isInvisible()) { pose = 'stand'; }
          else {
          if (distP > 1.8) moved = this.moveRtToward(rt, px, pz, 3.0, dt, nav);
          if (distP < 2.4 && Math.random() < dt * (0.25 + CB.profileFor(rt.def).skill * 1.2)) rt.guardT = abs + 0.5 + Math.random() * 0.4;
          if (distP < 2.2) this.npcStrikePlayer(rt, 6 + rt.def.personality.aggression * 5);
          pose = this.npcPose(rt, n, abs, 'stand');
          }
        } else {
          if (part.targetId) {
            const t = this.npcRigById.get(part.targetId);
            if (t && (t.active || riot.participants[t.id]) && Math.hypot(t.x - rt.x, t.z - rt.z) > 1.6) moved = this.moveRtToward(rt, t.x, t.z, 2.9, dt, nav);
          }
          pose = this.npcPose(rt, n, abs, 'stand');
        }
      }
    } else if (!riot.active && (n.activity === 'fight' || n.activity === 'help' || n.activity === 'flee' || n.activity === 'hide' || n.activity === 'surrender')) {
      // Ordinary prison violence outside a riot. Invisibility: nobody picks a fight with someone they cannot see.
      if (this.isInvisible() && (n.activity === 'fight' || n.activity === 'help')) { n.activity = 'calm'; return false; }
      if (distP > 34 || (abs >= n.reactionUntil && (n.activity !== 'fight' || distP > 9))) { n.activity = 'calm'; return false; }
      if (n.activity === 'flee') {
        const dx = rt.x - px, dz = rt.z - pz; const d = Math.max(0.1, Math.hypot(dx, dz)); const free = nav.nearestFree(rt.x + (dx / d) * 6, rt.z + (dz / d) * 6, 3);
        moved = this.moveRtToward(rt, free[0], free[1], 3.3, dt, nav);
      } else if (n.activity === 'hide') pose = 'crouch';
      else if (n.activity === 'surrender') pose = 'surrender';
      else {
        if (distP > 1.75) moved = this.moveRtToward(rt, px, pz, 2.7, dt, nav);
        if (distP < 2.4 && Math.random() < dt * (0.3 + CB.profileFor(rt.def).skill * 1.5)) rt.guardT = abs + 0.5 + Math.random() * 0.4;
        if (distP < 2.2) this.npcStrikePlayer(rt, isGuard ? 11 : 6 + rt.def.personality.aggression * 6);
        pose = this.npcPose(rt, n, abs, 'stand');
      }
    } else return false;
    rt.rig.group.visible = true; rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.set(0, rt.yaw, 0); rt.rig.setPose(pose); rt.rig.update(dt, moved);
    return true;
  }

  /** Read a wanted poster on the street. */
  private openPoster(siteId: string): void {
    const site = CR.POSTER_BY_ID[siteId]; if (!site) return;
    SFX.sfxPoster();
    this.ui.openChoiceModal({
      kicker: 'Wanted poster', title: 'FEDERAL FUGITIVE NOTICE', html: CR.posterText(this.state, site.label),
      choices: [{ label: 'Step away', primary: true, action: () => this.ui.closeModal() }],
    });
  }

  /** Search a hidden crate in a side alley. It refills after two days. */
  private searchLoot(cacheId: string): void {
    const s = this.state; const key = 'cache_' + cacheId;
    if (typeof s.flags[key] === 'number' && s.time.day < (s.flags[key] as number)) { this.ui.toast('Nothing left in there worth taking.', 'info'); return; }
    s.flags[key] = s.time.day + 2; this.advanceTime(4);
    const r = Math.random();
    if (r < 0.36) {
      const cash = 8 + Math.floor(Math.random() * 38); s.player.cash += cash; ST.pushLog(s, `Found $${cash} in a hidden crate.`, 'money'); this.ui.toast(`You find $${cash} tucked inside.`, 'money');
    } else if (r < 0.62) {
      const id = r < 0.45 ? 'stolen_watch' : r < 0.55 ? 'stolen_camera' : 'stolen_jewelry'; ST.addItem(s.player.inventory, id, 1);
      ST.pushLog(s, `Found ${DATA.ITEM_DEFS[id].name} in a hidden crate. A fence would buy it.`, 'crime'); this.ui.toast(`${DATA.ITEM_DEFS[id].name} goes in your bag.`, 'money');
    } else if (r < 0.8) {
      const id = Math.random() < 0.5 ? 'pipe' : 'tire_iron'; this.giveWeapon(id, 8 + Math.floor(Math.random() * 10));
      ST.pushLog(s, `Found a ${WP.WEAPON_DEFS[id].name.toLowerCase()} in a hidden crate.`, 'crime'); this.ui.toast(`${WP.WEAPON_DEFS[id].name} found.`, 'good');
    } else this.ui.toast('Old rags and an empty tin. Nothing useful.', 'info');
    SFX.sfxDoor();
  }

  /** Check the gap under the bed frame for a piece of scrap to sharpen into a shank. Once per day. */
  private searchLoosePlate(): void {
    const s = this.state; const key = 'looseplate_' + s.time.day;
    if (s.flags[key]) { this.ui.toast('The gap under the frame is empty.', 'info'); return; }
    s.flags[key] = 1; this.advanceTime(4);
    const chance = 0.45 + Math.min(0.25, s.player.needs.fitness / 400);
    if (Math.random() < chance) {
      this.giveWeapon('shank', 10 + Math.floor(Math.random() * 5));
      ST.pushLog(s, 'Pulled a sharpened strip of scrap from a gap under the bed frame. A shank.', 'crime');
      this.ui.toast('You have a shank. Keep it out of sight.', 'crime'); SFX.sfxConfirm();
    } else { ST.pushLog(s, 'Felt around the gap under the bed frame. Nothing but dust.', 'info'); this.ui.toast('Nothing but dust.', 'info'); }
  }

  /** An underworld contact names a stash house. */
  tipStash(): { ok: boolean; line: string } {
    const cw = this.state.expansion.crime;
    const left = CR.STASH_HOUSES.filter((h) => !cw.stashes[h.id]?.discovered);
    if (!left.length) return { ok: false, line: '“You know every back room in this city already. I have nothing left to sell you.”' };
    const h = left[0];
    CR.discoverStash(cw, this.state, this.crimeCtx(), h.id, 'npc');
    return { ok: true, line: h.line };
  }

  /** Rob a street NPC at close range. Quick money, permanent enemies, and witnesses remember it. */
  private threatenNpc(id: string): void {
    const d = DATA.NPC_BY_ID[id]; if (!d) return; const s = this.state; const rel = this.rel(id); const cw = s.expansion.crime;
    this.ui.closeModal();
    const def = WP.weaponDef(s.player.equippedWeapon);
    this.advanceTime(3);
    const n = CR.npcState(cw, id);
    if (def.id === 'fists' && d.personality.aggression > 0.55 && Math.random() < 0.55) {
      n.hostility = clamp(n.hostility + 30, 0, 100); n.activity = 'fight'; n.reactionUntil = ST.absMinute(s) + 30; const rt = this.npcRigById.get(id); if (rt) rt.aiT = 0;
      ST.pushLog(s, `${d.name} does not back down.`, 'bad'); this.ui.toast(`${d.name} swings first.`, 'bad');
      return;
    }
    const take = d.isUnderworld ? 40 + Math.floor(Math.random() * 60) : 12 + Math.floor(Math.random() * 40);
    s.player.cash += take;
    rel.trust -= 24; rel.suspicion = clamp(rel.suspicion + 25, 0, 100);
    n.hostility = clamp(n.hostility + 35, 0, 100); n.fear = clamp(n.fear + 30, 0, 100); n.activity = 'flee'; n.reactionUntil = ST.absMinute(s) + 24;
    ST.pushLog(s, `Threatened ${d.name} and took $${take}.`, 'crime'); this.ui.toast(`${d.name} hands over $${take}.`, 'crime'); SFX.sfxStagger();
    this.recordPlayerViolence({ kind: 'robbery', label: `Robbery of ${d.name}`, x: this.playerPos.x, z: this.playerPos.z, loud: false, severity: 2, lethal: false, victimId: id });
    s.identity.reputation = clamp(s.identity.reputation - 2, -100, 100); s.identity.notoriety = clamp(s.identity.notoriety + 1, 0, 100);
    this.saveAuto();
  }

  /** Stash-house trading floor: fictional weapons, rounds and contraband for sale; stolen goods bought for cash. */
  private openStashShop(stashId: string): void {
    const s = this.state; const cw = s.expansion.crime; const h = CR.STASH_BY_ID[stashId]; const st = cw.stashes[stashId]; if (!h || !st) return;
    const day = s.time.day;
    if (st.lastDay !== day) {
      if (st.visits === 0) ST.pushLog(s, `Stepped into the back room at ${h.name}. The dealer's name is ${h.dealer}, and ${h.dealer} will remember your face.`, 'crime');
      st.soldToday = 0; st.boughtToday = 0; st.lastDay = day; st.visits += 1;
      if (st.trust < 5 && st.visits % 2 === 0) st.trust += 1;
    }
    const disc = CR.stashTrustDiscount(st);
    const wanted = FU.wantedItemFor(stashId, day, s.seed);
    const wantedDef = DATA.ITEM_DEFS[wanted];
    const items: ShopItemVM[] = [];
    for (const wid of WP.stashStock(st.trust)) {
      const wd = WP.WEAPON_DEFS[wid]; if (!wd) continue;
      const price = Math.max(1, Math.round(wd.value * CR.stashMod(cw, s, stashId, wid, day) * (1 - disc)));
      const meta = wd.slot === 'body' ? `Protection · takes ${Math.round((wd.armor ?? 0) * 100)}% off a blow · wears out · ${wd.maxDurability} uses` : `${WP.weaponCategoryLabel(wd.category)} · damage ${wd.damage} · ${wd.ammoUse ? 'uses rounds' : 'no rounds'} · durability ${wd.maxDurability}`;
      items.push({ id: 'w:' + wid, name: wd.name, desc: wd.desc, meta, price, glyph: wd.glyph, buyLabel: 'Buy', disabled: s.player.cash < price });
    }
    const ammoPrice = Math.max(1, Math.round(WP.AMMO_PRICE * CR.stashMod(cw, s, stashId, 'ammo', day) * (1 - disc)));
    items.push({ id: 'ammo', name: `Box of ${WP.AMMO_PACK} rounds`, desc: 'Untraceable rounds for every firearm. All guns draw from one stock of rounds.', price: ammoPrice, glyph: 'A', buyLabel: 'Buy', disabled: s.player.cash < ammoPrice });
    for (const id of ['lockpick', 'phone', 'cigarettes']) {
      const it = DATA.ITEM_DEFS[id]; if (!it) continue; const price = Math.max(1, Math.round(it.value * (id === 'cigarettes' ? 1.1 : 0.95) * CR.stashMod(cw, s, stashId, id, day) * (1 - disc)));
      items.push({ id: 'i:' + id, name: it.name, desc: it.desc, price, glyph: it.name[0], buyLabel: 'Buy', disabled: s.player.cash < price });
    }
    // Selling: stolen stock and contraband in the player's bag.
    const seen = new Set<string>();
    for (const inv of s.player.inventory) {
      if (seen.has(inv.id)) continue; if (inv.kind !== 'contraband') continue; seen.add(inv.id);
      const it = DATA.ITEM_DEFS[inv.id]; if (!it) continue;
      const isWanted = inv.id === wanted;
      const price = Math.max(1, Math.round(it.value * 0.5 * clamp(CR.stashMod(cw, s, stashId, inv.id, day), 0.7, 1.18) * (1 + st.trust * 0.02) * (isWanted ? 1 + FU.FENCE_BONUS : 1)));
      items.push({ id: 'sell:' + inv.id, name: it.name, desc: `Sell one to ${h.dealer}. ${inv.qty > 1 ? `You carry ${inv.qty}. ` : ''}${isWanted ? `${h.dealer} wants this today and pays extra. ` : ''}He pays less for goods he already has too many of.`, price, glyph: it.name[0], buyLabel: 'Sell' });
    }
    // A second buyer from out of town pays more for the pick of the bag, but asking around raises heat.
    const best = [...s.player.inventory].filter((i) => i.kind === 'contraband' && !!DATA.ITEM_DEFS[i.id]).sort((a, b) => DATA.ITEM_DEFS[b.id].value - DATA.ITEM_DEFS[a.id].value)[0];
    if (best) {
      const it = DATA.ITEM_DEFS[best.id];
      const base = Math.max(1, Math.round(it.value * 0.5 * clamp(CR.stashMod(cw, s, stashId, best.id, day), 0.7, 1.18) * (1 + st.trust * 0.02) * (best.id === wanted ? 1 + FU.FENCE_BONUS : 1)));
      const sp = FU.secondBuyerPrice(base, day, s.seed, best.id);
      items.push({ id: 'second:' + best.id, name: `Second buyer: ${it.name}`, desc: `A buyer from out of town offers ${sp > base ? '+' : ''}$${sp - base} more than ${h.dealer}, but asking around draws attention (+${FU.SECOND_BUYER_HEAT} heat).`, price: sp, glyph: it.name[0], buyLabel: 'Sell' });
    }
    const trustLine = st.trust >= 2 ? `${h.dealer} knows your face now. The heavy stock is on the table.` : st.trust >= 1 ? `${h.dealer} remembers you from last time. A few more visits and he may open the locked case.` : `${h.dealer} keeps the firearms in a locked case for regulars. Buy, sell, come back.`;
    this.ui.openShop({
      kicker: `Stash house · ${h.name}`, title: `${h.dealer}'s table`,
      desc: 'Cash only. Nothing here has a paper trail, and nothing here is legal to carry into a police station.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Rounds ${s.player.ammo}`, items,
      footnote: `${trustLine} Prices drift with demand every day. ${cw.econ.notes.find((t) => t.startsWith(h.dealer)) ?? ''}`,
      onBuy: (id) => {
        const mod = (itemId: string): number => CR.stashMod(cw, s, stashId, itemId, day);
        if (id.startsWith('w:')) {
          const wid = id.slice(2); const wd = WP.WEAPON_DEFS[wid]; if (!wd) return;
          const price = Math.max(1, Math.round(wd.value * mod(wid) * (1 - CR.stashTrustDiscount(st))));
          if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
          s.player.cash -= price; this.giveWeapon(wid); st.boughtToday += 1; st.trust = Math.min(5, st.trust + 1);
          ST.pushLog(s, `Bought ${wd.name} from ${h.dealer}: -$${price}.`, 'crime'); this.ui.toast(`${wd.name} is yours.`, 'good'); SFX.sfxConfirm();
        } else if (id === 'ammo') {
          const price = Math.max(1, Math.round(WP.AMMO_PRICE * mod('ammo') * (1 - CR.stashTrustDiscount(st))));
          if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
          s.player.cash -= price; s.player.ammo += WP.AMMO_PACK; st.trust = Math.min(5, st.trust + 1);
          ST.pushLog(s, `Bought ${WP.AMMO_PACK} rounds from ${h.dealer}: -$${price}.`, 'crime'); this.ui.toast(`Rounds: ${s.player.ammo}.`, 'good'); SFX.sfxConfirm();
        } else if (id.startsWith('i:')) {
          const iid = id.slice(2); const it = DATA.ITEM_DEFS[iid]; if (!it) return;
          const price = Math.max(1, Math.round(it.value * (iid === 'cigarettes' ? 1.1 : 0.95) * mod(iid) * (1 - CR.stashTrustDiscount(st))));
          if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
          s.player.cash -= price; ST.addItem(s.player.inventory, iid, 1); st.trust = Math.min(5, st.trust + 1);
          ST.pushLog(s, `Bought ${it.name} from ${h.dealer}: -$${price}.`, 'crime'); SFX.sfxConfirm();
        } else if (id.startsWith('second:')) {
          const iid = id.slice(7); const it = DATA.ITEM_DEFS[iid]; if (!it) return;
          const base = Math.max(1, Math.round(it.value * 0.5 * clamp(mod(iid), 0.7, 1.18) * (1 + st.trust * 0.02) * (iid === wanted ? 1 + FU.FENCE_BONUS : 1)));
          const price = FU.secondBuyerPrice(base, day, s.seed, iid);
          if (!ST.removeItem(s.player.inventory, iid, 1)) return;
          s.player.cash += price; st.soldToday += 1; st.trust = Math.min(5, st.trust + 1);
          s.records.heat = clamp(s.records.heat + FU.SECOND_BUYER_HEAT, 0, 100);
          ST.pushLog(s, `Sold ${it.name} to a second buyer: +$${price}. Word gets around.`, 'money'); this.ui.toast(`A stranger takes the ${it.name.toLowerCase()} and pays $${price}.`, 'money'); SFX.sfxConfirm();
        } else if (id.startsWith('sell:')) {
          const iid = id.slice(5); const it = DATA.ITEM_DEFS[iid]; if (!it) return;
          const price = Math.max(1, Math.round(it.value * 0.5 * clamp(mod(iid), 0.7, 1.18) * (1 + st.trust * 0.02) * (iid === wanted ? 1 + FU.FENCE_BONUS : 1)));
          if (!ST.removeItem(s.player.inventory, iid, 1)) return;
          s.player.cash += price; st.soldToday += 1; st.trust = Math.min(5, st.trust + 1);
          ST.pushLog(s, `Sold ${it.name} to ${h.dealer}: +$${price}.`, 'money'); this.ui.toast(`${h.dealer} takes it and counts out $${price}.`, 'money'); SFX.sfxConfirm();
        }
        this.openStashShop(stashId);
      },
    });
  }

  // ── Security camera network ──────────────────────────────────────────
  /** One interaction point for every prison camera so the player can study or disable it. */
  private buildCameraProps(): void {
    const list = this.prisonWorld.prison.interactables;
    for (const def of CAM.PRISON_CAMERAS) {
      list.push({
        id: 'cam:' + def.id, label: 'Security camera — ' + def.area, pos: new THREE.Vector3(def.x, 1.1, def.z), radius: 1.75,
        active: () => this.worldMode === 'prison' && CAM.prisonRun(this.state.expansion.cameras, def.id).status === 'active',
        action: () => this.tamperCamera(def.id),
      });
    }
  }

  /** Red light for a live camera, dark light for a damaged one. */
  private applyCameraVisuals(): void {
    const cam = this.state.expansion.cameras;
    for (const def of CAM.PRISON_CAMERAS) {
      const model = this.prisonWorld.cameraMeshes[def.id]; if (!model) continue;
      const led = model.userData.led as THREE.MeshStandardMaterial | undefined;
      if (led) led.emissiveIntensity = CAM.prisonRun(cam, def.id).status === 'active' ? 2.2 : 0.05;
    }
  }

  /**
   * Cameras only matter during escape-related activity: being somewhere restricted, working a
   * route step, or carrying escape tools through the block. Ordinary wandering is not recorded.
   */
  private escapeActivity(): string | null {
    const s = this.state; const px = this.playerPos.x, pz = this.playerPos.z;
    const notice = this.restrictedNotice(px, pz); if (notice) return notice;
    const abs = ST.absMinute(s); const last = s.expansion.escape.lastAttempt;
    if (last && abs - last.abs <= 45) return 'Working on an escape route';
    const inCellHouse = px > -24 && px < 19 && pz > -28 && pz < -2;
    const tools = s.player.inventory.some((i) => i.id === 'wrench' || i.id === 'cutters' || i.id === 'lockpick');
    if (tools && !inCellHouse) return 'Carrying escape tools through the block';
    return null;
  }

  private updatePrisonCameras(dt: number): void {
    const s = this.state; const cam = s.expansion.cameras;
    const active = this.worldMode === 'prison' && s.player.inPrison && !this.isSolitary() && !this.isInvisible() ? this.escapeActivity() : null;
    const px = this.playerPos.x, pz = this.playerPos.z;
    for (const def of CAM.PRISON_CAMERAS) {
      const run = CAM.prisonRun(cam, def.id);
      if (!active || run.status !== 'active' || !CAM.inCameraCone(def, px, pz)
        || raycast2D(this.data.colliders, def.x, def.z, px, pz, 0.05) < 0.999) {
        run.detected = Math.max(0, run.detected - dt * 0.55);
        continue;
      }
      const d = Math.hypot(px - def.x, pz - def.z);
      const rate = clamp(1 - d / (def.range + 2), 0.3, 1) * (this.crouching ? 0.55 : 1);
      run.detected = Math.min(1, run.detected + dt * rate * 0.42);
      if (run.detected >= 1) { run.detected = 0; this.onPrisonCameraIncident(def, active); return; }
    }
  }

  private onPrisonCameraIncident(def: CAM.PrisonCameraDef, reason: string): void {
    if (this.isInvisible()) return;
    const s = this.state; const cam = s.expansion.cameras; const pr = s.player.prison; const abs = ST.absMinute(s);
    const run = CAM.prisonRun(cam, def.id);
    run.lastIncidentDay = s.time.day;
    cam.incidents.unshift({ abs, day: s.time.day, cameraId: def.id, label: def.label, reason });
    if (cam.incidents.length > 30) cam.incidents.length = 30;
    pr.alert = clamp(pr.alert + 0.22, 0, 1); pr.security = clamp(pr.security + 0.015, 0, 1);
    s.records.investigation = Math.min(100, s.records.investigation + 2);
    PAI.noteSuspicious(s.expansion.prisonAi, abs, `A security camera flagged movement: ${reason}.`, 9);
    ST.pushLog(s, `A camera at ${def.label} turns red. Somewhere a monitor just lit up.`, 'crime');
    this.detection = clamp(this.detection + 0.35, 0, 0.9);
    if (this.anyGuardSpots(11)) { void this.caughtByGuard('A security camera flagged you — ' + reason.toLowerCase()); return; }
    this.ui.toast('A camera light turns red. Keep moving.', 'bad');
  }

  private tamperCamera(camId: string): void {
    const def = CAM.PRISON_CAMERA_BY_ID[camId]; if (!def) return;
    const s = this.state; const run = CAM.prisonRun(s.expansion.cameras, camId); const pr = s.player.prison;
    if (run.status !== 'active') return;
    this.ui.openChoiceModal({
      kicker: 'Security camera', title: def.label,
      html: `<p>A camera housing is bolted to a short steel arm. A small red light blinks beside the lens, which is turned across the ${this.escapeHtml(def.area.toLowerCase())}. A thin cable runs down the wall to a junction box.</p><p class="muted">A damaged camera stops recording. Guards on their rounds notice damage and maintenance fixes one every so often.</p>`,
      choices: [
        { label: 'Smash the housing and pull the cable', desc: 'About 5 minutes. The red light dies. The damage will be noticed.', primary: true, danger: true, action: () => {
          this.ui.closeModal();
          this.advanceTime(5);
          if (this.anyGuardSpots(11)) { void this.caughtByGuard('Caught damaging a security camera at ' + def.label); return; }
          run.status = 'damaged'; run.detected = 0;
          pr.alert = clamp(pr.alert + 0.2, 0, 1); pr.security = clamp(pr.security + 0.02, 0, 1);
          s.expansion.prisonAi.suspicion = clamp(s.expansion.prisonAi.suspicion + 8, 0, 100);
          this.applyCameraVisuals();
          ST.pushLog(s, `Put a security camera out of action: ${def.label}.`, 'crime');
          this.ui.toast('The red light goes out. Plastic and glass crunch under your shoe.', 'crime');
          this.saveAuto();
        } },
        { label: 'Leave it alone', action: () => this.ui.closeModal() },
      ],
    });
  }

  /** Values a recording shares across cameras: light, weather, posture, outfit and the case file. */
  private footageCtx(): Omit<CAM.FootageInput, 'cameraId' | 'label' | 'buildingId' | 'kind' | 'quality' | 'district' | 'distance' | 'reach' | 'exterior'> {
    const s = this.state; const m = s.expansion.manhunt; const am = s.expansion.adaptive;
    return {
      hour: Math.floor(s.time.minutes / 60), weather: s.time.weather, crouching: this.crouching, outfit: s.player.outfit,
      policeProgress: m.police.progress, policeIntel: am.policeIntel, identityActive: s.identity.active,
    };
  }

  private suspiciousLook(): boolean {
    const night = this.state.time.minutes < 360 || this.state.time.minutes >= 1200;
    return (this.crouching && night) || this.state.player.inventory.some((i) => i.kind === 'contraband');
  }

  /** Record the exterior and interior camera of the building that was just entered. */
  private recordBuildingCameras(buildingId: string): void {
    const s = this.state; const p = s.player;
    if (!p.escaped || p.inPrison || this.isInvisible()) return;
    const premise = CAM.PREMISE_BY_BUILDING[buildingId]; if (!premise || !premise.monitored) return;
    const cam = s.expansion.cameras; const abs = ST.absMinute(s);
    const district = this.manhuntDistrict(p.returnPos.x, p.returnPos.z);
    const kind = this.suspiciousLook() ? 'suspicious' : 'visit';
    const ctx = this.footageCtx();
    if (CAM.canRecord(cam, premise.ext.id, abs, 20)) {
      CAM.recordFootage(cam, { ...ctx, cameraId: premise.ext.id, label: premise.ext.label, buildingId, kind, quality: premise.ext.quality, district, distance: 1.2, reach: 7, exterior: true }, abs);
      CAM.markRecorded(cam, premise.ext.id, abs);
    }
    if (premise.int && CAM.canRecord(cam, premise.int.id, abs, 20)) {
      CAM.recordFootage(cam, { ...ctx, cameraId: premise.int.id, label: premise.int.label, buildingId, kind, quality: premise.int.quality, district, distance: 2, reach: 14, exterior: false }, abs);
      CAM.markRecorded(cam, premise.int.id, abs);
    }
  }

  private updateCameras(dt: number): void {
    const s = this.state; const cam = s.expansion.cameras; const abs = ST.absMinute(s);
    // 1. Delayed city reports: evaluated only when the in-game clock reaches their time.
    if (cam.pending.length && s.expansion.manhunt.police.opened) {
      for (const n of CAM.processPending(cam, s.expansion.manhunt, s.expansion.adaptive, abs, s.seed)) {
        ST.pushLog(s, n.text, 'info');
        if (n.notify) this.ui.toast(n.text, 'info');
      }
    }
    // 2. Prison cameras run every frame but only accumulate while the player is doing something risky.
    this.updatePrisonCameras(dt);
    // 3. Exterior city cameras: a short range check a few times a second, no rendering.
    this.camT += dt; if (this.camT < 0.25) return; this.camT = 0;
    if (this.worldMode !== 'city' || !s.player.escaped || s.player.inPrison || this.driving || this.isInvisible()) return;
    const px = this.playerPos.x, pz = this.playerPos.z;
    let best: CAM.CityPremiseDef | null = null; let bd = 6.5;
    for (const premise of CAM.MONITORED_PREMISES) {
      const d = Math.hypot(px - premise.door.x, pz - premise.door.z);
      if (d < bd) { bd = d; best = premise; }
    }
    if (!best || !CAM.canRecord(cam, best.ext.id, abs, 30)) return;
    const district = this.manhuntDistrict(px, pz);
    CAM.recordFootage(cam, {
      ...this.footageCtx(), cameraId: best.ext.id, label: best.ext.label, buildingId: best.buildingId,
      kind: this.suspiciousLook() ? 'suspicious' : 'visit', quality: best.ext.quality, district, distance: bd, reach: 7, exterior: true,
    }, abs);
    CAM.markRecorded(cam, best.ext.id, abs);
  }

  /** Buy, place and manage cameras on the player's own property or business. */
  securityAction(ownerKey: string, action: string, payload: any = {}): { ok: boolean; msg: string } {
    const s = this.state; const cam = s.expansion.cameras; const abs = ST.absMinute(s);
    const isBiz = ownerKey.startsWith('biz:');
    const owner = isBiz ? s.businesses.find((b) => 'biz:' + b.id === ownerKey) : s.properties.find((p) => 'prop:' + p.id === ownerKey);
    if (!owner) return { ok: false, msg: 'This security system is not yours.' };
    const sec = CAM.ownedSecurity(cam, ownerKey);
    if (action === 'install-int' || action === 'install-ext') {
      const kind: 'interior' | 'exterior' = action === 'install-int' ? 'interior' : 'exterior';
      const have = sec.cameras.filter((c) => c.kind === kind).length;
      if (have >= CAM.MAX_OWNED_CAMERAS[kind]) return { ok: false, msg: `This system already has the maximum of ${CAM.MAX_OWNED_CAMERAS[kind]} ${kind} cameras.` };
      const cost = CAM.CAMERA_PRICES[kind];
      if (!this.spend(cost, true)) return { ok: false, msg: `A camera costs $${cost}. You cannot cover that right now.` };
      const seq = (typeof s.flags.ownCamSeq === 'number' ? s.flags.ownCamSeq : 0) + 1; s.flags.ownCamSeq = seq;
      sec.cameras.push({ id: 'own' + seq, kind, status: 'active', installedAbs: abs });
      sec.recording = true;
      ST.pushLog(s, `Bought and installed a ${kind} security camera at ${owner.name}: -$${cost}.`, 'money');
      if (this.worldMode === 'interior' && this.interior?.buildingId === owner.buildingId) this.refreshInterior();
      this.saveAuto();
      return { ok: true, msg: `Camera ${seq} installed. Recording is on and storage keeps ${sec.storageDays} days.` };
    }
    if (action === 'toggle-rec') {
      sec.recording = !sec.recording;
      return { ok: true, msg: sec.recording ? 'Recording system switched on.' : 'Recording system switched off. The cameras stay dark.' };
    }
    if (action === 'storage') {
      if (sec.storageDays >= CAM.STORAGE_DAYS.extended) return { ok: false, msg: 'Recordings are already kept for 30 days.' };
      if (!this.spend(CAM.CAMERA_PRICES.storage, true)) return { ok: false, msg: `The storage upgrade costs $${CAM.CAMERA_PRICES.storage}.` };
      sec.storageDays = CAM.STORAGE_DAYS.extended;
      ST.pushLog(s, `Upgraded camera storage at ${owner.name} to 30 days: -$${CAM.CAMERA_PRICES.storage}.`, 'money');
      return { ok: true, msg: 'Storage upgraded. Recordings are kept for 30 days.' };
    }
    if (action === 'toggle-cam') {
      const c = sec.cameras.find((x) => x.id === payload.cameraId); if (!c) return { ok: false, msg: 'No such camera.' };
      c.status = c.status === 'active' ? 'offline' : 'active';
      return { ok: true, msg: `The ${c.kind} camera is now ${c.status === 'active' ? 'on' : 'off'}.` };
    }
    return { ok: false, msg: 'Nothing happens.' };
  }

  /** Render one camera view on demand for the security monitor (never in the background). */
  captureLiveView(ownerKey: string, cameraId: string): { url: string | null; label: string; note: string } {
    const s = this.state; const sec = s.expansion.cameras.owned[ownerKey];
    const c = sec?.cameras.find((x) => x.id === cameraId);
    const owner = ownerKey.startsWith('biz:') ? s.businesses.find((b) => 'biz:' + b.id === ownerKey) : s.properties.find((p) => 'prop:' + p.id === ownerKey);
    if (!c || !owner || !sec) return { url: null, label: 'Camera', note: 'Camera not found.' };
    const label = `${owner.name} · ${c.kind} camera ${c.id.replace('own', '')}`;
    if (c.status !== 'active' || !sec.recording) return { url: null, label, note: 'No signal. The camera or the recording system is switched off.' };
    let pos: THREE.Vector3 | null = null; let target: THREE.Vector3 | null = null;
    if (this.worldMode === 'interior' && this.interior?.buildingId === owner.buildingId && c.kind === 'interior') {
      const b = this.interior;
      pos = new THREE.Vector3(b.bounds.minX + 0.5, 2.85, b.bounds.minZ + 0.5);
      target = new THREE.Vector3(0.4, 0.9, b.bounds.maxZ - 1.6);
    } else if (this.worldMode === 'city' && c.kind === 'exterior') {
      const bd = DATA.BUILDING_BY_ID[owner.buildingId];
      if (bd) { const fz = bd.z + bd.d / 2; pos = new THREE.Vector3(bd.x + 1.5, 3.05, fz + 0.3); target = new THREE.Vector3(bd.x, 1.0, fz + 4.2); }
    }
    if (!pos || !target) return { url: null, label, note: 'No signal here. Be inside the building for an interior camera, or on the street outside it for an exterior camera.' };
    const url = this.renderFeed(pos, target);
    return { url, label, note: url ? '' : 'The feed could not be drawn on this device.' };
  }

  private renderFeed(pos: THREE.Vector3, target: THREE.Vector3): string | null {
    try {
      const w = 320, h = 180; const r = this.engine.renderer;
      const camObj = new THREE.PerspectiveCamera(62, w / h, 0.1, 140); camObj.position.copy(pos); camObj.lookAt(target);
      const rt = new THREE.WebGLRenderTarget(w, h); const prev = r.getRenderTarget();
      r.setRenderTarget(rt); r.render(this.engine.scene, camObj);
      const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px);
      r.setRenderTarget(prev); rt.dispose();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d'); if (!ctx) return null;
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) { const src = (h - 1 - y) * w * 4; img.data.set(px.subarray(src, src + w * 4), y * w * 4); }
      ctx.putImageData(img, 0, 0);
      return cv.toDataURL('image/png');
    } catch (e) { console.warn('Camera feed failed', e); return null; }
  }

  /** The corkboard in the Metro Police public lobby: the only part of the investigation the player can walk up and read. */
  private policeBoard(): void {
    const s = this.state; const am = s.expansion.adaptive; const m = s.expansion.manhunt;
    const lines: string[] = [];
    if (!m.police.opened) lines.push('Community notices, a lost dog, a bake sale. No faces on the board this week.');
    else {
      lines.push('A composite sketch from the Blackridge intake photograph is pinned beside a street map of the city.');
      if (AM.stagnationDays(am, s.time.day) >= 5) lines.push('A typed note in the corner reads: “Tip line quiet. Watch for anyone new who keeps to themselves.”');
      if (am.stagnation.tips > 0) lines.push(`The tip line log shows ${am.stagnation.tips} anonymous call${am.stagnation.tips === 1 ? '' : 's'} about the escape.`);
      if (am.policeIntel >= 60) lines.push('Several streets on the map carry fresh pencil marks, with times written beside them.');
      if (m.fbi.opened) lines.push('A second board has gone up beside the first, with a federal seal at the top and coloured string running between the pins.');
      lines.push('You can read the notices. The case files stay behind the counter.');
    }
    this.flavor('Metro Police · public lobby', 'The board on the wall', `<p>${lines.join('</p><p>')}</p>`);
  }

  private talkVendor(index: number): void {
    const s = this.state; const net = s.expansion.identityNet; const def = IDN.VENDOR_DEFS[index]; const pkg = IDN.packageFor(index); const vs = IDN.vendorState(net, index);
    if (!def || !vs) return;
    if (IDN.discoverVendor(net, index)) ST.pushLog(s, `Met ${def.name} in the city. ${def.door}`, 'info');
    const complete = pkg.tier === 'complete';
    const html = `<p>${this.escapeHtml(def.door)}</p>
      <p>${complete ? 'He does not sell paper off a shelf. He builds a person: a name, a birth record, school years, jobs, a place they lived, people who would swear they knew them. It takes weeks, and it costs a fortune. What comes out has always been there.' : 'What is on offer is paper. It will hold at a front desk and come apart under a second look.'}</p>
      <p><strong>${this.escapeHtml(pkg.name)} — $${pkg.price.toLocaleString('en-US')}</strong><br>${this.escapeHtml(pkg.summary)}</p>
      <p class="muted">${this.escapeHtml(pkg.restrictions)}</p>`;
    const choices: DialogueChoice[] = [];
    if (!vs.bought) choices.push({
      label: `Buy — $${pkg.price.toLocaleString('en-US')}`, primary: true, disabled: !this.canAfford(pkg.price),
      desc: canAffordText(this.canAfford(pkg.price), complete ? 'A complete history that has always existed.' : 'A limited identity. It will hold for a while.'),
      action: () => { this.ui.closeModal(); this.buyIdentityPackage(index); },
    });
    else choices.push({ label: 'Those papers are already yours', disabled: true, action: () => {} });
    choices.push({ label: 'Say nothing and walk away', action: () => this.ui.closeModal() });
    this.ui.openChoiceModal({ kicker: def.role, title: def.name, html, choices, wide: true });
  }

  private buyIdentityPackage(index: number): void {
    const s = this.state; const net = s.expansion.identityNet; const abs = ST.absMinute(s);
    const res = IDN.buyPackage(net, index, { cash: s.player.cash, bank: s.player.bank }, s.time.day);
    if (!res.ok || !res.fields || !res.pkg) { this.ui.toast(res.message, 'bad'); return; }
    if (!this.spend(res.price ?? 0, true)) { this.ui.toast('The money is not there.', 'bad'); return; }
    // The old story is gone. The new papers set the consistency from here.
    Object.assign(s.identity, res.fields);
    s.identity.active = true; s.identity.consistency = res.consistency ?? 80;
    // Keep every set of papers in the bag so the player can switch or burn them.
    const bag = FU.fakeIds(s);
    bag.push({ pkg: res.pkg.id, name: `${res.fields.firstName} ${res.fields.lastName}`, fields: { ...res.fields }, risk: res.risk ?? 0.3, consistency: res.consistency ?? 80, maker: IDN.VENDOR_DEFS[index]?.name ?? 'Unknown', day: s.time.day });
    s.flags.fakeIds = bag;
    AM.markProgress(s.expansion.adaptive, s.time.day, 'identity');
    s.identity.claimsHistory.unshift({ field: 'Identity', oldValue: `${s.player.intakeFirst} ${s.player.intakeLast}`, newValue: `${res.fields.firstName} ${res.fields.lastName}`, day: s.time.day });
    this.exposure = clamp(this.exposure + 0.15, 0, 1);
    MH.registerPublicAct(s.expansion.manhunt, 'identity', abs, res.complete ? 0.4 : 1);
    ST.pushLog(s, res.message + (res.complete ? ' Everything the city will ever check says this person existed all along.' : ' It is thin paper, but it is a name.'), 'info');
    this.ui.openConsequence({
      kicker: 'A new name', title: `${res.fields.firstName} ${res.fields.lastName}`,
      html: `<p>${this.escapeHtml(res.message)}</p><p>Occupation: <strong>${this.escapeHtml(res.fields.occupation)}</strong> · Born ${this.escapeHtml(res.fields.dob)} · From ${this.escapeHtml(res.fields.hometown)}</p><p class="muted">${res.complete ? 'The history is backdated and complete. It will not fall apart in a records check.' : 'The history is thin. A careful officer, a background check, or a bad week could pull it apart.'}</p>`,
      choices: [{ label: 'Start living it', primary: true, action: () => this.ui.closeModal() }],
    });
    this.saveAuto();
  }

  crewCandidates(day: number): { id: string; name: string; skill: number; ambition: number; cost: number }[] {
    const crew = this.state.expansion.crew;
    const r = SYS.rngFrom(`${this.state.seed}:crewpick:${day}`);
    const pool: { id: string; name: string }[] = [];
    for (const n of DATA.NPCS) if (n.mode === 'city' && n.street && (n.isUnderworld || n.isDealer)) pool.push({ id: n.id, name: n.name });
    for (let i = 0; i < DATA.EMPLOYEE_NAMES.length; i++) pool.push({ id: 'hire_' + i, name: DATA.EMPLOYEE_NAMES[i] });
    const free = pool.filter((p) => !crew.members.some((m) => m.id === p.id));
    const out: { id: string; name: string; skill: number; ambition: number; cost: number }[] = [];
    const used = new Set<number>();
    let guard = 0;
    while (out.length < 3 && used.size < free.length && guard++ < 60) {
      const i = Math.floor(r() * free.length);
      if (used.has(i)) continue; used.add(i);
      const skill = 0.3 + r() * 0.65, ambition = 20 + r() * 65;
      out.push({ id: free[i].id, name: free[i].name, skill: Math.round(skill * 100) / 100, ambition: Math.round(ambition), cost: Math.round((260 + skill * 520) / 10) * 10 });
    }
    return out;
  }

  crewAction(action: string, arg = ''): { ok: boolean; msg: string } {
    const s = this.state; const crew = s.expansion.crew; const day = s.time.day;
    let ok = true; let msg = '';
    if (action === 'found') {
      if (s.player.inPrison) return { ok: false, msg: 'You are in no position to run a crew from a cell.' };
      if (crew.founded) return { ok: false, msg: 'You already run a crew.' };
      const name = arg.trim().slice(0, 28) || 'The Quiet Hand';
      const hq = DATA.CITY_BUILDINGS.find((b) => b.kind === 'warehouse')?.name ?? 'A rented back room';
      CREW.foundCrew(crew, name, hq, day);
      AM.markProgress(s.expansion.adaptive, day, 'crew');
      ST.pushLog(s, `Founded ${name}. ${hq} is the meeting place.`, 'info');
      msg = `${name} exists now. ${hq} is where people find you.`;
    } else if (action === 'recruit') {
      const cand = this.crewCandidates(day).find((c) => c.id === arg);
      if (!cand) { ok = false; msg = 'That person is not around today.'; }
      else if (!CREW.canRecruit(crew)) { ok = false; msg = 'The crew is full.'; }
      else if (!this.spend(cand.cost, true)) { ok = false; msg = `You need $${cand.cost} to bring them in.`; }
      else {
        CREW.recruitMember(crew, { ...cand, loyalty: 40 + Math.round((s.relationships[cand.id]?.trust ?? 0) * 0.3) }, 'runner', day);
        AM.markProgress(s.expansion.adaptive, day, 'crew');
        ST.pushLog(s, `${cand.name} joined the crew as a runner.`, 'crime'); msg = `${cand.name} is in.`;
      }
    } else if (action === 'role') {
      const m = crew.members.find((x) => x.id === arg && x.status === 'active');
      if (!m) { ok = false; msg = 'No such member.'; }
      else {
        const roles: CrewRole[] = CREW.CREW_ROLES.map((r) => r.id).filter((r) => r !== 'boss');
        const next = roles[(roles.indexOf(m.role) + 1) % roles.length];
        CREW.assignRole(crew, m.id, next); msg = `${m.name} is now a ${CREW.roleName(next)}.`;
      }
    } else if (action === 'dismiss') {
      if (CREW.dismissMember(crew, arg)) msg = 'They hand back their keys and walk.'; else { ok = false; msg = 'No such member.'; }
    } else if (action === 'enterprise') {
      const opt = CREW.CREW_ENTERPRISE_TYPES.find((x) => x.id === arg);
      if (!opt) { ok = false; msg = 'That is not an option.'; }
      else if (crew.enterprises.filter((e) => e.active).length >= CREW.MAX_ENTERPRISES) { ok = false; msg = 'You run too many operations already.'; }
      else if (!this.spend(opt.cost, true)) { ok = false; msg = `Starting that takes $${opt.cost}.`; }
      else {
        const cp = this.playerCityPos();
        CREW.addEnterprise(crew, { name: opt.name, district: this.manhuntDistrict(cp.x, cp.z), income: opt.income, risk: opt.risk }, day);
        AM.markProgress(s.expansion.adaptive, day, 'crew');
        ST.pushLog(s, `Started a crew operation: ${opt.name}.`, 'crime'); msg = `${opt.name} is running.`;
      }
    } else { ok = false; msg = 'Nothing happens.'; }
    this.saveAuto();
    return { ok, msg };
  }

  careerAction(action: string, arg = ''): { ok: boolean; msg: string } {
    const s = this.state; const career = s.expansion.career; const day = s.time.day;
    let ok = true; let msg = '';
    if (action === 'study') {
      const track = arg as CareerTrack;
      if (!['law', 'medicine', 'trades', 'hospitality', 'business'].includes(track)) { ok = false; msg = 'No such course.'; }
      else if (s.player.inPrison) { ok = false; msg = 'Evening classes are out in the city, not in here.'; }
      else if (career.track !== 'none' && career.track !== track) { ok = false; msg = 'You are already in another career. Finish it before changing course.'; }
      else if (s.flags.studyDay === `${day}:${track}`) { ok = false; msg = 'You already sat a class today.'; }
      else if (!this.spend(120, true)) { ok = false; msg = 'The course fee is $120.'; }
      else {
        s.flags.studyDay = `${day}:${track}`;
        const step = CAR.addCareerXp(career, track, 45 + Math.round(Math.random() * 15));
        AM.markProgress(s.expansion.adaptive, day, 'study');
        this.advanceTime(90);
        const info = CAR.careerInfo(career);
        msg = `Evening classes done. ${info.title}${step?.promoted ? ' — promoted.' : ''}`;
        ST.pushLog(s, `Evening classes (${track}): ${step?.promoted ? 'promoted to ' + step.title : 'progress made'}.`, 'info');
      }
    } else if (action === 'renovate' || action === 'rentout' || action === 'endtenancy' || action === 'sell') {
      const prop = s.properties.find((p) => p.id === arg);
      if (!prop || prop.mode !== 'owned') { ok = false; msg = 'You do not own that property.'; }
      else if (action === 'renovate') {
        const lvl = CAR.propertyLevel(prop);
        const cost = CAR.renovationCost(lvl);
        if (lvl >= 3) { ok = false; msg = 'It is fully renovated already.'; }
        else if (!this.spend(cost, true)) { ok = false; msg = `Renovation costs $${cost}.`; }
        else { CAR.renovateProperty(prop); AM.markProgress(s.expansion.adaptive, day, 'property'); msg = `${prop.name} renovated (level ${CAR.propertyLevel(prop)} of 3).`; ST.pushLog(s, `Renovated ${prop.name} (−$${cost}).`, 'money'); }
      } else if (action === 'rentout') {
        if (prop.tenant) { ok = false; msg = 'Someone already rents it.'; }
        else { const t = CAR.rentOutProperty(prop, s.seed, day); msg = t ? `${t.name} signed a lease at $${t.rent}/week.` : 'Nobody is looking for a place right now.'; if (t) { ST.pushLog(s, `${t.name} rents ${prop.name} at $${t.rent}/week.`, 'money'); if (typeof s.flags.estateSettledDay !== 'number') s.flags.estateSettledDay = day; } }
      } else if (action === 'endtenancy') {
        const t = CAR.endTenancy(prop); msg = t ? `${t.name} moved out.` : 'Nobody lives there.';
      } else {
        const value = CAR.sellProperty(prop, s.seed, day);
        s.properties = s.properties.filter((p) => p.id !== prop.id);
        this.syncHomeExteriors();
        s.player.bank += value; msg = `Sold ${prop.name} for $${value.toLocaleString('en-US')} into your bank.`; ST.pushLog(s, msg, 'money');
        MH.registerPublicAct(s.expansion.manhunt, 'luxury', ST.absMinute(s), value > 20000 ? 1 : 0.4);
      }
    } else { ok = false; msg = 'Nothing happens.'; }
    this.saveAuto();
    return { ok, msg };
  }

  // ── City exterior actions ────────────────────────────────────────────
  private async enterBuildingAction(buildingId: string): Promise<void> {
    const b = DATA.BUILDING_BY_ID[buildingId]; if (!b || !b.enterable) return;
    if (b.interior === 'house' || b.interior === 'apartment') {
      const owned = this.state.properties.find((p) => p.buildingId === b.id);
      if (!owned && ((b.price ?? 0) > 0 || (b.rent ?? 0) > 0)) { this.openPropertyOffer(b); return; }
    }
    // Some warehouses hide a stash house behind the front room. Nobody marks it on a map.
    const stash = CR.STASH_BY_BUILDING[b.id];
    if (stash && this.worldMode === 'city') {
      const st = this.state.expansion.crime.stashes[stash.id];
      if (!st.discovered) {
        const chance = 0.35 + Math.min(0.2, this.state.player.needs.fitness / 500) + (this.state.player.needs.stamina > 60 ? 0.05 : 0);
        if (Math.random() < chance) {
          CR.discoverStash(this.state.expansion.crime, this.state, this.crimeCtx(), stash.id, 'explore');
        } else {
          this.advanceTime(2);
          this.flavor(stash.name, 'A door that does not open', `<p>The front is quiet. Behind the roller door something heavy shifts, and then stops. Before you can look closer a chain rattles on the inside and a voice says: <em>“We are closed.”</em></p><p>The windows are painted over. Whatever is back there, they do not want visitors who were not sent.</p>`, 'You try the door. A chain rattles on the other side and nothing opens.');
          return;
        }
      }
      await this.enterInterior(b.id, 'stash');
      return;
    }
    await this.enterInterior(b.id);
  }

  private openPropertyOffer(b: BuildingDef): void {
    const s = this.state; const price = b.price ?? 0; const rent = b.rent ?? 0; const day = s.time.day;
    const choices: DialogueChoice[] = [];
    if (price > 0) choices.push({
      label: `Buy outright — $${price.toLocaleString('en-US')}`, desc: canAffordText(this.canAfford(price), 'No weekly cost. The deed is yours.') || '', primary: true, disabled: !this.canAfford(price),
      action: () => {
        this.ui.closeModal(); if (!this.spend(price, true)) return;
        s.properties.push({ id: 'prop' + Date.now().toString(36), buildingId: b.id, name: b.name, mode: 'owned', weeklyCost: 0, purchasePrice: price, sinceDay: day, furniture: [], missedPayments: 0, safeLevel: 0 });
        s.stats.propertiesBought++;
        AM.markProgress(s.expansion.adaptive, day, 'property');
        const sign = this.cityWorld.listingSigns[b.id]; if (sign) sign.visible = false;
        this.syncHomeExteriors();
        ST.pushLog(s, `Bought ${b.name} for $${price.toLocaleString('en-US')}.`, 'money');
        this.ui.toast(`You own ${b.name}. The door is yours now.`, 'good');
        void this.enterInterior(b.id);
      },
    });
    if (rent > 0) choices.push({
      label: `Rent — $${rent} per week`, desc: canAffordText(this.canAfford(rent), `First week paid now. ${b.rent ? 'Rent is collected every seven days from your bank, then cash.' : ''}`), disabled: !this.canAfford(rent),
      action: () => {
        this.ui.closeModal(); if (!this.spend(rent, true)) return;
        s.properties.push({ id: 'prop' + Date.now().toString(36), buildingId: b.id, name: b.name, mode: 'rent', weeklyCost: rent, purchasePrice: price, sinceDay: day, furniture: [], missedPayments: 0, safeLevel: 0 });
        AM.markProgress(s.expansion.adaptive, day, 'property');
        const sign = this.cityWorld.listingSigns[b.id]; if (sign) sign.visible = false;
        this.syncHomeExteriors();
        ST.pushLog(s, `Rented ${b.name} at $${rent}/week.`, 'info');
        this.ui.toast(`You have the keys to ${b.name}.`, 'good');
        void this.enterInterior(b.id);
      },
    });
    choices.push({ label: 'Walk away', action: () => this.ui.closeModal() });
    this.ui.openChoiceModal({
      kicker: 'For sale' + (rent ? ' · for rent' : ''), title: b.name,
      html: `<p>${this.escapeHtml(b.description)}</p><p>${price ? `<strong>Sale price:</strong> $${price.toLocaleString('en-US')}` : ''}${rent ? ` &nbsp;·&nbsp; <strong>Rent:</strong> $${rent} per week` : ''}</p><p class="muted">${this.escapeHtml(b.district)}. A home is a door that locks, a bed you chose, and an address you can give people — or not give them.</p>`,
      choices, wide: true,
    });
  }

  private genericDoor(bId: string): void {
    const b = DATA.BUILDING_BY_ID[bId]; if (!b) return;
    this.flavor(b.name, 'The door is locked', `<p>${this.escapeHtml(b.description)}</p><p>${this.escapeHtml(b.district)}. There is no way in from here.</p>`);
  }

  private fuelPump(): void {
    const s = this.state; let best: VehicleInst | null = null; let bd = 24;
    for (const v of this.cityVehicles) { const d = Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z); if (d < bd) { bd = d; best = v; } }
    if (!best) { this.flavor('Fuel Stop 24', 'Two pumps, no car', '<p>Two fuel pumps stand under a humming neon canopy. A sign on the pillar reads: <em>PRE-PAY IN THE SHOP · UNLEADED $4.80/gal</em>. There is no vehicle at the pump.</p>'); return; }
    if (best.fuel >= 99.4) { this.ui.toast(`The ${best.name} has a full tank.`, 'info'); return; }
    const cost = Math.round((100 - best.fuel) * 0.048 * 100) / 100;
    if (!this.canAfford(cost)) { this.ui.toast(`A fill-up costs $${cost.toFixed(2)}. You cannot cover it.`, 'bad'); return; }
    this.spend(cost, true); best.fuel = 100;
    this.advanceTime(6);
    if (best.ownedId) { const v = s.vehicles.find((x) => x.id === best!.ownedId); if (v) v.fuel = 100; }
    ST.pushLog(s, `Filled ${best.name} at the pump: -$${cost.toFixed(2)}.`, 'money');
    this.ui.toast(`Tank filled — $${cost.toFixed(2)}.`, 'money');
    this.saveAuto();
  }

  // ── Jobs & home life ─────────────────────────────────────────────────
  private workCity(bId: string): void {
    const job = this.state.jobs[bId]; if (!job) return;
    const hours = job.shiftHours; this.advanceTime(hours * 60);
    const n = this.state.player.needs;
    n.hunger = clamp(n.hunger - 2.4 * hours, 0, 100); n.thirst = clamp(n.thirst - 2.9 * hours, 0, 100); n.sleep = clamp(n.sleep - 1.4 * hours, 0, 100);
    n.hygiene = clamp(n.hygiene - 1.2 * hours, 0, 100); n.stress = clamp(n.stress + 0.8 * hours, 0, 100); n.stamina = clamp(n.stamina - 8, 0, 100);
    const pay = Math.round(job.wage * hours);
    this.state.player.cash += pay; this.state.stats.shiftsWorked++; this.state.player.jobTitle = job.title; this.state.player.credit = Math.min(850, this.state.player.credit + 1);
    const cstep = CAR.addCareerXp(this.state.expansion.career, CAR.careerTrackFor(bId, job.title), 12 + hours * 8);
    if (cstep?.promoted) { ST.pushLog(this.state, `Career: promoted to ${cstep.title}.`, 'good'); this.ui.toast(`Promotion — ${cstep.title}.`, 'good'); }
    AM.markProgress(this.state.expansion.adaptive, this.state.time.day, 'work');
    ST.pushLog(this.state, `Worked a ${hours}-hour shift as ${job.title}: +$${pay}.`, 'money');
    this.ui.toast(`Shift complete — ${job.title}: +$${pay}.`, 'money');
    this.saveAuto();
  }

  private fridgeSnack(): void {
    const s = this.state;
    if (this.inUnownedHome()) { this.ui.toast('The fridge belongs to the people who live here.', 'info'); return; }
    if (s.flags.fridgeDay === s.time.day) { this.ui.toast('You have picked the fridge clean for today.', 'info'); return; }
    s.flags.fridgeDay = s.time.day; this.advanceTime(12);
    const n = s.player.needs; n.hunger = clamp(n.hunger + 28, 0, 100); n.thirst = clamp(n.thirst + 10, 0, 100); n.stress = clamp(n.stress - 2, 0, 100);
    this.ui.toast('You put together a cold plate from the fridge.', 'good');
  }

  private clinicHeal(): void {
    const s = this.state; const n = s.player.needs; const cost = 40 + (n.health < 40 ? 30 : 0);
    this.ui.openChoiceModal({
      kicker: 'St. Anne\'s Clinic', title: 'Walk-in care',
      html: `<p>A nurse looks up from a clipboard and asks few questions. <em>${n.health < 40 ? 'You need more than a plaster.' : 'A check-up and a dressing.'}</em> The charge is <strong>$${cost}</strong>, payable now, cash or card. No forms if you pay up front.</p>`,
      choices: [
        { label: `Pay $${cost} and get treated`, primary: true, disabled: !this.canAfford(cost), action: () => {
          this.ui.closeModal(); if (!this.spend(cost, true)) return;
          this.advanceTime(45); n.health = 100; n.stress = clamp(n.stress - 12, 0, 100);
          ST.pushLog(s, `Treated at St. Anne's Clinic: -$${cost}.`, 'money'); this.ui.toast('Clean dressings, a tetanus shot, and a lollipop you decline.', 'good');
        } },
        { label: 'Not today', action: () => this.ui.closeModal() },
      ],
    });
  }

  private restaurantOrder(): void {
    const s = this.state; const price = 14;
    this.ui.openChoiceModal({
      kicker: 'Order at the counter', title: 'Hot food',
      html: '<p>A chalkboard behind the counter lists today\'s plate. The kitchen smells of garlic, butter, and something baking.</p>',
      choices: [
        { label: `Order the plate of the day — $${price}`, primary: true, disabled: !this.canAfford(price), action: () => {
          this.ui.closeModal(); if (!this.spend(price, true)) return;
          this.advanceTime(24); const n = s.player.needs; n.hunger = clamp(n.hunger + 52, 0, 100); n.thirst = clamp(n.thirst + 12, 0, 100); n.stress = clamp(n.stress - 6, 0, 100); s.stats.mealsEaten++;
          ST.pushLog(s, `Ate a hot meal at ${this.interior ? DATA.BUILDING_BY_ID[this.interior.buildingId]?.name : 'a restaurant'}: -$${price}.`, 'money');
          this.ui.toast('A proper meal, eaten slowly. You feel human again.', 'good');
        } },
        { label: 'Just a glass of water', action: () => { this.ui.closeModal(); this.advanceTime(5); s.player.needs.thirst = clamp(s.player.needs.thirst + 25, 0, 100); } },
        { label: 'Leave', action: () => this.ui.closeModal() },
      ],
    });
  }

  private openBar(): void {
    const s = this.state;
    const drink = (cost: number, stress: number, label: string) => () => {
      this.ui.closeModal(); if (!this.spend(cost, true)) return;
      this.advanceTime(28); const n = s.player.needs; n.stress = clamp(n.stress - stress, 0, 100); n.hunger = clamp(n.hunger - 2, 0, 100); n.hygiene = clamp(n.hygiene - 2, 0, 100);
      ST.pushLog(s, `${label} at The Velvet Room: -$${cost}.`, 'info'); this.ui.toast('The room hums around you. For a little while, nothing hurts.', 'good');
    };
    this.ui.openChoiceModal({
      kicker: 'The Velvet Room', title: 'At the bar',
      html: '<p>Red booths, low light, a piano that nobody is playing. The bartender polishes a glass and waits.</p>',
      choices: [
        { label: 'House beer — $7', desc: 'Takes the edge off.', primary: true, disabled: !this.canAfford(7), action: drink(7, 12, 'A house beer') },
        { label: 'Top shelf whiskey — $16', desc: 'A slower, warmer kind of forgetting.', disabled: !this.canAfford(16), action: drink(16, 20, 'A top shelf whiskey') },
        { label: 'Just sit and listen', action: () => { this.ui.closeModal(); this.advanceTime(20); s.player.needs.stress = clamp(s.player.needs.stress - 4, 0, 100); this.ui.toast('You listen to the room for a while.', 'info'); } },
        { label: 'Leave', action: () => this.ui.closeModal() },
      ], wide: true,
    });
  }

  private rentRoom(bId: string): void {
    const s = this.state; const b = DATA.BUILDING_BY_ID[bId]; const price = bId === 'grandview_hotel' ? 90 : 35;
    const html = bId === 'grandview_hotel' ? '<p>A room at the Grandview: high thread-count sheets, a bath, a window over the lights of Downtown. The desk clerk slides a key card across the marble.</p>' : '<p>Room seven at the Rosewood. A firm bed, a working heater, and a door that locks from the inside. Thirty-five dollars, cash.</p>';
    this.ui.openChoiceModal({
      kicker: b?.name ?? 'Hotel', title: 'A room for the night', html,
      choices: [
        { label: `Take a room for the night — $${price}`, primary: true, disabled: !this.canAfford(price), action: () => { this.ui.closeModal(); void this.sleepAtHotel(price); } },
        { label: 'Not tonight', action: () => this.ui.closeModal() },
      ],
    });
  }

  private async sleepAtHotel(price: number): Promise<void> {
    if (!this.spend(price, true)) return;
    const s = this.state;
    await this.ui.showFade(() => {
      this.advanceTime(8 * 60);
      const n = s.player.needs; n.sleep = 100; n.hygiene = clamp(n.hygiene + 35, 0, 100); n.stress = clamp(n.stress - 22, 0, 100); n.health = clamp(n.health + 8, 0, 100);
      this.leaveInteriorNow();
    });
    ST.pushLog(s, `Slept in a hotel room: -$${price}.`, 'info');
    this.ui.toast('Morning. A real bed, a real door, and a city outside.', 'good');
    this.saveAuto();
  }

  private leaveInteriorNow(): void {
    this.removeInteriorRoot();
    const rp = this.state.player.returnPos;
    this.playerPos.set(rp.x, 0, rp.z); this.yaw = rp.yaw; this.charYaw = rp.yaw; this.crouching = false; this.camReady = false;
    this.state.player.mode = 'city'; this.state.player.interiorBuildingId = ''; this.setMode('city'); this.target = null;
  }

  private openGarageService(): void {
    const s = this.state; const choices: DialogueChoice[] = [];
    for (const v of s.vehicles) {
      const cost = Math.round(v.damage * 1.15 + 20);
      const inst = this.cityVehicles.find((x) => x.ownedId === v.id);
      choices.push({ label: `Repair ${v.name} — $${cost}`, desc: v.damage < 1 ? 'Rolling fine. Nothing to fix.' : `Condition ${Math.round(100 - v.damage)}% · about 30 minutes · damage resets to none.`, disabled: v.damage < 1 || !this.canAfford(cost), action: () => {
        this.ui.closeModal(); if (!this.spend(cost, true)) return;
        v.damage = 0; if (inst) inst.damage = 0; this.advanceTime(30);
        ST.pushLog(s, `Repairs on ${v.name}: -$${cost}.`, 'money'); this.ui.toast('Jonah wipes his hands. “Good as she was going to get.”', 'good'); this.saveAuto();
      } });
      if (v.kind !== 'bicycle') {
        const insured = v.insuranceUntilDay > s.time.day;
        const insCost = 70 + Math.round((DATA.VEHICLE_CATALOG.find((c) => c.kind === v.kind)?.price ?? 2000) * 0.02);
        choices.push({ label: insured ? `${v.name} — insured until day ${v.insuranceUntilDay}` : `Insure ${v.name} for 7 days — $${insCost}`, desc: insured ? 'Cover is active.' : 'Covers repairs after a crash, if you bring it back to a garage.', disabled: insured || !this.canAfford(insCost), action: () => {
          this.ui.closeModal(); if (!this.spend(insCost, true)) return;
          v.insuranceUntilDay = Math.max(s.time.day, v.insuranceUntilDay) + 7;
          ST.pushLog(s, `Insured ${v.name} for 7 days: -$${insCost}.`, 'money'); this.ui.toast('The policy is a single carbon-copy sheet. It is still cover.', 'good'); this.saveAuto();
        } });
      }
    }
    choices.push({ label: 'Leave the garage', action: () => this.ui.closeModal() });
    this.ui.openChoiceModal({
      kicker: 'Ironworks Garage', title: 'Service counter',
      html: s.vehicles.length ? '<p>Jonah Price wipes his hands on a rag that was already dirty. “Bring me a vehicle you own and I will straighten it out. Insurance is extra and worth every cent, if you drive the way most people do.”</p>' : '<p>Jonah Price looks past you at the empty bay. “No car, no job. Come back when you own something with wheels.”</p>',
      choices, wide: true,
    });
  }

  // ── Shops & city services ────────────────────────────────────────────
  private openClothingShop(): void {
    const s = this.state;
    this.ui.openShop({
      kicker: 'Threadline', title: 'What you wear speaks first',
      desc: 'Buying an outfit replaces what you are wearing. Clothes change how people read you before you open your mouth.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: DATA.CLOTHING_CATALOG.map((c) => ({
        id: c.id, name: c.name, desc: c.desc, price: c.price, glyph: c.name[0],
        badge: s.player.outfit === c.id ? 'Wearing' : undefined, buyLabel: s.player.outfit === c.id ? 'Wearing' : 'Buy',
        disabled: s.player.outfit === c.id || !this.canAfford(c.price),
      })),
      onBuy: (id) => {
        const c = DATA.CLOTHING_CATALOG.find((x) => x.id === id); if (!c || s.player.outfit === c.id) return;
        if (!this.spend(c.price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
        s.player.outfit = c.id; this.playerRig.setOutfit(CLOTHING_STYLE[c.id]); this.advanceTime(5);
        ST.pushLog(s, `Bought and changed into ${c.name}: -$${c.price}.`, 'money');
        this.ui.toast(`${c.name}. You feel like a different person.`, 'good');
        this.openClothingShop();
      },
    });
  }

  private openVehicleShop(): void {
    const s = this.state;
    this.ui.openShop({
      kicker: 'Apex Motors', title: 'Something to drive home',
      desc: 'Every vehicle is registered in your name and parked on the forecourt outside. Fuel, damage, and insurance are yours to manage.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: DATA.VEHICLE_CATALOG.map((v) => ({
        id: v.kind, name: v.name, desc: v.desc, price: v.price, glyph: v.name[0],
        meta: `Top speed ${Math.round(v.speed * 2.24)} mph · ${v.seats} seat${v.seats === 1 ? '' : 's'} · ${v.fuelUse === 0 ? 'no fuel' : 'petrol'}`,
        disabled: !this.canAfford(v.price), buyLabel: 'Buy',
      })),
      onBuy: (kind) => {
        const def = DATA.VEHICLE_CATALOG.find((v) => v.kind === kind); if (!def) return;
        if (!this.spend(def.price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
        const idx = s.vehicles.length; const spot = this.cityWorld.dealershipSpots[idx % 3];
        const v: OwnedVehicle = { id: 'veh' + Date.now().toString(36) + idx, name: def.name, kind: def.kind, color: CAR_COLORS[def.kind], fuel: 100, damage: 0, x: spot.x, z: spot.z + Math.floor(idx / 3) * 7, yaw: spot.yaw, insuranceUntilDay: 0 };
        s.vehicles.push(v); s.stats.vehiclesBought++;
        this.rebuildOwnedVehicles();
        ST.pushLog(s, `Bought a ${v.name}: -$${def.price.toLocaleString('en-US')}.`, 'money');
        this.ui.toast(`The ${v.name} is yours. It is parked out front.`, 'good');
        this.openVehicleShop(); this.saveAuto();
      },
    });
  }

  private openFurnitureCatalog(showroom: boolean): void {
    const s = this.state; const curB = this.interior ? DATA.BUILDING_BY_ID[this.interior.buildingId] : null;
    const prop = showroom ? (s.properties.find((p) => p.mode === 'owned') ?? s.properties[0]) : s.properties.find((p) => p.buildingId === curB?.id);
    const roomName: Record<string, string> = Object.fromEntries(DATA.FURNITURE_ROOMS.map((r) => [r.id, r.name]));
    this.ui.openShop({
      kicker: showroom ? 'Hearth & Home — furniture store' : 'Home catalog', title: 'Furnish a room',
      desc: prop ? `Delivered and placed inside ${prop.name}. Buy a piece once and it stays in the room. ${roomName.living ? 'Five departments, ten pieces each.' : ''}` : 'You need a home before furniture has somewhere to go. The showroom can deliver once you have a key to your own place.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: DATA.FURNITURE.map((f) => {
        const owned = !!prop && prop.furniture.includes(f.id);
        const extra = [f.value ? `+$${f.value.toLocaleString('en-US')} home value` : '', f.standing ? `standing +${f.standing}` : '', prop ? 'for ' + prop.name : ''].filter(Boolean).join(' · ');
        return { id: f.id, name: f.name, desc: f.desc, price: f.price, glyph: f.name[0], group: roomName[f.room ?? 'living'] ?? 'Furniture', meta: extra, badge: owned ? 'Owned' : undefined, buyLabel: owned ? 'Owned' : 'Buy', disabled: owned || !prop || !this.canAfford(f.price) };
      }),
      footnote: 'Every piece is delivered to your home and drawn there in full 3D, on free floor near its room. Furniture adds to the value of the house, and a finer house raises your standing in town. Open this catalog again from your kitchen counter to see what you already own.',
      onBuy: (id) => { if (prop) this.buyFurniture(id, prop.id, showroom); },
    });
  }

  private buyFurniture(id: string, propId: string, showroom: boolean): void {
    const s = this.state; const f = DATA.FURNITURE.find((x) => x.id === id); const prop = s.properties.find((p) => p.id === propId);
    if (!f || !prop) return;
    if (prop.furniture.includes(id)) { this.ui.toast('You already own that piece.', 'info'); return; }
    if (!this.spend(f.price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
    prop.furniture.push(id); s.stats.furnitureBought++;
    ST.pushLog(s, `Bought ${f.name} for ${prop.name}: -$${f.price}.`, 'money');
    if (this.worldMode === 'interior' && this.interior?.buildingId === prop.buildingId) this.refreshInterior();
    this.ui.toast(`${f.name} is delivered and in place.`, 'good');
    this.openFurnitureCatalog(showroom); this.saveAuto();
  }

  // ── Hidden codes typed into the commissary search bar ──────────────────
  /** Cheat toggles kept in the save flags. */
  private cheatState(): { invis?: boolean; invincible?: boolean; freedom?: boolean } {
    const f = this.state.flags;
    if (!f.cheats || typeof f.cheats !== 'object') f.cheats = {};
    return f.cheats;
  }
  private isInvisible(): boolean { return !!this.cheatState().invis; }
  private isInvincible(): boolean { return !!this.cheatState().invincible; }
  private hasFreedom(): boolean { return !!this.cheatState().freedom; }
  private cheatTags(): string[] {
    const c = this.cheatState(); const tags: string[] = [];
    if (c.invis) tags.push('Invisible');
    if (c.invincible) tags.push('Invincible');
    if (c.freedom) tags.push('Freedom Gift');
    return tags;
  }

  /** A hidden code typed into the commissary search bar. Returns the feedback text, or null when the text is not a code. */
  private commissaryCode(raw: string): string | null {
    const code = raw.trim().toLowerCase(); if (!code) return null;
    const s = this.state; const p = s.player; const c = this.cheatState();
    // Refresh the shop so the note, the cheats line and the Buy buttons match the new state.
    const say = (text: string): string => { ST.pushLog(s, text, 'info'); this.ui.toast(text, 'good'); this.openCommissary(text); this.saveAuto(); return text; };
    if (code === 'nighttime') {
      c.invis = !c.invis;
      return say(c.invis ? 'Cheat: invisibility ON. Nobody sees you — not guards, not police, not cameras, not any person.' : 'Cheat: invisibility OFF. You can be seen again.');
    }
    if (code === 'himothymcgee') {
      c.invincible = !c.invincible;
      return say(c.invincible ? 'Cheat: invincibility ON. Nobody can hurt you.' : 'Cheat: invincibility OFF. You can be hurt again.');
    }
    if (code === 'kingsrun') {
      p.cash = 1_000_000_000_000;
      return say('Cheat: your account now holds $1,000,000,000,000.');
    }
    if (code === 'freedomgift') {
      c.freedom = true;
      return say('Cheat: Freedom Gift. The front gate always lets you walk out, even after a re-arrest.');
    }
    return null;
  }

  // ── Commissary: the prison order window ────────────────────────────────
  private openCommissary(feedback?: string): void {
    const s = this.state; const p = s.player;
    if (!p.inPrison) return;
    if (!CM.commissaryOpen(s.time.minutes)) {
      this.flavor('Commissary window', 'Shuttered', '<p>The steel shutter is down over the commissary window. A hand-painted sign gives the hours: <strong>07:00 to 20:30</strong>. A board beside it reads: <em>No tobacco. Count your change at the window.</em></p>');
      return;
    }
    const goods = Array.isArray(p.prison.goods) ? p.prison.goods : [];
    const comfort = CM.comfortOf(goods);
    const deptName: Record<string, string> = Object.fromEntries(CM.COMMISSARY_DEPTS.map((d) => [d.id, d.name]));
    const items: ShopItemVM[] = CM.COMMISSARY.map((c): ShopItemVM => {
      if (c.keep) {
        const owned = goods.includes(c.id);
        return {
          id: 'keep:' + c.id, name: c.name, desc: c.desc, price: c.price, glyph: c.name[0], group: deptName[c.dept],
          meta: `Cell comfort +${c.comfort ?? 0} · stays in your cell`, badge: owned ? 'In your cell' : undefined,
          buyLabel: owned ? 'Owned' : 'Buy', disabled: owned || p.cash < c.price,
        };
      }
      const have = ST.countItem(p.inventory, c.id);
      return {
        id: 'item:' + c.id, name: c.name, desc: c.desc, price: c.price, glyph: c.name[0], group: deptName[c.dept],
        meta: [CM.effectText(c.effect), have ? `you carry ${have}` : ''].filter(Boolean).join(' · '),
        buyLabel: 'Buy', disabled: p.cash < c.price,
      };
    });
    const owned = goods.map((id) => CM.COMMISSARY_BY_ID[id]?.name).filter(Boolean) as string[];
    const relief = CM.comfortRelief(comfort);
    const on: string[] = []; if (this.isInvisible()) on.push('invisibility'); if (this.isInvincible()) on.push('invincibility'); if (this.hasFreedom()) on.push('freedom gift');
    const note = [feedback ?? '', on.length ? `Cheats on: ${on.join(', ')}.` : ''].filter(Boolean).join(' ');
    this.ui.openShop({
      kicker: 'Blackridge Penitentiary — Commissary', title: 'Commissary order window',
      search: { placeholder: 'Search the commissary…', note, onCode: (text) => this.commissaryCode(text) },
      desc: `Paid from your prison account. The clerk writes a slip and hands your order over in a paper bag.${owned.length ? ` In your cell: ${owned.join(', ')} — comfort ${comfort}.` : ' Your cell is bare. Clothing, bedding, mail and radio goods stay in your cell.'}`,
      moneyLabel: `Account $${p.cash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      items,
      footnote: `Comfort goods in your cell ease the block: stress ${relief > 0 ? '-' + relief.toFixed(1) : '0'} a day (max -8). Food, drinks and care goods go in your bag; use them from the bag. No tobacco is sold here — cigarettes on the yard come from the laundry truck.`,
      onBuy: (id) => this.buyCommissary(id),
    });
  }

  private buyCommissary(id: string): void {
    const s = this.state; const p = s.player;
    const cut = id.indexOf(':'); const kind = id.slice(0, cut); const itemId = id.slice(cut + 1);
    const c = CM.COMMISSARY_BY_ID[itemId]; if (!c || !p.inPrison) return;
    if (p.cash < c.price) { this.ui.toast('Not enough on your commissary account.', 'bad'); return; }
    if (c.keep) {
      if (!Array.isArray(p.prison.goods)) p.prison.goods = [];
      if (p.prison.goods.includes(c.id)) { this.ui.toast('You already have one of those in your cell.', 'info'); return; }
      p.cash -= c.price; p.prison.goods.push(c.id);
      ST.pushLog(s, `Commissary: bought ${c.name} for your cell, -$${c.price}.`, 'money');
      this.ui.toast(`${c.name} is handed over in a paper bag and taken to your cell. Cell comfort +${c.comfort ?? 0}.`, 'good');
    } else if (kind === 'item') {
      p.cash -= c.price; ST.addItem(p.inventory, c.id, 1); this.advanceTime(1);
      ST.pushLog(s, `Commissary: bought ${c.name}, -$${c.price}.`, 'money');
      this.ui.toast(`${c.name} — in your bag. Use it from the bag when you need it.`, 'good');
    } else return;
    this.openCommissary(); this.saveAuto();
  }

  private openStoreShop(bId: string): void {
    const s = this.state; const b = DATA.BUILDING_BY_ID[bId]; if (!b) return;
    const items: ShopItemVM[] = [];
    const add = (itemId: string, price: number): void => {
      const d = DATA.ITEM_DEFS[itemId]; if (!d) return;
      items.push({ id: 'item:' + itemId, name: d.name, desc: d.desc, price, glyph: d.name[0], buyLabel: 'Buy', disabled: !this.canAfford(price) });
    };
    const kind = b.kind;
    if (kind === 'laundromat') {
      items.push({ id: 'service:laundry', name: 'Wash & Fold', desc: 'Load a machine, sit on a plastic chair, and wait. Comes out clean and warm.', meta: 'About 40 minutes', price: 8, glyph: 'W', buyLabel: 'Start load', disabled: !this.canAfford(8) });
    } else if (bId === 'fuel_stop') {
      add('coffee', 5); add('sandwich', 9); add('energy_bar', 6); add('water_bottle', 4); add('cigarettes', 14); add('bandage', 18);
    } else if (bId === 'corner_pharmacy') {
      add('bandage', 18); add('painkillers', 22); add('energy_bar', 7); add('water_bottle', 4);
    } else if (kind === 'market') {
      add('water_bottle', 4); add('sandwich', 9); add('energy_bar', 6); add('coffee', 5); add('bandage', 20); add('painkillers', 24);
      if (bId === 'quickstop_liquor') add('cigarettes', 13);
    } else {
      add('energy_bar', 7); add('water_bottle', 5); add('coffee', 5); add('sandwich', 10); add('bandage', 20);
    }
    this.ui.openShop({
      kicker: b.kind === 'market' ? 'Groceries & essentials' : b.name, title: b.name, desc: b.description,
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`, items,
      footnote: 'Food and medical items can be used from your bag. Whatever you carry can be found if someone searches you.',
      onBuy: (id) => {
        if (id === 'service:laundry') {
          if (!this.spend(8, true)) return;
          this.advanceTime(40); s.player.needs.hygiene = 100; s.player.needs.stress = clamp(s.player.needs.stress - 4, 0, 100);
          ST.pushLog(s, 'Washed clothes at the laundromat: -$8.', 'info'); this.ui.toast('Clean, warm, folded. You feel almost civilised.', 'good');
          this.openStoreShop(bId); return;
        }
        if (!id.startsWith('item:')) return;
        const itemId = id.slice(5); const def = DATA.ITEM_DEFS[itemId]; if (!def) return;
        const price = items.find((x) => x.id === id)?.price ?? def.value;
        if (!this.spend(price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
        ST.addItem(s.player.inventory, itemId, 1); this.advanceTime(2);
        ST.pushLog(s, `Bought ${def.name} at ${b.name}: -$${price}.`, 'money');
        this.ui.toast(`${def.name} — in the bag.`, 'good');
        this.openStoreShop(bId);
      },
    });
  }

  private openPawnShop(): void {
    const s = this.state;
    const prices: Record<string, number> = { wrench: 135, cutters: 150, flashlight: 45, phone: 220, lockpick: 130, energy_bar: 12, painkillers: 30 };
    const items: ShopItemVM[] = [];
    for (const id of ['wrench', 'cutters', 'flashlight', 'phone', 'lockpick', 'energy_bar', 'painkillers']) {
      const d = DATA.ITEM_DEFS[id]; if (!d) continue;
      items.push({ id: 'item:' + id, name: d.name, desc: d.desc, price: prices[id] ?? d.value, glyph: d.name[0], buyLabel: 'Buy', disabled: !this.canAfford(prices[id] ?? d.value) });
    }
    items.push({ id: 'sell:cigarettes', name: 'Sell cigarettes', desc: 'Sal pays cash for sealed packs. No questions about where they came from.', price: 0, priceLabel: '+$18', buyLabel: `Sell (${ST.countItem(s.player.inventory, 'cigarettes')})`, glyph: 'S', disabled: ST.countItem(s.player.inventory, 'cigarettes') <= 0 });
    items.push({ id: 'sell:phone', name: 'Sell burner phone', desc: 'A cheap prepaid handset. He tests the screen and nods.', price: 0, priceLabel: '+$95', buyLabel: `Sell (${ST.countItem(s.player.inventory, 'phone')})`, glyph: 'S', disabled: ST.countItem(s.player.inventory, 'phone') <= 0 });
    this.ui.openShop({
      kicker: 'Second Chance Pawn', title: 'Buying and selling', desc: 'Three gold balls over the door. Tools, phones, and other people\'s bad days. Sal never asks where a thing came from.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`, items,
      onBuy: (id) => {
        if (id.startsWith('item:')) {
          const itemId = id.slice(5); const d = DATA.ITEM_DEFS[itemId]; if (!d) return; const price = prices[itemId] ?? d.value;
          if (!this.spend(price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
          ST.addItem(s.player.inventory, itemId, 1); this.advanceTime(2);
          ST.pushLog(s, `Bought ${d.name} from the pawn shop: -$${price}.`, 'money'); this.ui.toast(`${d.name} — wrapped in newspaper and handed over.`, 'good');
          this.openPawnShop(); return;
        }
        if (id === 'sell:cigarettes' && ST.removeItem(s.player.inventory, 'cigarettes', 1)) { s.player.cash += 18; ST.pushLog(s, 'Sold a pack of cigarettes to Sal: +$18.', 'money'); this.ui.toast('Sold. $18 in your hand.', 'money'); this.openPawnShop(); return; }
        if (id === 'sell:phone' && ST.removeItem(s.player.inventory, 'phone', 1)) { s.player.cash += 95; ST.pushLog(s, 'Sold a burner phone to Sal: +$95.', 'money'); this.ui.toast('Sal pockets the phone without looking at you. $95.', 'money'); this.openPawnShop(); }
      },
    });
  }

  private policeRecords(): void {
    const s = this.state; const r = s.records; const open = r.crimes.filter((c) => c.status === 'open');
    const cases = open.length ? open.slice(0, 8).map((c) => `<div class="kv"><span class="k">${this.escapeHtml(c.label)} · day ${c.day}</span><span class="v ${c.evidence >= 0.55 ? 'bad' : 'amber'}">open · evidence roughly ${Math.round(c.evidence * 100)}% · ${c.witnesses} witness${c.witnesses === 1 ? '' : 'es'}</span></div>`).join('') : '<p class="muted">No open cases under this search.</p>';
    const who = s.identity.active ? `${s.identity.firstName} ${s.identity.lastName} (claimed identity)` : `${s.player.intakeFirst} ${s.player.intakeLast} (intake record)`;
    this.ui.openChoiceModal({
      kicker: 'Metro Police · Public terminal', title: 'What they have on file',
      html: `<p>Searching: <strong>${this.escapeHtml(who)}</strong></p><p><strong>Warrant status:</strong> ${r.wanted ? '<span class="bad">WANTED — an officer who identifies you is expected to detain you.</span>' : 'No active warrant.'}<br><strong>Arrests:</strong> ${r.arrests} · <strong>Convictions:</strong> ${r.convictions} · <strong>Heat:</strong> ${Math.round(r.heat)}%</p><div class="card"><h4>Open cases</h4>${cases}</div><p class="muted">A case gets thinner when witnesses are scarce and nobody can put a face to it. It gets heavier every time somebody does.</p>`,
      choices: [{ label: 'Log off', action: () => { this.advanceTime(4); this.ui.closeModal(); } }], wide: true,
    });
  }

  async travelTo(stopId: string): Promise<void> {
    const stop = DATA.BUS_STOPS.find((x) => x.id === stopId); if (!stop) return;
    if (!this.spend(DATA.BUS_FARE, true)) { this.ui.toast('The driver shakes his head. You need the fare.', 'bad'); return; }
    this.ui.closeModal();
    const curX = this.playerPos.x, curZ = this.playerPos.z;
    const mins = Math.max(5, Math.round(Math.hypot(stop.x - curX, stop.z - curZ) / 16));
    const pos = this.worldMode === 'city' ? resolveCircle(this.cityWorld.data.colliders, stop.x + 1.2, stop.z + 2.2, 0.4) : { x: stop.x + 1.2, z: stop.z + 2.2 };
    await this.ui.showFade(() => {
      this.driving = null; this.playerRig.group.visible = true;
      if (this.worldMode === 'interior') this.removeInteriorRoot();
      this.playerPos.set(pos.x, 0, pos.z); this.yaw = Math.PI; this.charYaw = Math.PI; this.pitch = -0.2; this.camReady = false; this.crouching = false;
      const p = this.state.player; p.mode = 'city'; p.interiorBuildingId = '';
      const n = p.needs; n.hunger = clamp(n.hunger - mins * 0.07, 0, 100); n.thirst = clamp(n.thirst - mins * 0.088, 0, 100); n.sleep = clamp(n.sleep - mins * 0.05, 0, 100);
      this.setMode('city'); this.applyWorldFlags();
    });
    this.advanceTime(mins);
    ST.pushLog(this.state, `Rode the bus to ${stop.name}: -$${DATA.BUS_FARE.toFixed(2)}.`, 'info');
    this.ui.toast(`You step off at ${stop.name}.`, 'info');
    this.saveAuto();
  }

  // ── Dialogue & relationships ─────────────────────────────────────────
  private rel(id: string): Relationship {
    if (!this.state.relationships[id]) this.state.relationships[id] = ST.defaultRelationship();
    return this.state.relationships[id];
  }

  private relTag(rel: Relationship): { tag: string; cls: string } {
    if (rel.relationship === 'spouse') return { tag: 'Spouse', cls: 'warm' };
    if (rel.relationship === 'partner') return { tag: 'Partner', cls: 'warm' };
    if (rel.trust < -15 || rel.suspicion > 55) return { tag: 'Hostile', cls: 'hostile' };
    if (rel.trust < 8 || rel.suspicion > 25) return { tag: 'Wary', cls: 'wary' };
    if (rel.trust >= 35) return { tag: 'Warm', cls: 'warm' };
    return { tag: rel.met ? 'Acquaintance' : 'Stranger', cls: '' };
  }

  private talkToNpc(id: string, lineOverride?: string): void {
    if (id === 'dana') { void this.openPoliceEncounter(id); return; }
    this.openNpcDialogue(id, lineOverride);
  }

  private openNpcDialogue(id: string, lineOverride?: string): void {
    const def = DATA.NPC_BY_ID[id]; if (!def) return;
    const s = this.state; const rel = this.rel(id); const abs = ST.absMinute(s); const idn = s.identity;
    const cn = CR.npcState(s.expansion.crime, id);
    const claimedName = `${idn.firstName} ${idn.lastName}`.trim(); const claimedJob = idn.occupation.trim();
    const rng = SYS.rngFrom(id + ':' + s.time.day + ':' + Math.floor(abs / 30) + ':' + rel.familiarity);
    let contradiction = '';
    if (idn.active && claimedName) {
      const known = rel.knownClaims.name;
      if (known && known !== claimedName) {
        contradiction = `They pause. “You told me your name was <strong>${this.escapeHtml(known)}</strong>. Now it is <strong>${this.escapeHtml(claimedName)}</strong>.” They let the silence sit. “People forget things. I do not.”`;
        rel.knownClaims.name = claimedName; idn.consistency = clamp(idn.consistency - 4, 0, 100); rel.suspicion = clamp(rel.suspicion + 14, 0, 100); rel.trust -= 6;
        rel.memories.unshift({ day: s.time.day, abs, kind: 'claim', text: `Noticed the name changed from ${known} to ${claimedName}.` });
      }
      const knownJob = rel.knownClaims.occupation;
      if (knownJob && claimedJob && knownJob !== claimedJob) {
        contradiction += (contradiction ? ' ' : '') + `“And last time you were a <strong>${this.escapeHtml(knownJob)}</strong>. Now a <strong>${this.escapeHtml(claimedJob)}</strong>.”`;
        rel.knownClaims.occupation = claimedJob; idn.consistency = clamp(idn.consistency - 2, 0, 100); rel.suspicion = clamp(rel.suspicion + 6, 0, 100); rel.trust -= 3;
        rel.memories.unshift({ day: s.time.day, abs, kind: 'claim', text: `Noticed the job changed from ${knownJob} to ${claimedJob}.` });
      }
    }
    const firstVisit = !rel.met;
    if (firstVisit) { rel.met = true; rel.familiarity += 5; s.stats.conversations++; }
    if (rel.relationship === 'stranger' && rel.familiarity >= 12 && rel.trust >= 0) rel.relationship = 'acquaintance';
    else if (rel.relationship === 'acquaintance' && rel.trust >= 35 && rel.familiarity >= 30) rel.relationship = 'friend';
    rel.lastTalk = abs;
    const greet = def.greeting[Math.floor(rng() * def.greeting.length)];
    const talk = def.smallTalk[Math.floor(rng() * def.smallTalk.length)];
    const lastMem = rel.memories[0];
    const memory = lastMem ? `Remembers: ${lastMem.text}` : undefined;
    const textParts: string[] = [];
    if (contradiction) textParts.push(`<p><em>Something has shifted behind their eyes.</em></p><p>${contradiction}</p>`);
    else textParts.push(`<p>${greet}</p>`);
    textParts.push(`<p>${lineOverride ?? talk}</p>`);
    const tagInfo = this.relTag(rel);
    // Record-based attitude: the same relationship reads differently when the police file and the street talk change.
    const att = FU.npcAttitude(s, rel, { underworld: !!def.isUnderworld, guard: !!def.isGuard });
    textParts.push(`<p class="muted"><em>${this.escapeHtml(att.note)}</em></p>`);

    const choices: DialogueChoice[] = [];
    const advanceTalk = (mins: number): void => { this.advanceTime(mins); };
    // Identity claims
    if (idn.active && claimedName && !rel.knownClaims.name) {
      choices.push({ label: `Introduce yourself as ${claimedName}${claimedJob ? ', ' + claimedJob : ''}`, desc: 'A name given out loud is a name they will remember.', primary: true, action: () => {
        rel.knownClaims.name = claimedName; if (claimedJob) rel.knownClaims.occupation = claimedJob;
        rel.familiarity += 10; rel.trust += 4;
        rel.memories.unshift({ day: s.time.day, abs, kind: 'claim', text: `Was told your name is ${claimedName}${claimedJob ? ', ' + claimedJob : ''}.` });
        advanceTalk(2);
        const ack = [`“${claimedName}. I'll remember that.”`, `“${claimedName}.” They repeat it once, committing it to memory.`, `“Good to meet you, ${idn.firstName}.”`][Math.floor(rng() * 3)];
        this.openNpcDialogue(id, ack);
      } });
    } else if (!idn.active && !rel.knownClaims.name && def.mode === 'city' && !def.isGuard) {
      choices.push({ label: `Give your intake name — ${s.player.intakeFirst} ${s.player.intakeLast}`, desc: 'The name that is already on paper somewhere.', primary: true, action: () => {
        const nm = `${s.player.intakeFirst} ${s.player.intakeLast}`.trim(); rel.knownClaims.name = nm; rel.familiarity += 6;
        rel.memories.unshift({ day: s.time.day, abs, kind: 'claim', text: `Was told your name is ${nm}.` });
        advanceTalk(2); this.openNpcDialogue(id, `“${nm}. All right. I'll remember it.”`);
      } });
    }
    // Small talk
    choices.push({ label: def.isUnderworld ? 'Ask what he hears on the street' : 'Ask around, keep it light', desc: 'A few minutes of talk. People warm to a familiar face.', action: () => {
      advanceTalk(4); rel.familiarity += 3; rel.trust += 1;
      const line = def.smallTalk[Math.floor(SYS.rngFrom(id + ':' + s.time.day + ':' + rel.familiarity)() * def.smallTalk.length)];
      rel.memories.unshift({ day: s.time.day, abs, kind: 'talk', text: 'Passed the time talking.' });
      this.openNpcDialogue(id, line);
    } });
    // Record-based choices. What the player says about their record, and what the record lets them get away with.
    const openCases = s.records.crimes.filter((c) => c.status === 'open').length;
    if ((openCases > 0 || s.records.wanted || s.records.heat >= 30) && rel.knownClaims['record_' + s.time.day] !== '1') {
      const friendly = att.key === 'friendly' || att.key === 'warm' || att.key === 'respected';
      choices.push({ label: 'Be straight about what the police say you did', desc: friendly ? 'They already trust you. The truth will not change that.' : 'A confession to the wrong person is a lead in a file.', action: () => {
        rel.knownClaims['record_' + s.time.day] = '1'; advanceTalk(5); rel.familiarity += 5;
        if (friendly) {
          rel.trust += 5; rel.suspicion = clamp(rel.suspicion - 8, 0, 100);
          rel.memories.unshift({ day: s.time.day, abs, kind: 'talk', text: 'You told them what the police say you did. They took your side.' });
          this.openNpcDialogue(id, '“I hear what they say. I also know who has been decent to me. We will leave it there.”');
        } else {
          rel.suspicion = clamp(rel.suspicion + 8, 0, 100);
          rel.memories.unshift({ day: s.time.day, abs, kind: 'crime', text: 'You told them about the police file. They looked at you differently.' });
          this.openNpcDialogue(id, 'They listen without moving. “That is a lot to put on a stranger.” The conversation is shorter after that.');
        }
      } });
    }
    if ((s.expansion.crime.prisonRep >= 20 || s.identity.notoriety >= 20) && !def.isGuard && rel.knownClaims['rep_' + s.time.day] !== '1') {
      choices.push({ label: 'Let them know who you are on the street', desc: def.isUnderworld ? 'He respects a name that carries weight. It still costs something.' : 'They will remember the name. Not all of them will be glad to know it.', action: () => {
        rel.knownClaims['rep_' + s.time.day] = '1'; advanceTalk(4); rel.familiarity += 6;
        if (def.isUnderworld) {
          rel.trust += 4;
          rel.memories.unshift({ day: s.time.day, abs, kind: 'talk', text: 'You told them who you are on the street. They respected it.' });
          this.openNpcDialogue(id, '“I know the name.” He nods, slowly. “That means something in here. Do not make me regret saying so.”');
        } else if (rel.trust >= 20) {
          rel.trust -= 3;
          rel.memories.unshift({ day: s.time.day, abs, kind: 'talk', text: 'You told them who you are on the street. It sat badly with them.' });
          this.openNpcDialogue(id, 'They blink. “I liked you better before you told me that.”');
        } else {
          rel.trust -= 2; rel.suspicion = clamp(rel.suspicion + 10, 0, 100);
          rel.memories.unshift({ day: s.time.day, abs, kind: 'threat', text: 'You told them who you are on the street. They pulled back.' });
          this.openNpcDialogue(id, 'You let the name sit there. They take half a step back and do not look away. “Right. I will remember it.”');
        }
      } });
    }
    if ((att.key === 'friendly' || att.key === 'warm' || att.key === 'respected') && def.mode === 'city' && rel.knownClaims['favour_' + s.time.day] !== '1') {
      choices.push({ label: 'Ask them to put in a good word for you', desc: 'A friendly face with a clean name makes the police file a little thinner.', action: () => {
        rel.knownClaims['favour_' + s.time.day] = '1'; advanceTalk(6); rel.trust -= 2;
        const beforeHeat = s.records.heat; const beforeInv = s.records.investigation;
        s.records.heat = clamp(s.records.heat - 6, 0, 100); s.records.investigation = clamp(s.records.investigation - 6, 0, 100);
        const helped = s.records.heat < beforeHeat || s.records.investigation < beforeInv;
        ST.pushLog(s, helped ? `${def.name} put in a good word for you. Heat and investigation eased.` : `${def.name} put in a good word for you. Nothing moved.`, 'info');
        rel.memories.unshift({ day: s.time.day, abs, kind: 'help', text: 'Asked them to put in a good word for you.' });
        this.openNpcDialogue(id, helped ? '“I said you were all right. I will say it again if it comes up.” The heat around your name eases a little.' : '“I said what I could. Nobody on the other end of that phone seemed to be listening.”');
      } });
    }
    // Observation (once per day, needs familiarity)
    if (def.observation && rel.familiarity >= 16 && rel.knownClaims['obs_' + s.time.day] !== '1') {
      choices.push({ label: 'Ask what they have noticed around here', desc: 'People who know you a little say more than strangers do.', action: () => {
        rel.knownClaims['obs_' + s.time.day] = '1'; rel.familiarity += 4; rel.trust += 2; advanceTalk(4);
        rel.memories.unshift({ day: s.time.day, abs, kind: 'help', text: 'Shared something they had noticed.' });
        this.openNpcDialogue(id, `<em>${this.escapeHtml(def.observation ?? '')}</em>`);
      } });
    }
    // Gift
    if (this.state.player.cash >= 40) {
      choices.push({ label: 'Slide them $40 as a gift', desc: 'No strings. People remember a gesture.', action: () => {
        if (!this.spend(40, true)) return; rel.trust += 9; rel.familiarity += 8; advanceTalk(4);
        rel.memories.unshift({ day: s.time.day, abs, kind: 'gift', text: 'You gave them $40.' });
        this.openNpcDialogue(id, 'They look at the money, then at you, and pocket it without a speech. “Thanks. I mean it.”');
      } });
    }
    // Employment
    if (def.canEmploy && !s.jobs[def.canEmploy.placeId] && rel.familiarity >= 18 && rel.trust >= 6) {
      const ce = def.canEmploy;
      choices.push({ label: `Ask about work — ${ce.title} ($${ce.wage}/hr, ${ce.shiftHours}h shifts)`, desc: 'They hire people they have seen around and can vouch for.', action: () => {
        s.jobs[ce.placeId] = { placeId: ce.placeId, title: ce.title, wage: ce.wage, shiftHours: ce.shiftHours, startedDay: s.time.day };
        AM.markProgress(s.expansion.adaptive, s.time.day, 'work');
        advanceTalk(10); rel.trust += 4; ST.pushLog(s, `Hired as ${ce.title} at ${DATA.BUILDING_BY_ID[ce.placeId]?.name ?? ce.placeId}: $${ce.wage}/hr.`, 'good');
        this.ui.toast(`You have a job: ${ce.title}. Work a shift at ${DATA.BUILDING_BY_ID[ce.placeId]?.name ?? 'the workplace'}.`, 'good');
        rel.memories.unshift({ day: s.time.day, abs, kind: 'work', text: `Gave you a job as ${ce.title}.` });
        this.openNpcDialogue(id, `“Start when you like. $${ce.wage} an hour, ${ce.shiftHours}-hour shifts. Do not make me look wrong for taking you on.”`);
      } });
    }
    // Romance & family
    if (!def.isGuard && def.mode === 'city') {
      const partnerLike = rel.relationship === 'partner' || rel.relationship === 'spouse';
      if (!partnerLike && rel.familiarity >= 35 && rel.trust >= 22) {
        choices.push({ label: 'Ask them to dinner — $60', desc: 'A proper table, not a favour. Two hours.', disabled: !this.canAfford(60), action: () => this.dinnerDate(id) });
      }
      if (rel.relationship === 'partner') {
        choices.push({ label: 'Propose — ring and vows ($300)', desc: 'They say yes, or they do not. It changes everything either way.', disabled: !this.canAfford(300), action: () => {
          if (!this.spend(300, false)) { this.ui.toast('Not enough money for a ring.', 'bad'); return; }
          rel.relationship = 'spouse'; rel.trust += 12; rel.familiarity += 6; s.flags.spouseId = id; advanceTalk(90);
          rel.memories.unshift({ day: s.time.day, abs, kind: 'romance', text: 'You proposed, and they said yes.' });
          ST.pushLog(s, `Married ${def.name}.`, 'good'); this.ui.toast(`You and ${def.name} are married.`, 'good');
          this.openNpcDialogue(id, 'They cry, laugh at themselves for crying, and say yes before you have finished asking.');
        } });
      }
      if (partnerLike) {
        if (rel.relationship === 'spouse' && !rel.hasFamily) {
          const hasHome = s.properties.length > 0;
          choices.push({ label: 'Talk about starting a family — $400', desc: hasHome ? 'A home, a room, and a future with room in it.' : 'You would need a home of your own first.', disabled: !this.canAfford(400) || !hasHome, action: () => {
            if (!this.spend(400, true)) return;
            rel.hasFamily = true; s.flags.familyWith = id; rel.trust += 10; advanceTalk(120);
            rel.memories.unshift({ day: s.time.day, abs, kind: 'romance', text: 'You talked about starting a family together.' });
            ST.pushLog(s, `You and ${def.name} are starting a family.`, 'good'); this.ui.toast('A family. The word feels enormous and ordinary at once.', 'good');
            this.openNpcDialogue(id, '“A family,” they say, testing the word. “With you. All right. Let us do it properly.”');
          } });
        } else {
          choices.push({ label: 'Spend the evening together', desc: 'No cost. Two hours that belong to nobody else.', action: () => {
            advanceTalk(120); const n = s.player.needs; n.stress = clamp(n.stress - 12, 0, 100); rel.trust += 4; rel.familiarity += 3;
            rel.memories.unshift({ day: s.time.day, abs, kind: 'romance', text: 'Spent a quiet evening together.' });
            this.openNpcDialogue(id, rel.hasFamily ? 'The evening passes the way good evenings do — too fast, and without anything you need to remember to forget.' : 'The evening passes the way good evenings do — too fast, and without anything you need to remember to forget.');
          } });
        }
      }
    }
    // Underworld
    if (def.isUnderworld) {
      choices.push({ label: 'Ask if there is work for someone quiet', desc: 'He knows people who pay in cash and ask nothing.', action: () => this.openContracts() });
      choices.push({ label: 'Ask about the mood on the territory', desc: 'Who runs what, and who is pushing.', action: () => this.openTurf() });
    }
    // Prison dealer
    if (def.isDealer) {
      choices.push({ label: 'See what he has to sell', desc: 'He lifts a corner of the blanket on the card table.', action: () => this.openDealerShop() });
    }
    // Reyes bribe
    if (def.id === 'guard_reyes' && !s.flags.gateBribed) {
      choices.push({ label: 'Offer him $500 to look the other way at shift change', desc: 'He decides who counts as staff. He has said, more than once, that he is underpaid.', disabled: s.player.cash < 500, action: () => {
        if (!this.spend(500, true)) return;
        s.flags.gateBribed = true; rel.trust += 8; advanceTalk(5);
        rel.memories.unshift({ day: s.time.day, abs, kind: 'gift', text: 'Took $500 to look the other way at shift change.' });
        ST.pushLog(s, 'Paid Officer Reyes $500 for a quiet shift change at the front gate.', 'crime');
        this.ui.toast('Reyes does not count the bills. “Shift change,” he says. “The gate is open then.”', 'crime');
        this.openNpcDialogue('guard_reyes', '“Fourteen hundred and twenty-two hundred. The gate opens for staff rotation. If a man in the right clothes walked through, I would not blink. We never had this conversation.”');
      } });
    }
    // Underworld: a tip about a stash house door, sold as a favour.
    if (def.isUnderworld && def.mode === 'city') {
      choices.push({ label: 'Ask where a man can buy things with no questions', desc: 'He sells the names of doors, not the goods behind them.', action: () => {
        advanceTalk(4); rel.familiarity += 4; rel.trust += 1;
        const tip = this.tipStash();
        rel.memories.unshift({ day: s.time.day, abs, kind: 'help', text: tip.ok ? 'Told you about a stash house.' : 'Had nothing new to sell.' });
        this.openNpcDialogue(id, tip.line);
      } });
    }
    // Rob a street NPC at close range.
    if (def.mode === 'city' && !def.isGuard && def.street && cn.alive) {
      choices.push({ label: 'Threaten them for money', desc: 'They hand over what they have. They do not forget your face, and neither do the people around them.', action: () => this.threatenNpc(id) });
    }
    // Prison: trade with inmates and learn about the crews that run the block.
    if (def.mode === 'prison' && !def.isGuard) {
      choices.push({ label: 'Trade what is in your bag', desc: 'Inmates buy contraband and sell what the commissary will not.', action: () => this.openInmateTrade(id) });
      const fac = ADD.currentFaction(s);
      choices.push({ label: fac ? `Talk about your crew — ${fac.name}` : 'Ask which crew runs this block', desc: fac ? 'They know you run with them.' : 'Every block has crews. Joining one has perks, and a price.', action: () => this.openFactions() });
    }
    choices.push({ label: 'Step away', action: () => this.ui.closeModal() });
    this.ui.openDialogue({ npcName: def.name, npcRole: def.role, tag: att.label, tagClass: att.cls, memory, text: textParts.join(''), choices });
  }

  private openDealerShop(): void {
    const s = this.state;
    const prices: Record<string, number> = { cigarettes: 30, phone: 160, lockpick: 120, painkillers: 28, energy_bar: 12, flashlight: 35 };
    const items: ShopItemVM[] = Object.keys(prices).map((id) => {
      const d = DATA.ITEM_DEFS[id]; return { id: 'item:' + id, name: d.name, desc: d.desc, price: prices[id], glyph: d.name[0], buyLabel: 'Buy', disabled: s.player.cash < prices[id] };
    });
    const dealerWeapons: Record<string, number> = { shank: 60 };
    for (const wid of Object.keys(dealerWeapons)) {
      const wd = WP.WEAPON_DEFS[wid]; const price = dealerWeapons[wid];
      items.push({ id: 'w:' + wid, name: wd.name, desc: wd.desc, meta: `Improvised · damage ${wd.damage} · lethal · durability ${wd.maxDurability}`, price, glyph: wd.glyph, buyLabel: 'Buy', disabled: s.player.cash < price });
    }
    this.ui.openShop({
      kicker: 'Dex\'s card game', title: 'What he has under the blanket',
      desc: 'Cash only, no receipts. Dex counts it twice and does not look at you while he does.', moneyLabel: `Cash $${s.player.cash.toFixed(2)}`, items,
      footnote: 'Anything you carry can be found if a guard searches you. Contraband in plain view draws eyes.',
      onBuy: (id) => {
        if (id.startsWith('w:')) {
          const wid = id.slice(2); const wd = WP.WEAPON_DEFS[wid]; const price = dealerWeapons[wid]; if (!wd || !price) return;
          if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
          s.player.cash -= price; this.giveWeapon(wid); this.advanceTime(3);
          ST.pushLog(s, `Bought ${wd.name} from Dex: -$${price}.`, 'crime'); this.ui.toast(`${wd.name} changes hands quickly. Keep it hidden.`, 'crime');
          this.openDealerShop(); return;
        }
        const itemId = id.slice(5); const d = DATA.ITEM_DEFS[itemId]; if (!d) return; const price = prices[itemId];
        if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
        s.player.cash -= price; ST.addItem(s.player.inventory, itemId, 1); this.advanceTime(3);
        ST.pushLog(s, `Bought ${d.name} from Dex: -$${price}.`, 'crime'); this.ui.toast(`${d.name} changes hands quickly.`, 'crime');
        this.openDealerShop();
      },
    });
  }

  private dinnerDate(id: string): void {
    this.ui.closeModal();
    const s = this.state; const def = DATA.NPC_BY_ID[id]; const rel = this.rel(id); const abs = ST.absMinute(s);
    if (!this.spend(60, true)) { this.ui.toast('Not enough money for dinner.', 'bad'); return; }
    this.advanceTime(105);
    const n = s.player.needs; n.hunger = clamp(n.hunger + 50, 0, 100); n.thirst = clamp(n.thirst + 14, 0, 100); n.stress = clamp(n.stress - 18, 0, 100);
    if (rel.trust >= 30 && rel.familiarity >= 42) {
      rel.relationship = 'partner'; rel.trust += 10; rel.familiarity += 5; s.stats.dates++; s.flags.partnerId = id;
      rel.memories.unshift({ day: s.time.day, abs, kind: 'romance', text: 'Dinner turned into something more.' });
      ST.pushLog(s, `Something started with ${def?.name ?? 'someone'}.`, 'good');
      this.ui.toast(`${def?.name ?? 'They'} takes your hand on the walk back.`, 'good');
      this.openNpcDialogue(id, '“I had a good time tonight. A really good time. Same again?”');
    } else {
      rel.trust += 5; rel.familiarity += 8;
      rel.memories.unshift({ day: s.time.day, abs, kind: 'talk', text: 'Had dinner together.' });
      this.ui.toast('A good evening. They hug you at the door and go inside.', 'good');
      this.openNpcDialogue(id, '“Thanks for dinner. I mean it.”');
    }
    this.saveAuto();
  }

  // ── Underworld: contracts & turf ─────────────────────────────────────
  private openContracts(): void {
    const idn = this.state.identity;
    const available = DATA.CONTRACT_TEMPLATES.filter((t) => idn.underworld >= t.minUnderworld);
    const locked = DATA.CONTRACT_TEMPLATES.length - available.length;
    const choices: DialogueChoice[] = available.map((t) => ({
      label: `${t.name} — about $${t.pay[0]}–$${t.pay[1]}`, desc: t.desc,
      action: () => { this.ui.closeModal(); this.runContract(t.id); },
    }));
    if (this.state.flags.lastContractDay === this.state.time.day) {
      this.ui.openChoiceModal({ kicker: 'Underworld work', title: 'Nothing new today', html: '<p>Silas shakes his head slowly. “You are too hungry. Come back tomorrow.”</p>', choices: [{ label: 'Step away', action: () => this.openNpcDialogue('silas', '“Suit yourself. There is always tomorrow, if tomorrow still has you in it.”') }] });
      return;
    }
    choices.push({ label: 'Not tonight', action: () => this.openNpcDialogue('silas', '“Suit yourself. The work will still be here when your nerve comes back.”') });
    this.ui.openChoiceModal({
      kicker: 'Underworld work', title: 'The jobs nobody advertises',
      html: `<p>Silas pours two fingers of something amber and leaves the second glass on the bar between you. “I know people who need things moved, collected, or forgotten. The pay is good. The work does not come with a receipt, and it is never safer than the last time.”</p>${locked ? `<p class="muted">${locked} more job${locked === 1 ? '' : 's'} will only be talked about once your name carries more weight underworld. Silas measures that in reputation, not friendship.</p>` : ''}`,
      choices, wide: true,
    });
  }

  private runContract(contractId: string): void {
    const s = this.state; const t = DATA.CONTRACT_TEMPLATES.find((x) => x.id === contractId); if (!t) return;
    const idn = s.identity;
    s.flags.lastContractDay = s.time.day;
    this.advanceTime(60 + Math.floor(Math.random() * 90));
    const n = s.player.needs; n.hunger = clamp(n.hunger - 18, 0, 100); n.thirst = clamp(n.thirst - 20, 0, 100); n.sleep = clamp(n.sleep - 10, 0, 100); n.stress = clamp(n.stress + 8, 0, 100); n.hygiene = clamp(n.hygiene - 10, 0, 100); n.stamina = clamp(n.stamina - 25, 0, 100);
    const chance = clamp(0.82 - s.records.heat / 320 - (s.records.wanted ? 0.08 : 0) + (s.vehicles.length > 0 ? 0.04 : 0) + (idn.underworld > 30 ? 0.04 : 0), 0.3, 0.95);
    const ok = Math.random() < chance;
    const pay = Math.round((t.pay[0] + Math.random() * (t.pay[1] - t.pay[0])) * (ok ? 1 : 0.35));
    s.player.cash += pay;
    idn.notoriety = clamp(idn.notoriety + t.notoriety * (ok ? 1 : 0.5), 0, 100);
    idn.underworld = clamp(idn.underworld + t.underworld * (ok ? 1 : 0.4), -50, 100);
    const wit = ok ? (Math.random() < 0.45 ? 1 : 0) : 1 + Math.floor(Math.random() * 2);
    const district = ['downtown', 'harbor', 'industrial'][Math.floor(Math.random() * 3)];
    const heat = Math.round(t.heat * (ok ? 0.7 : 1.1));
    SYS.addCrime(s, { type: t.id, label: `Underworld work — ${t.name}`, evidence: clamp(t.evidence + (ok ? 0 : -0.08) + Math.random() * 0.06, 0.05, 0.95), witnesses: wit, district, heat, investigation: Math.round(t.evidence * 20), status: 'open' });
    ST.pushLog(s, `Underworld work: ${t.name}. $${pay}${ok ? '' : ' (partial, after trouble)'}.`, 'crime');
    const story = this.contractStory(t.id, ok);
    this.ui.openConsequence({
      kicker: 'UNDERWORLD WORK', title: ok ? 'Quiet work, quiet money.' : 'It went wrong.',
      html: ok
        ? `<p>${story}</p><p>You are paid in cash, counted out twice. <strong>+$${pay.toLocaleString('en-US')}</strong>. Your name is beginning to mean something in rooms you have never entered.</p><p>Heat +${heat} · Underworld regard +${t.underworld} · Notoriety +${t.notoriety}. ${wit ? 'Someone saw something they should not have.' : 'Nobody saw anything worth reporting.'}</p>`
        : `<p>${story}</p><p>You get part of the money, <strong>+$${pay}</strong>, after a long walk in the wrong weather. At least one person got a clear look at you, and the police will hear a version of it.</p><p>Heat +${heat} · Underworld regard +${Math.round(t.underworld * 0.4)} · ${wit} witness${wit === 1 ? '' : 'es'}.</p>`,
      choices: [{ label: 'Move on', primary: true, action: () => this.ui.closeModal() }],
    });
    this.saveAuto();
  }

  private contractStory(contractId: string, ok: boolean): string {
    if (!ok) {
      switch (contractId) {
        case 'courier': return 'The man who was supposed to take the case was not at the corner. A patrol car slowed beside you, and you spent forty minutes walking very calmly in the wrong direction.';
        case 'collection': return 'The shop owner called your bluff. By the time you left, he was on the phone and you were on the street with your heart in your throat.';
        case 'nighthaul': return 'A delivery van idled at the warehouse gate as you loaded the last crate. You kept only what you could carry and the crates you left behind will be someone\'s exhibit.';
        case 'informant': return 'The crew you sold out already knew what you were going to say. The money came short and cold, and someone in the room memorised your face.';
        default: return 'The plan was thin and the night was thinner. You came away with a handful of notes and the knowledge that someone, somewhere, is now very interested in who you are.';
      }
    }
    switch (contractId) {
      case 'courier': return 'A sealed case, a bus transfer, and a hand-off in a car park. The man who takes it does not say a word to you, and does not look directly at your face.';
      case 'collection': return 'You stand in the shop doorway until the owner\'s hands stop shaking. He pays what is owed in a brown envelope and never once meets your eyes.';
      case 'nighthaul': return 'By four in the morning the crates are on a boat and you are walking home with the sky going grey. The van\'s driver pays you without being asked twice.';
      case 'informant': return 'You say what you heard to a man in a parking garage who writes nothing down. He nods once, and the money in his hand is already folded.';
      default: return 'You were one pair of steady hands among several. Nobody raised their voice. Nobody needed to. You walk away with more money than you have ever held, and a calm that does not feel like calm.';
    }
  }

  private openTurf(): void {
    const s = this.state; const t = s.turf;
    const names: Record<string, string> = { harbor: 'Harbor District', downtown: 'Downtown', industrial: 'Industrial Belt' };
    const rows = DATA.DISTRICTS_TURF.map((d) => `<div class="kv"><span class="k">${names[d]}</span><span class="v">${this.escapeHtml(t[d])}</span></div>`).join('');
    const choices: DialogueChoice[] = DATA.DISTRICTS_TURF.map((d) => ({
      label: `Put $250 of muscle on the street in ${names[d]}`, desc: `${t[d]} ${t[d] === 'Neutral' ? 'hold nothing there' : 'run it'}. Money moves lines on the map.`, disabled: !this.canAfford(250),
      action: () => this.turfMove(d),
    }));
    choices.push({ label: 'Step away', action: () => this.ui.closeModal() });
    this.ui.openChoiceModal({
      kicker: 'The word on the street', title: 'Who runs what',
      html: `<p>Silas draws a circle in the condensation on the bar. “Two crews. The Harbor Kings and the Iron Circle. Every block belongs to one of them or to nobody. It moves a little every week.”</p><div class="card">${rows}</div><p class="muted">Rival pressure on your corners: ${Math.round(t.rivalPressure)}%. The streets notice when someone starts pushing.</p>`,
      choices, wide: true,
    });
  }

  private turfMove(district: string): void {
    this.ui.closeModal();
    const s = this.state; const d = district as 'harbor' | 'downtown' | 'industrial';
    if (!this.spend(250, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
    const cur = s.turf[d]; const others = DATA.TURF_FACTIONS.filter((f) => f !== cur && f !== 'Neutral');
    const next = cur === 'Neutral' ? others[Math.floor(Math.random() * others.length)] : (Math.random() < 0.35 ? 'Neutral' : others[0]);
    s.turf[d] = next; s.turf.rivalPressure = clamp(s.turf.rivalPressure + 14, 0, 100);
    s.identity.underworld = clamp(s.identity.underworld + 4, -50, 100); s.identity.notoriety = clamp(s.identity.notoriety + 3, 0, 100);
    this.advanceTime(90);
    SYS.addCrime(s, { type: 'turf', label: `Moved money and muscle on ${district}`, evidence: 0.3, witnesses: 1, district, heat: 10, investigation: 8, status: 'open' });
    ST.pushLog(s, `Bought influence in ${district}. The map now reads: ${next}.`, 'crime');
    const names: Record<string, string> = { harbor: 'Harbor District', downtown: 'Downtown', industrial: 'Industrial Belt' };
    this.ui.openConsequence({
      kicker: 'THE MAP MOVES', title: next === 'Neutral' ? 'A quiet corner, for now.' : `${next} hold ${names[d]}.`,
      html: `<p>Your money does not buy a speech. It buys a few quiet conversations, a door that opens, a corner that changes hands by morning. ${next === 'Neutral' ? 'The crews pull back. Nobody is claiming the block, and nobody is protecting it either.' : `By morning the corner is ${next} ground. Their people know your face a little. So does everyone who was standing on the other side of the street.`}</p><p>Heat +10 · Underworld regard +4 · Notoriety +3.</p>`,
      choices: [{ label: 'Walk home the long way', primary: true, action: () => this.ui.closeModal() }],
    });
    this.saveAuto();
  }

  // ── Police encounters, court, and return to prison ───────────────────
  private async openPoliceEncounter(npcId: string): Promise<void> {
    const s = this.state; const r = s.records; const def = DATA.NPC_BY_ID[npcId]; if (!def) return;
    const abs = ST.absMinute(s); r.lastEncounter = abs;
    const open = r.crimes.filter((c) => c.status === 'open'); const wanted = r.wanted; const rel = this.rel(npcId);
    let text = 'She falls into step beside you without breaking stride. “Officer Cole, Metro Police. A quick word.” She studies your face the way people read a menu.';
    if (wanted) text = '“Officer Cole, Metro Police.” She stops in front of you and rests a hand on her belt. “I need a name from you. There is a warrant with a face that looks a lot like yours.”';
    else if (r.heat > 25 || open.length > 0) text = '“Officer Cole, Metro Police.” She walks beside you, unhurried. “There have been reports in this district. You mind telling me what you are doing around here?”';
    const choices: DialogueChoice[] = [];
    if (s.identity.active) {
      choices.push({ label: `Give your name — ${s.identity.firstName} ${s.identity.lastName}${s.identity.occupation ? ', ' + s.identity.occupation : ''}`, desc: 'Answer calmly and let her check it against what she knows.', primary: true, action: () => this.policeAnswer('name', npcId) });
    } else {
      choices.push({ label: `Give your real name — ${s.player.intakeFirst} ${s.player.intakeLast}`, desc: 'No story prepared. The truth, and whatever it costs.', action: () => this.policeAnswer('truth', npcId) });
    }
    choices.push({ label: 'Ask what this is about', desc: 'Say nothing about yourself until you know more.', action: () => this.policeAnswer('ask', npcId) });
    if (this.canAfford(150)) choices.push({ label: 'Offer her $150 to forget the conversation', desc: 'It works on some officers. If it does not, it is a second crime in front of a witness.', danger: true, action: () => this.policeAnswer('bribe', npcId) });
    choices.push({ label: 'Walk away without answering', desc: wanted ? 'She has grounds to stop you.' : 'She will remember it.', danger: wanted, action: () => this.policeAnswer('walk', npcId) });
    this.ui.openDialogue({
      npcName: def.name, npcRole: 'Officer · Metro Police', tag: wanted ? 'Warrant on file' : open.length ? 'Open cases' : 'Patrol', tagClass: wanted || open.length ? 'hostile' : '',
      text: `<p>${text}</p>`, choices,
    });
  }

  private policeAnswer(kind: 'name' | 'truth' | 'ask' | 'bribe' | 'walk', npcId: string): void {
    const s = this.state; const r = s.records; const idn = s.identity; const rel = this.rel(npcId); const abs = ST.absMinute(s);
    const def = DATA.NPC_BY_ID[npcId]; const wanted = r.wanted; const open = r.crimes.filter((c) => c.status === 'open'); const strength = SYS.openCaseStrength(s);
    const district = this.cityAreaName(this.playerPos.x, this.playerPos.z);
    let arrest = false; let line = ''; let memory = '';
    if (kind === 'name') {
      const claimedName = `${idn.firstName} ${idn.lastName}`.trim(); const claimedJob = idn.occupation.trim();
      const shaky = idn.consistency < 55; const thin = !idn.hometown && !idn.backstory; const priorFlag = rel.suspicion > 35;
      rel.knownClaims.name = claimedName; if (claimedJob) rel.knownClaims.occupation = claimedJob;
      const matchesWanted = wanted && (strength.evidence >= 0.5 || priorFlag || shaky || thin);
      if (wanted && !shaky && !thin && !priorFlag && strength.evidence < 0.62) {
        line = `“${claimedName}.” She says it slowly, checking it against nothing you can see. “You have a story. It holds together. Do not make me check it twice.”`;
        r.investigation = clamp(r.investigation + 6, 0, 100); rel.suspicion = clamp(rel.suspicion + 4, 0, 100);
      } else if (matchesWanted) {
        arrest = true; line = `She listens without blinking. “That is not what the file says.”`;
      } else {
        line = `She writes your name in a notebook. “${claimedName}. If I hear that name again, I will remember this conversation.”`;
        r.investigation = clamp(r.investigation + 4, 0, 100);
        if (idn.consistency < 70) r.investigation = clamp(r.investigation + 8, 0, 100);
      }
      memory = `Told Officer Cole your name is ${claimedName}${claimedJob ? ', ' + claimedJob : ''}.`;
    } else if (kind === 'truth') {
      const nm = `${s.player.intakeFirst} ${s.player.intakeLast}`.trim();
      rel.knownClaims.name = nm; memory = `Gave Officer Cole the intake name ${nm}.`;
      if (wanted || open.some((c) => c.type === 'unlawful_escape')) { arrest = true; line = 'You give the name on your intake record. She writes it down, then looks up, and something in her face closes. “That name is on a warrant. Turn around.”'; }
      else { line = 'You give the name on your intake record. She writes it down, unhurried. “So you do have a real name. That is a start. Do not leave town.”'; r.heat = clamp(r.heat + 6, 0, 100); }
    } else if (kind === 'ask') {
      if (wanted) {
        line = '“You know what this is about. A warrant, a face, and a lot of questions.” She studies you, then steps closer.';
        r.heat = clamp(r.heat + 4, 0, 100); rel.suspicion = clamp(rel.suspicion + 8, 0, 100);
        if (strength.evidence >= 0.6 || rel.suspicion > 45) arrest = true;
      } else {
        line = '“Reports of trouble in the district. You are not under arrest. Yet. But you are standing where I can see you.”';
        r.investigation = clamp(r.investigation + 3, 0, 100); rel.suspicion = clamp(rel.suspicion + 4, 0, 100);
      }
      memory = 'Asked what the police wanted before answering anything.';
    } else if (kind === 'bribe') {
      if (!this.spend(150, true)) {
        line = '“You are reaching for your wallet.” Her hand goes to her belt.'; rel.suspicion = clamp(rel.suspicion + 20, 0, 100); arrest = wanted || rel.suspicion > 50;
      } else if (wanted || r.heat > 45 || rel.trust < -5) {
        arrest = true; line = 'She looks at the money, then at you. “Bribery. In the middle of the street.”'; rel.suspicion = clamp(rel.suspicion + 30, 0, 100);
        SYS.addCrime(s, { type: 'bribery', label: 'Offered money to a police officer', evidence: 0.5, witnesses: 1, district, heat: 14, investigation: 14 });
      } else {
        line = 'She looks at the folded bills, then down the empty street. “I did not see you. Do not make me regret it.”';
        r.heat = clamp(r.heat - 8, 0, 100); rel.suspicion = clamp(rel.suspicion + 6, 0, 100); rel.trust -= 4;
        SYS.addCrime(s, { type: 'bribery', label: 'Offered money to a police officer', evidence: 0.2, witnesses: 0, district, heat: 4, investigation: 3 });
        ST.pushLog(s, 'Paid Officer Cole $150 to end the conversation.', 'crime');
      }
      memory = 'Offered money to Officer Cole.';
    } else {
      rel.suspicion = clamp(rel.suspicion + 18, 0, 100); rel.trust -= 6;
      memory = 'You walked away from Officer Cole mid-question.';
      if (wanted || (open.length > 0 && strength.evidence >= 0.5)) {
        arrest = true; line = 'You turn your back. She is faster than you expected. “Do not walk away from me.”';
        if (!wanted) SYS.addCrime(s, { type: 'resisting', label: 'Walked away from a police officer during an inquiry', evidence: 0.35, witnesses: 1, district, heat: 10, investigation: 10 });
      } else {
        line = 'You walk. She lets you. You can feel her eyes on your back for the whole length of the street.'; r.heat = clamp(r.heat + 4, 0, 100);
      }
    }
    rel.memories.unshift({ day: s.time.day, abs, kind: arrest ? 'crime' : 'talk', text: memory });
    rel.met = true; rel.familiarity = clamp(rel.familiarity + 8, 0, 100); rel.lastTalk = abs;
    if (!arrest) {
      ST.pushLog(s, `Questioned by Officer Cole. ${line.slice(0, 90)}`, 'info');
      this.ui.openDialogue({
        npcName: def?.name ?? 'Dana Cole', npcRole: 'Officer · Metro Police', tag: 'Patrol', tagClass: '',
        text: `<p>${line}</p>`,
        choices: [{ label: 'Go on your way', primary: true, action: () => { this.ui.closeModal(); this.ui.toast('Officer Cole watches you leave.', 'info'); this.saveAuto(); } }],
      });
      return;
    }
    ST.pushLog(s, 'Arrested by Officer Cole after a police encounter.', 'bad');
    r.arrests++; s.stats.arrests++;
    this.openCourt(`${line} She turns you toward the curb and clicks handcuffs around your wrists.`);
  }

  private openCourt(narrative: string): void {
    const s = this.state; const open = s.records.crimes.filter((c) => c.status === 'open');
    if (!open.length) {
      this.ui.openChoiceModal({
        kicker: 'Metro Police', title: 'Released without charge',
        html: `<p>${narrative}</p><p>They keep you in a holding cell until the paperwork catches up with the night, then open the door. No charges. No apology. Just a form to sign and the smell of disinfectant on your hands.</p>`,
        choices: [{ label: 'Walk out', primary: true, action: () => { this.advanceTime(300); this.ui.closeModal(); this.saveAuto(); } }],
      });
      return;
    }
    const sorted = [...open].sort((a, b) => b.evidence - a.evidence);
    const exposure = Math.min(240, Math.max(2, sorted.reduce((sum, c) => sum + SYS.recommendedSentence(c, s), 0)));
    const lawyerCost = 450; const topCost = 1800;
    const html = `<p>${narrative}</p><p>A holding cell, a form, and a courtroom that smells of floor wax. The prosecutor reads the charges aloud:</p><div class="card"><h4>Charges</h4>${sorted.map((c) => `<div class="kv"><span class="k">${this.escapeHtml(c.label)} · day ${c.day}</span><span class="v">evidence ~${Math.round(c.evidence * 100)}% · ${c.witnesses} witness${c.witnesses === 1 ? '' : 'es'}</span></div>`).join('')}</div><p>The file runs to about <strong>${exposure} days</strong> of evidence and argument. The public defender has forty other files on his desk. Any conviction that includes the escape carries a mandatory term of <strong>life without parole</strong>.</p>`;
    const choices: DialogueChoice[] = [
      { label: 'Plead guilty — throw yourself on the court\'s mercy', desc: 'No trial. The record shows a conviction, and the escape charge carries life.', primary: !s.records.lawyer, action: () => this.resolveCourt(sorted, Math.max(2, Math.round(exposure * 0.75)), true, 'Plead guilty') },
    ];
    if (!s.records.lawyer) {
      for (const t of ADD.LAWYER_TIERS) {
        choices.push({ label: `Hire a ${t.name.toLowerCase()} — $${t.fee} and fight the charges`, desc: `${t.blurb} Defence bonus +${Math.round(t.defence * 100)}%. Not a guarantee.`, disabled: !this.canAfford(t.fee), primary: t.tier === 2, action: () => { if (this.spend(t.fee, true)) { s.records.lawyer = true; s.flags.lawyerTier = t.tier; this.resolveCourt(sorted, exposure, false, `Hired a ${t.name.toLowerCase()}`); } } });
      }
    } else {
      choices.push({ label: `Let your ${ADD.lawyerName(s).toLowerCase()} fight the charges`, desc: `Your lawyer already has the file. Defence bonus +${Math.round(ADD.lawyerDefence(s) * 100)}%.`, primary: true, action: () => this.resolveCourt(sorted, exposure, false, 'Lawyer argued the case') });
    }
    this.ui.openChoiceModal({ kicker: 'ALDER COUNTY COURT', title: 'The charges are read', html, choices, lockClose: true, wide: true });
  }

  private resolveCourt(cases: CrimeRecord[], exposure: number, pleaded: boolean, how: string): void {
    const s = this.state; const idn = s.identity; const strength = SYS.openCaseStrength(s);
    const topEvidence = Math.max(...cases.map((c) => c.evidence));
    let convicted = pleaded; let sentence = exposure; let note = '';
    if (!pleaded) {
      const defence = clamp(topEvidence * 0.62 + Math.min(0.35, strength.witnesses * 0.045), 0, 0.97) - ADD.lawyerDefence(s) - (idn.active && idn.consistency >= 80 ? 0.05 : 0);
      if (defence < 0.3) { convicted = false; note = 'The file does not hold together. The witnesses contradict each other and the evidence is thinner than the charge sheet. The judge dismisses the charges.'; }
      else if (defence < 0.58) { convicted = true; sentence = Math.max(1, Math.round(exposure * 0.5)); note = 'The evidence is enough to convict on the lesser charge. The escape charge is not on the verdict sheet, but a prisoner who runs and is caught does not walk out of the courthouse.'; }
      else { convicted = true; note = 'The witnesses hold. The evidence holds. The bench finds you guilty.'; }
    } else { note = 'You stand and say the word. Guilty. The judge does not look surprised.'; }
    if (!convicted) {
      for (const c of cases) SYS.applyRecordUpdate(s, c.id, 'cleared');
      s.records.heat = Math.max(0, s.records.heat - 10);
      s.records.lawyer = false;
      ST.pushLog(s, `Charges dismissed after a trial (${how}).`, 'good');
      this.ui.openConsequence({
        kicker: 'VERDICT', title: 'Case dismissed.',
        html: `<p>${note}</p><p>You walk out of the courthouse into ordinary daylight. The city has not noticed you were gone, and that is the kindest thing it has done for you all week.</p>`,
        choices: [{ label: 'Walk out', primary: true, action: () => { this.ui.closeModal(); this.saveAuto(); } }],
      });
      return;
    }
    for (const c of cases) SYS.applyRecordUpdate(s, c.id, 'convicted');
    s.records.convictions++; s.records.heat = Math.max(0, s.records.heat - 20); s.records.lawyer = false;
    s.player.credit = Math.max(300, s.player.credit - 25);
    ST.pushLog(s, `Convicted (${how}): back to Blackridge for life.`, 'bad');
    this.ui.openConsequence({
      kicker: 'VERDICT', title: 'Guilty.',
      html: `<p>${note}</p><p>Sentence: <strong>life without parole</strong> in Blackridge State Penitentiary. The bailiff takes your belt, your phone, your money, and everything else that made you feel like yourself. Anything that might be called contraband goes in a paper bag with your name on it.</p><p>Blackridge keeps its records. The guards will know you came back. So will everyone else.</p>`,
      choices: [{ label: 'Be taken down', primary: true, danger: true, action: () => { this.ui.closeModal(); void this.sendBackToPrison(sentence, note); } }],
    });
  }

  private async sendBackToPrison(_sentence: number, note: string): Promise<void> {
    await this.ui.showFade(() => {
      this.driving = null; this.removeInteriorRoot();
      const s = this.state; const p = s.player; const n = p.needs;
      p.inPrison = true; p.escaped = false; p.outfit = 'prison'; p.mode = 'prison'; p.insideTunnel = false; p.escapedDay = 0; p.escapedAt = 0;
      n.health = Math.max(55, n.health); n.sleep = 70; n.hunger = 60; n.thirst = 60; n.hygiene = 60; n.stress = 38;
      p.prison.life = true; p.prison.sentenceDays = 0; p.prison.servedDays = 0; p.prison.lastCaughtReason = '';
      p.prison.security = clamp(p.prison.security + 0.05, 0, 1);
      p.inventory = p.inventory.filter((it) => it.kind !== 'tool' && it.kind !== 'contraband');
      // Everything found on you at intake is bagged: weapons, rounds and protection.
      p.weapons = []; p.equippedWeapon = ''; p.ammo = 0; p.armor = null; WP.setHeldWeapon(this.playerRig, null); this.heldWeaponId = '';
      for (const cn of Object.values(s.expansion.crime.npcs)) if (cn.activity !== 'down' && cn.activity !== 'dead') cn.activity = 'calm';
      this.playerRig.setOutfit('prison'); this.playerRig.group.visible = true;
      this.resetPrisonEscapeFlags(); p.prison.alert = 0.35;
      this.playerPos.set(SPAWN_CELL.x, 0, SPAWN_CELL.z); this.yaw = Math.PI; this.charYaw = Math.PI; this.pitch = -0.2; this.camReady = false; this.crouching = false;
      this.setMode('prison'); this.applyWorldFlags();
      ST.pushLog(s, `Returned to Blackridge: life without parole. ${note}`, 'bad');
    });
    this.ui.openConsequence({
      kicker: 'BLACKRIDGE STATE PENITENTIARY', title: 'Back inside.',
      html: `<p>The same intake desk. The same photographs. The same orange jumpsuit, folded on a bench. The officer taking your details pauses over the file, then looks up at you for a long second before stamping it.</p><p><strong>Life without parole.</strong> No release date. The block knows a returning face when it sees one. So do the guards. The yard still looks the same from the inside, and so does the wire.</p>`,
      choices: [{ label: 'Take your cell', primary: true, action: () => this.ui.closeModal() }],
    });
    this.saveAuto();
  }

  // ── Items, identity, bank, property, business, map ───────────────────
  useItem(id: string): string | null {
    const s = this.state; const inv = s.player.inventory; const item = inv.find((i) => i.id === id); if (!item || item.qty <= 0) return null;
    const n = s.player.needs; let msg = '';
    // Commissary goods (snacks, drinks, hygiene) carry their effect and use text in commissary.ts.
    const cm = CM.COMMISSARY_BY_ID[id];
    if (cm && cm.effect) {
      const e = cm.effect;
      n.hunger = clamp(n.hunger + (e.hunger ?? 0), 0, 100); n.thirst = clamp(n.thirst + (e.thirst ?? 0), 0, 100);
      n.sleep = clamp(n.sleep + (e.sleep ?? 0), 0, 100); n.hygiene = clamp(n.hygiene + (e.hygiene ?? 0), 0, 100);
      n.stress = clamp(n.stress + (e.stress ?? 0), 0, 100); n.health = clamp(n.health + (e.health ?? 0), 0, 100);
      n.stamina = clamp(n.stamina + (e.stamina ?? 0), 0, 100);
      msg = cm.line ?? `You use the ${cm.name.toLowerCase()}.`;
      ST.removeItem(inv, id, 1); this.advanceTime(2);
      ST.pushLog(s, msg, 'info'); this.saveAuto();
      return msg;
    }
    switch (id) {
      case 'energy_bar': n.hunger = clamp(n.hunger + 22, 0, 100); msg = 'You eat the energy bar. It tastes like cardboard and sugar, and it helps.'; break;
      case 'sandwich': n.hunger = clamp(n.hunger + 40, 0, 100); n.thirst = clamp(n.thirst + 5, 0, 100); msg = 'You eat the sandwich. Better than nothing, close to good.'; break;
      case 'bandage': if (n.health >= 99) return 'You are not hurt enough to need a bandage.'; n.health = clamp(n.health + 25, 0, 100); msg = 'You clean the cut and wrap it. The bandage pulls tight, and the bleeding stops.'; break;
      case 'painkillers': n.stress = clamp(n.stress - 12, 0, 100); n.health = clamp(n.health + 8, 0, 100); msg = 'You swallow two painkillers with water. The edges of the ache go soft.'; break;
      case 'cigarettes': n.stress = clamp(n.stress - 10, 0, 100); msg = 'You smoke one, leaning where nobody can see your hands shake.'; break;
      default: return null;
    }
    ST.removeItem(inv, id, 1); this.advanceTime(2);
    ST.pushLog(s, msg, 'info');
    this.saveAuto();
    return msg;
  }

  updateIdentity(fields: { firstName: string; lastName: string; dob: string; hometown: string; occupation: string; backstory: string }): void {
    const s = this.state; const id = s.identity; const wasActive = id.active;
    const next = { firstName: fields.firstName.trim().slice(0, 18) || id.firstName, lastName: fields.lastName.trim().slice(0, 22) || id.lastName, dob: fields.dob.trim(), hometown: fields.hometown.trim().slice(0, 40), occupation: fields.occupation.trim().slice(0, 40), backstory: fields.backstory.trim().slice(0, 420) };
    const changes: { field: string; oldValue: string; newValue: string; weight: number }[] = [];
    if (wasActive) {
      const check = (field: string, oldV: string, newV: string, weight: number) => { if (oldV.trim() !== newV.trim()) changes.push({ field, oldValue: oldV.trim(), newValue: newV.trim(), weight }); };
      check('Name', `${id.firstName} ${id.lastName}`, `${next.firstName} ${next.lastName}`, 8);
      check('Occupation', id.occupation, next.occupation, 4);
      check('Date of birth', id.dob, next.dob, 2); check('Hometown', id.hometown, next.hometown, 2); check('Personal history', id.backstory, next.backstory, 2);
    }
    let penalty = 0;
    for (const c of changes) {
      id.consistency = clamp(id.consistency - c.weight, 0, 100); penalty += c.weight;
      id.claimsHistory.unshift({ field: c.field, oldValue: c.oldValue, newValue: c.newValue, day: s.time.day });
    }
    id.claimsHistory = id.claimsHistory.slice(0, 30);
    Object.assign(id, next);
    if (!wasActive) {
      id.active = true; if (id.consistency <= 0) id.consistency = 92;
      ST.pushLog(s, `Adopted the name ${id.firstName} ${id.lastName}.`, 'info');
    } else if (changes.length) {
      ST.pushLog(s, `Changed part of the story told to people (−${penalty} consistency).`, 'info');
    }
    this.saveAuto();
  }

  bankAction(type: 'deposit' | 'withdraw' | 'loan' | 'repay', rawAmount: number): Promise<{ ok: boolean; msg: string }> {
    const s = this.state; const p = s.player; let amount = Math.floor(Number(rawAmount));
    if (!Number.isFinite(amount) || amount <= 0) return Promise.resolve({ ok: false, msg: 'Enter an amount above zero.' });
    if (type === 'deposit') {
      if (p.cash < amount) return Promise.resolve({ ok: false, msg: 'You do not have that much cash on you.' });
      p.cash -= amount; p.bank += amount; ST.pushLog(s, `Deposited $${amount.toLocaleString('en-US')}.`, 'money');
    } else if (type === 'withdraw') {
      if (p.bank < amount) return Promise.resolve({ ok: false, msg: 'Your bank balance is too low for that.' });
      p.bank -= amount; p.cash += amount; ST.pushLog(s, `Withdrew $${amount.toLocaleString('en-US')}.`, 'money');
    } else if (type === 'loan') {
      const limit = SYS.creditLimit(s);
      if (limit <= 0) return Promise.resolve({ ok: false, msg: 'The bank will not extend credit while your debt is this high.' });
      if (amount > limit) return Promise.resolve({ ok: false, msg: `The bank will lend no more than $${limit.toLocaleString('en-US')} on your credit right now.` });
      p.bank += amount; p.debt += amount; p.credit = Math.max(300, p.credit - 6);
      ST.pushLog(s, `Took a loan of $${amount.toLocaleString('en-US')}. Debt: $${p.debt.toLocaleString('en-US')}.`, 'money');
      return Promise.resolve({ ok: true, msg: `Loan approved: $${amount.toLocaleString('en-US')} into your bank. You owe $${p.debt.toLocaleString('en-US')}. Interest is added each week.` });
    } else {
      if (p.debt <= 0) return Promise.resolve({ ok: false, msg: 'You do not owe the bank anything.' });
      if (amount > p.debt) amount = p.debt;
      if (p.bank + p.cash < amount) return Promise.resolve({ ok: false, msg: 'You do not have enough between cash and bank to repay that.' });
      const fromBank = Math.min(p.bank, amount); p.bank -= fromBank; p.cash -= amount - fromBank; p.debt -= amount; p.credit = Math.min(850, p.credit + 5);
      ST.pushLog(s, `Repaid $${amount.toLocaleString('en-US')} of debt. Debt left: $${p.debt.toLocaleString('en-US')}.`, 'money');
    }
    this.saveAuto();
    return Promise.resolve({ ok: true, msg: type === 'deposit' ? 'Deposited.' : type === 'withdraw' ? 'Withdrawn.' : 'Debt repaid. Your credit improves.' });
  }

  abandonProperty(pid: string): string {
    const s = this.state; const idx = s.properties.findIndex((p) => p.id === pid); if (idx < 0) return 'That property is not yours.';
    const prop = s.properties[idx];
    if (prop.mode === 'owned') return 'You own it outright. A deed is not something you simply hand back.';
    s.properties.splice(idx, 1);
    this.syncHomeExteriors();
    const sign = this.cityWorld.listingSigns[prop.buildingId]; if (sign) sign.visible = true;
    if (this.worldMode === 'interior' && this.interior?.buildingId === prop.buildingId) this.leaveInteriorNow();
    ST.pushLog(s, `Gave up ${prop.name}.`, 'info');
    this.saveAuto();
    return `You hand back the keys to ${prop.name}.`;
  }

  foundBusiness(buildingId: string, rawName: string, typeId: string, logo: string): { ok: boolean; msg: string } {
    const s = this.state; const b = DATA.BUILDING_BY_ID[buildingId];
    if (!b || !b.businessLot) return { ok: false, msg: 'This is not a commercial unit.' };
    if (s.businesses.some((x) => x.buildingId === buildingId)) return { ok: false, msg: 'There is already a registered business at this address.' };
    const t = DATA.BUSINESS_TYPES.find((x) => x.id === typeId); if (!t) return { ok: false, msg: 'That kind of business cannot be registered here.' };
    if (t.id === 'lawfirm' && !CAR.canOpenLawFirm(s.expansion.career)) return { ok: false, msg: 'The bar association will not register a law practice for you yet. Study law and reach the rank of Associate first.' };
    const name = rawName.trim().slice(0, 34); if (name.length < 2) return { ok: false, msg: 'Give the business a real name.' };
    if (s.player.cash < t.licenseFee) return { ok: false, msg: `The license fee is $${t.licenseFee.toLocaleString('en-US')}. You do not have that much in cash.` };
    s.player.cash -= t.licenseFee; s.businessIds++;
    const biz: BusinessState = {
      id: 'biz' + s.businessIds, name, type: t.id, buildingId, logo: typeof logo === 'string' && logo.startsWith('data:image/') ? logo.slice(0, 40000) : '',
      capital: 0, price: t.basePrice, inventory: Math.floor(t.maxInventory * 0.3), maxInventory: t.maxInventory, quality: 50, reputation: 30,
      equipmentLevel: 0, decorLevel: 0, employees: [], foundedDay: s.time.day, lastSettledDay: s.time.day - 1, totalRevenue: 0, totalExpenses: 0, ledger: [], weeklyRent: b.businessRent ?? 200,
    };
    s.businesses.push(biz); s.stats.businessesFounded++;
    AM.markProgress(s.expansion.adaptive, s.time.day, 'business');
    const sign = this.cityWorld.listingSigns[buildingId]; if (sign) sign.visible = false;
    ST.pushLog(s, `Registered ${name} (${t.name}) at ${b.name}. License fee $${t.licenseFee.toLocaleString('en-US')}.`, 'good');
    this.saveAuto();
    return { ok: true, msg: `${name} is registered. Add capital, fill the stock, and hire staff from the terminal.` };
  }

  bizAction(bizId: string, action: string, payload: any): { ok: boolean; msg: string } {
    const s = this.state; const biz = s.businesses.find((b) => b.id === bizId); if (!biz) return { ok: false, msg: 'Business not found.' };
    const t = SYS.bizType(biz); const day = s.time.day; const p = payload ?? {};
    const bad = (msg: string) => ({ ok: false, msg });
    let msg = '';
    switch (action) {
      case 'price': {
        const price = Math.round(Number(p.price)); if (!Number.isFinite(price) || price < 1 || price > 100000) return bad('Set a price between $1 and $100,000 per unit.');
        biz.price = price; msg = `Price set to $${price} per unit.`; break;
      }
      case 'restock': {
        const missing = Math.max(0, Math.floor(biz.maxInventory - biz.inventory)); if (missing <= 0) return bad('The shelves are already full.');
        const cost = Math.round(missing * t.unitCost * 100) / 100;
        if (biz.capital < cost) return bad(`Restocking costs $${cost.toFixed(2)}. Move capital into the business account first.`);
        biz.capital -= cost; biz.inventory += missing; biz.ledger.unshift({ day, label: `Restock — ${missing} units`, amount: -cost });
        msg = `Bought ${missing} units for $${cost.toFixed(2)}.`; break;
      }
      case 'deposit': {
        const amount = Math.floor(Number(p.amount)); if (!Number.isFinite(amount) || amount <= 0) return bad('Enter an amount above zero.');
        if (s.player.bank < amount) return bad('Your bank account does not have that much.');
        s.player.bank -= amount; biz.capital += amount; msg = `Moved $${amount.toLocaleString('en-US')} from the bank into the business.`; break;
      }
      case 'withdraw': {
        const amount = Math.floor(Number(p.amount)); if (!Number.isFinite(amount) || amount <= 0) return bad('Enter an amount above zero.');
        if (biz.capital < amount) return bad('The business account does not have that much.');
        biz.capital -= amount; s.player.bank += amount; msg = `Moved $${amount.toLocaleString('en-US')} from the business into your bank.`; break;
      }
      case 'equip': {
        if (biz.equipmentLevel >= 5) return bad('The equipment is as good as it gets.');
        const cost = t.equipmentCost * (biz.equipmentLevel + 1);
        if (biz.capital < cost) return bad(`The next equipment upgrade costs $${cost.toLocaleString('en-US')}.`);
        biz.capital -= cost; biz.equipmentLevel++; biz.quality = Math.min(95, biz.quality + 4);
        biz.ledger.unshift({ day, label: `Equipment upgrade — level ${biz.equipmentLevel}`, amount: -cost }); msg = `Equipment upgraded to level ${biz.equipmentLevel}.`; break;
      }
      case 'decor': {
        if (biz.decorLevel >= 5) return bad('The room is as good as it gets.');
        const cost = t.decorCost * (biz.decorLevel + 1);
        if (biz.capital < cost) return bad(`The next decor upgrade costs $${cost.toLocaleString('en-US')}.`);
        biz.capital -= cost; biz.decorLevel++; biz.quality = Math.min(95, biz.quality + 2); biz.reputation = Math.min(100, biz.reputation + 3);
        biz.ledger.unshift({ day, label: `Decor upgrade — level ${biz.decorLevel}`, amount: -cost }); msg = `The room looks better already. Decor level ${biz.decorLevel}.`; break;
      }
      case 'hire': {
        if (biz.employees.length >= 8) return bad('You cannot put more than eight people on the payroll.');
        const cands = SYS.generateCandidates(s, biz); const c = cands[Math.max(0, Math.min(cands.length - 1, Number(p.index) || 0))]; if (!c) return bad('That applicant has already found other work.');
        biz.employees.push({ ...c, id: 'emp' + Date.now().toString(36) + Math.floor(Math.random() * 999) });
        msg = `Hired ${c.name} at $${c.wage} per day.`; break;
      }
      case 'fire': {
        const idx = biz.employees.findIndex((e) => e.id === p.empId); if (idx < 0) return bad('That employee is no longer on the payroll.');
        const emp = biz.employees[idx]; biz.employees.splice(idx, 1); msg = `${emp.name} has been let go.`; break;
      }
      case 'wage': {
        const emp = biz.employees.find((e) => e.id === p.empId); if (!emp) return bad('That employee is no longer on the payroll.');
        const wage = Math.round(Number(p.wage)); if (!Number.isFinite(wage) || wage < 20 || wage > 2000) return bad('Set a daily wage between $20 and $2,000.');
        emp.wage = wage; msg = `${emp.name}'s wage set to $${wage} per day.`; break;
      }
      case 'rename': {
        const name = String(p.name ?? '').trim().slice(0, 34); if (name.length < 2) return bad('Give the business a real name.');
        biz.name = name; msg = `Renamed to ${name}.`; break;
      }
      case 'logo': {
        const logo = String(p.logo ?? ''); if (!logo.startsWith('data:image/')) return bad('The logo could not be saved.');
        biz.logo = logo.slice(0, 40000); msg = 'Logo saved.'; break;
      }
      default: return bad('Unknown action.');
    }
    this.saveAuto();
    return { ok: true, msg };
  }

  // ── Follow-up pack runtime ──────────────────────────────────────────
  /** Footsteps, zone music, map fog cells and the debug panel. */
  private updateFollowups(dt: number): void {
    const s = this.state;
    if (this.ui.isModalOpen()) return;
    if (!this.driving && !this.cinematic && this.moveSpeed > 0.4) {
      this.footT -= dt;
      if (this.footT <= 0) {
        this.footT = this.crouching ? 0.6 : this.moveSpeed > 5 ? 0.27 : 0.4;
        SFX.sfxFootstep(this.worldMode === 'city' ? 'gravel' : 'concrete', this.crouching ? 0.4 : 0.7);
      }
    } else this.footT = 0;
    const zone = this.worldMode === 'prison' ? 'prison' : this.worldMode === 'tunnel' ? 'tunnel' : this.worldMode === 'interior' ? 'interior' : this.driving ? 'drive' : 'city';
    if (zone !== this.musicZone) { this.musicZone = zone; SFX.setMusic(zone); }
    this.fogT -= dt;
    if (this.fogT <= 0) {
      this.fogT = 0.5;
      if (this.worldMode === 'city') {
        const x = this.driving ? this.driving.inst.x : this.playerPos.x;
        const z = this.driving ? this.driving.inst.z : this.playerPos.z;
        const visited = (s.flags.visitedCity && typeof s.flags.visitedCity === 'object') ? s.flags.visitedCity as Record<string, number> : {};
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          const cx = Math.floor((x - 118 + dx * 16) / 26), cz = Math.floor((z + 158 + dz * 16) / 26);
          if (cx >= 0 && cx < 12 && cz >= 0 && cz < 13) visited[cx + ',' + cz] = 1;
        }
        s.flags.visitedCity = visited;
      }
    }
    this.updateNightSpots();
    this.updateChase(dt);
    if (this.debugEl) {
      this.debugT -= dt;
      if (this.debugT <= 0) {
        this.debugT = 0.2;
        const x = this.playerPos.x, z = this.playerPos.z;
        const tier = FU.alarmTier(s.player.prison.alert, s.expansion.prisonAi.lockdownUntil > ST.absMinute(s), this.worldMode === 'prison' ? this.detection : 0);
        this.debugEl.textContent = `DEBUG  F3 to close\nworld ${this.worldMode} · area ${this.currentLocation()}\nx ${x.toFixed(1)} z ${z.toFixed(1)} yaw ${this.yaw.toFixed(2)}\nday ${s.time.day} ${ST.formatTime(s.time.minutes)} · season seed ${s.seed}\nalarm ${FU.ALARM_LABELS[tier]} · guards near ${this.prisonNpcs.filter((g) => g.active && g.def.isGuard && Math.hypot(g.x - x, g.z - z) < 20).length}\nfps ${Math.round(this.engine.fps)} · entities ${this.cityNpcs.length + this.prisonNpcs.length}`;
      }
    }
  }

  private toggleDebug(): void {
    if (this.debugEl) { this.debugEl.remove(); this.debugEl = null; return; }
    const el = document.createElement('div'); el.id = 'debug-panel';
    document.body.appendChild(el); this.debugEl = el; this.debugT = 0;
  }

  private screenAlarm(tier: number): void {
    if (!this.ui) return;
    this.ui.screenPulse(tier >= 2 ? 'red' : 'amber');
    if (tier >= 2) SFX.sfxSiren();
  }

  async quickReload(): Promise<void> {
    if (!this.playing) return;
    if (this.ui.isModalOpen()) this.ui.closeModal();
    try { await this.loadFromSlot('auto'); this.ui.toast('Loaded the last autosave.', 'info'); }
    catch (e: any) { this.ui.toast(e?.message || 'No autosave yet.', 'bad'); }
  }

  mapMarkers(): { x: number; z: number; label: string }[] {
    return Array.isArray(this.state.flags.mapMarkers) ? this.state.flags.mapMarkers : [];
  }

  toggleMapMarker(x: number, z: number, label = ''): string {
    const list = [...this.mapMarkers()];
    const near = list.findIndex((m) => Math.hypot(m.x - x, m.z - z) < 3.5);
    if (near >= 0) { const [gone] = list.splice(near, 1); this.state.flags.mapMarkers = list; this.saveAuto(); return `Removed the mark at ${Math.round(gone.x)}, ${Math.round(gone.z)}.`; }
    if (list.length >= 14) { list.shift(); }
    list.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, label: label || `Mark ${list.length + 1}` });
    this.state.flags.mapMarkers = list; this.saveAuto();
    return `Marked ${Math.round(x)}, ${Math.round(z)} on the map.`;
  }

  clearMapMarkers(): string { this.state.flags.mapMarkers = []; this.saveAuto(); return 'All marks cleared.'; }

  guardMapDots(): { x: number; z: number }[] {
    return this.prisonNpcs.filter((rt) => rt.active && rt.def.isGuard && !rt.ambient).map((rt) => ({ x: rt.x, z: rt.z }));
  }

  /** Quick travel to one of your own properties. Costs a little time and is blocked while the city is watching you. */
  fastTravel(propId: string): string {
    const s = this.state;
    if (this.worldMode !== 'city' || this.driving) return 'You can only travel from the street.';
    const prop = s.properties.find((x) => x.id === propId); if (!prop) return 'You do not own that place.';
    if ((s.records.heat >= 55 || s.expansion.manhunt.publicWanted >= 55) && FU.safehouseTier(prop) < 3) return 'Too many eyes on the streets right now.';
    const b = DATA.BUILDING_BY_ID[prop.buildingId]; if (!b) return 'That place is gone.';
    const spot = this.cityWorld.data.nav.nearestFree(b.x, b.z + b.d / 2 + 3.4, 10);
    const r = resolveCircle(this.data.colliders, spot[0], spot[1], 0.36);
    this.playerPos.set(r.x, 0, r.z); this.yaw = 0; this.charYaw = 0; this.camReady = false;
    this.advanceTime(25);
    ST.pushLog(s, `Took the quick way to ${prop.name}.`, 'info');
    this.saveAuto();
    return `You reach ${prop.name} in a few minutes.`;
  }

  switchIdentity(index: number): string {
    const s = this.state; const bag = FU.fakeIds(s); const id = bag[index]; if (!id) return 'Those papers are gone.';
    Object.assign(s.identity, id.fields); s.identity.active = true; s.identity.consistency = id.consistency;
    s.expansion.identityNet.risk = id.risk; s.expansion.identityNet.boughtPackage = id.pkg;
    s.identity.claimsHistory.unshift({ field: 'Identity', oldValue: 'Earlier papers', newValue: id.name, day: s.time.day });
    ST.pushLog(s, `Now using the papers for ${id.name}.`, 'info'); this.saveAuto();
    return `You take out the papers for ${id.name}.`;
  }

  burnIdentity(index: number): string {
    const s = this.state; const bag = FU.fakeIds(s); const id = bag[index]; if (!id) return 'Those papers are gone.';
    bag.splice(index, 1); s.flags.fakeIds = bag;
    const active = s.identity.active && s.identity.firstName === id.fields.firstName && s.identity.lastName === id.fields.lastName;
    if (active) {
      s.identity.active = false; s.identity.firstName = ''; s.identity.lastName = ''; s.identity.dob = ''; s.identity.hometown = ''; s.identity.occupation = ''; s.identity.backstory = '';
      ST.pushLog(s, `Burned the papers for ${id.name}. That name is gone.`, 'crime'); this.saveAuto();
      return `You burn the papers for ${id.name}. You have no name now.`;
    }
    ST.pushLog(s, `Burned the papers for ${id.name}.`, 'crime'); this.saveAuto();
    return `You burn the papers for ${id.name}.`;
  }

  // ── Leftover follow-up pack: patrol timetable, night shops, black market, safehouse, chase, challenge board ──
  /** Every prison guard with their shift, current route and next stop, for the prison map and its timetable. */
  patrolTimetable(): FU.PatrolRow[] {
    const guards = this.prisonNpcs.filter((rt) => rt.def.isGuard).map((rt) => ({
      id: rt.def.id, name: rt.def.name, role: rt.def.role, schedule: rt.def.schedule, route: rt.def.guardRoute ?? [], goalIdx: rt.goalIdx,
    }));
    return FU.patrolRows(this.state.time.minutes, guards, DATA.PRISON_WAYPOINTS);
  }

  /** The property the player is standing in, if it is their own home. */
  private currentHomeProp(): PropertyState | undefined {
    if (this.worldMode !== 'interior' || !this.interior) return undefined;
    return this.state.properties.find((p) => p.buildingId === this.interior!.buildingId);
  }

  /** Safehouse upgrade panel, opened at the marked spot in a home the player owns or rents. */
  private openSafehousePanel(bId: string): void {
    const s = this.state; const prop = s.properties.find((p) => p.buildingId === bId);
    if (!prop) { this.ui.toast('This is not your home. You need a key of your own first.', 'info'); return; }
    const tier = FU.safehouseTier(prop); const next = FU.nextSafehouseTier(prop);
    const rows = FU.SAFEHOUSE_TIERS.map((d) => `<div class="kv"><span class="k">${d.tier <= tier ? '✓' : '•'} Tier ${d.tier} — ${this.escapeHtml(d.name)} · $${d.price.toLocaleString('en-US')}</span><span class="v">${this.escapeHtml(d.effect)}</span></div>`).join('');
    const html = `<p>${this.escapeHtml(prop.name)} is yours. A better safehouse protects your rest, your name and your way out of a police chase.</p><div class="card"><h4>Safehouse level ${tier} of 3</h4>${rows}</div>`;
    const choices: DialogueChoice[] = [];
    if (next) {
      choices.push({ label: `Buy ${next.name} — $${next.price.toLocaleString('en-US')}`, desc: next.effect, primary: true, disabled: !this.canAfford(next.price), action: () => {
        if (!this.spend(next.price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
        prop.safeLevel = next.tier;
        ST.pushLog(s, `Safehouse upgraded: ${prop.name} is now level ${next.tier} (${next.name}).`, 'money');
        this.ui.toast(`${next.name} — done.`, 'good'); SFX.sfxConfirm(); this.saveAuto();
        this.openSafehousePanel(bId);
      } });
    }
    choices.push({ label: next ? 'Not now' : 'Close', action: () => this.ui.closeModal() });
    this.ui.openChoiceModal({
      kicker: 'Safehouse', title: next ? `Upgrade — ${next.name}` : `${prop.name} — fully upgraded`, html, choices, wide: true,
    });
  }

  // ── Home build menu (the computer in the house) ──────────────────────
  private static cssHex(n: number): string { return '#' + (n & 0xffffff).toString(16).padStart(6, '0'); }

  /** Build menu, opened at the home computer. Nine categories, ten styles each. */
  private openHomeDesign(bId: string): void {
    const s = this.state;
    const prop = s.properties.find((p) => p.buildingId === bId);
    if (!prop) { this.ui.toast('This house is not yours. Buy or rent a home first, then use its computer.', 'info'); return; }
    if (!HD.DESIGN[this.homeDesignCat]) this.homeDesignCat = 'bedroom';
    const cdef = HD.DESIGN[this.homeDesignCat];
    const des = HD.designOf(prop);
    const curIdx = HD.styleIndex(prop, cdef.id);
    const css = Game.cssHex;
    const styles = cdef.styles.map((d, i) => {
      const swatch = cdef.id === 'floor' ? [css(d.a), d.hex ?? css(d.b)]
        : cdef.id === 'garage' ? (d.id === 'base' ? [] : [css(d.a), css(d.c), css(d.b)])
        : [css(d.a), css(d.b), css(d.c)].filter((x) => x !== '#000000');
      return {
        index: i, name: d.name, desc: d.desc, price: d.price, priceLabel: d.price === 0 ? 'Free' : `$${d.price.toLocaleString('en-US')}`,
        value: d.value, standing: d.standing, current: i === curIdx,
        disabled: i === curIdx || (d.price > 0 && !this.canAfford(d.price)), swatch,
        extra: d.w && d.d ? `${d.w} × ${d.d} m · ${d.h} m high` : '',
      };
    });
    const st = HD.standingInfo(s);
    this.ui.openHomeDesign({
      kicker: 'Home design computer', title: prop.name,
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      cat: cdef.id, catName: cdef.name, catBlurb: cdef.blurb,
      cats: HD.DESIGN_CATS.map((c) => ({ id: c.id, name: c.name, where: c.where, picked: des[c.id].name, upgraded: des[c.id].id !== 'base' })),
      styles,
      valueNow: CAR.marketValue(prop, s.seed, s.time.day), worth: HD.homeWorth(prop), designValue: HD.designValue(prop), furnValue: HD.furnitureValue(prop.furniture),
      standing: st,
      faces: HD.PUBLIC_FACES.map((f) => ({ id: f.id, name: f.name, desc: f.desc, active: f.id === st.face })),
      onCat: (cat) => { this.homeDesignCat = cat; this.openHomeDesign(bId); },
      onApply: (index) => this.applyHomeDesign(prop.id, cdef.id, index),
      onFace: (face) => this.setPublicFace(face, bId),
    });
  }

  /** Applies a build-menu style: pay, save the choice, redraw the house inside and out, update value and standing. */
  private applyHomeDesign(propId: string, cat: HD.DesignCat, index: number): void {
    const s = this.state; const prop = s.properties.find((p) => p.id === propId); if (!prop) return;
    const d = HD.pick(cat, index);
    if (HD.styleIndex(prop, cat) === index) return;
    if (d.price > 0 && !this.spend(d.price, true)) { this.ui.toast(`Not enough money. ${d.name} costs $${d.price.toLocaleString('en-US')}.`, 'bad'); return; }
    prop.design = { ...(prop.design ?? {}), [cat]: index };
    SFX.sfxConfirm();
    const catName = HD.DESIGN[cat].name;
    const money = d.price > 0 ? `: -$${d.price.toLocaleString('en-US')}` : '';
    const st = HD.standingInfo(s);
    ST.pushLog(s, `Home design — ${catName}: ${d.name} at ${prop.name}${money}. Home value $${HD.homeWorth(prop).toLocaleString('en-US')}. Standing ${st.score} (${st.label}).`, d.price > 0 ? 'money' : 'info');
    this.ui.toast(`${d.name} is in place at ${prop.name}. Home value $${HD.homeWorth(prop).toLocaleString('en-US')}.`, 'good');
    if (this.worldMode === 'interior' && this.interior?.buildingId === prop.buildingId) this.refreshInterior();
    if (cat === 'exteriorWall' || cat === 'garage') this.syncHomeExteriors();
    AM.markProgress(s.expansion.adaptive, s.time.day, 'property');
    this.openHomeDesign(prop.buildingId);
    this.saveAuto();
  }

  /** How the player wants the town to see them: this decides whether standing cools heat or feeds it. */
  private setPublicFace(face: HD.PublicFace, bId: string): void {
    const s = this.state;
    if (HD.publicFace(s) === face) return;
    s.flags.publicFace = face;
    const f = HD.PUBLIC_FACES.find((x) => x.id === face);
    const info = HD.standingInfo(s);
    ST.pushLog(s, `Public face set to "${f?.name ?? face}". Standing ${info.score} (${info.label}). ${info.heatText}`, 'info');
    this.ui.toast(`Public face: ${f?.name ?? face}. ${info.heatText}`, 'info');
    this.openHomeDesign(bId);
    this.saveAuto();
  }

  /** Rebuilds the street-side extras for every home the player holds, and removes them for homes sold. */
  private syncHomeExteriors(): void {
    const city = this.cityWorld;
    if (!city) return;
    const drop = (id: string): void => {
      const o = this.homeOverlays.get(id); if (!o) return;
      o.group.parent?.remove(o.group); this.disposeGroup(o.group);
      for (const c of o.colliders) { const i = city.data.colliders.indexOf(c); if (i >= 0) city.data.colliders.splice(i, 1); }
      this.homeOverlays.delete(id);
    };
    const wanted = new Map<string, PropertyState>();
    for (const p of this.state.properties) { const b = DATA.BUILDING_BY_ID[p.buildingId]; if (b) wanted.set(b.id, p); }
    for (const id of [...this.homeOverlays.keys()]) if (!wanted.has(id)) drop(id);
    for (const [id, prop] of wanted) {
      const key = JSON.stringify([HD.styleIndex(prop, 'exteriorWall'), HD.styleIndex(prop, 'garage')]);
      const prev = this.homeOverlays.get(id);
      if (prev && (prev.group.userData.hdKey as string) === key) continue;
      drop(id);
      const built = this.buildHomeOverlay(prop);
      if (built) { built.group.userData.hdKey = key; city.data.root.add(built.group); this.homeOverlays.set(id, built); }
    }
  }

  private disposeGroup(g: THREE.Object3D): void {
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  }

  /** Exterior wall style and add-on garage drawn over and beside the home, seen from the street. */
  private buildHomeOverlay(prop: PropertyState): { group: THREE.Group; colliders: Collider[] } | null {
    const b = DATA.BUILDING_BY_ID[prop.buildingId]; if (!b) return null;
    const ext = HD.pick('exteriorWall', HD.styleIndex(prop, 'exteriorWall'));
    const gar = HD.pick('garage', HD.styleIndex(prop, 'garage'));
    const group = new THREE.Group(); group.name = 'homeOverlay:' + b.id;
    const colliders: Collider[] = [];
    const isHouse = b.kind === 'house' || b.zone === 'rural';
    const frontZ = b.z + b.d / 2;
    if (ext.id !== 'base') {
      const wallM = std(ext.a, ext.kind === 'brick' || ext.kind === 'stone' ? 0.95 : 0.88);
      const roofM = std(ext.b, 0.9);
      const trimM = std(ext.c, 0.8);
      if (isHouse) {
        // A cladding shell over the body. Door, windows, shutters, sign and porch all sit in front of it.
        group.add(boxMesh(b.w + 0.12, b.h, b.d + 0.12, b.x, 0.15 + b.h / 2, b.z, wallM, true, true));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) group.add(boxMesh(0.22, b.h, 0.22, b.x + sx * (b.w / 2 + 0.05), 0.15 + b.h / 2, b.z + sz * (b.d / 2 + 0.05), trimM, false));
        group.add(boxMesh(b.w + 0.34, 0.16, b.d + 0.34, b.x, 0.15 + b.h - 0.06, b.z, trimM, false));
        if (ext.kind === 'siding') for (const yy of [0.34, 0.7, 1.06, 1.42, 1.78]) group.add(boxMesh(b.w + 0.14, 0.035, 0.04, b.x, 0.15 + yy, frontZ + 0.075, std(new THREE.Color(ext.a).multiplyScalar(0.76).getHex(), 0.9), false));
        const roofH = 2.5;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), roofM);
        roof.rotation.y = Math.PI / 4; roof.scale.set(b.w * 0.8, roofH + 0.12, b.d * 0.8); roof.position.set(b.x, 0.15 + b.h + roofH / 2 - 0.02, b.z); roof.castShadow = true; group.add(roof);
        group.add(boxMesh(0.78, 1.84, 0.78, b.x + b.w * 0.26, 0.15 + b.h + 1.3, b.z - b.d * 0.16, trimM, true));
        group.add(boxMesh(0.9, 0.14, 0.9, b.x + b.w * 0.26, 0.15 + b.h + 2.25, b.z - b.d * 0.16, std(0x3a3330, 0.9), false));
      } else {
        // Apartments: a base band, a cornice band and a roof trim in the chosen colours.
        group.add(boxMesh(b.w + 0.16, 1.1, b.d + 0.16, b.x, 0.15 + 0.55, b.z, wallM, false));
        group.add(boxMesh(b.w + 0.34, 0.32, b.d + 0.34, b.x, 0.15 + b.h - 0.16, b.z, trimM, false));
        group.add(boxMesh(b.w + 0.5, 0.3, b.d + 0.5, b.x, 0.15 + b.h + 0.32, b.z, roofM, true, true));
      }
    }
    if (gar.id !== 'base' && gar.w && gar.d && gar.h) {
      // Built on the yard, on the side of the house that faces the middle of the block.
      const blockX = DATA.BLOCK_X.reduce((best, bx) => (Math.abs(bx - b.x) < Math.abs(best - b.x) ? bx : best), DATA.BLOCK_X[0]);
      const side = b.x < blockX ? 1 : -1;
      const gw = gar.w, gd = gar.d, gh = gar.h;
      const gx = b.x + side * 6.9, gz = frontZ + 1.5 + gd / 2;
      const gW = std(gar.a, 0.88);
      const gDoor = std(gar.b || 0xe8e2d6, 0.7, 0.1);
      const gDoorLine = std(new THREE.Color(gar.b || 0xe8e2d6).multiplyScalar(0.78).getHex(), 0.8);
      const gR = std(gar.c, 0.9);
      const gGlass = std(0x9bb4c0, 0.1, 0.4, null, { transparent: true, opacity: 0.42 });
      const gWin = std(0x9fc3dd, 0.2, 0.2, null, { emissive: 0x35566b, emissiveIntensity: 0.35 });
      group.add(boxMesh(gw + 0.6, 0.08, gd + 0.5, gx, 0.04, gz, std(0x9a9892, 0.95), false));
      if (gar.kind === 'carport' || gar.kind === 'court') {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) group.add(boxMesh(0.24, gh, 0.24, gx + sx * (gw / 2 - 0.22), gh / 2 + 0.04, gz + sz * (gd / 2 - 0.22), gW, true));
        const posts = gar.kind === 'court' ? [-0.37, 0.37] : [];
        for (const px of posts) group.add(boxMesh(0.28, gh, 0.28, gx + px * gw, gh / 2 + 0.04, gz + gd / 2 - 0.22, gW, true));
        group.add(boxMesh(gw + 0.5, 0.26, gd + 0.5, gx, gh + 0.17, gz, gR, true, true));
        group.add(boxMesh(gw + 0.58, 0.13, gd + 0.58, gx, gh + 0.0, gz, gW, false));
      } else if (gar.kind === 'store') {
        const storeD = gd * 0.42;
        const bayX = gx - gw * 0.2, bayW = gw * 0.62;
        for (const sx of [-1, 1]) group.add(boxMesh(0.22, gh, 0.22, bayX + sx * (bayW / 2 - 0.14), gh / 2 + 0.04, gz + gd / 2 - 0.22, gW, true));
        group.add(boxMesh(gw + 0.3, 0.24, gd + 0.3, gx, gh + 0.17, gz, gR, true, true));
        group.add(boxMesh(gw, gh - 0.1, storeD, gx, (gh - 0.1) / 2 + 0.04, gz - gd / 2 + storeD / 2, gW, true, true));
        group.add(boxMesh(0.92, 2.0, 0.08, gx, 1.04, gz - gd / 2 + storeD + 0.03, gDoor, false));
        group.add(boxMesh(0.08, 0.08, 0.08, gx + 0.32, 1.05, gz - gd / 2 + storeD + 0.1, std(0xc9aa5a, 0.3, 0.75), false));
      } else if (gar.kind === 'glass') {
        for (const sx of [-1, 1]) group.add(boxMesh(0.24, gh, gd, gx + sx * (gw / 2 - 0.12), gh / 2 + 0.04, gz, gW, true));
        group.add(boxMesh(gw, gh, 0.24, gx, gh / 2 + 0.04, gz - gd / 2 + 0.12, gW, true));
        group.add(boxMesh(gw - 0.4, gh - 0.3, 0.06, gx, gh / 2 + 0.1, gz + gd / 2 - 0.06, gGlass, false));
        for (let i = -2; i <= 2; i++) group.add(boxMesh(0.07, gh, 0.09, gx + i * (gw - 0.5) / 4.4, gh / 2 + 0.06, gz + gd / 2 - 0.03, gW, false));
        group.add(boxMesh(gw + 0.4, 0.24, gd + 0.4, gx, gh + 0.16, gz, gR, true, true));
      } else {
        group.add(boxMesh(gw, gh - 0.1, gd, gx, (gh - 0.1) / 2 + 0.04, gz, gW, true, true));
        group.add(boxMesh(gw + 0.36, 0.26, gd + 0.36, gx, gh + 0.15, gz, gR, true, true));
        group.add(boxMesh(gw + 0.44, 0.13, gd + 0.44, gx, gh + 0.0, gz, gW, false));
        const bays = gar.kind === 'double' ? 2 : 1;
        const doorH = Math.min(2.3, gh - 0.5);
        for (let i = 0; i < bays; i++) {
          const dw = bays === 2 ? gw / 2 - 0.55 : gw - 1.0;
          const dxp = gx + (bays === 2 ? (i === 0 ? -gw / 4 : gw / 4) : 0);
          group.add(boxMesh(dw, doorH, 0.1, dxp, doorH / 2 + 0.04, gz + gd / 2 + 0.02, gDoor, false));
          for (let k = 1; k < 5; k++) group.add(boxMesh(dw - 0.1, 0.035, 0.04, dxp, 0.04 + k * (doorH / 5), gz + gd / 2 + 0.08, gDoorLine, false));
          group.add(boxMesh(dw + 0.18, 0.13, 0.12, dxp, doorH + 0.1, gz + gd / 2 + 0.05, gW, false));
        }
        if (gar.kind === 'workshop') {
          group.add(boxMesh(gw - 0.9, 0.5, 0.06, gx, gh - 0.52, gz + gd / 2 + 0.02, gWin, false));
          for (const i of [-2, -1, 0, 1, 2]) group.add(boxMesh(0.06, 0.5, 0.07, gx + i * (gw - 1.0) / 4.4, gh - 0.52, gz + gd / 2 + 0.04, gW, false));
        }
        if (gar.kind === 'coach') {
          group.add(boxMesh(gw - 0.7, 0.95, 0.06, gx, gh - 0.75, gz + gd / 2 + 0.02, std(0x2a333c, 0.3, 0.35), false));
          group.add(boxMesh(0.07, 0.95, 0.08, gx, gh - 0.75, gz + gd / 2 + 0.05, std(0xd8d2c4, 0.8), false));
          group.add(boxMesh(gw - 0.7, 0.07, 0.08, gx, gh - 0.75, gz + gd / 2 + 0.05, std(0xd8d2c4, 0.8), false));
          group.add(boxMesh(1.0, 0.62, 0.08, gx, 2.0, gz + gd / 2 + 0.02, std(0x2a333c, 0.3, 0.35), false));
        }
      }
      const gc = addCollider(colliders, gx - gw / 2 - 0.05, gx + gw / 2 + 0.05, gz - gd / 2 - 0.05, gz + gd / 2 + 0.05, { tag: 'homeGarage:' + b.id, nav: false });
      this.cityWorld.data.colliders.push(gc);
    }
    if (!group.children.length) return null;
    return { group, colliders };
  }

  /** A night-only hatch (pharmacy window, pawn slot). Shut in the daytime. */
  private openNightShop(id: string): void {
    const s = this.state; const def = FU.NIGHT_SHOPS.find((d) => d.id === id); if (!def) return;
    if (!FU.nightShopOpen(def, s.time.minutes)) { this.ui.toast(FU.nightShopClosedText(def, s.time.minutes), 'info'); return; }
    const stock = FU.NIGHT_SHOP_STOCK[id] ?? [];
    const items: ShopItemVM[] = [];
    for (const row of stock) {
      const d = DATA.ITEM_DEFS[row.itemId]; if (!d) continue;
      items.push({ id: 'buy:' + row.itemId, name: d.name, desc: d.desc, price: row.price, glyph: d.name[0], buyLabel: 'Buy', disabled: s.player.cash < row.price });
    }
    if (id === 'pawn_night') {
      const hasCigs = ST.countItem(s.player.inventory, 'cigarettes'); const hasPhone = ST.countItem(s.player.inventory, 'phone');
      if (hasCigs > 0) items.push({ id: 'sell:cigarettes', name: 'Sell cigarettes', desc: 'Cash through the slot. No questions.', price: 0, priceLabel: '+$18', buyLabel: `Sell (${hasCigs})`, glyph: 'S' });
      if (hasPhone > 0) items.push({ id: 'sell:phone', name: 'Sell burner phone', desc: 'Cash through the slot. No questions.', price: 0, priceLabel: '+$95', buyLabel: `Sell (${hasPhone})`, glyph: 'S' });
    }
    this.ui.openShop({
      kicker: def.kicker, title: def.name, desc: def.blurb,
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`, items,
      footnote: `Open ${FU.clockWindowText(def.from, def.to)} only. It is ${ST.formatTime(s.time.minutes)} now and the hatch is ${FU.nightShopStatus(def, s.time.minutes)}.`,
      onBuy: (buyId) => {
        if (buyId.startsWith('buy:')) {
          const iid = buyId.slice(4); const row = stock.find((x) => x.itemId === iid); const d = DATA.ITEM_DEFS[iid]; if (!row || !d) return;
          if (!this.spend(row.price, true)) { this.ui.toast('Not enough money.', 'bad'); return; }
          ST.addItem(s.player.inventory, iid, 1); this.advanceTime(2);
          ST.pushLog(s, `Bought ${d.name} at ${def.name}: -$${row.price}.`, 'money'); this.ui.toast(`${d.name} — in the bag.`, 'good'); SFX.sfxConfirm();
        } else if (buyId === 'sell:cigarettes' && ST.removeItem(s.player.inventory, 'cigarettes', 1)) {
          s.player.cash += 18; ST.pushLog(s, 'Sold a pack of cigarettes at the night slot: +$18.', 'money'); this.ui.toast('Sold. $18 through the slot.', 'money'); SFX.sfxConfirm();
        } else if (buyId === 'sell:phone' && ST.removeItem(s.player.inventory, 'phone', 1)) {
          s.player.cash += 95; ST.pushLog(s, 'Sold a burner phone at the night slot: +$95.', 'money'); this.ui.toast('$95 through the slot.', 'money'); SFX.sfxConfirm();
        }
        this.openNightShop(id);
      },
    });
  }

  /** The moving black market: open 21:00–04:00, a different spot each night, cash only. */
  private openBlackMarket(): void {
    const s = this.state; if (!FU.blackMarketOpen(s.time.minutes)) { this.ui.toast(FU.blackMarketClosedText(s.time.minutes), 'info'); return; }
    const night = FU.blackMarketNight(s.time.day, s.time.minutes);
    const spot = FU.BLACK_MARKET_SPOTS[FU.blackMarketSpotIndex(s.seed, night, FU.BLACK_MARKET_SPOTS.length)];
    const deal = FU.blackMarketDeal(s.seed, night); const dealDef = DATA.ITEM_DEFS[deal];
    const items: ShopItemVM[] = [];
    for (const row of FU.blackMarketStock()) {
      const d = DATA.ITEM_DEFS[row.itemId]; if (!d) continue;
      const price = FU.blackMarketPrice(row.price, row.itemId, deal);
      items.push({ id: 'buy:' + row.itemId, name: d.name, desc: d.desc, meta: row.itemId === deal ? 'Deal of the night · 20% off' : undefined, price, glyph: d.name[0], buyLabel: 'Buy', disabled: s.player.cash < price });
    }
    const seen = new Set<string>();
    for (const inv of s.player.inventory) {
      if (seen.has(inv.id) || !FU.MARKET_BUYS.includes(inv.id)) continue; const d = DATA.ITEM_DEFS[inv.id]; if (!d) continue; seen.add(inv.id);
      const price = Math.max(1, Math.round(d.value * FU.MARKET_BUY_RATE));
      items.push({ id: 'sell:' + inv.id, name: d.name, desc: `Sell one to the stall. No name, no receipt.${inv.qty > 1 ? ` You carry ${inv.qty}.` : ''}`, price, glyph: d.name[0], buyLabel: 'Sell' });
    }
    this.ui.openShop({
      kicker: `Night market · ${spot.name}`, title: 'The stall with the lanterns',
      desc: 'A folding table, a string of lanterns and a dealer who is already packing up. The stall stands in a new place every night, and it is gone by four.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)}`, items,
      footnote: `Open 21:00–04:00 · closes in ${FU.blackMarketCountdown(s.time.minutes)} min. Tonight's deal: ${dealDef?.name ?? deal} at 20% off. The stall also buys stolen goods on the spot at ${Math.round(FU.MARKET_BUY_RATE * 100)}% of their value. Tomorrow it moves.`,
      onBuy: (id) => {
        if (id.startsWith('buy:')) {
          const iid = id.slice(4); const row = FU.blackMarketStock().find((x) => x.itemId === iid); const d = DATA.ITEM_DEFS[iid]; if (!row || !d) return;
          const price = FU.blackMarketPrice(row.price, iid, deal);
          if (s.player.cash < price) { this.ui.toast('Not enough cash.', 'bad'); return; }
          s.player.cash -= price; ST.addItem(s.player.inventory, iid, 1); this.advanceTime(3);
          ST.pushLog(s, `Bought ${d.name} at the night market: -$${price}.`, 'crime'); this.ui.toast(`${d.name} — in the bag.`, 'good'); SFX.sfxConfirm();
        } else if (id.startsWith('sell:')) {
          const iid = id.slice(5); const d = DATA.ITEM_DEFS[iid]; if (!d) return;
          if (!ST.removeItem(s.player.inventory, iid, 1)) return;
          const price = Math.max(1, Math.round(d.value * FU.MARKET_BUY_RATE)); s.player.cash += price; this.advanceTime(2);
          ST.pushLog(s, `Sold ${d.name} at the night market: +$${price}.`, 'money'); this.ui.toast(`The dealer counts out $${price}.`, 'money'); SFX.sfxConfirm();
        }
        this.openBlackMarket();
      },
    });
  }

  /** Build the night hatches and the market stall once. Positions and visibility follow the clock in updateNightSpots. */
  private buildNightProps(): void {
    const root = this.cityWorld.data.root; const nav = this.cityWorld.data.nav; const list = this.cityWorld.data.interactables;
    for (const def of FU.NIGHT_SHOPS) {
      const b = DATA.BUILDING_BY_ID[def.buildingId]; if (!b) continue;
      const free = nav.nearestFree(b.x + def.side * (b.w / 2 + 1.5), b.z + b.d * 0.22, 7);
      const g = new THREE.Group(); g.name = 'night_hatch_' + def.id;
      const glow = new THREE.MeshStandardMaterial({ color: 0xffcf7a, emissive: 0xffb347, emissiveIntensity: 1.2, roughness: 0.6 });
      g.add(boxMesh(0.2, 1.15, 1.25, 0, 0.72, 0, std(0x3a332b, 0.8), false, false));
      g.add(boxMesh(0.24, 0.5, 0.8, 0.06, 1.25, 0, glow, false, false));
      g.position.set(free[0], 0, free[1]); g.rotation.y = def.side > 0 ? -Math.PI / 2 : Math.PI / 2; g.visible = false;
      root.add(g); this.nightShops.push({ def, group: g });
      list.push({ id: 'night_shop:' + def.id, label: `${def.name} — ${def.kicker}`, pos: new THREE.Vector3(free[0], 1.1, free[1]), radius: 2.3, active: () => FU.nightShopOpen(def, this.state.time.minutes), action: () => this.openNightShop(def.id) });
    }
    const g = new THREE.Group(); g.name = 'black_market';
    const wood = std(0x4c3d2c, 0.9); const cloth = std(0x2f3b46, 0.85);
    g.add(boxMesh(2.6, 0.08, 1.1, 0, 0.85, 0, wood, false, false));
    g.add(boxMesh(0.12, 0.85, 0.12, -1.15, 0.42, 0, wood, false, false)); g.add(boxMesh(0.12, 0.85, 0.12, 1.15, 0.42, 0, wood, false, false));
    g.add(boxMesh(0.08, 2.1, 0.08, -1.2, 1.05, 0.55, wood, false, false)); g.add(boxMesh(0.08, 2.1, 0.08, 1.2, 1.05, 0.55, wood, false, false));
    g.add(boxMesh(2.9, 0.06, 1.5, 0, 2.12, 0.1, cloth, false, false));
    g.add(boxMesh(0.5, 0.34, 0.42, -0.7, 1.06, -0.1, std(0x5b4a37, 0.9), false, false));
    g.add(boxMesh(0.44, 0.28, 0.36, 0.65, 1.03, 0.05, std(0x4f4233, 0.9), false, false));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0xffb347, emissiveIntensity: 2.2, roughness: 0.5 }));
    lamp.position.set(0, 1.95, 0.55); g.add(lamp);
    g.visible = false; root.add(g);
    this.market = { group: g, interact: { id: 'black_market', label: 'Visit the night market', pos: new THREE.Vector3(0, 1.1, 0), radius: 2.6, active: () => FU.blackMarketOpen(this.state.time.minutes), action: () => this.openBlackMarket() } };
    list.push(this.market.interact);
  }

  /** Show the night hatches while they are open, and put the market stall on the night's spot. */
  private updateNightSpots(): void {
    const s = this.state; const minutes = s.time.minutes; const open = FU.blackMarketOpen(minutes);
    for (const ns of this.nightShops) ns.group.visible = FU.nightShopOpen(ns.def, minutes);
    const night = FU.blackMarketNight(s.time.day, minutes);
    const key = `${night}:${open ? 'open' : 'shut'}`;
    if (key === this.marketKey) return; this.marketKey = key;
    const m = this.market; if (!m) return;
    if (!open) { m.group.visible = false; return; }
    const spot = FU.BLACK_MARKET_SPOTS[FU.blackMarketSpotIndex(s.seed, night, FU.BLACK_MARKET_SPOTS.length)];
    const b = DATA.BUILDING_BY_ID[spot.buildingId]; if (!b) { m.group.visible = false; return; }
    const free = this.cityWorld.data.nav.nearestFree(b.x + spot.side * (b.w / 2 + 2.4), b.z + b.d * 0.2, 9);
    m.group.position.set(free[0], 0, free[1]); m.group.rotation.y = spot.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    m.group.visible = true; m.interact.pos.set(free[0], 1.1, free[1]);
  }

  /** A patrol car starts a chase when the city is hot enough and the player is out on the street. */
  private startChase(): void {
    const s = this.state; if (this.chase || this.isInvisible()) return;
    const nav = this.cityWorld.data.nav; const root = this.cityWorld.data.root;
    const pp = this.playerCityPos();
    let sx = 0, sz = 0, bestD = 0;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2; const d = 24 + Math.random() * 10;
      let x = pp.x + Math.cos(a) * d, z = pp.z + Math.sin(a) * d;
      if (!nav.inBounds(x, z) || nav.isBlocked(x, z)) continue;
      const free = nav.nearestFree(x, z, 8); x = free[0]; z = free[1];
      const dd = Math.hypot(x - pp.x, z - pp.z);
      if (dd <= 46 && dd > bestD) { bestD = dd; sx = x; sz = z; }
    }
    if (bestD < 12) return; // no open street close enough for a car right now
    const mesh = createVehicleMesh('sedan', '#1d2a44');
    const g = new THREE.Group(); g.name = 'chase_car';
    g.add(mesh.group);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 2.2, roughness: 0.4 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3a7bff, emissive: 0x3a7bff, emissiveIntensity: 2.2, roughness: 0.4 });
    g.add(boxMesh(0.52, 0.13, 0.26, -0.32, 1.5, 0.15, redMat, false, false));
    g.add(boxMesh(0.52, 0.13, 0.26, 0.32, 1.5, 0.15, blueMat, false, false));
    const yaw = Math.atan2(pp.x - sx, pp.z - sz);
    g.position.set(sx, 0, sz); g.rotation.y = yaw; root.add(g);
    this.chase = { mesh, group: g, x: sx, z: sz, yaw, speed: 0, hiddenT: 0, caughtT: 0, stuckT: 0, lightT: 0, redMat, blueMat };
    this.ui.toast('A patrol car swings out behind you. Move, or get out of sight.', 'bad');
    SFX.sfxSiren();
    ST.pushLog(s, 'A police patrol car started a chase.', 'crime');
  }

  /** Follow the player with the patrol car; end the chase on distance, cover or a catch. */
  private updateChase(dt: number): void {
    const s = this.state; const abs = ST.absMinute(s);
    if (this.worldMode !== 'city' || !s.player.escaped || s.player.inPrison) { if (this.chase) this.endChase('out'); return; }
    if (this.isInvisible()) { if (this.chase) this.endChase('lost', 'You vanish from sight. The patrol car slows, turns, and is gone.'); return; }
    if (this.cinematic || this.search) return;
    if (!this.chase) {
      if (abs < this.nextChaseAt || this.ui.isModalOpen()) return;
      const risk = FU.chaseRisk(s, !!this.driving);
      if (risk >= FU.CHASE_MIN_RISK && Math.random() < dt * 0.02 * risk) this.startChase();
      return;
    }
    const c = this.chase; const pp = this.playerCityPos(); const px = pp.x, pz = pp.z;
    const cols = this.cityWorld.data.colliders; const nav = this.cityWorld.data.nav;
    const dx = px - c.x, dz = pz - c.z; const dist = Math.hypot(dx, dz);
    c.lightT += dt;
    const flash = Math.sin(c.lightT * 14) > 0;
    c.redMat.emissiveIntensity = flash ? 2.6 : 0.35; c.blueMat.emissiveIntensity = flash ? 0.35 : 2.6;
    if (dist > 0.6) c.yaw = angleLerp(c.yaw, Math.atan2(dx, dz), Math.min(1, dt * 2.8));
    const want = dist > 20 ? 15 : dist > 9 ? 11 : 6.5;
    c.speed += (want - c.speed) * Math.min(1, dt * 1.6);
    const [fx, fz] = fwd(c.yaw);
    const nx = c.x + fx * c.speed * dt, nz = c.z + fz * c.speed * dt;
    const blocked = (x: number, z: number): boolean => !nav.inBounds(x, z) || !!collides(cols, x, z, 1.05, true);
    if (!blocked(nx, nz)) { c.x = nx; c.z = nz; c.stuckT = 0; }
    else if (!blocked(nx, c.z)) { c.x = nx; c.stuckT += dt * 0.5; }
    else if (!blocked(c.x, nz)) { c.z = nz; c.stuckT += dt * 0.5; }
    else { c.stuckT += dt; c.speed *= 0.4; }
    if (c.stuckT > 2.2) {
      c.stuckT = 0;
      // Stuck on a wall or a fence: the officers come round on foot. Put the car on open ground near the player.
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2; const d = i < 9 ? 6.5 + Math.random() * 3.5 : 16 + Math.random() * 10;
        const tx = px + Math.cos(a) * d, tz = pz + Math.sin(a) * d;
        if (!nav.inBounds(tx, tz) || nav.isBlocked(tx, tz)) continue;
        const free = nav.nearestFree(tx, tz, 5); c.x = free[0]; c.z = free[1]; c.yaw = Math.atan2(px - c.x, pz - c.z); c.speed = 5; break;
      }
    }
    c.group.position.set(c.x, 0, c.z); c.group.rotation.y = c.yaw;
    for (const w of c.mesh.wheels) w.rotation.x -= c.speed * dt * 1.4;
    // Getting away: break line of sight at a distance, crouch out of view, or get far enough ahead.
    const los = raycast2D(cols, c.x, c.z, px, pz, 0.05) >= 0.999;
    const hidden = dist > 72 || (!los && dist > (this.crouching ? 8 : 20));
    if (hidden) { c.hiddenT += dt; c.caughtT = 0; }
    else { c.hiddenT = Math.max(0, c.hiddenT - dt * 2); c.caughtT = dist < 8 ? c.caughtT + dt : 0; }
    if (c.hiddenT > 3.5) { this.endChase('lost'); return; }
    if (c.caughtT > 1.1) { this.chaseCaught(); return; }
  }

  private endChase(kind: 'lost' | 'caught' | 'interior' | 'bolthole' | 'out', text?: string): void {
    const c = this.chase; if (!c) return;
    c.group.removeFromParent(); this.chase = null;
    const s = this.state; const abs = ST.absMinute(s);
    this.nextChaseAt = abs + (kind === 'caught' ? 240 : kind === 'out' ? 30 : 150);
    if (kind === 'out') return;
    const msg = text ?? (kind === 'lost' ? 'You are out of sight. The patrol car slows, turns, and is gone.' : '');
    if (msg) { this.ui.toast(msg, kind === 'lost' || kind === 'bolthole' ? 'good' : 'info'); ST.pushLog(s, msg, 'info'); }
    this.saveAuto();
  }

  private chaseCaught(): void {
    const s = this.state; const r = s.records; const p = s.player; const abs = ST.absMinute(s);
    this.endChase('caught');
    r.lastEncounter = abs; SFX.sfxStagger(); this.screenAlarm(2);
    if (r.wanted) {
      r.arrests++; s.stats.arrests++;
      ST.pushLog(s, 'Run down by a patrol car during a chase.', 'bad');
      this.openCourt('The patrol car cuts across your path and stops. Two officers are out of it before you can turn. “That is far enough.” They put you against the hood and cuff you.');
      return;
    }
    const open = r.crimes.filter((c) => c.status === 'open').length;
    const fine = Math.min(Math.floor(p.cash), 80 + open * 25);
    p.cash -= fine; r.heat = clamp(r.heat + 8, 0, 100); r.investigation = clamp(r.investigation + 6, 0, 100);
    ST.pushLog(s, `Caught in a police chase. Paid $${fine} on the spot; heat +8.`, 'bad');
    this.ui.openConsequence({
      kicker: 'CAUGHT IN A CHASE', title: 'The patrol car cuts you off',
      html: `<p>The car swings across the road ahead and stops. An officer is at your window before the engine has finished ticking. “You ran. That was a choice.”</p><p>You pay <strong>$${fine}</strong> on the spot and take a caution. It could have been a cell.</p><p><strong>Heat +8 · Investigation +6</strong>. Next time, get out of sight before the car closes.</p>`,
      choices: [{ label: 'Walk away', primary: true, action: () => { this.ui.closeModal(); this.saveAuto(); } }],
    });
    this.saveAuto();
  }

  /** Journal button: put this challenge run's score on the local leaderboard. */
  submitChallenge(): { ok: boolean; msg: string } {
    const s = this.state; const seed = Number(s.flags.challengeSeed ?? 0);
    if (!seed) return { ok: false, msg: 'This is not a challenge run. Start one from the title screen.' };
    const res = FU.submitChallengeScore(s); if (!res) return { ok: false, msg: 'Nothing to record yet.' };
    const info = FU.challengeRunInfo(seed);
    const label = info.kind === 'daily' ? 'Daily' : info.kind === 'weekly' ? 'Weekly' : 'Custom seed';
    const pts = res.entry.score.toLocaleString('en-US');
    const msg = res.best ? `${label} score recorded: ${pts} pts (rank #${res.rank}). New personal best.` : `${label} run scored ${pts} pts (rank #${res.rank}). Your best for this challenge still stands.`;
    ST.pushLog(s, msg, res.best ? 'good' : 'info'); this.saveAuto();
    return { ok: true, msg };
  }

  // ── Add-ons: day summary, crafting bench, hiding spots, police desk, inmate trade, factions ──
  /** Shows the day summary once the night fade and any open modal are finished. */
  checkDaySummary(): void {
    const sum = this.state.flags.pendingSummary as { day: number; notes: { text: string; kind: string }[]; cash: number; bank: number; heat: number } | undefined;
    if (!sum || this.ui.isModalOpen() || this.ui.fadeEl.classList.contains('on')) return;
    delete this.state.flags.pendingSummary;
    const notes = Array.isArray(sum.notes) ? sum.notes : [];
    const lines = notes.map((n) => `<div class="kv"><span class="k">${this.escapeHtml(n.text)}</span><span class="v"></span></div>`).join('');
    const html = `<p><strong>Day ${sum.day}</strong> begins. Here is what changed overnight.</p>
      ${lines ? `<div class="card"><h4>Overnight</h4>${lines}</div>` : '<p class="muted">A quiet night. Nothing changed.</p>'}
      <div class="kv"><span class="k">Cash</span><span class="v">$${Math.round(sum.cash).toLocaleString('en-US')}</span></div>
      <div class="kv"><span class="k">Bank</span><span class="v">$${Math.round(sum.bank).toLocaleString('en-US')}</span></div>
      <div class="kv"><span class="k">Police heat</span><span class="v">${sum.heat}</span></div>
      <div class="kv"><span class="k">Where you wake</span><span class="v">${this.escapeHtml(this.currentLocation())}</span></div>`;
    this.ui.openConsequence({ kicker: 'DAY SUMMARY', title: `Day ${sum.day}`, html, choices: [{ label: 'Start the day', primary: true, action: () => this.ui.closeModal() }], wide: true });
  }

  /** Crafting and tool care. Opened from the pause menu or the B key. */
  openCraftingPanel(feedback = ''): void {
    const s = this.state;
    const rows = CRAFT.recipeRows(s);
    const wear = CRAFT.wearRows(s);
    const choices: DialogueChoice[] = [];
    for (const r of rows) choices.push({
      label: `${r.ok ? 'Craft' : 'Missing parts'}: ${r.name}`,
      desc: `${r.inputs.map((i) => `${i.name} ${i.have}/${i.qty}`).join(' · ')} → ${r.outputName}${r.outputQty > 1 ? ' x' + r.outputQty : ''} (${r.outputSkills.join(', ') || 'tool'}, ${r.outputUses} uses)${r.ok ? '' : ' — ' + r.reason}`,
      disabled: !r.ok,
      action: () => { const res = CRAFT.craftItem(s, r.id); this.ui.toast(res.msg, res.ok ? 'good' : 'bad'); if (res.ok) this.saveAuto(); this.openCraftingPanel(res.msg); },
    });
    for (const w of wear) if (w.canFix) choices.push({
      label: `Fix ${w.name} — $${w.cost}`, desc: `Condition: ${w.text}. Restores it to full.`,
      disabled: !this.canAfford(w.cost),
      action: () => { const res = CRAFT.restoreTool(s, w.itemId, (amount) => this.spend(amount, true)); this.ui.toast(res.msg, res.ok ? 'good' : 'bad'); if (res.ok) this.saveAuto(); this.openCraftingPanel(res.msg); },
    });
    choices.push({ label: 'Close', action: () => this.ui.closeModal() });
    const wearHtml = wear.length
      ? `<div class="card"><h4>Tools in your bag</h4>${wear.map((w) => `<div class="kv"><span class="k">${this.escapeHtml(w.name)}${w.qty > 1 ? ' x' + w.qty : ''}</span><span class="v">${this.escapeHtml(w.text)}</span></div>`).join('')}</div>`
      : '<p class="muted">You carry no tools right now. Search the workshop, the laundry and the dock.</p>';
    const html = `${feedback ? `<p><strong>${this.escapeHtml(feedback)}</strong></p>` : ''}<p>Turn junk into working tools, and fix worn ones before they break in your hands. Every escape step that uses a tool costs one use. When the uses run out, the tool breaks and leaves the bag.</p>${wearHtml}`;
    this.ui.openChoiceModal({ kicker: 'CRAFTING & TOOLS', title: 'Make and mend', html, choices, wide: true });
  }

  /** Hiding spots in the prison: crouch out of sight until you move again. */
  private toggleHideSpot(spotId: string): void {
    if (this.hiddenAt === spotId) { this.hiddenAt = ''; this.ui.toast('You step out of the hiding place.', 'info'); return; }
    this.hiddenAt = spotId; this.crouching = true;
    ST.pushLog(this.state, 'Pulled yourself out of sight in a hiding place.', 'info');
    this.ui.toast('You pull yourself out of sight. Guards cannot see you here. Moving will give you away.', 'good');
  }

  /** Duty desk in the police station: fines, paperwork, lawyers and the patrol roster. */
  private policeDesk(): void {
    const s = this.state; const rec = s.records; const day = s.time.day;
    const open = rec.crimes.filter((c) => c.status === 'open');
    const choices: DialogueChoice[] = [];
    for (const c of open.slice(0, 3)) {
      const fine = ADD.closeFine(c);
      choices.push({ label: `Pay a $${fine} fine — close "${c.label}"`, desc: `The clerk stamps the file and the case is cleared. Evidence ${Math.round(c.evidence * 100)}%.`, disabled: !this.canAfford(fine), action: () => {
        if (!this.spend(fine, true)) return;
        SYS.applyRecordUpdate(s, c.id, 'cleared'); rec.heat = Math.max(0, rec.heat - 6); this.advanceTime(10);
        ST.pushLog(s, `Paid a $${fine} fine at the police desk. Case closed: ${c.label}.`, 'money');
        this.ui.toast(`Fine paid. "${c.label}" is closed.`, 'good'); this.saveAuto(); this.policeDesk();
      } });
    }
    if (s.flags.clerkBribeDay !== day) choices.push({ label: `Slip the clerk $${ADD.CLERK_BRIBE_COST} to lose some paperwork`, desc: `Heat -${ADD.CLERK_BRIBE_HEAT}. Once a day.`, disabled: !this.canAfford(ADD.CLERK_BRIBE_COST), action: () => {
      if (!this.spend(ADD.CLERK_BRIBE_COST, true)) return;
      s.flags.clerkBribeDay = day; rec.heat = Math.max(0, rec.heat - ADD.CLERK_BRIBE_HEAT); rec.investigation = Math.max(0, rec.investigation - 8); this.advanceTime(6);
      const msg = `Paid the desk clerk $${ADD.CLERK_BRIBE_COST}. Some pages are missing from the file. Heat -${ADD.CLERK_BRIBE_HEAT}.`;
      ST.pushLog(s, msg, 'crime'); this.ui.toast(msg, 'good'); this.saveAuto(); this.policeDesk();
    } });
    for (const t of ADD.LAWYER_TIERS) {
      if (rec.lawyer && Number(s.flags.lawyerTier ?? 1) >= t.tier) continue;
      choices.push({ label: `Hire a ${t.name.toLowerCase()} — $${t.fee}`, desc: `${t.blurb} Better court defence (+${Math.round(t.defence * 100)}%).`, disabled: !this.canAfford(t.fee), action: () => {
        if (!this.spend(t.fee, true)) return;
        rec.lawyer = true; s.flags.lawyerTier = t.tier; this.advanceTime(15);
        const msg = `Hired a ${t.name.toLowerCase()} for $${t.fee}. Counsel will fight any charges in court.`;
        ST.pushLog(s, msg, 'money'); this.ui.toast(msg, 'good'); this.saveAuto(); this.policeDesk();
      } });
    }
    choices.push({ label: 'Ask the sergeant to read the duty roster', desc: 'Who is on shift, and where each officer walks.', action: () => this.showPatrolBrief() });
    choices.push({ label: 'Step away from the desk', action: () => this.ui.closeModal() });
    const caseHtml = open.length
      ? `<div class="card"><h4>Open cases</h4>${open.map((c) => `<div class="kv"><span class="k">${this.escapeHtml(c.label)} · day ${c.day}</span><span class="v">evidence ~${Math.round(c.evidence * 100)}% · fine $${ADD.closeFine(c)}</span></div>`).join('')}</div>`
      : '<p class="muted">The clerk checks the file. Nothing is open against your name.</p>';
    const law = rec.lawyer ? `<p>Your lawyer: <strong>${this.escapeHtml(ADD.lawyerName(s))}</strong>.</p>` : '';
    const html = `<p>A sergeant looks up from a stack of forms. A computer hums on the desk, and behind it a door with a small barred window leads to the holding cells.</p>${caseHtml}${law}<p>Heat ${Math.round(rec.heat)} · Investigation ${Math.round(rec.investigation)} · Cash $${Math.round(s.player.cash).toLocaleString('en-US')}.</p>`;
    this.ui.openChoiceModal({ kicker: 'METRO POLICE · DUTY DESK', title: 'The desk sergeant', html, choices, wide: true });
  }

  /** Holding cell in the police station: wait out of sight for a while. */
  private policeHolding(): void {
    const s = this.state;
    this.ui.openChoiceModal({ kicker: 'METRO POLICE · HOLDING CELL', title: 'Behind the bars',
      html: '<p>A narrow cell with a steel bench and a drain in the floor. The bars are cold. Nobody is in a hurry to deal with you.</p><p>Waiting here lets the city forget your face for a while. It costs time.</p>',
      choices: [
        { label: 'Sit on the bench for two hours', desc: 'Pass 2 hours. Stress -8, heat -4.', primary: true, action: () => {
          this.ui.closeModal(); this.advanceTime(120); s.player.needs.stress = clamp(s.player.needs.stress - 8, 0, 100); s.records.heat = Math.max(0, s.records.heat - 4);
          ST.pushLog(s, 'Sat in a police holding cell for two hours. The desk forgot about you.', 'info'); this.ui.toast('Two hours pass. The desk sergeant opens the cell and points at the door.', 'info'); this.saveAuto();
        } },
        { label: 'Step back out to the lobby', action: () => this.ui.closeModal() },
      ] });
  }

  /** Guard roster readout: who is on duty, their shift and next stop. */
  private showPatrolBrief(): void {
    const rows = this.patrolTimetable(); const s = this.state;
    const html = `<p>The duty roster for day ${s.time.day}, ${ST.formatTime(s.time.minutes)}. Coloured routes are on the map (M).</p>${rows.map((g) => `<div class="kv"><span class="k">${this.escapeHtml(g.name)} <span class="muted">· ${this.escapeHtml(g.role)}</span></span><span class="v">${g.onDuty ? `${this.escapeHtml(g.area)} · shift ${this.escapeHtml(g.shiftLabel)} · changes in ${g.untilChange} min` : `Off duty · next shift ${this.escapeHtml(g.shiftLabel)}`}</span></div>`).join('')}`;
    this.ui.openChoiceModal({ kicker: 'DUTY ROSTER', title: 'Who walks where', html, choices: [{ label: 'Hand it back', primary: true, action: () => this.policeDesk() }], wide: true });
  }

  /** Inmate trade: buy what the commissary will not sell, and sell what you carry. */
  private openInmateTrade(npcId: string): void {
    const s = this.state; const inv = s.player.inventory;
    const offers = ADD.inmateOffers(s.seed, s.time.day, npcId);
    const bought = ADD.tradesToday(s, npcId);
    const npc = DATA.NPC_BY_ID[npcId];
    const choices: DialogueChoice[] = [];
    if (bought >= ADD.TRADE_DAILY_LIMIT) choices.push({ label: 'They have nothing more to trade today', disabled: true, action: () => {} });
    else for (const o of offers) choices.push({ label: `Buy ${o.name} — $${o.price}`, disabled: !this.canAfford(o.price), action: () => {
      if (!this.spend(o.price, true)) return;
      ST.addItem(inv, o.itemId, o.qty); ADD.noteTrade(s, npcId); this.saveAuto();
      ST.pushLog(s, `Bought ${o.name} from ${npc?.name ?? 'an inmate'} for $${o.price}.`, 'money');
      this.openInmateTrade(npcId);
    } });
    for (const it of inv.filter((i) => (i.kind === 'contraband' || i.kind === 'food' || i.kind === 'misc') && i.qty > 0).slice(0, 4)) {
      const price = ADD.sellPrice(it);
      choices.push({ label: `Sell ${it.name} — $${price}`, desc: `You have ${it.qty}.`, action: () => {
        if (!ST.removeItem(inv, it.id, 1)) return;
        s.player.cash += price; this.saveAuto();
        ST.pushLog(s, `Sold ${it.name} to ${npc?.name ?? 'an inmate'} for $${price}.`, 'money');
        this.openInmateTrade(npcId);
      } });
    }
    choices.push({ label: 'Done trading', action: () => this.openNpcDialogue(npcId) });
    const html = `<p>${this.escapeHtml(npc?.name ?? 'The inmate')} leans against the wall and looks at your hands, not your face. Trades are cash, one at a time. Two buys per day before word gets round.</p><p class="muted">Bought today: ${bought}/${ADD.TRADE_DAILY_LIMIT}. Cash $${Math.round(s.player.cash).toLocaleString('en-US')}.</p>`;
    this.ui.openChoiceModal({ kicker: 'BLOCK TRADE', title: 'Under the radar', html, choices, wide: true });
  }

  /** Prison factions: join a crew, get a daily gift and a little calm, or walk alone. */
  private openFactions(): void {
    const s = this.state; const cur = ADD.currentFaction(s);
    const choices: DialogueChoice[] = [];
    if (!cur) for (const f of ADD.FACTIONS) choices.push({ label: `Join the ${f.name}`, desc: `${f.blurb} Daily gift and stress -${f.calm} while you run with them.`, action: () => {
      s.flags.faction = f.id; s.expansion.crime.prisonRep = clamp(s.expansion.crime.prisonRep + 4, -100, 100); this.advanceTime(10);
      ST.pushLog(s, `Joined the ${f.name} on the block.`, 'info'); this.ui.toast(`You run with the ${f.name} now.`, 'good'); this.saveAuto(); this.openFactions();
    } });
    else choices.push({ label: `Leave the ${cur.name}`, desc: 'You lose the daily gift and a little standing on the block.', action: () => {
      s.flags.faction = ''; s.expansion.crime.prisonRep = clamp(s.expansion.crime.prisonRep - 2, -100, 100);
      ST.pushLog(s, `Walked away from the ${cur.name}.`, 'info'); this.ui.toast('You are on your own on the block again.', 'info'); this.saveAuto(); this.openFactions();
    } });
    choices.push({ label: 'Say nothing more about it', action: () => this.ui.closeModal() });
    const html = cur
      ? `<p>You run with the <strong>${this.escapeHtml(cur.name)}</strong>. ${this.escapeHtml(cur.blurb)}</p><p>Each morning one of them leaves something for you and keeps the block off your back.</p>`
      : `<p>Three crews run this block. Each one looks after its own and expects the same back.</p>${ADD.FACTIONS.map((f) => `<div class="card"><h4>${this.escapeHtml(f.name)}</h4><p>${this.escapeHtml(f.blurb)}</p><p class="muted">Daily gift and stress -${f.calm}.</p></div>`).join('')}`;
    this.ui.openChoiceModal({ kicker: 'THE BLOCK', title: 'Crews behind the wire', html, choices, wide: true });
  }

  getMapInfo(): MapInfo {
    return { mode: this.worldMode, x: this.playerPos.x, z: this.playerPos.z, yaw: this.yaw, camYaw: this.yaw, interiorBuildingId: this.state.player.interiorBuildingId };
  }

  // @@GAME-END@@
}

// @@GAME-END@@
