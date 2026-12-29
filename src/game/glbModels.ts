// Public entry point of the GLB model library (CC0 — see public/models/CREDITS.md).
// Buildings live in glbBuildings.ts, people in glbCharacters.ts (+ glbStyles.ts, glbGear.ts).
// If a model is not loaded (offline, blocked, old browser), the game falls back to its built-in procedural models.
import { preloadGlbBuildings, buildingCount } from './glbBuildings';
import { preloadGlbCharacters, characterCount } from './glbCharacters';

export { BUILDING_MODELS, glbBuildingFor, createGlbBuildingMesh } from './glbBuildings';
export { CHARACTER_MODELS, createGlbHumanoid } from './glbCharacters';

let preloadPromise: Promise<void> | null = null;

/** Load every GLB building and person once. Never rejects: a failed file only disables that model. */
export function preloadGlbModels(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all([preloadGlbBuildings(), preloadGlbCharacters()]).then(() => {
    const [b, bt] = buildingCount(); const [c, ct] = characterCount();
    console.info(`[models] loaded ${b}/${bt} buildings, ${c}/${ct} characters`);
  });
  return preloadPromise;
}
