import type { NPCDef } from './types';
import type { HumanoidPose } from './humanoid';

// ── Unarmed combat, takedowns and finishing moves ─────────────────────────
// All moves are fictional game animations. Nothing here describes real techniques.

export type UnarmedMove = 'jabL' | 'cross' | 'hook' | 'uppercut' | 'kick' | 'sweep' | 'push' | 'knee' | 'elbow' | 'headbutt';

export interface MoveDef {
  id: UnarmedMove; name: string; pose: HumanoidPose;
  dmg: number; stamina: number; cooldown: number; reach: number;
  /** 0..1: how likely a clean hit drops the target. */
  knock: number; /** metres the target is pushed back. */ shove: number;
  /** How much noise the move makes if it lands. */
  noise: number; heavy: boolean;
}

export const MOVES: Record<UnarmedMove, MoveDef> = {
  jabL: { id: 'jabL', name: 'jab', pose: 'jabL', dmg: 6, stamina: 5, cooldown: 0.4, reach: 2.15, knock: 0.04, shove: 0.15, noise: 0.3, heavy: false },
  cross: { id: 'cross', name: 'cross', pose: 'cross', dmg: 8, stamina: 6, cooldown: 0.44, reach: 2.2, knock: 0.08, shove: 0.25, noise: 0.35, heavy: false },
  hook: { id: 'hook', name: 'hook', pose: 'hook', dmg: 12, stamina: 11, cooldown: 0.72, reach: 2.15, knock: 0.3, shove: 0.4, noise: 0.5, heavy: true },
  uppercut: { id: 'uppercut', name: 'uppercut', pose: 'uppercut', dmg: 14, stamina: 12, cooldown: 0.78, reach: 2.1, knock: 0.52, shove: 0.3, noise: 0.5, heavy: true },
  kick: { id: 'kick', name: 'front kick', pose: 'kick', dmg: 10, stamina: 10, cooldown: 0.7, reach: 2.55, knock: 0.34, shove: 0.95, noise: 0.6, heavy: true },
  sweep: { id: 'sweep', name: 'leg sweep', pose: 'sweep', dmg: 4, stamina: 12, cooldown: 0.85, reach: 2.3, knock: 0.88, shove: 0.1, noise: 0.5, heavy: true },
  push: { id: 'push', name: 'shove', pose: 'push', dmg: 1, stamina: 6, cooldown: 0.55, reach: 2.2, knock: 0.06, shove: 1.7, noise: 0.4, heavy: false },
  knee: { id: 'knee', name: 'knee', pose: 'knee', dmg: 13, stamina: 9, cooldown: 0.65, reach: 1.85, knock: 0.34, shove: 0.1, noise: 0.5, heavy: true },
  elbow: { id: 'elbow', name: 'elbow', pose: 'elbow', dmg: 11, stamina: 8, cooldown: 0.6, reach: 1.95, knock: 0.34, shove: 0.2, noise: 0.45, heavy: true },
  headbutt: { id: 'headbutt', name: 'headbutt', pose: 'headbutt', dmg: 12, stamina: 11, cooldown: 0.8, reach: 1.75, knock: 0.4, shove: 0.3, noise: 0.65, heavy: true },
};

/** The plain standing combo: quick two-punch set-up, then a heavy finisher. */
export const COMBO_CHAIN: UnarmedMove[] = ['jabL', 'cross', 'hook', 'uppercut'];
/** Seconds after a punch during which the next press continues the combo. */
export const COMBO_WINDOW = 0.95;

export function clamp01(n: number): number { return Math.max(0, Math.min(1, n)); }

// ── NPC fighting profile ───────────────────────────────────────────────────
export interface CombatProfile { skill: number; power: number; tough: number; size: number; }

