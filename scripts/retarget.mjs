// Retarget the CC0 KinemIQ / Quaternius animation clips onto the NO TRACE character skeleton.
//
// Input:  the KinemIQ free CC0 GLB pack (see public/anim/CREDITS.md), unzipped next to the script (--src <dir>).
// Output: public/anim/v<N>/pack<I>.txt chunks: one header line of JSON, then base64 of binary samples (little endian).
//         Per frame: Quadril position delta (3 x int16, 0.1 mm) + 19 bones x quaternion (4 x int8, value / 127).
// Run:    node scripts/retarget.mjs --src /tmp/kinemiq --char public/models/characters-opt/rally_driver_man_01.glb
import * as THREE from 'three';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SRC = arg('--src', '/tmp/kinemiq');
const CHAR = arg('--char', 'public/models/characters-opt/rally_driver_man_01.glb');
const OUT = arg('--out', 'public/anim/v5');
const CHUNK = +(arg('--chunk', '4000')); // max raw bytes per file (about 5.4 KB of base64)
const FPS = 20;

// Game bone -> source bone (KinemIQ / Quaternius Universal skeleton). "dir" is the child used for the aim direction.
const MAP = [
  ['Quadril', 'pelvis', 'spine_01'],
  ['Coluna', 'spine_01', 'spine_02'],
  ['Peito', 'spine_03', 'neck_01'],
  ['Pescoco', 'neck_01', 'Head'],
  ['Cabeca', 'Head', 'head_leaf'],
  ['Ombro_E', 'clavicle_l', 'upperarm_l'],
  ['Braco_E', 'upperarm_l', 'lowerarm_l'],
  ['Antebraco_E', 'lowerarm_l', 'hand_l'],
  ['Mao_E', 'hand_l', 'middle_01_l'],
  ['Ombro_D', 'clavicle_r', 'upperarm_r'],
  ['Braco_D', 'upperarm_r', 'lowerarm_r'],
  ['Antebraco_D', 'lowerarm_r', 'hand_r'],
  ['Mao_D', 'hand_r', 'middle_01_r'],
  ['Coxa_E', 'thigh_l', 'calf_l'],
  ['Canela_E', 'calf_l', 'foot_l'],
  ['Pe_E', 'foot_l', 'ball_l'],
  ['Coxa_D', 'thigh_r', 'calf_r'],
  ['Canela_D', 'calf_r', 'foot_r'],
  ['Pe_D', 'foot_r', 'ball_r'],
];
const BONES = MAP.map((m) => m[0]);
// Hand, head and foot aim direction in the target's own rest pose (no child bone to use).
const AIM = { Mao_E: 'forearm', Mao_D: 'forearm', Cabeca: 'neck', Pe_E: [0, 0, 1], Pe_D: [0, 0, 1] };

const CLIPS = [
  { name: 'jab', file: 'Punch_jab_left_2', from: 0, loop: false },
  { name: 'cross', file: 'Punch_cross_right_2', from: 0, loop: false },
  { name: 'hook', file: 'Punch_hook_right_2', from: 0, loop: false },
  { name: 'hitHead', file: 'Hit_to_the_head', from: 0, loop: false },
  { name: 'hitChest', file: 'Hit_to_the_chest', from: 0, loop: false },
  { name: 'knockback', file: 'Hit_knockback', from: 0, loop: false },
  { name: 'death', file: 'Death_fall_backwards', from: 0, loop: false },
  { name: 'getup', file: 'Move_get_up_from_the_ground', from: 0, loop: false },
  { name: 'dodge', file: 'Dodge_roll', from: 0, loop: false },
  { name: 'slash', file: 'Sword_slash', from: 0, loop: false },
  { name: 'guard', file: 'Block_with_the_sword', from: 0, loop: false },
  // Looping walks: root motion removed (inPlace) so the loop stays under the rig origin.
  { name: 'drag', file: 'Walk_carrying', from: 0.1, loop: true, inPlace: true },
  // Limp: the CC0 walk, slowed down, with a side lean and a dip on every step (see limpTweak).
  { name: 'limp', file: 'Walk_forwards', from: 0, loop: true, inPlace: true, speed: 0.8, tweak: 'limp' },
  { name: 'grab', file: 'Action_pick_up_from_a_table', from: 0.25, loop: false },
];

