import { ap } from './data';
import { rngFrom } from './systems';
import type { Appearance, IdentityFields, IdentityNetState, IdentityVendorState } from './types';

// ── Hidden identity network ─────────────────────────────────────────────
// Five people in Alder City who sell papers. Four sell limited packages with different gaps;
// the fifth sells one complete identity with a backdated, simulated life history.
// Everything here is a fictional game abstraction.

export interface IdentityVendorDef {
  index: number;
  npcId: string;
  name: string;
  role: string;
  door: string;
  spot: [number, number];
  outfit: 'casual' | 'street' | 'business' | 'coat' | 'luxury' | 'workwear';
  appearance: Appearance;
  gender: 'm' | 'f';
}

export interface IdentityPackageDef {
  id: string;
  vendorIndex: number;
  name: string;
  tier: 'limited' | 'complete';
  price: number;
  summary: string;
  restrictions: string;
  risk: number;
  consistency: number;
  fields: IdentityFields;
  history: string[];
}

/** Open places in the city where a vendor may stand (shuffled per seed). */
export const SPOT_CANDIDATES: [number, number][] = [
  [146, -26], [261.5, 78], [72, 12], [198, 92], [276, 100],
  [328, 92], [150, -12], [340, 8], [250, 40], [355, -30],
];

export const VENDOR_DEFS: IdentityVendorDef[] = [
  {
    index: 0, npcId: 'fixer_0', name: 'Marlow Finch', role: 'Former records clerk', gender: 'f', outfit: 'coat',
    door: 'A tired woman with a card index on the counter and a good coat over the back of the chair.',
    spot: [0, 0], appearance: ap(1, 'bun', 0x513423, 'none', 'round', 0.4, 0.97, true, 'watch', false, false),
  },
  {
    index: 1, npcId: 'fixer_1', name: 'Curtis Pyle', role: 'Retired printer', gender: 'm', outfit: 'workwear',
    door: 'An old man with ink under his nails and a shop that never opens on time.',
    spot: [0, 0], appearance: ap(0, 'short', 0x9b3a2a, 'mustache', 'square', 0.65, 0.96, false, 'none', false, false),
  },
  {
    index: 2, npcId: 'fixer_2', name: 'Renata Solis', role: 'Notary office runaway', gender: 'f', outfit: 'business',
    door: 'A woman who watches the café door for a full minute before she looks at you.',
    spot: [0, 0], appearance: ap(3, 'long', 0x161616, 'none', 'angular', 0.4, 1.0, false, 'none', true, false),
  },
  {
    index: 3, npcId: 'fixer_3', name: 'Ezra Quill', role: 'Papers broker', gender: 'm', outfit: 'street',
    door: 'A man in a good coat who talks about the weather until the street is empty.',
    spot: [0, 0], appearance: ap(2, 'buzz', 0x161616, 'goatee', 'long', 0.5, 1.02, true, 'chain', true, false),
  },
  {
    index: 4, npcId: 'fixer_4', name: 'Dorian Hale', role: 'The man who was never born', gender: 'm', outfit: 'casual',
    door: 'A quiet man in a plain room. He asks for nothing until he decides you are serious.',
    spot: [0, 0], appearance: ap(4, 'bald', 0xcfcfcf, 'stubble', 'round', 0.45, 0.99, true, 'none', false, true),
  },
];

