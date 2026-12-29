// Wall tablet object in the player's cell: a small touch screen on the west partition wall next to the
// bunk, with a canvas-drawn home screen that matches the tablet UI: 4 inmate services (Commissary,
// Mail, Trust account, Schedule) and 5 games (Solitaire, Spades, Chess, Draughts, Dice).
// The canvas is redrawn while you play from the same live data as the tablet home screen
// (tabletHome.ts): day and time, unread mail, pre-orders, the account balance, the next schedule
// item, the commissary window, games in progress and the lights-out warning after 22:00.
// The screen sleeps when you are away and wakes with a flicker when you stand at it. After dark it
// is brighter and casts a small glow into the cell. Its status light is the screen's power switch
// for the night. Aim at a tile and press interact, or click / tap it, to open that app.
// Built on top of the finished prison cell block, so prison.ts does not change:
// prisonTablet.ts calls addCellTablet() and adds the interactables.
import * as THREE from 'three';
import { boxMesh, type ModeData } from './worldkit';
import { atTabletSide, openTablet, tabletUp } from './tablet';
import { formatTime } from './state';
import { infoGame } from './tabletInfo';
import { homeData, type HomeData } from './tabletHome';
import { lightsOut, lostReason } from './tabletLife';
import { tabletCommit, tabletData } from './tabletSave';

// The west partition wall of the player's cell (south row, cell index 1) is at x = -19.5, from z = -13 to z = -2.2.
const WALL_X = -19.4, TAB_Y = 1.42, TAB_Z = -6.6;

type Ctx = CanvasRenderingContext2D;
type IconId = 'bag' | 'mail' | 'coin' | 'clock' | 'cards' | 'spade' | 'knight' | 'discs' | 'die';
interface Tile { id: string; name: string; sub: string; icon: IconId }
interface Rect { id: string; x: number; y: number; w: number; h: number }
interface ScreenData { clock: string; home: HomeData; screenOff: boolean }

const FONT = 'Inter, Arial, sans-serif';
const W = 1024, H = 640, PAD = 38;
/** How far from the wall (in meters) the player can reach the screen or the power light. */
const REACH = 3.2;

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
const TILE_NAME: Record<string, string> = {
  commissary: 'Commissary', mail: 'Mail', ledger: 'Trust account', schedule: 'Schedule',
  solitaire: 'Solitaire', spades: 'Spades', chess: 'Chess', draughts: 'Draughts', dice: 'Dice',
};

/** Tile rectangles in canvas pixels. `sh` is 12 while the lights-out warning is shown, 0 otherwise. */
function layout(sh: number): { services: Rect[]; games: Rect[] } {
  const g1 = 14, w1 = (W - PAD * 2 - g1 * 3) / 4, r1y = 228 + sh, r1h = 148;
  const g2 = 12, w2 = (W - PAD * 2 - g2 * 4) / 5, r2y = 422 + sh, r2h = 138;
  return {
    services: SERVICES.map((t, i) => ({ id: t.id, x: PAD + i * (w1 + g1), y: r1y, w: w1, h: r1h })),
    games: GAMES.map((t, i) => ({ id: t.id, x: PAD + i * (w2 + g2), y: r2y, w: w2, h: r2h })),
  };
}

