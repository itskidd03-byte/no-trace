// Re-packs every character GLB into a smaller copy for the browser: public/models/characters-opt/<name>.glb.
// The people carry shape keys (morph targets) that the game never uses. This script drops only that data and
// rebuilds the buffer tables; the base mesh, skeleton, skin weights, animations and the texture are copied byte
// for byte. The game loads characters-opt first and falls back to public/models/characters/<name>.glb if a file
// is missing. Runs before `npm run dev` and `npm run build` (npm "pre" scripts).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models');

function stripMorphTargets(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  if ((json.meshes ?? []).every((m) => m.primitives.every((p) => !p.targets))) return buf; // nothing to drop
  const binLen = buf.readUInt32LE(20 + jsonLen);
  const bin = buf.subarray(28 + jsonLen, 28 + jsonLen + binLen);

  // Accessors that the game reads: base mesh attributes, indices, skin matrices and animation samplers.
  const usedAcc = new Set();
  for (const m of json.meshes ?? []) for (const prim of m.primitives) {
    for (const v of Object.values(prim.attributes ?? {})) usedAcc.add(v);
    if (prim.indices !== undefined) usedAcc.add(prim.indices);
  }
  for (const sk of json.skins ?? []) if (sk.inverseBindMatrices !== undefined) usedAcc.add(sk.inverseBindMatrices);
  for (const an of json.animations ?? []) for (const sm of an.samplers) { usedAcc.add(sm.input); usedAcc.add(sm.output); }

  const accMap = new Map();
  const newAccessors = [];
  json.accessors = (json.accessors ?? []).filter((acc, i) => {
    if (!usedAcc.has(i)) return false;
    accMap.set(i, newAccessors.length);
    newAccessors.push(acc);
    return true;
  });

  const viewMap = new Map();
  const newViews = [];
  const chunks = [];
  let offset = 0;
  const addView = (oldIdx) => {
    if (viewMap.has(oldIdx)) return viewMap.get(oldIdx);
    const bv = json.bufferViews[oldIdx];
    const start = bv.byteOffset ?? 0;
    const bytes = bin.subarray(start, start + bv.byteLength);
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    chunks.push(bytes);
    const nv = { buffer: 0, byteOffset: offset, byteLength: bv.byteLength };
    if (bv.byteStride !== undefined) nv.byteStride = bv.byteStride;
    if (bv.target !== undefined) nv.target = bv.target;
    offset += bytes.length;
    viewMap.set(oldIdx, newViews.length);
    newViews.push(nv);
    return newViews.length - 1;
  };
  for (const acc of json.accessors) {
    if (acc.sparse) throw new Error('sparse accessor not supported');
    if (acc.bufferView !== undefined) acc.bufferView = addView(acc.bufferView);
  }
  for (const img of json.images ?? []) if (img.bufferView !== undefined) img.bufferView = addView(img.bufferView);
  for (const m of json.meshes ?? []) {
    delete m.weights;
    for (const prim of m.primitives) { delete prim.targets; if (prim.extras) delete prim.extras.targetNames; }
  }
  for (const n of json.nodes ?? []) delete n.weights;
  for (const sk of json.skins ?? []) if (sk.inverseBindMatrices !== undefined) sk.inverseBindMatrices = accMap.get(sk.inverseBindMatrices);
  for (const m of json.meshes ?? []) for (const prim of m.primitives) {
    for (const k of Object.keys(prim.attributes ?? {})) prim.attributes[k] = accMap.get(prim.attributes[k]);
    if (prim.indices !== undefined) prim.indices = accMap.get(prim.indices);
  }
  for (const an of json.animations ?? []) for (const sm of an.samplers) { sm.input = accMap.get(sm.input); sm.output = accMap.get(sm.output); }
  json.bufferViews = newViews;

  const binPad = (4 - (offset % 4)) % 4;
  if (binPad) { chunks.push(Buffer.alloc(binPad)); offset += binPad; }
  json.buffers = [{ byteLength: offset }];
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binBuf = Buffer.concat(chunks, offset);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, jsonBuf, bh, binBuf]);
}

const CHAR_DIR = join(OUT, 'characters');
const OPT = join(OUT, 'characters-opt');
const characterIds = readdirSync(CHAR_DIR).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();

mkdirSync(OPT, { recursive: true });
let optBefore = 0, optAfter = 0, optCount = 0;
for (const id of characterIds) {
  const rel = `characters/${id}.glb`;
  try {
    const src = join(OUT, rel);
    const before = readFileSync(src);
    const after = stripMorphTargets(before);
    writeFileSync(join(OPT, `${id}.glb`), after);
    optBefore += before.length; optAfter += after.length; optCount++;
  } catch (err) {
    console.warn(`optimize: ${rel} left as is (${err.message})`);
  }
}
if (optCount) {
  const saved = Math.round((1 - optAfter / optBefore) * 100);
  console.log(`optimize: ${optCount} characters re-packed without unused shape keys, ${(optAfter / 1048576).toFixed(1)} MB instead of ${(optBefore / 1048576).toFixed(1)} MB (-${saved}%)`);
}
