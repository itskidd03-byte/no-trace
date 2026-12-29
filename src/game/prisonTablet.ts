// Thin wrapper around prison.ts: the cell block is built exactly as before, then the decoration pass runs
// (pipes, grates, cell details, guard kit, signs, room dressing) and is merged back down, then the wall
// tablet in the player's cell is added (mesh + interactable). vite.config.ts points './prison' imports at
// this file; it imports the original through a different path ('../game/prison'), so there is no loop.
import { buildPrison as buildBasePrison, type PrisonBuildResult } from '../game/prison';
import { addCellTablet } from './tablet3d';
import { addPrisonDecor } from './prisonDecor';
import { mergeTree } from './worldkit';

export type { PrisonBuildResult };

export function buildPrison(cb: Parameters<typeof buildBasePrison>[0]): PrisonBuildResult {
  const res = buildBasePrison(cb);
  addPrisonDecor(res.prison.root, res.tunnel.root, res.prison.colliders);
  mergeTree(res.prison.root); mergeTree(res.tunnel.root);
  addCellTablet(res.prison);
  return res;
}