// ── Tiny GLB reader ───────────────────────────────────────────────────────
function loadGLB(p) {
  const b = fs.readFileSync(p);
  const jl = b.readUInt32LE(12);
  const j = JSON.parse(b.slice(20, 20 + jl).toString('utf8'));
  return { j, bin: b.slice(20 + jl + 8) };
}
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function accessor(g, i) {
  const a = g.j.accessors[i], bv = g.j.bufferViews[a.bufferView], n = NC[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = [];
  for (let k = 0; k < a.count; k++) {
    const row = [];
    for (let c = 0; c < n; c++) {
      const o = off + (k * n + c) * 4;
      if (a.componentType === 5126) row.push(g.bin.readFloatLE(o));
      else if (a.componentType === 5123) row.push(g.bin.readUInt16LE(o));
      else if (a.componentType === 5121) row.push(g.bin.readUInt8(o));
      else throw new Error('componentType ' + a.componentType);
    }
    out.push(n === 1 ? row[0] : row);
  }
  return out;
}
function skeleton(g) {
  const nodes = g.j.nodes; const par = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach((c) => { par[c] = i; }));
  const idx = {}; nodes.forEach((n, i) => { if (n.name && idx[n.name] === undefined) idx[n.name] = i; });
  const local = nodes.map((n) => {
    const t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...r), new THREE.Vector3(...s));
    return { p: new THREE.Vector3(...t), q: new THREE.Quaternion(...r), m };
  });
  return { nodes, par, idx, local };
}
// World matrices for a pose given local quats (and optional pelvis world position override).
function worldPositions(sk, localQ, pelvisWorld) {
  const cache = new Array(sk.nodes.length).fill(null);
  const get = (i) => {
    if (cache[i]) return cache[i];
    const l = sk.local[i];
    let m = new THREE.Matrix4().compose(l.p, localQ[i] || l.q, new THREE.Vector3(1, 1, 1));
    if (sk.par[i] >= 0) m.premultiply(get(sk.par[i]));
    cache[i] = m; return m;
  };
  sk.nodes.forEach((_, i) => get(i));
  const pos = cache.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const quat = cache.map((m) => new THREE.Quaternion().setFromRotationMatrix(m));
  if (pelvisWorld) {
    const pi = sk.idx.pelvis; const cur = pos[pi]; const d = pelvisWorld.clone().sub(cur);
    // Shift the whole skeleton rigidly by the pelvis offset.
    sk.nodes.forEach((_, i) => pos[i].add(d));
  }
  return { pos, quat, mat: cache };
}

// ── Source clip sampler ─────────────────────────────────────────────────
function sourceSampler(g) {
  const sk = skeleton(g);
  const anim = g.j.animations[0];
  const ch = {};
  for (const c of anim.channels) {
    const node = c.target.node, p = c.target.path; if (p !== 'rotation' && p !== 'translation') continue;
    const smp = anim.samplers[c.sampler];
    ch[sk.nodes[node].name + '|' + p] = { t: accessor(g, smp.input), v: accessor(g, smp.output), interp: smp.interpolation || 'LINEAR' };
  }
  // The chain above the pelvis (root / Armature / Scene) must be static: pelvis world = rootWorld * pelvis local.
  const restP = sk.local[sk.idx.pelvis].p.clone();
  const pPar = sk.par[sk.idx.pelvis];
  const dur = Math.max(...Object.values(ch).map((c) => c.t[c.t.length - 1]));
  const sample = (time) => {
    const lq = sk.local.map((l) => l.q.clone());
    const pelvis = restP.clone();
    for (const key in ch) {
      const [node, prop] = key.split('|'); const c = ch[key]; const tt = c.t;
      const L = c.v.length - 1;
      let val;
      if (time <= tt[0] || tt.length === 1) val = c.v[0];
      else if (time >= tt[L]) val = c.v[L];
      else {
        let k = 0; while (k < tt.length - 2 && tt[k + 1] < time) k++;
        const f = (time - tt[k]) / Math.max(1e-6, tt[k + 1] - tt[k]);
        if (prop === 'rotation') {
          const a = new THREE.Quaternion(...c.v[k]), b = new THREE.Quaternion(...c.v[k + 1]);
          val = c.interp === 'STEP' ? c.v[k] : a.slerp(b, f).toArray();
        } else {
          const a = new THREE.Vector3(...c.v[k]), b = new THREE.Vector3(...c.v[k + 1]);
          val = c.interp === 'STEP' ? c.v[k] : a.lerp(b, f).toArray();
        }
      }
      const i = sk.idx[node]; if (i === undefined) continue;
      if (prop === 'rotation') lq[i] = new THREE.Quaternion(...val);
      else if (node === 'pelvis') pelvis.set(val[0], val[1], val[2]);
    }
    const wp = worldPositions(sk, lq, null);
    const pw = pelvis.clone().applyMatrix4(wp.mat[pPar] || new THREE.Matrix4());
    return { lq, wp, pelvisLocal: pelvis, pelvisWorld: pw };
  };
  return { sk, dur, sample };
}

