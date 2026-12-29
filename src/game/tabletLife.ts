// The wall tablet in prison life: time passes while you play, the first game of each day eases
// stress a little, and the tablet can be lost. Guards take it during a shakedown or lockdown, and
// they take it if they catch you using it after lights out. A lost tablet is back the next day.
import type { Game } from './game';
import { absMinute, pushLog } from './state';
import { tabletData, tabletCommit } from './tabletSave';

let game: Game | null = null;

export function bindLife(g: Game): void { game = g; }

const LIGHTS_OUT = 22 * 60;
const LIGHTS_ON = 6 * 60;

/** True during lights out: 22:00 to 06:00. */
export function lightsOut(): boolean {
  if (!game) return false;
  const m = game.state.time.minutes;
  return m >= LIGHTS_OUT || m < LIGHTS_ON;
}

/** Play one move or one round: the clock moves on, and the first game of the day eases stress. */
export function played(minutes = 1): void {
  const g = game; if (!g || !g.playing) return;
  try {
    const gm = g as unknown as { advanceTime?: (m: number, o?: { passive?: boolean }) => void };
    if (minutes > 0) gm.advanceTime?.(minutes, { passive: true });
    const t = tabletData(); const day = g.state.time.day;
    if (t.reliefDay !== day) {
      t.reliefDay = day;
      const n = g.state.player.needs; const before = n.stress;
      n.stress = Math.max(0, n.stress - 4);
      const cut = Math.round((before - n.stress) * 10) / 10;
      if (cut > 0) g.ui.toast(`The games take the edge off the block. Stress -${cut.toFixed(1)}.`, 'good');
      tabletCommit();
    }
  } catch { /* the clock is optional for tablet play */ }
}

/** True while the tablet is confiscated (it comes back the next day). */
export function tabletLost(): boolean {
  if (!game) return false;
  const lost = tabletData().lost as { day: number; reason: string } | undefined;
  return !!lost && lost.day === game.state.time.day;
}

/** Drop a loss from an earlier day, so the tablet is back on the wall. */
export function expireLoss(): void {
  const g = game; if (!g) return;
  const t = tabletData(); const lost = t.lost as { day: number; reason: string } | undefined;
  if (lost && lost.day < g.state.time.day) { delete t.lost; tabletCommit(); }
}

function lose(reason: string): void {
  const g = game!;
  tabletData().lost = { day: g.state.time.day, reason };
  pushLog(g.state, reason, 'bad');
  tabletCommit();
}

/**
 * Check what happens when the player tries to open the tablet now.
 * 'shakedown': guards take it for the search (lockdown or cell search is on). The tablet is lost for today.
 * 'lights': a guard sees the screen after lights out. The tablet is lost for today and the player is caught.
 * 'ok': the tablet opens.
 */
export function openingRisk(): 'ok' | 'shakedown' | 'lights' {
  const g = game; if (!g || !g.playing) return 'ok';
  const s = g.state; const abs = absMinute(s);
  const ai = s.expansion?.prisonAi as { lockdownUntil?: number; search?: unknown } | undefined;
  if (ai && ((ai.lockdownUntil ?? 0) > abs || ai.search)) {
    lose('Guards took the wall tablet for the shakedown. It will be back tomorrow.');
    g.ui.toast('Guards take the tablet for the shakedown. It is back tomorrow.', 'bad');
    return 'shakedown';
  }
  if (lightsOut()) {
    const gm = g as unknown as { anyGuardSpots?: (r: number) => boolean; caughtByGuard?: (r: string) => Promise<void> };
    const seen = gm.anyGuardSpots ? gm.anyGuardSpots.call(g, 14) : false;
    if (seen) {
      lose('Your tablet was confiscated: caught using it after lights out.');
      if (gm.caughtByGuard) void gm.caughtByGuard.call(g, 'Caught using a tablet after lights out');
      return 'lights';
    }
  }
  return 'ok';
}

/** The reason the tablet is lost today, or '' when it is on the wall. */
export function lostReason(): string {
  if (!game) return '';
  const lost = tabletData().lost as { day: number; reason: string } | undefined;
  return lost && lost.day === game.state.time.day ? lost.reason : '';
}
