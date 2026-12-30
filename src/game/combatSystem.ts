// Combat animation, injury, blood, death and body-dragging system. Installed once after the game boots (main.ts).
//
// It does not replace any existing combat, NPC AI, witness, prison or save code. It layers on top of it:
//  - Real retargeted clips (see animPack.ts / rigAnim.ts) play for player strikes, weapon swings, dodges, blocks,
//    hit reactions, NPC swings, falls, getting up, limping and dragging. The base game pose system stays as it is.
//  - Every confirmed hit adds blood, injury levels (persisted on the NPC crime state) and a matching reaction.
//  - Dead or knocked-out people fall with the death clip and stay where they are (persisted body position).
//  - A body can be grabbed and dragged with V (or the on-screen prompt): the player slows down, the body follows
//    behind, cannot pass through walls, and can be seen by witnesses.
import * as THREE from 'three';
import type { Game } from './game';
import { loadAnimPack, packReady } from './animPack';
import { animFor, type RigAnim } from './rigAnim';
import { BloodFx } from './combatFx';
import * as SFX from './sfx';
import { collides, raycast2D, resolveCircle } from './worldkit';
import * as WP from './weapons';
import * as CR from './crimeSim';
import * as ST from './state';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const angleLerp = (a: number, b: number, t: number): number => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
};
const MOVE_CLIP: Record<string, string> = { jabL: 'jab', cross: 'cross', hook: 'hook', uppercut: 'uppercut', kick: 'kick', sweep: 'sweep', push: 'shove', knee: 'knee', elbow: 'elbow', headbutt: 'headbutt' };
const NPC_PUNCHES = ['jab', 'cross', 'hook', 'hook', 'uppercut'];

/** Runtime-only state for one NPC's body (never saved). */
interface BodyRt {
  down: boolean; wasDown: boolean; known: boolean; drag: boolean;
  lastAtk: number; lastDrip: number; lx: number; lz: number; stance: boolean; limp: boolean; stain: number;
  settle: number; seen: Set<string>;
}