// ── Target skeleton ─────────────────────────────────────────────────────
const tg = loadGLB(CHAR); const tk = skeleton(tg);
const tRest = (() => {
  const cache = new Array(tk.nodes.length).fill(null);
  const get = (i) => { if (cache[i]) return cache[i]; let m = new THREE.Matrix4().compose(tk.local[i].p, tk.local[i].q, new THREE.Vector3(1, 1, 1)); if (tk.par[i] >= 0) m.premultiply(get(tk.par[i])); cache[i] = m; return m; };
  tk.nodes.forEach((_, i) => get(i)); return cache;
})();
const tRestPos = (n) => { if (tk.idx[n] === undefined) throw new Error('missing target bone ' + n); return new THREE.Vector3().setFromMatrixPosition(tRest[tk.idx[n]]); };
const tRestQ = (n) => new THREE.Quaternion().setFromRotationMatrix(tRest[tk.idx[n]]);
const w0 = {}; for (const b of BONES) w0[b] = tRestQ(b);
// First child node of each target bone (the direction the bone points in the target's own rest pose).
const tChild = {};
for (const b of BONES) { const n = tk.nodes[tk.idx[b]]; const c = (n.children || []).map((i) => tk.nodes[i].name).find((nm) => BONES.includes(nm)); if (c) tChild[b] = c; }
// Rest aim direction of each target bone.
const aim0 = {};
for (const [b, , child] of MAP) {
  const a = AIM[b];
  if (Array.isArray(a)) aim0[b] = new THREE.Vector3(...a).normalize();
  else if (a === 'forearm') aim0[b] = tRestPos(b).sub(tRestPos(b.startsWith('Mao_E') ? 'Antebraco_E' : 'Antebraco_D')).normalize();
  else if (a === 'neck') aim0[b] = tRestPos(b).sub(tRestPos('Pescoco')).normalize();
  else aim0[b] = tRestPos(tChild[b] || child).sub(tRestPos(b)).normalize();
}

// Upper body only: the legs stay planted while the torso leans and lurches.
const TORSO = ['Coluna', 'Peito', 'Pescoco', 'Cabeca', 'Ombro_E', 'Braco_E', 'Antebraco_E', 'Mao_E', 'Ombro_D', 'Braco_D', 'Antebraco_D', 'Mao_D'];
function tweakFor(name, p) {
  if (name !== 'limp') return null;
  const st = Math.sin(p * Math.PI * 4); // two steps per loop
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.05 * st, 0.11 + 0.1 * st, 'XYZ'));
  const rot = {}; for (const b of TORSO) rot[b] = q;
  return { rot, hip: [0.025 * st, -0.035 - 0.025 * Math.max(0, st), 0] };
}