/** Draw the whole home screen on the 2D canvas with the current live data. */
function paintHome(g: Ctx, d: ScreenData): void {
  if (d.screenOff) {
    // Screen switched off from the wall status light: a dark panel with a faint glass sheen.
    g.fillStyle = '#04070b'; g.fillRect(0, 0, W, H);
    const sheen = g.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, 'rgba(30, 46, 66, 0.20)'); sheen.addColorStop(0.5, 'rgba(4, 7, 11, 0)'); sheen.addColorStop(1, 'rgba(20, 30, 44, 0.10)');
    g.fillStyle = sheen; g.fillRect(0, 0, W, H);
    return;
  }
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
  const lo = d.home.lightsOut;
  if (lo) {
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
  const L = layout(lo ? 12 : 0);

  // Inmate services: 4 tiles in one row, with the same live sub line and tag as the tablet home screen.
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#8fa6bd'; ls(g, 2); g.font = `700 11.5px ${FONT}`;
  g.fillText('INMATE SERVICES', PAD, L.services[0].y - 12);
  SERVICES.forEach((t, i) => {
    const r = L.services[i]; const h = d.home.services[t.id];
    drawTile(g, t, r.x, r.y, r.w, r.h, false, h?.sub || t.sub, h?.tag ?? '');
  });

  // Games: 5 tiles in one row, with an "In progress" tag for each saved unfinished game.
  g.fillStyle = '#8fa6bd'; ls(g, 2); g.font = `700 11.5px ${FONT}`;
  g.fillText('GAMES', PAD, L.games[0].y - 12);
  GAMES.forEach((t, i) => {
    const r = L.games[i];
    drawTile(g, t, r.x, r.y, r.w, r.h, true, t.sub, d.home.inProgress[t.id] ? 'In progress' : '');
  });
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

// ── Screen power state (saved with the character, so a dark screen stays dark) ──────────────────
function screenIsOff(): boolean {
  try { return tabletData().screenOff === true; } catch { return false; }
}
function setScreenOff(off: boolean): void {
  try { const t = tabletData(); if (off) t.screenOff = true; else delete t.screenOff; tabletCommit(); } catch { /* not bound yet */ }
}

/** The live values the screen shows: the game clock, the home tile data and the power state. */
function screenData(): ScreenData {
  let clock = '';
  try { const gm = infoGame(); if (gm) clock = `Day ${gm.state.time.day} · ${formatTime(gm.state.time.minutes)}`; } catch { /* not bound yet */ }
  return { clock, home: homeData(), screenOff: screenIsOff() };
}

/** Changes only when something the screen shows changes, so the canvas is not redrawn needlessly. */
function screenKey(d: ScreenData): string {
  const svc = SERVICES.map((t) => `${d.home.services[t.id]?.sub ?? ''}/${d.home.services[t.id]?.tag ?? ''}`).join(';');
  const gm = GAMES.map((t) => (d.home.inProgress[t.id] ? '1' : '0')).join('');
  return [d.clock, svc, gm, d.home.lightsOut ? 'L' : '-', d.screenOff ? 'O' : '-'].join('|');
}

// ── Aiming at a tile: prompt, interact key and click / tap ─────────────────────────────────────
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let screenMesh: THREE.Mesh | null = null;
let tapBound = false;

function tileAtUV(u: number, v: number, sh: number): string | null {
  const cx = u * W, cy = (1 - v) * H; const L = layout(sh);
  for (const r of [...L.services, ...L.games]) if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) return r.id;
  return null;
}

/** App id of the tile under the given screen point (0, 0 = centre, the crosshair), or null. */
function tileAt(nx: number, ny: number): string | null {
  const gm = infoGame(); const mesh = screenMesh; if (!gm || !mesh || !mesh.visible) return null;
  try {
    if (!gm.playing || gm.worldMode !== 'prison' || gm.ui.isModalOpen() || !atTabletSide() || !tabletUp()) return null;
    const p = gm.playerPos; if (Math.hypot(p.x - WALL_X, p.z - TAB_Z) > REACH) return null;
    raycaster.setFromCamera(ndc.set(nx, ny), gm.engine.camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    if (!hit || !hit.uv) return null;
    return tileAtUV(hit.uv.x, hit.uv.y, lightsOut() ? 12 : 0);
  } catch { return null; }
}
const aimedTile = (): string | null => tileAt(0, 0);

/** One-time window listeners: a locked left click on a tile opens the app (not a punch); a short tap does too. */
function bindTap(): void {
  if (tapBound) return; tapBound = true;
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const gm = infoGame(); const canvas = gm?.engine.renderer.domElement; if (!gm || !canvas || e.target !== canvas) return;
    if (document.pointerLockElement !== canvas) return;
    const id = aimedTile(); if (!id) return;
    e.preventDefault(); e.stopPropagation();
    openTablet({ app: id });
  }, true);
  let start: { id: number; x: number; y: number; t: number } | null = null;
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const el = e.target as HTMLElement | null; if (!el || (el.id !== 'touch-look' && el.id !== 'game-canvas')) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  }, true);
  window.addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const s = start; start = null;
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12 || performance.now() - s.t > 450) return;
    const id = tileAt((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    if (id) openTablet({ app: id });
  }, true);
  window.addEventListener('pointercancel', () => { start = null; }, true);
}

/** Keep the timers of the latest wall tablet, so a rebuilt cell block does not leave old ones behind. */
let liveTimer: number | null = null;
let liveRaf: number | null = null;

