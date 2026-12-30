// Raid cast: the police and FBI cars, agents and colliders for a roadblock or a raid.
// Used by the raids overlay (roadRaids.ts).
import * as THREE from 'three';
import * as DATA from './data';
import { createHumanoid, type HumanoidRig } from './humanoid';
import { createVehicleMesh } from './vehicleModel';
import { addCollider } from './worldkit';

const CAR_COLORS: Record<string, string> = { police: '#1d2a44', fbi: '#14161c' };

export interface RaidScene {
  kind: 'roadblock' | 'raid'; x: number; z: number; name: string; group: THREE.Group; rigs: HumanoidRig[];
  bars: THREE.MeshStandardMaterial[]; cols: any[]; t: number; ttl: number; checked: boolean; passed: boolean;
}

export function makeCast(root: THREE.Object3D, cols: any[]): { buildRoadblock: (x: number, z: number, vertical: boolean, px: number, pz: number) => RaidScene; buildRaid: (b: any) => RaidScene } {
  const look = (i: number): any => (DATA as any).ap(i % 5, 'short', 0x161616, i % 2 ? 'stubble' : 'none', 'square', 0.55 + (i % 3) * 0.05, 1.0, false, 'none', false, false);
  const addCar = (grp: THREE.Group, kind: string, x: number, z: number, yaw: number, bars: THREE.MeshStandardMaterial[]): void => {
    const vm = createVehicleMesh(kind as any, CAR_COLORS[kind] ?? '#1d2a44');
    vm.group.position.set(x, 0, z); vm.group.rotation.y = yaw; vm.group.name = 'nt_raid_car'; grp.add(vm.group);
    const red = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 2.2, roughness: 0.4 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x3a7bff, emissive: 0x3a7bff, emissiveIntensity: 2.2, roughness: 0.4 });
    bars.push(red, blue);
    const lights: [THREE.MeshStandardMaterial, number][] = [[red, -0.32], [blue, 0.32]];
    for (const [mat, dx] of lights) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.26), mat); bar.position.set(dx, 1.5, 0.15); vm.group.add(bar);
    }
  };
  const addAgent = (grp: THREE.Group, style: string, x: number, z: number, yaw: number, i: number, rigs: HumanoidRig[]): void => {
    const rig = createHumanoid(look(i), style as any, 4400 + i * 17);
    rig.group.position.set(x, 0, z); rig.group.rotation.y = yaw; grp.add(rig.group); rigs.push(rig);
  };
  const blockCol = (sc: RaidScene, x: number, z: number, hx: number, hz: number): void => {
    sc.cols.push(addCollider(cols, x - hx, x + hx, z - hz, z + hz, { cam: false, nav: false }));
  };

  // Cars parked across the road, officers and FBI behind them.
  const buildRoadblock = (x: number, z: number, vertical: boolean, px: number, pz: number): RaidScene => {
    const grp = new THREE.Group(); grp.name = 'nt_roadblock'; root.add(grp);
    const sc: RaidScene = { kind: 'roadblock', x, z, name: 'the road', group: grp, rigs: [], bars: [], cols: [], t: 0, ttl: 55, checked: false, passed: false };
    const P = (across: number, along: number): [number, number] => vertical ? [x + across, z + along] : [x + along, z + across];
    const yawAcross = vertical ? Math.PI / 2 : 0;
    for (const along of [-2.2, 2.2]) {
      const [cx, cz] = P(0, along); addCar(grp, 'police', cx, cz, yawAcross, sc.bars);
      blockCol(sc, cx, cz, vertical ? 2.3 : 1.05, vertical ? 1.05 : 2.3);
    }
    const [fx, fz] = P(1.2, -5.8); addCar(grp, 'fbi', fx, fz, yawAcross + 0.35, sc.bars);
    blockCol(sc, fx, fz, 1.1, 1.1);
    let i = 0;
    for (const across of [-2.6, -0.9, 0.9, 2.6]) {
      const [ax, az] = P(across, 4.0);
      addAgent(grp, i === 1 ? 'fbi' : 'officer', ax, az, Math.atan2(px - ax, pz - az) + (i - 1.5) * 0.12, i, sc.rigs); i++;
    }
    return sc;
  };

  // Cars outside a building, officers and FBI at the door.
  const buildRaid = (b: any): RaidScene => {
    const grp = new THREE.Group(); grp.name = 'nt_raid'; root.add(grp);
    const fx = b.x, fz = b.z + (b.d ?? 8) / 2 + 2.0;
    const sc: RaidScene = { kind: 'raid', x: fx, z: fz, name: b.name, group: grp, rigs: [], bars: [], cols: [], t: 0, ttl: 55, checked: false, passed: false };
    addCar(grp, 'police', fx - 4.6, fz + 2.6, 0.3, sc.bars); blockCol(sc, fx - 4.6, fz + 2.6, 1.4, 1.4);
    addCar(grp, 'police', fx + 4.8, fz + 2.4, -0.25, sc.bars); blockCol(sc, fx + 4.8, fz + 2.4, 1.4, 1.4);
    addCar(grp, 'fbi', fx + 0.2, fz + 5.6, 0, sc.bars); blockCol(sc, fx + 0.2, fz + 5.6, 1.2, 2.3);
    const spots: [string, number, number][] = [['officer', -1.6, 0.4], ['officer', 0.3, -0.2], ['officer', 1.9, 0.5], ['fbi', -0.7, 1.4], ['fbi', 1.2, 1.6]];
    spots.forEach(([style, dx, dz], i) => {
      const ax = fx + dx, az = fz + dz;
      addAgent(grp, style, ax, az, Math.atan2(b.x - ax, b.z - az), i, sc.rigs);
    });
    return sc;
  };

  return { buildRoadblock, buildRaid };
}
