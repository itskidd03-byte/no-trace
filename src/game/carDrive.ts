// Per-model driving feel (installed from main.ts): every owned library car uses the top speed and
// fuel use of its own model (set in dealerCars.ts), gains acceleration and braking from its model
// (accel / brake in carList.ts), goes 10% faster per engine kit level and 25% further on an economy
// tune. Dirty, damaged cars show a darker body (mesh rebuilt by dealerCars.refresh) and smoke from
// the bonnet once damage passes 55%.
import * as THREE from 'three';
import type { Game } from './game';
import { CAR_MODEL_BY_ID } from './carList';

export function installCarDrive(game: Game): void {
  const g = game as any; if (!g || !g.engine || g.__carDriveInstalled) return;
  g.__carDriveInstalled = true;
  const prevFuel = new Map<string, number>();
  let dirtT = 0; let emitT = 0; let cursor = 0;
  const N = 26; const pos = new Float32Array(N * 3); const life = new Float32Array(N); const vel = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { pos[i * 3 + 1] = -100; life[i] = 0; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0x5c5955, size: 0.6, transparent: true, opacity: 0.5, depthWrite: false });
  const smoke = new THREE.Points(geo, mat); smoke.name = 'nt:damage_smoke'; smoke.frustumCulled = false;
  const key = (c: string): boolean => !!g.engine.keys?.has?.(c);

  const tune = (dt: number): void => {
    const d = g.driving; if (!d || !d.inst?.ownedId) return;
    const inst = d.inst; const v = g.state.vehicles.find((x: any) => x.id === inst.ownedId);
    const m = v?.model ? CAR_MODEL_BY_ID[v.model] : null; if (!m) return;
    const lvl = v.upgrades?.engine || 0;
    const pf = prevFuel.has(v.id) ? prevFuel.get(v.id)! : inst.fuel;
    if (v.upgrades?.eco && inst.fuel < pf - 0.000001) inst.fuel = Math.min(pf, inst.fuel + (pf - inst.fuel) * 0.25);
    prevFuel.set(v.id, inst.fuel);
    const fwd = key('KeyW') || key('ArrowUp') || (g.engine.isTouch && (g.engine.touchMove?.y || 0) > 0.1);
    const back = key('KeyS') || key('ArrowDown') || (g.engine.isTouch && (g.engine.touchMove?.y || 0) < -0.1);
    // In the base game the real top speed comes from thrust (8.5) against drag (0.5 per second), so the model's
    // accel and the engine kit change the thrust: accel 1.2 = eager, 0.7 = lazy; each engine kit adds 10% power.
    if (fwd && inst.fuel > 0 && d.speed > 0.2) d.speed += ((m.accel - 1) * 14 + lvl * 0.85) * dt;
    if (back && d.speed > 0.2) d.speed = Math.max(0.2, d.speed - (m.brake - 1) * 25 * dt);
  };

  // Dirt: rebuild the mesh of a car when its damage crosses a 25% step (0-24 clean, 75-100 filthy).
  const dirt = (dt: number): void => {
    dirtT += dt; if (dirtT < 0.5) return; dirtT = 0;
    for (const v of g.state.vehicles) {
      if (!v.model) continue;
      const inst = g.cityVehicles?.find((c: any) => c.ownedId === v.id); if (!inst?.mesh?.__carKey) continue;
      const want = `${v.model}|${v.paint || ''}|${Math.floor((v.damage || 0) / 25)}`;
      if (inst.mesh.__carKey !== want) g.__dealerCars?.refresh?.(v);
    }
  };

  const puff = (dt: number): void => {
    if (!smoke.parent) { const root = g.cityWorld?.data?.root; if (root) root.add(smoke); }
    emitT -= dt;
    const px = g.playerPos.x, pz = g.playerPos.z;
    const car = (g.cityVehicles || []).find((c: any) => (c.damage || 0) >= 55 && c.mesh && Math.hypot(c.x - px, c.z - pz) < 60);
    if (car && emitT <= 0) {
      emitT = 0.08; const i = cursor; cursor = (cursor + 1) % N;
      const fx = Math.sin(car.yaw || 0), fz = Math.cos(car.yaw || 0); const hl = car.mesh.size?.halfL ?? 2.2;
      pos[i * 3] = car.x + fx * hl * 0.55; pos[i * 3 + 1] = 0.85; pos[i * 3 + 2] = car.z + fz * hl * 0.55;
      vel[i * 2] = (Math.random() - 0.5) * 0.5 + fx * 0.4; vel[i * 2 + 1] = (Math.random() - 0.5) * 0.5 + fz * 0.4; life[i] = 1;
    }
    let any = false;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue; any = true; life[i] -= dt / 1.1;
      if (life[i] <= 0) { pos[i * 3 + 1] = -100; continue; }
      pos[i * 3] += vel[i * 2] * dt; pos[i * 3 + 2] += vel[i * 2 + 1] * dt; pos[i * 3 + 1] += 1.5 * dt;
    }
    if (any || emitT <= 0) geo.attributes.position.needsUpdate = true;
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => {
    origUpdate(dt);
    try { tune(dt); dirt(dt); puff(dt); } catch (e) { console.warn('car drive', e); }
  };
  g.__carDrive = { smoke, prevFuel, tune };
}