/** Add the wall tablet mesh and its interactables to the finished prison cell block. */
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
  const screenMat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.09, roughness: 0.3, metalness: 0 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.40), screenMat);
  screen.rotation.y = Math.PI / 2; screen.position.set(WALL_X + 0.012, TAB_Y, TAB_Z);
  add(screen);
  screenMesh = screen;
  bindTap();

  let lastKey = '';
  const refresh = (): void => {
    if (document.hidden) return;
    const gm = infoGame();
    if (!gm || !gm.playing || gm.ui.isModalOpen() || gm.worldMode !== 'prison') return;
    if (!screen.visible) return; // not on the cell side, or the tablet is confiscated today
    const p = gm.playerPos; if (Math.hypot(p.x - WALL_X, p.z - TAB_Z) > 10) return; // far away: nothing to see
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

  // status light: green when the screen is on, dark when it is switched off. It is also the power switch.
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x57d08a, emissive: 0x57d08a, emissiveIntensity: 1.2 });
  add(boxMesh(0.01, 0.022, 0.022, WALL_X + 0.0, TAB_Y - 0.225, TAB_Z + 0.31, ledMat, false));
  add(boxMesh(0.035, 1.12, 0.05, WALL_X - 0.02, 0.6, TAB_Z + 0.32, trimMat, false));

  // Brightness: the screen sleeps when you are away, wakes with a short flicker when you stand at it,
  // is dimmer in daylight and brighter after lights out, where it also casts a small glow into the cell.
  let awake = 0, flicker = 0, wasNear = false, lastNow = 0, glow: THREE.PointLight | null = null;
  if (liveRaf !== null) window.cancelAnimationFrame(liveRaf);
  const loop = (now: number): void => {
    liveRaf = window.requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000)); lastNow = now;
    const gm = infoGame(); const lo = lightsOut(); const off = screenIsOff();
    const inPrison = !!gm && gm.playing && !document.hidden && gm.worldMode === 'prison' && screen.visible;
    let near = false;
    if (inPrison && !off) { const p = gm!.playerPos; near = Math.hypot(p.x - WALL_X, p.z - TAB_Z) < 4.2; }
    if (near && !wasNear) flicker = 0.16;
    wasNear = near;
    awake += ((near ? 1 : 0) - awake) * Math.min(1, dt * 9);
    if (flicker > 0) flicker = Math.max(0, flicker - dt);
    // Wake flicker pattern: dim, dark, bright, dim, full.
    let fm = 1;
    if (flicker > 0) { const e = 0.16 - flicker; fm = e < 0.035 ? 0.5 : e < 0.07 ? 0.12 : e < 0.1 ? 0.85 : e < 0.13 ? 0.3 : 1; }
    const pulse = 0.97 + 0.03 * Math.sin(now * 0.0022);
    const full = (lo ? 1.08 : 0.62) * pulse;
    const idle = off ? 0.02 : 0.09;
    const intensity = (idle + (full - idle) * awake) * fm;
    if (Math.abs(screenMat.emissiveIntensity - intensity) > 0.002) screenMat.emissiveIntensity = intensity;
    ledMat.emissiveIntensity = off ? 0.04 : 1.2;
    if (lo && inPrison && !off && !gm?.engine.settings.lowMemory) {
      if (!glow) { glow = new THREE.PointLight(0x9fc4ff, 0, 3.0, 2); glow.position.set(WALL_X + 0.35, TAB_Y, TAB_Z); root.add(glow); }
      const target = awake > 0.02 ? (0.45 + 0.75 * awake) * pulse : 0;
      glow.intensity += (target - glow.intensity) * Math.min(1, dt * 6);
    } else if (glow && glow.intensity > 0.001) {
      glow.intensity += (0 - glow.intensity) * Math.min(1, dt * 6);
    }
  };
  liveRaf = window.requestAnimationFrame(loop);

  // One interactable on the cell side of the wall. Aim at a tile to open that app; the label shows it.
  // When guards confiscate the tablet for the day, the wall mount is empty and there is no prompt.
  mode.interactables.push({
    id: 'cell_tablet', get label() { const id = aimedTile(); return id ? 'Open ' + TILE_NAME[id] : 'Wall tablet'; },
    pos: new THREE.Vector3(WALL_X + 0.5, 1.1, TAB_Z), radius: 2.1,
    active: () => { const up = atTabletSide() && tabletUp(); for (const m of parts) m.visible = up; return up; },
    action: () => openTablet({ app: aimedTile() ?? undefined }),
  });
  // Empty mount: tell the player why the tablet is missing and when it comes back.
  mode.interactables.push({
    id: 'cell_tablet_mount', label: 'Empty wall mount', pos: new THREE.Vector3(WALL_X + 0.5, 1.1, TAB_Z), radius: 1.9,
    active: () => atTabletSide() && !tabletUp(),
    action: () => { try { infoGame()?.ui.toast(lostReason() || 'The wall tablet is gone. It is back tomorrow.', 'info'); } catch { /* no UI yet */ } },
  });
  // The status light doubles as the screen's power switch (stand by the light at the right edge of the tablet).
  mode.interactables.push({
    id: 'cell_tablet_power', get label() { return screenIsOff() ? 'Wall tablet screen: off — switch on' : 'Wall tablet screen: on — switch off'; },
    pos: new THREE.Vector3(WALL_X + 0.5, 1.2, TAB_Z + 0.31), radius: 1.3,
    active: () => atTabletSide() && tabletUp(),
    action: () => {
      const off = !screenIsOff(); setScreenOff(off);
      try { infoGame()?.ui.toast(off ? 'The wall screen goes dark for the night.' : 'The wall screen wakes.', 'info'); } catch { /* no UI yet */ }
    },
  });
}
