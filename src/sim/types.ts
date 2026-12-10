export type LawAxis = 'lawful' | 'neutral' | 'chaotic';
export type MoralAxis = 'good' | 'neutral' | 'evil';

export interface Alignment {
  law: LawAxis;
  moral: MoralAxis;
}

export interface RngLike {
  chance(): number;
}

export type AbilityScore = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type DamageType =
  | 'slashing'
  | 'piercing'
  | 'bludgeoning'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'acid'
  | 'poison'
  | 'necrotic'
  | 'radiant'
  | 'psychic'
  | 'force'
  | 'thunder';

export type Team = 'hero' | 'enemy';

export type UnitState =
  | 'idle'
  | 'moving'
  | 'pending'
  | 'casting'
  | 'downed'
  | 'stable'
  | 'dead';

export type Archetype =
  | 'frontliner'
  | 'support'
  | 'skirmisher'
  | 'caster'
  | 'bruiser'
  | 'sniper'
  | 'flanker'
  | 'leader'
  | 'boss';

export type VisualKind =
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
  | 'wizard'
  | 'goblin_bruiser'
  | 'goblin_archer'
  | 'goblin_shaman'
  | 'hobgoblin_captain'
  | 'bugbear_warchief'
  | 'dire_wolf'
  | 'skeleton_warrior'
  | 'skeleton_archer'
  | 'orc_berserker'
  | 'giant_spider'
  | 'bandit_raider'
  | 'cultist_mage'
  | 'gnoll_hunter'
  | 'undead_knight'
  | 'stone_golem'
  | 'fiend_warden'
  | 'boss_warchief'
  | 'boss_dreadlord'
  | 'boss_archwarlord';

export type OffhandFreq = 'never' | 'rare' | 'balanced' | 'often' | 'always';

export type EnemyTraitId =
  | 'anti_mage_ward'
  | 'phalanx_bulwark'
  | 'skirmisher_evasion'
  | 'sniper_hunter'
  | 'armor_shredder'
  | 'regenerator'
  | 'pack_frenzy'
  | 'spell_absorber'
  | 'reckless_cleaver'
  | 'undead_fortitude';

export type TraitId =
  | 'stalwart'
  | 'glory_hound'
  | 'opportunist'
  | 'trigger_happy'
  | 'over_preparer'
  | 'self_preservationist'
  | 'protector'
  | 'methodical'
  | 'none';

export type AiBias = 'aggressive' | 'balanced' | 'protective';
export type ResourceStance = 'unleash' | 'balanced' | 'conserve';
export type SubclassOrigin = 'unbound' | 'matching' | 'cross_class';

export type AbilityTag =
  | 'damage'
  | 'heal'
  | 'buff'
  | 'control'
  | 'finisher'
  | 'highSlot'
  | 'defensive'
  | 'summon'
  | 'peel'
  | 'disengage'
  | 'aoe';

export type StatusKind =
  | 'blessed'
  | 'hasted'
  | 'lethargic'
  | 'restrained'
  | 'prone'
  | 'shielded'
  | 'leadership'
  | 'enraged'
  | 'dodging'
  | 'disengaged'
  | 'burning'
  | 'poisoned'
  | 'frightened'
  | 'stunned'
  | 'raging'
  | 'invisible'
  | 'marked'
  | 'banished'
  | 'grievous_wounds'
  | 'potion_sickness';

export interface Vec2 {
  x: number;
  y: number;
}

export type SpellSlotLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface ClassChargePool {
  cur: number;
  max: number;
  restType: 'short' | 'long';
  label?: string;
}

