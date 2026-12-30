// Wardrobe overlay (installed once from main.ts).
//  - Clothes bought at the clothing shop go into your wardrobe (state.flags.wardrobe), not straight onto you.
//  - Every home you own or rent has a wardrobe: the Fitted Wardrobe piece if you have one, else a wardrobe
//    is placed on free floor in the room. Use it to open the wardrobe and dress yourself in anything you own.
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import { createFurniturePiece } from './furnitureRender';
import { specOf, findSpot } from './homeFurnPlace';
import { addCollider } from './worldkit';

const STYLE: Record<string, string> = { casual: 'casual', street: 'street', business: 'business', workwear: 'workwear', luxury: 'luxury', coat: 'coat' };
const CAT = (DATA.CLOTHING_CATALOG as any[]);

export function installWardrobe(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__wardrobeInstalled) return;
  g.__wardrobeInstalled = true;

  const owned = (): string[] => {
    const s = g.state; let w = s.flags.wardrobe;
    if (!Array.isArray(w)) { w = []; s.flags.wardrobe = w; }
    return w;
  };
  const item = (id: string): any => CAT.find((c) => c.id === id) ?? null;

  // ── Shop: clothes go into the wardrobe ───────────────────────────────────
  g.openClothingShop = (): void => {
    const s = g.state; const list = owned();
    g.ui.openShop({
      kicker: 'Threadline', title: 'What you wear speaks first',
      desc: 'Clothes you buy go into your wardrobe at home. Open the wardrobe there to dress yourself.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: CAT.map((c) => {
        const have = list.includes(c.id); const wearing = s.player.outfit === c.id;
        return {
          id: c.id, name: c.name, desc: c.desc, price: c.price, glyph: c.name[0],
          badge: wearing ? 'Wearing' : have ? 'In wardrobe' : undefined,
          buyLabel: wearing ? 'Wearing' : have ? 'Owned' : 'Buy',
          disabled: have || !g.canAfford(c.price),
        };
      }),
      onBuy: (id: string) => {
        const c = item(id); if (!c || list.includes(c.id)) return;
        if (!g.spend(c.price, true)) { g.ui.toast('Not enough money.', 'bad'); return; }
        list.push(c.id); g.advanceTime(5);
        ST.pushLog(s, `Bought ${c.name} and put it in the wardrobe: -$${c.price}.`, 'money');
        g.ui.toast(`${c.name} goes into your wardrobe at home.`, 'good');
        g.openClothingShop();
      },
    });
  };

  // ── Wardrobe: dress yourself ─────────────────────────────────────────────
  const wear = (id: string): void => {
    const c = item(id); const s = g.state;
    if (!c || !owned().includes(id)) return;
    s.player.outfit = c.id;
    try { g.playerRig.setOutfit(STYLE[c.id] ?? 'casual'); } catch (e) { console.warn('wardrobe outfit', e); }
    g.ui.toast(`You change into ${c.name}.`, 'good');
    try { g.saveAuto(); } catch { /* ignore */ }
    openWardrobe();
  };

  const openWardrobe = (): void => {
    const s = g.state; const p = s.player;
    const list = owned().filter((id) => !!item(id));
    // What you came in wearing counts as yours, if it is a shop outfit.
    if (item(p.outfit) && !list.includes(p.outfit)) { owned().push(p.outfit); list.push(p.outfit); }
    const cur = item(p.outfit);
    const rows = list.map((id) => {
      const c = item(id);
      return `<div class="kv"><span class="k">${c.name}${p.outfit === id ? ' · wearing' : ''}</span><span class="v">${c.desc}</span></div>`;
    }).join('');
    const html = `<p>Your wardrobe holds ${list.length} outfit${list.length === 1 ? '' : 's'}.</p>` +
      (list.length ? `<div class="card"><h4>In your wardrobe</h4>${rows}</div>` : '<p class="muted">It is empty. Buy clothes at Threadline Clothing in Midtown North.</p>') +
      `<div class="hint">You are wearing: ${cur ? cur.name : 'what you came in with'}.</div>`;
    const choices: any[] = list.slice(0, 7).map((id) => {
      const c = item(id); const on = p.outfit === id;
      return { label: on ? `Wearing ${c.name}` : `Wear ${c.name}`, desc: on ? 'You are wearing this now.' : c.desc, primary: on, disabled: on, action: () => wear(id) };
    });
    choices.push({ label: 'Close the wardrobe', action: () => g.ui.closeModal() });
    g.ui.openChoiceModal({ kicker: 'Home · Wardrobe', title: 'Dress yourself', html, choices });
  };

  // ── Home: a wardrobe in every property you own or rent ───────────────────
  let lastRt: any = null;
  const setupRt = (rt: any): void => {
    const s = g.state;
    for (let i = rt.interactables.length - 1; i >= 0; i--) if (rt.interactables[i].tag === 'ntWardrobe') rt.interactables.splice(i, 1);
    const prop = (s.properties ?? []).find((p: any) => p.buildingId === rt.buildingId);
    if (!prop) return;
    // The Fitted Wardrobe piece you own (homeLife.ts) already has an interaction: make it open the wardrobe.
    const ex = rt.interactables.find((it: any) => it.id === 'furn:wardrobe');
    if (ex) { ex.label = 'Open wardrobe · dress yourself'; ex.action = () => openWardrobe(); return; }
    // No wardrobe furniture: place one on free floor in the room.
    const f = (DATA.FURNITURE as any[]).find((x: any) => x.id === 'wardrobe'); if (!f) return;
    const fw = f.w ?? 1.4, fd = f.d ?? 0.6;
    const spot = findSpot(rt, fw, fd, 'middle') ?? findSpot(rt, fw, fd, 'wall');
    if (!spot) return;
    const piece = createFurniturePiece(specOf(f));
    piece.position.set(spot.x, 0, spot.z); piece.rotation.y = spot.yaw; rt.root.add(piece);
    const rot = Math.abs(Math.sin(spot.yaw)) > 0.5; const hx = (rot ? fd : fw) / 2, hz = (rot ? fw : fd) / 2;
    addCollider(rt.colliders, spot.x - hx + 0.05, spot.x + hx - 0.05, spot.z - hz + 0.05, spot.z + hz - 0.05, { cam: false });
    rt.interactables.push({
      id: 'nt:wardrobe', label: 'Open wardrobe · dress yourself', pos: new THREE.Vector3(spot.x, 1.05, spot.z),
      radius: Math.max(1.4, 0.5 * Math.hypot(fw, fd) + 0.9), tag: 'ntWardrobe', action: () => openWardrobe(),
    });
  };

  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt !== lastRt) {
      lastRt = rt;
      if (rt) { try { setupRt(rt); } catch (e) { console.warn('wardrobe setup', e); } }
    }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };

  // Debug handle for checks in the browser console.
  g.__wardrobe = { owned, wear, open: openWardrobe, shop: g.openClothingShop, get interior() { return lastRt; } };
}
