import type { AbilityScore, DamageType } from '../sim/types.ts';
import type { ProficiencyId } from './items.ts';
import type { SkillId } from './skills.ts';

export type RaceId =
  | 'human'
  | 'hill_dwarf'
  | 'mountain_dwarf'
  | 'wood_elf'
  | 'high_elf'
  | 'drow'
  | 'halfling'
  | 'half_orc'
  | 'tiefling'
  | 'dragonborn'
  | 'half_elf'
  | 'gnome'
  | 'goliath'
  | 'aasimar'
  | 'tabaxi'
  | 'warforged';

export interface RaceDef {
  id: RaceId;
  name: string;
  speedFt: number;
  statBonuses: Partial<Record<AbilityScore, number>>;
  bonusHpPerLevel: number;
  bonusAc?: number;
  bonusSave?: number;
  bonusInit?: number;
  bonusProfs: ProficiencyId[];
  bonusSkills?: SkillId[];
  resistances?: DamageType[];
  racialCantripId?: string;
  relentlessEndurance?: boolean;
  summary: string;
}

export const RACES: Record<RaceId, RaceDef> = {
  human: {
    id: 'human',
    name: 'Human',
    speedFt: 30,
    statBonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    summary: '+1 to all Ability Scores.',
  },
  hill_dwarf: {
    id: 'hill_dwarf',
    name: 'Hill Dwarf',
    speedFt: 25,
    statBonuses: { con: 2, wis: 1 },
    bonusHpPerLevel: 1,
    bonusProfs: [],
    resistances: ['poison'],
    summary: '+2 CON, +1 WIS, +1 Max HP/level, Poison Resistance.',
  },
  mountain_dwarf: {
    id: 'mountain_dwarf',
    name: 'Mountain Dwarf',
    speedFt: 25,
    statBonuses: { str: 2, con: 2 },
    bonusHpPerLevel: 0,
    bonusProfs: ['medium_armor'],
    resistances: ['poison'],
    summary: '+2 STR, +2 CON, Medium Armor proficiency, Poison Resistance.',
  },
  wood_elf: {
    id: 'wood_elf',
    name: 'Wood Elf',
    speedFt: 35,
    statBonuses: { dex: 2, wis: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    bonusSkills: ['perception'],
    summary: '+2 DEX, +1 WIS, 35 ft speed, Perception proficiency.',
  },
  high_elf: {
    id: 'high_elf',
    name: 'High Elf',
    speedFt: 30,
    statBonuses: { dex: 2, int: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    bonusSkills: ['perception'],
    racialCantripId: 'fire_bolt',
    summary: '+2 DEX, +1 INT, Perception proficiency, Racial Cantrip: Fire Bolt.',
  },
  drow: {
    id: 'drow',
    name: 'Drow',
    speedFt: 30,
    statBonuses: { dex: 2, cha: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    bonusSkills: ['perception', 'stealth'],
    racialCantripId: 'chill_touch',
    summary: '+2 DEX, +1 CHA, Perception & Stealth proficiencies, Dark Magic cantrip.',
  },
  halfling: {
    id: 'halfling',
    name: 'Lightfoot Halfling',
    speedFt: 25,
    statBonuses: { dex: 2, cha: 1 },
    bonusHpPerLevel: 0,
    bonusSave: 1,
    bonusProfs: [],
    summary: '+2 DEX, +1 CHA, Brave (+1 Saving Throws).',
  },
  half_orc: {
    id: 'half_orc',
    name: 'Half-Orc',
    speedFt: 30,
    statBonuses: { str: 2, con: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: ['martial_weapons'],
    bonusSkills: ['intimidation'],
    relentlessEndurance: true,
    summary: '+2 STR, +1 CON, Martial Weapons, Intimidation & Relentless Endurance (survive lethal blow at 1 HP 1/fight).',
  },
  tiefling: {
    id: 'tiefling',
    name: 'Tiefling',
    speedFt: 30,
    statBonuses: { cha: 2, int: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    resistances: ['fire'],
    racialCantripId: 'fire_bolt',
    summary: '+2 CHA, +1 INT, Fire Resistance, Infernal Fire Bolt.',
  },
  dragonborn: {
    id: 'dragonborn',
    name: 'Dragonborn',
    speedFt: 30,
    statBonuses: { str: 2, cha: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    resistances: ['fire'],
    summary: '+2 STR, +1 CHA, Draconic Fire Resistance & Breath Weapon burst on opening strike.',
  },
  half_elf: {
    id: 'half_elf',
    name: 'Half-Elf',
    speedFt: 30,
    statBonuses: { cha: 2, dex: 1, con: 1 },
    bonusHpPerLevel: 0,
    bonusSave: 1,
    bonusProfs: [],
    bonusSkills: ['persuasion', 'insight'],
    summary: '+2 CHA, +1 DEX, +1 CON, Fey Ancestry (+1 Saves), Persuasion & Insight.',
  },
  gnome: {
    id: 'gnome',
    name: 'Rock Gnome',
    speedFt: 25,
    statBonuses: { int: 2, con: 1 },
    bonusHpPerLevel: 0,
    bonusSave: 2,
    bonusProfs: [],
    bonusSkills: ['history'],
    summary: '+2 INT, +1 CON, Gnome Cunning (+2 Saving Throws), History proficiency.',
  },
  goliath: {
    id: 'goliath',
    name: 'Goliath',
    speedFt: 30,
    statBonuses: { str: 2, con: 1 },
    bonusHpPerLevel: 1,
    bonusProfs: [],
    bonusSkills: ['athletics'],
    resistances: ['cold'],
    summary: '+2 STR, +1 CON, +1 HP/lvl (Stone\'s Endurance), Cold Resistance, Athletics.',
  },
  aasimar: {
    id: 'aasimar',
    name: 'Aasimar',
    speedFt: 30,
    statBonuses: { cha: 2, wis: 1 },
    bonusHpPerLevel: 0,
    bonusProfs: [],
    resistances: ['radiant', 'necrotic'],
    racialCantripId: 'sacred_flame',
    summary: '+2 CHA, +1 WIS, Radiant & Necrotic Resistance, Sacred Flame cantrip.',
  },
  tabaxi: {
    id: 'tabaxi',
    name: 'Tabaxi',
    speedFt: 35,
    statBonuses: { dex: 2, cha: 1 },
    bonusHpPerLevel: 0,
    bonusInit: 2,
    bonusProfs: [],
    bonusSkills: ['perception', 'stealth'],
    summary: '+2 DEX, +1 CHA, 35 ft speed, Feline Agility (+2 Initiative), Perception & Stealth.',
  },
  warforged: {
    id: 'warforged',
    name: 'Warforged',
    speedFt: 30,
    statBonuses: { con: 2, str: 1 },
    bonusHpPerLevel: 0,
    bonusAc: 1,
    bonusProfs: [],
    resistances: ['poison'],
    summary: '+2 CON, +1 STR, Integrated Protection (+1 AC), Poison Resistance.',
  },
};

export const RACE_LIST: RaceDef[] = Object.values(RACES);
