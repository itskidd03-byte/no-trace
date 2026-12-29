// Tablet data lives in the character's save (state.flags.tablet). It is saved with the state, so it
// follows the character through autosave, manual save slots and cloud saves, and never mixes two
// characters. Games saved per browser by earlier versions are moved in once, on first open.
// If storage is blocked or full, games still play but are not kept.
export type TabGame = 'solitaire' | 'spades' | 'chess' | 'draughts' | 'dice';

interface TabletGameRef {
  state: { flags: Record<string, any>; seed?: number; createdAt?: number };
  saveAuto(): void;
}

let game: TabletGameRef | null = null;
const OLD_PREFIX = 'notrace_tablet_2_';

/** The tablet's data block inside the current save. */
export function tabletData(): Record<string, any> {
  if (!game) return { games: {} }; // not bound yet: a throw-away block, nothing is saved
  const f = game.state.flags;
  if (!f.tablet || typeof f.tablet !== 'object') f.tablet = {};
  const t = f.tablet as Record<string, any>;
  if (!t.games || typeof t.games !== 'object') t.games = {};
  return t;
}

/** Write the character's state now, so tablet changes reach the save at once. */
export function tabletCommit(): void {
  try { game?.saveAuto(); } catch { /* the game reports failed autosaves itself */ }
}

/** Bind the store to the running character and move in any games saved by an earlier version. */
export function bindTablet(g: TabletGameRef): void {
  game = g;
  try {
    const t = tabletData();
    const who = `${g.state.seed ?? 0}.${g.state.createdAt ?? 0}`;
    let moved = false;
    for (const name of ['solitaire', 'spades', 'chess', 'draughts', 'dice'] as TabGame[]) {
      const old = OLD_PREFIX + who + '_' + name;
      const raw = localStorage.getItem(old);
      if (raw !== null) {
        if (t.games[name] === undefined) { t.games[name] = JSON.parse(raw); moved = true; }
        localStorage.removeItem(old);
      }
    }
    if (moved) tabletCommit();
  } catch { /* old storage is optional */ }
}

/** True when the store has a character bound (the tablet is only used while playing). */
export function tabletBound(): boolean { return !!game; }

export function loadGame<T>(name: TabGame): T | null {
  if (!game) return null;
  const v = tabletData().games[name];
  return v === undefined ? null : (v as T);
}

export function saveGame(name: TabGame, value: unknown): void {
  if (!game) return;
  tabletData().games[name] = value;
  tabletCommit();
}

export function clearGame(name: TabGame): void {
  if (!game) return;
  delete tabletData().games[name];
  tabletCommit();
}

/** True when an unfinished game is stored for this app id (for the "In progress" tag). */
export function hasGame(name: string): boolean {
  if (!game) return false;
  return tabletData().games[name] !== undefined;
}

/** Remove every saved tablet game for this character (records and orders stay). */
export function clearAllGames(): void {
  if (!game) return;
  tabletData().games = {};
  tabletCommit();
}

/** Kept for older callers; the store is bound with bindTablet() now. */
export function setTabletOwner(_key: string): void { /* no-op */ }