export function installCombat(game: Game): void {
  const g = game as any;
  if (!g || !g.engine || g.__combatInstalled) return;
  g.__combatInstalled = true;
  const fx = new BloodFx(g.engine.scene);
  const state = { ready: false, promptEl: null as HTMLElement | null, promptTxt: null as HTMLElement | null, promptWhat: '' };
  const bodies = new WeakMap<object, BodyRt>();
  const bodyOf = (rt: any): BodyRt => {
    let b = bodies.get(rt);
    if (!b) { b = { down: false, wasDown: false, known: false, drag: false, lastAtk: 0, lastDrip: 0, lx: rt.x, lz: rt.z, stance: false, limp: false, stain: 0, settle: 0, seen: new Set() }; bodies.set(rt, b); }
    return b;
  };
  const listFor = (): any[] => g.worldMode === 'prison' ? g.prisonNpcs : g.worldMode === 'city' ? g.cityNpcs : [];
  const npcState = (id: string): any => CR.npcState(g.state.expansion.crime, id);
  const animOf = (rt: any): RigAnim | null => animFor(rt.rig);
  const nowSec = (): number => g.state.playTime as number;

  /** World point at chest height of a character. */
  const chestPoint = (rig: any, out: THREE.Vector3): THREE.Vector3 => {
    const b = rig?.body?.getObjectByName?.('Peito') as THREE.Object3D | undefined;
    if (b) { b.getWorldPosition(out); return out; }
    const p = rig?.group?.position ?? out; return out.set(p.x, 1.25, p.z);
  };
  const _c = new THREE.Vector3();
  const _c2 = new THREE.Vector3();

  // ── Confirmed hit on a person: blood, injury, reaction clip ─────────────
  const onNpcHit = (target: any, dmg: number, cause: string, heavy: boolean, abs: number, fromX: number, fromZ: number): void => {
    const n = npcState(target.id); if (!n || !n.alive || cause === 'push') return;
    const rt = target; const rig = rt.rig; const a = animOf(rt);
    const blocked = dmg <= 0.45;
    if (blocked) { a?.play('hitChest', { fade: 0.06, hold: false, speed: 1.2 }); return; }
    const dist = Math.max(0.1, Math.hypot(rt.x - fromX, rt.z - fromZ));
    const dx = (rt.x - fromX) / dist, dz = (rt.z - fromZ) / dist;
    const chest = chestPoint(rig, _c);
    const power = clamp(dmg / 12, 0.3, 1.7);
    // Confirmed hit: drops fly away from the attacker. Heavier blows also mark the floor.
    if (dmg >= 7.5) fx.heavy(chest.x, chest.y, chest.z, dx, dz); else fx.hit(chest.x, chest.y, chest.z, dx, dz, power);
    // Wounds accumulate on the body (0..3) and never heal by themselves.
    if (dmg >= 3) {
      const inj = clamp((n.injuries ?? 0) + 1, 0, 3);
      if (inj !== (n.injuries ?? 0)) { n.injuries = inj; fx.stain(rig, inj); n.bleedingUntil = Math.max(n.bleedingUntil ?? 0, abs + 70); }
    }
    // A person already on the ground does not stand up to take a hit: blood only.
    if (n.activity === 'down') return;
    // Pick the reaction clip from the strength and the move.
    let clip = 'hitChest';
    if (heavy || dmg >= 11) clip = dmg >= 16 || cause === 'kick' || cause === 'sweep' ? 'knockback' : 'hitHead';
    else if (dmg >= 6) clip = Math.random() < 0.5 ? 'hitHead' : 'hitChest';
    // Facing away from the blow lands on the back of the guard.
    a?.play(clip, { fade: 0.05, hold: false, speed: 1.15 });
  };

  // ── Hook: unarmed strike ────────────────────────────────────────────────
  const origUnarmedHit = g.applyUnarmedHit.bind(g);
  g.applyUnarmedHit = (target: any, mv: any, counter: boolean, abs: number): void => {
    const n = npcState(target.id); const hp0 = n ? n.health : 100;
    origUnarmedHit(target, mv, counter, abs);
    if (!state.ready || !n) return;
    onNpcHit(target, hp0 - n.health, mv.id, !!mv.heavy, abs, g.playerPos.x, g.playerPos.z);
  };

  // ── Hook: weapon strike on a person ─────────────────────────────────────
  const origPlayerHit = g.applyPlayerHit.bind(g);
  g.applyPlayerHit = (target: any, def: any, ranged: boolean, bonus = 1): void => {
    const n = npcState(target.id); const hp0 = n ? n.health : 100;
    origPlayerHit(target, def, ranged, bonus);
    if (!state.ready || !n) return;
    const abs = ST.absMinute(g.state);
    const dmg = Math.max(0, hp0 - n.health);
    if (dmg > 0.2) onNpcHit(target, dmg, ranged ? 'shot' : 'blade', true, abs, g.playerPos.x, g.playerPos.z);
  };

  // ── Hook: death. Record the body position, start the fall ───────────────
  const origKill = g.killNpc.bind(g);
  g.killNpc = (target: any, def: any, byPlayer: boolean, opts: any = {}): void => {
    const n = npcState(target.id); const wasAlive = n ? n.alive : false;
    origKill(target, def, byPlayer, opts);
    if (!n || !wasAlive || n.alive) return;
    n.bodyX = target.x; n.bodyZ = target.z; n.bodyYaw = target.yaw ?? 0;
    const b = bodyOf(target); b.known = true;
    if (dragId === target.id) endDrag();
    if (!state.ready) return;
    animOf(target)?.play('death', { fade: 0.08, hold: true, speed: 1.05 });
    const chest = chestPoint(target.rig, _c); const yaw = target.yaw ?? 0;
    fx.burst(chest.x, chest.y, chest.z, -Math.sin(yaw), -Math.cos(yaw), 14, 1.15);
    fx.ground(target.x + (Math.random() - 0.5) * 0.3, target.z + (Math.random() - 0.5) * 0.3, 0.42);
  };

  // ── Hook: player attacks, dodge and taking a hit (animation layer) ──────
  const origUnarmed = g.unarmedAttack.bind(g);
  g.unarmedAttack = (abs: number): void => {
    const before = g.playerAtkUntil; origUnarmed(abs);
    if (!state.ready || g.playerAtkUntil === before) return;
    const clip = MOVE_CLIP[g.playerAtkPose]; if (!clip) return;
    animFor(g.playerRig)?.play(clip, { fade: 0.05, hold: false, speed: clip === 'sweep' ? 1.15 : 1.1 });
  };
  const origAttack = g.playerAttack.bind(g);
  g.playerAttack = (): void => {
    const before = g.playerAtkUntil; const wid = g.heldWeaponId;
    origAttack();
    if (!state.ready || g.playerAtkUntil === before || !wid) return;
    const def = WP.weaponDef(wid); if (def.ranged) return;
    animFor(g.playerRig)?.play('slash', { fade: 0.06, hold: false, speed: 1.75 });
  };
  const origDodge = g.playerDodge.bind(g);
  g.playerDodge = (): void => {
    const before = g.dodgeReadyAt; origDodge();
    if (!state.ready || g.dodgeReadyAt === before) return;
    animFor(g.playerRig)?.play('dodge', { fade: 0.06, hold: false, speed: 1.5 });
  };
  const origDamage = g.damagePlayer.bind(g);
  g.damagePlayer = (amount: number, attacker: any, opts: any = {}): void => {
    const hp0 = g.state.player.needs.health; origDamage(amount, attacker, opts);
    const lost = hp0 - g.state.player.needs.health;
    if (lost <= 0.5) return;
    if (dragId) endDrag();
    if (!state.ready) return;
    animFor(g.playerRig)?.play(lost > 8 ? 'hitChest' : 'hitHead', { fade: 0.05, hold: false, speed: 1.25 });
    if (lost > 2) { const c = chestPoint(g.playerRig, _c); fx.hit(c.x, c.y, c.z, 0, 0, 0.6); } // a small mark when the player is cut
  };

  // ── Dragging: the player moves slower and cannot sprint ─────────────────
  const origUpdatePlayer = g.updatePlayer.bind(g);
  g.updatePlayer = (dt: number): void => {
    const sx = g.playerPos.x, sz = g.playerPos.z; origUpdatePlayer(dt);
    let max = 99;
    if (dragId) max = 1.55;
    else { const h = g.state.player.needs.health; if (h < 30) max = 2.6; else if (h < 45) max = 4.4; }
    if (max < 50 && g.moveSpeed > 0.05) {
      const dx = g.playerPos.x - sx, dz = g.playerPos.z - sz; const d = Math.hypot(dx, dz); const lim = max * dt;
      if (d > lim) {
        g.playerPos.x = sx + (dx / d) * lim; g.playerPos.z = sz + (dz / d) * lim;
        if (g.moveSpeed > max) g.moveSpeed = max;
        g.playerRig.group.position.set(g.playerPos.x, 0, g.playerPos.z);
      }
    }
  };

  // ── Drag state ──────────────────────────────────────────────────────────
  let dragId = '';
  let witnessT = 0; let lastReport = -999; let lastToast = -999; let scanT = 0;
  let playerStance = '';

  const endDrag = (quiet = false): void => {
    if (!dragId) return;
    const rt = g.npcRigById.get(dragId); if (rt) { const b = bodyOf(rt); b.drag = false; b.settle = 0.45; }
    dragId = '';
    if (!quiet) g.ui.toast('You let go of the body.', 'info');
  };

  const startDrag = (rt: any, n: any): void => {
    if (!g.playing || g.driving || g.ui.isModalOpen() || g.collapsing || g.cinematic || g.search || g.state.player.needs.stamina < 4) return;
    dragId = rt.id; const bd = bodyOf(rt); bd.drag = true; bd.settle = 0;
    const by = n.bodyYaw ?? rt.yaw ?? 0;
    void by;
    SFX.sfxStagger();
    g.ui.toast(`You take hold of ${rt.def.name}. You move slower while you drag.`, 'info');
    if (state.ready) { playerStance = ''; animFor(g.playerRig)?.play('grab', { fade: 0.08, hold: false, speed: 1.2 }); }
    witnessT = 1.5;
  };

  /** Nearest body that can be grabbed right now. */
  const dragCandidate = (abs: number): any | null => {
    const px = g.playerPos.x, pz = g.playerPos.z; const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    let best: any = null; let bd = 2.5;
    for (const rt of listFor()) {
      if (g.cinematic?.targetId === rt.id) continue;
      const n = npcState(rt.id); if (!n) continue;
      const down = !n.alive || n.activity === 'down' || (n.boundUntil ?? 0) > abs;
      if (!down) continue;
      if (rt.kind === 'street' && !g.cityWorld.data.root.visible) continue;
      const bx = n.bodyX ?? rt.x, bz = n.bodyZ ?? rt.z;
      const dx = bx - px, dz = bz - pz; const d = Math.hypot(dx, dz); if (d > bd) continue;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1; if (d > 1.3 && dot < -0.25) continue;
      if (raycast2D(g.data.colliders, px, pz, bx, bz, 0.02) < 0.999 && d > 1.4) continue;
      bd = d; best = rt;
    }
    return best;
  };

  const toggleDrag = (): void => {
    if (dragId) { endDrag(); return; }
    if (!g.playing || g.driving || g.ui.isModalOpen() || g.collapsing || g.cinematic || g.search) return;
    const abs = ST.absMinute(g.state);
    const rt = dragCandidate(abs); if (!rt) return;
    startDrag(rt, npcState(rt.id));
  };

  /** Put a down/dead body rig where its body lies, with the fall clip holding on the last frame. */
  const placeBody = (rt: any, n: any): void => {
    const bx = n.bodyX ?? rt.x, bz = n.bodyZ ?? rt.z, byaw = n.bodyYaw ?? rt.yaw ?? 0;
    rt.x = bx; rt.z = bz; rt.yaw = byaw;
    rt.path.length = 0; if (rt.waitT < 0.5) rt.waitT = 1.5;
    const rig = rt.rig;
    if (rt.kind === 'prison') rig.group.visible = true;
    else rig.group.visible = g.cityWorld.data.root.visible;
    rig.group.position.set(bx, 0, bz); rig.group.rotation.set(0, byaw, 0);
  };

  // ── Per-frame: player ───────────────────────────────────────────────────
  const tickPlayer = (dt: number, abs: number): void => {
    const a = animFor(g.playerRig); if (!a) return;
    if (a.transient || g.cinematic || g.search || abs < g.playerAtkUntil + 0.05 || g.collapsing) { playerStance = ''; return; }
    const health = g.state.player.needs.health; const moving = g.moveSpeed > 0.25;
    let want = '';
    if (dragId) want = moving ? 'drag' : 'dragIdle';
    else if (g.playerBlocking && !g.driving) want = 'guard';
    else if (health < 42 && health > 0 && !g.driving) want = moving ? 'limp' : 'hurtHold';
    if (want !== playerStance) {
      if (playerStance && a.current === playerStance) a.stop(0.15);
      playerStance = '';
      if (want) {
        const speed = want === 'limp' ? clamp(g.moveSpeed / 1.25, 0.65, 1.5) : want === 'drag' ? clamp(g.moveSpeed / 1.05, 0.65, 1.4) : 1;
        a.play(want === 'guard' ? 'guard' : want, { fade: want === 'guard' ? 0.08 : 0.18, loop: want !== 'guard', hold: true, speed });
        playerStance = want;
      }
    } else if ((playerStance === 'limp' || playerStance === 'drag') && a.current === playerStance) {
      a.setSpeed(playerStance === 'limp' ? clamp(g.moveSpeed / 1.25, 0.65, 1.5) : clamp(g.moveSpeed / 1.05, 0.65, 1.4));
    }
  };

  // ── Per-frame: one NPC ──────────────────────────────────────────────────
  const tickNpc = (rt: any, n: any, a: RigAnim | null, dt: number, abs: number): void => {
    const b = bodyOf(rt); if (rt.__baseSpeed === undefined) rt.__baseSpeed = rt.speed;
    // Blood marks follow the injury level, also after loading a save.
    const injNow = n.injuries ?? 0;
    if (b.stain !== injNow) { b.stain = injNow; fx.stain(rt.rig, injNow); }
    const down = !n.alive || n.activity === 'down' || (n.boundUntil ?? 0) > abs;
    const moved = Math.hypot(rt.x - b.lx, rt.z - b.lz) / Math.max(0.001, dt); b.lx = rt.x; b.lz = rt.z;

    if (down) {
      if (!b.down) {
        b.down = true; b.wasDown = true;
        if (typeof n.bodyX !== 'number' || !isFinite(n.bodyX)) { n.bodyX = rt.x || n.deathX || 0; n.bodyZ = rt.z || n.deathZ || 0; n.bodyYaw = rt.yaw || 0; }
        if (a) {
          if (b.known) a.play('death', { fade: 0.08, hold: true, speed: n.alive ? 1.25 : 1.05 });
          else a.play('death', { fade: 0, hold: true, start: 60 }); // already down when we first saw them: lie still
        }
      }
      // Always keep the lying pose on the layer once any one-shot reaction has finished.
      if (a && !a.transient && a.current !== 'death') a.play('death', { fade: 0.15, hold: true, start: 60 });
      if (b.drag) return; // the drag code places the body
      // Settling: after a drag is released, the body eases into its rest spot instead of snapping.
      if (b.settle > 0 && rt.rig) {
        b.settle -= dt;
        const rig = rt.rig; const bx = n.bodyX ?? rt.x, bz = n.bodyZ ?? rt.z, byaw = n.bodyYaw ?? rt.yaw ?? 0;
        const k = 1 - Math.exp(-14 * dt);
        const gx = rig.group.position.x, gz = rig.group.position.z;
        const nx = gx + (bx - gx) * k, nz = gz + (bz - gz) * k, nyaw = angleLerp(rig.group.rotation.y, byaw, k);
        rig.group.position.set(nx, 0, nz); rig.group.rotation.set(0, nyaw, 0);
        rig.group.visible = rt.kind === 'prison' ? true : g.cityWorld.data.root.visible;
        rt.x = nx; rt.z = nz; rt.yaw = nyaw; rt.path.length = 0;
        return;
      }
      b.settle = 0;
      placeBody(rt, n);
      return;
    }

    // Standing / walking / fighting.
    if (b.down) { b.down = false; b.drag = false; if (a && b.wasDown) a.play('getup', { fade: 0.15, hold: false, speed: 1.25 }); }
    b.known = true;
    const inj = n.injuries ?? 0;
    if (n.health >= 99 && inj > 0) { n.injuries = 0; fx.stain(rt.rig, 0); } // healed: the marks clear with the wound
    rt.speed = rt.__baseSpeed * (inj >= 3 ? 0.55 : inj === 2 ? 0.74 : 1);
    if (!a) return;
    // Blood drip trail from a badly wounded person who is moving.
    const bleeding = (inj >= 2 || n.health < 40) && (n.bleedingUntil ?? 0) > abs;
    if (bleeding && moved > 0.35 && nowSec() - b.lastDrip > 0.8) { b.lastDrip = nowSec(); fx.drip(rt.x, rt.z, 0.11 + 0.03 * inj); }

    if (a.transient) return;
    const fighting = (n.activity === 'fight' || n.activity === 'help') && !rt.ambient;
    // Their own swing: a punch clip timed to the game's attack window.
    if (abs < (rt.atkT ?? 0) && rt.atkT !== b.lastAtk && fighting) {
      b.lastAtk = rt.atkT;
      a.play(NPC_PUNCHES[Math.floor(Math.random() * NPC_PUNCHES.length)], { fade: 0.05, hold: false, speed: 1.2 });
      b.stance = false; b.limp = false; return;
    }
    if (fighting) {
      if (a.current !== 'stance') { a.play('stance', { fade: 0.2, loop: true, hold: true }); b.limp = false; }
      b.stance = true; return;
    }
    if (b.stance) { b.stance = false; if (a.current === 'stance') a.stop(0.22); }
    // Injured movement: a limp replaces the base walk while they are badly hurt.
    const wantLimp = (inj >= 2 || n.health < 38) && moved > 0.3 && n.activity !== 'hide';
    if (wantLimp) {
      const sp = clamp(moved / 1.35, 0.55, 1.45);
      if (a.current !== 'limp') { a.play('limp', { fade: 0.2, loop: true, hold: true, speed: sp }); } else a.setSpeed(sp);
      b.limp = true;
    } else if (b.limp) { b.limp = false; if (a.current === 'limp') a.stop(0.22); }
  };

  // ── Per-frame: dragging ─────────────────────────────────────────────────
  const BODY_R = 0.3;       // body collision radius against walls and furniture
  const DRAG_MAX = 3.2;     // top speed the body is pulled at (m/s)
  const DRAG_CHASE = 16;    // how fast the drawn body catches up with the pull spot
  const tickDrag = (dt: number, abs: number): void => {
    if (!dragId) return;
    const rt = g.npcRigById.get(dragId); const n = rt ? npcState(dragId) : null;
    const stillDown = !!n && (!n.alive || n.activity === 'down' || (n.boundUntil ?? 0) > abs);
    if (!rt || !n || !stillDown || g.driving || g.cinematic || g.search || g.collapsing) { endDrag(true); return; }
    const cols = g.data.colliders;
    const yaw = g.charYaw; const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const tx = g.playerPos.x - fx * 1.02 - fz * 0.12, tz = g.playerPos.z - fz * 1.02 + fx * 0.12;
    // Wall collision: the body moves toward the pull spot with a capped speed, slides along walls,
    // and never crosses one. If it is wedged, it stays put and the player feels it at the end of the arm.
    let bx = n.bodyX ?? rt.x, bz = n.bodyZ ?? rt.z;
    const dx = tx - bx, dz = tz - bz; const dist = Math.hypot(dx, dz);
    if (dist > 0.0005) {
      const s = Math.min(dist, DRAG_MAX * dt); const ux = dx / dist, uz = dz / dist;
      let nx = bx + ux * s, nz = bz + uz * s;
      if (collides(cols, nx, nz, BODY_R, false)) {
        const freeX = !collides(cols, bx + ux * s, bz, BODY_R, false);
        const freeZ = !collides(cols, bx, bz + uz * s, BODY_R, false);
        if (freeX && (!freeZ || Math.abs(ux) >= Math.abs(uz))) { nx = bx + ux * s; nz = bz; }
        else if (freeZ) { nx = bx; nz = bz + uz * s; }
        else { nx = bx; nz = bz; }
      }
      // If the body overlaps a wall already (spawned or pushed into it), push it out - but only by a
      // short path that does not cross the wall to the other side.
      if (collides(cols, nx, nz, BODY_R, false)) {
        const res = resolveCircle(cols, nx, nz, BODY_R);
        if (raycast2D(cols, bx, bz, res.x, res.z, 0.02) >= 0.999) { nx = res.x; nz = res.z; }
      }
      n.bodyX = nx; n.bodyZ = nz; bx = nx; bz = nz;
    }
    const b = bodyOf(rt);
    if (d2(g.playerPos.x - n.bodyX, g.playerPos.z - n.bodyZ) > 3.4) { endDrag(); return; }
    n.bodyYaw = angleLerp(n.bodyYaw ?? yaw, yaw, Math.min(1, dt * 6));
    // Settling: the drawn body eases toward the pull spot (a short lag when starting, a soft stop when stopping).
    const rig = rt.rig; const k = 1 - Math.exp(-DRAG_CHASE * dt);
    const gx = rig.group.position.x, gz = rig.group.position.z;
    let rx = gx + (bx - gx) * k, rz = gz + (bz - gz) * k;
    if (collides(cols, rx, rz, BODY_R * 0.6, false)) { rx = gx; rz = gz; } // do not slide the drawn mesh into a wall
    const ryaw = angleLerp(rig.group.rotation.y, n.bodyYaw, Math.min(1, dt * 8));
    rig.group.position.set(rx, 0, rz); rig.group.rotation.set(0, ryaw, 0);
    rt.x = rx; rt.z = rz; rt.yaw = ryaw; rt.path.length = 0;
    rt.rig.group.visible = rt.kind === 'prison' ? true : g.cityWorld.data.root.visible;
    // Witnesses: people who can see the player with a body react, and guards act on it.
    witnessT -= dt;
    if (witnessT <= 0) {
      witnessT = 2.5;
      if (!g.isInvisible()) {
        let seen = 0; const inPrison = g.worldMode === 'prison';
        for (const o of listFor()) {
          if (o.id === dragId || o.ambient || !o.rig.group.visible || g.cinematic?.targetId === o.id) continue;
          if (o.kind === 'prison' && !o.active) continue;
          const on = npcState(o.id); if (!on.alive) continue;
          if (Math.hypot(o.x - g.playerPos.x, o.z - g.playerPos.z) > 13) continue;
          if (raycast2D(g.data.colliders, o.x, o.z, g.playerPos.x, g.playerPos.z, 0.05) < 0.999) continue;
          seen++;
          on.fear = clamp(on.fear + 9, 0, 100);
          if (on.activity === 'calm' && !o.def.isGuard && Math.random() < 0.3) { on.activity = 'flee'; on.reactionUntil = abs + 18 + Math.random() * 10; }
        }
        if (seen && nowSec() - lastReport > 30) {
          lastReport = nowSec();
          g.recordPlayerViolence({ kind: 'disturbance', label: `Dragging a body${inPrison ? ' in the block' : ' on the street'}`, x: g.playerPos.x, z: g.playerPos.z, loud: false, severity: 3, lethal: false, victimId: dragId });
          g.ui.toast(inPrison ? 'Someone has seen you with the body.' : 'Someone has seen you with the body.', 'bad');
        }
      }
    }
  };
  const d2 = (x: number, z: number): number => x * x + z * z;

  // ── Per-frame: people notice dead bodies ────────────────────────────────
  const noticeBodies = (abs: number): void => {
    if (g.isInvisible()) return;
    const list = listFor(); let toastName = ''; const inPrison = g.worldMode === 'prison';
    for (const rt of list) {
      const b = bodies.get(rt); const n = npcState(rt.id); if (!b || !b.down || !n) continue;
      const bx = n.bodyX ?? rt.x, bz = n.bodyZ ?? rt.z;
      for (const o of list) {
        if (o.id === rt.id || o.ambient || !o.rig.group.visible || b.seen.has(o.id)) continue;
        if (o.kind === 'prison' && !o.active) continue;
        if (Math.hypot(o.x - bx, o.z - bz) > 7.5) continue;
        if (raycast2D(g.data.colliders, o.x, o.z, bx, bz, 0.05) < 0.999) continue;
        b.seen.add(o.id);
        const on = npcState(o.id); if (!on.alive || (on.activity !== 'calm' && on.activity !== 'hide' && on.activity !== 'surrender')) continue;
        on.fear = clamp(on.fear + 30, 0, 100);
        const bonded = CR.isBonded(g.state.expansion.crime, o.id, rt.id);
        if (o.def.isGuard || (bonded && o.def.personality.aggression > 0.4)) {
          on.activity = 'fight'; on.reactionUntil = abs + 60; o.aiT = abs + 1.5;
          try { g.npcCallForHelp(o, on, abs); } catch { /* optional */ }
        } else { on.activity = 'flee'; on.reactionUntil = abs + 22 + Math.random() * 10; }
        if (!toastName) toastName = o.def.name;
      }
    }
    if (toastName && nowSec() - lastToast > 3) { lastToast = nowSec(); g.ui.toast(`${toastName} finds the body.`, 'crime'); }
    void inPrison;
  };

  // ── Prompt (keyboard V or tap) ──────────────────────────────────────────
  const buildPrompt = (): void => {
    if (state.promptEl || typeof document === 'undefined') return;
    const el = document.createElement('div'); el.id = 'drag-prompt';
    el.style.cssText = 'position:fixed;left:50%;bottom:19%;transform:translateX(-50%);z-index:45;display:none;align-items:center;gap:8px;padding:8px 14px;border-radius:8px;background:rgba(10,12,14,0.86);border:1px solid rgba(217,164,60,0.6);color:#e9e6dd;font:600 13px/1.2 Inter,system-ui,sans-serif;letter-spacing:0.06em;cursor:pointer;user-select:none;text-transform:uppercase;touch-action:none;';
    const key = document.createElement('span'); key.textContent = 'V'; key.style.cssText = 'padding:1px 7px;border-radius:4px;background:#d9a43c;color:#12140f;font-weight:700;';
    const txt = document.createElement('span'); txt.id = 'drag-prompt-text';
    el.append(key, txt); document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleDrag(); });
    state.promptEl = el; state.promptTxt = txt;
  };
  const tickPrompt = (abs: number): void => {
    const el = state.promptEl; if (!el || !state.promptTxt) return;
    let what = '';
    if (g.playing && !g.ui.isModalOpen() && !g.driving && !g.cinematic && !g.collapsing && !g.search && g.data) {
      if (dragId) what = 'Release body';
      else { const rt = dragCandidate(abs); if (rt) what = `Drag body · ${rt.def.name}`; }
    }
    if (what !== state.promptWhat) {
      state.promptWhat = what; state.promptTxt.textContent = what;
      el.style.display = what ? 'flex' : 'none';
    }
  };

  // ── Frame tick, run right after the game update ─────────────────────────
  const tick = (dt: number): void => {
    if (state.promptEl === null) buildPrompt();
    fx.update(dt);
    const abs = ST.absMinute(g.state);
    tickPlayer(dt, abs);
    const cam = g.engine.camera.position;
    for (const rt of listFor()) {
      const n = npcState(rt.id); if (!n) continue;
      const a = animOf(rt); if (a) a.updateLod(cam.x, cam.z);
      tickNpc(rt, n, a, dt, abs);
    }
    tickDrag(dt, abs);
    scanT -= dt; if (scanT <= 0) { scanT = 0.7; noticeBodies(abs); }
    tickPrompt(abs);
  };

  // ── Input ───────────────────────────────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyV' || e.repeat) return;
    if (!g.playing || !g.ui || g.ui.isModalOpen()) return;
    e.preventDefault();
    toggleDrag();
  }, true);

  // ── Install the update hook, then load the clip pack ────────────────────
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); if (state.ready) tick(dt); };
  void loadAnimPack().then((pack) => { state.ready = !!pack; });

  // Debug handle for checks in the browser console.
  g.__combat = { state, bodies, fx, toggleDrag, endDrag, get dragId() { return dragId; }, get stance() { return playerStance; }, tick };
}
