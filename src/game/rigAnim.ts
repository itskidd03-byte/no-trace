// Rig animator: plays the retargeted clip pack on a GLB character rig, layered over the rig's own mixer.
//
// Each rig keeps its normal base animation (idle / walk / run from the character GLB). A RigAnim wraps rig.update:
// after the base mixer runs, the active clip pose is blended over it bone by bone (crossfade in, crossfade out).
// Rigs without GLB bones (the built-in modelled rigs) are left alone and keep the pose system.
import * as THREE from 'three';
import { ANIM_BONES, ANIM_NB, getClip, packReady, sampleClip, type AnimClip } from './animPack';

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qt = new THREE.Quaternion();
const _v = new THREE.Vector3();
const BODY = new THREE.Vector3();

interface Act { clip: AnimClip; t: number; speed: number; w: number; target: number; fade: number; hold: boolean; ended: boolean; onEnd?: () => void; }
export interface PlayOpts { fade?: number; speed?: number; hold?: boolean; loop?: boolean; onEnd?: () => void; start?: number; }

const CULL_DIST = 46; // metres from the camera where the clip layer drops to half rate

class RigAnim {
  rig: any;
  bones: (THREE.Bone | null)[] = [];
  hips: THREE.Bone | null = null;
  private acts: Act[] = [];
  private baseQ: THREE.Quaternion[] = [];
  private workQ: THREE.Quaternion[] = [];
  private clipQ: THREE.Quaternion[] = [];
  private basePos = new THREE.Vector3();
  private restHip = new THREE.Vector3();
  private workPos = new THREE.Vector3();
  private clipPos = new THREE.Vector3();
  private lodAcc = 0; private lodFrame = 0; private lodSkip = false;
  ready = false;

  constructor(rig: any) {
    this.rig = rig;
    this.bind();
    this.wrap();
  }

  private bind(): void {
    const body: THREE.Object3D | undefined = this.rig?.body;
    if (!body) return;
    const found: (THREE.Bone | null)[] = [];
    let n = 0;
    for (let i = 0; i < ANIM_NB; i++) {
      const b = body.getObjectByName(ANIM_BONES[i]) as THREE.Bone | undefined;
      const bone = b && (b as any).isBone ? b : null;
      found.push(bone); if (bone) n++;
      this.baseQ.push(new THREE.Quaternion()); this.workQ.push(new THREE.Quaternion()); this.clipQ.push(new THREE.Quaternion());
    }
    this.bones = found; this.hips = found[0];
    // Rest hips position of the game's GLB skeleton (the same value scripts/retarget.mjs uses). Clip offsets add to it.
    this.restHip.set(0, 0.907, 0);
    this.ready = n >= 16; // a full GLB skeleton
  }

  private wrap(): void {
    const rig = this.rig;
    if (!rig || rig.__rigAnim) return;
    rig.__rigAnim = this;
    const orig = rig.update.bind(rig);
    rig.update = (dt: number, speed: number): void => {
      orig(dt, speed);
      if (!this.ready || !this.acts.length) return;
      this.lodAcc += dt; this.lodFrame++;
      if (this.lodSkip && (this.lodFrame & 1)) return; // far offscreen rig: update the clip layer at half rate
      const d = this.lodAcc; this.lodAcc = 0;
      this.apply(d);
    };
  }

  /** Call once per frame from the system for LOD and visibility culling. */
  updateLod(camX: number, camZ: number): void {
    const g: THREE.Object3D | undefined = this.rig?.group;
    if (!g) return;
    if (!g.visible) { this.lodSkip = true; this.lodSkipHidden = true; return; }
    this.lodSkipHidden = false;
    const dx = g.position.x - camX, dz = g.position.z - camZ;
    this.lodSkip = dx * dx + dz * dz > CULL_DIST * CULL_DIST;
  }
  private lodSkipHidden = false;

  get current(): string | null { return this.acts.length ? this.acts[this.acts.length - 1].clip.name : null; }
  get busy(): boolean { return this.acts.length > 0; }
  /** Clip time of the newest action in seconds. */
  get time(): number { return this.acts.length ? this.acts[this.acts.length - 1].t : 0; }
  /** True while the newest clip is a one-shot that has not finished yet (a punch, hit reaction, dodge, fall...). */
  get transient(): boolean {
    if (!this.acts.length) return false;
    const a = this.acts[this.acts.length - 1];
    return a.target > 0 && !a.clip.loop && !a.ended;
  }
  /** Playback speed of the newest action. */
  setSpeed(s: number): void { if (this.acts.length) this.acts[this.acts.length - 1].speed = s; }
  /** Duration of the newest clip in seconds (0 when idle). */
  get dur(): number { return this.acts.length ? this.acts[this.acts.length - 1].clip.dur : 0; }