export interface AbilityDef {
  id: string;
  name: string;
  kind: 'weapon' | 'spell' | 'feature';
  economy: 'action' | 'bonus' | 'reaction';
  slotLevel: 0 | SpellSlotLevel;
  rangeFt: number;
  reachFt: number;
  isRanged: boolean;
  concentration: boolean;
  windup: number;
  targeting: 'enemy' | 'ally' | 'self' | 'point-aoe' | 'cone' | 'multi-ally';
  aoe?: {
    shape: 'circle' | 'cone';
    radius: number;
    angleDeg?: number;
  };
  tags: AbilityTag[];
  baseWeight: number;
  avgDmg: number;
  effect: string;
  perFightLimit?: number;
  chargeKey?: string;
  restType?: 'short' | 'long';
  cooldownTurns?: number;
  minTurn?: number;
  attackBonus?: number;
  damageDice?: string;
  damageType?: DamageType;
  saveAbility?: AbilityScore;
  saveDc?: number;
  healDice?: string;
  healFlat?: number;
  multiattack?: number;
  critMin?: number;
  statusEffect?: StatusKind;
  statusDuration?: number;
  knockbackFt?: number;
  description: string;
}

export interface StatusEffect {
  id: string;
  kind: StatusKind;
  sourceId: string;
  expiresAt: number;
  concentrationOf?: string;
  stacks?: number;
}

export interface PendingAction {
  abilityId: string;
  targetId?: string;
  point?: Vec2;
  dir?: Vec2;
  startedAt: number;
  economy: 'action' | 'bonus';
  isExtraAttack?: boolean;
}

export interface SlotPool {
  max: number;
  cur: number;
}

export interface UnitSlots {
  1: SlotPool;
  2: SlotPool;
  3: SlotPool;
  4?: SlotPool;
  5?: SlotPool;
  6?: SlotPool;
}

