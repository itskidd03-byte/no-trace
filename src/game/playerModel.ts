// Player model and strike fixes, installed once after the game boots (main.ts).
//
// 1. Player reskin: the player uses a real rigged GLB character (the same CC0 people as the NPCs) instead of
//    the built-in shape-built figure. 'prison' maps to the 'inmate' look. If no GLB is loaded, nothing changes.
// 2. Strike animation: the GLB clips have no punch, so during a strike pose the right arm and torso are
//    driven by hand (quick extension, then retract) and the body leans into the blow.
// 3. Strike reach: a strike at a person who is just out of reach but clearly in front steps the player in and lands.
import * as THREE from 'three';
import type { Game } from './game';
import type { Appearance } from './types';
import { createGlbHumanoid } from './glbCharacters';
import { createHumanoidProcedural, type HumanoidRig, type HumanoidStyle } from './humanoid';
import { resolveCircle, raycast2D } from './worldkit';
import { setHeldWeapon } from './weapons';

const GLB_STYLE: Record<string, HumanoidStyle> = { prison: 'inmate' };
function glbStyle(style: string): HumanoidStyle { return (GLB_STYLE[style] ?? style) as HumanoidStyle; }

const STRIKE_POSES = new Set<string>(['jabL', 'cross', 'hook', 'uppercut', 'kick', 'sweep', 'push', 'knee', 'elbow', 'headbutt', 'attack']);
const STRIKE_TIME = 0.36;

const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _qm = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const _ax = new THREE.Vector3();

/** Adds the strike overlay to a GLB rig: a quick arm punch, a kick for the leg moves, and a forward lean. */
function animateStrikes(rig: HumanoidRig): void {
  const origUpdate = rig.update.bind(rig);
  let bones: Record<string, THREE.Bone | null> | null = null;
  let t = 0; let lastPose = ''; let lastHit = -1;
  rig.update = (dt: number, speed: number) => {
    origUpdate(dt, speed);
    if (!bones) {
      const find = (n: string): THREE.Bone | null => (rig.body.getObjectByName(n) as THREE.Bone | undefined) ?? null;
      bones = { armR: find('Braco_D'), foreR: find('Antebraco_D'), armL: find('Braco_E'), foreL: find('Antebraco_E'), legR: find('Coxa_D'), legL: find('Coxa_E'), chest: find('Peito') };
    }
    const pose: string = rig.pose;
    if (pose !== lastPose) { lastPose = pose; t = 0; }
    if (!STRIKE_POSES.has(pose) || speed > 1.4) { t = 0; return; }
    t += dt;
    const p = t / STRIKE_TIME;
    if (p >= 1) return;
    const e = p < 0.45 ? p / 0.45 : 1 - (p - 0.45) / 0.55; // out fast, back slower
    // Turn a bone about an axis of the character's own frame (X = left/right, Y = up, Z = facing), whatever the bone's rest pose is.
    rig.body.getWorldQuaternion(_qm);
    const rot = (b: THREE.Bone | null, axis: THREE.Vector3, angle: number): void => {
      if (!b || !b.parent || Math.abs(angle) < 0.001) return;
      b.parent.getWorldQuaternion(_qp).invert();
      _ax.copy(axis).applyQuaternion(_qm).applyQuaternion(_qp);
      _q.setFromAxisAngle(_ax, angle); b.quaternion.premultiply(_q);
    };
    // The arm hangs down; a negative turn about the body's X axis swings it up and forward.
    if (pose === 'kick' || pose === 'sweep') {
      rot(bones.legR, AX, -1.05 * e); rot(bones.chest, AX, 0.2 * e);
    } else if (pose === 'knee') {
      rot(bones.legR, AX, -0.85 * e); rot(bones.chest, AX, 0.16 * e);
    } else if (pose === 'push') {
      rot(bones.armR, AX, -1.0 * e); rot(bones.armL, AX, -1.0 * e); rot(bones.chest, AX, 0.2 * e);
    } else {
      rot(bones.armR, AX, -1.55 * e); rot(bones.foreR, AX, -0.35 * e);
      rot(bones.armL, AX, -0.35 * e);
      rot(bones.chest, AX, 0.2 * e);
      rot(bones.chest, AY, (pose === 'hook' || pose === 'uppercut' || pose === 'elbow' ? -0.35 : -0.22) * e);
      lastHit = p;
    }
    void lastHit;
  };
}

