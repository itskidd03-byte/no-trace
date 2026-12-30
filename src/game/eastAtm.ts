// Eastgate Lofts cash machine (installed by eastServices.ts): an ATM in the lobby of the Eastgate Lofts flats.
// Deposit or withdraw cash, the same as the bank machines.
import * as THREE from 'three';
import { addCollider, addSign, boxMesh, collides, std } from './worldkit';

export function installEastAtm(g: any): void {
  if (!g || !g.engine || g.__eastAtmInstalled) return; g.__eastAtmInstalled = true;
  const money = (n: number): string => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const openAtm = (): void => {
    const p = g.state.player;
    const html = `<p>An Eastgate cash machine. Put cash in or take it out of your bank account.</p>` +
      `<div class="stat-grid"><div class="stat"><span class="sl">Cash on hand</span><span class="sv">${money(p.cash)}</span></div>` +
      `<div class="stat"><span class="sl">Bank balance</span><span class="sv">${money(p.bank)}</span></div></div>` +
      `<div class="hint">Deposits and withdrawals are instant and free.</div>`;
    const put = async (amount: number): Promise<void> => { const res = await g.bankAction('deposit', amount); g.ui.toast(res.msg, res.ok ? 'money' : 'bad'); if (res.ok) openAtm(); };
    const choices: any[] = [];
    for (const amt of [50, 100, 500]) choices.push({ label: `Deposit $${amt}`, disabled: p.cash < amt, action: () => { void put(amt); } });
    const all = Math.floor(p.cash); choices.push({ label: all >= 1 ? `Deposit all your cash — ${money(all)}` : 'Deposit all your cash', primary: all >= 1, disabled: all < 1, action: () => { void put(all); } });
    choices.push({ label: 'Switch to withdraw', action: () => g.__atmWithdraw?.open('withdraw') });
    choices.push({ label: 'Step away', action: () => g.ui.closeModal() });
    g.ui.openChoiceModal({ kicker: 'Eastgate · ATM', title: 'Cash machine', html, choices });
  };

  const buildAtm = (rt: any): boolean => {
    if (rt.interactables.some((it: any) => it.tag === 'ntAtm' || it.id === 'nt:atm')) return true;
    const b = rt.bounds; let at: [number, number, boolean] | null = null;
    const busy = (x: number, z: number): boolean => collides(rt.colliders, x, z, 0.62) || rt.interactables.some((it: any) => it.pos && Math.hypot(it.pos.x - x, it.pos.z - z) < 1.4);
    for (const z of [0.3, -0.6, 1.0, -1.4, 1.8]) { const x = b.maxX - 0.34; if (!busy(x, z)) { at = [x, z, true]; break; } }
    if (!at) for (const z of [-1.2, -0.4, 0.4, 1.2]) { const x = b.minX + 0.34; if (!busy(x, z)) { at = [x, z, false]; break; } }
    if (!at) return false;
    const [x, z, east] = at;
    const grp = new THREE.Group(); grp.name = 'nt:atm'; grp.position.set(x, 0, z); grp.rotation.y = east ? -Math.PI / 2 : Math.PI / 2; rt.root.add(grp);
    const shell = std(0x39424c, 0.55, 0.35); const trim = std(0x252b31, 0.5, 0.45); const steel = std(0x9aa3ab, 0.4, 0.6);
    const screen = new THREE.MeshStandardMaterial({ color: 0x2f7fd0, emissive: 0x2f7fd0, emissiveIntensity: 0.9, roughness: 0.3 });
    grp.add(boxMesh(0.86, 0.12, 0.6, 0, 0.06, 0, trim)); grp.add(boxMesh(0.8, 1.62, 0.52, 0, 0.93, 0, shell));
    grp.add(boxMesh(0.56, 0.36, 0.04, 0, 1.42, 0.275, screen, false)); grp.add(boxMesh(0.4, 0.3, 0.04, 0, 1.06, 0.275, trim, false));
    grp.add(boxMesh(0.3, 0.03, 0.03, 0, 0.9, 0.29, steel, false)); grp.add(boxMesh(0.44, 0.05, 0.04, 0, 0.7, 0.29, steel, false));
    grp.add(boxMesh(0.86, 0.26, 0.46, 0, 1.87, 0, trim));
    addSign(grp as any, 'ATM', 0, 1.87, 0.235, 0.78, 0.22, 0, '#12324f', '#eaf4ff', 'Eastgate · Cash');
    addCollider(rt.colliders, x - 0.3, x + 0.3, z - 0.45, z + 0.45, { cam: false });
    rt.interactables.push({ id: 'nt:atm', label: 'Use the ATM — deposit or withdraw cash', pos: new THREE.Vector3(x + (east ? -0.85 : 0.85), 1.2, z), radius: 1.7, tag: 'ntAtm', action: () => openAtm() });
    return true;
  };

  let lastRt: any = null; let placed: any = null;
  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return; lastRt = rt; placed = null; if (!rt) return;
    try { if (rt.buildingId === 'eastgate_lofts' && buildAtm(rt)) placed = { buildingId: 'eastgate_lofts' }; } catch (e) { console.warn('east atm', e); }
  };
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__eastAtm = { openAtm, get placed() { return placed; } };
}
