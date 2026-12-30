// Cash machine model shared by the business ATM overlay (businessAtm.ts).
import * as THREE from 'three';
import { addCollider, addSign, boxMesh, std } from './worldkit';

export interface AtmModelOpts {
  id: string; tag: string; label: string; signSub: string; signBg: string; signFg: string;
  shell: number; trim: number; onUse: () => void;
}

export function placeAtmModel(rt: any, x: number, z: number, rot: number, o: AtmModelOpts): void {
  const grp = new THREE.Group(); grp.name = o.id;
  grp.position.set(x, 0, z); grp.rotation.y = rot; rt.root.add(grp);
  const shell = std(o.shell, 0.55, 0.35); const trim = std(o.trim, 0.5, 0.45); const steel = std(0x9aa3ab, 0.4, 0.6);
  const screen = new THREE.MeshStandardMaterial({ color: 0x2f7fd0, emissive: 0x2f7fd0, emissiveIntensity: 0.9, roughness: 0.3 });
  const green = new THREE.MeshStandardMaterial({ color: 0x46d17a, emissive: 0x46d17a, emissiveIntensity: 1.2, roughness: 0.4 });
  grp.add(boxMesh(0.86, 0.12, 0.6, 0, 0.06, 0, trim));
  grp.add(boxMesh(0.8, 1.62, 0.52, 0, 0.93, 0, shell));
  grp.add(boxMesh(0.56, 0.36, 0.04, 0, 1.42, 0.275, screen, false));
  grp.add(boxMesh(0.4, 0.3, 0.04, 0, 1.06, 0.275, trim, false));
  grp.add(boxMesh(0.3, 0.03, 0.03, 0, 0.9, 0.29, steel, false));
  grp.add(boxMesh(0.44, 0.05, 0.04, 0, 0.7, 0.29, steel, false));
  grp.add(boxMesh(0.86, 0.26, 0.46, 0, 1.87, 0, trim));
  grp.add(boxMesh(0.06, 0.06, 0.04, 0.3, 1.22, 0.275, green, false));
  addSign(grp as any, 'ATM', 0, 1.87, 0.235, 0.78, 0.22, 0, o.signBg, o.signFg, o.signSub);
  addCollider(rt.colliders, x - 0.3, x + 0.3, z - 0.45, z + 0.45, { cam: false });
  const off = rot < 0 ? -0.85 : 0.85;
  rt.interactables.push({ id: o.id, label: o.label, pos: new THREE.Vector3(x + off, 1.2, z), radius: 1.7, tag: o.tag, action: o.onUse });
}
