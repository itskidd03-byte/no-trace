import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY_BUILDINGS } from './data';
import { hashStr, rngFrom } from './systems';
import { rememberEvidence, rememberLocation, rememberPattern } from './manhuntAi';
import type {
  AdaptiveManhuntState, CameraNetworkState, FootageBrief, FootageGrade, FootageResult, ManhuntLead, ManhuntState,
  OwnedSecurity, PendingFootage, PrisonCameraRun, WeatherKind,
} from './types';

// ── Security camera network ───────────────────────────────────────────────
// Prison cameras watch restricted and escape-related movement. City cameras record visits to
// monitored premises. Recordings are never evaluated at the moment they are made: a pending
// report carries an in-game clock time and is only processed when the clock reaches it, so it
// survives saving, loading and fast-forwarding.

/** Standard delay between a camera recording and the report reaching investigators, in game minutes. */
export const REPORT_DELAY = 30;

export const CAMERA_PRICES = { interior: 180, exterior: 240, storage: 140 } as const;
export const MAX_OWNED_CAMERAS = { interior: 2, exterior: 2 } as const;
export const STORAGE_DAYS = { basic: 7, extended: 30 } as const;

// ── Prison camera definitions ────────────────────────────────────────────
export interface PrisonCameraDef {
  id: string; label: string; area: string; x: number; z: number; yaw: number; range: number; half: number; quality: number;
}

const deg = (d: number): number => (d * Math.PI) / 180;

export const PRISON_CAMERAS: PrisonCameraDef[] = [
  { id: 'p_cellblock_n', label: 'Cell Block A — north walkway', area: 'Cell Block A', x: -12, z: -22, yaw: deg(0), range: 13, half: 0.85, quality: 0.78 },
  { id: 'p_cellblock_s', label: 'Cell Block A — south walkway', area: 'Cell Block A', x: 6, z: -5, yaw: deg(180), range: 13, half: 0.85, quality: 0.78 },
  { id: 'p_hall_cafeteria', label: 'Hallway — cafeteria door', area: 'Hallway', x: 24.5, z: -12, yaw: deg(90), range: 11, half: 0.8, quality: 0.76 },
  { id: 'p_cafeteria', label: 'Cafeteria — serving line', area: 'Cafeteria', x: 30, z: -30, yaw: deg(90), range: 14, half: 0.9, quality: 0.74 },
  { id: 'p_yard_n', label: 'Yard — north wall', area: 'Yard', x: 34, z: 7.5, yaw: deg(0), range: 16, half: 0.9, quality: 0.62 },
  { id: 'p_yard_gate', label: 'Yard — service gate', area: 'Yard', x: 49, z: 24, yaw: deg(25), range: 11, half: 0.9, quality: 0.66 },
  { id: 'p_admin', label: 'Administration — records corridor', area: 'Administration', x: -33, z: -36, yaw: deg(-90), range: 14, half: 0.9, quality: 0.8 },
  { id: 'p_corridor_admin', label: 'Hallway — administration door', area: 'Hallway', x: -26, z: -26, yaw: deg(-90), range: 11, half: 0.85, quality: 0.78 },
  { id: 'p_medical', label: 'Medical wing — corridor', area: 'Medical Wing', x: 3, z: 24, yaw: deg(0), range: 12, half: 0.85, quality: 0.76 },
  { id: 'p_workshop', label: 'Workshop — machine floor', area: 'Workshop', x: 26, z: -35, yaw: deg(90), range: 14, half: 0.9, quality: 0.72 },
  { id: 'p_laundry', label: 'Laundry — folding floor', area: 'Showers & Laundry', x: -34, z: -25, yaw: deg(90), range: 12, half: 0.9, quality: 0.72 },
  { id: 'p_dock', label: 'Loading dock — truck apron', area: 'Loading Dock', x: 45, z: 20, yaw: deg(90), range: 12, half: 0.9, quality: 0.7 },
  { id: 'p_checkpoint', label: 'Security checkpoint — gate', area: 'Checkpoint', x: 45.5, z: -3.5, yaw: deg(90), range: 10, half: 0.9, quality: 0.85 },
  { id: 'p_intake', label: 'Front gate — outside apron', area: 'Checkpoint', x: 50, z: -6.5, yaw: deg(45), range: 14, half: 0.9, quality: 0.78 },
  { id: 'p_perimeter_e', label: 'Perimeter — east wall', area: 'Perimeter', x: 53, z: 40, yaw: deg(-90), range: 16, half: 0.9, quality: 0.6 },
  { id: 'p_perimeter_s', label: 'Perimeter — south wall', area: 'Perimeter', x: 8, z: 47, yaw: deg(180), range: 18, half: 0.95, quality: 0.58 },
  { id: 'p_maintenance', label: 'Maintenance shed — service corridor', area: 'Maintenance', x: -10, z: 30, yaw: deg(0), range: 12, half: 0.9, quality: 0.66 },
  { id: 'p_solitary', label: 'Solitary wing — corridor', area: 'Solitary', x: -40, z: 24, yaw: deg(0), range: 12, half: 0.9, quality: 0.74 },
  { id: 'p_library', label: 'Library — reading room', area: 'Library', x: -6, z: 14, yaw: deg(0), range: 13, half: 0.85, quality: 0.68 },
  { id: 'p_gym', label: 'Gym — court', area: 'Gym', x: -36, z: 16, yaw: deg(-90), range: 14, half: 0.85, quality: 0.62 },
];

