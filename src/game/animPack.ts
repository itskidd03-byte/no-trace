// Animation clip pack: compact retargeted clips built by scripts/retarget.mjs from the CC0 KinemIQ / Quaternius
// clips (plus moves built on the same skeleton). The pack is split into small text chunks under public/anim/.
// Per frame each clip stores: hips position delta (3 x int16, 0.1 mm) and 19 bone rotations (quaternion x,y,z,w / 32767).
import * as THREE from 'three';

export const ANIM_BONES = [
  'Quadril', 'Coluna', 'Peito', 'Pescoco', 'Cabeca',
  'Ombro_E', 'Braco_E', 'Antebraco_E', 'Mao_E', 'Ombro_D', 'Braco_D', 'Antebraco_D', 'Mao_D',
  'Coxa_E', 'Canela_E', 'Pe_E', 'Coxa_D', 'Canela_D', 'Pe_D',
] as const;
export const ANIM_NB = ANIM_BONES.length;
const STRIDE = 3 + ANIM_NB * 4;

export interface AnimClip { name: string; dur: number; loop: boolean; frames: number; data: Int16Array; }

function b64ToI16(s: string): Int16Array {
  const bin = atob(s.trim());
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(u8.buffer, 0, u8.length >> 1);
}

let PACK: Map<string, AnimClip> | null = null;
let LOADING: Promise<Map<string, AnimClip> | null> | null = null;

/** Load every chunk once. Never rejects: a failed load only disables the clip layer. */
export function loadAnimPack(): Promise<Map<string, AnimClip> | null> {
  if (PACK) return Promise.resolve(PACK);
  if (LOADING) return LOADING;
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  LOADING = (async () => {
    try {
      const idx = await (await fetch(`${base}anim/v4/index.json`)).json() as { chunks: number };
      const texts = await Promise.all(Array.from({ length: idx.chunks }, (_, i) => fetch(`${base}anim/v4/pack${i}.txt`).then((r) => { if (!r.ok) throw new Error('pack ' + i); return r.text(); })));
      const map = new Map<string, AnimClip>();
      for (const txt of texts) {
        const nl = txt.indexOf('\n');
        const head = JSON.parse(txt.slice(0, nl)) as { clips: { name: string; frames: number; dur: number; loop: boolean }[] };
        const data = b64ToI16(txt.slice(nl + 1));
        let off = 0;
        for (const c of head.clips) {
          const n = c.frames * STRIDE;
          map.set(c.name, { name: c.name, dur: c.dur, loop: c.loop, frames: c.frames, data: data.subarray(off, off + n) });
          off += n;
        }
      }
      PACK = map;
      return map;
    } catch (e) {
      console.warn('[anim] clip pack not loaded:', e);
      return null;
    }
  })();
  return LOADING;
}

/** True once the clip pack is ready. */
export function packReady(): boolean { return !!PACK; }
/** A loaded clip, or undefined. */
export function getClip(name: string): AnimClip | undefined { return PACK?.get(name); }

/**
 * Sample a clip at time t into target bone quaternions (indexed like ANIM_BONES) and the hips offset (model space).
 * Outside the clip range the first or last frame holds.
 */
export function sampleClip(c: AnimClip, t: number, q: THREE.Quaternion[], pos: THREE.Vector3, tmp: THREE.Quaternion): void {
  const m = c.frames - 1;
  const ft = Math.max(0, Math.min(1, c.dur > 0 ? t / c.dur : 0)) * m;
  const f0 = Math.min(m, Math.floor(ft)), f1 = Math.min(m, f0 + 1), a = ft - f0;
  const d = c.data, o0 = f0 * STRIDE, o1 = f1 * STRIDE;
  pos.set(
    (d[o0] + (d[o1] - d[o0]) * a) / 10000,
    (d[o0 + 1] + (d[o1 + 1] - d[o0 + 1]) * a) / 10000,
    (d[o0 + 2] + (d[o1 + 2] - d[o0 + 2]) * a) / 10000,
  );
  for (let b = 0; b < ANIM_NB; b++) {
    const k0 = o0 + 3 + b * 4, k1 = o1 + 3 + b * 4;
    q[b].set(d[k0] / 32767, d[k0 + 1] / 32767, d[k0 + 2] / 32767, d[k0 + 3] / 32767).normalize();
    if (a > 0.001) {
      tmp.set(d[k1] / 32767, d[k1 + 1] / 32767, d[k1 + 2] / 32767, d[k1 + 3] / 32767).normalize();
      q[b].slerp(tmp, a);
    }
  }
}
