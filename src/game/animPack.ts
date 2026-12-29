// Animation clip pack: compact retargeted clips built by scripts/retarget.mjs from the CC0 KinemIQ / Quaternius
// clips (plus moves built on the same skeleton). The pack is split into small text chunks under public/anim/v5/.
// Per frame (little endian): hips position delta (3 x int16, 0.1 mm) + 19 bone rotations (4 x int8, value / 127).
import * as THREE from 'three';

export const ANIM_BONES = [
  'Quadril', 'Coluna', 'Peito', 'Pescoco', 'Cabeca',
  'Ombro_E', 'Braco_E', 'Antebraco_E', 'Mao_E', 'Ombro_D', 'Braco_D', 'Antebraco_D', 'Mao_D',
  'Coxa_E', 'Canela_E', 'Pe_E', 'Coxa_D', 'Canela_D', 'Pe_D',
] as const;
export const ANIM_NB = ANIM_BONES.length;
const FRAME_B = 6 + ANIM_NB * 4;

export interface AnimClip { name: string; dur: number; loop: boolean; frames: number; dv: DataView; }

function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s.replace(/\s+/g, ''));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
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
      const idx = await (await fetch(`${base}anim/v5/index.json`)).json() as { chunks: number };
      const texts = await Promise.all(Array.from({ length: idx.chunks }, (_, i) => fetch(`${base}anim/v5/pack${i}.txt`).then((r) => { if (!r.ok) throw new Error('pack ' + i); return r.text(); })));
      const map = new Map<string, AnimClip>();
      for (const txt of texts) {
        const nl = txt.indexOf('\n');
        const head = JSON.parse(txt.slice(0, nl)) as { clips: { name: string; frames: number; dur: number; loop: boolean }[] };
        const bytes = b64ToBytes(txt.slice(nl + 1));
        let off = 0;
        for (const c of head.clips) {
          const n = c.frames * FRAME_B;
          map.set(c.name, { name: c.name, dur: c.dur, loop: c.loop, frames: c.frames, dv: new DataView(bytes.buffer, bytes.byteOffset + off, n) });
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
  const dv = c.dv, o0 = f0 * FRAME_B, o1 = f1 * FRAME_B;
  pos.set(
    (dv.getInt16(o0, true) + (dv.getInt16(o1, true) - dv.getInt16(o0, true)) * a) / 10000,
    (dv.getInt16(o0 + 2, true) + (dv.getInt16(o1 + 2, true) - dv.getInt16(o0 + 2, true)) * a) / 10000,
    (dv.getInt16(o0 + 4, true) + (dv.getInt16(o1 + 4, true) - dv.getInt16(o0 + 4, true)) * a) / 10000,
  );
  const K = 1 / 127;
  for (let b = 0; b < ANIM_NB; b++) {
    const k0 = o0 + 6 + b * 4, k1 = o1 + 6 + b * 4;
    q[b].set(dv.getInt8(k0) * K, dv.getInt8(k0 + 1) * K, dv.getInt8(k0 + 2) * K, dv.getInt8(k0 + 3) * K).normalize();
    if (a > 0.001) {
      tmp.set(dv.getInt8(k1) * K, dv.getInt8(k1 + 1) * K, dv.getInt8(k1 + 2) * K, dv.getInt8(k1 + 3) * K).normalize();
      q[b].slerp(tmp, a);
    }
  }
}