export interface Unit {
  id: string;
  name: string;
  displayTitle: string;
  classOrKind: string;
  visualKind: VisualKind;
  team: Team;
  archetype: Archetype;
  stats: Record<AbilityScore, number>;
  saveProfs: AbilityScore[];
  prof: number;
  maxHp: number;
  baseMaxHp: number;
  hp: number;
  tempHp?: number;
  ac: number;
  speedFt: number;
  radius: number;
  pos: Vec2;
  facing: number;
  state: UnitState;
  timer: number;
  basePeriod: number;
  slots: UnitSlots;
  concentration: { spellId: string; spellName: string; effectIds: string[] } | null;
  reactionAvailable: boolean;
  statuses: StatusEffect[];
  deathSaves: { s: number; f: number };
  trait: TraitId;
  alignment: Alignment | null;
  aiBias?: AiBias;
  abilities: AbilityDef[];
  perFightUses: Record<string, number>;
  abilityLastTurn: Record<string, number>;
  turnsTaken: number;
  sneakUsedThisTurn: boolean;
  martialAdvantageUsedThisTurn: boolean;
  surpriseUsed: boolean;
  skipNextTurn: boolean;
  pendingAction: PendingAction | null;
  windupRemaining: number;
  windupDuration: number;
  vetoedThisTurn: string[];
  desiredPoint: Vec2;
  isBoss: boolean;
  legendary?: {
    resist: number;
    maxResist: number;
    actionTimer: number;
    actionPeriod: number;
    phase2Triggered: boolean;
  };
  initBonus: number;
  initRoll: number | null;
  spellAttackBonus?: number;
  spellSaveDc?: number;
  resistances?: DamageType[];
  immunities?: DamageType[];
  vulnerabilities?: DamageType[];
  itemSaveBonus?: number;
  healWeightMult?: number;
  suppressMelee?: boolean;
  cursedLockMelee?: boolean;
  attackersDisadvantage?: boolean;
  extraWeaponDmgDice?: string;
  extraWeaponDmgType?: DamageType;
  stagedBuffs?: string[];
  heroCharacterId?: string;
  classId?: string;
  subclassName?: string | null;
  subclassOrigin?: SubclassOrigin;
  isLegendary?: boolean;
  epithet?: string;
  fightingStyle?: string;
  feats?: string[];
  sneakDice?: number;
  extraAttacks?: number;
  nonProficientArmor?: boolean;
  agonyStacks?: number;
  actionsThisFight?: number;
  spellsCastThisFight?: number;
  bloodrushUsed?: boolean;
  isShadowDecoy?: boolean;
  classCharges?: Record<string, ClassChargePool>;
  quickBelt?: Array<{ id: string; name: string; effect: string; summary: string; costGold: number } | null>;
  potionsDrunkThisFight?: number;
  legendaryEffects?: string[];
  arcaneBacklashAura?: boolean;
  ignoreRangedMeleeDisadv?: boolean;
  immuneProneRestrained?: boolean;
  physicalDmgReduction?: number;
  concAdvantage?: boolean;
  timeSlipUsed?: boolean;
  firstStrikeSurgeUsed?: boolean;
  bastionReflectUsedThisCycle?: boolean;
  lathanderRebirthUsed?: boolean;
  kelemvorDeathSaveUsed?: boolean;
  baneKillStacks?: number;
  tiamatCycleIdx?: number;
  justiceMarked?: boolean;
  quirks?: string[];
  subclassFirstHitUsed?: boolean;
  bahamutSwapUsed?: boolean;
  raceId?: string;
  skills?: string[];
  expertise?: string[];
  relentlessEnduranceUsed?: boolean;
  /** Off-hand weapon usage frequency configured at Camp Sites */
  offhandFreq?: OffhandFreq;
  offhandExtraDmgDice?: string;
  offhandExtraDmgType?: DamageType;
  offhandCritMin?: number;
  offhandOnHitStatus?: { kind: StatusKind; chance: number; duration: number };
  /** Defined enemy tactical strengths/weaknesses & unique boss identities */
  enemyTraits?: EnemyTraitId[];
  tacticalNote?: string;
  bossKind?: 'warchief' | 'dreadlord' | 'archwarlord';
  bossPhase1Name?: string;
  bossPhase2Name?: string;
  bossLegActionName?: string;
  regenSuppressedUntil?: number;
  /** Equipment & attunement synergy hooks */
  lifestealPct?: number;
  regenPerCycle?: number;
  thornsDamage?: number;
  thornsDamageType?: DamageType;
  onHitStatuses?: Array<{ kind: StatusKind; chance: number; duration: number }>;
  spellDamageBonus?: number;
  healingBonus?: number;
  killActionSurge?: number;
  killHeal?: number;
  spellSlotRefundChance?: number;
  bonusDamageVsStatuses?: Array<{ status: StatusKind; dice: string; damageType?: DamageType }>;
  critExtraDice?: string;
  critImmune?: boolean;
  auraAllyAc?: number;
  auraAllyDamage?: number;
  /** Damage-type synergy & combo item hooks */
  damageTypeHitScaleBonuses?: Array<{
    damageType: DamageType;
    perHitDamage: number;
    cap?: number;
    triggerOn: 'any' | 'matching';
  }>;
  damageTypeKillGolds?: Array<{ damageType: DamageType; gold: number }>;
  damageTypeOnHitEchoes?: Array<{
    triggerType: DamageType;
    bonusDice: string;
    bonusType: DamageType;
    aoeRadius?: number;
  }>;
  damageTypeHealOnHits?: Array<{
    damageType: DamageType;
    healFlat: number;
    target?: 'self' | 'lowest_ally';
  }>;
  damageTypeTimerSurges?: Array<{ damageType: DamageType; surgePct: number }>;
  acidAcShred?: number;
  bludgeoningAcShred?: number;
  psychicFractureStacks?: number;
}

export interface Summon {
  id: string;
  ownerId: string;
  team: Team;
  kind: 'spiritual_weapon';
  name: string;
  pos: Vec2;
  expiresAt: number;
  attackBonus: number;
  damageDice: string;
  damageType: DamageType;
}

export interface Zone {
  id: string;
  ownerId: string;
  team: Team;
  kind: 'web';
  pos: Vec2;
  radius: number;
  expiresAt: number;
  saveDc: number;
  concentrationOf?: string;
}

