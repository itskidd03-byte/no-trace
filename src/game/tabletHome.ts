// Shared live data for the tablet home screen. The HTML tablet (tablet.ts) and the 3D wall screen
// (tablet3d.ts) both read the tile sub lines, tags and the lights-out flag from here, so the two
// screens show the same values and cannot drift apart.
import { commissaryOpen } from './commissary';
import { formatTime } from './state';
import { infoGame, mailUnread } from './tabletInfo';
import { getPreorder } from './tabletShop';
import { hasGame } from './tabletSave';
import { lightsOut } from './tabletLife';
import type { Game } from './game';

export interface HomeTile { sub: string; tag: string }
export interface HomeData { services: Record<string, HomeTile>; inProgress: Record<string, boolean>; lightsOut: boolean }

const money = (n: number): string => '$' + (Number.isFinite(n) ? n : 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tile = (sub: string, tag = ''): HomeTile => ({ sub, tag });

/**
 * Next thing on the day for the Schedule tile: solitary or a lockdown, a count that is running,
 * the next count when it is near, or lights out (22:00) / lights on (06:00).
 */
function nextOnSchedule(g: Game): string {
  const s = g.state; const now = s.time; const abs = now.day * 1440 + now.minutes;
  const ai = s.expansion?.prisonAi;
  if (s.player.prison && s.player.prison.solitaryUntil > abs) return 'Solitary';
  if (ai && ai.lockdownUntil > abs) return 'Lockdown';
  if (ai?.count) return ai.count.kind === 'search' ? 'Search now' : 'Count now';
  if (ai && ai.nextCountAt > abs && ai.nextCountAt - abs <= 240) return `Count ${formatTime(ai.nextCountAt % 1440)}`;
  return lightsOut() ? `Lights on ${formatTime(6 * 60)}` : `Lights out ${formatTime(22 * 60)}`;
}

/** The live home-screen values: service tile text, saved games and the lights-out flag. */
export function homeData(): HomeData {
  const services: Record<string, HomeTile> = {
    commissary: tile('Order window'), mail: tile('Letters'), ledger: tile('Trust account'), schedule: tile('Hours & count'),
  };
  const inProgress: Record<string, boolean> = { solitaire: false, spades: false, chess: false, draughts: false, dice: false };
  let lo = false;
  try {
    const g = infoGame();
    if (g) {
      const now = g.state.time.minutes;
      const pre = getPreorder().length; const unread = mailUnread(); const open = commissaryOpen(now);
      lo = lightsOut();
      services.commissary = tile(pre ? `${pre} on pre-order` : open ? 'Window open' : 'Window shut');
      services.mail = tile(unread ? `${unread} unread` : 'Letters', unread ? `${unread} new` : '');
      services.ledger = tile(money(g.state.player?.cash ?? 0));
      services.schedule = tile(nextOnSchedule(g));
    }
  } catch { /* not bound yet: the default tile text stays */ }
  for (const id of Object.keys(inProgress)) { try { inProgress[id] = hasGame(id); } catch { inProgress[id] = false; } }
  return { services, inProgress, lightsOut: lo };
}
