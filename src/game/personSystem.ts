// New person system for WICKED and The Long Life papers.
// A full identity (wicked cheat or the Long Life package) is a separate person: its own face and
// its own record (heat, investigation, wanted, cases, arrests, convictions). Old posters show the
// old person and do not match the new face. See personPrints.ts for print matching at arrest/booking.
import { pushLog } from './state';
import { applyFaceRig, makeFace } from './personFace';
import { installPersonPrints } from './personPrints';

export const FULL_PKGS = ['wicked', 'long_life'];
export const REC_KEYS = ['heat', 'investigation', 'wanted', 'crimes', 'lastCrimeAt', 'arrests', 'convictions', 'lawyer'];
export const REC_DEF: any = { heat: 0, investigation: 0, wanted: false, crimes: [], lastCrimeAt: 0, arrests: 0, convictions: 0, lawyer: false };
export const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);
const rng = (seed: string): () => number => {
  let h = 2166136261 >>> 0; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

export function installPersonSystem(game: any): void {
  const g = game as any;
  if (!g || !g.state || g.__personSystemInstalled) return;
  g.__personSystemInstalled = true;

  const snap = (s: any): any => { const r: any = {}; for (const k of REC_KEYS) r[k] = clone(s.records[k] ?? REC_DEF[k]); return r; };
  const loadRec = (s: any, r: any): void => { for (const k of REC_KEYS) s.records[k] = clone(r && r[k] !== undefined ? r[k] : REC_DEF[k]); };
  const ensure = (): any => {
    const s = g.state; const f = s.flags;
    let ps = f.persons;
    if (!ps || !ps.people || !ps.people[ps.cur]) {
      const name = `${s.player.intakeFirst ?? ''} ${s.player.intakeLast ?? ''}`.trim() || 'Original record';
      const p0 = { id: 'p0', key: 'original', kind: 'original', name, appearance: clone(s.player.appearance), faceSeed: 3, record: snap(s), day: s.time?.day ?? 1, linked: [] };
      ps = { cur: 'p0', next: 1, people: { p0 }, prints: { onFile: false, day: 0 } };
      f.persons = ps;
    }
    return ps;
  };

  let state = g.state; let rung: any = null; let rungStyle = '';
  const activate = (p: any): void => {
    const s = g.state; const ps = ensure(); const prev = ps.people[ps.cur];
    if (prev && prev.id !== p.id) prev.record = snap(s);
    ps.cur = p.id; loadRec(s, p.record);
    Object.assign(s.player.appearance, clone(p.appearance));
    s.expansion.identityNet.complete = p.kind === 'full';
    try { applyFaceRig(g, p.faceSeed); } catch (e) { console.warn('person face', e); }
    rung = g.playerRig; rungStyle = rung?.style ?? '';
    g.lastCrimeSeen = s.records.crimes[0]?.id ?? '';
  };

  const tick = (): void => {
    const s = g.state; if (!s?.identity) return;
    const ps = ensure();
    if (state !== s) {
      state = s; rung = null; const p = ps.people[ps.cur];
      if (p && p.kind === 'full') { try { applyFaceRig(g, p.faceSeed); rung = g.playerRig; rungStyle = rung?.style ?? ''; } catch { /* rig may not be ready */ } }
    }
    const idn = s.identity; const pkg = s.expansion.identityNet?.boughtPackage ?? '';
    const cur = ps.people[ps.cur];
    if (!idn.active || !FULL_PKGS.includes(pkg)) return;
    const key = pkg + ':' + idn.firstName + ' ' + idn.lastName;
    if (cur.kind === 'full' && cur.key === key) {
      // Keep the face after an outfit change or a rig rebuild.
      if (g.playerRig && (g.playerRig !== rung || (g.playerRig.style ?? '') !== rungStyle)) {
        try { applyFaceRig(g, cur.faceSeed); rung = g.playerRig; rungStyle = rung?.style ?? ''; } catch { /* ignore */ }
      }
      return;
    }
    let p: any = Object.values(ps.people).find((x: any) => x.kind === 'full' && x.key === key);
    const fresh = !p;
    if (!p) {
      const id = 'p' + ps.next++;
      let fs = 4 + 7 * (ps.next - 2); while (fs % 3 === 0 || fs % 5 === 3) fs++;
      const r = rng(`${s.seed}:person:${id}:${key}`);
      p = { id, key, kind: 'full', name: key.slice(pkg.length + 1), appearance: makeFace(s.player.appearance, r), faceSeed: fs, record: clone(REC_DEF), day: s.time.day, linked: [] };
      ps.people[id] = p;
    }
    ps.people[ps.cur].record = snap(s);
    activate(p);
    if (fresh) {
      pushLog(s, `A new person: ${p.name}. New face, clean record. Old posters show ${ps.people.p0.name}.`, 'good');
      try { g.ui.toast(`New person: ${p.name}. Old posters do not match your face.`, 'good'); } catch { /* toast is only feedback */ }
    } else {
      pushLog(s, `Living as ${p.name} again. This name keeps its own record.`, 'info');
    }
    try { g.saveAuto?.(); } catch { /* ignore */ }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); try { tick(); } catch (e) { console.warn('person system', e); } };
  g.__personSystem = { ensure, activate, tick, get persons() { return g.state.flags.persons; } };
  installPersonPrints(g);
}
