// Downloads the extra CC0 models that are not stored in this repository (see public/models/CREDITS.md).
// Each file comes from a pinned GitHub commit and is checked against its SHA-256, so every build gets
// exactly the same bytes. Files that are already present and correct are skipped.
// Runs before `npm run dev` and `npm run build` (npm "pre" scripts). A file that cannot be fetched is
// skipped with a warning: the game falls back to its built-in models for that piece.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models');

const SOURCES = {
  characters: 'https://raw.githubusercontent.com/kayquer/low-poly-characters-rigged-animated/06fb177e7936275010dcd2523a1db0b0ff236b26/models/',
  buildings: 'https://raw.githubusercontent.com/kayquer/kit-cidade-lowpoly/7936e2e069c0dee5804eff67b023a3f982af415d/models/',
};

// local path -> [path inside the source repository, bytes, sha256]
const FILES = {
  'characters/co_driver_caetano.glb': ['co_driver_caetano.glb', 348680, '7df724fe8ae02eff6f82a853864acb3fa2ff9623d2b05fd086e6a5ddb90c5b59'],
  'characters/co_driver_fiona.glb': ['co_driver_fiona.glb', 372096, 'f921e30c462382cac674feb67683c166d3e1246b63915bc44375630067d22fb5'],
  'characters/co_driver_ines.glb': ['co_driver_ines.glb', 369060, '569b14248b5085e4b69a0674b5fc70a34d2bfb02e2d366718a5a4fc104c02a21'],
  'characters/co_driver_lucia.glb': ['co_driver_lucia.glb', 338372, 'e94c349e06dc6be1dafcd806438e47198b110a2e6e087742b1f6d6c5a1560f60'],
  'characters/driver_academy_head_rafa.glb': ['driver_academy_head_rafa.glb', 338676, 'c6138ba16d20ec287de03e63fa3f8f19227469a54c1387f43184d25b291d9de0'],
  'characters/head_mechanic_dito.glb': ['head_mechanic_dito.glb', 317216, '33f42b1120b5843c8aadd5976c378d98e323f19c24ed97d0546600f22cb1583d'],
  'characters/mentor_zelia.glb': ['mentor_zelia.glb', 376496, 'f8861a75b8ebf33e8d837e49adac2ebb74079f65732d8ea4e482bd5e110ba33d'],
  'characters/privateer_team_founder_tiao.glb': ['privateer_team_founder_tiao.glb', 334112, '042dd4aebd0327f99da9128ef89e2331b628ab2ca82fc69179b03540730fd2fd'],
  'characters/radio_host_lu.glb': ['radio_host_lu.glb', 352124, '98bacd3987f6e506035f288b6252e3374430b6c02f22cc6cccb6db92a9b01a9b'],
  'characters/rally_driver_man_07.glb': ['rally_driver_man_07.glb', 368696, '1827945d2517998f5b17de0a030b458ab1b02b752fb740ea1bd72fa580213f9a'],
  'characters/rally_driver_woman_01.glb': ['rally_driver_woman_01.glb', 375756, 'b03f01ece991808f3e20b571a4bb6289406ebe7382469336c3120036318b042d'],
  'characters/rally_driver_woman_08.glb': ['rally_driver_woman_08.glb', 369804, '89609bff19c191eb41970f3e534ed0f2c24dd9dbad8b751dc80a0efa4f76d3af'],
  'characters/rival_driver_breno.glb': ['rival_driver_breno.glb', 339228, '347b4442334f9bf6e85da4ca57253663aba334cbdcf8699c364ff47665525ca1'],
  'characters/rival_team_owner_augusto.glb': ['rival_team_owner_augusto.glb', 340928, 'a24e161c9628f5148e3aeb33bbe8a5fe07ce2fd56ac5e1befdc4514b6bfd2216'],
  'characters/team_boss_rosa.glb': ['team_boss_rosa.glb', 341860, '3b409634429d2dec7fffc9d7713a1c7d8732df0c9d434f100dcdb1ce8650b70e'],
  'characters/team_director_marta.glb': ['team_director_marta.glb', 340508, 'fa486f935ef0b6cc5b3e86c1ba7090e2e82143e50c94bff17140fa14210268a2'],
  'buildings/aeroporto.glb': ['transporte/aeroporto.glb', 95028, 'a4045b0b31e803f0b7b67ba964f0cc4e2676e9f727a6d5d66cdb65f18fd07cb7'],
  'buildings/banco.glb': ['comercial/banco.glb', 46040, '1cc5fefc04660df53d3debc6d56251e37d898668d53ecdda0804ae9570f2fe37'],
  'buildings/galeria_salas.glb': ['comercial/galeria_salas.glb', 79560, '03c25cfac1001620c29e9d03b903b162e97f387cd15efeaddaf79b611a7bf7d1'],
  'buildings/hotel.glb': ['comercial/hotel.glb', 63264, '7ab9cda8262684bc3669536bd1d3a40fa92738fbcb0a0441cc614dc3fd6b374e'],
  'buildings/posto_saude.glb': ['publicos/posto_saude.glb', 51928, '92c40cc8259b1b730339382a9ad019b48f9bf66a8a85f16ba0dbdb4d3186bdc0'],
  'buildings/rodoviaria.glb': ['transporte/rodoviaria.glb', 87468, 'e40cfdef674385e1f471f8879b18d719cad208ebdc1ac173a3fede113cf12533'],
};

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function isGood(path, bytes, hash) {
  try {
    const buf = readFileSync(path);
    return buf.length === bytes && sha256(buf) === hash;
  } catch {
    return false;
  }
}

async function fetchOne(rel, [src, bytes, hash]) {
  const dest = join(OUT, rel);
  if (isGood(dest, bytes, hash)) return 'cached';
  const folder = rel.split('/')[0];
  const url = SOURCES[folder] + src;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length !== bytes || sha256(buf) !== hash) {
    throw new Error(`checksum mismatch for ${url} (got ${buf.length} bytes)`);
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, buf);
  return 'downloaded';
}

let downloaded = 0;
let cached = 0;
const failed = [];
await Promise.all(Object.entries(FILES).map(async ([rel, spec]) => {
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
