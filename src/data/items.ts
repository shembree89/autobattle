import type { AbilityScore, DamageType, RngLike, StatusKind } from '../sim/types.ts';
import { EXPANDED_ITEMS_CATALOG } from './itemsCatalog.ts';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'cursed';
export type GearSlot = 'weapon' | 'offhand' | 'armor' | 'attunement';
export type ItemCategory =
  | 'weapon'
  | 'offhand_weapon'
  | 'shield'
  | 'armor'
  | 'ring'
  | 'amulet'
  | 'jewelry'
  | 'gem'
  | 'artifact'
  | 'cloak'
  | 'boots'
  | 'gloves'
  | 'helm'
  | 'belt'
  | 'wand'
  | 'tome';

export type ProficiencyId =
  | 'simple_weapons'
  | 'martial_weapons'
  | 'light_armor'
  | 'medium_armor'
  | 'heavy_armor'
  | 'shields';

export type LegendaryEffectId =
  | 'sunblade_dawn'
  | 'bloodreaver_scythe'
  | 'aegis_eternal_bastion'
  | 'mantle_spell_sovereign'
  | 'chronomancer_astrolabe'
  | 'plate_unbroken_titan'
  | 'quiver_infinite_stars'
  | 'grimoire_shattered_weave';

export interface GearBonuses {
  attackBonus?: number;
  damageBonus?: number;
  extraDamageDice?: string;
  extraDamageType?: DamageType;
  acBonus?: number;
  baseAc?: number;
  maxDexBonus?: number;
  saveBonus?: number;
  initBonus?: number;
  spellDcBonus?: number;
  spellAttackBonus?: number;
  spellDamageBonus?: number;
  healingBonus?: number;
  healWeightMult?: number;
  setStat?: { stat: AbilityScore; value: number };
  statBonuses?: Partial<Record<AbilityScore, number>>;
  maxHpBonus?: number;
  speedBonusFt?: number;
  suppressMelee?: boolean;
  cursedLockMelee?: boolean;
  attackersDisadvantage?: boolean;
  specialEffect?: LegendaryEffectId;
  physicalDmgReduction?: number;
  concAdvantage?: boolean;
  ignoreRangedMeleeDisadv?: boolean;
  immuneProneRestrained?: boolean;
  critMin?: number;
  critExtraDice?: string;
  critImmune?: boolean;
  resistances?: DamageType[];
  lifestealPct?: number;
  startTempHp?: number;
  regenPerCycle?: number;
  thornsDamage?: number;
  thornsDamageType?: DamageType;
  onHitStatus?: { kind: StatusKind; chance: number; duration: number };
  actionSpeedMult?: number;
  killActionSurge?: number;
  killHeal?: number;
  spellSlotRefundChance?: number;
  bonusDamageVsStatus?: { status: StatusKind; dice: string; damageType?: DamageType };
  offhandDamageBonus?: number;
  offhandAttackBonus?: number;
  offhandCritMin?: number;
  auraAllyAc?: number;
  auraAllyDamage?: number;
  /** Deals bonus damage equal to (partyDamageTypeHits[damageType] * perHitDamage), up to cap */
  damageTypeHitScaleBonus?: {
    damageType: DamageType;
    perHitDamage: number;
    cap?: number;
    triggerOn: 'any' | 'matching';
  };
  /** Grants bonus gold immediately whenever the wielder kills an enemy with this damage type */
  damageTypeKillGold?: { damageType: DamageType; gold: number };
  /** When the wielder deals triggerType damage, unleashes bonusDice of bonusType (optionally AoE) */
  damageTypeOnHitEcho?: {
    triggerType: DamageType;
    bonusDice: string;
    bonusType: DamageType;
    aoeRadius?: number;
  };
  /** When the wielder deals damageType damage, heals self or lowest-HP ally */
  damageTypeHealOnHit?: {
    damageType: DamageType;
    healFlat: number;
    target?: 'self' | 'lowest_ally';
  };
  /** When the wielder deals damageType damage, surges Action Timer (once per attack/cast) */
  damageTypeTimerSurge?: { damageType: DamageType; surgePct: number };
  /** Converts the wielder's primary weapon damage type to this DamageType */
  convertWeaponDamageType?: DamageType;
}

