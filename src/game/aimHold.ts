// Aim and weapon hold overlay (installed once from main.ts).
//  - The player's real (GLB) model tracks the right hand with an empty marker, so a held weapon built for
//    the old shape-built figure hangs below the hand. This overlay fits the weapon into the palm.
//  - A small dot in the middle of the screen shows where the player is aiming while a firearm is in hand.
import type { Game } from './game';
import * as WP from './weapons';

export function installAimHold(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__aimHoldInstalled) return;
  g.__aimHoldInstalled = true;

  const dot = document.createElement('div');
  dot.id = 'nt-aim-dot';
  dot.style.cssText = 'position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;' +
    'box-shadow:0 0 0 1.5px rgba(0,0,0,.8),0 0 7px rgba(0,0,0,.55);pointer-events:none;z-index:30;display:none;';
  document.body.appendChild(dot);

  let checkedRig: any = null;
  let glb = false;
  const isSkinned = (rig: any): boolean => {
    let hit = false;
    try { rig.body.traverse((o: any) => { if (o && o.isSkinnedMesh) hit = true; }); } catch { /* not a GLB rig */ }
    return hit;
  };
  // Put the weapon in the palm and point the barrel the way the player faces.
  const fitHeld = (rig: any): void => {
    if (rig !== checkedRig) { checkedRig = rig; glb = !!rig ? isSkinned(rig) : false; }
    if (!rig || !glb) return;
    const held = rig.armR?.userData?.held;
    if (!held) return;
    held.position.set(0, 0.02, 0.05);
    held.rotation.set(0, 0, 0);
  };

  const tick = (): void => {
    const rig = g.playerRig; const p = g.state?.player;
    if (!rig || !p) { dot.style.display = 'none'; return; }
    fitHeld(rig);
    // Show the dot only in the world, with a gun in hand and no window in the way.
    const wid: string = p.equippedWeapon || g.heldWeaponId || '';
    let show = false;
    const def = wid ? (WP as any).weaponDef(wid) : null;
    if (def && def.ranged && g.playing && !g.driving && (g.worldMode === 'city' || g.worldMode === 'interior')) {
      show = !g.ui.isModalOpen();
    }
    dot.style.display = show ? 'block' : 'none';
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };

  // Debug handle for checks in the browser console.
  g.__aimHold = { tick, get glb() { return glb; }, get dot() { return dot; } };
}
