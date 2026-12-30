// Fingerprints and poster matching for the new person system (personSystem.ts).
// Prints are taken only at an arrest (openCourt) or at prison booking (sendBackToPrison). Those
// prints match the new person to every older record on file, and the old cases and warrants
// apply again. While the new person is active, the old wanted poster does not match the new face.
import { pushLog } from './state';

const REC_KEYS = ['heat', 'investigation', 'wanted', 'crimes', 'lastCrimeAt', 'arrests', 'convictions', 'lawyer'];
const REC_DEF: any = { heat: 0, investigation: 0, wanted: false, crimes: [], lastCrimeAt: 0, arrests: 0, convictions: 0, lawyer: false };
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);

export function installPersonPrints(game: any): void {
  const g = game as any;
  if (!g || g.__personPrintsInstalled) return;
  g.__personPrintsInstalled = true;
  const ensure = (): any => g.__personSystem.ensure();
  const snap = (s: any): any => { const r: any = {}; for (const k of REC_KEYS) r[k] = clone(s.records[k] ?? REC_DEF[k]); return r; };
  const loadRec = (s: any, r: any): void => { for (const k of REC_KEYS) s.records[k] = clone(r && r[k] !== undefined ? r[k] : REC_DEF[k]); };

  /** Prints taken at arrest or booking: join the new person to older records that carry heat, cases or warrants. */
  const takePrints = (where: string): void => {
    const s = g.state; const ps = ensure(); const cur = ps.people[ps.cur]; if (!cur) return;
    ps.prints.onFile = true; ps.prints.day = s.time.day;
    if (cur.kind !== 'full') return;
    cur.record = snap(s);
    const merged: string[] = [];
    for (const p of Object.values(ps.people) as any[]) {
      if (p.id === cur.id || p.linkedTo) continue;
      const r = p.record || {};
      const touched = (r.crimes && r.crimes.length) || r.wanted || (r.heat ?? 0) > 0 || (r.investigation ?? 0) > 0 || r.arrests || r.convictions;
      if (!touched) continue;
      merged.push(p.name);
      cur.record.crimes = [...(cur.record.crimes || []), ...(r.crimes || [])].slice(0, 40);
      cur.record.heat = Math.min(100, Math.max(cur.record.heat || 0, r.heat || 0));
      cur.record.investigation = Math.min(100, Math.max(cur.record.investigation || 0, r.investigation || 0));
      cur.record.wanted = !!(cur.record.wanted || r.wanted);
      cur.record.lastCrimeAt = Math.max(cur.record.lastCrimeAt || 0, r.lastCrimeAt || 0);
      cur.record.arrests = (cur.record.arrests || 0) + (r.arrests || 0);
      cur.record.convictions = (cur.record.convictions || 0) + (r.convictions || 0);
      p.record = clone(REC_DEF); p.linkedTo = cur.id;
    }
    if (!merged.length) return;
    cur.linked = Array.from(new Set([...(cur.linked || []), ...merged]));
    loadRec(s, cur.record);
    g.lastCrimeSeen = s.records.crimes[0]?.id ?? '';
    pushLog(s, `Fingerprints taken at ${where}. They match ${merged.join(', ')}: ${cur.name} is the same person. Old cases and warrants apply again.`, 'bad');
    try { g.ui.toast(`Fingerprint match: ${cur.name} is the record of ${merged[0]}.`, 'bad'); } catch { /* ignore */ }
  };

  // Poster recognition: a new person's face never matches the old wanted poster.
  const origCtx = typeof g.crimeCtx === 'function' ? g.crimeCtx.bind(g) : null;
  if (origCtx) {
    g.crimeCtx = (): any => {
      const c = origCtx(); const ps = ensure(); const cur = ps.people[ps.cur];
      if (cur && cur.kind === 'full') c.identityRisk = -0.8; // the disguise factor goes to 0: no poster recognition
      return c;
    };
  }
  // Prints are taken at arrest (court) and at booking (prison intake).
  const origCourt = typeof g.openCourt === 'function' ? g.openCourt.bind(g) : null;
  if (origCourt) g.openCourt = (narrative: string): void => { takePrints('arrest'); origCourt(narrative); };
  const origSend = typeof g.sendBackToPrison === 'function' ? g.sendBackToPrison.bind(g) : null;
  if (origSend) g.sendBackToPrison = (sentence: number, note: string): Promise<void> => { takePrints('booking'); return origSend(sentence, note); };

  g.__personPrints = { takePrints };
}