/** Each NPC fights differently: guards are trained, big or aggressive people hit harder and take more. */
export function profileFor(def: NPCDef): CombatProfile {
  const p = def.personality; const a = def.appearance;
  const trained = def.outfit === 'officer' || def.outfit === 'guard';
  const size = clamp01((a.build - 0.5) * 0.85 + (a.height - 1) * 1.7 + 0.45);
  const skill = clamp01((trained ? 0.55 : 0.16) + p.aggression * 0.32 + p.suspicion * 0.08 + size * 0.12);
  const power = 0.75 + size * 0.35 + p.aggression * 0.3 + (trained ? 0.15 : 0);
  const tough = 0.8 + size * 0.32 + (trained ? 0.15 : 0);
  return { skill, power, tough, size };
}

// ── Takedowns (10 variations) ──────────────────────────────────────────────
export interface TakedownDef {
  id: string; name: string;
  /** When it can be used. stealth: only on an unaware target; brawl: only on an aware one; any: both. */
  mode: 'stealth' | 'brawl' | 'any';
  /** Behind, side or any facing. */
  side: 'behind' | 'any';
  /** Largest target size this works on (0 small .. 1 big). */
  maxSize: number;
  indoorOnly?: boolean;
  playerPose: HumanoidPose; victimPose: HumanoidPose;
  /** Seconds the animation runs. */
  duration: number;
  /** Leaves the target tied up as well as knocked out. */
  restrain: boolean;
  line: string;
  sfx: 'choke' | 'slam' | 'hit';
}

export const TAKEDOWNS: TakedownDef[] = [
  { id: 'rear_choke', name: 'Rear choke hold', mode: 'stealth', side: 'behind', maxSize: 1, playerPose: 'choke', victimPose: 'choked', duration: 1.5, restrain: true, line: 'You step in behind and lock an arm around the neck. They sag and go still.', sfx: 'choke' },
  { id: 'sleeper_drop', name: 'Sleeper drag', mode: 'stealth', side: 'behind', maxSize: 0.85, playerPose: 'choke', victimPose: 'choked', duration: 1.6, restrain: true, line: 'You pull them back off balance and ease them down to the ground, out cold.', sfx: 'choke' },
  { id: 'ankle_pull', name: 'Ankle pull', mode: 'stealth', side: 'behind', maxSize: 1, playerPose: 'sweep', victimPose: 'stagger', duration: 1.2, restrain: true, line: 'You hook an ankle and drop them flat on their back. A hand over the mouth, and they stop moving.', sfx: 'slam' },
  { id: 'bear_hug', name: 'Bear hug from behind', mode: 'stealth', side: 'behind', maxSize: 0.72, playerPose: 'clinch', victimPose: 'stagger', duration: 1.4, restrain: true, line: 'You wrap them up from behind, clamp down, and lower them to the floor.', sfx: 'choke' },
  { id: 'shoulder_throw', name: 'Shoulder throw', mode: 'brawl', side: 'any', maxSize: 0.78, playerPose: 'slam', victimPose: 'stagger', duration: 1.35, restrain: false, line: 'You turn under their arm and throw them over your shoulder. They land hard.', sfx: 'slam' },
  { id: 'leg_trip', name: 'Leg trip', mode: 'brawl', side: 'any', maxSize: 1, playerPose: 'sweep', victimPose: 'stagger', duration: 1.15, restrain: false, line: 'You catch their weight on one leg and sweep it out from under them.', sfx: 'slam' },
  { id: 'side_slam', name: 'Side takedown', mode: 'any', side: 'any', maxSize: 0.8, playerPose: 'clinch', victimPose: 'stagger', duration: 1.25, restrain: false, line: 'You hook a leg and drive them down on their side.', sfx: 'slam' },
  { id: 'arm_drag', name: 'Arm drag', mode: 'any', side: 'any', maxSize: 1, playerPose: 'push', victimPose: 'stagger', duration: 1.1, restrain: false, line: 'You haul them past by the arm and let them stumble into the floor.', sfx: 'hit' },
  { id: 'wall_pin', name: 'Pin to the wall', mode: 'brawl', side: 'any', maxSize: 1, indoorOnly: true, playerPose: 'push', victimPose: 'blockHit', duration: 1.3, restrain: true, line: 'A hand at the throat and a knee on the thigh. Their head meets the wall and their eyes roll back.', sfx: 'slam' },
  { id: 'front_headlock', name: 'Front headlock', mode: 'brawl', side: 'any', maxSize: 0.9, playerPose: 'clinch', victimPose: 'choked', duration: 1.3, restrain: false, line: 'You catch the head under an arm and hold on until the fight drains out of them.', sfx: 'choke' },
];

