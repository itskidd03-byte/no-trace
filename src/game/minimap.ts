// Mini map overlay for the city (installed once from main.ts).
// A small map on the left of the HUD shows the roads, the bank (B), the police station (P),
// your home (H), the player arrow, and any police roadblock or raid that is going on (R).
import type { Game } from './game';
import * as DATA from './data';

const X0 = 112, X1 = 404, Z0 = -170, Z1 = 170;
const W = 156, H = 178;
const ROAD_X = [120, 172, 224, 276, 328, 380];
const ROAD_Z = [-156, -104, -52, 0, 52, 104, 156];

export function installMinimap(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__minimapInstalled) return;
  g.__minimapInstalled = true;

  const wrap = document.createElement('div');
  wrap.id = 'nt-minimap';
  wrap.style.cssText = 'position:fixed;left:26px;top:98px;z-index:15;pointer-events:none;padding:6px 6px 4px;background:rgba(8,11,16,.74);' +
    'border:1px solid rgba(255,255,255,.16);border-radius:3px;display:none;font:600 8px Inter,system-ui,sans-serif;color:#c9c6bd;letter-spacing:.08em;';
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  cv.style.cssText = `display:block;width:${W}px;height:${H}px;border-radius:2px;`;
  const legend = document.createElement('div');
  legend.style.cssText = 'display:flex;justify-content:space-between;margin-top:4px;gap:6px;white-space:nowrap;';
  legend.innerHTML = '<span style="color:#f0c35a">B Bank</span><span style="color:#6fb2ff">P Police</span><span style="color:#7fe08a">H Home</span>';
  wrap.appendChild(cv); wrap.appendChild(legend);
  document.body.appendChild(wrap);
  const ctx = cv.getContext('2d')!;

  const toPx = (x: number, z: number): [number, number] => [((x - X0) / (X1 - X0)) * W, ((z - Z0) / (Z1 - Z0)) * H];
  const bank = (DATA.CITY_BUILDINGS as any[]).find((b) => b.kind === 'bank');
  const police = (DATA.CITY_BUILDINGS as any[]).find((b) => b.kind === 'police');
  let last: any = null;

  const marker = (x: number, z: number, color: string, letter: string): [number, number] => {
    const [px, py] = toPx(x, z);
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fillStyle = 'rgba(8,11,16,.94)'; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = color; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 9px Inter, system-ui, sans-serif';
    ctx.fillText(letter, px, py + 0.5);
    return [Math.round(px), Math.round(py)];
  };

  const draw = (): void => {
    const s = g.state; const p = g.playerPos;
    ctx.fillStyle = '#0b1016'; ctx.fillRect(0, 0, W, H);
    // Roads.
    ctx.strokeStyle = '#232c38'; ctx.lineWidth = 3;
    for (const rx of ROAD_X) { const [x] = toPx(rx, 0); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (const rz of ROAD_Z) { const [, y] = toPx(0, rz); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const marks: any = { bank: null, police: null, homes: [], raid: null, player: null };
    if (bank) marks.bank = marker(bank.x, bank.z, '#f0c35a', 'B');
    if (police) marks.police = marker(police.x, police.z, '#6fb2ff', 'P');
    // Your home: every property you own or rent.
    for (const prop of (s.properties ?? [])) {
      const b = (DATA.CITY_BUILDINGS as any[]).find((x) => x.id === prop.buildingId);
      if (!b) continue;
      marks.homes.push(marker(b.x, b.z, '#7fe08a', 'H'));
    }
    // Roadblock or raid in progress.
    const sc = g.__roadRaids?.scene;
    if (sc) marks.raid = marker(sc.x, sc.z, '#ff5a4f', 'R');
    // Player arrow: a dot with a short line showing which way the player faces.
    if (p) {
      const [px, py] = toPx(Math.max(X0, Math.min(X1, p.x)), Math.max(Z0, Math.min(Z1, p.z)));
      const a = g.yaw ?? 0;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sin(a) * 11, py + Math.cos(a) * 11);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
      marks.player = [Math.round(px), Math.round(py)];
    }
    last = marks;
  };

  let sinceDraw = 1;
  const tick = (dt: number): void => {
    const show = !!g.playing && g.worldMode === 'city' && !g.ui.isModalOpen();
    wrap.style.display = show ? 'block' : 'none';
    if (!show) return;
    sinceDraw += dt;
    if (sinceDraw < 0.12) return;
    sinceDraw = 0;
    try { draw(); } catch (e) { console.warn('minimap draw', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(dt); };

  // Debug handle for checks in the browser console.
  g.__minimap = { draw, get last() { return last; }, W, H, bank, police, wrap };
}