export interface GearItemDef {
  id: string;
  name: string;
  slot: GearSlot;
  itemCategory?: ItemCategory;
  rarity: ItemRarity;
  requiresAttunement: boolean;
  costGold: number;
  proficiencyReq?: ProficiencyId;
  isMagicWeapon?: boolean;
  /** True if this off-hand item can execute Bonus Action off-hand weapon attacks */
  isOffhandWeapon?: boolean;
  /** True if a main-hand light/one-handed weapon can also be equipped into the Off-Hand slot */
  offhandCapable?: boolean;
  offhandDamageDice?: string;
  offhandDamageType?: DamageType;
  offhandRangeFt?: number;
  universalMastery?: boolean;
  soulbound?: boolean;
  legendaryEffectName?: string;
  summary: string;
  bonuses: GearBonuses;
}

/**
 * Mundane (+0, non-magical) starting weapons and armor equipped on fresh heroes.
 * Kept separate from ITEMS so loot drops & Town Outfitter shelves always offer magic upgrades.
 */
export const BASIC_STARTER_ITEMS: Record<string, GearItemDef> = {
  basic_longsword: {
    id: 'basic_longsword',
    name: 'Iron Longsword',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical martial sword (+0).',
    bonuses: {},
  },
  basic_greataxe: {
    id: 'basic_greataxe',
    name: 'Iron Greataxe',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical heavy martial axe (+0).',
    bonuses: {},
  },
  basic_longbow: {
    id: 'basic_longbow',
    name: 'Hunting Longbow',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical martial bow (+0).',
    bonuses: {},
  },
  basic_mace: {
    id: 'basic_mace',
    name: 'Iron Mace',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical simple mace (+0).',
    bonuses: {},
  },
  basic_shortsword: {
    id: 'basic_shortsword',
    name: 'Steel Shortsword',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical finesse blade (+0).',
    bonuses: {},
  },
  basic_rapier: {
    id: 'basic_rapier',
    name: "Traveler's Rapier",
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical dueling blade (+0).',
    bonuses: {},
  },
  basic_dagger: {
    id: 'basic_dagger',
    name: 'Pact Dagger',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical simple dagger (+0).',
    bonuses: {},
  },
  basic_quarterstaff: {
    id: 'basic_quarterstaff',
    name: 'Oak Quarterstaff',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: false,
    summary: 'Basic non-magical wooden staff (+0).',
    bonuses: {},
  },
  basic_chain_mail: {
    id: 'basic_chain_mail',
    name: 'Chain Mail',
    slot: 'armor',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 6,
    proficiencyReq: 'heavy_armor',
    summary: 'Basic Heavy Armor: Flat AC 16 (no DEX bonus).',
    bonuses: { baseAc: 16, maxDexBonus: 0 },
  },
  basic_scale_mail: {
    id: 'basic_scale_mail',
    name: 'Scale Mail',
    slot: 'armor',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 6,
    proficiencyReq: 'medium_armor',
    summary: 'Basic Medium Armor: AC 14 + DEX (max +2).',
    bonuses: { baseAc: 14, maxDexBonus: 2 },
  },
  basic_hide_armor: {
    id: 'basic_hide_armor',
    name: 'Hide Armor',
    slot: 'armor',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'medium_armor',
    summary: 'Basic Medium Armor: AC 12 + DEX (max +2).',
    bonuses: { baseAc: 12, maxDexBonus: 2 },
  },
  basic_leather_armor: {
    id: 'basic_leather_armor',
    name: 'Leather Armor',
    slot: 'armor',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 4,
    proficiencyReq: 'light_armor',
    summary: 'Basic Light Armor: AC 11 + DEX modifier.',
    bonuses: { baseAc: 11 },
  },
};

