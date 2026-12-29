// Remembers unfinished tablet games (solitaire, spades, chess) in the browser, across closing the
// tablet and reloading the page. One key per game. If storage is blocked or full, games still play
// but are not kept.
const PREFIX = 'notrace_tablet_1_';
export type TabGame = 'solitaire' | 'spades' | 'chess';

export function loadGame<T>(name: TabGame): T | null {
  try { const raw = localStorage.getItem(PREFIX + name); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}

export function saveGame(name: TabGame, value: unknown): void {
  try { localStorage.setItem(PREFIX + name, JSON.stringify(value)); } catch { /* storage blocked: the game is not kept */ }
}

export function clearGame(name: TabGame): void {
  try { localStorage.removeItem(PREFIX + name); } catch { /* ignore */ }
}

/** True when an unfinished game is stored for this app id (used for the "In progress" tag). */
export function hasGame(name: string): boolean {
  try { return !!localStorage.getItem(PREFIX + name); } catch { return false; }
}
