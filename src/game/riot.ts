import * as DATA from './data';
import { rngFrom } from './systems';
import { npcState, isBonded } from './crimeSim';
import type { CrimeWorldState, RiotFaction, RiotParticipant, RiotState } from './types';

// ── Prison riot simulation ────────────────────────────────────────────────
// The riot is a state machine that runs on the game clock, not on wall time. Every step it
// looks at who is where, who is angry, who is afraid and what guards are doing, then decides
// what each group does next. Escalation comes from those decisions, never from a script.

export const RIOT_STEP = 8; // game minutes between simulation steps
export const LEVEL_NAMES = ['Calm', 'Disturbance', 'Group violence', 'Full riot', 'Facility emergency'];
export const MAIN_SECTIONS = ['cellhouse', 'yard', 'cafeteria', 'workshop', 'gym'];
export const SECTION_LABELS: Record<string, string> = {
  cellhouse: 'Cell Block A', yard: 'the yard', cafeteria: 'the cafeteria', workshop: 'the workshop', gym: 'the gym',
  medical: 'the medical wing', admin: 'administration', corridor: 'the corridors', other: 'the block',
};

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const FACTION_NAMES = ['A-Block Crew', 'The Yard Kings'];

export interface RiotCtx {
  abs: number; day: number; seed: number;
  sectionOf: (npcId: string) => string;
  playerSection: string;
  inmatesIn: (section: string) => string[];
  guardsIn: (section: string) => string[];
  log: (text: string, kind?: 'info' | 'good' | 'bad' | 'crime' | 'money') => void;
  toast: (text: string, kind?: 'info' | 'good' | 'bad' | 'crime' | 'money') => void;
  onDown: (npcId: string, byId: string) => void;
}

/** Build the two inmate factions once. Every inmate belongs to one; guards stand apart. */
export function ensureFactions(cw: CrimeWorldState, named: { id: string; isGuard?: boolean; mode: string }[]): RiotFaction[] {
  if (cw.riot.factions.length >= 2) return cw.riot.factions;
  const inmates = named.filter((n) => n.mode === 'prison' && !n.isGuard).map((n) => n.id);
  const f: RiotFaction[] = [0, 1].map((i) => ({ id: i, name: FACTION_NAMES[i], members: [], hostileToPlayer: 0 }));
  for (const id of inmates) {
    const h = [...id].reduce((a, c) => a + c.charCodeAt(0) * 7, 0);
    f[h % 2].members.push(id);
  }
  cw.riot.factions = f;
  return f;
}

export function factionOf(riot: RiotState, npcId: string): RiotFaction | null {
  for (const f of riot.factions) if (f.members.includes(npcId)) return f;
  return null;
}

/** Raise underlying tension. Enough pressure in one place starts a disturbance. */
export function addTension(cw: CrimeWorldState, ctx: RiotCtx, amount: number, reason: string, section = 'cellhouse'): void {
  const riot = cw.riot;
  riot.tension = clamp(riot.tension + amount, 0, 100);
  if (riot.active) { riot.sections[section] = clamp((riot.sections[section] ?? 0) + amount * 0.8, 0, 100); return; }
  if (riot.tension >= 30 && riot.level === 0) startRiot(cw, ctx, section, reason);
}

