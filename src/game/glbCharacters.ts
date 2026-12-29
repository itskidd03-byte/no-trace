// CC0 GLB people: rigged, animated low-poly characters (see public/models/CREDITS.md).
// If a model is not loaded (offline, blocked, old browser), the caller falls back to its built-in modelled rig.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { HumanoidRig, HumanoidStyle, HumanoidPose, HumanoidExpression } from './humanoid';
import type { Appearance } from './types';
import { CHARACTER_MODELS, STYLE_MODELS } from './glbStyles';
import { STYLE_GEAR, addUniformGear } from './glbGear';

export { CHARACTER_MODELS } from './glbStyles';

interface CharProto { scene: THREE.Group; clips: THREE.AnimationClip[]; height: number; }
const charProtos = new Map<string, CharProto>();

function pick<T>(arr: T[], n: number): T { return arr[Math.abs(Math.floor(n)) % arr.length]; }

/** Load every GLB person once. Never rejects: a failed file only disables that model. */
export async function preloadGlbCharacters(): Promise<void> {
  const loader = new GLTFLoader();
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  const load = (url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> =>
    new Promise((resolve, reject) => { loader.load(url, (g) => resolve({ scene: g.scene as THREE.Group, animations: g.animations }), undefined, (e) => reject(e)); });
  await Promise.all(CHARACTER_MODELS.map((id) => {
    // characters-opt holds the build-time re-packed copy (unused shape keys removed); the original is the fallback.
    return load(`${base}models/characters-opt/${id}.glb`).catch(() => load(`${base}models/characters/${id}.glb`)).then((gltf) => {
      const scene = gltf.scene; scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      charProtos.set(id, { scene, clips: gltf.animations, height: Math.max(1.4, box.max.y - box.min.y) });
    }).catch((e) => console.warn('[models] character not loaded:', id, e));
  }));
}
/** [loaded, total] characters. */
export function characterCount(): [number, number] { return [charProtos.size, CHARACTER_MODELS.length]; }

// GLB animation names (from the library, in Portuguese): parado=idle, andar=walk, correr=run, sentar=sit,
// empurrar=push, torcer=cheer, comemorar=celebrate, acenar=wave, apontar=point, pular=jump.
const A_IDLE = 'parado', A_WALK = 'andar', A_RUN = 'correr', A_SIT = 'sentar', A_PUSH = 'empurrar', A_CHEER = 'torcer', A_POINT = 'apontar', A_WAVE = 'acenar';
const POSE_CLIP: Record<string, string> = {
  sit: A_SIT, work: A_PUSH, carry: A_PUSH, push: A_PUSH, attack: A_POINT, interact: A_POINT, inspect: A_POINT, searchHigh: A_POINT,
  surrender: A_CHEER, wave: A_WAVE, point: A_POINT,
};

/** Build a rigged, animated character from a GLB person, or null when this style has no model. */
export function createGlbHumanoid(appearance: Appearance, style: HumanoidStyle, seed = 0): HumanoidRig | null {
  const list = STYLE_MODELS[style];
  if (!list) return null;
  const avail = list.filter((id) => charProtos.has(id));
  if (!avail.length) return null;
  const proto = charProtos.get(pick(avail, seed))!;
  let model: THREE.Group;
  try { model = skeletonClone(proto.scene) as THREE.Group; } catch { return null; }

  const group = new THREE.Group();
  const body = new THREE.Group(); body.name = 'glb-body'; group.add(body);
  const hScale = Math.min(1.12, Math.max(0.86, appearance.height || 1));
  // Uniform styles: add the game's own gear (cap, vest, badge, coat...) to the bones before the height scale is set.
  if (STYLE_GEAR[style]) {
    const nb = new THREE.Box3().setFromObject(model);
    addUniformGear(style, model, nb);
  }
  model.scale.setScalar(hScale);
  const mats: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = false;
    // Skinned meshes move with their bones, so their bind-pose bounds cannot be used for culling.
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    const src = m.material as THREE.Material;
    const cloned = src.clone(); mats.push(cloned); m.material = cloned;
  });
  body.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of proto.clips) actions.set(clip.name, mixer.clipAction(clip));
  const idle = actions.get(A_IDLE) ?? actions.values().next().value as THREE.AnimationAction | undefined;
  if (!idle) return null;

  // Right hand marker: held items (only used for the player rig, which is procedural) would hang here.
  const armR = new THREE.Group(); armR.name = 'armR'; group.add(armR);
  const hand = model.getObjectByName('Mao_D') as THREE.Object3D | null;
  const tmp = new THREE.Vector3();

  let pose: HumanoidPose = 'stand';
  let expression: HumanoidExpression = 'neutral';
  let currentName: string | null = null;
  let currentAction: THREE.AnimationAction | null = null;

  const play = (name: string, timeScale: number): void => {
    if (currentName === name) { if (currentAction) currentAction.timeScale = timeScale; return; }
    const next = actions.get(name) ?? idle;
    next.reset(); next.timeScale = timeScale; next.setLoop(THREE.LoopRepeat, Infinity); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (currentAction && currentAction !== next) next.crossFadeFrom(currentAction, 0.2, false);
    currentAction = next; currentName = name;
  };

  const rig: HumanoidRig = {
    group, body, armR, height: 1.8 * hScale, eyeHeight: 1.68 * hScale, style,
    get pose() { return pose; },
    setPose(p) { pose = p; },
    get expression() { return expression; },
    setExpression(e) { expression = e; },
    update(dt, speed) {
      if (speed > 0.2) {
        if (speed > 2.9) play(A_RUN, Math.min(1.7, Math.max(0.7, speed / 3.3)));
        else play(A_WALK, Math.min(1.9, Math.max(0.6, speed / 1.37)));
      } else {
        play(POSE_CLIP[pose] ?? A_IDLE, 1);
      }
      mixer.update(dt);
      if (hand) { hand.getWorldPosition(tmp); group.worldToLocal(tmp); armR.position.copy(tmp); }
    },
    setOutfit(newStyle, newSeed = seed) {
      rig.style = newStyle; void newSeed;
    },
    setOpacity(o) {
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        mat.transparent = o < 1; mat.opacity = o; mat.depthWrite = o >= 1; mat.needsUpdate = true;
      }
    },
    dispose() {
      mixer.stopAllAction();
      for (const m of mats) m.dispose();
      rig.group.removeFromParent();
    },
  };
  rig.update(0, 0);
  return rig;
}