function s0rot(sk, g, which = 0) {
  const anim = g.j.animations[0];
  for (const c of anim.channels) {
    if (c.target.path !== 'rotation' || sk.nodes[c.target.node].name !== 'root') continue;
    const smp = anim.samplers[c.sampler]; const v = accessor(g, smp.output);
    return v[which === 0 ? 0 : v.length - 1].map((x) => +x.toFixed(3));
  }
  return 'none';
}
function retargetClip(clip) {
  const g = loadGLB(path.join(SRC, 'GLB', clip.file + '.glb'));
  const ss = sourceSampler(g);
  const srcSk = ss.sk;
  const speed = clip.speed || 1;
  const dur = Math.max(0.1, (ss.dur - clip.from) / speed);
  const frames = Math.max(2, Math.ceil(dur * FPS) + 1);
  // Per-bone base pose B_b (world) and source bone info.
  const info = MAP.map(([b, s, child]) => {
    const a = AIM[b];
    const dir0 = null; void child;
    return { b, s, child, dir0, aimAt0: null };
  });
  let src0Dir = {};
  const delta = {}; // b -> array of Quaternion (world delta from t0)
  const posD = []; // pelvis world position delta per frame (scaled later)
  const q0 = {}; // world orientation at t0
  for (let f = 0; f < frames; f++) {
    const t = Math.min(ss.dur, clip.from + (f / FPS) * speed);
    const s = ss.sample(t);
    for (const it of info) {
      const si = srcSk.idx[it.s], ci = srcSk.idx[it.child];
      const dir = s.wp.pos[ci].clone().sub(s.wp.pos[si]);
      if (dir.lengthSq() < 1e-10) dir.set(0, 1, 0);
      dir.normalize();
      if (f === 0) src0Dir[it.b] = dir.clone();
    }
    for (const it of info) {
      const si = srcSk.idx[it.s];
      const cur = s.wp.quat[si];
      if (f === 0) { delta[it.b] = []; q0[it.b] = cur.clone(); }
      // World-space rotation delta from the first frame: cur(t) * cur(0)^-1.
      delta[it.b].push(cur.clone().multiply(q0[it.b].clone().invert()).normalize());
    }
    posD.push(s.pelvisWorld.clone());
  }
  // Remove the horizontal root motion of looping walks: subtract the linear drift.
  if (clip.inPlace) {
    const a0 = posD[0], b0 = posD[frames - 1], L = frames - 1;
    for (let f = 0; f < frames; f++) { const k = f / L; posD[f].x -= (b0.x - a0.x) * k; posD[f].z -= (b0.z - a0.z) * k; }
  }
  // Base: align target rest aim direction to the source direction at t0.
  const base = {};
  for (const it of info) {
    const align = new THREE.Quaternion().setFromUnitVectors(aim0[it.b], src0Dir[it.b]);
    base[it.b] = align.multiply(w0[it.b]).normalize();
  }
  if (process.env.DBG) console.log('DBG', clip.name, 'p0', posD[0].toArray().map(v=>+v.toFixed(3)), 'pend', posD[posD.length-1].toArray().map(v=>+v.toFixed(3)), 'root0', s0rot(srcSk, g), 'lastroot', s0rot(srcSk, g, 1));
  const kScale = 1.035;
  const p0 = posD[0];
  const hip0 = tRestPos('Quadril');
  const out = []; // local quats per frame: [posDelta xyz (m), ...quats]
  for (let f = 0; f < frames; f++) {
    const W = {};
    for (const it of info) W[it.b] = delta[it.b][f].clone().multiply(base[it.b]).normalize();
    const tw = clip.tweak ? tweakFor(clip.tweak, f / (frames - 1)) : null;
    if (tw) for (const b in tw.rot) { if (W[b]) W[b].premultiply(tw.rot[b]).normalize(); }
    const locals = [];
    for (const [b] of MAP) {
      const par = tk.nodes[tk.idx[b]].name; // not used
      const pi = tk.par[tk.idx[b]]; const pn = tk.nodes[pi] ? tk.nodes[pi].name : '';
      const pW = W[pn] || w0[pn] || tRestQ(pn);
      const lq = pW.clone().invert().multiply(W[b]).normalize();
      locals.push(lq);
    }
    const d = posD[f].clone().sub(p0).multiplyScalar(kScale);
    if (tw && tw.hip) { d.x += tw.hip[0]; d.y += tw.hip[1]; d.z += tw.hip[2]; }
    const pNew = hip0.clone().add(d);
    // Into the parent's rest local space.
    const pi = tk.par[tk.idx.Quadril];
    const pInv = new THREE.Matrix4().copy(tRest[pi]).invert();
    const pLocal = pNew.clone().applyMatrix4(pInv).sub(tk.local[tk.idx.Quadril].p);
    out.push({ pos: pLocal.toArray(), quats: locals.map((q) => q.toArray()) });
  }
  return { name: clip.name, dur, loop: clip.loop, frames, out };
}

