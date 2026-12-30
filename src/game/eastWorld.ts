// Eastgate world helpers (used by eastDistrict.ts and eastServices.ts): streets, pavements, lamps and trees.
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
  // Roads, lamps and trees are added once; pavement slabs are added for every building passed in.
  if (!(root as any).__ntEastRoads) {
    (root as any).__ntEastRoads = true;
    // Two north-south avenues and seven east-west streets. The north street reaches the Eastgate Row shops.
    plane(12, 324, 430, 0, asphalt, 0.014); plane(12, 324, 482, 0, asphalt, 0.014);
    for (const rz of EAST_ROAD_Z) { if (rz === -156) plane(146, 12, 429, rz, asphalt, 0.016); else plane(92, 12, 446, rz, asphalt, 0.016); }
    for (const z of [-143, -91, -39, 13, 65, 117]) {
      for (const x of [434.6, 477.4]) {
        cyl(0.07, 0.09, 5, x, 2.5, z, metal);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), bulbMat); bulb.position.set(x, 5.05, z); root.add(bulb);
      }
      cyl(0.16, 0.22, 2.6, 488.4, 1.3, z, bark);
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), leaf); c.position.set(488.4, 3.6, z); c.scale.y = 1.1; root.add(c);
    }
  }
  for (const b of buildings) plane(b.w + 3, b.d + 3, b.x, b.z, concrete, 0.03);
}
