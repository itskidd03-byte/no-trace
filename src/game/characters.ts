import type { Appearance } from './types';
import { createHumanoid, type HumanoidRig, type HumanoidStyle } from './humanoid';

// ── Character preset library ────────────────────────────────────────────────
// A catalogue of ready-made people for every part of the world: inmates, civilians,
// police, federal agents, tactical units, medical and legal staff, gang members and
// people living rough. Each preset is a full Appearance plus the outfit style that
// carries the role's modelled gear (duty belts, armour, helmets, robes and so on).

export interface CharacterPreset {
  id: string;
  label: string;
  group: 'inmate' | 'civilian' | 'police' | 'federal' | 'medical' | 'legal' | 'gang' | 'staff';
  appearance: Appearance;
  style: HumanoidStyle;
}

function look(a: Partial<Appearance> & Pick<Appearance, 'skin' | 'hairStyle'>): Appearance {
  return {
    skin: a.skin, hairStyle: a.hairStyle, hairColor: a.hairColor ?? 0x2b1d16,
    facialHair: a.facialHair ?? 'none', faceShape: a.faceShape ?? 'angular',
    build: a.build ?? 0.5, height: a.height ?? 1, glasses: a.glasses ?? false,
    accessory: a.accessory ?? 'none', tattoo: a.tattoo ?? false, scar: a.scar ?? false,
  };
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  // ── Inmates (8): body types, builds, hair, facial hair and skin tones ────
  { id: 'inmate_new_fish', label: 'New Fish', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 1, hairStyle: 'buzz', hairColor: 0x161616, facialHair: 'stubble', faceShape: 'round', build: 0.4, height: 0.97 }) },
  { id: 'inmate_yard_boss', label: 'Yard Boss', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 4, hairStyle: 'buzz', hairColor: 0x161616, faceShape: 'square', build: 0.98, height: 1.07, tattoo: true, scar: true }) },
  { id: 'inmate_lifer', label: 'Old Lifer', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0xcfcfcf, facialHair: 'beard', faceShape: 'long', build: 0.5, height: 0.95, glasses: true }) },
  { id: 'inmate_tattooed', label: 'Tattooed Vet', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 3, hairStyle: 'bald', hairColor: 0x161616, facialHair: 'goatee', faceShape: 'angular', build: 0.72, height: 1.02, tattoo: true }) },
  { id: 'inmate_tall', label: 'Tall Drifter', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0x2b1d16, facialHair: 'mustache', faceShape: 'long', build: 0.35, height: 1.08, scar: true }) },
  { id: 'inmate_heavy', label: 'Heavyweight', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 5, hairStyle: 'buzz', hairColor: 0x161616, faceShape: 'round', build: 1.0, height: 0.98, accessory: 'watch' }) },
  { id: 'inmate_kid', label: 'Young Punk', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 1, hairStyle: 'mohawk', hairColor: 0x9b3a2a, faceShape: 'angular', build: 0.3, height: 0.96, accessory: 'chain' }) },
  { id: 'inmate_quiet', label: 'Quiet Bookworm', group: 'inmate', style: 'inmate',
    appearance: look({ skin: 2, hairStyle: 'long', hairColor: 0x513423, facialHair: 'stubble', faceShape: 'round', build: 0.48, height: 0.94, glasses: true }) },

  // ── Civilians (10): casual, professional, homeless, business and street ──
  { id: 'civ_casual_m', label: 'Man in a Blue Jacket', group: 'civilian', style: 'casual',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0x2b1d16, facialHair: 'stubble', faceShape: 'round', build: 0.52, height: 1.0, accessory: 'watch' }) },
  { id: 'civ_casual_f', label: 'Woman in a Grey Coat', group: 'civilian', style: 'casual',
    appearance: look({ skin: 0, hairStyle: 'bun', hairColor: 0x513423, faceShape: 'round', build: 0.42, height: 0.96, glasses: true }) },
  { id: 'civ_street_a', label: 'Street Runner', group: 'civilian', style: 'street',
    appearance: look({ skin: 3, hairStyle: 'buzz', hairColor: 0x161616, facialHair: 'goatee', faceShape: 'angular', build: 0.58, height: 1.01, accessory: 'chain', tattoo: true }) },
  { id: 'civ_street_b', label: 'Girl with a Red Scarf', group: 'civilian', style: 'street',
    appearance: look({ skin: 1, hairStyle: 'long', hairColor: 0x161616, faceShape: 'round', build: 0.38, height: 0.95 }) },
  { id: 'civ_professional', label: 'Office Professional', group: 'civilian', style: 'clerk',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0x2b1d16, faceShape: 'square', build: 0.5, height: 1.0, glasses: true, accessory: 'watch' }) },
  { id: 'civ_business_f', label: 'Businesswoman', group: 'civilian', style: 'business',
    appearance: look({ skin: 4, hairStyle: 'bun', hairColor: 0x161616, faceShape: 'long', build: 0.44, height: 0.98 }) },
  { id: 'civ_business_m', label: 'Businessman', group: 'civilian', style: 'business',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0x513423, faceShape: 'square', build: 0.55, height: 1.02, accessory: 'watch' }) },
  { id: 'civ_coat', label: 'Man in a Long Coat', group: 'civilian', style: 'coat',
    appearance: look({ skin: 5, hairStyle: 'short', hairColor: 0x161616, facialHair: 'beard', faceShape: 'angular', build: 0.62, height: 1.04 }) },
  { id: 'civ_luxury', label: 'Person in a Good Suit', group: 'civilian', style: 'luxury',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0x161616, faceShape: 'long', build: 0.5, height: 1.01, accessory: 'watch' }) },
  { id: 'civ_worker', label: 'Worker in High-Vis', group: 'civilian', style: 'workwear',
    appearance: look({ skin: 3, hairStyle: 'buzz', hairColor: 0x161616, facialHair: 'stubble', faceShape: 'square', build: 0.66, height: 1.0 }) },

  // ── Police (4) ──────────────────────────────────────────────────────────
  { id: 'police_patrol', label: 'Patrol Officer', group: 'police', style: 'officer',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0x2b1d16, faceShape: 'square', build: 0.6, height: 1.01 }) },
  { id: 'police_sergeant', label: 'Police Sergeant', group: 'police', style: 'officer',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0xcfcfcf, facialHair: 'mustache', faceShape: 'round', build: 0.7, height: 1.03, glasses: true }) },
  { id: 'police_detective', label: 'Detective', group: 'police', style: 'officer',
    appearance: look({ skin: 4, hairStyle: 'buzz', hairColor: 0x161616, facialHair: 'goatee', faceShape: 'angular', build: 0.56, height: 1.0 }) },
  { id: 'police_traffic', label: 'Traffic Officer', group: 'police', style: 'officer',
    appearance: look({ skin: 1, hairStyle: 'bun', hairColor: 0x513423, faceShape: 'round', build: 0.44, height: 0.97 }) },

  // ── Federal (4): FBI and SWAT ───────────────────────────────────────────
  { id: 'fbi_suit', label: 'FBI Special Agent', group: 'federal', style: 'fbi',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0x2b1d16, faceShape: 'square', build: 0.55, height: 1.02, glasses: true }) },
  { id: 'fbi_suit_woman', label: 'FBI Agent (Suit)', group: 'federal', style: 'fbi',
    appearance: look({ skin: 3, hairStyle: 'bun', hairColor: 0x161616, faceShape: 'long', build: 0.42, height: 0.98 }) },
  { id: 'fbi_tactical', label: 'FBI Tactical Agent', group: 'federal', style: 'swat',
    appearance: look({ skin: 2, hairStyle: 'buzz', hairColor: 0x161616, faceShape: 'angular', build: 0.72, height: 1.04 }) },
  { id: 'swat_assaulter', label: 'SWAT Officer', group: 'federal', style: 'swat',
    appearance: look({ skin: 4, hairStyle: 'bald', hairColor: 0x161616, faceShape: 'square', build: 0.8, height: 1.05 }) },

  // ── Prison staff / corrections (3) ──────────────────────────────────────
  { id: 'guard_night', label: 'Night Guard', group: 'staff', style: 'corrections',
    appearance: look({ skin: 2, hairStyle: 'buzz', hairColor: 0x2b1d16, facialHair: 'stubble', faceShape: 'square', build: 0.66, height: 1.02 }) },
  { id: 'guard_senior', label: 'Senior Corrections Officer', group: 'staff', style: 'corrections',
    appearance: look({ skin: 5, hairStyle: 'bald', hairColor: 0x161616, facialHair: 'beard', faceShape: 'round', build: 0.74, height: 1.03 }) },
  { id: 'guard_tower', label: 'Tower Guard', group: 'staff', style: 'corrections',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0x8a5a33, faceShape: 'long', build: 0.58, height: 1.01, glasses: true }) },

  // ── Medical (3) ─────────────────────────────────────────────────────────
  { id: 'staff_doctor', label: 'Prison Doctor', group: 'medical', style: 'doctor',
    appearance: look({ skin: 3, hairStyle: 'short', hairColor: 0x161616, faceShape: 'long', build: 0.5, height: 1.01, glasses: true }) },
  { id: 'staff_nurse', label: 'Nurse', group: 'medical', style: 'nurse',
    appearance: look({ skin: 1, hairStyle: 'bun', hairColor: 0x513423, faceShape: 'round', build: 0.42, height: 0.97 }) },
  { id: 'staff_paramedic', label: 'Paramedic', group: 'medical', style: 'paramedic',
    appearance: look({ skin: 4, hairStyle: 'short', hairColor: 0x161616, facialHair: 'stubble', faceShape: 'square', build: 0.58, height: 1.0 }) },

  // ── Legal (2) ───────────────────────────────────────────────────────────
  { id: 'legal_lawyer', label: 'Defence Lawyer', group: 'legal', style: 'lawyer',
    appearance: look({ skin: 0, hairStyle: 'short', hairColor: 0x513423, faceShape: 'angular', build: 0.52, height: 1.01, glasses: true, accessory: 'watch' }) },
  { id: 'legal_judge', label: 'Judge', group: 'legal', style: 'judge',
    appearance: look({ skin: 2, hairStyle: 'short', hairColor: 0xcfcfcf, faceShape: 'long', build: 0.6, height: 1.02, glasses: true }) },

  // ── Gang members (2) and people living rough (1) ────────────────────────
  { id: 'gang_leader', label: 'Gang Leader', group: 'gang', style: 'gang',
    appearance: look({ skin: 4, hairStyle: 'buzz', hairColor: 0x161616, facialHair: 'goatee', faceShape: 'square', build: 0.68, height: 1.04, tattoo: true, accessory: 'chain' }) },
  { id: 'gang_runner', label: 'Gang Runner', group: 'gang', style: 'gang',
    appearance: look({ skin: 1, hairStyle: 'short', hairColor: 0x2b1d16, faceShape: 'angular', build: 0.46, height: 0.98, tattoo: true }) },
  { id: 'homeless_man', label: 'Man Living Rough', group: 'civilian', style: 'homeless',
    appearance: look({ skin: 0, hairStyle: 'long', hairColor: 0x8a5a33, facialHair: 'beard', faceShape: 'long', build: 0.44, height: 0.97, scar: true }) },
];

const BY_ID: Record<string, CharacterPreset> = Object.fromEntries(CHARACTER_PRESETS.map((p) => [p.id, p]));

export function presetById(id: string): CharacterPreset | undefined { return BY_ID[id]; }

/** Build a rig from a preset. Unknown ids fall back to the first preset. */
export function createPresetRig(id: string, seed = 0): HumanoidRig {
  const p = BY_ID[id] ?? CHARACTER_PRESETS[0];
  return createHumanoid(p.appearance, p.style, seed);
}

/** All presets in a group, in catalogue order. */
export function presetsByGroup(group: CharacterPreset['group']): CharacterPreset[] {
  return CHARACTER_PRESETS.filter((p) => p.group === group);
}
