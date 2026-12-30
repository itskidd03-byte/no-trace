// Hidden code "wicked": one command that dresses the player in a tailored suit, puts guns in the bag,
// puts a law degree and every other certificate on file, opens every job in the city, and gives a brand
// new back-dated identity. Used by cheatCodes.ts (tablet in prison and computer at home).
import * as DATA from './data';
import { WEAPON_DEFS, AMMO_PACK } from './weapons';
import { pushLog } from './state';

const GUNS = ['pistol', 'revolver', 'shotgun', 'smg', 'rifle'];
const OFFICE_JOBS: Record<string, { title: string; wage: number }> = {
  atrium_offices: { title: 'Office Assistant', wage: 88 },
  meridian_workspace: { title: 'Administrative Clerk', wage: 82 },
  crosstown_services: { title: 'Claims Clerk', wage: 76 },
  lumen_ent: { title: 'Box Office Assistant', wage: 74 },
  palmer_strip: { title: 'Receptionist', wage: 70 },
};
const DEFAULT_OFFICE = { title: 'Office Clerk', wage: 72 };
const CERTS = ['Law degree (JD)', 'Bar admission', 'Medical certificate', 'Trade certificate', 'Hospitality certificate', 'Business certificate', 'Driving licence', 'Tax clearance', 'Clean police record', 'Bank reference'];
const FIRST = ['Adrian', 'Julian', 'Marcus', 'Elliot', 'Dorian', 'Vincent', 'Nathaniel', 'Graham', 'Lucian', 'Spencer', 'Miriam', 'Evelyn', 'Clara', 'Rosalind', 'Vivian', 'Irene', 'Lydia', 'Celeste'];
const LAST = ['Wexford', 'Ashcroft', 'Halstead', 'Marlowe', 'Kensington', 'Fairbanks', 'Whitlock', 'Sinclair', 'Redford', 'Beaumont', 'Hargrove', 'Langley', 'Pendleton', 'Carrington', 'Sterling', 'Thornbury'];
const TOWNS = ['Benton Ridge', 'Cedar Falls', 'Millbrook', 'Harrow County', 'Glenhaven', 'Ashford', 'Rockport', 'Lakeview', 'Fairmont', 'Redcliff', 'Westmere', 'Coldbrook'];

const pick = <T,>(list: T[], n: number): T => list[((n % list.length) + list.length) % list.length];
const hash = (text: string): number => {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
};

/** Run the WICKED cheat and return the feedback text. */
export function applyWicked(g: any): string {
  const s = g.state; const p = s.player; const day = s.time.day;
  const f = s.flags; const n = typeof f.wickedCount === 'number' ? f.wickedCount : 0; f.wickedCount = n + 1;

  // 1. An expensive suit: tailored black wool with gold accents (the Luxury Attire outfit).
  p.outfit = 'luxury';
  try { g.playerRig?.setOutfit?.('luxury'); } catch { /* rig may not be ready in the first frames */ }

  // 2. Guns and rounds in the bag.
  let newGuns = 0;
  for (const id of GUNS) {
    const def = (WEAPON_DEFS as any)[id]; if (!def) continue;
    if (!p.weapons.some((w: any) => w.id === id)) { p.weapons.push({ id, durability: def.maxDurability }); newGuns++; }
  }
  const rounds = AMMO_PACK * 30;
  p.ammo = (p.ammo ?? 0) + rounds;
  if (!p.equippedWeapon) { try { g.equipWeapon('pistol'); } catch { /* the guns are in the bag either way */ } }

  // 3. Law degree and every other certificate: top of the law track, and every job in the city is open.
  const career = s.expansion.career;
  career.track = 'law'; career.rank = 5; career.xp = 1700; career.shifts = Math.max(career.shifts ?? 0, 24);
  const jobs: string[] = [];
  const addJob = (placeId: string, title: string, wage: number): void => {
    if (!placeId || s.jobs[placeId]) return;
    s.jobs[placeId] = { placeId, title, wage, shiftHours: 4, startedDay: day };
    jobs.push(title);
  };
  for (const def of DATA.NPCS as any[]) if (def.canEmploy) addJob(def.canEmploy.placeId, def.canEmploy.title, def.canEmploy.wage);
  for (const b of DATA.CITY_BUILDINGS as any[]) if (b.businessLot && b.kind === 'office') { const j = OFFICE_JOBS[b.id] ?? DEFAULT_OFFICE; addJob(b.id, j.title, j.wage); }
  f.wickedCerts = [...CERTS];

  // 4. A brand new back-dated identity: the whole life exists on paper, years before today.
  const id = s.identity;
  const oldName = id.firstName ? `${id.firstName} ${id.lastName}` : 'No name claimed';
  const r = hash(`${s.seed}:wicked:${n}:${day}`);
  const first = pick(FIRST, r), last = pick(LAST, Math.floor(r / 97));
  const year = 1979 + (Math.floor(r / 7919) % 9), month = 1 + (Math.floor(r / 104729) % 12), dd = 1 + (Math.floor(r / 1299709) % 27);
  const town = pick(TOWNS, Math.floor(r / 15485863));
  const dob = `${year}-${String(month).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const barYear = year + 26;
  id.active = true; id.firstName = first; id.lastName = last; id.dob = dob; id.hometown = town;
  id.occupation = 'Attorney at law'; id.consistency = 100;
  id.backstory = `Born in ${town} in ${year}. State university, then law school on a scholarship; admitted to the bar in ${barYear}. `
    + `Clean credit, a house bought in ${barYear + 4}, and ten years of steady work as counsel. No court record. No prison file. `
    + `The paper goes back decades and nobody in Alder City has a reason to question it.`;
  id.claimsHistory = [{ field: 'Identity', oldValue: oldName, newValue: `${first} ${last}`, day }, ...(id.claimsHistory ?? [])].slice(0, 30);
  const net = s.expansion.identityNet;
  if (net) {
    net.complete = true; net.risk = 0.01; net.boughtPackage = 'wicked';
    const hist = [
      `${year} — Born in ${town}. County birth record on file.`,
      `${year + 6} — First school record. Vaccination card and a class photograph.`,
      `${year + 18} — Finished high school. Yearbook and a local paper list the name.`,
      `${year + 22} — State university, then law school on a scholarship.`,
      `${barYear} — Admitted to the bar.`,
      `${barYear + 4} — Bought a house two districts away from Alder City center.`,
      `Day ${day} — The Long Life, backdated and clean. Nobody questions the name.`,
    ];
    net.history = [...(net.history ?? []), ...hist].slice(-40);
  }
  const mh = s.expansion.manhunt; if (mh) { mh.identityLink = 0; }

  pushLog(s, `Cheat WICKED: tailored suit, guns, law degree and certificates, every job open, and a new name: ${first} ${last}.`, 'good');
  const jobText = jobs.length ? `Every job in the city is open to you (${jobs.length} new: ${jobs.slice(0, 3).join(', ')}${jobs.length > 3 ? ', and more' : ''}).` : 'Every job in the city is open to you.';
  const gunText = newGuns > 0 ? `${newGuns} new guns and ${rounds} rounds are in your bag.` : `Your guns are in your bag, with ${rounds} more rounds.`;
  return `Cheat WICKED. You wear a tailored black suit. ${gunText} `
    + `Your law degree and certificates are on file: law firm licence open, and ${jobText.charAt(0).toLowerCase() + jobText.slice(1)} `
    + `You are now ${first} ${last}, ${id.occupation}, born ${dob} in ${town}. The paper goes back decades and it is clean.`;
}
