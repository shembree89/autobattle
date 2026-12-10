import type { AbilityTag, TraitId } from '../sim/types.ts';

export interface TraitDef {
  id: TraitId;
  name: string;
  summary: string;
  tagMultipliers: Partial<Record<AbilityTag, number>>;
  ignoreSlotConservation?: boolean;
  concDropPenalty?: number;
  friendlyFireFloor?: number;
  friendlyFireSlope?: number;
  highSlotEarlyMult?: number;
  highSlotLateMult?: number;
  peelMult?: number;
  allyEngagedOrLowHpMult?: number;
  neverRetreat?: boolean;
  lowAllyHealBoost?: number;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  stalwart: {
    id: 'stalwart',
    name: 'Stalwart',
    summary: 'Holds the line, peels threats off wounded allies, and never retreats.',
    tagMultipliers: {
      peel: 2.0,
      defensive: 1.2,
    },
    peelMult: 2.0,
    neverRetreat: true,
  },
  glory_hound: {
    id: 'glory_hound',
    name: 'Glory Hound',
    summary: 'Doubles offensive/finisher weights and halves healing/buff weights for glory.',
    tagMultipliers: {
      damage: 2.0,
      finisher: 2.0,
      heal: 0.5,
      buff: 0.5,
      summon: 1.5,
    },
  },
  opportunist: {
    id: 'opportunist',
    name: 'Opportunist',
    summary: 'Hunts flanked or wounded prey and repositions to strike from behind.',
    tagMultipliers: {
      finisher: 1.4,
    },
    allyEngagedOrLowHpMult: 2.5,
  },
  trigger_happy: {
    id: 'trigger_happy',
    name: 'Trigger-Happy',
    summary: 'Burns high-level slots early, shrugs off friendly fire, and may break Concentration.',
    tagMultipliers: {},
    ignoreSlotConservation: true,
    highSlotEarlyMult: 2.5,
    highSlotLateMult: 1.5,
    concDropPenalty: 0.9,
    friendlyFireFloor: 0.25,
    friendlyFireSlope: 0.25,
  },
  over_preparer: {
    id: 'over_preparer',
    name: 'Over-Preparer',
    summary: 'Prioritizes buffs and setup spells even late in combat.',
    tagMultipliers: {
      buff: 2.0,
      defensive: 1.4,
    },
  },
  self_preservationist: {
    id: 'self_preservationist',
    name: 'Self-Preservationist',
    summary: 'Prioritizes self-heals, Dodging, and defensive Reactions over helping allies.',
    tagMultipliers: {
      defensive: 2.0,
    },
  },
  protector: {
    id: 'protector',
    name: 'Protector',
    summary: 'Strongly boosts healing and peel weights when allies fall below 40% HP.',
    tagMultipliers: {
      heal: 1.5,
      peel: 1.6,
    },
    lowAllyHealBoost: 2.0,
  },
  methodical: {
    id: 'methodical',
    name: 'Methodical',
    summary: 'Heavily penalizes breaking active Concentration.',
    tagMultipliers: {
      control: 1.2,
    },
    concDropPenalty: 0.05,
  },
  none: {
    id: 'none',
    name: 'Disciplined',
    summary: 'Standard tactical decision weights.',
    tagMultipliers: {},
  },
};
