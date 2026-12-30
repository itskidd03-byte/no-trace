// Camera smoothing overlay (installed once from main.ts).
// The built-in walking camera jumps when a wall, a building or a tree comes between the camera and the
// player: the camera distance snaps in one frame, and the player model pops out and back in.
// This overlay replaces only the walking camera. It smooths the distance: it comes in over a few frames
// when something blocks the view, and it goes back out slowly after the path is clear (with a short hold,
// so it does not pump in and out). The player model hides and shows again with a small gap, so it does
// not flicker at the edge. Staged cameras (takedown, search, driving) keep the built-in code.
import type { Game } from './game';
import { raycast2D } from './worldkit';

export function installCameraSmooth(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__cameraSmoothInstalled) return;
  g.__cameraSmoothInstalled = true;

  const orig = g.updateCamera.bind(g);
  const st = { dist: g.camDist as number, clear: 0, pulls: 0, pushes: 0 };

  const smoothCamera = (dt: number): void => {
    // Takedown, search and driving cameras keep the built-in framing and timing.
    if (g.cinematic || g.search || g.driving) {
      st.dist = g.camDist; st.clear = 0;
      orig(dt);
      return;
    }
    const cam = g.engine.camera;
    const base: number = g.camDist;
    const tx: number = g.playerPos.x, tz: number = g.playerPos.z;
    const ty = g.crouching ? 1.1 : 1.55;
    const pitch: number = g.pitch;
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const lx = Math.sin(g.yaw) * cosP, ly = sinP, lz = Math.cos(g.yaw) * cosP;

    // How far the camera can sit behind the player before a wall, building or tree is in the way.
    const t = raycast2D(g.data.colliders, tx, tz, tx - lx * base, tz - lz * base, 0.28, true);
    const cap = t < 1 ? Math.max(1.0, base * t - 0.12) : base;

    if (!g.camReady) {
      // New view (game start, door, teleport): start at the clear distance.
      st.dist = cap; st.clear = 0;
    } else if (cap < st.dist - 0.01) {
      // Blocked: come in quickly, but not in one frame.
      const kIn = 1 - Math.exp(-dt * 14);
      st.dist += (cap - st.dist) * kIn;
      if (st.dist < base - 0.05) st.clear = 0;
    } else if (st.dist < cap - 0.01) {
      // Clear: hold a moment, then ease back out slowly. This stops the in-and-out pumping.
      st.clear += dt;
      if (st.clear > 0.25) {
        const kOut = 1 - Math.exp(-dt * 2.6);
        st.dist += (cap - st.dist) * kOut;
      }
    } else {
      st.clear = 0;
    }
    const dist = Math.min(base, Math.max(1.0, st.dist));
    st.dist = dist;
    if (dist < base - 0.05) st.pulls++; else st.pushes++;

    // Hide the player model when the camera is very close; show it again further out (no flicker at the edge).
    if (dist < 1.2) g.playerRig.group.visible = false;
    else if (dist > 1.5) g.playerRig.group.visible = true;

    const dx = tx - lx * dist, dz = tz - lz * dist, dy = Math.max(0.42, ty - ly * dist);
    if (!g.camReady) { g.camPos.set(dx, dy, dz); g.camReady = true; }
    else {
      const k = 1 - Math.exp(-dt * 14);
      g.camPos.x += (dx - g.camPos.x) * k; g.camPos.y += (dy - g.camPos.y) * k; g.camPos.z += (dz - g.camPos.z) * k;
    }
    cam.position.copy(g.camPos); cam.lookAt(tx, ty + 0.12, tz);
    g.engine.setFocus(tx, tz);
  };

  g.updateCamera = smoothCamera;

  // Debug handle for checks in the browser console.
  g.__cameraSmooth = { st, get dist() { return st.dist; }, get clear() { return st.clear; }, orig };
}
