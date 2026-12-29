// Wall tablet object in the player's cell: a small touch screen on the west partition wall next to the
// bunk, with a canvas-drawn home screen that matches the tablet UI: 4 inmate services (Commissary,
// Mail, Trust account, Schedule) and 5 games (Solitaire, Spades, Chess, Draughts, Dice). The canvas is
// redrawn while you play, so it shows the live day and time, unread mail, pre-orders, games in
// progress and the lights-out warning after 22:00 like the real tablet home screen. Built on top of the finished prison cell block, so
// prison.ts does not change: prisonTablet.ts calls addCellTablet() and adds one interactable.
import * as THREE from 'three';
import { boxMesh, type ModeData } from './worldkit';
import { atTabletSide, openTablet, tabletUp } from './tablet';
import { formatTime } from './state';
import { infoGame, mailUnread } from './tabletInfo';
import { getPreorder } from './tabletShop';
import { hasGame } from './tabletSave';
import { lightsOut } from './tabletLife';

// The west partition wall of the player's cell (south row, cell index 1) is at x = -19.5, from z = -13 to z = -2.2.
const WALL_X = -19.4, TAB_Y = 1.42, TAB_Z = -6.6;

type Ctx = CanvasRenderingContext2D;
type IconId = 'bag' | 'mail' | 'coin' | 'clock' | 'cards' | 'spade' | 'knight' | 'discs' | 'die';
interface Tile { id: string; name: string; sub: string; icon: IconId }
interface ScreenData { clock: string; unread: number; preorders: number; inProgress: Record<string, boolean>; lightsOut: boolean }

const FONT = 'Inter, Arial, sans-serif';
const W = 1024, H = 640, PAD = 38;