// ── Moves the CC0 pack does not have: built from the same stance, on the same target skeleton ──
const PARENT = {
  Coluna: 'Quadril', Peito: 'Coluna', Pescoco: 'Peito', Cabeca: 'Pescoco',
  Ombro_E: 'Peito', Braco_E: 'Ombro_E', Antebraco_E: 'Braco_E', Mao_E: 'Antebraco_E',
  Ombro_D: 'Peito', Braco_D: 'Ombro_D', Antebraco_D: 'Braco_D', Mao_D: 'Antebraco_D',
  Coxa_E: 'Quadril', Canela_E: 'Coxa_E', Pe_E: 'Canela_E', Coxa_D: 'Quadril', Canela_D: 'Coxa_D', Pe_D: 'Canela_D',
};
let stanceCache = null;
function getStance() {
  if (stanceCache) return stanceCache;
  const g = loadGLB(path.join(SRC, 'GLB', 'Punch_jab_left_2.glb')); const ss = sourceSampler(g); const sk = ss.sk; const s = ss.sample(0);
  const base = {};
  for (const [b, sb, child] of MAP) {
    const si = sk.idx[sb], ci = sk.idx[child];
    const dir = s.wp.pos[ci].clone().sub(s.wp.pos[si]); if (dir.lengthSq() < 1e-10) dir.set(0, 1, 0); dir.normalize();
    const align = new THREE.Quaternion().setFromUnitVectors(aim0[b], dir);
    base[b] = align.multiply(w0[b]).normalize();
  }
  stanceCache = base; return base;
}
// Smooth piecewise curve: env(p, [p0, v0, p1, v1, ...]).
function env(p, keys) {
  if (p <= keys[0]) return keys[1];
  for (let i = 0; i + 3 < keys.length; i += 2) {
    const a = keys[i], b = keys[i + 2];
    if (p <= b) { let x = (p - a) / Math.max(1e-6, b - a); x = x * x * (3 - 2 * x); return keys[i + 1] + (keys[i + 3] - keys[i + 1]) * x; }
  }
  return keys[keys.length - 1];
}
function procClip(name, dur, loop, fn) {
  const base = getStance(); const frames = Math.max(2, Math.round(dur * FPS) + 1); const out = [];
  const pInv = new THREE.Matrix4().copy(tRest[tk.par[tk.idx.Quadril]]).invert();
  const hip0 = tRestPos('Quadril');
  for (let f = 0; f < frames; f++) {
    const p = f / frames * (loop ? 1 : 1); const spec = fn(p, f / FPS) || {};
    const rot = spec.rot || {}; const D = {};
    for (const b of BONES) {
      const par = PARENT[b] ? D[PARENT[b]] : new THREE.Quaternion();
      const r = rot[b]; const q = r ? new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ')) : new THREE.Quaternion();
      D[b] = par.clone().multiply(q);
    }
    const W = {}; for (const b of BONES) W[b] = D[b].clone().multiply(base[b]).normalize();
    const locals = [];
    for (const b of BONES) {
      const pn = tk.nodes[tk.par[tk.idx[b]]] ? tk.nodes[tk.par[tk.idx[b]]].name : '';
      const pW = W[pn] || w0[pn] || tRestQ(pn);
      locals.push(pW.clone().invert().multiply(W[b]).normalize());
    }
    const hip = spec.hip || [0, 0, 0];
    const pNew = hip0.clone().add(new THREE.Vector3(hip[0], hip[1], hip[2]));
    out.push({ pos: pNew.clone().applyMatrix4(pInv).sub(tk.local[tk.idx.Quadril].p).toArray(), quats: locals.map((q) => q.toArray()) });
  }
  return { name, dur, loop, frames, out };
}
const SYNTH = [
  // Combat idle: guard up, small breathing and weight shift.
  procClip('stance', 2.4, true, (p) => { const s = Math.sin(p * Math.PI * 2), c = Math.cos(p * Math.PI * 2); return { hip: [0.015 * s, -0.012 + 0.012 * c, 0], rot: { Peito: [0.03 * s, 0.05 * c, 0], Braco_E: [-0.05 * s, 0, 0.03 * c], Braco_D: [0.05 * s, 0, 0.03 * c], Cabeca: [0.02 * c, 0.06 * s, 0] } }; }),
  // Uppercut: dip low, then drive up through the target with the right arm.
  procClip('uppercut', 0.66, false, (p) => { const w = env(p, [0, 0, 0.28, 1, 0.5, 0, 1, 0]); const h = env(p, [0, 0, 0.28, -0.2, 0.52, 0.07, 0.7, 0.01, 1, 0]); return { hip: [0, h, 0], rot: { Quadril: [env(p, [0, 0, 0.28, 0.22, 0.52, -0.16, 1, 0]), 0, 0], Peito: [env(p, [0, 0, 0.28, 0.2, 0.52, -0.05, 1, 0]), env(p, [0, 0, 0.28, 0.3, 0.52, -0.35, 1, 0]), 0], Braco_D: [env(p, [0, 0, 0.28, 0.35, 0.52, -1.45, 0.72, -1.3, 1, 0]), 0, 0], Antebraco_D: [env(p, [0, 0, 0.28, -0.3, 0.52, -1.0, 1, 0]), 0, 0], Braco_E: [env(p, [0, 0, 0.3, 0.35, 0.6, -0.2, 1, 0]), 0, 0], Antebraco_E: [-0.5 * w, 0, 0] } }; }),
  // Front kick: raise the right knee, then snap the leg straight forward.
  procClip('kick', 0.62, false, (p) => { const up = env(p, [0, 0, 0.3, 1, 0.5, 1, 0.72, 0.5, 1, 0]); const ext = env(p, [0, 0, 0.3, 0.15, 0.5, 1, 0.7, 0.4, 1, 0]); return { hip: [0, env(p, [0, 0, 0.5, 0.03, 1, 0]), env(p, [0, 0, 0.3, -0.05, 0.5, 0.1, 1, 0])], rot: { Quadril: [env(p, [0, 0, 0.3, 0.1, 0.5, -0.2, 1, 0]), 0, 0], Peito: [env(p, [0, 0, 0.3, 0.12, 0.5, 0.2, 1, 0]), 0, 0], Coxa_D: [-1.25 * up - 0.18 * ext, 0, 0], Canela_D: [-1.0 * up + 1.0 * ext, 0, 0], Pe_D: [0.45 * ext, 0, 0], Braco_E: [0.35 * up, 0, -0.3 * up], Braco_D: [0.4 * up, 0, 0.3 * up], Antebraco_D: [-0.4 * up, 0, 0] } }; }),
  // Leg sweep: drop low, swing the right leg across the ground.
  procClip('sweep', 0.8, false, (p) => { const dn = env(p, [0, 0, 0.25, 1, 0.62, 1, 1, 0]); const sw = env(p, [0, 0, 0.25, -0.9, 0.58, 1.0, 1, 0]); return { hip: [0, -0.36 * dn, 0], rot: { Quadril: [0.38 * dn, 0.25 * sw, -0.12 * dn], Peito: [0.18 * dn, 0.3 * sw, 0], Coxa_D: [-0.95 * dn - 0.15 * Math.abs(sw), 1.25 * sw, 0], Canela_D: [-0.25 * dn, 0, 0], Coxa_E: [-0.55 * dn, 0, -0.25 * dn], Canela_E: [0.9 * dn, 0, 0], Braco_E: [0.5 * dn, 0, -0.45 * dn], Braco_D: [0.35 * dn, 0, 0.4 * dn] } }; }),
  // Knee: pull the target down while driving the right knee up.
  procClip('knee', 0.6, false, (p) => { const k = env(p, [0, 0, 0.3, 0.25, 0.5, 1, 0.72, 0.85, 1, 0]); const pull = env(p, [0, 0, 0.3, 1, 0.6, 0.8, 1, 0]); return { hip: [0, 0.03 * k, 0.05 * k], rot: { Quadril: [-0.08 * k, 0, 0], Peito: [0.16 * k, -0.1 * k, 0], Coxa_D: [-1.35 * k, 0, 0], Canela_D: [-1.25 * k, 0, 0], Braco_E: [-0.55 * pull, -0.35 * pull, 0], Antebraco_E: [-0.6 * pull, 0, 0], Braco_D: [-0.5 * pull, 0.35 * pull, 0], Antebraco_D: [-0.6 * pull, 0, 0] } }; }),
  // Elbow: close in and drive the right elbow across.
  procClip('elbow', 0.52, false, (p) => { const e = env(p, [0, 0, 0.26, -0.35, 0.48, 1, 0.7, 0.85, 1, 0]); return { hip: [0, -0.03, 0.06 * e], rot: { Quadril: [0, -0.35 * e, 0], Peito: [0.1 * Math.abs(e), -0.6 * e, 0], Ombro_D: [0, -0.3 * e, 0], Braco_D: [-0.85 * Math.abs(e) + 0.3, -0.55, 0.3], Antebraco_D: [-1.7 * env(p, [0, 0.3, 0.26, 0.6, 0.48, 1, 0.7, 0.4, 1, 0]), 0, 0], Braco_E: [0.3, 0.2 * e, 0] } }; }),
  // Shove: both palms out, body weight behind them.
  procClip('shove', 0.56, false, (p) => { const e = env(p, [0, 0, 0.3, -0.25, 0.5, 1, 0.72, 0.9, 1, 0]); return { hip: [0, -0.04 * Math.max(0, e), 0.12 * Math.max(0, e)], rot: { Peito: [0.3 * e, 0, 0], Braco_E: [-1.25 * e, -0.25, -0.1], Braco_D: [-1.25 * e, 0.25, 0.1], Antebraco_E: [-0.5 * Math.max(0, e), 0, 0], Antebraco_D: [-0.5 * Math.max(0, e), 0, 0], Cabeca: [0.15 * e, 0, 0] } }; }),
  // Headbutt: lean back a little, then snap the head forward.
  procClip('headbutt', 0.62, false, (p) => { const h = env(p, [0, 0, 0.28, -0.5, 0.5, 1, 0.72, 0.8, 1, 0]); return { hip: [0, -0.05 * Math.max(0, h), 0.1 * Math.max(0, h)], rot: { Quadril: [0.2 * h, 0, 0], Peito: [0.35 * h, 0, 0], Pescoco: [0.3 * h, 0, 0], Cabeca: [0.35 * h, 0, 0], Braco_E: [0.4, -0.3, -0.2], Braco_D: [0.4, 0.3, 0.2], Antebraco_E: [-0.4, 0, 0], Antebraco_D: [-0.4, 0, 0] } }; }),
  // Dragging hold: bent forward, both arms down and back toward the body behind.
  procClip('dragIdle', 1.8, true, (p) => { const s = Math.sin(p * Math.PI * 2); return { hip: [0, -0.13 + 0.012 * s, -0.04], rot: { Quadril: [0.4 + 0.03 * s, 0.16 * s, 0], Peito: [0.2, -0.2 * s, 0], Pescoco: [-0.2, 0, 0], Braco_E: [0.85, 0.15, -0.25], Braco_D: [0.85, -0.15, 0.25], Antebraco_E: [-0.25, 0, 0], Antebraco_D: [-0.25, 0, 0], Coxa_E: [-0.3, 0, 0], Canela_E: [0.4, 0, 0], Coxa_D: [-0.1, 0, 0], Canela_D: [0.2, 0, 0] } }; }),
  // Hurt hold: hunched, one arm across the ribs, slow breathing.
  procClip('hurtHold', 2.0, true, (p) => { const s = Math.sin(p * Math.PI * 2); return { hip: [0, -0.06 + 0.008 * s, 0], rot: { Quadril: [0.22, 0.1, 0.06], Peito: [0.16 + 0.03 * s, -0.15, 0.12], Pescoco: [0.1, 0, 0], Braco_E: [-0.35, -0.7, 0.25], Antebraco_E: [-0.9, 0, -0.2], Braco_D: [0.35, 0.1, 0.15], Cabeca: [0.1 + 0.03 * s, 0, 0], Coxa_E: [-0.15, 0, 0], Canela_E: [0.25, 0, 0] } }; }),
];

