// Downloads the extra CC0 models that are not stored in this repository (see public/models/CREDITS.md).
// The list lives in scripts/models.json: every file comes from a pinned GitHub commit and is checked against
// its SHA-256, so every build gets exactly the same bytes. Files that are already present and correct are skipped.
// Runs before `npm run dev` and `npm run build` (npm "pre" scripts). A file that cannot be fetched is skipped
// with a warning: the game falls back to its built-in models for that piece.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models');
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'scripts', 'models.json'), 'utf8'));
// Extra CC0 car models (the dealer car list): a second, smaller manifest added to the same list.
const CARS = JSON.parse(readFileSync(join(ROOT, 'scripts', 'cars.json'), 'utf8'));
for (const [rel, spec] of Object.entries(CARS.files)) MANIFEST.files[rel] = [...spec, CARS.source];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function isGood(path, bytes, hash) {
  try {
    const buf = readFileSync(path);
    return buf.length === bytes && sha256(buf) === hash;
  } catch {
    return false;
  }
}

// rel = local path under public/models (for example 'characters/team_director_marta.glb').
// spec = [path inside the source repository, bytes, sha256].
async function fetchOne(rel, [src, bytes, hash, base]) {
  const dest = join(OUT, rel);
  if (isGood(dest, bytes, hash)) return 'cached';
  const folder = rel.split('/')[0];
  const url = (base || MANIFEST.sources[folder]) + src;
  // The raw GitHub host drops a connection now and then under parallel load: try each file up to 3 times.
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length !== bytes || sha256(buf) !== hash) {
        throw new Error(`checksum mismatch for ${url} (got ${buf.length} bytes)`);
      }
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
      return 'downloaded';
    } catch (err) {
      lastErr = err;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw lastErr;
}

let downloaded = 0;
let cached = 0;
const failed = [];
await Promise.all(Object.entries(MANIFEST.files).map(async ([rel, spec]) => {
  try {
    const how = await fetchOne(rel, spec);
    if (how === 'downloaded') downloaded++;
    else cached++;
  } catch (err) {
    failed.push(rel);
    console.warn(`fetch-models: ${rel} not available (${err.message})`);
  }
}));
console.log(`fetch-models: ${downloaded} downloaded, ${cached} already present${failed.length ? `, ${failed.length} missing` : ''}`);
