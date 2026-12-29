// Blood and injury effects: pooled particles, pooled ground decals, and blood stains on wounded characters.
// Kept subtle and non-graphic: small dark drops, a few stains, and short-lived marks on the floor.
import * as THREE from 'three';

function blotTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(96,8,10,0.95)'); grad.addColorStop(0.55, 'rgba(84,8,10,0.8)'); grad.addColorStop(1, 'rgba(70,6,8,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  // Irregular droplets around the edge so no two marks look like plain circles.
  g.fillStyle = 'rgba(88,8,10,0.85)';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4, r = 15 + (i % 3) * 5;
    g.beginPath(); g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 1.6 + (i % 3), 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const DUST = 999; // particle is parked far below the world when idle

export class BloodFx {
  private root = new THREE.Group();
  private tex: THREE.CanvasTexture | null = null;
  private mat: THREE.MeshBasicMaterial | null = null;
  // Particles
  private readonly PN = 160;
  private pts: THREE.Points; private pPos: Float32Array; private pVel: Float32Array; private pLife: Float32Array; private pHead = 0;
  // Ground decals
  private decals: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; max: number }[] = []; private dHead = 0;
  // Clothing stains per rig
  private stains = new WeakMap<object, { level: number; meshes: THREE.Mesh[]; owner: THREE.Object3D }>();
  private _v = new THREE.Vector3(); private _q = new THREE.Quaternion(); private _m = new THREE.Matrix4();

  constructor(scene: THREE.Object3D) {
    this.root.name = 'combat-fx'; scene.add(this.root);
    this.tex = blotTexture();
    this.mat = this.tex ? new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) : null;
    // Particles: one draw call, small dark drops.
    this.pPos = new Float32Array(this.PN * 3); this.pVel = new Float32Array(this.PN * 3); this.pLife = new Float32Array(this.PN);
    for (let i = 0; i < this.PN; i++) this.pPos[i * 3 + 1] = DUST;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x7a0c0e, size: 0.055, transparent: true, opacity: 0.92, depthWrite: false, sizeAttenuation: true }));
    this.pts.frustumCulled = false; this.root.add(this.pts);
    // Ground decals: a fixed pool recycled oldest-first.
    if (this.tex) {
      const pg = new THREE.PlaneGeometry(1, 1);
      for (let i = 0; i < 30; i++) {
        const m = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const mesh = new THREE.Mesh(pg, m); mesh.visible = false; mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 2; mesh.frustumCulled = false;
        this.root.add(mesh); this.decals.push({ mesh, mat: m, life: 0, max: 70 });
      }
    }
  }

  /** A burst of drops at a point, thrown along (dx, dz) with a little lift. */
  burst(x: number, y: number, z: number, dx: number, dz: number, count: number, power = 1): void {
    const n = Math.max(1, Math.min(count, 26));
    for (let k = 0; k < n; k++) {
      const i = this.pHead; this.pHead = (this.pHead + 1) % this.PN;
      const sp = (0.7 + Math.random() * 1.9) * power;
      const side = (Math.random() - 0.5) * 1.6;
      this.pPos[i * 3] = x + (Math.random() - 0.5) * 0.12; this.pPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.16; this.pPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.12;
      this.pVel[i * 3] = dx * sp - dz * side; this.pVel[i * 3 + 1] = 0.7 + Math.random() * 1.6 * power; this.pVel[i * 3 + 2] = dz * sp + dx * side;
      this.pLife[i] = 0.45 + Math.random() * 0.45;
    }
  }

  /** A flat blood mark on the ground at (x, z). */
  ground(x: number, z: number, size = 0.34, y = 0.012): void {
    if (!this.decals.length) return;
    const d = this.decals[this.dHead]; this.dHead = (this.dHead + 1) % this.decals.length;
    d.mesh.position.set(x, y, z); d.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    d.mesh.scale.set(size * (0.8 + Math.random() * 0.5), size * (0.8 + Math.random() * 0.5), 1);
    d.life = d.max; d.mesh.visible = true; d.mat.opacity = 0.62;
  }

  /** Confirmed hit: drops fly away from the attacker, and a small mark may land on the ground. */
  hit(x: number, y: number, z: number, dx: number, dz: number, power = 1): void {
    this.burst(x, y, z, dx, dz, Math.round(4 + 6 * power), 0.8 + 0.4 * power);
    if (Math.random() < 0.45 + 0.2 * power) this.ground(x + dx * 0.35 + (Math.random() - 0.5) * 0.3, z + dz * 0.35 + (Math.random() - 0.5) * 0.3, 0.2 + 0.14 * power);
  }

  /** Heavy impact: bigger burst, more marks. */
  heavy(x: number, y: number, z: number, dx: number, dz: number): void {
    this.burst(x, y, z, dx, dz, 16, 1.35);
    this.ground(x + dx * 0.4 + (Math.random() - 0.5) * 0.35, z + dz * 0.4 + (Math.random() - 0.35) * 0.35, 0.4);
    this.ground(x + dx * 0.7 + (Math.random() - 0.5) * 0.5, z + dz * 0.7 + (Math.random() - 0.5) * 0.5, 0.24);
  }

  /** Blood drops left on the floor by a wounded person who is moving. */
  drip(x: number, z: number, size = 0.14): void { this.ground(x + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2, size); }

  /**
   * Set the blood stain level (0..3) of a wounded character. Stains are small flat blotches parented to the chest,
   * belly and thigh bones, so they ride with the animation. Needs the rig to be placed in the world.
   */
  stain(rig: any, level: number): void {
    if (!this.tex) return;
    if (!rig || !rig.body) return;
    let st = this.stains.get(rig);
    if (!st) {
      const owner: THREE.Object3D = rig.body;
      st = { level: 0, meshes: [], owner };
      this.stains.set(rig, st);
    }
    if (level <= 0) { for (const m of st.meshes) m.visible = false; st.level = 0; return; }
    if (level < st.level) { st.meshes.forEach((m, i) => { m.visible = i < Math.min(3, level); }); st.level = level; return; }
    if (level === st.level) return;
    const spots: [string, [number, number, number], number, [number, number, number]][] = [
      ['Peito', [0.04, 0.1, 0.135], 0.2, [0, 0.05, 0]],
      ['Coluna', [-0.05, 0.06, 0.125], 0.17, [0.2, -0.1, 0]],
      ['Coxa_E', [0.03, -0.1, 0.09], 0.15, [0.1, 0.3, 0]],
    ];
    rig.group.updateMatrixWorld(true);
    for (let i = st.meshes.length; i < Math.min(3, level); i++) {
      const [boneName, off, size, tilt] = spots[i];
      const bone = st.owner.getObjectByName(boneName) as THREE.Object3D | undefined; if (!bone) continue;
      const wpos = new THREE.Vector3(); bone.getWorldPosition(wpos);
      const wq = new THREE.Quaternion(); bone.getWorldQuaternion(wq);
      // Character space (the rig group's own frame) -> world -> bone local, so the blotch sits on the front of the body.
      const grp = rig.group; const gp = new THREE.Vector3().setFromMatrixPosition(grp.matrixWorld);
      const gq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(grp.matrixWorld));
      const world = new THREE.Vector3(off[0], off[1], off[2]).applyQuaternion(gq).add(gp);
      const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.position.copy(world); bone.worldToLocal(mesh.position);
      mesh.quaternion.copy(wq).invert().multiply(gq);
      mesh.rotateZ(tilt[1] * Math.PI); mesh.renderOrder = 3; mesh.frustumCulled = false;
      bone.add(mesh); st.meshes.push(mesh);
    }
    st.level = Math.min(3, level);
  }

  update(dt: number): void {
    // Particles
    let alive = false;
    for (let i = 0; i < this.PN; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      const o = i * 3;
      if (this.pLife[i] <= 0) { this.pPos[o + 1] = DUST; continue; }
      alive = true;
      this.pVel[o + 1] -= 7.5 * dt;
      this.pPos[o] += this.pVel[o] * dt; this.pPos[o + 1] += this.pVel[o + 1] * dt; this.pPos[o + 2] += this.pVel[o + 2] * dt;
      if (this.pPos[o + 1] < 0.015) { this.pPos[o + 1] = 0.015; this.pVel[o] = 0; this.pVel[o + 1] = 0; this.pVel[o + 2] = 0; this.pLife[i] = Math.min(this.pLife[i], 0.25); }
    }
    void alive;
    (this.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    // Decals fade out near the end of their life.
    for (const d of this.decals) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { d.mesh.visible = false; continue; }
      if (d.life < 12) d.mat.opacity = 0.62 * (d.life / 12);
    }
  }

  /** Called when a rig is rebuilt or removed, so its stains are not left behind. */
  forget(rig: any): void { if (rig) this.stains.delete(rig); }
  private _unused = [this._v, this._q, this._m];
}