export interface TakedownPick { behind: boolean; unaware: boolean; indoor: boolean; size: number; lastId?: string; }

export function pickTakedown(p: TakedownPick): TakedownDef {
  const fit = TAKEDOWNS.filter((t) =>
    (t.mode === 'any' || (t.mode === 'stealth') === p.unaware)
    && (t.side === 'any' || p.behind)
    && p.size <= t.maxSize + 0.001
    && (!t.indoorOnly || p.indoor));
  const pool = fit.length ? fit : [TAKEDOWNS[fit.length ? 0 : (p.unaware ? 3 : 5)]];
  // Avoid showing the same move twice in a row when there is a choice.
  const fresh = pool.length > 1 ? pool.filter((t) => t.id !== p.lastId) : pool;
  return fresh[Math.floor(Math.random() * fresh.length)];
}

/** Success chance for a takedown. Unaware targets almost always go down; aware ones must be beaten first. */
export function takedownChance(p: { unaware: boolean; behind: boolean; skill: number; size: number; fear: number; health: number; fitness: number; crouching: boolean; darkness: number }): number {
  if (p.unaware) {
    const base = 0.93 + (p.crouching ? 0.04 : 0) + (p.behind ? 0.03 : -0.08) + p.darkness * 0.06 - p.size * 0.16 - p.skill * 0.2 + Math.min(0.05, p.fitness * 0.001);
    return clamp01(base);
  }
  const base = 0.34 + Math.min(0.16, p.fitness * 0.004) + p.fear * 0.003 - p.skill * 0.34 - p.size * 0.28 + (p.health < 45 ? 0.2 : p.health < 70 ? 0.08 : 0);
  return Math.max(0.08, Math.min(0.88, base));
}

// ── Finishing moves (10 variations) ────────────────────────────────────────
export type FinishMethod = 'bare' | 'blade' | 'blunt' | 'firearm' | 'any';
export type FinishEnv = 'any' | 'indoor' | 'street' | 'prison';

export interface ExecutionDef {
  id: string; name: string; desc: string;
  /** Weapon the move needs, or any. */
  method: FinishMethod;
  env: FinishEnv;
  playerPose: HumanoidPose; victimPose: HumanoidPose;
  duration: number;
  camera: 'low' | 'push' | 'side' | 'high';
  cause: string;
  line: string;
  sfx: 'hit' | 'stagger' | 'gunshot' | 'blade';
}

