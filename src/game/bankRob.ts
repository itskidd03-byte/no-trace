// Bank robbery overlay (installed once from main.ts).
//  - The bank teller (First Ledger bank manager) gets a "Rob the bank" choice in his dialogue.
//  - Armed: the till and the vault pay $1,500–$3,500, a warrant goes out, and the bank locks for the day.
//  - Unarmed: the teller presses the silent alarm and you get nothing.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import * as WP from './weapons';
import * as CR from './crimeSim';

export function installBankRob(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__bankRobInstalled) return;
  g.__bankRobInstalled = true;

  const clamp = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
  const day = (): number => g.state.time.day;
  const inPrisonNow = (): boolean => g.worldMode === 'prison' || g.worldMode === 'tunnel';
  const weapon = (): any => {
    const p = g.state.player;
    return (WP as any).weaponDef(p.equippedWeapon || g.heldWeaponId || 'fists');
  };
  const armed = (): boolean => { const d = weapon(); return !!d && d.id !== 'fists' && (d.damage ?? 0) >= 4; };
  const gun = (): boolean => { const d = weapon(); return !!d && !!d.ranged; };
  const findNpc = (name: string): any => {
    const all = (DATA as any).NPC_BY_ID ?? {};
    for (const k of Object.keys(all)) if (all[k].name === name) return all[k];
    return null;
  };
  const note = (label: string, severity: number, victimId?: string): void => {
    try { g.recordPlayerViolence({ kind: 'robbery', label, x: g.playerPos.x, z: g.playerPos.z, loud: true, severity, lethal: false, victimId }); }
    catch (e) { console.warn('bank rob record', e); }
  };
  const save = (): void => { try { g.saveAuto(); } catch { /* ignore */ } };
  const lockedDown = (): boolean => Number(g.state.flags.ntBankRobDay ?? -1) === day();

  const robBank = (name: string): void => {
    const s = g.state; const p = s.player;
    if (lockedDown()) { g.ui.toast('First Ledger is locked down after the last robbery. Come back tomorrow.', 'info'); return; }
    g.ui.closeModal();
    g.advanceTime(6);
    const gunNow = gun();
    const w = findNpc(name);
    if (!armed()) {
      s.records.heat = clamp(s.records.heat + 20, 0, 100);
      note('Tried to rob First Ledger Bank', 2, w?.id);
      ST.pushLog(s, 'Tried to rob First Ledger Bank with no weapon. The teller pressed the silent alarm.', 'crime');
      g.ui.toast('The teller sees your empty hands and presses the alarm. Security walks you out.', 'bad');
      save(); return;
    }
    if (Math.random() > (gunNow ? 0.85 : 0.6)) {
      s.records.heat = clamp(s.records.heat + 30, 0, 100);
      note('Tried to rob First Ledger Bank', 4, w?.id);
      ST.pushLog(s, 'Tried to rob First Ledger Bank. A guard drew on you and you ran with nothing.', 'crime');
      g.ui.toast('A guard draws a weapon and shouts. You leave the bank with nothing.', 'bad');
      save(); return;
    }
    const take = 1500 + Math.floor(Math.random() * 2000);
    s.flags.ntBankRobDay = day();
    p.cash += take;
    s.records.heat = clamp(s.records.heat + 32, 0, 100);
    s.records.wanted = true;
    s.identity.reputation = clamp(s.identity.reputation - 6, -100, 100);
    s.identity.notoriety = clamp(s.identity.notoriety + 10, 0, 100);
    if (w) {
      const rel = s.relationships[w.id] ?? (s.relationships[w.id] = ST.defaultRelationship());
      rel.trust -= 60; rel.suspicion = clamp(rel.suspicion + 60, 0, 100);
      try {
        const n = CR.npcState(s.expansion.crime, w.id);
        n.hostility = clamp(n.hostility + 35, 0, 100); n.fear = clamp(n.fear + 30, 0, 100);
        if (!inPrisonNow() && w.mode === 'city') { n.activity = 'flee'; n.reactionUntil = ST.absMinute(s) + 24; }
      } catch (e) { console.warn('bank rob npc state', e); }
    }
    note('Robbed First Ledger Bank', 5, w?.id);
    ST.pushLog(s, `Robbed First Ledger Bank: +$${take.toLocaleString('en-US')}. The whole city will hear about this.`, 'crime');
    g.ui.toast(`You empty the till and the vault: +$${take.toLocaleString('en-US')}. A warrant is out for you.`, 'money');
    save();
  };

  // The dialogue overlay asks for this choice when you talk to the bank teller. Null for anyone else.
  const option = (name: string, role: string): any => {
    const bank = /bank|teller/i.test(role) || /walter finch/i.test(name);
    if (!bank) return null;
    return {
      label: 'Rob the bank — empty the till and the vault',
      desc: `Pull a weapon at the counter and take the till and the vault. The bank manager ${name} stands in the way. The city will hear about it.`,
      danger: true,
      action: () => robBank(name),
    };
  };

  g.__bankRob = { robBank, option, lockedDown };
}