export function startRiot(cw: CrimeWorldState, ctx: RiotCtx, section: string, reason: string): void {
  const riot = cw.riot;
  if (riot.active) return;
  ensureFactions(cw, DATA.NPCS);
  // Who is willing to start something? Look in the given section first, then anywhere else in the prison.
  // With nobody willing to fight, the tension stays under the surface and no riot starts.
  const r = rngFrom(`${ctx.seed}:riot:${ctx.abs}`);
  const allSections = [...new Set([section, ...MAIN_SECTIONS, 'cellhouse', 'corridor', 'admin', 'medical'])];
  const fighters: string[] = []; let startSec = section;
  for (const sec of allSections) {
    const pool = ctx.inmatesIn(sec).filter((id) => !isDown(cw, id));
    for (const id of pool) {
      const n = npcState(cw, id); const h = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
      const willing = 0.3 + (h % 7) * 0.07 + (n.hostility > 40 ? 0.3 : 0) - n.fear * 0.002;
      if (r() < willing) { fighters.push(id); if (fighters.length === 1) startSec = sec; }
      if (fighters.length >= 2) break;
    }
    if (fighters.length >= 2) break;
  }
  if (fighters.length < 2) { riot.tension = Math.min(riot.tension, 24); return; }
  riot.active = true; riot.level = 1; riot.intensity = 12; riot.tension = Math.max(20, riot.tension);
  riot.startedAbs = ctx.abs; riot.startDay = ctx.day; riot.endedAbs = 0;
  riot.injuries = 0; riot.damage = 0; riot.deaths = 0;
  riot.sections = { ...riot.sections, [startSec]: Math.max(25, riot.sections[startSec] ?? 0) };
  riot.nextStepAbs = ctx.abs + 2; riot.backupAt = 0; riot.reinforcementsAt = 0; riot.medicalAt = 0; riot.lockdownUntil = 0;
  riot.participants = {};
  const f0 = factionOf(riot, fighters[0]); const f1 = factionOf(riot, fighters[1]);
  // Two inmates on opposite sides start it. If both belong to the same crew, they go after the guards instead.
  const sameSide = !!f0 && f0 === f1;
  riot.participants[fighters[0]] = { npcId: fighters[0], side: 'inmate', mode: 'group', targetId: sameSide ? undefined : fighters[1], attackT: 0, lastStrikeAbs: 0 };
  riot.participants[fighters[1]] = { npcId: fighters[1], side: 'inmate', mode: 'fight', targetId: sameSide ? undefined : fighters[0], attackT: 0, lastStrikeAbs: 0 };
  riot.history.unshift(`Day ${ctx.day}: riot starts in ${SECTION_LABELS[startSec] ?? startSec}. ${reason}`);
  if (riot.history.length > 20) riot.history.length = 20;
  ctx.log(`A fight breaks out in ${SECTION_LABELS[startSec] ?? startSec}. Other inmates are turning to watch.`, 'bad');
  ctx.toast('A disturbance is starting in the block.', 'bad');
}

function isDown(cw: CrimeWorldState, id: string): boolean {
  const n = cw.npcs[id]; return !!n && (!n.alive || n.activity === 'down');
}

function activeInmate(cw: CrimeWorldState, id: string): boolean {
  const n = cw.npcs[id]; return !!n && n.alive && n.activity !== 'down';
}

/** Called when the player hits someone inside a riot: factions remember who hit them. */
export function riotPlayerHit(cw: CrimeWorldState, victimId: string): void {
  const riot = cw.riot; if (!riot.active) return;
  const f = factionOf(riot, victimId);
  if (f) f.hostileToPlayer = clamp(f.hostileToPlayer + 28, 0, 100);
  const other = riot.factions.find((x) => x !== f);
  if (other) other.hostileToPlayer = clamp(other.hostileToPlayer - 8, 0, 100);
  const p = riot.participants[victimId];
  if (p) p.mode = 'down';
}

/** The player helped the guards (broke up a fight): guards look the other way a little longer. */
export function riotPlayerHelpedGuards(cw: CrimeWorldState): void {
  const riot = cw.riot; if (!riot.active) return;
  for (const f of riot.factions) f.hostileToPlayer = clamp(f.hostileToPlayer + 6, 0, 100);
  riot.tension = clamp(riot.tension - 4, 0, 100);
}

/**
 * Advance the riot by one step. Returns true when the riot has ended.
 * All effects on NPCs (down, injuries, deaths) are stored in the save state.
 */
