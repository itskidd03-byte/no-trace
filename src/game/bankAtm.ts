// Bank ATM overlay (installed once from main.ts).
//  - Places a cash machine (ATM) inside every bank.
//  - Use it to deposit cash into your bank account: fixed amounts or all the cash you carry.
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import { addCollider, addSign, boxMesh, collides, std } from './worldkit';

export function installBankAtm(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__bankAtmInstalled) return;
  g.__bankAtmInstalled = true;

  const money = (n: number): string => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const openAtm = (): void => {
    const s = g.state; const p = s.player;
    const cash = p.cash; const bank = p.bank;
    const html = `<p>A First Ledger cash machine. Put cash in and it goes straight into your bank account.</p>` +
      `<div class="stat-grid"><div class="stat"><span class="sl">Cash on hand</span><span class="sv">${money(cash)}</span></div>` +
      `<div class="stat"><span class="sl">Bank balance</span><span class="sv">${money(bank)}</span></div></div>` +
      `<div class="hint">Deposits are instant and free. To take money out, use the bank terminal at the counter.</div>`;
    const put = async (amount: number): Promise<void> => {
      const res = await g.bankAction('deposit', amount);
      g.ui.toast(res.msg, res.ok ? 'money' : 'bad');
      if (res.ok) openAtm();
    };
    const choices: any[] = [];
    for (const amt of [50, 100, 500, 1000]) {
      choices.push({
        label: `Deposit $${amt.toLocaleString('en-US')}`, desc: `Put $${amt.toLocaleString('en-US')} into your bank account.`,
        disabled: cash < amt, action: () => { void put(amt); },
      });
    }
    const all = Math.floor(cash);
    choices.push({
      label: all >= 1 ? `Deposit all your cash — ${money(all)}` : 'Deposit all your cash',
      desc: 'Empty your pockets into the bank account.', primary: all >= 1, disabled: all < 1,
      action: () => { void put(all); },
    });
    choices.push({ label: 'Step away', action: () => g.ui.closeModal() });
    g.ui.openChoiceModal({ kicker: 'First Ledger · ATM', title: 'Cash machine', html, choices });
  };

  let lastRt: any = null;
  let spot: { x: number; z: number; rt: any } | null = null;

  const buildAtm = (rt: any): { x: number; z: number } | null => {
    const b = rt.bounds;
    const cands: [number, number][] = [];
    // East wall first (clear of the counter, terminal, bench and entrance), then the west wall.
    for (const z of [0.3, -0.6, 1.0, -1.4, 1.8]) cands.push([b.maxX - 0.32, z]);
    for (const z of [-1.2, -0.4, 0.4]) cands.push([b.minX + 0.32, z]);
    let at: [number, number] | null = null;
    for (const [x, z] of cands) {
      if (collides(rt.colliders, x, z, 0.62)) continue;
      if (rt.interactables.some((it: any) => it.pos && Math.hypot(it.pos.x - x, it.pos.z - z) < 1.4)) continue;
      at = [x, z]; break;
    }
    if (!at) return null;
    const [x, z] = at; const east = x > 0.2;
    const grp = new THREE.Group(); grp.name = 'nt:atm';
    grp.position.set(x, 0, z); grp.rotation.y = east ? -Math.PI / 2 : Math.PI / 2; rt.root.add(grp);
    const shell = std(0x39424c, 0.55, 0.35); const trim = std(0x252b31, 0.5, 0.45); const steel = std(0x9aa3ab, 0.4, 0.6);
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
    addSign(grp as any, 'ATM', 0, 1.87, 0.235, 0.78, 0.22, 0, '#12324f', '#eaf4ff', 'First Ledger · Cash deposits');
    addCollider(rt.colliders, x - 0.3, x + 0.3, z - 0.45, z + 0.45, { cam: false });
    rt.interactables.push({
      id: 'nt:atm', label: 'Use the ATM — deposit cash into your bank', pos: new THREE.Vector3(x + (east ? -0.85 : 0.85), 1.2, z),
      radius: 1.7, tag: 'ntAtm', action: () => openAtm(),
    });
    return { x, z };
  };

  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return;
    lastRt = rt; spot = null;
    if (!rt) return;
    const b = (DATA as any).BUILDING_BY_ID?.[rt.buildingId];
    if (rt.type !== 'bank' && b?.kind !== 'bank') return;
    try { const at = buildAtm(rt); if (at) spot = { x: at.x, z: at.z, rt }; } catch (e) { console.warn('atm setup', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };

  // Debug handle for checks in the browser console.
  g.__bankAtm = { open: openAtm, get spot() { return spot; }, get interior() { return lastRt; } };
}
