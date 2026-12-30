// Home life overlay: every furniture piece in a home the player owns is interactive, and pieces the
// base room builder skips (the writing desk and the dining table) are placed on free floor near their
// room so they always show up when the home has space for them. Installed once after boot (main.ts).
//
// It does not change the room builder. When a home interior is built, the overlay finds the drawn
// furniture pieces in the room (by matching each owned catalogue piece against the direct child
// groups of the room root) and adds one interaction point to each piece.
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import { createFurniturePiece } from './furnitureRender';
import { addCollider } from './worldkit';
import { ACTS, BASE_SKIP, LAMPS } from './homeFurnActs';
import { specOf, probeSize, findSpot, findWallSpot, type WallBand } from './homeFurnPlace';

export function installHomeLife(game: Game): void {
  const g = game as any;
  if (!g || !g.engine || g.__homeLifeInstalled) return;
  g.__homeLifeInstalled = true;
  let lastInterior: any = null;
  let pieces: { id: string; name: string; x: number; z: number; yaw: number; root: THREE.Object3D; placed: boolean }[] = [];
  const lamps = new Map<string, { light: THREE.PointLight; on: boolean }>();
  let wallTaken: WallBand[] = [];

  const usePiece = (p: { id: string; name: string; root: THREE.Object3D }): void => {
    const s = g.state; const n = s.player.needs; const f = (DATA.FURNITURE as any[]).find((x) => x.id === p.id);
    if (!f) return;
    if (LAMPS.has(p.id)) {
      let l = lamps.get(p.id);
      if (!l) {
        const box = new THREE.Box3().setFromObject(p.root); const top = Math.min(2.4, box.max.y + 0.12);
        const light = new THREE.PointLight(0xffd9a0, 5.5, 7.5, 2);
        light.position.set(0, Math.max(0.9, top), 0); light.visible = false;
        p.root.add(light); l = { light, on: false }; lamps.set(p.id, l);
      }
      l.on = !l.on; l.light.visible = l.on;
      g.ui.toast(`${f.name} — lamp ${l.on ? 'on' : 'off'}.`, 'info');
      return;
    }
    const a = ACTS[p.id] ?? { verb: 'Use', mins: 3, note: `You take a moment at the ${f.name.toLowerCase()}.`, fx: (nn: any) => { nn.stress = Math.max(0, nn.stress - 4); } };
    if (a.once && s.flags[a.once] === s.time.day) { g.ui.toast(`You have already used the ${f.name.toLowerCase()} today.`, 'info'); return; }
    if (a.once) s.flags[a.once] = s.time.day;
    g.advanceTime(a.mins);
    const before = { ...n }; a.fx(n);
    const parts: string[] = [];
    const names: [string, string][] = [['hunger', 'Hunger'], ['thirst', 'Thirst'], ['sleep', 'Rest'], ['hygiene', 'Hygiene'], ['stamina', 'Stamina'], ['stress', 'Stress']];
    for (const [k, label] of names) { const d = Math.round((n[k] - before[k]) * 10) / 10; if (Math.abs(d) >= 0.5) parts.push(`${label} ${d > 0 ? '+' : ''}${d}`); }
    g.ui.toast(`${a.note}${parts.length ? ' ' + parts.join(' · ') + '.' : ''}`, 'good');
    g.saveAuto();
  };

  const setup = (rt: any): void => {
    pieces = []; lamps.clear(); wallTaken = [];
    // drop old furniture interactables (room rebuilds keep none)
    for (let i = rt.interactables.length - 1; i >= 0; i--) if (rt.interactables[i].tag === 'furn') rt.interactables.splice(i, 1);
    const prop = g.state.properties.find((p: any) => p.buildingId === rt.buildingId);
    if (!prop) return;
    const owned = new Set<string>(prop.furniture ?? []);
    if (!owned.size) return;

    // Candidate meshes in the room: direct child groups that are not GLB dressing.
    type Cand = { g: THREE.Object3D; a: number; b: number; y: number; x: number; z: number; used: boolean };
    const cands: Cand[] = [];
    for (const c of rt.root.children as THREE.Object3D[]) {
      if (!(c as any).isGroup) continue;
      if ((c.name || '').startsWith('glb-prop')) continue;
      if (Math.abs(c.position.y) > 0.05) continue; // only pieces standing on the floor plane
      const box = new THREE.Box3().setFromObject(c); const s = box.getSize(new THREE.Vector3());
      if (!isFinite(s.x) || s.x <= 0) continue;
      cands.push({ g: c, a: Math.max(s.x, s.z), b: Math.min(s.x, s.z), y: s.y, x: c.position.x, z: c.position.z, used: false });
    }

    const addPoint = (f: any, x: number, z: number, r: number, root: THREE.Object3D): void => {
      rt.interactables.push({
        id: 'furn:' + f.id, label: `${ACTS[f.id]?.verb ?? (LAMPS.has(f.id) ? 'Switch the lamp' : 'Use')} · ${f.name}`,
        pos: new THREE.Vector3(x, 1.05, z), radius: r, tag: 'furn',
        action: () => usePiece({ id: f.id, name: f.name, root }),
      });
      pieces.push({ id: f.id, name: f.name, x, z, yaw: root.rotation.y, root, placed: false });
    };

    // 1. Pieces the base room builder drew: match each owned piece to its drawn group by size.
    for (const f of DATA.FURNITURE as any[]) {
      if (!owned.has(f.id) || !f.model || BASE_SKIP.has(f.id)) continue;
      const ps = probeSize(f); if (!ps) continue;
      const c = cands.find((k) => !k.used && Math.abs(k.a - ps.a) < 0.06 && Math.abs(k.b - ps.b) < 0.06 && Math.abs(k.y - ps.y) < 0.06);
      if (!c) continue;
      c.used = true;
      addPoint(f, c.x, c.z, Math.max(1.35, 0.5 * Math.hypot(f.w ?? 1, f.d ?? 0.6) + 0.85), c.g);
    }

    // 2. Auto-place every owned piece that is not in the room yet: the writing desk and dining table
    //    the base builder skips, and any piece that found no free spot when the rooms were crowded.
    const done = new Set(pieces.map((p) => p.id));
    for (const f of DATA.FURNITURE as any[]) {
      if (!owned.has(f.id) || !f.model || f.id === 'bedframe' || done.has(f.id)) continue;
      const fw = f.w ?? 1, fd = f.d ?? 0.6;
      const spot = f.wall ? findWallSpot(rt, fw, wallTaken) : findSpot(rt, fw, fd, f.id === 'desk' ? 'wall' : 'middle');
      if (!spot) continue;
      const piece = createFurniturePiece(specOf(f));
      piece.position.set(spot.x, 0, spot.z); piece.rotation.y = spot.yaw; rt.root.add(piece);
      if (!f.wall) {
        const rot = Math.abs(Math.sin(spot.yaw)) > 0.5; const hx = (rot ? fd : fw) / 2, hz = (rot ? fw : fd) / 2;
        addCollider(rt.colliders, spot.x - hx + 0.05, spot.x + hx - 0.05, spot.z - hz + 0.05, spot.z + hz - 0.05, { cam: false });
      }
      addPoint(f, spot.x, spot.z, f.wall ? Math.max(1.4, fw / 2 + 1.0) : Math.max(1.35, 0.5 * Math.hypot(fw, fd) + 0.85), piece);
      const rec = pieces[pieces.length - 1]; if (rec) rec.placed = true;
    }
  };

  // ── Frame tick, run right after the game update ─────────────────────────
  const tick = (dt: number): void => {
    void dt;
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt !== lastInterior) {
      lastInterior = rt;
      if (rt) { try { setup(rt); } catch (e) { console.warn('homeLife setup failed', e); } } else { pieces = []; lamps.clear(); }
    }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(dt); };

  // Debug handle for checks in the browser console.
  g.__homeLife = { get pieces() { return pieces; }, get interior() { return lastInterior; }, setup, usePiece };
}