export function stepRiot(cw: CrimeWorldState, ctx: RiotCtx): void {
  const riot = cw.riot;
  if (!riot.active) return;
  const r = rngFrom(`${ctx.seed}:riotstep:${ctx.abs}`);
  riot.nextStepAbs = ctx.abs + RIOT_STEP;
  const guardsAll = ctx.guardsIn('__all__');
  const hostilePlayer = riot.factions.some((f) => f.hostileToPlayer >= 30);
  const playerHere = !!ctx.playerSection;
  const reinforced = riot.reinforcementsAt > 0 && ctx.abs >= riot.reinforcementsAt;
  /** Extra officers arrive a little after the radio call. They hit harder and stop new joiners. */
  const backupHere = riot.backupAt > 0 && ctx.abs >= riot.backupAt + 16;

  // Which sections are hot right now?
  const affected = MAIN_SECTIONS.filter((sec) => (riot.sections[sec] ?? 0) >= 25);
  if (!affected.length) affected.push(MAIN_SECTIONS.find((sec) => (riot.sections[sec] ?? 0) > 0) ?? 'cellhouse');

  // Guards respond: walk toward the worst section, or hold the corridor once reinforcements arrive.
  for (const gid of guardsAll) {
    if (isDown(cw, gid)) { delete riot.participants[gid]; continue; }
    const gsec = ctx.sectionOf(gid);
    const hot = (riot.sections[gsec] ?? 0) >= 25;
    let target: string | undefined;
    if (hot) {
      const cands = Object.values(riot.participants).filter((p) => p.side === 'inmate' && (p.mode === 'fight' || p.mode === 'group') && activeInmate(cw, p.npcId) && ctx.sectionOf(p.npcId) === gsec);
      if (cands.length) target = cands[Math.floor(r() * cands.length) % cands.length].npcId;
    }
    riot.participants[gid] = { npcId: gid, side: 'guard', mode: hot ? 'guard' : 'hold', targetId: target, attackT: 0, lastStrikeAbs: riot.participants[gid]?.lastStrikeAbs ?? 0 };
  }

  // Guards strike rioting inmates. A guard is not a fighter: one solid strike ends most of them.
  let control = 0;
  for (const p of Object.values(riot.participants)) {
    if (p.side !== 'guard') continue;
    const tid = p.targetId; const t = tid ? cw.npcs[tid] : null;
    if (!tid || !t || !t.alive || t.activity === 'down') { p.targetId = undefined; continue; }
    const chance = reinforced ? 0.62 : backupHere ? 0.5 : 0.36;
    const tries = backupHere ? 2 : 1;
    for (let k = 0; k < tries; k++) {
      if (r() >= chance) continue;
      const dmg = 30 + r() * 28;
      t.health = clamp(t.health - dmg, 0, 100);
      p.lastStrikeAbs = ctx.abs; p.attackT = ctx.abs + 2;
      riot.injuries++;
      if (t.health <= 0) { t.activity = 'down'; t.downUntil = ctx.abs + 180 + Math.floor(r() * 180); delete riot.participants[p.npcId]; }
      else if (t.health < 45) { t.activity = 'down'; t.downUntil = ctx.abs + 60 + Math.floor(r() * 60); t.fear = clamp(t.fear + 25, 0, 100); const rp = riot.participants[tid]; if (rp) rp.mode = 'down'; }
      ctx.onDown(tid, p.npcId);
      control += 1;
      if (r() < 0.3) riot.damage += 1;
      if (t.activity === 'down' || !t.alive) break;
    }
  }

  // Inmate fighters: choose a target, strike, and pull others in.
  for (const p of Object.values(riot.participants)) {
    if (p.side !== 'inmate') continue;
    const n = cw.npcs[p.npcId];
    if (!n || !n.alive || n.activity === 'down' || p.mode === 'down') { delete riot.participants[p.npcId]; continue; }
    const sec = ctx.sectionOf(p.npcId);
    if (p.mode === 'flee' || p.mode === 'hold') continue;
    const f = factionOf(riot, p.npcId);
    // If the target is down or gone, pick a new one.
    const targetGone = p.targetId ? (p.targetId === 'player' ? (!playerHere || ctx.playerSection !== sec) : (!cw.npcs[p.targetId] || !cw.npcs[p.targetId].alive || cw.npcs[p.targetId].activity === 'down' || ctx.sectionOf(p.targetId) !== sec)) : true;
    if (!p.targetId || targetGone) {
      const guardsHere = ctx.guardsIn(sec).filter((g) => activeInmate(cw, g));
      const rivals = Object.values(riot.participants).filter((q) => q.side === 'inmate' && q.npcId !== p.npcId && activeInmate(cw, q.npcId) && ctx.sectionOf(q.npcId) === sec && (!f || !f.members.includes(q.npcId)) && !isBonded(cw, p.npcId, q.npcId));
      const playersHere = playerHere && hostilePlayer && ctx.playerSection === sec && f && f.hostileToPlayer >= 30;
      const roll = r();
      if (guardsHere.length && roll < 0.42) p.targetId = guardsHere[Math.floor(r() * guardsHere.length)];
      else if (rivals.length && roll < 0.86) p.targetId = rivals[Math.floor(r() * rivals.length)].npcId;
      else if (playersHere) p.targetId = 'player';
      else p.targetId = undefined;
    }
    if (!p.targetId) {
      // Nothing to hit here: spread to a neighbouring section or look for a guard.
      if (r() < 0.4) { const others = MAIN_SECTIONS.filter((x) => x !== sec); const next = others[Math.floor(r() * others.length)]; riot.sections[next] = clamp((riot.sections[next] ?? 0) + 7, 0, 100); }
      continue;
    }
    if (p.targetId === 'player') { if (r() < 0.25) { n.hostility = clamp(n.hostility + 5, 0, 100); p.mode = 'fight'; } continue; }
    const t = cw.npcs[p.targetId];
    const tp = riot.participants[p.targetId];
    const targetIsGuard = ctx.guardsIn(sec).includes(p.targetId);
    if (!t || !t.alive || t.activity === 'down') { p.targetId = undefined; continue; }
    const hitChance = targetIsGuard ? 0.3 : 0.44;
    if (r() < hitChance) {
      const dmg = (targetIsGuard ? 16 : 22) + r() * 18;
      t.health = clamp(t.health - dmg, 0, 100);
      p.lastStrikeAbs = ctx.abs; p.attackT = ctx.abs + 2;
      riot.injuries++;
      riot.damage += targetIsGuard ? 2 : 1;
      if (t.health <= 0) {
        if (targetIsGuard || r() < 0.3) {
          // A death in the riot. The game records it and the scene.
          t.alive = false; t.activity = 'dead'; t.deathAbs = ctx.abs; t.deathDay = ctx.day; t.deathCause = 'Killed in a prison riot'; t.deathByPlayer = false;
          t.fear = 0;
          riot.deaths++;
          ctx.onDown(p.targetId, p.npcId);
          ctx.log(`${npcNameOf(p.targetId)} is killed in the riot.`, 'bad');
        } else {
          t.activity = 'down'; t.downUntil = ctx.abs + 240 + Math.floor(r() * 240);
          ctx.onDown(p.targetId, p.npcId);
        }
        delete riot.participants[p.targetId];
        p.targetId = undefined;
      } else if (t.health < 40) {
        t.activity = 'down'; t.downUntil = ctx.abs + 90 + Math.floor(r() * 90);
        ctx.onDown(p.targetId, p.npcId);
        if (tp) tp.mode = 'down';
        p.targetId = undefined;
      }
    }
    void f;
  }

  // Onlookers react to what they see: some join, most get out of the way. This is how a fight grows.
  for (const sec of affected) {
    const unrest = riot.sections[sec] ?? 0;
    for (const id of ctx.inmatesIn(sec)) {
      if (riot.participants[id] || !activeInmate(cw, id)) continue;
      const n = cw.npcs[id];
      const h = [...id].reduce((a, c) => a + c.charCodeAt(0) * 3, 0);
      const aggression = 0.25 + (h % 10) * 0.06;
      const f = factionOf(riot, id);
      const friendsFighting = Object.values(riot.participants).some((p) => p.side === 'inmate' && (p.mode === 'fight' || p.mode === 'group') && isBonded(cw, id, p.npcId));
      const joinChance = clamp(unrest / 200 + aggression * 0.4 + (friendsFighting ? 0.4 : 0) - n.fear / 260 - (backupHere ? 0.3 : 0) - (reinforced ? 0.2 : 0), 0, 0.85);
      if (r() < joinChance) {
        const rivals = Object.values(riot.participants).filter((q) => q.side === 'inmate' && (q.mode === 'fight' || q.mode === 'group') && !f?.members.includes(q.npcId) && !isBonded(cw, id, q.npcId) && activeInmate(cw, q.npcId));
        const guardsHere = ctx.guardsIn(sec).filter((g) => activeInmate(cw, g));
        let target: string | undefined = rivals.length ? rivals[Math.floor(r() * rivals.length)].npcId : guardsHere[Math.floor(r() * guardsHere.length)];
        if (!target && playerHere && hostilePlayer && sec === ctx.playerSection) target = 'player';
        riot.participants[id] = { npcId: id, side: 'inmate', mode: 'fight', targetId: target, attackT: 0, lastStrikeAbs: 0 };
        n.hostility = clamp(n.hostility + 8, 0, 100);
      } else if (r() < 0.6) {
        riot.participants[id] = { npcId: id, side: 'inmate', mode: sec === 'cellhouse' ? 'hold' : 'flee', targetId: undefined, attackT: 0, lastStrikeAbs: 0 };
      }
    }
  }

  // Reinforcements, backup calls and medical response are requested by guards, not by a timer alone.
  const involved = Object.values(riot.participants).filter((p) => p.side === 'inmate' && (p.mode === 'fight' || p.mode === 'group') && activeInmate(cw, p.npcId)).length;
  if (involved >= 3 && !riot.backupAt) {
    riot.backupAt = ctx.abs + 12;
    ctx.log('Guards call for backup on their radios. More officers are heading for the block.', 'bad');
  }
  if (riot.backupAt && ctx.abs >= riot.backupAt + 8 && !riot.reinforcementsAt && (riot.intensity >= 48 || involved >= 5)) {
    riot.reinforcementsAt = ctx.abs + 16;
    ctx.log('More officers are pulled in from the county roster and the night shift.', 'bad');
  }
  if (reinforced && !riot.medicalAt) { riot.medicalAt = ctx.abs + 18; }

  // Unrest: spreads to new sections while enough people are fighting; cools down once order returns.
  const spread = involved >= 5 ? (involved - 3) * 2.2 : 0;
  for (const sec of MAIN_SECTIONS) {
    let u = riot.sections[sec] ?? 0;
    const fightingHere = Object.values(riot.participants).some((p) => p.side === 'inmate' && (p.mode === 'fight' || p.mode === 'group') && activeInmate(cw, p.npcId) && ctx.sectionOf(p.npcId) === sec);
    if (fightingHere) u += 4 + (reinforced ? -3 : 0);
    else u -= reinforced ? 9 : 5;
    riot.sections[sec] = clamp(u, 0, 100);
  }
  if (spread > 0) {
    for (let i = 0; i < 2; i++) {
      const sec = MAIN_SECTIONS[Math.floor(r() * MAIN_SECTIONS.length)];
      if ((riot.sections[sec] ?? 0) < 25) { riot.sections[sec] = clamp((riot.sections[sec] ?? 0) + spread, 0, 100); if (riot.sections[sec] >= 25) ctx.log(`Trouble spreads to ${SECTION_LABELS[sec] ?? sec}.`, 'bad'); }
    }
  }
  const affectedNow = MAIN_SECTIONS.filter((sec) => (riot.sections[sec] ?? 0) >= 25).length;
  const sumUnrest = MAIN_SECTIONS.reduce((a, sec) => a + (riot.sections[sec] ?? 0), 0);
  const raw = clamp(involved * 6.5 + affectedNow * 11 + sumUnrest * 0.16 + riot.injuries * 1.8 + control * 1.5 - (backupHere ? 10 : 0) - (reinforced ? 28 : 0), 0, 100);
  riot.intensity = Math.round((riot.intensity * 0.45 + raw * 0.55) * 10) / 10;
  const wantLevel = riot.intensity >= 86 ? 4 : riot.intensity >= 60 ? 3 : riot.intensity >= 30 ? 2 : riot.intensity >= 8 ? 1 : 0;

  if (wantLevel !== riot.level) {
    const up = wantLevel > riot.level;
    riot.level = clamp(wantLevel, 1, 4) as RiotState['level'];
    if (up || wantLevel > 0) {
      riot.history.unshift(`Day ${ctx.day}: ${LEVEL_NAMES[riot.level]}.`);
      if (riot.history.length > 20) riot.history.length = 20;
      if (up) {
        ctx.toast(`RIOT — ${LEVEL_NAMES[riot.level].toUpperCase()}`, 'bad');
        ctx.log(`The riot escalates: ${LEVEL_NAMES[riot.level]}.`, 'bad');
        if (riot.level === 2) { riot.lockdownUntil = Math.max(riot.lockdownUntil, ctx.abs + 120); }
        if (riot.level === 3) {
          ctx.log('Several wings are now involved. Officers form a line with shields and batons.', 'bad');
          for (const sec of MAIN_SECTIONS) if (r() < 0.6) riot.sections[sec] = clamp((riot.sections[sec] ?? 0) + 14, 0, 100);
          riot.lockdownUntil = ctx.abs + 420;
        }
        if (riot.level === 4) {
          ctx.log('FACILITY EMERGENCY. All available staff are called in. The whole prison is locked down.', 'bad');
          for (const sec of MAIN_SECTIONS) riot.sections[sec] = clamp((riot.sections[sec] ?? 0) + 24, 0, 100);
          riot.lockdownUntil = ctx.abs + 720;
          if (!riot.reinforcementsAt) riot.reinforcementsAt = ctx.abs + 14;
        }
      } else {
        ctx.log(`The riot is dropping back to ${LEVEL_NAMES[riot.level]}.`, 'info');
      }
    }
  }

  // End condition: nobody is fighting and the sections have gone quiet.
  const stillFighting = Object.values(riot.participants).filter((p) => p.side === 'inmate' && p.mode === 'fight' && activeInmate(cw, p.npcId)).length;
  if ((wantLevel === 0 && stillFighting === 0) || riot.intensity < 4) {
    endRiot(cw, ctx);
  }
}