export const PRISON_CAMERA_BY_ID: Record<string, PrisonCameraDef> = Object.fromEntries(PRISON_CAMERAS.map((c) => [c.id, c]));

/** True when a point is inside a camera's cone (the caller checks walls separately). */
export function inCameraCone(def: { x: number; z: number; yaw: number; range: number; half: number }, px: number, pz: number): boolean {
  const dx = px - def.x, dz = pz - def.z; const d = Math.hypot(dx, dz);
  if (d > def.range || d < 0.05) return false;
  const fx = Math.sin(def.yaw), fz = Math.cos(def.yaw);
  return (dx * fx + dz * fz) / d >= Math.cos(def.half);
}

// ── City premises and their camera systems ───────────────────────────────
export interface CityCameraDef { id: string; label: string; x: number; z: number; yaw: number; quality: number; }
export interface CityPremiseDef {
  buildingId: string; name: string; kind: string; district: string; monitored: boolean;
  door: { x: number; z: number };
  ext: CityCameraDef;
  int: { id: string; label: string; quality: number } | null;
}

// Footage quality by kind of premises: banks and police stations keep good equipment; warehouses do not.
const QUALITY_BY_KIND: Record<string, number> = {
  police: 0.92, bank: 0.88, gas: 0.82, pawn: 0.8, transit: 0.78, dealership: 0.78, airport: 0.74,
  office: 0.72, business: 0.72, clinic: 0.72, store: 0.68, market: 0.68, pharmacy: 0.68,
  clothing: 0.66, furniture: 0.66, laundromat: 0.66, restaurant: 0.6, bar: 0.6, hotel: 0.62, gym: 0.62,
  garage: 0.6, warehouse: 0.52, factory: 0.5,
};
const RESIDENTIAL_KINDS = new Set(['house', 'apartment']);

function premiseFromBuilding(b: (typeof CITY_BUILDINGS)[number]): CityPremiseDef {
  const monitored = !RESIDENTIAL_KINDS.has(b.kind);
  const frontZ = b.z + b.d / 2;
  const jitter = ((hashStr('cam:' + b.id) % 11) - 5) / 100;
  const quality = Math.max(0.4, Math.min(0.95, Math.round(((QUALITY_BY_KIND[b.kind] ?? 0.6) + jitter) * 100) / 100));
  const ext: CityCameraDef = { id: `city:${b.id}:ext`, label: `${b.name} — entrance camera`, x: b.x + 1.5, z: frontZ + 0.3, yaw: -0.8, quality };
  const int = b.enterable && monitored
    ? { id: `city:${b.id}:int`, label: `${b.name} — counter camera`, quality: Math.min(0.95, Math.round((quality + 0.14) * 100) / 100) }
    : null;
  return { buildingId: b.id, name: b.name, kind: b.kind, district: b.district, monitored, door: { x: b.x, z: frontZ + 1.5 }, ext, int };
}