export const EXECUTIONS: ExecutionDef[] = [
  { id: 'final_blow', name: 'Final blow', desc: 'One heavy strike down onto a helpless target.', method: 'bare', env: 'any', playerPose: 'slam', victimPose: 'stagger', duration: 1.5, camera: 'low', cause: 'Killed in a finishing move: final blow', line: 'One last blow. Then nothing.', sfx: 'stagger' },
  { id: 'heavy_stomp', name: 'Heavy stomp', desc: 'A boot brought down hard.', method: 'bare', env: 'any', playerPose: 'stomp', victimPose: 'stagger', duration: 1.35, camera: 'low', cause: 'Killed in a finishing move: heavy stomp', line: 'The boot comes down once. It is enough.', sfx: 'hit' },
  { id: 'rear_choke_end', name: 'Rear choke, held', desc: 'The choke hold is not released.', method: 'bare', env: 'any', playerPose: 'choke', victimPose: 'choked', duration: 2.0, camera: 'push', cause: 'Killed in a finishing move: choke hold held too long', line: 'You do not let go. When you do, they do not move again.', sfx: 'stagger' },
  { id: 'double_fist', name: 'Both hands, one blow', desc: 'Two fists driven down together.', method: 'bare', env: 'any', playerPose: 'slam', victimPose: 'stagger', duration: 1.5, camera: 'high', cause: 'Killed in a finishing move: two-handed blow', line: 'Both hands come down together and the body goes slack.', sfx: 'stagger' },
  { id: 'alley_stomp', name: 'Boot in the alley', desc: 'A street finishing move.', method: 'bare', env: 'street', playerPose: 'stomp', victimPose: 'blockHit', duration: 1.45, camera: 'side', cause: 'Killed in a finishing move: beaten on the pavement', line: 'The street keeps its own accounts. You close this one.', sfx: 'hit' },
  { id: 'wall_finish', name: 'Pinned and finished', desc: 'A finishing move against a wall.', method: 'any', env: 'indoor', playerPose: 'push', victimPose: 'blockHit', duration: 1.5, camera: 'push', cause: 'Killed in a finishing move: pinned against the wall', line: 'You pin them to the wall. Their knees give and you let them fall.', sfx: 'stagger' },
  { id: 'blade_finish', name: 'Blade finish', desc: 'One quick, quiet motion with a blade.', method: 'blade', env: 'any', playerPose: 'elbow', victimPose: 'stagger', duration: 1.3, camera: 'push', cause: 'Killed in a finishing move: knife work', line: 'Fast and quiet. You step back before the blood shows.', sfx: 'blade' },
  { id: 'blunt_finish', name: 'Blunt finish', desc: 'A tool or club brought down once more.', method: 'blunt', env: 'any', playerPose: 'slam', victimPose: 'stagger', duration: 1.45, camera: 'side', cause: 'Killed in a finishing move: beaten with a weapon', line: 'One more swing. The weapon twists in your grip.', sfx: 'hit' },
  { id: 'cell_finish', name: 'Block justice', desc: 'A prison finishing move, knee down on a rival.', method: 'any', env: 'prison', playerPose: 'knee', victimPose: 'stagger', duration: 1.5, camera: 'low', cause: 'Killed in a finishing move: beaten down in the block', line: 'Down on one knee, you finish it the way the block finishes things.', sfx: 'stagger' },
  { id: 'point_blank', name: 'Point-blank shot', desc: 'A single round, close range.', method: 'firearm', env: 'any', playerPose: 'push', victimPose: 'stagger', duration: 1.2, camera: 'push', cause: 'Shot at point-blank range', line: 'You place it where it cannot miss. The whole street hears it.', sfx: 'gunshot' },
];

export interface ExecutionPick { method: FinishMethod; env: FinishEnv; lastId?: string; }

export function pickExecution(p: ExecutionPick): ExecutionDef {
  const fit = EXECUTIONS.filter((e) =>
    (e.method === 'any' || e.method === p.method)
    && (e.env === 'any' || e.env === p.env));
  // Weapon-specific moves come first when the weapon is in hand; otherwise any valid move of the right kind.
  const exact = fit.filter((e) => e.method === p.method && p.method !== 'any');
  let pool = exact.length ? exact : fit;
  if (!pool.length) pool = [EXECUTIONS[0]];
  const fresh = pool.length > 1 ? pool.filter((e) => e.id !== p.lastId) : pool;
  return fresh[Math.floor(Math.random() * fresh.length)];
}

export function finishMethodOf(weaponId: string, def: { category: string; lethal: boolean; ranged?: boolean } | null): FinishMethod {
  if (!weaponId || !def) return 'bare';
  if (def.ranged) return 'firearm';
  if (def.lethal && (def.category === 'improvised' || def.category === 'melee')) return 'blade';
  return 'blunt';
}