export function endRiot(cw: CrimeWorldState, ctx: RiotCtx): void {
  const riot = cw.riot; if (!riot.active) return;
  riot.active = false; riot.level = 0; riot.endedAbs = ctx.abs; riot.nextStepAbs = 0;
  riot.tension = 10; riot.totalRiots++;
  const mins = Math.max(1, Math.round((ctx.abs - riot.startedAbs)));
  riot.lockdownUntil = Math.max(riot.lockdownUntil, ctx.abs + (riot.injuries > 2 ? 240 : 90));
  for (const p of Object.values(riot.participants)) { const n = cw.npcs[p.npcId]; if (n && n.alive && n.activity === 'flee') n.activity = 'calm'; if (n && n.alive && n.activity === 'help') n.activity = 'calm'; }
  riot.participants = {};
  for (const sec of Object.keys(riot.sections)) riot.sections[sec] = clamp((riot.sections[sec] ?? 0) * 0.25, 0, 100);
  riot.history.unshift(`Day ${ctx.day}: order restored after ${mins} minutes. ${riot.injuries} injured, ${riot.deaths} dead.`);
  if (riot.history.length > 20) riot.history.length = 20;
  ctx.log(`Order is restored after ${mins} minutes. ${riot.injuries} injured. ${riot.deaths ? riot.deaths + ' dead.' : ''}`, 'bad');
  ctx.toast('The riot is over. The wing is locked down.', 'bad');
}

function npcNameOf(id: string): string {
  return (DATA.NPC_BY_ID as unknown as Record<string, { name?: string }>)[id]?.name ?? 'An inmate';
}
