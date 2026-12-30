// New face for a new person: a different look (skin, hair, facial hair, face shape) and a different GLB person.
// Used by personSystem.ts when a WICKED or Long Life identity makes the player a new person.
import * as THREE from 'three';
import type { Appearance, HairStyle, FacialHair } from './types';
import { createGlbHumanoid } from './glbCharacters';
import { createHumanoidProcedural, type HumanoidRig, type HumanoidStyle } from './humanoid';
import { setHeldWeapon } from './weapons';

const glbStyle = (s: string): HumanoidStyle => (s === 'prison' ? 'inmate' : s) as HumanoidStyle;

/** A new look that differs from the last one in every visible field. Deterministic for a given rnd. */
export function makeFace(prev: Appearance, rnd: () => number): Appearance {
  const pick = <T,>(list: T[], not: T): T => { const o = list.filter((x) => x !== not); return o[Math.floor(rnd() * o.length) % o.length]; };
  const hairs: HairStyle[] = ['bald', 'buzz', 'short', 'long', 'bun', 'mohawk'];
  const beards: FacialHair[] = ['none', 'stubble', 'mustache', 'goatee', 'beard'];
  const shapes: Appearance['faceShape'][] = ['round', 'square', 'long', 'angular'];
  const accs: Appearance['accessory'][] = ['none', 'watch', 'chain'];
  return {
    skin: pick([0, 1, 2, 3, 4, 5], prev.skin),
    hairStyle: pick(hairs, prev.hairStyle),
    hairColor: pick([0, 1, 2, 3, 4, 5, 6, 7], prev.hairColor),
    facialHair: pick(beards, prev.facialHair),
    faceShape: pick(shapes, prev.faceShape),
    build: Math.round((0.4 + rnd() * 0.35) * 100) / 100,
    height: Math.round((0.94 + rnd() * 0.12) * 100) / 100,
    glasses: rnd() < 0.35,
    accessory: pick(accs, prev.accessory),
    tattoo: rnd() < 0.35,
    scar: rnd() < 0.25,
  };
}

// Strike animation for a GLB rig (the GLB clips have no punch): same motion the base player model uses.
const STRIKE = new Set(['jabL', 'cross', 'hook', 'uppercut', 'kick', 'sweep', 'push', 'knee', 'elbow', 'headbutt', 'attack']);
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _qm = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _ax = new THREE.Vector3();
function addStrikes(rig: HumanoidRig): void {
  const orig = rig.update.bind(rig);
  let bones: Record<string, THREE.Bone | null> | null = null; let t = 0; let lastPose = '';
  rig.update = (dt: number, speed: number): void => {
    orig(dt, speed);
    if (!bones) {
      const f = (n: string): THREE.Bone | null => (rig.body.getObjectByName(n) as THREE.Bone | undefined) ?? null;
      bones = { armR: f('Braco_D'), foreR: f('Antebraco_D'), armL: f('Braco_E'), legR: f('Coxa_D'), legL: f('Coxa_E'), chest: f('Peito') };
    }
    const pose: string = rig.pose; if (pose !== lastPose) { lastPose = pose; t = 0; }
    if (!STRIKE.has(pose) || speed > 1.4) { t = 0; return; }
    t += dt; const p = t / 0.36; if (p >= 1) return;
    const e = p < 0.45 ? p / 0.45 : 1 - (p - 0.45) / 0.55;
    rig.body.getWorldQuaternion(_qm);
    const rot = (b: THREE.Bone | null, axis: THREE.Vector3, ang: number): void => {
      if (!b || !b.parent || Math.abs(ang) < 0.001) return;
      b.parent.getWorldQuaternion(_qp).invert(); _ax.copy(axis).applyQuaternion(_qm).applyQuaternion(_qp);
      _q.setFromAxisAngle(_ax, ang); b.quaternion.premultiply(_q);
    };
    if (pose === 'kick' || pose === 'sweep') { rot(bones.legR, AX, -1.05 * e); rot(bones.chest, AX, 0.2 * e); }
    else if (pose === 'knee') { rot(bones.legR, AX, -0.85 * e); rot(bones.chest, AX, 0.16 * e); }
    else if (pose === 'push') { rot(bones.armR, AX, -1.0 * e); rot(bones.armL, AX, -1.0 * e); rot(bones.chest, AX, 0.2 * e); }
    else {
      rot(bones.armR, AX, -1.55 * e); rot(bones.foreR, AX, -0.35 * e); rot(bones.armL, AX, -0.35 * e); rot(bones.chest, AX, 0.2 * e);
      rot(bones.chest, AY, (pose === 'hook' || pose === 'uppercut' || pose === 'elbow' ? -0.35 : -0.22) * e);
    }
  };
}

/** Rebuild the player rig from the current appearance with the given GLB person index (seed). */
export function applyFaceRig(g: any, seed: number): void {
  const old: HumanoidRig | undefined = g.playerRig; if (!old) return;
  const app = g.state.player.appearance as Appearance;
  const style = old.style ?? 'casual';
  const rig = createGlbHumanoid(app, glbStyle(style), seed) ?? createHumanoidProcedural(app, style, seed);
  rig.group.position.copy(old.group.position); rig.group.rotation.copy(old.group.rotation); rig.group.visible = old.group.visible;
  rig.setPose(old.pose);
  g.engine.scene.add(rig.group);
  addStrikes(rig);
  old.group.removeFromParent(); old.dispose();
  g.playerRig = rig;
  if (g.heldWeaponId) setHeldWeapon(rig, g.heldWeaponId);
  g.playerRigApp = JSON.stringify(app);
}