export const CITY_PREMISES: CityPremiseDef[] = CITY_BUILDINGS.map(premiseFromBuilding);
export const PREMISE_BY_BUILDING: Record<string, CityPremiseDef> = Object.fromEntries(CITY_PREMISES.map((p) => [p.buildingId, p]));
/** Monitored premises only: the ones with an exterior camera watching the door. */
export const MONITORED_PREMISES: CityPremiseDef[] = CITY_PREMISES.filter((p) => p.monitored);

// ── Footage quality and grading ───────────────────────────────────────────
export function gradeFor(quality: number): FootageGrade {
  return quality >= 0.6 ? 'strong' : quality >= 0.42 ? 'confirmed' : quality >= 0.24 ? 'possible' : 'unidentified';
}

export const GRADE_LABEL: Record<FootageGrade, string> = {
  unidentified: 'Unidentified person', possible: 'Possible suspect sighting', confirmed: 'Confirmed visual match', strong: 'Clear visual match',
};

export interface FootageInput {
  cameraId: string; label: string; buildingId: string; kind: 'visit' | 'suspicious';
  quality: number; district: string; distance: number; reach: number; exterior: boolean;
  hour: number; weather: WeatherKind; crouching: boolean; outfit: string;
  policeProgress: number; policeIntel: number; identityActive: boolean;
}

/**
 * Turn one camera recording into a pending report. The report is graded now (quality is fixed by
 * what the camera saw) but it is not delivered to anyone until the game clock reaches processAt.
 */
export function recordFootage(cam: CameraNetworkState, input: FootageInput, abs: number): PendingFootage | null {
  if (cam.pending.length >= 60 || cam.footage.length >= 40) return null;
  const night = input.hour < 6 || input.hour >= 20;
  const envMul = input.weather === 'fog' ? 0.6 : input.weather === 'rain' || input.weather === 'storm' ? 0.82 : night ? 0.8 : 1;
  const distMul = Math.max(0.4, Math.min(1, 1 - (input.distance / Math.max(1, input.reach)) * 0.55));
  const lightMul = input.exterior && night ? 0.85 : 1;
  const faceMul = input.crouching ? 0.72 : 1;
  const outfitMul = input.outfit === 'prison' ? 1.08 : input.outfit === 'guard' ? 0.9 : 1;
  const raw = input.quality * envMul * distMul * lightMul * faceMul * outfitMul;
  // A recording is only useful when there is a case and a suspect profile to compare it with.
  const support = Math.max(0.35, Math.min(1, 0.35 + input.policeProgress / 200 + input.policeIntel / 250 + (input.identityActive ? 0.1 : 0)));
  const effective = Math.max(0, Math.min(1, raw * (0.6 + 0.4 * support) + (input.kind === 'suspicious' ? 0.08 : 0)));
  const factors: string[] = [];
  factors.push(`Camera quality ${Math.round(input.quality * 100)}%`);
  factors.push(night ? 'Night lighting' : 'Daylight');
  if (input.weather !== 'clear') factors.push(input.weather === 'fog' ? 'Fog' : 'Rain');
  factors.push(`Distance ${Math.round(input.distance)} m`);
  if (input.crouching) factors.push('Face part hidden');
  if (input.identityActive) factors.push('New name on record');
  factors.push(`Case evidence ${Math.round(support * 100)}%`);
  const report: PendingFootage = {
    id: `ft${cam.nextId++}`, cameraId: input.cameraId, label: input.label, buildingId: input.buildingId, kind: input.kind,
    recordedAbs: abs, processAt: abs + REPORT_DELAY, quality: Math.round(effective * 100) / 100, district: input.district, factors,
  };
  cam.pending.unshift(report);
  return report;
}

/** Rate limit for recordings from the same camera (a visit is one report, not one per frame). */
export function canRecord(cam: CameraNetworkState, cameraId: string, abs: number, cooldown = 45): boolean {
  return abs - (cam.cooldowns[cameraId] ?? -99999) >= cooldown;
}
export function markRecorded(cam: CameraNetworkState, cameraId: string, abs: number): void {
  cam.cooldowns[cameraId] = abs;
}