export function getBasicStarterEquipment(classId: string): {
  weapon: GearItemDef | null;
  offhand: GearItemDef | null;
  armor: GearItemDef | null;
  attunement: Array<GearItemDef | null>;
} {
  const clone = (key?: string): GearItemDef | null =>
    key && BASIC_STARTER_ITEMS[key] ? { ...BASIC_STARTER_ITEMS[key] } : null;

  switch (classId) {
    case 'fighter':
    case 'paladin':
      return { weapon: clone('basic_longsword'), offhand: null, armor: clone('basic_chain_mail'), attunement: [null, null, null] };
    case 'barbarian':
      return { weapon: clone('basic_greataxe'), offhand: null, armor: null, attunement: [null, null, null] };
    case 'cleric':
      return { weapon: clone('basic_mace'), offhand: null, armor: clone('basic_scale_mail'), attunement: [null, null, null] };
    case 'druid':
      return { weapon: clone('basic_quarterstaff'), offhand: null, armor: clone('basic_hide_armor'), attunement: [null, null, null] };
    case 'ranger':
      return { weapon: clone('basic_longbow'), offhand: null, armor: clone('basic_leather_armor'), attunement: [null, null, null] };
    case 'rogue':
      return { weapon: clone('basic_shortsword'), offhand: null, armor: clone('basic_leather_armor'), attunement: [null, null, null] };
    case 'bard':
      return { weapon: clone('basic_rapier'), offhand: null, armor: clone('basic_leather_armor'), attunement: [null, null, null] };
    case 'warlock':
      return { weapon: clone('basic_dagger'), offhand: null, armor: clone('basic_leather_armor'), attunement: [null, null, null] };
    case 'monk':
    case 'wizard':
    case 'sorcerer':
    default:
      return { weapon: clone('basic_quarterstaff'), offhand: null, armor: null, attunement: [null, null, null] };
  }
}

