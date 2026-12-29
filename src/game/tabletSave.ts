// Remembers unfinished tablet games (solitaire, spades, chess) in the browser, across closing the
// tablet and reloading the page. The games are keyed to the character being played: one set of keys
// per character (world seed + creation stamp), so a different character, or a new character in the
// Auto Save slot, never continues another character's game. If storage is blocked or full, games
// still play but are not kept.
const PREFIX = 'notrace_tablet_2_';
const LEGACY = 'notrace_tablet_1_';
export type TabGame = 'solitaire' | 'spades' | 'chess';
let who = '';

/** Set the character whose games are read and saved (call it before the tablet reads or writes). */
export function setTabletOwner(key: string): void {
  who = key;
  // Games from before they were tied to a character were shared by every character: drop them.
  try { for (const g of ['solitaire', 'spades', 'chess']) localStorage.removeItem(LEGACY + g); } catch { /* ignore */ }
}

const key = (name: TabGame): string => PREFIX + who + '_' + name;

export function loadGame<T>(name: TabGame): T | null {
  if (!who) return null;
  try { const raw = localStorage.getItem(key(name)); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}

export function saveGame(name: TabGame, value: unknown): void {
  if (!who) return;
  try { localStorage.setItem(key(name), JSON.stringify(value)); } catch { /* storage blocked: the game is not kept */ }
}

export function clearGame(name: TabGame): void {
  if (!who) return;
  try { localStorage.removeItem(key(name)); } catch { /* ignore */ }
}

/** True when an unfinished game is stored for this app id for the current character (for the "In progress" tag). */
export function hasGame(name: string): boolean {
  if (!who) return false;
  try { return !!localStorage.getItem(PREFIX + who + '_' + name); } catch { return false; }
}
