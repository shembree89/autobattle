import type { ProficiencyId } from './items.ts';
import type { DamageType } from '../sim/types.ts';

export type SubclassOwnerClassId =
  | 'barbarian'
  | 'bard'
  | 'cleric'
  | 'druid'
  | 'fighter'
  | 'monk'
  | 'paladin'
  | 'ranger'
  | 'rogue'
  | 'sorcerer'
  | 'warlock'
  | 'wizard';

export type SubclassDamageCond = 'always' | 'first_hit' | 'wounded_target' | 'melee' | 'ranged' | 'spell';

export type SubclassOnHitStatus = 'prone' | 'frightened' | 'poisoned' | 'burning' | 'restrained';

export type SubclassSummonTag = 'echo' | 'beast' | 'wildfire' | 'drake' | 'undead';

export interface SubclassDef {
  name: string;
  ownerClass: SubclassOwnerClassId;
  description: string;
  bonusProfs?: ProficiencyId[];
  bonusSpells?: string[];
  grantsThirdCaster?: boolean;
  critThreshold?: number;
  initBonus?: number;
  speedBonusFt?: number;
  acBonus?: number;
  saveBonus?: number;
  spellDcBonus?: number;
  hpPerLevelBonus?: number;
  healBonus?: number;
  resistanceTypes?: DamageType[];
  bonusDamageDice?: string;
  bonusDamageType?: DamageType;
  bonusDamageCondition?: SubclassDamageCond;
  onKillTempHp?: number;
  onHitPushFt?: number;
  onHitCondition?: {
    status: SubclassOnHitStatus;
    chance: number;
    duration?: number;
  };
  thornsDice?: string;
  thornsType?: DamageType;
  startTempHp?: number;
  startInvisible?: boolean;
  autoStabilize?: boolean;
  chaMelee?: boolean;
  superiorityDice?: boolean;
  shadowStep?: boolean;
  summonCompanion?: SubclassSummonTag;
  actionCooldownMult?: number;
}