export const ITEMS: GearItemDef[] = [
  // Common / Outfitter +1 Simple & Martial Weapons, Armor, Shields & Foci
  {
    id: 'plus1_longsword',
    name: '+1 Longsword',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 12,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+1 Martial weapon attack and damage rolls.',
    bonuses: { attackBonus: 1, damageBonus: 1 },
  },
  {
    id: 'plus1_greataxe',
    name: '+1 Greataxe',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 14,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+1 attack and +2 slashing damage (heavy martial weapon).',
    bonuses: { attackBonus: 1, damageBonus: 2 },
  },
  {
    id: 'plus1_longbow',
    name: '+1 Longbow',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 14,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+1 attack and +2 piercing damage for archers.',
    bonuses: { attackBonus: 1, damageBonus: 2 },
  },
  {
    id: 'silvered_shortsword',
    name: '+1 Silvered Shortsword',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 11,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: true,
    summary: '+1 simple weapon attack/damage; bypasses undead/lycanthrope resistance.',
    bonuses: { attackBonus: 1, damageBonus: 1 },
  },
  {
    id: 'plus1_quarterstaff',
    name: '+1 Arcane Quarterstaff',
    slot: 'weapon',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 12,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: true,
    summary: 'Simple arcane focus: +1 Spell Attack & +1 Spell Save DC.',
    bonuses: { attackBonus: 1, spellDcBonus: 1 },
  },
  {
    id: 'steel_buckler_plus1',
    name: '+1 Kite Shield',
    slot: 'attunement',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 12,
    proficiencyReq: 'shields',
    summary: 'Shield: +2 AC (requires Shield proficiency).',
    bonuses: { acBonus: 2 },
  },
  {
    id: 'boots_of_striding',
    name: 'Boots of Striding',
    slot: 'attunement',
    rarity: 'common',
    requiresAttunement: true,
    costGold: 10,
    summary: '+1 Initiative and +5 ft movement speed.',
    bonuses: { initBonus: 1 },
  },
  {
    id: 'cloak_of_billowing',
    name: 'Cloak of Billowing',
    slot: 'attunement',
    rarity: 'common',
    requiresAttunement: true,
    costGold: 8,
    summary: '+1 Initiative from dramatic tabletop entrance.',
    bonuses: { initBonus: 1 },
  },
  {
    id: 'studded_leather_plus1',
    name: 'Studded Leather +1',
    slot: 'armor',
    rarity: 'common',
    requiresAttunement: false,
    costGold: 12,
    proficiencyReq: 'light_armor',
    summary: 'Light Armor: AC 13 + DEX modifier.',
    bonuses: { baseAc: 13 },
  },
  // Uncommon
  {
    id: 'plus2_longsword',
    name: '+2 Frostbrand Blade',
    slot: 'weapon',
    rarity: 'uncommon',
    requiresAttunement: false,
    costGold: 22,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+2 attack/damage & +1d6 Cold damage on hits.',
    bonuses: { attackBonus: 2, damageBonus: 2, extraDamageDice: '1d6', extraDamageType: 'cold' },
  },
  {
    id: 'plus2_dagger_venom',
    name: '+2 Venomfang Dagger',
    slot: 'weapon',
    rarity: 'uncommon',
    requiresAttunement: false,
    costGold: 20,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: true,
    summary: '+2 attack/damage & +1d6 Poison damage on hits.',
    bonuses: { attackBonus: 2, damageBonus: 2, extraDamageDice: '1d6', extraDamageType: 'poison' },
  },
  {
    id: 'plus2_arcane_focus',
    name: '+2 Archmage Focus',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: true,
    costGold: 22,
    summary: '+2 Spell Attack, +2 Spell Save DC; suppresses basic melee strikes.',
    bonuses: { attackBonus: 2, spellDcBonus: 2, suppressMelee: true },
  },
  {
    id: 'bastion_shield_plus2',
    name: '+2 Bastion Shield',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: false,
    costGold: 20,
    proficiencyReq: 'shields',
    summary: 'Shield: +3 AC & +1 Saving Throws (requires Shield proficiency).',
    bonuses: { acBonus: 3, saveBonus: 1 },
  },
  {
    id: 'cloak_of_protection',
    name: 'Cloak of Protection',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: true,
    costGold: 16,
    summary: '+1 AC and +1 to all Saving Throws.',
    bonuses: { acBonus: 1, saveBonus: 1 },
  },
  {
    id: 'amulet_of_the_devout',
    name: 'Amulet of the Devout',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: true,
    costGold: 16,
    summary: '+30% Healing AI weight and +1 Spell Save DC.',
    bonuses: { healWeightMult: 1.3, spellDcBonus: 1 },
  },
  {
    id: 'wand_of_the_war_mage',
    name: 'Wand of the War Mage',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: true,
    costGold: 18,
    summary: '+1 Spell Attack & DC; suppresses basic melee weapon attacks on casters.',
    bonuses: { attackBonus: 1, spellDcBonus: 1, suppressMelee: true },
  },
  {
    id: 'gauntlets_of_ogre_power',
    name: 'Gauntlets of Ogre Power',
    slot: 'attunement',
    rarity: 'uncommon',
    requiresAttunement: true,
    costGold: 18,
    summary: 'Sets STR to 19 while attuned.',
    bonuses: { setStat: { stat: 'str', value: 19 } },
  },
  {
    id: 'mithral_breastplate',
    name: 'Mithral Breastplate +1',
    slot: 'armor',
    rarity: 'uncommon',
    requiresAttunement: false,
    costGold: 18,
    proficiencyReq: 'medium_armor',
    summary: 'Medium Armor: AC 15 + DEX (max +2).',
    bonuses: { baseAc: 15, maxDexBonus: 2 },
  },
  {
    id: 'chain_mail_plus1',
    name: 'Chain Mail +1',
    slot: 'armor',
    rarity: 'uncommon',
    requiresAttunement: false,
    costGold: 19,
    proficiencyReq: 'heavy_armor',
    summary: 'Heavy Armor: Flat AC 17 (requires Heavy Armor proficiency).',
    bonuses: { baseAc: 17, maxDexBonus: 0 },
  },
  // Rare
  {
    id: 'flame_tongue_blade',
    name: 'Flame Tongue Blade',
    slot: 'weapon',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 28,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+1 attack and +2d6 Fire damage on every melee hit.',
    bonuses: { attackBonus: 1, extraDamageDice: '2d6', extraDamageType: 'fire' },
  },
  {
    id: 'stormcaller_halberd',
    name: '+2 Stormcaller Halberd',
    slot: 'weapon',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 30,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+2 attack/damage & +1d8 Lightning damage on every hit.',
    bonuses: { attackBonus: 2, damageBonus: 2, extraDamageDice: '1d8', extraDamageType: 'lightning' },
  },
  {
    id: 'studded_leather_plus2',
    name: 'Shadowweave Leather +2',
    slot: 'armor',
    rarity: 'rare',
    requiresAttunement: false,
    costGold: 24,
    proficiencyReq: 'light_armor',
    summary: 'Light Armor: AC 14 + DEX modifier & +1 Initiative.',
    bonuses: { baseAc: 14, initBonus: 1 },
  },
  {
    id: 'plate_armor_plus2',
    name: 'Citadel Full Plate +2',
    slot: 'armor',
    rarity: 'rare',
    requiresAttunement: false,
    costGold: 30,
    proficiencyReq: 'heavy_armor',
    summary: 'Heavy Armor: Flat AC 20 (requires Heavy Armor proficiency).',
    bonuses: { baseAc: 20, maxDexBonus: 0 },
  },
  {
    id: 'headband_of_intellect',
    name: 'Headband of Intellect',
    slot: 'attunement',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 24,
    summary: 'Sets INT to 19 while attuned.',
    bonuses: { setStat: { stat: 'int', value: 19 } },
  },
  {
    id: 'amulet_of_health',
    name: 'Amulet of Health',
    slot: 'attunement',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 24,
    summary: 'Sets CON to 19 while attuned (+HP!).',
    bonuses: { setStat: { stat: 'con', value: 19 } },
  },
  {
    id: 'cloak_of_displacement',
    name: 'Cloak of Displacement',
    slot: 'attunement',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 28,
    summary: 'Attackers suffer Disadvantage on attack rolls against the wearer.',
    bonuses: { attackersDisadvantage: true },
  },
  {
    id: 'staff_of_healing',
    name: 'Staff of Healing',
    slot: 'weapon',
    rarity: 'rare',
    requiresAttunement: true,
    costGold: 26,
    proficiencyReq: 'simple_weapons',
    isMagicWeapon: true,
    summary: '+45% Healing AI priority and +1 Spell Save DC.',
    bonuses: { healWeightMult: 1.45, spellDcBonus: 1 },
  },
  // === NAMED LEGENDARY EQUIPMENT (Golden Hue + Build-Defining Mechanics) ===
  {
    id: 'sunblade_dawn',
    name: 'Sunblade of the First Dawn',
    slot: 'weapon',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 52,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    legendaryEffectName: 'Solar Surge',
    summary: '+3 Atk/Dmg, +2d6 Radiant on hits; Crits stun foes for 4s & first strike each battle surges Action Timer +30%.',
    bonuses: {
      attackBonus: 3,
      damageBonus: 3,
      extraDamageDice: '2d6',
      extraDamageType: 'radiant',
      specialEffect: 'sunblade_dawn',
    },
  },
  {
    id: 'bloodreaver_scythe',
    name: 'Bloodreaver, Scythe of the Cinder Lord',
    slot: 'weapon',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 54,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    legendaryEffectName: 'Cinder Reap',
    summary: '+3 Atk/Dmg, +1d8 Necrotic; every kill refunds 50% Action Timer and heals bearer for 2d6 HP.',
    bonuses: {
      attackBonus: 3,
      damageBonus: 3,
      extraDamageDice: '1d8',
      extraDamageType: 'necrotic',
      specialEffect: 'bloodreaver_scythe',
    },
  },
  {
    id: 'aegis_eternal_bastion',
    name: 'Aegis of the Eternal Bastion',
    slot: 'attunement',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 48,
    proficiencyReq: 'shields',
    legendaryEffectName: 'Force Riposte',
    summary: 'Legendary Shield: +3 AC, +2 Saves; reflects 1d8 Force damage back at melee attackers once per cycle.',
    bonuses: {
      acBonus: 3,
      saveBonus: 2,
      specialEffect: 'aegis_eternal_bastion',
    },
  },
  {
    id: 'mantle_spell_sovereign',
    name: 'Mantle of the Spell-Sovereign',
    slot: 'armor',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 50,
    proficiencyReq: 'light_armor',
    legendaryEffectName: 'Arcane Ward',
    summary: 'Light Armor AC 15 + DEX, Advantage on Concentration saves, & casting L2+ spells grants 1d6+4 Temp HP.',
    bonuses: {
      baseAc: 15,
      spellDcBonus: 1,
      concAdvantage: true,
      specialEffect: 'mantle_spell_sovereign',
    },
  },
  {
    id: 'chronomancer_astrolabe',
    name: "Chronomancer's Pocket Astrolabe",
    slot: 'attunement',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 50,
    legendaryEffectName: 'Time Slip',
    summary: 'Arcane Focus: +2 Spell Atk/DC, +4 Initiative; 1/fight Reaction Time Slip surges Action Timer +35% when struck.',
    bonuses: {
      attackBonus: 2,
      spellDcBonus: 2,
      initBonus: 4,
      specialEffect: 'chronomancer_astrolabe',
    },
  },
  {
    id: 'plate_unbroken_titan',
    name: 'Plate of the Unbroken Titan',
    slot: 'armor',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 55,
    proficiencyReq: 'heavy_armor',
    legendaryEffectName: 'Juggernaut',
    summary: 'Heavy Armor: Flat AC 21, reduces all physical damage by 4, and grants Immunity to Prone & Restrained.',
    bonuses: {
      baseAc: 21,
      maxDexBonus: 0,
      physicalDmgReduction: 4,
      immuneProneRestrained: true,
      specialEffect: 'plate_unbroken_titan',
    },
  },
  {
    id: 'quiver_infinite_stars',
    name: 'Quiver of Infinite Stars',
    slot: 'attunement',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 48,
    legendaryEffectName: 'Starlight Volley',
    summary: '+2 Atk, +1d8 Force on weapon hits, and ranged attacks ignore melee-range Disadvantage.',
    bonuses: {
      attackBonus: 2,
      extraDamageDice: '1d8',
      extraDamageType: 'force',
      ignoreRangedMeleeDisadv: true,
      specialEffect: 'quiver_infinite_stars',
    },
  },
  {
    id: 'grimoire_shattered_weave',
    name: 'Grimoire of the Shattered Weave',
    slot: 'attunement',
    rarity: 'legendary',
    requiresAttunement: true,
    costGold: 54,
    legendaryEffectName: 'Spell Preservation',
    summary: 'Legendary Focus: +2 Spell Atk & DC; 25% chance on any Level 1–3 spell cast to refund the Spell Slot.',
    bonuses: {
      attackBonus: 2,
      spellDcBonus: 2,
      suppressMelee: true,
      specialEffect: 'grimoire_shattered_weave',
    },
  },
  // Cursed
  {
    id: 'berserker_axe',
    name: 'Berserker Axe (Cursed)',
    slot: 'weapon',
    rarity: 'cursed',
    requiresAttunement: true,
    costGold: 14,
    proficiencyReq: 'martial_weapons',
    isMagicWeapon: true,
    summary: '+2 attack & +3 damage, but curses AI to lock onto basic melee attacks!',
    bonuses: { attackBonus: 2, damageBonus: 3, cursedLockMelee: true },
  },
  ...EXPANDED_ITEMS_CATALOG,
];

