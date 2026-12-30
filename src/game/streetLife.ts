// Street life overlay: the city feels lived in and its hidden people are found by chance.
//  - Pedestrians walk the streets (streetWalkers.ts).
//  - The night market and the paper sellers (ID makers) stand at random street spots, not at fixed ones:
//    the market picks a new random place every 40 minutes of an open night and has a dealer behind the stall;
//    each ID seller moves to a new random street spot every 6 hours. Nothing is listed on a map.
//  - Offices hire (streetOffices.ts): each office floor that is a business lot has a hiring manager.
// Installed once after boot (main.ts). It only adds to the game; it does not replace existing code.
import type { Game } from './game';
import * as DATA from './data';
import { createHumanoid, type HumanoidRig } from './humanoid';
import { blackMarketOpen, blackMarketNight, MARKET_FROM, MARKET_TO } from './followups';
import { absMinute } from './state';
import { rng, pickStreet, installWalkers } from './streetWalkers';
import { installOffices } from './streetOffices';

export function installStreetLife(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__streetLifeInstalled) return;
  g.__streetLifeInstalled = true;
  const city = g.cityWorld; if (!city) return;
  const root = city.data.root; const nav = city.data.nav; const cols = city.data.colliders;
  const seed0 = g.state.seed;

  // ── Pedestrians walking the streets ─────────────────────────────────────
  const { walkers, tickWalkers } = installWalkers(g, root, nav, cols, seed0);

  // ── Night market: a new random street spot every 40 minutes while it is open ──
  let marketSlot = ''; let dealer: HumanoidRig | null = null;
  const ensureDealer = (m: any): void => {
    if (dealer || !m?.group) return;
    const look = (DATA as any).ap(2, 'short', 0x1e1610, 'stubble', 'square', 0.62, 1.01, false, 'chain', false, false);
    dealer = createHumanoid(look, 'coat', 811);
    dealer.group.position.set(0, 0, -0.95); dealer.group.rotation.y = 0;
    m.group.add(dealer.group);
  };
  const tickMarket = (dt: number, abs: number): void => {
    const s = g.state; const m = g.market; if (!m || !m.group) return;
    if (dealer) { dealer.update(dt, 0); dealer.setPose('stand'); }
    if (g.worldMode !== 'city') return;
    if (!blackMarketOpen(s.time.minutes)) { marketSlot = ''; return; }
    if (!m.group.visible) return;
    const night = blackMarketNight(s.time.day, s.time.minutes);
    const slot = Math.floor(abs / 40);
    const key = `${night}:${slot}`;
    if (key === marketSlot) return;
    marketSlot = key;
    const r = rng(`${s.seed}:nightmarket:${night}:${slot}`);
    const px = g.playerPos.x, pz = g.playerPos.z;
    const spot = pickStreet(nav, cols, r, 1.5, (x, z) => Math.hypot(x - px, z - pz) < 16);
    if (!spot) return;
    const yaw = Math.atan2(px - spot[0], pz - spot[1]) + (r() - 0.5) * 0.8;
    m.group.position.set(spot[0], 0, spot[1]); m.group.rotation.y = yaw;
    m.interact.pos.set(spot[0], 1.1, spot[1]);
    ensureDealer(m);
  };

  // ── Paper sellers (ID makers): a new random street spot every 6 hours ───
  let fixerKey = '';
  const tickFixers = (): void => {
    if (g.worldMode !== 'city') return;
    const s = g.state; const key = `${s.time.day}:${Math.floor(s.time.minutes / 360)}`;
    if (key === fixerKey) return;
    fixerKey = key;
    const taken: [number, number][] = [];
    const px = g.playerPos.x, pz = g.playerPos.z;
    for (let i = 0; i < 8; i++) {
      const rt = (g.cityNpcs as any[]).find((x) => x.id === 'fixer_' + i); if (!rt) continue;
      const r = rng(`${s.seed}:fixerpos:${i}:${key}`);
      const spot = pickStreet(nav, cols, r, 0.45, (x, z) => Math.hypot(x - px, z - pz) < 18 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 9));
      if (!spot) continue;
      taken.push(spot);
      rt.x = spot[0]; rt.z = spot[1]; rt.yaw = r() * Math.PI * 2; rt.path = []; rt.waitT = 99;
      rt.rig.group.position.set(rt.x, 0, rt.z); rt.rig.group.rotation.y = rt.yaw;
      const talk = (g.cityWorld.data.interactables as any[]).find((it) => it.id === 'talk_fixer_' + i);
      if (talk) talk.pos.set(rt.x, 1.1, rt.z);
    }
  };

  // ── Offices hire ────────────────────────────────────────────────────────
  const offices = installOffices(g);

  // ── Frame tick, run right after the game update ─────────────────────────
  const tick = (dt: number): void => {
    const abs = absMinute(g.state);
    try { tickWalkers(dt); } catch (e) { console.warn('streetLife walkers', e); }
    try { tickMarket(dt, abs); } catch (e) { console.warn('streetLife market', e); }
    try { tickFixers(); } catch (e) { console.warn('streetLife fixers', e); }
    try { offices.tickOffice(dt); } catch (e) { console.warn('streetLife office', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(dt); };

  // Debug handle for checks in the browser console.
  g.__streetLife = { walkers, tick, get marketSlot() { return marketSlot; }, get fixers() { return fixerKey; }, market: { from: MARKET_FROM, to: MARKET_TO }, get officeRig() { return offices.rig; } };
}