// ── Encode + write chunks ────────────────────────────────────────────────
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/^pack\d+\.txt$/.test(f)) fs.unlinkSync(path.join(OUT, f));
const chunks = []; let cur = { meta: [], arrs: [], bytes: 0 };
const allMeta = [];
const FRAME_B = 6 + BONES.length * 4; // int16 hips delta + int8 quaternion per bone
const ALL = [...CLIPS.map((c) => ({ kind: 'src', clip: c })), ...SYNTH.map((c) => ({ kind: 'proc', clip: c }))];
for (const { kind, clip } of ALL) {
  const r = kind === 'src' ? retargetClip(clip) : clip;
  const arr = new ArrayBuffer(r.frames * FRAME_B);
  const i16 = new Int16Array(arr), i8 = new Int8Array(arr);
  for (let f = 0; f < r.frames; f++) {
    const fr = r.out[f];
    const p16 = (f * FRAME_B) >> 1; // hips delta sits at the start of each frame
    i16[p16] = Math.round(fr.pos[0] * 10000); i16[p16 + 1] = Math.round(fr.pos[1] * 10000); i16[p16 + 2] = Math.round(fr.pos[2] * 10000);
    for (let b = 0; b < BONES.length; b++) { const q = fr.quats[b]; const qo = f * FRAME_B + 6 + b * 4; for (let c = 0; c < 4; c++) i8[qo + c] = Math.round(q[c] * 127); }
  }
  const meta = { name: r.name, frames: r.frames, dur: +r.dur.toFixed(3), loop: r.loop };
  allMeta.push(meta);
  console.log(clip.name.padEnd(10), 'frames', String(r.frames).padStart(3), 'dur', r.dur.toFixed(2), 'bytes', arr.byteLength);
  // Each chunk is encoded as ONE buffer, so there is no base64 padding between clips.
  if (cur.bytes + arr.byteLength > CHUNK && cur.meta.length) { chunks.push(cur); cur = { meta: [], arrs: [], bytes: 0 }; }
  cur.meta.push(meta); cur.arrs.push(arr); cur.bytes += arr.byteLength;
}
if (cur.meta.length) chunks.push(cur);
chunks.forEach((c, i) => {
  const header = JSON.stringify({ v: 1, fps: FPS, bones: BONES, clips: c.meta });
  const all = new Uint8Array(c.bytes); let o = 0;
  for (const a of c.arrs) { all.set(new Uint8Array(a), o); o += a.byteLength; }
  // Base64 in wrapped lines (the loader strips the line breaks).
  const b64 = Buffer.from(all.buffer).toString('base64');
  const lines = []; for (let k = 0; k < b64.length; k += 1500) lines.push(b64.slice(k, k + 1500));
  fs.writeFileSync(path.join(OUT, `pack${i}.txt`), header + '\n' + lines.join('\n') + '\n');
  console.log('wrote', path.join(OUT, `pack${i}.txt`), fs.statSync(path.join(OUT, `pack${i}.txt`)).size, 'bytes', c.meta.map((m) => m.name).join(','));
});
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ v: 1, fps: FPS, chunks: chunks.length, clips: allMeta }));
