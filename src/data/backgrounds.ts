export type BackgroundId =
  | 'noble'
  | 'criminal'
  | 'sage'
  | 'soldier'
  | 'outlander'
  | 'acolyte'
  | 'charlatan'
  | 'folk_hero'
  | 'guild_artisan'
  | 'hermit'
  | 'entertainer'
  | 'sailor'
  | 'urchin'
  | 'haunted_one';

export interface BackgroundDef {
  id: BackgroundId;
  name: string;
  perkLabel: string;
  summary: string;
  skillProfs: string[];
  rerollDiscountPct?: number;
  hireDiscountPct?: number;
  goldBonusPct?: number;
  partyInitBonus?: number;
  extraShopOffer?: boolean;
  reviveDiscountPct?: number;
  downedHealWeightMult?: number;
}

export const BACKGROUNDS: Record<BackgroundId, BackgroundDef> = {
  noble: {
    id: 'noble',
    name: 'Noble',
    perkLabel: '-15% Contract & Reroll Gold',
    summary: 'Cheaper Waystation board rerolls (-1G) and -15% Mercenary Contract cost.',
    skillProfs: ['History', 'Persuasion'],
    rerollDiscountPct: 33,
    hireDiscountPct: 15,
  },
  criminal: {
    id: 'criminal',
    name: 'Criminal',
    perkLabel: '+20% Battle Gold',
    summary: '+20% Gold earned from combats and auto-disarms vault traps.',
    skillProfs: ['Sleight of Hand', 'Stealth'],
    goldBonusPct: 20,
  },
  sage: {
    id: 'sage',
    name: 'Sage',
    perkLabel: 'Arcana & AI Prune Perk',
    summary: 'Grants a free Campfire AI spell prune & Arcana event mastery.',
    skillProfs: ['Arcana', 'Investigation'],
  },
  soldier: {
    id: 'soldier',
    name: 'Soldier',
    perkLabel: '+2 Party Initiative',
    summary: 'Grants +2 Initiative to the entire active party.',
    skillProfs: ['Athletics', 'Intimidation'],
    partyInitBonus: 2,
  },
  outlander: {
    id: 'outlander',
    name: 'Outlander',
    perkLabel: '+25% Camp Healing',
    summary: '+25% Hit Dice healing on Short Rests & Survival scouting.',
    skillProfs: ['Perception', 'Survival'],
  },
  acolyte: {
    id: 'acolyte',
    name: 'Acolyte',
    perkLabel: 'Stronger Downed Heals & -25% Revive',
    summary: 'Boosts healing priority on downed allies (+25%) and discounts Temple Revivals.',
    skillProfs: ['Insight', 'Religion'],
    reviveDiscountPct: 25,
    downedHealWeightMult: 1.25,
  },
  charlatan: {
    id: 'charlatan',
    name: 'Charlatan',
    perkLabel: '+1 Waystation Contract',
    summary: 'Reveals an extra Mercenary Contract on every Recruitment Office board.',
    skillProfs: ['Deception', 'Sleight of Hand'],
    extraShopOffer: true,
  },
  folk_hero: {
    id: 'folk_hero',
    name: 'Folk Hero',
    perkLabel: '-15% Mercenary Contracts',
    summary: 'Rustic Hospitality: -15% Town Mercenary hire costs & Animal Handling / Survival.',
    skillProfs: ['Animal Handling', 'Survival'],
    hireDiscountPct: 15,
  },
  guild_artisan: {
    id: 'guild_artisan',
    name: 'Guild Artisan',
    perkLabel: '+15% Battle Gold & Extra Offer',
    summary: 'Guild connections grant +15% Battle Gold & +1 Town contract offer.',
    skillProfs: ['Insight', 'Persuasion'],
    goldBonusPct: 15,
    extraShopOffer: true,
  },
  hermit: {
    id: 'hermit',
    name: 'Hermit',
    perkLabel: 'Medicine & -20% Temple Revive',
    summary: 'Quiet contemplation grants Medicine & Religion proficiencies and -20% Revive costs.',
    skillProfs: ['Medicine', 'Religion'],
    reviveDiscountPct: 20,
    downedHealWeightMult: 1.15,
  },
  entertainer: {
    id: 'entertainer',
    name: 'Entertainer',
    perkLabel: '-25% Board Rerolls',
    summary: 'By Popular Demand: -25% Waystation reroll costs & Acrobatics / Performance.',
    skillProfs: ['Acrobatics', 'Performance'],
    rerollDiscountPct: 25,
  },
  sailor: {
    id: 'sailor',
    name: 'Sailor',
    perkLabel: '+1 Party Initiative & +10% Gold',
    summary: 'Sea-hardened reflexes grant +1 Party Initiative & +10% Battle Gold.',
    skillProfs: ['Athletics', 'Perception'],
    partyInitBonus: 1,
    goldBonusPct: 10,
  },
  urchin: {
    id: 'urchin',
    name: 'Urchin',
    perkLabel: '+15% Battle Gold & Street Stealth',
    summary: 'City Secrets: +15% Battle Gold with Sleight of Hand & Stealth proficiencies.',
    skillProfs: ['Sleight of Hand', 'Stealth'],
    goldBonusPct: 15,
  },
  haunted_one: {
    id: 'haunted_one',
    name: 'Haunted One',
    perkLabel: 'Dark Lore & +1 Party Initiative',
    summary: 'Heart of Darkness: +1 Party Initiative with Investigation & Intimidation.',
    skillProfs: ['Investigation', 'Intimidation'],
    partyInitBonus: 1,
  },
};

export const BACKGROUND_LIST: BackgroundDef[] = Object.values(BACKGROUNDS);
