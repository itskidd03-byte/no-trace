// Thin wrapper around prison.ts: the cell block is built exactly as before, then the wall tablet in the
// player's cell is added (mesh + interactable). vite.config.ts points './prison' imports at this file; it
// imports the original through a different path ('../game/prison'), so there is no loop.
import { buildPrison as buildBasePrison, type PrisonBuildResult } from '../game/prison';
import { addCellTablet } from './tablet3d';

export type { PrisonBuildResult };

export function buildPrison(cb: Parameters<typeof buildBasePrison>[0]): PrisonBuildResult {
  const res = buildBasePrison(cb);
  addCellTablet(res.prison);
  return res;
}
