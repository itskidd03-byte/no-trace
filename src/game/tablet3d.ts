// Wall tablet object in the player's cell: a small touch screen on the west partition wall next to the
// bunk, with a canvas-drawn home screen (four apps). Built on top of the finished prison cell block, so
// prison.ts does not change: prisonTablet.ts calls addCellTablet() and adds one interactable.
import * as THREE from 'three';
import { boxMesh, type ModeData } from './worldkit';
import { atTabletSide, openTablet, tabletUp } from './tablet';

// The west partition wall of the player's cell (south row, cell index 1) is at x = -19.5, from z = -13 to z = -2.2.
const WALL_X = -19.4, TAB_Y = 1.42, TAB_Z = -6.6;

function screenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#1a3557'); grad.addColorStop(0.55, '#0d1c30'); grad.addColorStop(1, '#07101b');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 320);
  g.fillStyle = '#9fb6cf'; g.font = '600 15px Inter, Arial, sans-serif'; g.fillText('BLACKRIDGE INMATE TABLET', 30, 36);
  g.fillStyle = 'rgba(127, 180, 230, 0.45)'; g.fillRect(28, 48, 456, 2);
  g.fillStyle = '#6fd395'; g.beginPath(); g.arc(470, 31, 5, 0, Math.PI * 2); g.fill();
  const drawIcon = (i: number, cx: number, cy: number): void => {
    g.strokeStyle = '#ffd489'; g.fillStyle = '#ffd489'; g.lineWidth = 4; g.lineJoin = 'round'; g.lineCap = 'round';
    if (i === 0) { // shopping bag
      g.beginPath(); g.moveTo(cx - 16, cy - 12); g.lineTo(cx + 16, cy - 12); g.lineTo(cx + 12, cy + 18); g.lineTo(cx - 12, cy + 18); g.closePath(); g.stroke();
      g.beginPath(); g.arc(cx, cy - 12, 9, Math.PI, 0); g.stroke();
    } else if (i === 1) { // two playing cards
      g.strokeRect(cx - 20, cy - 10, 24, 32); g.beginPath(); g.moveTo(cx - 8, cy - 18); g.lineTo(cx + 18, cy - 18); g.lineTo(cx + 18, cy + 14); g.stroke();
    } else if (i === 2) {
      g.font = '400 48px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♠', cx, cy + 2);
    } else {
      g.font = '400 48px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♞', cx, cy + 2);
    }
  };
  const labels = ['COMMISSARY', 'SOLITAIRE', 'SPADES', 'CHESS'];
  for (let i = 0; i < 4; i++) {
    const x = 30 + i * 116, y = 78, w = 100, h = 150;
    g.fillStyle = 'rgba(44, 74, 108, 0.78)'; g.strokeStyle = 'rgba(140, 175, 210, 0.45)'; g.lineWidth = 2;
    g.beginPath();
    const r = 14; g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    drawIcon(i, x + w / 2, y + 48);
    g.fillStyle = '#e8eef5'; g.font = '700 12px Inter, Arial, sans-serif'; g.fillText(labels[i], x + w / 2, y + 122);
  }
  g.fillStyle = 'rgba(159, 182, 207, 0.75)'; g.font = '600 11px Inter, Arial, sans-serif'; g.textAlign = 'center';
  g.fillText('TAP THE WALL TABLET TO OPEN', 256, 268);
  g.strokeStyle = 'rgba(140, 175, 210, 0.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(26, 288); g.lineTo(486, 288); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Add the wall tablet mesh and its interactable to the finished prison cell block. */
export function addCellTablet(mode: ModeData): void {
  const root = mode.root;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.5, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.55, metalness: 0.4 });
  // body: a slab 5.5 cm deep on the wall, 74 cm wide (along z) and 52 cm tall
  const parts: THREE.Object3D[] = [];
  const add = (m: THREE.Object3D): void => { parts.push(m); root.add(m); };
  add(boxMesh(0.055, 0.52, 0.74, WALL_X - 0.03, TAB_Y, TAB_Z, bodyMat));
  add(boxMesh(0.012, 0.56, 0.78, WALL_X - 0.006, TAB_Y, TAB_Z, trimMat, false));
  // glowing screen, facing +x into the cell (plane rotated a quarter turn; text is not mirrored)
  const tex = screenTexture();
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.40),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.3, metalness: 0 }),
  );
  screen.rotation.y = Math.PI / 2; screen.position.set(WALL_X + 0.012, TAB_Y, TAB_Z);
  add(screen);
  // status light and a cable conduit down to the floor
  add(boxMesh(0.01, 0.022, 0.022, WALL_X + 0.0, TAB_Y - 0.225, TAB_Z + 0.31, new THREE.MeshStandardMaterial({ color: 0x57d08a, emissive: 0x57d08a, emissiveIntensity: 1.2 }), false));
  add(boxMesh(0.035, 1.12, 0.05, WALL_X - 0.02, 0.6, TAB_Z + 0.32, trimMat, false));
  // one interactable, only on the cell side of the wall. When guards confiscate the tablet for the
  // day, the wall mount is empty and there is no prompt.
  mode.interactables.push({
    id: 'cell_tablet', label: 'Wall tablet', pos: new THREE.Vector3(WALL_X + 0.5, 1.1, TAB_Z), radius: 2.1,
    active: () => { const up = atTabletSide() && tabletUp(); for (const m of parts) m.visible = up; return up; },
    action: () => openTablet(),
  });
}