export const ITEMS_BY_ID: Record<string, GearItemDef> = Object.fromEntries(
  ITEMS.map((it) => [it.id, it]),
);

// Keep compatibility export name from M1 stub
export const SAMPLE_ITEMS = ITEMS;

export type ConsumableEffect =
  | 'heal'
  | 'greater_heal'
  | 'superior_heal'
  | 'antitoxin'
  | 'scroll_fireball'
  | 'scroll_healing'
  | 'speed'
  | 'oil_sharpness'
  | 'resist_fire'
  | 'diamond';

export interface ConsumableDef {
  id: string;
  name: string;
  costGold: number;
  effect: ConsumableEffect;
  summary: string;
}

export const CONSUMABLES: ConsumableDef[] = [
  {
    id: 'potion_healing',
    name: 'Potion of Healing',
    costGold: 5,
    effect: 'heal',
    summary: 'Belt/Staging: Restores 2d4+2 HP (avg 7). Combat AI auto-drinks below 45% HP.',
  },
  {
    id: 'potion_greater_healing',
    name: 'Greater Healing Potion',
    costGold: 9,
    effect: 'greater_heal',
    summary: 'Belt/Staging: Restores 4d4+4 HP (avg 14). Combat AI auto-drinks below 45% HP.',
  },
  {
    id: 'potion_superior_healing',
    name: 'Superior Healing Potion',
    costGold: 15,
    effect: 'superior_heal',
    summary: 'Belt/Staging: Restores 8d4+8 HP (avg 28). Combat AI auto-drinks in critical danger.',
  },
  {
    id: 'antitoxin',
    name: 'Vial of Antitoxin',
    costGold: 7,
    effect: 'antitoxin',
    summary: 'Belt/Staging: Cleanses Poisoned and grants Poison Resistance for the battle.',
  },
  {
    id: 'scroll_fireball',
    name: 'Spell Scroll: Fireball',
    costGold: 14,
    effect: 'scroll_fireball',
    summary: 'Hero Quick-Belt: Combat AI auto-casts a free 6d6 Fireball without using a spell slot.',
  },
  {
    id: 'scroll_healing',
    name: 'Spell Scroll: Mass Healing',
    costGold: 12,
    effect: 'scroll_healing',
    summary: 'Hero Quick-Belt: Combat AI auto-casts a 2d6+4 party heal when allies fall below 50% HP.',
  },
  {
    id: 'potion_speed',
    name: 'Potion of Speed',
    costGold: 10,
    effect: 'speed',
    summary: 'Belt/Staging: Grants non-Concentration Haste for the next fight.',
  },
  {
    id: 'oil_sharpness',
    name: 'Oil of Sharpness',
    costGold: 8,
    effect: 'oil_sharpness',
    summary: 'Belt/Staging: +2 weapon attack & damage for the next fight.',
  },
  {
    id: 'elixir_resist_fire',
    name: 'Resistance Elixir',
    costGold: 8,
    effect: 'resist_fire',
    summary: 'Belt/Staging: Grants Fire & Elemental Resistance (half damage) for the fight.',
  },
  {
    id: 'diamond_300gp',
    name: '300gp Diamond',
    costGold: 12,
    effect: 'diamond',
    summary: 'Narrative Revivify catalyst (used automatically on Temple/Revivify events).',
  },
];

