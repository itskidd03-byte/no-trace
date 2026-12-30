// Street cars (installed from main.ts): parked cars and moving traffic use the dealer car library
// models (carList.ts), so SUVs, trucks, vans and sports cars from the showrooms also stand at the
// kerb and drive through town. Taxis keep their own cab with the roof sign; two-wheelers stay as is.
import type { Game } from './game';
import { CAR_MODELS, type CarType } from './carList';
import { createCarModelMesh } from './carLibrary';

const of = (t: CarType): string[] => CAR_MODELS.filter((m) => m.type === t).map((m) => m.id);
const SEDANS = [...of('sedan'), ...of('suv')];
const VANS = ['street_minivan_pudim', 'rally_van_cafune'];
function pick(kind: string, i: number): string | null {
  if (kind === 'sedan') return SEDANS[i % SEDANS.length];
  if (kind === 'suv') return of('suv')[i % 5];
  if (kind === 'van') return VANS[i % VANS.length];
  if (kind === 'pickup' || kind === 'truck') return of('truck')[i % 5];
  if (kind === 'sports') return of('sports')[i % 5];
  return null;
}

export function installCarStreet(game: Game): void {
  const g = game as any; if (!g || !g.engine || g.__carStreetInstalled) return;
  g.__carStreetInstalled = true;
  const swapped: { parked: number; traffic: number } = { parked: 0, traffic: 0 };
  let tries = 0; let done = false;

  const run = (): void => {
    const root = g.cityWorld?.data?.root; if (!root) return;
    for (const inst of g.cityVehicles || []) {
      if (inst.owned || inst.ownedId || inst.__streetModel || !inst.mesh) continue;
      const id = pick(inst.kind, swapped.parked); if (!id) continue;
      const mesh = createCarModelMesh(id); if (!mesh) continue;
      try { root.remove(inst.mesh.group); } catch { /* ignore */ }
      mesh.group.name = 'nt:street_' + id; mesh.group.position.set(inst.x, 0, inst.z); mesh.group.rotation.set(0, inst.yaw, 0, 'YXZ'); root.add(mesh.group);
      (mesh as any).__streetModel = id; inst.mesh = mesh; inst.__streetModel = id; swapped.parked++;
    }
    for (const t of g.traffic || []) {
      if (t.__streetModel || !t.mesh) continue;
      const id = pick(t.kind, swapped.traffic); if (!id) continue;
      const mesh = createCarModelMesh(id); if (!mesh) continue;
      const keep = t.group; mesh.group.position.copy(keep.position); mesh.group.rotation.copy(keep.rotation);
      try { root.remove(keep); } catch { /* ignore */ }
      root.add(mesh.group);
      (mesh as any).__streetModel = id; t.group = mesh.group; t.mesh = mesh; t.__streetModel = id; swapped.traffic++;
    }
    if (swapped.traffic >= (g.traffic?.length || 0) && (g.traffic?.length || 0) > 0 && swapped.parked > 0) done = true;
  };

  try { run(); } catch (e) { console.warn('car street', e); }
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => {
    origUpdate(dt);
    // The city and its traffic can be built after this overlay is installed; retry for a few seconds.
    if (!done && tries < 300) { tries++; try { run(); } catch (e) { console.warn('car street', e); } }
  };
  g.__carStreet = swapped;
}
