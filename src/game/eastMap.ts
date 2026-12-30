// Eastgate map drawing (used by eastDistrict.ts). Runs after the game's own map pass:
// the old town has nothing east of x = 408, so this fills the blank right side with ground, streets,
// buildings, labels, the EASTGATE name, map marks and the player dot.
import { BUILDING_BY_ID } from './data';
import { EAST_ROAD_Z } from './eastWorld';

export function drawEastMap(info: any, g: any): void {
  if (!info || info.mode !== 'city' || !g) return;
  const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null; if (!canvas) return; const ctx = canvas.getContext('2d'); if (!ctx) return;
  const s = g.state; const W = canvas.width, H = canvas.height; const minX = 100, maxX = 408, minZ = -176, maxZ = 178;
  const sc = Math.min((W - 50) / (maxX - minX), (H - 50) / (maxZ - minZ)); const ox = (W - (maxX - minX) * sc) / 2; const oy = (H - (maxZ - minZ) * sc) / 2;
  const X = (wx: number): number => ox + (wx - minX) * sc; const Y = (wz: number): number => oy + (wz - minZ) * sc;
  // Ground east of the old town (the old town ends at x = 394).
  ctx.fillStyle = '#0c1210'; ctx.fillRect(X(408), Y(-176), X(496) - X(408), (maxZ - minZ) * sc);
  ctx.fillStyle = '#11151a'; ctx.fillRect(X(416), Y(-164), X(490) - X(416), 328 * sc);
  // Two avenues and seven cross streets that meet the old road grid at x = 394.
  ctx.strokeStyle = '#262d36'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
  for (const rx of [430, 482]) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-164)); ctx.lineTo(X(rx), Y(164)); ctx.stroke(); }
  for (const rz of EAST_ROAD_Z) { ctx.beginPath(); ctx.moveTo(X(394), Y(rz)); ctx.lineTo(X(488), Y(rz)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([6, 10]);
  for (const rx of [430, 482]) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-164)); ctx.lineTo(X(rx), Y(164)); ctx.stroke(); }
  for (const rz of EAST_ROAD_Z) { ctx.beginPath(); ctx.moveTo(X(394), Y(rz)); ctx.lineTo(X(488), Y(rz)); ctx.stroke(); }
  ctx.setLineDash([]);
  const labels: { x: number; y: number; text: string; strong: boolean }[] = [];
  // Buildings in the new part of the map (x > 420): Eastgate homes, flats and lots.
  const list: any[] = [...(g.__eastDistrict?.buildings || []), ...(g.__eastServices?.buildings || [])];
  const owned = new Map<string, any>((s.properties || []).map((p: any) => [p.buildingId, p] as [string, any]));
  const bizs = new Map<string, any>((s.businesses || []).map((b: any) => [b.buildingId, b] as [string, any]));
  for (const b of list) {
    if (b.x < 420) continue;
    const x = X(b.x - b.w / 2), y = Y(b.z - b.d / 2), w = Math.max(5, b.w * sc), h = Math.max(5, b.d * sc);
    const prop = owned.get(b.id); const biz = bizs.get(b.id);
    if (biz) { ctx.fillStyle = '#12261b'; ctx.strokeStyle = '#82b382'; ctx.lineWidth = 2; }
    else if (prop) { ctx.fillStyle = '#2a2114'; ctx.strokeStyle = '#efb14a'; ctx.lineWidth = 2; }
    else { ctx.fillStyle = b.businessLot ? '#1b222b' : '#171d25'; ctx.strokeStyle = '#415066'; ctx.lineWidth = 1; }
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
    labels.push({ x: x + w / 2, y: y + h / 2 + 4, text: (biz?.name ?? b.name).toUpperCase(), strong: !!(biz || prop) });
  }
  // Shop-row labels (Northgate Row and Eastgate Row, z = -170) are drawn again because the ground fill covers their right ends.
  for (const b of ((g.__newStores?.stores || []) as any[])) labels.push({ x: X(b.x), y: Y(b.z) + 4, text: String(b.name).toUpperCase(), strong: false });
  ctx.textAlign = 'center';
  for (const l of labels) {
    ctx.font = l.strong ? '700 11.5px Inter, Arial, sans-serif' : '500 9.5px Inter, Arial, sans-serif';
    const tw = ctx.measureText(l.text).width;
    if (l.strong) { ctx.fillStyle = 'rgba(6,8,11,0.82)'; ctx.fillRect(l.x - tw / 2 - 5, l.y - 11, tw + 10, 15); }
    ctx.fillStyle = l.strong ? '#f4d596' : 'rgba(196,200,206,0.8)'; ctx.fillText(l.text, l.x, l.y);
  }
  ctx.fillStyle = '#8b95a3'; ctx.font = '600 12px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('EASTGATE', X(456), Y(-142));
  // Marks and the player dot go on top of the new ground.
  for (const m of g.mapMarkers()) {
    const mx = X(m.x), my = Y(m.z); ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#6fd3e0'; ctx.strokeStyle = '#06202a'; ctx.lineWidth = 1.5; ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12); ctx.restore();
    ctx.fillStyle = '#bff1f7'; ctx.font = '600 10px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(m.label.toUpperCase(), mx, my - 12);
  }
  let px = info.x, pz = info.z; const yaw = info.yaw; let inside = false;
  if (info.mode === 'interior' && info.interiorBuildingId) { const b = (BUILDING_BY_ID as any)[info.interiorBuildingId]; if (b) { px = b.x; pz = b.z; inside = true; } }
  try { g.ui.drawPlayerDot(ctx, X(px), Y(pz), yaw, inside); } catch { /* dot is optional */ }
}