export const CONSUMABLES_BY_ID: Record<string, ConsumableDef> = Object.fromEntries(
  CONSUMABLES.map((c) => [c.id, c]),
);

const RARITY_RANK: Record<ItemRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  'very-rare': 3,
  legendary: 4,
  cursed: 1,
};

export function getNextHigherRarity(r: ItemRarity): ItemRarity {
  if (r === 'common' || r === 'cursed') return 'uncommon';
  if (r === 'uncommon') return 'rare';
  if (r === 'rare') return 'very-rare';
  return 'legendary';
}

export function pickRandomGear(
  rng: RngLike,
  rarities: ItemRarity[],
  count: number,
  excludeIds: string[] = [],
): GearItemDef[] {
  const pool = ITEMS.filter(
    (it) => rarities.includes(it.rarity) && !excludeIds.includes(it.id),
  );
  const copy = [...pool];
  const out: GearItemDef[] = [];
  while (out.length < count && copy.length > 0) {
    const idx = Math.floor(rng.chance() * copy.length);
    out.push({ ...copy.splice(idx, 1)[0] });
  }
  return out;
}

export type LootSource = 'starter' | 'skirmish' | 'elite' | 'boss' | 'shop' | 'event';

export const STS_INITIAL_RARE_OFFSET = -0.05;