export interface Telegraph {
  id: string;
  ownerId: string;
  abilityId: string;
  name: string;
  shape: 'cone' | 'circle';
  origin: Vec2;
  dir: Vec2;
  radius: number;
  angleDeg: number;
  startAt: number;
  resolveAt: number;
  saveAbility: AbilityScore;
  saveDc: number;
  damageDice: string;
  damageType: DamageType;
}

export interface AIOptionScore {
  abilityId: string;
  abilityName: string;
  targetId?: string;
  targetName?: string;
  weight: number;
  pct: number;
}

export type CalloutStyle = 'normal' | 'gold' | 'crit' | 'danger';

export type SimEvent =
  | {
      t: number;
      type: 'INITIATIVE_ROLLED';
      unitId: string;
      unitName: string;
      roll: number;
      bonus: number;
      total: number;
      startTimer: number;
    }
  | {
      t: number;
      type: 'AI_DECISION';
      unitId: string;
      unitName: string;
      economy: 'action' | 'bonus';
      chosenAbilityId: string;
      chosenName: string;
      topOptions: AIOptionScore[];
    }
  | {
      t: number;
      type: 'CAST_WINDUP_START';
      unitId: string;
      unitName: string;
      team: Team;
      abilityId: string;
      abilityName: string;
      duration: number;
    }
  | {
      t: number;
      type: 'CAST_WINDUP_CANCELLED';
      unitId: string;
      abilityId: string;
      reason: string;
    }
  | {
      t: number;
      type: 'SPELL_CAST';
      unitId: string;
      unitName: string;
      abilityId: string;
      abilityName: string;
      slotLevel: number;
      targetId?: string;
      point?: Vec2;
      aoeRadius?: number;
    }
  | {
      t: number;
      type: 'CALLOUT';
      unitId?: string;
      team?: Team;
      text: string;
      style: CalloutStyle;
      isWindup?: boolean;
      isBanner?: boolean;
    }
  | {
      t: number;
      type: 'ATTACK_ROLLED';
      attackerId: string;
      attackerName: string;
      targetId: string;
      targetName: string;
      weaponName: string;
      rolls: number[];
      kept: number;
      blessBonus: number;
      bonus: number;
      total: number;
      ac: number;
      advState: 'adv' | 'dis' | 'normal';
      result: 'hit' | 'miss' | 'crit' | 'nat1';
    }
  | {
      t: number;
      type: 'SAVE_ROLLED';
      unitId: string;
      unitName: string;
      ability: AbilityScore;
      roll: number;
      blessBonus: number;
      bonus: number;
      total: number;
      dc: number;
      success: boolean;
      sourceName: string;
    }
  | {
      t: number;
      type: 'DAMAGE_DEALT';
      sourceId: string;
      sourceName: string;
      targetId: string;
      targetName: string;
      amount: number;
      damageType: DamageType;
      isCrit?: boolean;
      extraNote?: string;
    }
  | {
      t: number;
      type: 'HEALED';
      sourceId: string;
      sourceName: string;
      targetId: string;
      targetName: string;
      amount: number;
      spellName: string;
    }
  | {
      t: number;
      type: 'STATUS_APPLIED';
      unitId: string;
      unitName: string;
      kind: StatusKind;
      sourceId: string;
    }
  | {
      t: number;
      type: 'STATUS_EXPIRED';
      unitId: string;
      unitName: string;
      kind: StatusKind;
    }
  | {
      t: number;
      type: 'CONCENTRATION_STARTED';
      unitId: string;
      unitName: string;
      spellId: string;
      spellName: string;
    }
  | {
      t: number;
      type: 'CONCENTRATION_BROKEN';
      unitId: string;
      unitName: string;
      spellId: string;
      spellName: string;
      reason: string;
    }
  | {
      t: number;
      type: 'REACTION_TRIGGERED';
      unitId: string;
      unitName: string;
      reactionName: string;
      triggerDesc: string;
      mitigated?: number;
    }
  | {
      t: number;
      type: 'LEGENDARY_ACTION';
      unitId: string;
      unitName: string;
      actionName: string;
      detail: string;
    }
  | {
      t: number;
      type: 'LEGENDARY_RESISTANCE';
      unitId: string;
      unitName: string;
      sourceName: string;
      remaining: number;
    }
  | {
      t: number;
      type: 'TELEGRAPH_START';
      telegraph: Telegraph;
    }
  | {
      t: number;
      type: 'TELEGRAPH_RESOLVE';
      telegraphId: string;
      ownerId: string;
      name: string;
    }
  | {
      t: number;
      type: 'PROJECTILE';
      from: Vec2;
      to: Vec2;
      kind: 'arrow' | 'firebolt' | 'dagger' | 'fireball' | 'sacred_flame';
      targetId?: string;
      aoeRadius?: number;
    }
  | {
      t: number;
      type: 'ZONE_CREATED';
      zone: Zone;
    }
  | {
      t: number;
      type: 'ZONE_REMOVED';
      zoneId: string;
    }
  | {
      t: number;
      type: 'SUMMON_CREATED';
      summon: Summon;
    }
  | {
      t: number;
      type: 'SUMMON_REMOVED';
      summonId: string;
    }
  | {
      t: number;
      type: 'UNIT_DOWNED';
      unitId: string;
      unitName: string;
      team: Team;
    }
  | {
      t: number;
      type: 'UNIT_DIED';
      unitId: string;
      unitName: string;
      team: Team;
    }
  | {
      t: number;
      type: 'UNIT_REVIVED';
      unitId: string;
      unitName: string;
      hp: number;
    }
  | {
      t: number;
      type: 'DEATH_SAVE_ROLLED';
      unitId: string;
      unitName: string;
      roll: number;
      outcome: 'success' | 'fail' | 'crit_fail' | 'nat20';
      successes: number;
      failures: number;
    }
  | {
      t: number;
      type: 'PHASE_CHANGE';
      unitId: string;
      unitName: string;
      phaseName: string;
    }
  | {
      t: number;
      type: 'INSPIRATION_REROLL';
      unitId: string;
      unitName: string;
      vetoedName: string;
      newName: string;
      chargesLeft: number;
      roll: number;
    }
  | {
      t: number;
      type: 'AI_BLUNDER';
      unitId: string;
      unitName: string;
      text: string;
      severity: number;
    }
  | {
      t: number;
      type: 'SUDDEN_DEATH';
      stacks: number;
      damageMult: number;
      healMult: number;
    }
  | {
      t: number;
      type: 'COMBAT_END';
      result: 'victory' | 'defeat';
      duration: number;
    };

