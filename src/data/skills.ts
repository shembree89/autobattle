import type { AbilityScore } from '../sim/types.ts';

export type SkillId =
  | 'athletics'
  | 'acrobatics'
  | 'sleight_of_hand'
  | 'stealth'
  | 'arcana'
  | 'history'
  | 'investigation'
  | 'nature'
  | 'religion'
  | 'animal_handling'
  | 'insight'
  | 'medicine'
  | 'perception'
  | 'survival'
  | 'deception'
  | 'intimidation'
  | 'performance'
  | 'persuasion';

export interface SkillDef {
  id: SkillId;
  name: string;
  ability: AbilityScore;
  summary: string;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  athletics: {
    id: 'athletics',
    name: 'Athletics',
    ability: 'str',
    summary: 'STR skill — resists shoves/grapples (+1 vs forced movement) & boosts physical event checks.',
  },
  acrobatics: {
    id: 'acrobatics',
    name: 'Acrobatics',
    ability: 'dex',
    summary: 'DEX skill — resists knockdowns/grapples (+1 vs forced movement) & boosts agility event checks.',
  },
  sleight_of_hand: {
    id: 'sleight_of_hand',
    name: 'Sleight of Hand',
    ability: 'dex',
    summary: 'DEX skill — boosts pickpocket, lockpick, and trap-disarm event checks.',
  },
  stealth: {
    id: 'stealth',
    name: 'Stealth',
    ability: 'dex',
    summary: 'DEX skill — grants +1d4 opening ambush damage (+1d6 with Expertise) & boosts stealth event checks.',
  },
  arcana: {
    id: 'arcana',
    name: 'Arcana',
    ability: 'int',
    summary: 'INT skill — boosts magical lore, arcane shrine, and rune event checks.',
  },
  history: {
    id: 'history',
    name: 'History',
    ability: 'int',
    summary: 'INT skill — boosts ancient relic, ruin, and lore event checks.',
  },
  investigation: {
    id: 'investigation',
    name: 'Investigation',
    ability: 'int',
    summary: 'INT skill — boosts secret door, trap detection, and mystery event checks.',
  },
  nature: {
    id: 'nature',
    name: 'Nature',
    ability: 'int',
    summary: 'INT skill — boosts wilderness, flora, and beast lore event checks.',
  },
  religion: {
    id: 'religion',
    name: 'Religion',
    ability: 'int',
    summary: 'INT skill — boosts temple, undead, and divine shrine event checks.',
  },
  animal_handling: {
    id: 'animal_handling',
    name: 'Animal Handling',
    ability: 'wis',
    summary: 'WIS skill — boosts beast calming and mount event checks.',
  },
  insight: {
    id: 'insight',
    name: 'Insight',
    ability: 'wis',
    summary: 'WIS skill — boosts reading motives, detecting ambushes, and social event checks.',
  },
  medicine: {
    id: 'medicine',
    name: 'Medicine',
    ability: 'wis',
    summary: 'WIS skill — grants +2 bonus HP when healing/stabilizing allies (+4 with Expertise) & boosts triage checks.',
  },
  perception: {
    id: 'perception',
    name: 'Perception',
    ability: 'wis',
    summary: 'WIS skill — grants +1 Initiative (+2 with Expertise) & boosts scouting/ambush event checks.',
  },
  survival: {
    id: 'survival',
    name: 'Survival',
    ability: 'wis',
    summary: 'WIS skill — boosts tracking, foraging, and navigation event checks.',
  },
  deception: {
    id: 'deception',
    name: 'Deception',
    ability: 'cha',
    summary: 'CHA skill — boosts bluffing, disguises, and con-artist event checks.',
  },
  intimidation: {
    id: 'intimidation',
    name: 'Intimidation',
    ability: 'cha',
    summary: 'CHA skill — boosts coercion and morale-breaking event checks.',
  },
  performance: {
    id: 'performance',
    name: 'Performance',
    ability: 'cha',
    summary: 'CHA skill — boosts tavern, crowd, and distraction event checks.',
  },
  persuasion: {
    id: 'persuasion',
    name: 'Persuasion',
    ability: 'cha',
    summary: 'CHA skill — boosts parley, bargaining, and diplomacy event checks.',
  },
};

export const ALL_SKILLS: SkillDef[] = Object.values(SKILLS);
export const ALL_SKILL_IDS: SkillId[] = Object.keys(SKILLS) as SkillId[];

export const SKILL_NAME_TO_ID: Record<string, SkillId> = Object.fromEntries(
  ALL_SKILLS.map((s) => [s.name.toLowerCase(), s.id]),
);

export function normalizeSkillId(nameOrId: string): SkillId | null {
  const key = nameOrId.trim().toLowerCase();
  if ((key as SkillId) in SKILLS) return key as SkillId;
  return SKILL_NAME_TO_ID[key] ?? null;
}

export const CLASS_SKILL_CONFIG: Record<
  string,
  { count: number; pool: SkillId[]; expertiseCount?: number }
> = {
  barbarian: {
    count: 2,
    pool: ['athletics', 'intimidation', 'nature', 'perception', 'survival', 'animal_handling'],
  },
  bard: {
    count: 3,
    pool: ALL_SKILL_IDS,
    expertiseCount: 2,
  },
  cleric: {
    count: 2,
    pool: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
  },
  druid: {
    count: 2,
    pool: ['arcana', 'animal_handling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'],
  },
  fighter: {
    count: 2,
    pool: ['acrobatics', 'animal_handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'],
  },
  monk: {
    count: 2,
    pool: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'],
  },
  paladin: {
    count: 2,
    pool: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'],
  },
  ranger: {
    count: 3,
    pool: ['animal_handling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'],
    expertiseCount: 1,
  },
  rogue: {
    count: 4,
    pool: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight_of_hand', 'stealth'],
    expertiseCount: 2,
  },
  sorcerer: {
    count: 2,
    pool: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
  },
  warlock: {
    count: 2,
    pool: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'],
  },
  wizard: {
    count: 2,
    pool: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'],
  },
};

export function getSkillsForAbility(ability: AbilityScore): SkillId[] {
  return ALL_SKILLS.filter((s) => s.ability === ability).map((s) => s.id);
}