export interface StsLootRollResult {
  item: GearItemDef | null;
  nextOffset: number;
}

/**
 * Slay the Spire-style rarity probability & pity-offset roll (100% class-unweighted across all 12 classes).
 * - Starts with rareOffset = -0.05 (-5%), so early skirmishes have 0% Legendary chance.
 * - Each non-Legendary roll increments rareOffset (+1.5% on Common, +1% on Uncommon/Rare, capped at +35%).
 * - Whenever a Legendary rolls, rareOffset resets to -0.05 (-5%) so back-to-back early Legendaries don't flood a run.
 */
export function rollStsGearDrop(
  rng: RngLike,
  source: LootSource,
  rareOffset: number,
  excludeIds: string[] = [],
  minRarity?: ItemRarity,
  slotFilter?: GearSlot,
): StsLootRollResult {
  const minRank = minRarity ? RARITY_RANK[minRarity] : -1;

  // Compute target rarity chances by source (Slay the Spire model)
  let legChance = 0;
  let veryRareChance = 0;
  let rareChance = 0;
  let uncomChance = 0;

  if (minRarity === 'legendary') {
    legChance = 1;
  } else if (source === 'starter') {
    legChance = 0;
    veryRareChance = 0;
    rareChance = 0;
    uncomChance = 0.30;
  } else if (source === 'skirmish') {
    // 0% Legendary until pity offset climbs above 0 (takes ~4-5 floors!), just like StS
    legChance = Math.max(0, Math.min(0.35, 0.0 + rareOffset));
    veryRareChance = Math.max(0.02, Math.min(0.14, 0.03 + Math.max(0, rareOffset * 0.35)));
    rareChance = Math.max(0.06, Math.min(0.24, 0.09 + Math.max(0, rareOffset * 0.4)));
    uncomChance = 0.42;
  } else if (source === 'elite') {
    legChance = Math.max(0, Math.min(0.40, 0.05 + rareOffset));
    veryRareChance = 0.14;
    rareChance = 0.28;
    uncomChance = 0.38;
  } else if (source === 'boss') {
    legChance = Math.max(0.15, Math.min(0.60, 0.25 + rareOffset));
    veryRareChance = 0.24;
    rareChance = 0.36;
    uncomChance = 0.15;
  } else if (source === 'shop') {
    legChance = Math.max(0.01, Math.min(0.18, 0.03 + Math.max(0, rareOffset * 0.5)));
    veryRareChance = 0.10;
    rareChance = 0.22;
    uncomChance = 0.40;
  } else {
    // 'event'
    legChance = Math.max(0, Math.min(0.32, 0.04 + rareOffset));
    veryRareChance = 0.11;
    rareChance = 0.24;
    uncomChance = 0.40;
  }

  const r = rng.chance();
  let chosenRarity: ItemRarity;
  if (r < legChance) {
    chosenRarity = 'legendary';
  } else if (r < legChance + veryRareChance) {
    chosenRarity = 'very-rare';
  } else if (r < legChance + veryRareChance + rareChance) {
    chosenRarity = 'rare';
  } else if (r < legChance + veryRareChance + rareChance + uncomChance) {
    chosenRarity = 'uncommon';
  } else {
    chosenRarity = 'common';
  }

  // Respect explicit minimum rarity floor (e.g., Rare+ reward)
  if (minRank >= 0 && RARITY_RANK[chosenRarity] < minRank) {
    chosenRarity = minRarity!;
  }

  const matchesSlot = (it: GearItemDef) => !slotFilter || it.slot === slotFilter;
  const filterPool = (rarity: ItemRarity) =>
    ITEMS.filter((it) => matchesSlot(it) && it.rarity === rarity && !excludeIds.includes(it.id));

  let pool = filterPool(chosenRarity);
  if (pool.length === 0) {
    // Graceful fallback within the requested slot if chosen rarity is exhausted
    pool = ITEMS.filter(
      (it) =>
        matchesSlot(it) &&
        !excludeIds.includes(it.id) &&
        (minRank < 0 || RARITY_RANK[it.rarity] >= minRank),
    );
  }
  if (pool.length === 0 && slotFilter) {
    // Fallback allowing already-owned items of the requested slot so the slot is ALWAYS guaranteed
    pool = ITEMS.filter((it) => matchesSlot(it));
  }
  if (pool.length === 0) {
    return { item: null, nextOffset: rareOffset };
  }

  const picked = { ...pool[Math.floor(rng.chance() * pool.length)] };

  // Update Slay the Spire pity counter (starter pack doesn't alter pity offset)
  let nextOffset = rareOffset;
  if (source !== 'starter') {
    if (picked.rarity === 'legendary') {
      nextOffset = STS_INITIAL_RARE_OFFSET;
    } else if (picked.rarity === 'common') {
      nextOffset = Math.min(0.35, rareOffset + 0.015);
    } else {
      nextOffset = Math.min(0.35, rareOffset + 0.01);
    }
  }

  return { item: picked, nextOffset };
}