// Track letter spacing (CSS letter-spacing on the real tablet).
function ls(g: Ctx, px: number): void { (g as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; }

function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Each icon is drawn in a 50 x 50 box around (0, 0), like the SVG icons on the tablet home screen.
function drawIcon(g: Ctx, id: IconId): void {
  g.strokeStyle = '#ffd489'; g.fillStyle = '#ffd489'; g.lineWidth = 3.4; g.lineJoin = 'round'; g.lineCap = 'round';
  const stroke = (fn: () => void): void => { g.beginPath(); fn(); g.stroke(); };
  if (id === 'bag') { // Commissary: shopping bag
    stroke(() => { g.moveTo(-14, -5); g.lineTo(14, -5); g.lineTo(11, 17); g.lineTo(-11, 17); g.closePath(); });
    stroke(() => { g.arc(0, -5, 7, Math.PI, 0); });
  } else if (id === 'mail') { // envelope
    roundRect(g, -18, -12, 36, 24, 3); g.stroke();
    stroke(() => { g.moveTo(-16, -10); g.lineTo(0, 3); g.lineTo(16, -10); });
  } else if (id === 'coin') { // trust account: coin with a dollar sign
    stroke(() => { g.arc(0, 0, 16, 0, Math.PI * 2); });
    g.lineWidth = 3;
    stroke(() => { g.moveTo(6, -8); g.bezierCurveTo(3, -13, -9, -13, -9, -6); g.bezierCurveTo(-9, 0, 9, -1, 9, 6); g.bezierCurveTo(9, 13, -4, 13, -7, 8); });
    stroke(() => { g.moveTo(0, -18); g.lineTo(0, -13); g.moveTo(0, 13); g.lineTo(0, 18); });
  } else if (id === 'clock') { // schedule
    stroke(() => { g.arc(0, 0, 16, 0, Math.PI * 2); });
    stroke(() => { g.moveTo(0, -10); g.lineTo(0, 0); g.lineTo(7, 5); });
  } else if (id === 'cards') { // solitaire: two playing cards
    roundRect(g, -16, -8, 20, 28, 3); g.stroke();
    stroke(() => { g.moveTo(-5, -17); g.lineTo(14, -17); g.quadraticCurveTo(17, -17, 17, -14); g.lineTo(17, 11); });
  } else if (id === 'discs') { // draughts: two checkers
    stroke(() => { g.arc(-6, 6, 11.5, 0, Math.PI * 2); });
    stroke(() => { g.arc(6, -6, 11.5, 0, Math.PI * 2); });
  } else if (id === 'die') { // dice
    roundRect(g, -15, -15, 30, 30, 7); g.stroke();
    for (const [dx, dy] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) { g.beginPath(); g.arc(dx, dy, 2.7, 0, Math.PI * 2); g.fill(); }
  } else { // spades and chess: font glyphs, as on the tablet
    g.font = '400 40px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(id === 'spade' ? '♠' : '♞', 0, 2);
  }
}

function drawTile(g: Ctx, t: Tile, x: number, y: number, w: number, h: number, compact: boolean, sub: string, tag: string): void {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(40, 66, 96, 0.78)'); grad.addColorStop(1, 'rgba(19, 32, 48, 0.9)');
  roundRect(g, x, y, w, h, 16); g.fillStyle = grad; g.fill();
  g.strokeStyle = 'rgba(140, 175, 210, 0.28)'; g.lineWidth = 1.6; g.stroke();
  const box = compact ? 54 : 66, cx = x + w / 2, iy = y + (compact ? 14 : 16);
  roundRect(g, cx - box / 2, iy, box, box, 13);
  g.fillStyle = 'rgba(6, 12, 20, 0.55)'; g.fill();
  g.strokeStyle = 'rgba(140, 175, 210, 0.25)'; g.lineWidth = 1.4; g.stroke();
  g.save(); g.translate(cx, iy + box / 2); g.scale(box / 50, box / 50); drawIcon(g, t.icon); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f1f5fa'; ls(g, compact ? 1.1 : 1.4); g.font = `700 ${compact ? 18 : 21}px ${FONT}`;
  g.fillText(t.name.toUpperCase(), cx, y + (compact ? 91 : 107));
  g.fillStyle = '#8aa3bb'; ls(g, 0.7); g.font = `600 ${compact ? 9.5 : 10.5}px ${FONT}`;
  g.fillText(sub.toUpperCase(), cx, y + (compact ? 114 : 130));
  ls(g, 0);
  // Amber tag in the top right corner, like .tab-tag on the tablet ("In progress", "2 new").
  if (tag) {
    const label = tag.toUpperCase();
    g.font = `700 ${compact ? 8.6 : 9.2}px ${FONT}`; ls(g, 0.7);
    const pw = g.measureText(label).width + 14, ph = 17;
    const px = x + w - 8 - pw, py = y + 8;
    roundRect(g, px, py, pw, ph, ph / 2);
    g.fillStyle = 'rgba(239, 177, 74, 0.14)'; g.fill();
    g.strokeStyle = 'rgba(239, 177, 74, 0.4)'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#ffd27a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, px + pw / 2, py + ph / 2 + 0.6);
    ls(g, 0);
  }
}

const SERVICES: Tile[] = [
  { id: 'commissary', name: 'Commissary', sub: 'Order window', icon: 'bag' },
  { id: 'mail', name: 'Mail', sub: 'Letters', icon: 'mail' },
  { id: 'ledger', name: 'Trust account', sub: 'Trust account', icon: 'coin' },
  { id: 'schedule', name: 'Schedule', sub: 'Hours & count', icon: 'clock' },
];
const GAMES: Tile[] = [
  { id: 'solitaire', name: 'Solitaire', sub: 'Klondike', icon: 'cards' },
  { id: 'spades', name: 'Spades', sub: 'Partners to 500', icon: 'spade' },
  { id: 'chess', name: 'Chess', sub: 'You are White', icon: 'knight' },
  { id: 'draughts', name: 'Draughts', sub: 'Checkers on 8×8', icon: 'discs' },
  { id: 'dice', name: 'Dice', sub: 'First to 3 rounds', icon: 'die' },
];

/** Draw the whole home screen on the 2D canvas with the current live data. */
function paintHome(g: Ctx, d: ScreenData): void {
  // Same backdrop as .tab-body: deep blue, brighter at the top right.
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#17304d'); grad.addColorStop(0.46, '#0d1a2b'); grad.addColorStop(1, '#08111c');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.78, H * 0.08, 10, W * 0.78, H * 0.08, W * 0.62);
  glow.addColorStop(0, 'rgba(46, 92, 140, 0.35)'); glow.addColorStop(1, 'rgba(46, 92, 140, 0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);

  // Top bar: brand with green dot, live day and clock at the right (as .tab-clock on the tablet).
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#57d08a'; g.beginPath(); g.arc(46, 32, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#cfdceb'; ls(g, 2.2); g.font = `600 16px ${FONT}`;
  g.fillText('BLACKRIDGE INMATE TABLET', 64, 33);
  g.fillStyle = '#9fb3c8'; ls(g, 1.8); g.font = `600 12.5px ${FONT}`; g.textAlign = 'right';
  g.fillText((d.clock || 'CELL BLOCK A').toUpperCase(), W - PAD, 33);
  ls(g, 0);
  g.fillStyle = 'rgba(140, 175, 210, 0.22)'; g.fillRect(PAD, 56, W - PAD * 2, 2);

  // Heading block.
  g.textAlign = 'left';
  g.fillStyle = '#7fa2c4'; ls(g, 3); g.font = `600 12.5px ${FONT}`;
  g.fillText('BLACKRIDGE PENITENTIARY · INMATE SERVICES', PAD, 92);
  g.fillStyle = '#f1f5fa'; ls(g, 1.8); g.font = `700 44px ${FONT}`;
  g.fillText('COMMISSARY TABLET', PAD - 2, 142);
  g.fillStyle = '#9db2c8'; ls(g, 0); g.font = `400 14.5px ${FONT}`;
  g.fillText('Order and pre-order, read your mail, check your account and schedule, or play a game.', PAD, 178);
  ls(g, 0);

  // Lights-out warning after 22:00, as .tab-warn on the tablet home screen. The rows below move down to make room.
  if (d.lightsOut) {
    const msg = 'LIGHTS OUT · A GUARD WHO SEES THE SCREEN WILL TAKE THE TABLET.';
    g.font = `600 10.5px ${FONT}`; ls(g, 0.9);
    const bw = g.measureText(msg).width + 30, bh = 24, by = 188;
    roundRect(g, PAD, by, bw, bh, 8);
    g.fillStyle = 'rgba(239, 177, 74, 0.1)'; g.fill();
    g.strokeStyle = 'rgba(239, 177, 74, 0.45)'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#ffd27a'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(msg, PAD + 15, by + bh / 2 + 0.6);
    ls(g, 0);
  }
  const sh = d.lightsOut ? 12 : 0;

  // Inmate services: 4 tiles in one row, with the same live sub line and tag as the tablet home screen.
  g.fillStyle = '#8fa6bd'; ls(g, 2); g.font = `700 11.5px ${FONT}`;
  g.fillText('INMATE SERVICES', PAD, 216 + sh);
  const g1 = 14, w1 = (W - PAD * 2 - g1 * 3) / 4, r1y = 228 + sh, r1h = 148;
  SERVICES.forEach((t, i) => {
    let sub = t.sub, tag = '';
    if (t.id === 'commissary') sub = d.preorders ? `${d.preorders} on pre-order` : 'Order window';
    else if (t.id === 'mail') { sub = d.unread ? `${d.unread} unread` : 'Letters'; tag = d.unread ? `${d.unread} new` : ''; }
    drawTile(g, t, PAD + i * (w1 + g1), r1y, w1, r1h, false, sub, tag);
  });

  // Games: 5 tiles in one row, with an "In progress" tag for each saved unfinished game.
  g.fillStyle = '#8fa6bd'; ls(g, 2); g.font = `700 11.5px ${FONT}`;
  g.fillText('GAMES', PAD, 410 + sh);
  const g2 = 12, w2 = (W - PAD * 2 - g2 * 4) / 5, r2y = 422 + sh, r2h = 138;
  GAMES.forEach((t, i) => drawTile(g, t, PAD + i * (w2 + g2), r2y, w2, r2h, true, t.sub, d.inProgress[t.id] ? 'In progress' : ''));
  ls(g, 0);

  // Footer: wall tablet tag and app count.
  g.fillStyle = 'rgba(140, 175, 210, 0.16)'; g.fillRect(PAD, 588, W - PAD * 2, 2);
  g.textBaseline = 'middle';
  g.fillStyle = '#57d08a'; g.beginPath(); g.arc(46, 612, 4.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7089a2'; ls(g, 1.6); g.font = `600 11.5px ${FONT}`; g.textAlign = 'left';
  g.fillText('WALL TABLET · CELL BLOCK A', 60, 613);
  g.textAlign = 'right'; g.fillText('9 APPS', W - PAD, 613);
  ls(g, 0);
}

/** The live values the screen shows: the game clock, unread letters, pre-orders and saved games. */
function screenData(): ScreenData {
  let clock = '', unread = 0, preorders = 0;
  try { const gm = infoGame(); if (gm) clock = `Day ${gm.state.time.day} · ${formatTime(gm.state.time.minutes)}`; } catch { /* not bound yet */ }
  try { unread = mailUnread(); preorders = getPreorder().length; } catch { /* not bound yet */ }
  const inProgress: Record<string, boolean> = {};
  for (const t of GAMES) { try { inProgress[t.id] = hasGame(t.id); } catch { inProgress[t.id] = false; } }
  let lo = false;
  try { lo = lightsOut(); } catch { /* not bound yet */ }
  return { clock, unread, preorders, inProgress, lightsOut: lo };
}

/** Changes only when something the screen shows changes, so the canvas is not redrawn needlessly. */
function screenKey(d: ScreenData): string {
  return [d.clock, d.unread, d.preorders, d.lightsOut ? 'L' : '-', GAMES.map((t) => (d.inProgress[t.id] ? '1' : '0')).join('')].join('|');
}

/** Keep the interval of the latest wall tablet, so a rebuilt cell block does not leave old timers behind. */
let liveTimer: number | null = null;

/** Add the wall tablet mesh and its interactable to the finished prison cell block. */
export function addCellTablet(mode: ModeData): void {
  const root = mode.root;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.5, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.55, metalness: 0.4 });
  // body: a slab 5.5 cm deep on the wall, 74 cm wide (along z) and 52 cm tall
  const parts: THREE.Object3D[] = [];
  const add = (m: THREE.Object3D): void => { parts.push(m); root.add(m); };
  add(boxMesh(0.055, 0.52, 0.74, WALL_X - 0.03, TAB_Y, TAB_Z, bodyMat));
  add(boxMesh(0.012, 0.56, 0.78, WALL_X - 0.006, TAB_Y, TAB_Z, trimMat, false));
  // glowing screen, facing +x into the cell (plane rotated a quarter turn; text is not mirrored).
  // The canvas texture is redrawn while you play whenever the tablet home data changes.
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  let lastKey = '';
  const refresh = (): void => {
    let d: ScreenData;
    try { d = screenData(); } catch { return; }
    const key = screenKey(d);
    if (key === lastKey) return;
    lastKey = key;
    paintHome(ctx, d);
    tex.needsUpdate = true;
  };
  refresh();
  if (liveTimer !== null) window.clearInterval(liveTimer);
  liveTimer = window.setInterval(refresh, 500);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.40),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.3, metalness: 0 }),
  );
  screen.rotation.y = Math.PI / 2; screen.position.set(WALL_X + 0.012, TAB_Y, TAB_Z);
  add(screen);
  // status light and a cable conduit down to the floor
  add(boxMesh(0.01, 0.022, 0.022, WALL_X + 0.0, TAB_Y - 0.225, TAB_Z + 0.31, new THREE.MeshStandardMaterial({ color: 0x57d08a, emissive: 0x57d08a, emissiveIntensity: 1.2 }), false));
  add(boxMesh(0.035, 1.12, 0.05, WALL_X - 0.02, 0.6, TAB_Z + 0.32, trimMat, false));
  // one interactable, only on the cell side of the wall. When guards confiscate the tablet for the
  // day, the wall mount is empty and there is no prompt.
  mode.interactables.push({
    id: 'cell_tablet', label: 'Wall tablet', pos: new THREE.Vector3(WALL_X + 0.5, 1.1, TAB_Z), radius: 2.1,
    active: () => { const up = atTabletSide() && tabletUp(); for (const m of parts) m.visible = up; return up; },
    action: () => openTablet(),
  });
}
