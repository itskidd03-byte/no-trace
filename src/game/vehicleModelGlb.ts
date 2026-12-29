// CC0 car bodies for the plain street vehicles (sedan, taxi, sports, van, pickup).
// Thin wrapper around vehicleModel.ts: when a GLB car is loaded (see glbVehicles.ts) it is used; otherwise,
// and for every other kind (police, ambulance, truck, motorcycle...), the original code-built vehicle is
// returned unchanged. vite.config.ts points './vehicleModel' imports at this file; it imports the original
// through a different path ('../game/vehicleModel'), so there is no loop.
import * as THREE from 'three';
import {
  createVehicleMesh as createProceduralVehicle, type VehicleMesh, type VehicleModelKind,
} from '../game/vehicleModel';
import { createGlbVehicleFor } from './glbVehicles';

export * from '../game/vehicleModel';

/** Headlight positions [x, y] for the kinds that can use a GLB car (same values as in vehicleModel.ts). */
const HEADLIGHTS: Partial<Record<VehicleModelKind, [number, number][]>> = {
  sedan: [[-0.60, 0.735], [0.60, 0.735]], taxi: [[-0.60, 0.735], [0.60, 0.735]],
  sports: [[-0.58, 0.66], [0.58, 0.66]], van: [[-0.72, 0.90], [0.72, 0.90]],
  pickup: [[-0.68, 0.92], [0.68, 0.92]],
};
const BEAM_LEN = 6.5;
const BEAM_TILT = 0.08;
let beamGeo: THREE.BufferGeometry | null = null;
function getBeamGeo(): THREE.BufferGeometry {
  if (beamGeo) return beamGeo;
  // Open cone: apex at the origin, open base at z = +BEAM_LEN (same shape as the procedural beams).
  const geo = new THREE.ConeGeometry(1.55, BEAM_LEN, 10, 1, true);
  geo.translate(0, -BEAM_LEN / 2, 0);
  geo.rotateX(-Math.PI / 2);
  beamGeo = geo;
  return geo;
}

export function createVehicleMesh(kind: VehicleModelKind, color: string | number, accent?: string): VehicleMesh {
  const glb = createGlbVehicleFor(kind, color);
  if (!glb) return createProceduralVehicle(kind, color, accent);

  const group = new THREE.Group();
  group.add(glb.group);
  const { wheels, frontWheels, size, headMat, tailMat } = glb;

  // Headlight beam cones (hidden until the game turns them on at night).
  const beams = new THREE.Group(); beams.name = 'beams'; beams.visible = false;
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  for (const [lx, ly] of HEADLIGHTS[kind] ?? HEADLIGHTS.sedan ?? []) {
    const b = new THREE.Mesh(getBeamGeo(), beamMat);
    b.position.set(lx, ly, size.halfL + 0.03); b.rotation.x = BEAM_TILT;
    b.castShadow = false; b.receiveShadow = false; b.frustumCulled = false;
    beams.add(b);
  }
  group.add(beams);

  const headLamp = new THREE.PointLight(0xffe4b5, 0, 15, 1.6);
  headLamp.position.set(0, 0.9, size.halfL + 1.0);
  group.add(headLamp);

  // Soft contact shadow under the car.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(size.halfW * 1.25, size.halfL * 0.45), 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; blob.scale.set(1, 1.6, 1); group.add(blob);

  return { group, wheels, frontWheels, beams, headMat, tailMat, headLamp, size: { halfW: size.halfW, halfL: size.halfL } };
}