export interface FootageNotice { text: string; notify: boolean; }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * Process every pending report whose in-game time has come. Called every frame; it only does work
 * when a report is due. Reports wait in the queue while no police case exists.
 */
export function processPending(cam: CameraNetworkState, m: ManhuntState, am: AdaptiveManhuntState, abs: number, seed: number): FootageNotice[] {
  if (!cam.pending.length || !m.police.opened) return [];
  const due = cam.pending.filter((p) => p.processAt <= abs).sort((a, b) => a.processAt - b.processAt);
  if (!due.length) return [];
  cam.pending = cam.pending.filter((p) => p.processAt > abs);
  cam.lastProcessedAbs = abs;
  const out: FootageNotice[] = [];
  for (const p of due) {
    const grade = gradeFor(p.quality);
    const day = Math.floor(p.recordedAbs / 1440);
    const agency: FootageResult['agency'] = m.fbi.opened && (grade === 'confirmed' || grade === 'strong' || m.status === 'fbi' || m.status === 'national') ? 'fbi' : 'police';
    const ag = m[agency];
    const parts = p.label.split(' — ');
    const place = parts[0]; const camera = parts[1] ?? 'security camera';
    let text = '';
    if (grade === 'unidentified') {
      ag.progress = clamp(ag.progress + 0.2, 0, 100);
      rememberEvidence(am, day, `Unidentified person on ${place} ${camera}. No usable match.`, 3);
      text = `Footage from ${place} shows a person the system cannot identify. It is filed with the case and nothing more.`;
    } else {
      const strength = grade === 'strong' ? 15 : grade === 'confirmed' ? 11 : 6;
      const lead: ManhuntLead = {
        id: `ft_${p.id}`, day, kind: 'sighting', district: p.district, strength,
        text: grade === 'possible' ? `Security footage from ${place} shows a person who may match the notice.` : `Security footage from ${place} gives a ${grade === 'strong' ? 'clear' : 'confirmed'} visual match to the fugitive.`,
      };
      ag.leads.unshift(lead); if (ag.leads.length > 10) ag.leads.length = 10;
      m.watch[p.district] = clamp((m.watch[p.district] ?? 0) + (grade === 'strong' ? 20 : grade === 'confirmed' ? 12 : 5), 0, 100);
      ag.progress = clamp(ag.progress + (grade === 'strong' ? 2.6 : grade === 'confirmed' ? 1.6 : 0.8), 0, 100);
      if (grade !== 'possible') ag.pressure = clamp(ag.pressure + 2, 0, 100);
      rememberLocation(am, day, p.district, grade === 'strong' ? 9 : grade === 'confirmed' ? 7 : 4);
      rememberEvidence(am, day, `${place}: ${camera} — ${GRADE_LABEL[grade].toLowerCase()} (day ${day}).`, grade === 'strong' ? 8 : grade === 'confirmed' ? 6 : 4);
      if (grade === 'strong' && p.kind === 'suspicious') m.identityLink = clamp(m.identityLink + 1, 0, 100);
      // Associate this recording with other camera records from the same district within three days.
      const earlier = cam.footage.filter((f) => f.district === p.district && f.grade !== 'unidentified' && p.recordedAbs - f.recordedAbs <= 3 * 1440).length;
      if (earlier >= 1) {
        rememberPattern(am, day, `Two separate cameras recorded a possible match in ${p.district} within three days.`);
        ag.progress = clamp(ag.progress + 0.8, 0, 100);
        m.watch[p.district] = clamp((m.watch[p.district] ?? 0) + 4, 0, 100);
      }
      if (m.fbi.opened && agency === 'police') {
        const fLead: ManhuntLead = { ...lead, id: lead.id + '_fbi' };
        m.fbi.leads.unshift(fLead); if (m.fbi.leads.length > 10) m.fbi.leads.length = 10;
      }
      if (m.fbi.opened && !m.shared.includes(lead.text)) { m.shared.unshift(lead.text); if (m.shared.length > 8) m.shared.length = 8; }
      text = `${GRADE_LABEL[grade]} from ${place} ${camera} reaches ${agency === 'fbi' ? 'the FBI' : 'Metro Police'}. Watch on ${p.district} rises.`;
    }
    const result: FootageResult = {
      id: p.id, cameraId: p.cameraId, label: p.label, buildingId: p.buildingId, district: p.district, kind: p.kind, day,
      recordedAbs: p.recordedAbs, processedAbs: abs, quality: p.quality, grade, factors: p.factors, agency, notified: true,
      reviewed: false, reviewedBy: '', reviewedAbs: 0,
    };
    cam.footage.unshift(result); if (cam.footage.length > 40) cam.footage.length = 40;
    out.push({ text, notify: grade === 'confirmed' || grade === 'strong' });
  }
  return out;
}