export const SUBCLASS_DEFS: SubclassDef[] = [
  // =========================================================================
  // BARBARIAN (8) — PHB + Xanathar's + Tasha's + SCAG
  // =========================================================================
  {
    name: 'Path of the Berserker',
    ownerClass: 'barbarian',
    description: 'Frenzied strikes accelerate melee tempo (12% faster actions) and add +1d4 slashing on melee hits.',
    actionCooldownMult: 0.88,
    bonusDamageDice: '1d4',
    bonusDamageType: 'slashing',
    bonusDamageCondition: 'melee',
  },
  {
    name: 'Path of the Totem Warrior',
    ownerClass: 'barbarian',
    description: 'Bear Spirit wards grant Fire, Cold & Lightning resistance and +2 HP per level.',
    resistanceTypes: ['fire', 'cold', 'lightning'],
    hpPerLevelBonus: 2,
  },
  {
    name: 'Path of Wild Magic',
    ownerClass: 'barbarian',
    description: 'Unpredictable wild surges add +1d6 Force damage on your first hit each fight and +10 ft movement speed.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'force',
    bonusDamageCondition: 'first_hit',
    speedBonusFt: 10,
  },
  {
    name: 'Path of the Zealot',
    ownerClass: 'barbarian',
    description: 'Divine Fury channels +1d6 Radiant damage onto your melee attacks and auto-stabilizes you at 0 HP.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'radiant',
    bonusDamageCondition: 'melee',
    autoStabilize: true,
  },
  {
    name: 'Path of the Ancestral Guardian',
    ownerClass: 'barbarian',
    description: 'Spectral ancestors grant +1 AC, +2 Saving Throws, and start combat with +8 Temporary HP.',
    acBonus: 1,
    saveBonus: 2,
    startTempHp: 8,
  },
  {
    name: 'Path of the Storm Herald',
    ownerClass: 'barbarian',
    description: 'Crackling storm aura burns melee attackers for 1d4 Lightning thorns and grants Lightning resistance.',
    thornsDice: '1d4',
    thornsType: 'lightning',
    resistanceTypes: ['lightning'],
  },
  {
    name: 'Path of the Beast',
    ownerClass: 'barbarian',
    description: 'Bestial claws grant +10 ft speed, 10% faster melee swings, and +4 Temp HP on every kill.',
    speedBonusFt: 10,
    actionCooldownMult: 0.9,
    onKillTempHp: 4,
  },
  {
    name: 'Path of the Giant',
    ownerClass: 'barbarian',
    description: 'Titanic heft adds +1d4 Bludgeoning on melee hits and hurls struck enemies back 10 ft.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'bludgeoning',
    bonusDamageCondition: 'melee',
    onHitPushFt: 10,
  },

  // =========================================================================
  // BARD (8) — PHB + Xanathar's + Tasha's
  // =========================================================================
  {
    name: 'College of Lore',
    ownerClass: 'bard',
    description: 'Magical Secrets unlocks Counterspell & Fireball alongside +1 Spell Save DC.',
    bonusSpells: ['counterspell', 'fireball'],
    spellDcBonus: 1,
  },
  {
    name: 'College of Valor',
    ownerClass: 'bard',
    description: 'Combat Inspiration grants Medium Armor, Shields, Martial Weapons, and +1 AC.',
    bonusProfs: ['medium_armor', 'shields', 'martial_weapons'],
    acBonus: 1,
  },
  {
    name: 'College of Swords',
    ownerClass: 'bard',
    description: 'Blade Flourish grants Medium Armor, +10 ft speed, and pushes struck foes back 5 ft with +1d4 slashing.',
    bonusProfs: ['medium_armor'],
    speedBonusFt: 10,
    bonusDamageDice: '1d4',
    bonusDamageType: 'slashing',
    bonusDamageCondition: 'melee',
    onHitPushFt: 5,
  },
  {
    name: 'College of Glamour',
    ownerClass: 'bard',
    description: 'Mantle of Inspiration grants +8 starting Temp HP, +2 bonus healing, and unlocks Hypnotic Pattern.',
    startTempHp: 8,
    healBonus: 2,
    bonusSpells: ['hypnotic_pattern'],
  },
  {
    name: 'College of Whispers',
    ownerClass: 'bard',
    description: 'Psychic Blades infuse weapon hits with +1d6 Psychic damage and a 20% chance to Frighten foes.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'psychic',
    bonusDamageCondition: 'always',
    onHitCondition: { status: 'frightened', chance: 0.2, duration: 4 },
  },
  {
    name: 'College of Eloquence',
    ownerClass: 'bard',
    description: 'Unsettling Words boosts Spell Save DC by +2 and unlocks Hold Person.',
    spellDcBonus: 2,
    bonusSpells: ['hold_person'],
  },
  {
    name: 'College of Creation',
    ownerClass: 'bard',
    description: 'Animating Performance summons a dancing musical construct at battle start and grants +1 AC.',
    summonCompanion: 'echo',
    acBonus: 1,
  },
  {
    name: 'College of Spirits',
    ownerClass: 'bard',
    description: 'Tales from Beyond unlocks Guiding Bolt & Revivify and grants +4 Temp HP whenever a foe falls.',
    bonusSpells: ['guiding_bolt', 'revivify'],
    onKillTempHp: 4,
  },

  // =========================================================================
  // CLERIC (12) — Full PHB + Xanathar's + Tasha's
  // =========================================================================
  {
    name: 'Life Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor proficiency, Preserve Life AoE Channel Divinity, and +3 bonus HP on all healing spells.',
    bonusProfs: ['heavy_armor'],
    healBonus: 3,
    bonusSpells: ['bless', 'cure_wounds'],
  },
  {
    name: 'Light Domain',
    ownerClass: 'cleric',
    description: 'Unlocks Fireball & Guiding Bolt, and adds +1d4 Radiant damage to offensive spells.',
    bonusSpells: ['guiding_bolt', 'fireball'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'radiant',
    bonusDamageCondition: 'spell',
  },
  {
    name: 'War Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor & Martial Weapons proficiency plus +1d4 Radiant on melee weapon hits.',
    bonusProfs: ['heavy_armor', 'martial_weapons'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'radiant',
    bonusDamageCondition: 'melee',
  },
  {
    name: 'Tempest Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor & Martial Weapons, Lightning Channel Divinity, Shatter, and 1d6 Lightning melee thorns.',
    bonusProfs: ['heavy_armor', 'martial_weapons'],
    bonusSpells: ['shatter', 'chain_lightning'],
    thornsDice: '1d6',
    thornsType: 'lightning',
  },
  {
    name: 'Knowledge Domain',
    ownerClass: 'cleric',
    description: 'Unlocks Hold Person & Counterspell and grants +2 Initiative from divine foresight.',
    bonusSpells: ['hold_person', 'counterspell'],
    initBonus: 2,
  },
  {
    name: 'Nature Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor proficiency, unlocks Entangle & Thorn Whip, and resists Poison.',
    bonusProfs: ['heavy_armor'],
    bonusSpells: ['thorn_whip', 'entangle'],
    resistanceTypes: ['poison'],
  },
  {
    name: 'Trickery Domain',
    ownerClass: 'cleric',
    description: 'Invoke Duplicity spawns an illusory clone at battle start and unlocks Misty Step.',
    summonCompanion: 'echo',
    bonusSpells: ['misty_step'],
  },
  {
    name: 'Forge Domain',
    ownerClass: 'cleric',
    description: 'Blessing of the Forge grants Heavy Armor, +1 AC, and Fire resistance.',
    bonusProfs: ['heavy_armor'],
    acBonus: 1,
    resistanceTypes: ['fire'],
  },
  {
    name: 'Grave Domain',
    ownerClass: 'cleric',
    description: 'Circle of Mortality grants +3 healing, auto-stabilizes at 0 HP, and unlocks Revivify.',
    healBonus: 3,
    autoStabilize: true,
    bonusSpells: ['revivify'],
  },
  {
    name: 'Order Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor proficiency, unlocks Hold Person & Bless, and grants +1 Spell Save DC.',
    bonusProfs: ['heavy_armor'],
    bonusSpells: ['bless', 'hold_person'],
    spellDcBonus: 1,
  },
  {
    name: 'Peace Domain',
    ownerClass: 'cleric',
    description: 'Emboldening Bond grants +2 to Saving Throws, +2 bonus healing, and +6 starting Temp HP.',
    saveBonus: 2,
    healBonus: 2,
    startTempHp: 6,
  },
  {
    name: 'Twilight Domain',
    ownerClass: 'cleric',
    description: 'Heavy Armor & Martial Weapons, +3 Initiative, and +10 starting Temporary HP from Twilight Sanctuary.',
    bonusProfs: ['heavy_armor', 'martial_weapons'],
    initBonus: 3,
    startTempHp: 10,
  },

  // =========================================================================
  // DRUID (7) — PHB + Xanathar's + Tasha's
  // =========================================================================
  {
    name: 'Circle of the Land',
    ownerClass: 'druid',
    description: 'Natural Recovery grants Web & Haste plus +1 Spell Save DC.',
    bonusSpells: ['web', 'haste'],
    spellDcBonus: 1,
  },
  {
    name: 'Circle of the Moon',
    ownerClass: 'druid',
    description: 'Combat Wild Shape bolsters vitality (+2 HP/level, +1 AC, +8 starting Temp HP).',
    hpPerLevelBonus: 2,
    acBonus: 1,
    startTempHp: 8,
  },
  {
    name: 'Circle of Spores',
    ownerClass: 'druid',
    description: 'Halo of Spores deals 1d4 Necrotic thorns to melee attackers and adds +1d4 Poison to hits.',
    thornsDice: '1d4',
    thornsType: 'necrotic',
    bonusDamageDice: '1d4',
    bonusDamageType: 'poison',
    bonusDamageCondition: 'always',
  },
  {
    name: 'Circle of Dreams',
    ownerClass: 'druid',
    description: 'Balm of the Summer Court grants +3 bonus healing and unlocks Misty Step.',
    healBonus: 3,
    bonusSpells: ['misty_step'],
  },
  {
    name: 'Circle of the Shepherd',
    ownerClass: 'druid',
    description: 'Spirit Totem summons a loyal Spirit Wolf at battle start and grants +2 bonus healing.',
    summonCompanion: 'beast',
    healBonus: 2,
  },
  {
    name: 'Circle of Stars',
    ownerClass: 'druid',
    description: 'Starry Form unlocks Guiding Bolt and adds +1d4 Radiant damage to spell hits.',
    bonusSpells: ['guiding_bolt'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'radiant',
    bonusDamageCondition: 'spell',
  },
  {
    name: 'Circle of Wildfire',
    ownerClass: 'druid',
    description: 'Summons a Wildfire Spirit at battle start, resists Fire, and unlocks Fireball.',
    summonCompanion: 'wildfire',
    resistanceTypes: ['fire'],
    bonusSpells: ['fireball'],
  },

  // =========================================================================
  // FIGHTER (9) — PHB + Xanathar's + Tasha's + EGtW
  // =========================================================================
  {
    name: 'Battle Master',
    ownerClass: 'fighter',
    description: 'Grants 3 Superiority Dice (Short Rest) for Trip Attack (+1d8 & Prone) and Riposte maneuvers.',
    superiorityDice: true,
  },
  {
    name: 'Champion',
    ownerClass: 'fighter',
    description: 'Improved Critical expands weapon Critical Hit range to 19–20 and adds +1 HP per level.',
    critThreshold: 19,
    hpPerLevelBonus: 1,
  },
  {
    name: 'Eldritch Knight',
    ownerClass: 'fighter',
    description: 'Third-caster arcane martial — grants Spell Slots plus Shield, Magic Missile & Misty Step.',
    grantsThirdCaster: true,
    bonusSpells: ['fire_bolt', 'shield', 'magic_missile', 'misty_step'],
  },
  {
    name: 'Arcane Archer',
    ownerClass: 'fighter',
    description: 'Arcane Shot infuses ranged attacks with +1d6 Force damage and pushes targets 5 ft.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'force',
    bonusDamageCondition: 'ranged',
    onHitPushFt: 5,
  },
  {
    name: 'Cavalier',
    ownerClass: 'fighter',
    description: 'Unwavering Mark grants +1 AC, +10 ft charge speed, and 20% chance to knock struck foes Prone.',
    acBonus: 1,
    speedBonusFt: 10,
    onHitCondition: { status: 'prone', chance: 0.2 },
  },
  {
    name: 'Samurai',
    ownerClass: 'fighter',
    description: 'Fighting Spirit begins combat with +10 Temp HP and +2 Saving Throws.',
    startTempHp: 10,
    saveBonus: 2,
  },
  {
    name: 'Psi Warrior',
    ownerClass: 'fighter',
    description: 'Psionic Strike adds +1d6 Psychic damage to weapon hits and grants Psychic resistance.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'psychic',
    bonusDamageCondition: 'always',
    resistanceTypes: ['psychic'],
  },
  {
    name: 'Rune Knight',
    ownerClass: 'fighter',
    description: 'Giant’s Might grants +2 HP/level, Fire resistance, and +1d4 Fire damage on melee hits.',
    hpPerLevelBonus: 2,
    resistanceTypes: ['fire'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'fire',
    bonusDamageCondition: 'melee',
  },
  {
    name: 'Echo Knight',
    ownerClass: 'fighter',
    description: 'Manifest Echo spawns a shadowy Echo copy on your frontline at the start of every battle.',
    summonCompanion: 'echo',
  },

  // =========================================================================
  // MONK (9) — PHB + Xanathar's + Tasha's + Fizban's
  // =========================================================================
  {
    name: 'Way of the Open Hand',
    ownerClass: 'monk',
    description: 'Open Hand Technique pushes foes 10 ft on hit with a 25% chance to knock them Prone.',
    onHitPushFt: 10,
    onHitCondition: { status: 'prone', chance: 0.25 },
  },
  {
    name: 'Way of Shadow',
    ownerClass: 'monk',
    description: 'Grants Shadow Step (Short Rest teleport 30 ft to flank backline foes) and starts battles Invisible.',
    shadowStep: true,
    startInvisible: true,
  },
  {
    name: 'Way of the Four Elements',
    ownerClass: 'monk',
    description: 'Elemental attunement infuses strikes with +1d4 Fire damage and grants Fire & Cold resistance.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'fire',
    bonusDamageCondition: 'melee',
    resistanceTypes: ['fire', 'cold'],
  },
  {
    name: 'Way of Mercy',
    ownerClass: 'monk',
    description: 'Hands of Harm & Healing add +1d4 Necrotic on hits, 20% Poison chance, and +2 healing.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'necrotic',
    bonusDamageCondition: 'melee',
    onHitCondition: { status: 'poisoned', chance: 0.2, duration: 4 },
    healBonus: 2,
  },
  {
    name: 'Way of the Drunken Master',
    ownerClass: 'monk',
    description: 'Drunken Technique grants +1 AC, +10 ft movement speed, and +2 Initiative.',
    acBonus: 1,
    speedBonusFt: 10,
    initBonus: 2,
  },
  {
    name: 'Way of the Kensei',
    ownerClass: 'monk',
    description: 'Martial Weapons proficiency, Agile Parry (+1 AC), and expanded 19–20 Critical Hit range.',
    bonusProfs: ['martial_weapons'],
    acBonus: 1,
    critThreshold: 19,
  },
  {
    name: 'Way of the Sun Soul',
    ownerClass: 'monk',
    description: 'Radiant Sun Bolt infuses attacks with +1d4 Radiant damage and grants Radiant resistance.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'radiant',
    bonusDamageCondition: 'always',
    resistanceTypes: ['radiant'],
  },
  {
    name: 'Way of the Astral Self',
    ownerClass: 'monk',
    description: 'Arms of the Astral Self deal +1d6 Force damage on melee hits and grant +1 AC.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'force',
    bonusDamageCondition: 'melee',
    acBonus: 1,
  },
  {
    name: 'Way of the Ascendant Dragon',
    ownerClass: 'monk',
    description: 'Draconic Strike adds +1d4 Lightning damage, Lightning resistance, and 20% chance to Frighten.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'lightning',
    bonusDamageCondition: 'melee',
    resistanceTypes: ['lightning'],
    onHitCondition: { status: 'frightened', chance: 0.2, duration: 4 },
  },

  // =========================================================================
  // PALADIN (8) — PHB + Xanathar's + Tasha's + DMG
  // =========================================================================
  {
    name: 'Oath of Devotion',
    ownerClass: 'paladin',
    description: 'Sacred Weapon & Aura grant +2 Saving Throws, +2 bonus healing, and unlock Bless.',
    saveBonus: 2,
    healBonus: 2,
    bonusSpells: ['bless'],
  },
  {
    name: 'Oath of Vengeance',
    ownerClass: 'paladin',
    description: 'Vow of Enmity expands Crit range to 19–20, unlocks Hunter’s Mark & Misty Step.',
    critThreshold: 19,
    bonusSpells: ['hunters_mark', 'misty_step'],
  },
  {
    name: 'Oath of the Ancients',
    ownerClass: 'paladin',
    description: 'Aura of Warding grants Fire, Cold & Lightning resistance and unlocks Entangle.',
    resistanceTypes: ['fire', 'cold', 'lightning'],
    bonusSpells: ['entangle'],
  },
  {
    name: 'Oath of Conquest',
    ownerClass: 'paladin',
    description: 'Conquering Presence gives hits a 25% chance to Frighten foes and deals 1d4 Psychic thorns.',
    onHitCondition: { status: 'frightened', chance: 0.25, duration: 4 },
    thornsDice: '1d4',
    thornsType: 'psychic',
  },
  {
    name: 'Oath of Redemption',
    ownerClass: 'paladin',
    description: 'Rebuke the Violent deals 1d6 Radiant thorns to melee attackers, +1 AC, and +2 healing.',
    thornsDice: '1d6',
    thornsType: 'radiant',
    acBonus: 1,
    healBonus: 2,
  },
  {
    name: 'Oath of Glory',
    ownerClass: 'paladin',
    description: 'Aura of Alacrity grants +10 ft movement speed, +8 starting Temp HP, and unlocks Guiding Bolt.',
    speedBonusFt: 10,
    startTempHp: 8,
    bonusSpells: ['guiding_bolt'],
  },
  {
    name: 'Oath of the Watchers',
    ownerClass: 'paladin',
    description: 'Watcher’s Will grants +3 Initiative, +2 Saving Throws, and unlocks Counterspell.',
    initBonus: 3,
    saveBonus: 2,
    bonusSpells: ['counterspell'],
  },
  {
    name: 'Oathbreaker',
    ownerClass: 'paladin',
    description: 'Aura of Hate adds +1d6 Necrotic damage to melee hits and summons an Undead Thrall at battle start.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'necrotic',
    bonusDamageCondition: 'melee',
    summonCompanion: 'undead',
  },

  // =========================================================================
  // RANGER (8) — PHB + Xanathar's + Tasha's + Fizban's
  // =========================================================================
  {
    name: 'Hunter',
    ownerClass: 'ranger',
    description: 'Colossus Slayer deals +1d8 Piercing bonus damage against already-wounded enemies.',
    bonusDamageDice: '1d8',
    bonusDamageType: 'piercing',
    bonusDamageCondition: 'wounded_target',
  },
  {
    name: 'Gloom Stalker',
    ownerClass: 'ranger',
    description: 'Dread Ambusher grants +3 Initiative, starts combat Invisible, and adds +1d8 on your opening hit.',
    initBonus: 3,
    startInvisible: true,
    bonusDamageDice: '1d8',
    bonusDamageType: 'piercing',
    bonusDamageCondition: 'first_hit',
  },
  {
    name: 'Beast Master',
    ownerClass: 'ranger',
    description: 'Primal Companion spawns a loyal Wolf Beast on the battlefield at the start of every fight.',
    summonCompanion: 'beast',
  },
  {
    name: 'Horizon Walker',
    ownerClass: 'ranger',
    description: 'Planar Warrior converts momentum into +1d6 Force damage on hits and unlocks Misty Step.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'force',
    bonusDamageCondition: 'always',
    bonusSpells: ['misty_step'],
  },
  {
    name: 'Monster Slayer',
    ownerClass: 'ranger',
    description: 'Slayer’s Prey adds +1d6 Piercing against wounded foes and grants +2 Saving Throws.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'piercing',
    bonusDamageCondition: 'wounded_target',
    saveBonus: 2,
  },
  {
    name: 'Fey Wanderer',
    ownerClass: 'ranger',
    description: 'Dreadful Strikes add +1d4 Psychic damage on hits and unlock Misty Step.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'psychic',
    bonusDamageCondition: 'always',
    bonusSpells: ['misty_step'],
  },
  {
    name: 'Swarmkeeper',
    ownerClass: 'ranger',
    description: 'Gathered Swarm adds +1d4 Piercing on hits and pushes struck enemies 10 ft back.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'piercing',
    bonusDamageCondition: 'always',
    onHitPushFt: 10,
  },
  {
    name: 'Drakewarden',
    ownerClass: 'ranger',
    description: 'Summons a loyal Drake Companion at battle start and grants Fire resistance.',
    summonCompanion: 'drake',
    resistanceTypes: ['fire'],
  },

  // =========================================================================
  // ROGUE (9) — PHB + Xanathar's + Tasha's
  // =========================================================================
  {
    name: 'Thief',
    ownerClass: 'rogue',
    description: 'Fast Hands accelerates action tempo by 10% and grants +10 ft movement speed.',
    actionCooldownMult: 0.9,
    speedBonusFt: 10,
  },
  {
    name: 'Assassin',
    ownerClass: 'rogue',
    description: 'Assassinate starts battles Invisible with +2 Initiative and +1d8 Piercing on your opening strike.',
    startInvisible: true,
    initBonus: 2,
    bonusDamageDice: '1d8',
    bonusDamageType: 'piercing',
    bonusDamageCondition: 'first_hit',
  },
  {
    name: 'Arcane Trickster',
    ownerClass: 'rogue',
    description: 'Third-caster illusionist — grants arcane Spell Slots plus Shield, Misty Step & Greater Invisibility.',
    grantsThirdCaster: true,
    bonusSpells: ['minor_illusion', 'shield', 'misty_step', 'greater_invisibility'],
  },
  {
    name: 'Inquisitive',
    ownerClass: 'rogue',
    description: 'Insightful Fighting expands Critical Hit range to 19–20 and adds +2 Initiative.',
    critThreshold: 19,
    initBonus: 2,
  },
  {
    name: 'Mastermind',
    ownerClass: 'rogue',
    description: 'Master of Tactics grants +2 Saving Throws and +10% faster action cadence.',
    saveBonus: 2,
    actionCooldownMult: 0.9,
  },
  {
    name: 'Scout',
    ownerClass: 'rogue',
    description: 'Skirmisher mobility grants +15 ft movement speed and +1 AC.',
    speedBonusFt: 15,
    acBonus: 1,
  },
  {
    name: 'Swashbuckler',
    ownerClass: 'rogue',
    description: 'Fancy Footwork grants +3 Initiative, +5 ft speed, and +1d4 Slashing on melee hits.',
    initBonus: 3,
    speedBonusFt: 5,
    bonusDamageDice: '1d4',
    bonusDamageType: 'slashing',
    bonusDamageCondition: 'melee',
  },
  {
    name: 'Phantom',
    ownerClass: 'rogue',
    description: 'Wails from the Grave add +1d6 Necrotic on wounded foes and grant +5 Temp HP on kills.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'necrotic',
    bonusDamageCondition: 'wounded_target',
    onKillTempHp: 5,
  },
  {
    name: 'Soulknife',
    ownerClass: 'rogue',
    description: 'Psychic Blades deal +1d6 Psychic damage on hits and resist Psychic damage.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'psychic',
    bonusDamageCondition: 'always',
    resistanceTypes: ['psychic'],
  },

  // =========================================================================
  // SORCERER (7) — PHB + Xanathar's + Tasha's
  // =========================================================================
  {
    name: 'Draconic Bloodline',
    ownerClass: 'sorcerer',
    description: 'Draconic Resilience grants +1 AC, +1 HP/level, Fire resistance, and +1d4 Fire on spell hits.',
    acBonus: 1,
    hpPerLevelBonus: 1,
    resistanceTypes: ['fire'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'fire',
    bonusDamageCondition: 'spell',
  },
  {
    name: 'Wild Magic',
    ownerClass: 'sorcerer',
    description: 'Tides of Chaos expands spell/attack Crits to 19–20 and adds +1 Spell Save DC.',
    critThreshold: 19,
    spellDcBonus: 1,
  },
  {
    name: 'Storm Sorcery',
    ownerClass: 'sorcerer',
    description: 'Tempestuous Magic resists Lightning, unlocks Shatter, and pushes spell targets 5 ft.',
    resistanceTypes: ['lightning'],
    bonusSpells: ['shatter'],
    onHitPushFt: 5,
  },
  {
    name: 'Divine Soul',
    ownerClass: 'sorcerer',
    description: 'Favored by the Gods unlocks Healing Word & Guiding Bolt with +2 bonus healing and +1 Save.',
    bonusSpells: ['healing_word', 'guiding_bolt'],
    healBonus: 2,
    saveBonus: 1,
  },
  {
    name: 'Shadow Magic',
    ownerClass: 'sorcerer',
    description: 'Strength of the Grave auto-stabilizes at 0 HP and starts battles Invisible.',
    autoStabilize: true,
    startInvisible: true,
  },
  {
    name: 'Aberrant Mind',
    ownerClass: 'sorcerer',
    description: 'Psionic Sorcery grants Psychic resistance, +1 Spell DC, and +1d4 Psychic on spell hits.',
    resistanceTypes: ['psychic'],
    spellDcBonus: 1,
    bonusDamageDice: '1d4',
    bonusDamageType: 'psychic',
    bonusDamageCondition: 'spell',
  },
  {
    name: 'Clockwork Soul',
    ownerClass: 'sorcerer',
    description: 'Bastion of Law starts combat with +10 Temp HP and unlocks Shield & Counterspell.',
    startTempHp: 10,
    bonusSpells: ['shield', 'counterspell'],
  },

  // =========================================================================
  // WARLOCK (8) — PHB + Xanathar's + Tasha's + Van Richten's
  // =========================================================================
  {
    name: 'The Fiend',
    ownerClass: 'warlock',
    description: 'Dark One’s Blessing grants +7 Temp HP on every kill, resists Fire, and unlocks Fireball.',
    onKillTempHp: 7,
    resistanceTypes: ['fire'],
    bonusSpells: ['fireball'],
  },
  {
    name: 'The Great Old One',
    ownerClass: 'warlock',
    description: 'Eldritch telepathy grants Psychic resistance, +1 Spell DC, and 20% chance to Frighten on hit.',
    resistanceTypes: ['psychic'],
    spellDcBonus: 1,
    onHitCondition: { status: 'frightened', chance: 0.2, duration: 4 },
  },
  {
    name: 'The Archfey',
    ownerClass: 'warlock',
    description: 'Fey Presence starts battles Invisible, unlocks Misty Step & Hypnotic Pattern.',
    startInvisible: true,
    bonusSpells: ['misty_step', 'hypnotic_pattern'],
  },
  {
    name: 'The Hexblade',
    ownerClass: 'warlock',
    description: 'Grants Martial Weapons, Medium Armor & Shields, CHA-empowered melee strikes, and 19–20 Crits.',
    bonusProfs: ['martial_weapons', 'medium_armor', 'shields'],
    chaMelee: true,
    critThreshold: 19,
  },
  {
    name: 'The Celestial',
    ownerClass: 'warlock',
    description: 'Healing Light unlocks Healing Word & Guiding Bolt with +3 bonus healing and Radiant resistance.',
    bonusSpells: ['healing_word', 'guiding_bolt'],
    healBonus: 3,
    resistanceTypes: ['radiant'],
  },
  {
    name: 'The Fathomless',
    ownerClass: 'warlock',
    description: 'Tentacle of the Deeps resists Cold, adds +1d4 Cold on hits, and pushes foes 5 ft.',
    resistanceTypes: ['cold'],
    bonusDamageDice: '1d4',
    bonusDamageType: 'cold',
    bonusDamageCondition: 'always',
    onHitPushFt: 5,
  },
  {
    name: 'The Genie',
    ownerClass: 'warlock',
    description: 'Genie’s Wrath adds +1d6 Fire damage to your first hit each fight and resists Fire.',
    bonusDamageDice: '1d6',
    bonusDamageType: 'fire',
    bonusDamageCondition: 'first_hit',
    resistanceTypes: ['fire'],
  },
  {
    name: 'The Undead',
    ownerClass: 'warlock',
    description: 'Form of Dread grants +8 starting Temp HP, Necrotic resistance, and 25% chance to Frighten on hit.',
    startTempHp: 8,
    resistanceTypes: ['necrotic'],
    onHitCondition: { status: 'frightened', chance: 0.25, duration: 4 },
  },

  // =========================================================================
  // WIZARD (11) — Full PHB (all 8 Schools) + Xanathar's + Tasha's + EGtW
  // =========================================================================
  {
    name: 'School of Evocation',
    ownerClass: 'wizard',
    description: 'Sculpt Spells & Empowered Evocation add +1d4 Force damage to all offensive spells and unlock Fireball.',
    bonusDamageDice: '1d4',
    bonusDamageType: 'force',
    bonusDamageCondition: 'spell',
    bonusSpells: ['fireball'],
  },
  {
    name: 'School of Abjuration',
    ownerClass: 'wizard',
    description: 'Arcane Ward begins every battle with +12 Temporary HP and unlocks Shield & Counterspell.',
    startTempHp: 12,
    bonusSpells: ['shield', 'counterspell'],
  },
  {
    name: 'School of Conjuration',
    ownerClass: 'wizard',
    description: 'Benign Transposition summons an Arcane Construct at battle start and unlocks Misty Step & Web.',
    summonCompanion: 'echo',
    bonusSpells: ['misty_step', 'web'],
  },
  {
    name: 'School of Divination',
    ownerClass: 'wizard',
    description: 'Portent grants +3 Initiative, +1 Spell Save DC, and +2 to all Saving Throws.',
    initBonus: 3,
    spellDcBonus: 1,
    saveBonus: 2,
  },
  {
    name: 'School of Enchantment',
    ownerClass: 'wizard',
    description: 'Hypnotic Gaze boosts Spell Save DC by +2 and unlocks Hold Person & Hypnotic Pattern.',
    spellDcBonus: 2,
    bonusSpells: ['hold_person', 'hypnotic_pattern'],
  },
  {
    name: 'School of Illusion',
    ownerClass: 'wizard',
    description: 'Illusory Self starts combat Invisible with +1 AC and unlocks Greater Invisibility.',
    startInvisible: true,
    acBonus: 1,
    bonusSpells: ['greater_invisibility'],
  },
  {
    name: 'School of Necromancy',
    ownerClass: 'wizard',
    description: 'Grim Harvest restores +6 Temp HP on kills, resists Necrotic, and summons an Undead Thrall.',
    onKillTempHp: 6,
    resistanceTypes: ['necrotic'],
    summonCompanion: 'undead',
  },
  {
    name: 'School of Transmutation',
    ownerClass: 'wizard',
    description: 'Transmuter’s Stone grants +10 ft speed, +2 Saving Throws, and unlocks Haste.',
    speedBonusFt: 10,
    saveBonus: 2,
    bonusSpells: ['haste'],
  },
  {
    name: 'War Magic',
    ownerClass: 'wizard',
    description: 'Tactical Wit & Arcane Deflection grant +2 AC, +2 Saving Throws, and +3 Initiative.',
    acBonus: 2,
    saveBonus: 2,
    initBonus: 3,
  },
  {
    name: 'Bladesinging',
    ownerClass: 'wizard',
    description: 'Bladesong grants Light Armor, +2 AC, +10 ft movement speed, and unlocks Shield & Haste.',
    bonusProfs: ['light_armor'],
    acBonus: 2,
    speedBonusFt: 10,
    bonusSpells: ['shield', 'haste'],
  },
  {
    name: 'Chronurgy Magic',
    ownerClass: 'wizard',
    description: 'Temporal Awareness grants +4 Initiative, 10% faster action cadence, and unlocks Haste.',
    initBonus: 4,
    actionCooldownMult: 0.9,
    bonusSpells: ['haste'],
  },
];

export const SUBCLASS_BY_NAME: Record<string, SubclassDef> = Object.fromEntries(
  SUBCLASS_DEFS.map((d) => [d.name, d]),
);

export const CLASS_SUBCLASSES_MAP: Record<SubclassOwnerClassId, string[]> = {
  barbarian: [],
  bard: [],
  cleric: [],
  druid: [],
  fighter: [],
  monk: [],
  paladin: [],
  ranger: [],
  rogue: [],
  sorcerer: [],
  warlock: [],
  wizard: [],
};

for (const def of SUBCLASS_DEFS) {
  CLASS_SUBCLASSES_MAP[def.ownerClass].push(def.name);
}

export function getSubclassDef(subclassName: string | null | undefined): SubclassDef | undefined {
  if (!subclassName) return undefined;
  return SUBCLASS_BY_NAME[subclassName];
}