export function rollStsGearBatch(
  rng: RngLike,
  source: LootSource,
  count: number,
  rareOffset: number,
  excludeIds: string[] = [],
  minRarity?: ItemRarity,
): { items: GearItemDef[]; nextOffset: number } {
  const excluded = [...excludeIds];
  const items: GearItemDef[] = [];
  let offset = rareOffset;
  for (let i = 0; i < count; i++) {
    const res = rollStsGearDrop(rng, source, offset, excluded, minRarity);
    offset = res.nextOffset;
    if (res.item) {
      items.push(res.item);
      excluded.push(res.item.id);
    }
  }
  return { items, nextOffset: offset };
}

/**
 * Unweighted Random Loot across all 12 classes (used when explicitly requesting a uniform tier or Legendary reward).
 */
export function pickUnweightedRandomGear(
  rng: RngLike,
  count: number,
  excludeIds: string[] = [],
  minRarity?: ItemRarity,
): GearItemDef[] {
  const minRank = minRarity ? RARITY_RANK[minRarity] : -1;
  const pool = ITEMS.filter(
    (it) => !excludeIds.includes(it.id) && (minRank < 0 || RARITY_RANK[it.rarity] >= minRank),
  );
  const copy = [...pool];
  const out: GearItemDef[] = [];
  while (out.length < count && copy.length > 0) {
    const idx = Math.floor(rng.chance() * copy.length);
    out.push({ ...copy.splice(idx, 1)[0] });
  }
  return out;
}
