// Real GLB interior props (CC0, from the "Race Track & Street Props Low Poly 3D" pack — see public/models/CREDITS.md).
// The files live in public/models/props/ and are downloaded at build time into the game.
// A prop that is not loaded yet (or failed to load) returns null, and the room simply skips it:
// the built-in code-built furniture still fills the room.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const PROP_MODELS = [
  'armchair', 'glass_coffee_table', 'potted_plant',
  'office_chair', 'bar_stool', 'plastic_chair', 'folding_table', 'rope_stanchion',
  'cardboard_box', 'cardboard_box_stack', 'market_crate_fruit',
  'bottle_crate', 'tire_rack', 'tire_stack_3', 'tool_cart', 'wheel_display_stand',
  'wooden_barrel', 'metal_drum_blue', 'water_jug', 'cooler_box',
];

interface PropProto { group: THREE.Group; size: THREE.Vector3; }

const protos = new Map<string, PropProto>();
let started = false;

function modelBase(): string {
  return ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
}

/** Start loading the prop GLB files once, in the background. Never rejects: a missing file only disables that prop. */
export function preloadGlbProps(): void {
  if (started) return;
  started = true;
  const loader = new GLTFLoader();
  const base = modelBase();
  const jobs: Promise<void>[] = [];
  for (const name of PROP_MODELS) {
    jobs.push(new Promise<void>((resolve) => {
      loader.load(`${base}models/props/${name}.glb`, (gltf) => {
        const scene = gltf.scene as THREE.Group;
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(scene);
        const size = box.getSize(new THREE.Vector3());
        // Normalise every prop the same way: centred on x/z and standing on y = 0, so callers place it by its floor point.
        scene.position.x -= (box.min.x + box.max.x) / 2;
        scene.position.y -= box.min.y;
        scene.position.z -= (box.min.z + box.max.z) / 2;
        scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const group = new THREE.Group();
        group.name = 'glb-prop-' + name;
        group.add(scene);
        protos.set(name, { group, size });
        resolve();
      }, undefined, () => resolve());
    }));
  }
  void Promise.all(jobs).then(() => {
    console.info(`[props] loaded ${protos.size}/${PROP_MODELS.length} props`);
  });
}

/** True when this prop has loaded and can be placed. */
export function hasGlbProp(name: string): boolean {
  return protos.has(name);
}

/**
 * A fresh copy of a loaded prop, or null when the prop is not loaded.
 * Geometry and materials are shared with the prototype, so copies cost no extra GPU memory.
 * With maxDim, a prop whose largest footprint side is bigger than that is scaled down to fit.
 */
export function createGlbProp(name: string, maxDim?: number): THREE.Group | null {
  const proto = protos.get(name);
  if (!proto) return null;
  const g = proto.group.clone(true);
  if (maxDim && maxDim > 0) {
    const widest = Math.max(proto.size.x, proto.size.z, 0.01);
    if (widest > maxDim) g.scale.setScalar(maxDim / widest);
  }
  return g;
}