function makeGlb(app: Appearance, style: string): HumanoidRig | null {
  return createGlbHumanoid(app, glbStyle(style), 3);
}

function swapIn(g: any, old: HumanoidRig, rig: HumanoidRig): void {
  rig.group.position.copy(old.group.position); rig.group.rotation.copy(old.group.rotation); rig.group.visible = old.group.visible;
  rig.setPose(old.pose);
  g.engine.scene.add(rig.group);
  old.group.removeFromParent();
  old.dispose();
  g.playerRig = rig;
  if (g.heldWeaponId) setHeldWeapon(rig, g.heldWeaponId);
}

/** Wraps setOutfit on a GLB player rig so a new outfit builds the matching GLB person (or the built-in rig when none fits). */
function fitRig(g: any, rig: HumanoidRig, style: string): HumanoidRig {
  let cur = glbStyle(style);
  animateStrikes(rig);
  rig.setOutfit = (newStyle: HumanoidStyle, newSeed?: number): void => {
    if (g.playerRig !== rig) { rig.style = newStyle; void newSeed; return; }
    const want = glbStyle(newStyle);
    if (want === cur) { rig.style = newStyle; return; }
    const app = g.state.player.appearance as Appearance;
    const glb = makeGlb(app, newStyle);
    if (glb) { cur = want; swapIn(g, rig, fitRig(g, glb, newStyle)); }
    else { swapIn(g, rig, createHumanoidProcedural(app, newStyle, 3)); }
  };
  return rig;
}

/** Steps the player in toward a person just out of reach so the blow lands, and makes the swing face them. */
function patchStrikeReach(g: any): void {
  const orig = g.findStrikeTarget.bind(g);
  g.findStrikeTarget = (reach: number, ranged: boolean): any => {
    const hit = orig(reach, ranged);
    if (hit || ranged) return hit;
    const far = orig(reach + 1.2, false);
    if (!far) return null;
    const px = g.playerPos.x, pz = g.playerPos.z;
    const dx = far.x - px, dz = far.z - pz; const d = Math.hypot(dx, dz);
    if (d < 0.01) return far;
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    if ((dx * fx + dz * fz) / d < 0.55) return null; // only reach for someone in front
    if (raycast2D(g.data.colliders, px, pz, far.x, far.z, 0.05) < 0.999) return null; // a wall is in the way
    const want = Math.max(0.95, reach - 0.35);
    let nx = far.x - (dx / d) * want, nz = far.z - (dz / d) * want;
    if (g.worldMode !== 'prison' || g.state.player.inPrison) {
      const res = resolveCircle(g.data.colliders, nx, nz, 0.36); nx = res.x; nz = res.z;
    }
    g.playerPos.x = nx; g.playerPos.z = nz;
    g.charYaw = Math.atan2(dx, dz);
    return far;
  };
}

/** Call once after the Game is built. Safe when the GLB models did not load: the player keeps the built-in rig. */
export function installPlayerModel(game: Game): void {
  const g = game as any;
  if (!g || !g.playerRig) return;
  if (g.__playerModelInstalled) return;
  g.__playerModelInstalled = true;
  patchStrikeReach(g);
  const origRefresh = g.refreshPlayerRig.bind(g);
  g.refreshPlayerRig = (): void => {
    const before = g.playerRig;
    origRefresh();
    if (g.playerRig !== before) {
      const built: HumanoidRig = g.playerRig;
      const glb = makeGlb(g.state.player.appearance, built.style);
      if (glb) swapIn(g, built, fitRig(g, glb, built.style));
    }
  };
  const start = makeGlb(g.state.player.appearance, g.playerRig.style ?? 'prison');
  if (start) swapIn(g, g.playerRig, fitRig(g, start, g.playerRig.style ?? 'prison'));
}
