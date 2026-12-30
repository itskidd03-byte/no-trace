// Robbery overlay core (installed once from main.ts).
//  - Shared helpers: record a robbery, scare the victim, rob one person (robNpc).
//  - robShops.ts adds the "Rob" option to shop counters, robDialogue.ts adds it to conversations,
//    bankRob.ts adds "Rob the bank" to the bank teller.
// Robbing is a crime: it records a robbery, raises heat and makes enemies.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import * as WP from './weapons';
import * as CR from './crimeSim';

export function installRobbery(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__robberyInstalled) return;
  g.__robberyInstalled = true;

  const clamp = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
  const day = (): number => g.state.time.day;
  const inPrisonNow = (): boolean => g.worldMode === 'prison' || g.worldMode === 'tunnel';
  const weapon = (): any => {
    const p = g.state.player;
    return (WP as any).weaponDef(p.equippedWeapon || g.heldWeaponId || 'fists');
  };
  const armed = (): boolean => { const d = weapon(); return !!d && d.id !== 'fists' && (d.damage ?? 0) >= 4; };
  const gun = (): boolean => { const d = weapon(); return !!d && !!d.ranged; };

  let byName: Record<string, any> | null = null;
  const findNpc = (name: string): any => {
    if (!byName) { byName = {}; const all = (DATA as any).NPC_BY_ID ?? {}; for (const k of Object.keys(all)) byName[all[k].name] = all[k]; }
    return byName[name] ?? null;
  };

  const note = (label: string, loud: boolean, severity: number, victimId?: string): void => {
    try { g.recordPlayerViolence({ kind: 'robbery', label, x: g.playerPos.x, z: g.playerPos.z, loud, severity, lethal: false, victimId }); }
    catch (e) { console.warn('robbery record', e); }
  };
  const save = (): void => { try { g.saveAuto(); } catch { /* ignore */ } };

  // Scare a named NPC: trust drops and they want to get away from you.
  const scare = (id: string, def: any, trustDown: number, suspUp: number): void => {
    const s = g.state;
    const rel = s.relationships[id] ?? (s.relationships[id] = ST.defaultRelationship());
    rel.trust -= trustDown; rel.suspicion = clamp(rel.suspicion + suspUp, 0, 100);
    try {
      const n = CR.npcState(s.expansion.crime, id);
      n.hostility = clamp(n.hostility + 35, 0, 100); n.fear = clamp(n.fear + 30, 0, 100);
      if (!inPrisonNow() && def.mode === 'city') { n.activity = 'flee'; n.reactionUntil = ST.absMinute(s) + 24; }
    } catch (e) { console.warn('rob npc state', e); }
  };

  // Rob one person. The take depends on their role, and a gun or a blade makes it go better.
  const robNpc = (name: string, role: string): void => {
    const s = g.state; const p = s.player;
    const def = findNpc(name);
    const armedNow = armed(); const gunNow = gun();
    const cop = !!def?.isGuard || /officer|police|guard|warden|deputy|sheriff|captain/i.test(role);
    const rich = /manager|owner|bank|director|chief|boss|doctor|physician|lawyer|judge|mayor|broker|sales|clerk/i.test(role);
    const chance = cop ? (gunNow ? 0.6 : 0.2) : gunNow ? 0.97 : armedNow ? 0.85 : 0.55;
    g.ui.closeModal();
    g.advanceTime(3);
    if (def) scare(def.id, def, cop ? 40 : 24, cop ? 45 : 25);
    if (Math.random() > chance) {
      s.records.heat = clamp(s.records.heat + (cop ? 18 : 8), 0, 100);
      s.identity.reputation = clamp(s.identity.reputation - 1, -100, 100);
      note(`Tried to rob ${name}${role ? ' (' + role + ')' : ''}`, false, 2, def?.id);
      ST.pushLog(s, `Tried to rob ${name} (${role}). They did not hand anything over.`, 'crime');
      g.ui.toast(`${name} does not back down. You get nothing.`, 'bad');
      save(); return;
    }
    const take = (rich ? 60 : 14) + Math.floor(Math.random() * (rich ? 140 : 46)) + (gunNow ? 15 : 0);
    p.cash += take;
    s.identity.reputation = clamp(s.identity.reputation - 2, -100, 100);
    s.identity.notoriety = clamp(s.identity.notoriety + 1, 0, 100);
    note(`Robbed ${name}${role ? ' (' + role + ')' : ''}`, cop, cop ? 4 : 2, def?.id);
    ST.pushLog(s, `Robbed ${name}${role ? ' (' + role + ')' : ''}: +$${take}.`, 'crime');
    g.ui.toast(`${name} hands over $${take}.`, 'crime');
    save();
  };

  // Stores robbed today, kept in the save flags: { 'kicker|title': day }.
  const robbed = (): Record<string, number> => {
    const s = g.state; const f = s.flags;
    if (!f.ntRobs || typeof f.ntRobs !== 'object') f.ntRobs = {};
    return f.ntRobs;
  };

  // Shared handle. robShops.ts, robDialogue.ts and bankRob.ts add to it; checks use it in the console.
  g.__robbery = { robNpc, scare, findNpc, note, save, armed, gun, robbed, day, inPrisonNow, clamp };
}
