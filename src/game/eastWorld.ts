// Eastgate world and map drawing helpers (used by eastDistrict.ts).
import * as THREE from 'three';

export const EAST_ROAD_Z = [-156, -104, -52, 0, 52, 104, 156];

/** Streets, pavements, lamps and trees for the eastern district, added to the city root. */
export function buildEastWorld(city: any, buildings: any[]): void {
  const root: THREE.Object3D = city.data.root;
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.95 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8d8f8c, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.6, metalness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc878, emissiveIntensity: 1.6 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.95 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4c774a, roughness: 0.92 });
  const plane = (w: number, d: number, x: number, z: number, mat: THREE.Material, y: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; root.add(m);
  };
  const cyl = (r1: number, r2: number, h: number, x: number, y: number, z: number, mat: THREE.Material): void => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 8), mat); m.position.set(x, y, z); root.add(m);
  };
  // Two north-south avenues and seven east-west streets joined to the old town grid.
  plane(12, 324, 430, 0, asphalt, 0.014); plane(12, 324, 482, 0, asphalt, 0.014);
  for (const rz of EAST_ROAD_Z) plane(92, 12, 446, rz, asphalt, 0.016);
  // Pavement slab under every building.
  for (const b of buildings) plane(b.w + 3, b.d + 3, b.x, b.z, concrete, 0.03);
  // Lamps and trees.
  for (const z of [-143, -91, -39, 13, 65, 117]) {
    for (const x of [434.6, 477.4]) {
      cyl(0.07, 0.09, 5, x, 2.5, z, metal);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), bulbMat); bulb.position.set(x, 5.05, z); root.add(bulb);
    }
    cyl(0.16, 0.22, 2.6, 488.4, 1.3, z, bark);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), leaf); c.position.set(488.4, 3.6, z); c.scale.y = 1.1; root.add(c);
  }
}

/** Paints the Eastgate ground and streets into the blank right side of the city map, using the game's own map scale. */
export function preDrawEastMap(info: any): void {
  if (!info || info.mode !== 'city') return;
  const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null; if (!canvas) return; const ctx = canvas.getContext('2d'); if (!ctx) return;
  const W = canvas.width, H = canvas.height; const minX = 100, maxX = 408, minZ = -176, maxZ = 178;
  const sc = Math.min((W - 50) / (maxX - minX), (H - 50) / (maxZ - minZ)); const ox = (W - (maxX - minX) * sc) / 2; const oy = (H - (maxZ - minZ) * sc) / 2;
  const X = (wx: number): number => ox + (wx - minX) * sc; const Y = (wz: number): number => oy + (wz - minZ) * sc;
  ctx.fillStyle = '#0c1210'; ctx.fillRect(X(406), Y(-176), X(492) - X(406), (maxZ - minZ) * sc);
  ctx.fillStyle = '#11151a'; ctx.fillRect(X(416), Y(-164), X(490) - X(416), 328 * sc);
  ctx.strokeStyle = '#262d36'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
  for (const rx of [430, 482]) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-164)); ctx.lineTo(X(rx), Y(164)); ctx.stroke(); }
  for (const rz of EAST_ROAD_Z) { ctx.beginPath(); ctx.moveTo(X(390), Y(rz)); ctx.lineTo(X(488), Y(rz)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([6, 10]);
  for (const rx of [430, 482]) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-164)); ctx.lineTo(X(rx), Y(164)); ctx.stroke(); }
  for (const rz of EAST_ROAD_Z) { ctx.beginPath(); ctx.moveTo(X(390), Y(rz)); ctx.lineTo(X(488), Y(rz)); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.fillStyle = '#8b95a3'; ctx.font = '600 12px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('EASTGATE', X(456), Y(-165));
}