  /** Start a clip with a crossfade from whatever is playing now. */
  play(name: string, o: PlayOpts = {}): boolean {
    if (!this.ready || !packReady()) return false;
    const clip = getClip(name); if (!clip) return false;
    const fade = o.fade ?? 0.12;
    for (const a of this.acts) { a.target = 0; a.fade = Math.min(fade, 0.2); if (a.w <= 0.001) a.w = 0.001; }
    if (this.acts.length > 2) this.acts.splice(0, this.acts.length - 2);
    const loop = o.loop ?? clip.loop;
    const act: Act = { clip: { ...clip, loop }, t: o.start ?? 0, speed: o.speed ?? 1, w: fade <= 0 ? 1 : 0, target: 1, fade: Math.max(0.001, fade), hold: o.hold ?? true, ended: false, onEnd: o.onEnd };
    this.acts.push(act);
    return true;
  }

  /** Fade out the current clip (the rig returns to its base animation). */
  stop(fade = 0.15): void {
    for (const a of this.acts) { a.target = 0; a.fade = Math.max(0.001, fade); }
  }

  /** Stop at once and clear the layer (used when a rig is re-used). */
  clear(): void { this.acts.length = 0; }

  private apply(dt: number): void {
    // Clocks and weights.
    for (const a of this.acts) {
      const dur = a.clip.dur;
      if (!a.ended) {
        a.t += dt * a.speed;
        if (!a.clip.loop && a.t >= dur) {
          a.t = dur; a.ended = true;
          const cb = a.onEnd; a.onEnd = undefined;
          if (!a.hold) { a.target = 0; }
          if (cb) cb();
        } else if (a.clip.loop && a.t >= dur) a.t = a.t % dur;
      }
      const step = dt / a.fade;
      if (a.target > a.w) a.w = Math.min(1, a.w + step);
      else if (a.target < a.w) a.w = Math.max(0, a.w - step);
    }
    while (this.acts.length && this.acts[0].w <= 0.0001 && this.acts[0].target === 0) this.acts.shift();
    if (!this.acts.length) return;

    // 1. Read the base pose written by the character's own mixer.
    for (let i = 0; i < ANIM_NB; i++) { const b = this.bones[i]; if (b) { this.baseQ[i].copy(b.quaternion); this.workQ[i].copy(b.quaternion); } }
    if (this.hips) this.basePos.copy(this.hips.position); this.workPos.copy(this.basePos);
    let pw = 0;
    // 2. Blend each active clip over it, oldest first.
    for (const a of this.acts) {
      if (a.w <= 0.0001) continue;
      sampleClip(a.clip, a.t, this.clipQ, this.clipPos, _qa);
      const w = a.w;
      for (let i = 0; i < ANIM_NB; i++) { if (this.bones[i]) this.workQ[i].slerp(this.clipQ[i], w); }
      this.workPos.lerp(_v.copy(this.restHip).add(this.clipPos), w);
      pw = w + (1 - w) * pw;
    }
    if (pw <= 0.0001) return;
    // 3. Write the result back.
    for (let i = 0; i < ANIM_NB; i++) { const b = this.bones[i]; if (b) b.quaternion.copy(this.workQ[i]); }
    if (this.hips) this.hips.position.copy(this.workPos);
  }
}

const INSTALLED = new WeakSet<object>();

/** Get (or create) the animator for a rig. Returns null for rigs without a GLB skeleton. */
export function animFor(rig: any): RigAnim | null {
  if (!rig || !rig.body) return null;
  const have = (rig as any).__rigAnim as RigAnim | undefined;
  if (have) return have.ready ? have : null;
  if (INSTALLED.has(rig)) return null;
  INSTALLED.add(rig);
  const a = new RigAnim(rig);
  return a.ready ? a : null;
}
export type { RigAnim };
// Keep the module's quaternion temps referenced (tree-shake guard).
void _qb; void _qt; void BODY;
