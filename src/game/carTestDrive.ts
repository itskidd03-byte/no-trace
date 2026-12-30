// Test drives (installed from main.ts): a small stand in front of each dealership lets the player
// take any model that dealer sells for a short drive. The test car is free, has no owner and no
// trunk; the drive ends when the player gets out, the car goes back to the forecourt and the player
// stands at the dealer door again.
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import { CAR_MODELS, CAR_MODEL_BY_ID, CAR_TYPE_BY_ID } from './carList';
import { createCarModelMesh } from './carLibrary';
import { STOCK } from './autoDealers';

export function installCarTestDrive(game: Game): void {
  const g = game as any; if (!g || !g.engine || !g.cityWorld || g.__carTestDriveInstalled) return;
  g.__carTestDriveInstalled = true;
  const data = g.cityWorld.data; const root = data.root; const list = data.interactables;
  const home = new Map<string, { x: number; z: number }>();

  const start = (bld: any, modelId: string): void => {
    const m = CAR_MODEL_BY_ID[modelId]; if (!m) return;
    if (g.driving) { g.ui.toast('Step out of your car first.', 'bad'); return; }
    const mesh = createCarModelMesh(modelId, 'stock', 0); if (!mesh) { g.ui.toast('That car is not ready yet.', 'bad'); return; }
    const spot = g.__autoDealers.spotFor(bld, 1); // nearest kerb space beside the door, clear of the display cars
    mesh.group.position.set(spot.x, 0, spot.z); mesh.group.rotation.set(0, spot.yaw, 0, 'YXZ'); root.add(mesh.group);
    const inst: any = { owned: true, stolen: false, ownedId: undefined, kind: modelId, model: modelId, name: 'Test drive: ' + m.name, color: m.color, x: spot.x, z: spot.z, yaw: spot.yaw, fuel: 100, damage: 0, mesh, __testDrive: true, __dealerId: bld.id };
    g.cityVehicles.push(inst);
    g.enterVehicle(inst);
    g.ui.toast(`Test drive: the ${m.name}. Get out when you are done; the car goes back to ${bld.name}.`, 'good');
  };

  const openMenu = (bId: string): void => {
    const bld = (DATA.BUILDING_BY_ID as any)[bId]; const st = STOCK[bId]; if (!bld || !st) return;
    const models = CAR_MODELS.filter((m) => st.types.includes(m.type));
    const choices: any[] = models.map((m) => ({
      label: `Drive the ${m.name} — ${m.body}`,
      desc: `${CAR_TYPE_BY_ID[m.type].label} · top speed ${Math.round(m.speed * 2.24)} mph · ${m.seats} seats. Free, no deposit.`,
      action: () => { g.ui.closeModal(); start(bld, m.id); },
    }));
    choices.push({ label: 'Not now', action: () => g.ui.closeModal() });
    g.ui.openChoiceModal({ kicker: 'Test drive', title: bld.name, html: `<p>Take one of the cars in front of ${bld.name} for a drive around town. Fuel and damage are on the dealer. Get out of the car to end the drive.</p>`, choices, wide: true });
  };

  for (const bId of Object.keys(STOCK)) {
    const b = (DATA.BUILDING_BY_ID as any)[bId]; if (!b) continue;
    const fz = b.z + b.d / 2; const x = b.x + 2.0, z = fz + 1.3;
    home.set(bId, { x: b.x, z: fz + 2.2 });
    // A small key stand: post with a board on top.
    const stand = new THREE.Group(); stand.name = 'nt:testdrive_' + bId;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.6 }));
    post.position.y = 0.5; stand.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.06), new THREE.MeshStandardMaterial({ color: 0xd9a62e, roughness: 0.5, emissive: 0x5a3f0c, emissiveIntensity: 0.6 }));
    board.position.y = 1.12; board.rotation.y = 0.0; stand.add(board);
    stand.position.set(x, 0, z); root.add(stand);
    list.push({ id: 'testdrive:' + bId, label: `Test drive a car from ${b.name}`, pos: new THREE.Vector3(x, 0.95, z), radius: 2.1, tag: 'test_drive', action: () => openMenu(bId) });
  }

  const origExit = g.exitVehicle.bind(g);
  g.exitVehicle = (): void => {
    const inst = g.driving?.inst;
    origExit();
    if (inst && (inst as any).__testDrive) {
      try { root.remove(inst.mesh.group); } catch { /* ignore */ }
      const i = g.cityVehicles.indexOf(inst); if (i >= 0) g.cityVehicles.splice(i, 1);
      const h = home.get(inst.__dealerId || '') || home.get('harbor_used_cars');
      if (h && g.worldMode === 'city') { g.playerPos.set(h.x, 0, h.z); g.camReady = false; }
      g.ui.toast('Test drive over. The car goes back to the forecourt.', 'note');
    }
  };
  g.__carTestDrive = { start, openMenu, home };
}