/** Processed footage that investigators have not looked at yet. */
export function unreviewedFootage(cam: CameraNetworkState): FootageBrief[] {
  return cam.footage.filter((f) => !f.reviewed && f.grade !== 'unidentified').slice(0, 6)
    .map((f) => ({ id: f.id, label: f.label, district: f.district, day: f.day, grade: f.grade }));
}

export function reviewFootage(cam: CameraNetworkState, id: string, reviewer: string, abs: number): FootageResult | null {
  const f = cam.footage.find((x) => x.id === id && !x.reviewed);
  if (!f) return null;
  f.reviewed = true; f.reviewedBy = reviewer; f.reviewedAbs = abs;
  return f;
}

// ── State helpers ─────────────────────────────────────────────────────────
export function initCameraNetwork(): CameraNetworkState {
  return { prison: {}, pending: [], footage: [], incidents: [], owned: {}, cooldowns: {}, lastProcessedAbs: 0, nextId: 1 };
}

export function prisonRun(cam: CameraNetworkState, cameraId: string): PrisonCameraRun {
  let run = cam.prison[cameraId];
  if (!run) { run = { status: 'active', detected: 0, lastIncidentDay: 0 }; cam.prison[cameraId] = run; }
  return run;
}

/** Guards repair one damaged camera per day at most, so sabotage buys time rather than lasting forever. */
export function repairPrisonCameras(cam: CameraNetworkState, day: number, seed: number): string | null {
  const r = rngFrom(`${seed}:camfix:${day}`);
  for (const def of PRISON_CAMERAS) {
    const run = cam.prison[def.id];
    if (run && run.status !== 'active' && r() < 0.5) { run.status = 'active'; run.detected = 0; return def.label; }
  }
  return null;
}

export function ownedSecurity(cam: CameraNetworkState, ownerKey: string): OwnedSecurity {
  let sec = cam.owned[ownerKey];
  if (!sec) { sec = { cameras: [], recording: false, storageDays: STORAGE_DAYS.basic, events: [] }; cam.owned[ownerKey] = sec; }
  return sec;
}

// ── Physical camera model (one small mesh, no live rendering) ─────────────
function placed(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0): THREE.BufferGeometry {
  if (rx) geo.rotateX(rx);
  geo.translate(x, y, z);
  return geo;
}

/** Two meshes per camera: the housing (arm, body and lens merged) and the status light. */
export function makeCameraModel(active = true): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.55, metalness: 0.5 });
  const led = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: active ? 2.2 : 0.05, roughness: 0.4 });
  const bodyGeo = mergeGeometries([
    placed(new THREE.BoxGeometry(0.07, 0.07, 0.4), 0, 0.06, -0.22),
    placed(new THREE.BoxGeometry(0.2, 0.16, 0.42), 0, 0.02, 0.1, 0.22),
    placed(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 10), 0, -0.02, 0.33, Math.PI / 2),
  ], false);
  g.add(new THREE.Mesh(bodyGeo!, dark));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), led); dot.position.set(0.075, 0.09, 0.18); g.add(dot);
  g.userData.led = led as THREE.MeshStandardMaterial;
  return g;
}

/** Players can read the summary of their own system without opening the terminal. */
export function ownedSummary(sec: OwnedSecurity | undefined): { cameras: number; active: number; recording: boolean; storage: number; events: number } {
  const cams = sec?.cameras ?? [];
  return { cameras: cams.length, active: cams.filter((c) => c.status === 'active').length, recording: !!sec?.recording, storage: sec?.storageDays ?? STORAGE_DAYS.basic, events: sec?.events.length ?? 0 };
}