export type EncounterId =
  | 'wave1'
  | 'wave2'
  | 'goblin_patrol'
  | 'skirmish'
  | 'elite_pack'
  | 'miniboss'
  // Expanded Act 1 Variety
  | 'act1_opener_kobolds'
  | 'act1_opener_bandits'
  | 'act1_opener_spiders'
  | 'act1_opener_undead'
  | 'act1_opener_gnolls'
  | 'act1_orc_raiders'
  | 'act1_bandit_company'
  | 'act1_spider_brood'
  | 'act1_barrow_undead'
  | 'act1_elite_ogre'
  | 'act1_elite_gnoll_pack'
  // Act 2 Variety
  | 'act2_skirmish'
  | 'act2_cult_coven'
  | 'act2_mire_stalkers'
  | 'act2_orc_reavers'
  | 'act2_elite'
  | 'act2_elite_golem'
  | 'act2_boss'
  // Act 3 Variety
  | 'act3_skirmish'
  | 'act3_infernal_vanguard'
  | 'act3_astral_raiders'
  | 'act3_elite'
  | 'act3_elite_titans'
  | 'act3_boss'
  // Endless & Event Ambushes
  | 'endless_wave'
  | 'mimic_ambush'
  | 'toll_bandits'
  | 'kobold_warren'
  | 'undead_crypt';

export interface EncounterDef {
  id: EncounterId;
  name: string;
  subtitle: string;
  enemies: Array<{
    templateId: string;
    pos: Vec2;
    label?: string;
  }>;
}