export const IDENTITY_PACKAGES: IdentityPackageDef[] = [
  {
    id: 'work_name', vendorIndex: 0, name: 'Work Name', tier: 'limited', price: 900, risk: 0.42, consistency: 48,
    summary: 'A name that gets you through a job interview and a time sheet.',
    restrictions: 'Work record only. No birth record — any federal check sees a gap.',
    fields: {
      firstName: 'Dana', lastName: 'Mercer', dob: '1991-04-17', hometown: 'Cedar Falls', occupation: 'Warehouse clerk',
      backstory: 'Picked up steady work after drifting through a few river towns. Keeps to a small circle and pays rent on time.',
    },
    history: ['A work history at a supply depot that never checks references.'],
  },
  {
    id: 'regional_papers', vendorIndex: 1, name: 'Regional Papers', tier: 'limited', price: 1600, risk: 0.26, consistency: 68,
    summary: 'A driver record, a county address, and enough paper for daily life.',
    restrictions: 'Regional papers only. Valid inside the state; banks and federal systems reject it.',
    fields: {
      firstName: 'Arden', lastName: 'Lockhart', dob: '1986-11-02', hometown: 'Millbrook', occupation: 'Delivery driver',
      backstory: 'Spent years on the road hauling freight between county depots. Knows every back road and few people.',
    },
    history: ['A state driving record and a county address, both old enough to look ordinary.'],
  },
  {
    id: 'quiet_county', vendorIndex: 2, name: 'Quiet County', tier: 'limited', price: 2400, risk: 0.33, consistency: 60,
    summary: 'A name borrowed from a county that closed its records office years ago.',
    restrictions: 'Built on a quiet name from a closed county. A records search can surface a mismatch.',
    fields: {
      firstName: 'Lena', lastName: 'Ashby', dob: '1994-06-23', hometown: 'Harrow County', occupation: 'Bookkeeper',
      backstory: 'Grew up in a shrinking county and learned to keep other people\'s books. Quiet, careful, and slow to trust.',
    },
    history: ['A closed county file that was never merged into the state index.'],
  },
  {
    id: 'short_trail', vendorIndex: 3, name: 'Short Trail', tier: 'limited', price: 3400, risk: 0.2, consistency: 74,
    summary: 'A clean name with a short, believable paper trail.',
    restrictions: 'Clean name with a short paper trail. Employers accept it; police checks are a coin toss.',
    fields: {
      firstName: 'Elliot', lastName: 'Vance', dob: '1989-02-09', hometown: 'Alder City', occupation: 'Sales representative',
      backstory: 'Worked a string of sales desks across the city. Never in one place long enough to make enemies.',
    },
    history: ['Rental history and a banking reference covering two years.'],
  },
  {
    id: 'long_life', vendorIndex: 4, name: 'The Long Life', tier: 'complete', price: 12000, risk: 0.05, consistency: 96,
    summary: 'A whole backdated life: birth, school, work, home, credit, and people who remember the name.',
    restrictions: 'None. A backdated life that exists in every record the city checks.',
    fields: {
      firstName: 'Adrian', lastName: 'Wexford', dob: '1983-09-14', hometown: 'Benton Ridge', occupation: 'Regional sales manager',
      backstory: 'Raised two states away, moved to the Alder City metro in his twenties, and built a quiet, ordinary career. No court record. No prison file. A name that every office greets without a blink.',
    },
    history: [
      '1983 — Born in Benton Ridge, a river town two states away. County birth record on file.',
      '2001 — Finished high school. Yearbook and a local paper list the name.',
      '2002–2006 — Apprenticed at a hardware wholesaler. Payroll and tax records follow the name.',
      '2007 — Moved to the Alder City metro for a warehouse supervisor post.',
      '2008–2014 — Rented two apartments in West End under the same name. Old landlords have passed on.',
      '2012 — Married in a civil ceremony. The county registry keeps the certificate.',
      '2015 — Registered a small delivery business. It filed cleanly and closed cleanly.',
      '2016–2023 — Regional sales manager. Yearly reviews and a company phone sit in the file.',
      '2019 — Bought a modest house in Harbor Hill. The mortgage closed in 2021.',
      '2022 — A dental clinic and a public library card fill the quiet years.',
      '2024 — Clean credit report, two references, and a name nobody questions.',
      'No court record. No prison file. No photograph anywhere the police look.',
    ],
  },
];

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out;
}

export function initIdentityNet(seed: number): IdentityNetState {
  const rnd = rngFrom(`identity-net:${seed}`);
  const spots = shuffle(SPOT_CANDIDATES, rnd);
  const vendors: IdentityVendorState[] = VENDOR_DEFS.map((v) => ({
    index: v.index, npcId: v.npcId, name: v.name, role: v.role, door: v.door,
    spot: [spots[v.index][0], spots[v.index][1]], found: false, bought: false,
  }));
  return { vendors, boughtPackage: '', complete: false, risk: 0, history: [] };
}

export function packageFor(vendorIndex: number): IdentityPackageDef {
  return IDENTITY_PACKAGES[vendorIndex] ?? IDENTITY_PACKAGES[0];
}

export function discoverVendor(net: IdentityNetState, index: number): boolean {
  const v = net.vendors.find((x) => x.index === index);
  if (!v || v.found) return false;
  v.found = true;
  return true;
}

export interface BuyResult {
  ok: boolean;
  message: string;
  pkg?: IdentityPackageDef;
  fields?: IdentityFields;
  consistency?: number;
  risk?: number;
  history?: string[];
  complete?: boolean;
  price?: number;
}

export function buyPackage(net: IdentityNetState, vendorIndex: number, wallet: { cash: number; bank: number }, day: number): BuyResult {
  const vendor = net.vendors.find((v) => v.index === vendorIndex);
  const pkg = IDENTITY_PACKAGES.find((p) => p.vendorIndex === vendorIndex);
  if (!vendor || !pkg) return { ok: false, message: 'Nobody there sells papers.' };
  if (!vendor.found) return { ok: false, message: 'You have not found that person.' };
  if (vendor.bought) return { ok: false, message: 'This seller has already gone quiet.' };
  if (wallet.cash + wallet.bank < pkg.price) return { ok: false, message: 'Not enough money.' };
  const hadEarlier = net.boughtPackage !== '' && net.boughtPackage !== pkg.id;
  for (const v of net.vendors) v.bought = false;
  vendor.bought = true;
  net.boughtPackage = pkg.id;
  net.complete = pkg.tier === 'complete';
  net.risk = pkg.risk;
  const history = [...pkg.history];
  if (hadEarlier) history.push(`Earlier papers abandoned on day ${day}.`);
  history.push(`Bought on day ${day}.`);
  net.history = history;
  return {
    ok: true, message: `You walk out as ${pkg.fields.firstName} ${pkg.fields.lastName}.`, pkg,
    fields: { ...pkg.fields }, consistency: pkg.consistency, risk: pkg.risk,
    history: [...net.history], complete: pkg.tier === 'complete', price: pkg.price,
  };
}

export function vendorState(net: IdentityNetState, index: number): IdentityVendorState | null {
  return net.vendors.find((v) => v.index === index) ?? null;
}

export function netSummary(net: IdentityNetState): { found: number; total: number; complete: boolean; activePackage: string; risk: number; history: string[] } {
  return {
    found: net.vendors.filter((v) => v.found).length,
    total: net.vendors.length,
    complete: net.complete,
    activePackage: net.boughtPackage,
    risk: net.risk,
    history: [...net.history],
  };
}
