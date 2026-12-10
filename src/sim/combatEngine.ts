import type { BlessingId } from '../data/blessings.ts';
import { HERO_TEMPLATES } from '../data/classes.ts';
import { ENCOUNTERS } from '../data/encounters.ts';
import { ENEMY_TEMPLATES } from '../data/enemies.ts';
import { getSubclassDef } from '../data/subclasses.ts';
import { chooseAction, computeDesiredPoint, type CandidateAction } from './ai.ts';
import { SeededRng } from './dice.ts';
import {
  DIFFICULTIES,
  type DifficultyConfig,
  type DifficultyId,
} from './difficulty.ts';
import {
  ARENA_BOUNDS,
  clamp,
  clampToArena,
  dist,
  edgeDistance,
  edgeDistanceToPoint,
  effectiveAc,
  getUnitMeleeReach,
  hasAllyWithinEdgeOf,
  hasStatus,
  isConscious,
  mod,
  pointInCone,
  rollAttack,
  rollSave,
} from './rules5e.ts';
import type {
  AbilityDef,
  DamageType,
  EncounterId,
  ResourceStance,
  SimEvent,
  StatusEffect,
  StatusKind,
  Summon,
  Telegraph,
  Unit,
  Vec2,
  Zone,
} from './types.ts';

let nextUid = 1;
function uid(prefix: string): string {
  return `${prefix}_${nextUid++}`;
}

export class CombatEngine {
  public readonly encounterId: EncounterId;
  public readonly seed: number;
  public readonly difficulty: DifficultyId;
  public readonly difficultyConfig: DifficultyConfig;
  public readonly blessings: BlessingId[];
  public readonly resourceStance: ResourceStance;
  public readonly rng: SeededRng;

  public phase: 'staging' | 'combat' | 'victory' | 'defeat' = 'staging';
  public time = 0;
  public units: Unit[] = [];
  public summons: Summon[] = [];
  public zones: Zone[] = [];
  public telegraphs: Telegraph[] = [];
  public inspiration = { cur: 2, max: 2 };
  public fatigueStacks = 0;

  private events: SimEvent[] = [];
  private nextRoundRefresh = 6;
  private prevWithinReach = new Set<string>();
  private unitInWeb = new Set<string>();
  private heroOrderIds: string[] = [];
  private mercyUsedByUnit = new Set<string>();
  private fortuneRerollUsed = new Set<string>();
  private myrkulHarvestStacks = 0;
  private readonly actNumber: 1 | 2 | 3;
  private readonly endlessWave: number;
  private readonly endlessHazard: string;
  private readonly startingGold: number;
  private enemyDamageScale = 1;
  private initialEnemyCount = 0;
  private initialEnemyTotalHp = 0;
  private reinforcementsSpawned = false;
  private dominionBonusUsedThisTurn = new Set<string>();
  private cycleCount = 0;
  private bahamutPartyActions = 0;
  private deneirGlyphTriggered = false;
  private amaunatorNoonTriggered = false;
  private aurilHeroChillCleared = false;
  private rimeChilledUnits = new Set<string>();
  /** Per-battle count of times the party has dealt each 5e damage type (powers combo payoffs!) */
  public partyDamageTypeHits: Record<DamageType, number> = {
    slashing: 0,
    piercing: 0,
    bludgeoning: 0,
    fire: 0,
    cold: 0,
    lightning: 0,
    acid: 0,
    poison: 0,
    necrotic: 0,
    radiant: 0,
    psychic: 0,
    force: 0,
    thunder: 0,
  };
  /** Per-battle count of enemies killed by each 5e damage type */
  public partyDamageTypeKills: Record<DamageType, number> = {
    slashing: 0,
    piercing: 0,
    bludgeoning: 0,
    fire: 0,
    cold: 0,
    lightning: 0,
    acid: 0,
    poison: 0,
    necrotic: 0,
    radiant: 0,
    psychic: 0,
    force: 0,
    thunder: 0,
  };
  /** Bonus Gold earned in combat from synergy boons & items (e.g., Azuth Force kills +5G) */
  public combatBonusGold = 0;
  private targetDamageTypeHits = new Map<string, Partial<Record<DamageType, number>>>();
  private coldChilledUnits = new Set<string>();
  private valkurConduitUsed = new Set<string>();
  private timerSurgeLastTime = new Map<string, number>();

  constructor(
    encounterId: EncounterId,
    seed: number,
    customHeroUnits?: Unit[],
    difficulty: DifficultyId = 'normal',
    blessings: BlessingId[] = [],
    opts?: {
      act?: 1 | 2 | 3;
      endlessWave?: number;
      endlessHazard?: string;
      startingGold?: number;
      resourceStance?: ResourceStance;
    },
  ) {
    this.encounterId = encounterId;
    this.seed = seed;
    this.difficulty = difficulty;
    this.difficultyConfig = DIFFICULTIES[difficulty];
    this.blessings = [...blessings];
    this.resourceStance = opts?.resourceStance ?? 'balanced';
    this.actNumber = opts?.act ?? (encounterId.startsWith('act3_') ? 3 : encounterId.startsWith('act2_') ? 2 : 1);
    this.endlessWave = opts?.endlessWave ?? 0;
    this.endlessHazard = opts?.endlessHazard ?? '';
    this.startingGold = opts?.startingGold ?? 25;
    this.rng = new SeededRng(seed);
    this.initUnits(customHeroUnits);
  }

  public hasBlessing(id: BlessingId): boolean {
    return this.blessings.includes(id);
  }

  private getTargetDamageTypeHits(targetId: string, dt: DamageType): number {
    return this.targetDamageTypeHits.get(targetId)?.[dt] ?? 0;
  }

  private incrementTargetDamageTypeHits(targetId: string, dt: DamageType): number {
    let rec = this.targetDamageTypeHits.get(targetId);
    if (!rec) {
      rec = {};
      this.targetDamageTypeHits.set(targetId, rec);
    }
    const next = (rec[dt] ?? 0) + 1;
    rec[dt] = next;
    return next;
  }

  private getWaukeenBonus(unit: Unit): number {
    if (unit.team !== 'hero' || !this.hasBlessing('waukeen_gilded_tide')) return 0;
    return Math.min(4, Math.floor(Math.max(0, this.startingGold) / 50));
  }

  private hasConsciousAllyWithin(unit: Unit, rangeFt: number): boolean {
    return this.units.some(
      (o) => o.id !== unit.id && o.team === unit.team && isConscious(o) && dist(unit.pos, o.pos) <= rangeFt,
    );
  }

  private grantTempHp(unit: Unit, amount: number, stack = false): boolean {
    if (stack) {
      unit.tempHp = (unit.tempHp ?? 0) + amount;
    } else {
      unit.tempHp = Math.max(unit.tempHp ?? 0, amount);
    }
    return true;
  }

  private isHardBossOrHell(): boolean {
    const isBossEnc =
      this.encounterId === 'miniboss' ||
      this.encounterId === 'act2_boss' ||
      this.encounterId === 'act3_boss' ||
      this.units.some((u) => u.isBoss);
    return this.difficulty === 'hell' || (this.difficulty === 'hard' && isBossEnc);
  }

  private initUnits(customHeroUnits?: Unit[]): void {
    this.units = [];
    this.heroOrderIds = [];
    const dc = this.difficultyConfig;
    const heroHpMult = dc.heroHpMult * (this.hasBlessing('blessing_bulwark') ? 1.15 : 1);

    if (customHeroUnits && customHeroUnits.length > 0) {
      for (const hu of customHeroUnits) {
        this.heroOrderIds.push(hu.id);
        const scaledMaxHp = Math.max(1, Math.round(hu.maxHp * heroHpMult));
        const hpCushion = scaledMaxHp - hu.maxHp;
        const scaledHp = clamp(hu.hp + hpCushion, 1, scaledMaxHp);
        this.units.push({
          ...hu,
          maxHp: scaledMaxHp,
          baseMaxHp: scaledMaxHp,
          hp: scaledHp,
          tempHp: hu.tempHp ?? 0,
          stats: { ...hu.stats },
          saveProfs: [...hu.saveProfs],
          pos: clampToArena(hu.pos),
          desiredPoint: clampToArena(hu.pos),
          slots: {
            1: { ...hu.slots[1] },
            2: { ...hu.slots[2] },
            3: { ...hu.slots[3] },
            4: hu.slots[4] ? { ...hu.slots[4] } : { max: 0, cur: 0 },
            5: hu.slots[5] ? { ...hu.slots[5] } : { max: 0, cur: 0 },
            6: hu.slots[6] ? { ...hu.slots[6] } : { max: 0, cur: 0 },
          },
          classCharges: hu.classCharges
            ? Object.fromEntries(Object.entries(hu.classCharges).map(([k, v]) => [k, { ...v }]))
            : undefined,
          quickBelt: hu.quickBelt ? hu.quickBelt.map((c) => (c ? { ...c } : null)) : [null, null],
          statuses: hu.statuses ? hu.statuses.map((s) => ({ ...s })) : [],
          deathSaves: { s: 0, f: 0 },
          abilities: hu.abilities.map((a) => ({ ...a })),
          perFightUses: {},
          abilityLastTurn: {},
          vetoedThisTurn: [],
          resistances: hu.resistances ? [...hu.resistances] : undefined,
          immunities: hu.immunities ? [...hu.immunities] : undefined,
          vulnerabilities: hu.vulnerabilities ? [...hu.vulnerabilities] : undefined,
          stagedBuffs: hu.stagedBuffs ? [...hu.stagedBuffs] : undefined,
          legendaryEffects: hu.legendaryEffects ? [...hu.legendaryEffects] : undefined,
          agonyStacks: 0,
          actionsThisFight: 0,
          spellsCastThisFight: 0,
          bloodrushUsed: false,
          potionsDrunkThisFight: 0,
          timeSlipUsed: false,
          firstStrikeSurgeUsed: false,
          bastionReflectUsedThisCycle: false,
        });
      }
    } else {
      for (const h of HERO_TEMPLATES) {
        this.heroOrderIds.push(h.id);
        const dexMod = mod(h.stats.dex);
        const basePeriod = clamp(6 - 0.4 * dexMod, 3.5, 6);
        const scaledMaxHp = Math.max(1, Math.round(h.maxHp * heroHpMult));
        const extraAc = this.hasBlessing('blessing_war') && h.archetype === 'frontliner' ? 1 : 0;
        const extraInit = this.hasBlessing('blessing_shadow') ? 2 : 0;
        const extraSave = this.hasBlessing('blessing_bulwark') ? 1 : 0;
        const extraSpell = this.hasBlessing('blessing_arcane') ? 2 : 0;
        this.units.push({
          id: h.id,
          name: h.name,
          displayTitle: h.displayTitle,
          classOrKind: h.classOrKind,
          visualKind: h.visualKind,
          team: 'hero',
          archetype: h.archetype,
          stats: { ...h.stats },
          saveProfs: [...h.saveProfs],
          prof: h.prof,
          maxHp: scaledMaxHp,
          baseMaxHp: scaledMaxHp,
          hp: scaledMaxHp,
          tempHp: 0,
          ac: h.ac + extraAc,
          speedFt: h.speedFt,
          radius: h.radius,
          pos: clampToArena(h.defaultPos),
          facing: Math.PI,
          state: 'idle',
          timer: 0,
          basePeriod,
          slots: {
            1: { ...h.slots[1] },
            2: { ...h.slots[2] },
            3: { ...h.slots[3] },
            4: { max: 0, cur: 0 },
            5: { max: 0, cur: 0 },
            6: { max: 0, cur: 0 },
          },
          concentration: null,
          reactionAvailable: true,
          statuses: [],
          deathSaves: { s: 0, f: 0 },
          trait: h.trait,
          alignment: { ...h.alignment },
          abilities: h.abilities.map((a) => ({
            ...a,
            saveDc: a.saveDc !== undefined ? a.saveDc + extraSpell : undefined,
            attackBonus:
              a.kind === 'spell' && a.attackBonus !== undefined
                ? a.attackBonus + extraSpell
                : a.attackBonus,
          })),
          perFightUses: {},
          abilityLastTurn: {},
          turnsTaken: 0,
          sneakUsedThisTurn: false,
          martialAdvantageUsedThisTurn: false,
          surpriseUsed: false,
          skipNextTurn: false,
          pendingAction: null,
          windupRemaining: 0,
          windupDuration: 0,
          vetoedThisTurn: [],
          desiredPoint: { ...h.defaultPos },
          isBoss: false,
          initBonus: extraInit,
          initRoll: null,
          itemSaveBonus: extraSave,
          spellAttackBonus:
            h.spellAttackBonus !== undefined ? h.spellAttackBonus + extraSpell : undefined,
          spellSaveDc: h.spellSaveDc !== undefined ? h.spellSaveDc + extraSpell : undefined,
        });
      }
    }

    // Stepped Act Tier + Endless Wave enemy scaling (+12% HP, +8% Dmg per Endless Wave)
    const actHpScale = this.actNumber === 3 ? 2.45 : this.actNumber === 2 ? 1.65 : 1.0;
    const actDmgScale = this.actNumber === 3 ? 1.75 : this.actNumber === 2 ? 1.35 : 1.0;
    const endlessHpScale = this.endlessWave > 0 ? 2.6 * Math.pow(1.12, this.endlessWave - 1) : 1;
    const endlessDmgScale = this.endlessWave > 0 ? 1.8 * Math.pow(1.08, this.endlessWave - 1) : 1;
    const tierHpMult = this.endlessWave > 0 ? endlessHpScale : actHpScale;
    this.enemyDamageScale = this.endlessWave > 0 ? endlessDmgScale : actDmgScale;
    const tierAtkMod =
      this.endlessWave > 0
        ? Math.min(8, 3 + Math.floor(this.endlessWave / 3))
        : this.actNumber === 3
          ? 3
          : this.actNumber === 2
            ? 2
            : 0;

    const enc = ENCOUNTERS[this.encounterId];
    enc.enemies.forEach((spawn, idx) => {
      const tpl = ENEMY_TEMPLATES[spawn.templateId];
      const dexMod = mod(tpl.stats.dex);
      const basePeriod = clamp(6 - 0.4 * dexMod, 3.5, 6) * dc.enemyTimerPeriodMult;
      const scaledMaxHp = Math.max(1, Math.round(tpl.maxHp * dc.enemyHpMult * tierHpMult));
      const scaledAbilities = tpl.abilities.map((a) => ({
        ...a,
        attackBonus:
          a.attackBonus !== undefined ? a.attackBonus + dc.enemyAttackDcMod + tierAtkMod : undefined,
        saveDc:
          a.saveDc !== undefined ? Math.max(5, a.saveDc + dc.enemyAttackDcMod + tierAtkMod) : undefined,
      }));
      this.units.push({
        id: `enemy_${idx}_${tpl.templateId}`,
        name: spawn.label ?? tpl.name,
        displayTitle: tpl.displayTitle,
        classOrKind: tpl.classOrKind,
        visualKind: tpl.visualKind,
        team: 'enemy',
        archetype: tpl.archetype,
        stats: { ...tpl.stats },
        saveProfs: [...tpl.saveProfs],
        prof: tpl.prof,
        maxHp: scaledMaxHp,
        baseMaxHp: scaledMaxHp,
        hp: scaledMaxHp,
        ac: tpl.ac,
        speedFt: tpl.speedFt,
        radius: tpl.radius,
        pos: clampToArena(spawn.pos),
        facing: 0,
        state: 'idle',
        timer: 0,
        basePeriod,
        slots: {
          1: { ...tpl.slots[1] },
          2: { ...tpl.slots[2] },
          3: { ...tpl.slots[3] },
        },
        concentration: null,
        reactionAvailable: true,
        statuses: [],
        deathSaves: { s: 0, f: 0 },
        trait: tpl.trait,
        alignment: null,
        abilities: scaledAbilities,
        perFightUses: {},
        abilityLastTurn: {},
        turnsTaken: 0,
        sneakUsedThisTurn: false,
        martialAdvantageUsedThisTurn: false,
        surpriseUsed: false,
        skipNextTurn: false,
        pendingAction: null,
        windupRemaining: 0,
        windupDuration: 0,
        vetoedThisTurn: [],
        desiredPoint: clampToArena(spawn.pos),
        isBoss: tpl.isBoss,
        legendary: tpl.isBoss
          ? {
              resist: tpl.legendaryResist ?? 1,
              maxResist: tpl.legendaryResist ?? 1,
              actionTimer: 0,
              actionPeriod: (tpl.legendaryPeriod ?? 13) * dc.enemyTimerPeriodMult,
              phase2Triggered: false,
            }
          : undefined,
        initBonus: 0,
        initRoll: null,
        spellAttackBonus:
          tpl.spellAttackBonus !== undefined
            ? tpl.spellAttackBonus + dc.enemyAttackDcMod
            : undefined,
        spellSaveDc:
          tpl.spellSaveDc !== undefined
            ? Math.max(5, tpl.spellSaveDc + dc.enemyAttackDcMod)
            : undefined,
        arcaneBacklashAura:
          tpl.arcaneBacklashAura ||
          tpl.enemyTraits?.includes('anti_mage_ward') ||
          ((this.difficulty === 'hard' || this.difficulty === 'hell') &&
            tpl.isBoss &&
            this.actNumber >= 2),
        resistances: tpl.resistances ? [...tpl.resistances] : undefined,
        immunities: tpl.immunities ? [...tpl.immunities] : undefined,
        vulnerabilities: tpl.vulnerabilities ? [...tpl.vulnerabilities] : undefined,
        enemyTraits: tpl.enemyTraits ? [...tpl.enemyTraits] : undefined,
        tacticalNote: tpl.tacticalNote,
        bossKind: tpl.bossKind,
        bossPhase1Name: tpl.bossPhase1Name,
        bossPhase2Name: tpl.bossPhase2Name,
        bossLegActionName: tpl.bossLegActionName,
      });
    });

    const spawnedEnemies = this.units.filter((u) => u.team === 'enemy');
    this.initialEnemyCount = spawnedEnemies.length;
    this.initialEnemyTotalHp = spawnedEnemies.reduce((sum, u) => sum + u.maxHp, 0);
  }

  public setHeroPosition(id: string, x: number, y: number): void {
    if (this.phase !== 'staging') return;
    const hero = this.units.find((u) => u.id === id && u.team === 'hero');
    if (!hero) return;

    let nx = clamp(x, ARENA_BOUNDS.heroStageMinX, ARENA_BOUNDS.heroStageMaxX);
    let ny = clamp(y, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);

    // Push away from overlapping allies
    for (let iter = 0; iter < 4; iter++) {
      for (const other of this.units) {
        if (other.id === hero.id || other.team !== 'hero') continue;
        const minD = hero.radius + other.radius + 0.5;
        const dx = nx - other.pos.x;
        const dy = ny - other.pos.y;
        const d = Math.hypot(dx, dy);
        if (d < minD) {
          const push = minD - d + 0.05;
          const ux = d > 0.001 ? dx / d : 1;
          const uy = d > 0.001 ? dy / d : 0;
          nx = clamp(nx + ux * push, ARENA_BOUNDS.heroStageMinX, ARENA_BOUNDS.heroStageMaxX);
          ny = clamp(ny + uy * push, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        }
      }
    }

    hero.pos.x = nx;
    hero.pos.y = ny;
    hero.desiredPoint.x = nx;
    hero.desiredPoint.y = ny;
  }

  public getHeroOrder(): Unit[] {
    return this.units
      .filter((u) => u.team === 'hero')
      .sort((a, b) => this.heroOrderIds.indexOf(a.id) - this.heroOrderIds.indexOf(b.id));
  }

  public startCombat(): void {
    if (this.phase !== 'staging') return;
    this.phase = 'combat';
    this.time = 0;
    this.fatigueStacks = 0;
    this.nextRoundRefresh = 6;
    this.prevWithinReach = this.computeWithinReachSet();

    // Apply pre-combat staged consumables (Speed, Oil of Sharpness, Fire Resistance, Antitoxin)
    for (const u of this.units) {
      if (u.team !== 'hero' || !u.stagedBuffs) continue;
      if (u.stagedBuffs.includes('speed')) {
        this.addStatus(u, 'hasted', u.id, 18);
      }
      if (u.stagedBuffs.includes('resist_fire')) {
        u.resistances = Array.from(new Set([...(u.resistances ?? []), 'fire', 'cold', 'lightning']));
      }
      if (u.stagedBuffs.includes('antitoxin')) {
        u.resistances = Array.from(new Set([...(u.resistances ?? []), 'poison']));
      }
    }

    for (const u of this.units) {
      const roll = this.rng.d(20);
      const bonus = mod(u.stats.dex) + u.initBonus + (u.alignment?.law === 'chaotic' ? 1 : 0);
      const total = roll + bonus;
      u.initRoll = total;
      let startTimer = clamp(0.05 + ((total - 1) / 24) * 0.9, 0.05, 0.95);
      if (u.team === 'hero' && this.hasBlessing('vecna_severed_eye') && u.abilities.some((a) => a.kind === 'spell')) {
        startTimer = 0.99;
      }
      u.timer = startTimer;

      if (u.team === 'hero' && this.hasBlessing('asmodeus_infernal_ledger') && this.startingGold <= 0) {
        this.addStatus(u, 'frightened', u.id, 6);
      }

      this.events.push({
        t: this.time,
        type: 'INITIATIVE_ROLLED',
        unitId: u.id,
        unitName: u.name,
        roll,
        bonus,
        total,
        startTimer,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: u.id,
        team: u.team,
        text: roll === 20 ? `NAT 20! INIT ${total}` : `INIT ${total}`,
        style: roll === 20 ? 'crit' : 'normal',
      });
    }

    // Inspiring Leader feat: grant all conscious heroes (Level + CHA mod) Temp HP at battle start
    for (const leader of this.units) {
      if (leader.team === 'hero' && !leader.isShadowDecoy && isConscious(leader) && leader.feats?.includes('Inspiring Leader')) {
        const lvlMatch = /Lvl\s+(\d+)/i.exec(leader.classOrKind);
        const lvl = lvlMatch ? Number(lvlMatch[1]) : 3;
        const thp = Math.max(3, lvl + Math.max(1, mod(leader.stats.cha)));
        for (const ally of this.units) {
          if (ally.team === 'hero' && isConscious(ally)) {
            ally.tempHp = Math.max(ally.tempHp ?? 0, thp);
          }
        }
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leader.id,
          team: leader.team,
          text: `INSPIRING LEADER (+${thp} THP)`,
          style: 'gold',
        });
      }
    }

    // Tiamat's Five-Headed Avarice: if fewer than 4 conscious heroes enter battle, -20% Max HP
    if (this.hasBlessing('tiamat_five_heads')) {
      const consciousHeroes = this.units.filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u));
      if (consciousHeroes.length < 4) {
        for (const h of consciousHeroes) {
          h.maxHp = Math.max(1, Math.floor(h.maxHp * 0.8));
          h.baseMaxHp = Math.max(1, Math.floor(h.baseMaxHp * 0.8));
          h.hp = Math.min(h.hp, h.maxHp);
        }
      }
    }

    if (this.hasBlessing('mask_shadow_twin')) {
      const avgHp = Math.max(
        18,
        Math.round(
          this.units
            .filter((u) => u.team === 'hero')
            .reduce((s, h) => s + h.maxHp, 0) / 6,
        ),
      );
      this.units.push({
        id: uid('shadow_twin'),
        name: 'Shadow Decoy',
        displayTitle: 'DECOY',
        classOrKind: "Mask's Shadow Twin",
        visualKind: 'rogue',
        team: 'hero',
        archetype: 'frontliner',
        stats: { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 10 },
        saveProfs: ['dex'],
        prof: 2,
        maxHp: avgHp,
        baseMaxHp: avgHp,
        hp: avgHp,
        tempHp: 0,
        ac: 14,
        speedFt: 30,
        radius: 2.4,
        pos: { x: 8, y: 0 },
        facing: Math.PI,
        state: 'idle',
        timer: 0.4,
        basePeriod: 5.5,
        slots: { 1: { max: 0, cur: 0 }, 2: { max: 0, cur: 0 }, 3: { max: 0, cur: 0 } },
        concentration: null,
        reactionAvailable: false,
        statuses: [],
        deathSaves: { s: 0, f: 0 },
        trait: 'stalwart',
        alignment: null,
        abilities: [
          {
            id: 'shadow_slash',
            name: 'Shadow Slash',
            kind: 'weapon',
            economy: 'action',
            slotLevel: 0,
            rangeFt: 5,
            reachFt: 5,
            isRanged: false,
            concentration: false,
            windup: 0,
            targeting: 'enemy',
            tags: ['damage', 'peel'],
            baseWeight: 10,
            avgDmg: 4.5,
            effect: 'melee_attack',
            attackBonus: 5,
            damageDice: '1d6+2',
            damageType: 'necrotic',
            description: 'Shadow decoy taunt strike.',
          },
        ],
        perFightUses: {},
        abilityLastTurn: {},
        turnsTaken: 0,
        sneakUsedThisTurn: false,
        martialAdvantageUsedThisTurn: false,
        surpriseUsed: false,
        skipNextTurn: false,
        pendingAction: null,
        windupRemaining: 0,
        windupDuration: 0,
        vetoedThisTurn: [],
        desiredPoint: { x: 8, y: 0 },
        isBoss: false,
        initBonus: 2,
        initRoll: 15,
        isShadowDecoy: true,
      });
    }

    if (this.hasBlessing('gond_clockwork_arsenal')) {
      const avgHp = Math.max(
        22,
        Math.round(
          this.units
            .filter((u) => u.team === 'hero' && !u.isShadowDecoy)
            .reduce((s, h) => s + h.maxHp, 0) / 5,
        ),
      );
      this.units.push({
        id: uid('clockwork_construct'),
        name: 'Clockwork Construct',
        displayTitle: 'CONSTRUCT',
        classOrKind: "Gond's Automaton",
        visualKind: 'stone_golem',
        team: 'hero',
        archetype: 'frontliner',
        stats: { str: 14, dex: 12, con: 14, int: 8, wis: 10, cha: 6 },
        saveProfs: ['con'],
        prof: 2,
        maxHp: avgHp,
        baseMaxHp: avgHp,
        hp: avgHp,
        tempHp: 0,
        ac: 15,
        speedFt: 25,
        radius: 2.5,
        pos: { x: 8, y: -4 },
        facing: Math.PI,
        state: 'idle',
        timer: 0.5,
        basePeriod: 4.5,
        slots: { 1: { max: 0, cur: 0 }, 2: { max: 0, cur: 0 }, 3: { max: 0, cur: 0 } },
        concentration: null,
        reactionAvailable: false,
        statuses: [],
        deathSaves: { s: 0, f: 0 },
        trait: 'stalwart',
        alignment: null,
        abilities: [
          {
            id: 'brass_bolt',
            name: 'Brass Bolt',
            kind: 'weapon',
            economy: 'action',
            slotLevel: 0,
            rangeFt: 25,
            reachFt: 5,
            isRanged: true,
            concentration: false,
            windup: 0,
            targeting: 'enemy',
            tags: ['damage'],
            baseWeight: 10,
            avgDmg: 5.5,
            effect: 'ranged_attack',
            attackBonus: 5,
            damageDice: '1d6+2',
            damageType: 'piercing',
            description: 'Clockwork brass bolt.',
          },
        ],
        perFightUses: {},
        abilityLastTurn: {},
        turnsTaken: 0,
        sneakUsedThisTurn: false,
        martialAdvantageUsedThisTurn: false,
        surpriseUsed: false,
        skipNextTurn: false,
        pendingAction: null,
        windupRemaining: 0,
        windupDuration: 0,
        vetoedThisTurn: [],
        desiredPoint: { x: 8, y: -4 },
        isBoss: false,
        initBonus: 1,
        initRoll: 14,
        isShadowDecoy: true,
      });
    }

    if (this.hasBlessing('mielikki_forest_pack')) {
      const avgHp = Math.max(
        20,
        Math.round(
          this.units
            .filter((u) => u.team === 'hero' && !u.isShadowDecoy)
            .reduce((s, h) => s + h.maxHp, 0) / 5,
        ),
      );
      this.units.push({
        id: uid('mielikki_wolf'),
        name: 'Silverback Wolf',
        displayTitle: 'COMPANION',
        classOrKind: "Mielikki's Pack",
        visualKind: 'dire_wolf',
        team: 'hero',
        archetype: 'skirmisher',
        stats: { str: 15, dex: 15, con: 14, int: 4, wis: 12, cha: 7 },
        saveProfs: ['dex'],
        prof: 2,
        maxHp: avgHp,
        baseMaxHp: avgHp,
        hp: avgHp,
        tempHp: 0,
        ac: 14,
        speedFt: 40,
        radius: 2.2,
        pos: { x: 8, y: 6 },
        facing: Math.PI,
        state: 'idle',
        timer: 0.65,
        basePeriod: 3.6,
        slots: { 1: { max: 0, cur: 0 }, 2: { max: 0, cur: 0 }, 3: { max: 0, cur: 0 } },
        concentration: null,
        reactionAvailable: false,
        statuses: [],
        deathSaves: { s: 0, f: 0 },
        trait: 'opportunist',
        alignment: null,
        abilities: [
          {
            id: 'pack_bite',
            name: 'Pack Bite',
            kind: 'weapon',
            economy: 'action',
            slotLevel: 0,
            rangeFt: 5,
            reachFt: 5,
            isRanged: false,
            concentration: false,
            windup: 0,
            targeting: 'enemy',
            tags: ['damage', 'control'],
            baseWeight: 12,
            avgDmg: 7.5,
            effect: 'melee_attack',
            attackBonus: 6,
            damageDice: '1d8+3',
            damageType: 'piercing',
            description: 'Pack Tactics bite that flanks and trips foes.',
          },
        ],
        perFightUses: {},
        abilityLastTurn: {},
        turnsTaken: 0,
        sneakUsedThisTurn: false,
        martialAdvantageUsedThisTurn: false,
        surpriseUsed: false,
        skipNextTurn: false,
        pendingAction: null,
        windupRemaining: 0,
        windupDuration: 0,
        vetoedThisTurn: [],
        desiredPoint: { x: 8, y: 6 },
        isBoss: false,
        initBonus: 3,
        initRoll: 16,
        isShadowDecoy: true,
      });
    }

    // Subclass & Quirk battle-start hooks (startInvisible + summonCompanion)
    const startHeroes = this.units.filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u));
    let summonOffsetIdx = 0;
    for (const h of startHeroes) {
      const subDef = getSubclassDef(h.subclassName);
      if (subDef?.startInvisible || h.quirks?.includes('fey_touched')) {
        h.statuses.push({
          id: uid('st_invis'),
          kind: 'invisible',
          sourceId: h.id,
          expiresAt: this.time + 15,
        });
      }
      if (subDef?.summonCompanion) {
        const tag = subDef.summonCompanion;
        const compHp = Math.max(12, Math.round(h.maxHp * 0.35));
        const labelMap: Record<typeof tag, { name: string; vis: Unit['visualKind']; dmgType: DamageType }> = {
          echo: { name: `${h.name}'s Echo`, vis: h.visualKind, dmgType: 'force' },
          beast: { name: 'Primal Wolf', vis: 'dire_wolf', dmgType: 'piercing' },
          wildfire: { name: 'Wildfire Spirit', vis: 'fiend_warden', dmgType: 'fire' },
          drake: { name: 'Drake Companion', vis: 'fiend_warden', dmgType: 'fire' },
          undead: { name: 'Risen Thrall', vis: 'skeleton_warrior', dmgType: 'necrotic' },
        };
        const meta = labelMap[tag];
        const sy = (summonOffsetIdx % 2 === 0 ? 1 : -1) * (4 + summonOffsetIdx * 3);
        summonOffsetIdx++;
        this.units.push({
          id: uid(`sub_${tag}`),
          name: meta.name,
          displayTitle: tag.toUpperCase(),
          classOrKind: h.subclassName ?? 'Companion',
          visualKind: meta.vis,
          team: 'hero',
          archetype: 'frontliner',
          stats: { str: 12, dex: 14, con: 12, int: 8, wis: 10, cha: 8 },
          saveProfs: ['dex'],
          prof: 2,
          maxHp: compHp,
          baseMaxHp: compHp,
          hp: compHp,
          tempHp: 0,
          ac: 13,
          speedFt: 30,
          radius: 2.2,
          pos: { x: Math.max(-10, h.pos.x - 5), y: clamp(h.pos.y + sy, -16, 16) },
          facing: Math.PI,
          state: 'idle',
          timer: 0.6,
          basePeriod: 5.0,
          slots: { 1: { max: 0, cur: 0 }, 2: { max: 0, cur: 0 }, 3: { max: 0, cur: 0 } },
          concentration: null,
          reactionAvailable: false,
          statuses: [],
          deathSaves: { s: 0, f: 0 },
          trait: 'stalwart',
          alignment: null,
          abilities: [
            {
              id: `comp_strike_${tag}`,
              name: `${meta.name} Strike`,
              kind: 'weapon',
              economy: 'action',
              slotLevel: 0,
              rangeFt: 5,
              reachFt: 5,
              isRanged: false,
              concentration: false,
              windup: 0,
              targeting: 'enemy',
              tags: ['damage'],
              baseWeight: 10,
              avgDmg: 4.5,
              effect: 'melee_attack',
              attackBonus: 4 + Math.floor(h.prof / 2),
              damageDice: '1d6+1',
              damageType: meta.dmgType,
              description: 'Subclass companion strike.',
            },
          ],
          perFightUses: {},
          abilityLastTurn: {},
          turnsTaken: 0,
          sneakUsedThisTurn: false,
          martialAdvantageUsedThisTurn: false,
          surpriseUsed: false,
          skipNextTurn: false,
          pendingAction: null,
          windupRemaining: 0,
          windupDuration: 0,
          vetoedThisTurn: [],
          desiredPoint: { x: Math.max(-10, h.pos.x - 5), y: clamp(h.pos.y + sy, -16, 16) },
          isBoss: false,
          initBonus: 1,
          initRoll: 13,
          isShadowDecoy: true,
        });
      }
    }

    // Selune's Tidal Pull: pull the farthest enemy 15 ft forward toward your frontmost hero at battle start
    if (this.hasBlessing('selune_silver_eclipse')) {
      const frontHero = this.units
        .filter((u) => u.team === 'hero' && isConscious(u))
        .sort((a, b) => a.pos.x - b.pos.x)[0];
      const enemies = this.units
        .filter((u) => u.team === 'enemy' && isConscious(u))
        .sort((a, b) => a.pos.x - b.pos.x); // most negative x = farthest backliner
      const farthest = enemies[0];
      if (frontHero && farthest) {
        const dx = frontHero.pos.x - farthest.pos.x;
        const dy = frontHero.pos.y - farthest.pos.y;
        const d = Math.hypot(dx, dy) || 1;
        const pull = Math.min(15, Math.max(0, d - 5));
        farthest.pos.x = clamp(farthest.pos.x + (dx / d) * pull, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        farthest.pos.y = clamp(farthest.pos.y + (dy / d) * pull, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: farthest.id,
          team: farthest.team,
          text: 'TIDAL PULL!',
          style: 'gold',
        });
      }
    }

    // Tyr's Focus Verdict: mark highest-threat enemy (Boss / Caster / highest maxHp) at battle start
    if (this.hasBlessing('tyr_scales_of_justice')) {
      const enemies = this.units.filter((u) => u.team === 'enemy' && isConscious(u));
      if (enemies.length > 0) {
        enemies.sort((a, b) => {
          const score = (u: Unit) => (u.isBoss ? 1000 : 0) + (u.archetype === 'caster' || u.archetype === 'support' ? 300 : 0) + u.maxHp;
          return score(b) - score(a);
        });
        const marked = enemies[0];
        marked.justiceMarked = true;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: marked.id,
          team: marked.team,
          text: 'TYR VERDICT!',
          style: 'gold',
        });
      }
    }

    if (this.hasBlessing('helm_bastion_tether')) {
      const heroes = this.units.filter((u) => u.team === 'hero' && !u.isShadowDecoy);
      const sortedFront = [...heroes].sort((a, b) => a.pos.x - b.pos.x);
      for (const backliner of sortedFront.slice(2)) {
        backliner.ac += 2;
      }
    }

    // Lolth's Demonweb Snare: drop a Web zone on the enemy backline at battle start
    if (this.hasBlessing('lolth_web_of_betrayal')) {
      const enemies = this.units
        .filter((u) => u.team === 'enemy' && isConscious(u))
        .sort((a, b) => a.pos.x - b.pos.x);
      const anchor = enemies[0];
      if (anchor) {
        const zone: Zone = {
          id: uid('demonweb'),
          kind: 'web',
          ownerId: 'lolth',
          team: 'hero',
          pos: { x: anchor.pos.x, y: anchor.pos.y },
          radius: 12,
          saveDc: 13 + this.actNumber,
          expiresAt: this.time + 18,
        };
        this.zones.push(zone);
        this.events.push({ t: this.time, type: 'ZONE_CREATED', zone });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: anchor.id,
          team: anchor.team,
          text: 'DEMONWEB SNARE!',
          style: 'gold',
        });
      }
    }

    // Gruumsh's One-Eyed Fury price: -3 Initiative to all heroes
    if (this.hasBlessing('gruumsh_one_eyed_fury')) {
      for (const u of this.units) {
        if (u.team === 'hero' && !u.isShadowDecoy) {
          u.initBonus -= 3;
          if (u.initRoll !== null) u.initRoll = Math.max(1, u.initRoll - 3);
          u.timer = Math.max(0.05, u.timer - 0.15);
        }
      }
    }

    // Auril's Frostmaiden Rime price: all heroes start chilled (-10 ft speed for first 8s)
    if (this.hasBlessing('auril_frostmaiden_rime')) {
      for (const u of this.units) {
        if (u.team === 'hero' && !u.isShadowDecoy) {
          u.speedFt = Math.max(10, u.speedFt - 10);
        }
      }
    }

    // === 13 DAMAGE-TYPE SYNERGY ENGINE STARTING BOON BATTLE-START TRIGGERS ===
    const leadHero = this.units.find((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u));
    const enemiesAtStart = this.units.filter((u) => u.team === 'enemy' && isConscious(u));

    if (leadHero && enemiesAtStart.length > 0) {
      // 1. Akadi's First Thunder: divine Thunder Strike blasts ALL enemies for 2d6 (+1d6/Act) Thunder!
      if (this.hasBlessing('akadi_first_thunder')) {
        const diceCount = 1 + this.actNumber; // 2d6 Act 1, 3d6 Act 2, 4d6 Act 3
        const anchor = enemiesAtStart[0];
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: "AKADI'S THUNDER STRIKE!",
          style: 'gold',
          isBanner: true,
        });
        this.events.push({
          t: this.time,
          type: 'SPELL_CAST',
          unitId: leadHero.id,
          unitName: leadHero.name,
          abilityId: 'shatter',
          abilityName: "Akadi's Thunder Strike",
          slotLevel: 2,
          point: { x: anchor.pos.x, y: anchor.pos.y },
          aoeRadius: 24,
        });
        for (const e of enemiesAtStart) {
          if (isConscious(e)) {
            this.applyDamage(
              leadHero,
              e,
              this.rng.roll(`${diceCount}d6`).total,
              'thunder',
              false,
              "Akadi's Thunder Strike",
            );
          }
        }
      }

      // 2. Imix's Wildfire Cascade: Cinder Wave hits up to 2 random enemies for 1d6 Fire & ignites them!
      if (this.hasBlessing('imix_pyre_cascade')) {
        const pool = [...enemiesAtStart];
        const picked: Unit[] = [];
        while (picked.length < 2 && pool.length > 0) {
          const idx = Math.floor(this.rng.chance() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: "IMIX'S CINDER WAVE!",
          style: 'gold',
        });
        for (const e of picked) {
          if (isConscious(e)) {
            this.addStatus(e, 'burning', leadHero.id, 12);
            this.applyDamage(leadHero, e, this.rng.d(6), 'fire', false, "Imix's Cinder Wave");
          }
        }
      }

      // 3. Levistus's Stygian Tempo: encases strongest enemy in Stygian Ice (1d8 Cold + Restrained 4s)!
      if (this.hasBlessing('levistus_glacial_echo')) {
        const strongest = [...enemiesAtStart].sort((a, b) => b.maxHp - a.maxHp)[0];
        if (strongest && isConscious(strongest)) {
          this.addStatus(strongest, 'restrained', leadHero.id, 4);
          if (!this.coldChilledUnits.has(strongest.id)) {
            this.coldChilledUnits.add(strongest.id);
            strongest.speedFt = Math.max(10, strongest.speedFt - 5);
          }
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: strongest.id,
            team: strongest.team,
            text: 'STYGIAN ICE!',
            style: 'gold',
          });
          this.applyDamage(leadHero, strongest, this.rng.d(8), 'cold', false, "Levistus's Ice");
        }
      }

      // 4. Valkur's Chain Conduit: announces Static Conduit charge across all heroes!
      if (this.hasBlessing('valkur_arc_conduit')) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: "VALKUR'S STATIC CONDUIT!",
          style: 'gold',
        });
      }

      // 5. Ghaunadaur's Acidic Meltdown: drenches ALL enemies in Corrosive Ooze (1d4 Acid & -2 AC)!
      if (this.hasBlessing('ghaunadaur_corrosive_melt')) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: 'CORROSIVE OOZE!',
          style: 'gold',
        });
        for (const e of enemiesAtStart) {
          if (isConscious(e)) {
            const shred = Math.min(2, 6 - (e.acidAcShred ?? 0));
            if (shred > 0) {
              e.acidAcShred = (e.acidAcShred ?? 0) + shred;
              e.ac = Math.max(6, e.ac - shred);
            }
            this.applyDamage(leadHero, e, this.rng.d(4), 'acid', false, "Ghaunadaur's Ooze");
          }
        }
      }

      // 6. Moander's Venom Catalyst: Blight Spore cloud Poisons up to 2 random enemies (1d4 Poison)!
      if (this.hasBlessing('moander_venom_catalyst')) {
        const pool = [...enemiesAtStart];
        const picked: Unit[] = [];
        while (picked.length < 2 && pool.length > 0) {
          const idx = Math.floor(this.rng.chance() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: 'BLIGHT SPORES!',
          style: 'gold',
        });
        for (const e of picked) {
          if (isConscious(e)) {
            this.addStatus(e, 'poisoned', leadHero.id, 12);
            this.applyDamage(leadHero, e, this.rng.d(4), 'poison', false, "Moander's Spores");
          }
        }
      }

      // 7. Jergal's Soul Ledger: marks highest-HP enemy with Doom Toll (1d8 Necrotic)!
      if (this.hasBlessing('jergal_soul_ledger')) {
        const highest = [...enemiesAtStart].sort((a, b) => b.maxHp - a.maxHp)[0];
        if (highest && isConscious(highest)) {
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: highest.id,
            team: highest.team,
            text: "JERGAL'S DOOM TOLL!",
            style: 'gold',
          });
          this.applyDamage(leadHero, highest, this.rng.d(8), 'necrotic', false, "Jergal's Doom Toll");
        }
      }

      // 8. Pelor's Solar Prism: Sunbeam strikes frontmost enemy for 2d6 Radiant & Marks them!
      if (this.hasBlessing('pelor_solar_prism')) {
        const frontmost = [...enemiesAtStart].sort(
          (a, b) => dist(a.pos, leadHero.pos) - dist(b.pos, leadHero.pos),
        )[0];
        if (frontmost && isConscious(frontmost)) {
          this.addStatus(frontmost, 'marked', leadHero.id, 12);
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: frontmost.id,
            team: frontmost.team,
            text: "PELOR'S SUNBEAM!",
            style: 'gold',
          });
          this.applyDamage(leadHero, frontmost, this.rng.roll('2d6').total, 'radiant', false, "Pelor's Sunbeam");
        }
      }

      // 9. Savras's Mind Fracture: Psychic Tremor strikes ALL enemies for 1d6 Psychic!
      if (this.hasBlessing('savras_mind_fracture')) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: leadHero.id,
          team: 'hero',
          text: 'PSYCHIC TREMOR!',
          style: 'gold',
        });
        for (const e of enemiesAtStart) {
          if (isConscious(e)) {
            this.applyDamage(leadHero, e, this.rng.d(6), 'psychic', false, "Savras's Tremor");
          }
        }
      }
    }
  }

  public drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  public getInspirableUnit(): Unit | null {
    if (this.phase !== 'combat' || this.inspiration.cur <= 0) return null;
    const casting = this.units.filter(
      (u) => u.team === 'hero' && u.state === 'casting' && u.pendingAction !== null,
    );
    if (casting.length === 0) return null;
    casting.sort((a, b) => (b.pendingAction?.startedAt ?? 0) - (a.pendingAction?.startedAt ?? 0));
    return casting[0];
  }

  public useInspiration(unitId?: string): boolean {
    if (this.phase !== 'combat' || this.inspiration.cur <= 0) return false;
    const unit = unitId
      ? this.units.find((u) => u.id === unitId && u.team === 'hero' && u.state === 'casting')
      : this.getInspirableUnit();
    if (!unit || !unit.pendingAction) return false;

    const vetoedId = unit.pendingAction.abilityId;
    const vetoedAb = unit.abilities.find((a) => a.id === vetoedId);
    const vetoedName = vetoedAb?.name ?? vetoedId;
    const economy = unit.pendingAction.economy;

    this.inspiration.cur -= 1;
    unit.vetoedThisTurn.push(vetoedId);
    unit.pendingAction = null;
    unit.windupRemaining = 0;
    unit.windupDuration = 0;

    this.events.push({
      t: this.time,
      type: 'CAST_WINDUP_CANCELLED',
      unitId: unit.id,
      abilityId: vetoedId,
      reason: 'DM Inspiration Veto',
    });

    const decision = chooseAction(unit, economy, this.units, this.summons, this.rng, this.resourceStance);
    let newName = 'Hold Action';
    const trayRoll = this.rng.d(20);

    if (decision.chosen) {
      newName = decision.chosen.abilityName;
      this.events.push({
        t: this.time,
        type: 'AI_DECISION',
        unitId: unit.id,
        unitName: unit.name,
        economy,
        chosenAbilityId: decision.chosen.abilityId,
        chosenName: decision.chosen.abilityName,
        topOptions: decision.topOptions,
      });

      this.events.push({
        t: this.time,
        type: 'INSPIRATION_REROLL',
        unitId: unit.id,
        unitName: unit.name,
        vetoedName,
        newName,
        chargesLeft: this.inspiration.cur,
        roll: trayRoll,
      });

      this.beginCandidateAction(unit, decision.chosen);
    } else {
      unit.state = 'idle';
      unit.timer = 0;
      this.events.push({
        t: this.time,
        type: 'INSPIRATION_REROLL',
        unitId: unit.id,
        unitName: unit.name,
        vetoedName,
        newName,
        chargesLeft: this.inspiration.cur,
        roll: trayRoll,
      });
    }

    return true;
  }

  public step(dt: number): void {
    if (this.phase !== 'combat') return;
    this.time += dt;

    // 0. Sudden Death Fatigue failsafe (75s+)
    const newStacks = this.time >= 75 ? 1 + Math.floor((this.time - 75) / 10) : 0;
    if (newStacks > this.fatigueStacks) {
      this.fatigueStacks = newStacks;
      this.events.push({
        t: this.time,
        type: 'SUDDEN_DEATH',
        stacks: this.fatigueStacks,
        damageMult: 1 + 0.25 * this.fatigueStacks,
        healMult: Math.max(0, 1 - 0.25 * this.fatigueStacks),
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        text: `SUDDEN DEATH FATIGUE x${this.fatigueStacks}!`,
        style: 'danger',
        isBanner: true,
      });
    }

    // 1. Expirations
    this.expireEffects();

    // 2. 6-second round clock + Periodic Status / Boon / Hazard ticks
    if (this.time >= this.nextRoundRefresh) {
      this.nextRoundRefresh += 6;
      this.cycleCount += 1;
      this.dominionBonusUsedThisTurn.clear();

      for (const u of this.units) {
        if (!isConscious(u)) continue;
        u.reactionAvailable = true;
        u.bastionReflectUsedThisCycle = false;

        if (hasStatus(u, 'burning')) {
          this.applyDamage(u, u, this.rng.d(6), 'fire', false, 'Burning');
        }
        if (u.team === 'hero' && !u.isShadowDecoy && this.hasBlessing('bhaal_crimson_tithe') && isConscious(u)) {
          this.applyDamage(u, u, 2, 'necrotic', false, "Bhaal's Tithe");
        }
        if (u.team === 'hero' && !u.isShadowDecoy && this.hasBlessing('ilmater_martyrdom') && isConscious(u)) {
          this.applyHealing(u, u, this.rng.d(6), "Ilmater's Regen");
        }
        if (this.endlessHazard === 'Scorching Brazier Arena' && isConscious(u)) {
          this.applyDamage(u, u, 2, 'fire', false, 'Brazier Hazard');
        }
      }

      // Sune's Bench Inspiration: once per battle (cycle 1), Bench companion tosses a 1d6+2 heal to the lowest-HP hero
      if (this.hasBlessing('sune_rapturous_aura') && this.cycleCount === 1) {
        const woundedHero = this.units
          .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u) && u.hp < u.maxHp)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (woundedHero) {
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: woundedHero.id,
            team: woundedHero.team,
            text: 'BENCH AID!',
            style: 'gold',
          });
          this.applyHealing(woundedHero, woundedHero, this.rng.d(6) + 2, "Sune's Bench Aid");
        }
      }

      // Talos's Wild Lightning: every 6s, a bolt strikes a random conscious unit (friend OR foe) for 2d6 Lightning + 10 ft knockback
      if (this.hasBlessing('talos_cataclysm_oath')) {
        const allConscious = this.units.filter((u) => isConscious(u));
        if (allConscious.length > 0) {
          const victim = allConscious[Math.floor(this.rng.chance() * allConscious.length)];
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: victim.id,
            team: victim.team,
            text: 'WILD LIGHTNING!',
            style: 'danger',
          });
          this.applyDamage(victim, victim, this.rng.roll('2d6').total, 'lightning', false, "Talos's Wild Lightning");
          const pushDir = victim.team === 'enemy' ? -1 : 1;
          victim.pos.x = clamp(victim.pos.x + pushDir * 10, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        }
      }

      if (this.hasBlessing('helm_bastion_tether')) {
        const frontHeroes = this.units
          .filter((u) => u.team === 'hero' && isConscious(u))
          .sort((a, b) => a.pos.x - b.pos.x)
          .slice(0, 2);
        if (frontHeroes.length === 2) {
          const [a, b] = frontHeroes;
          const mid = { x: (a.pos.x + b.pos.x) * 0.5, y: (a.pos.y + b.pos.y) * 0.5 };
          for (const e of this.units) {
            if (e.team === 'enemy' && isConscious(e) && dist(e.pos, mid) <= 12) {
              this.applyDamage(a, e, this.rng.d(6), 'force', false, "Helm's Tether");
              this.addStatus(e, 'restrained', a.id, 3);
            }
          }
        }
      }
    }

    // Deneir's Living Glyph of Warding: detonates on first enemy near center (or closest enemy at t>=4s)
    if (this.hasBlessing('deneir_living_glyph') && !this.deneirGlyphTriggered) {
      const enemies = this.units.filter((u) => u.team === 'enemy' && isConscious(u));
      const center = { x: 0, y: 0 };
      const triggerFoe =
        enemies.find((e) => dist(e.pos, center) <= 12) ??
        (this.time >= 4.0
          ? [...enemies].sort((a, b) => dist(a.pos, center) - dist(b.pos, center))[0]
          : undefined);
      const sourceHero = this.units.find((u) => u.team === 'hero' && isConscious(u));
      if (triggerFoe && sourceHero) {
        this.deneirGlyphTriggered = true;
        const blastCenter = { x: triggerFoe.pos.x, y: triggerFoe.pos.y };
        const diceCount = 1 + this.actNumber;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: triggerFoe.id,
          team: triggerFoe.team,
          text: 'GLYPH OF WARDING!',
          style: 'gold',
        });
        this.events.push({
          t: this.time,
          type: 'SPELL_CAST',
          unitId: sourceHero.id,
          unitName: 'Deneir Glyph',
          abilityId: 'shatter',
          abilityName: 'Glyph of Warding',
          slotLevel: 3,
          point: blastCenter,
          aoeRadius: 12,
        });
        for (const e of enemies) {
          if (dist(e.pos, blastCenter) <= 12 + e.radius) {
            const dmg = this.rng.roll(`${diceCount}d8`).total;
            this.applyDamage(sourceHero, e, dmg, 'force', false, "Deneir's Glyph");
            if (isConscious(e)) this.addStatus(e, 'prone', sourceHero.id, 4);
          }
        }
      }
    }

    // Amaunator's High Noon Verdict: at 12s, cleanse hero debuffs & sear all enemies for (1+Act)d6 Radiant
    if (this.hasBlessing('amaunator_solar_noon') && !this.amaunatorNoonTriggered && this.time >= 12.0) {
      this.amaunatorNoonTriggered = true;
      const sourceHero = this.units.find((u) => u.team === 'hero' && isConscious(u));
      if (sourceHero) {
        for (const h of this.units) {
          if (h.team === 'hero' && isConscious(h)) {
            h.statuses = h.statuses.filter(
              (s) => s.kind !== 'poisoned' && s.kind !== 'frightened' && s.kind !== 'restrained',
            );
          }
        }
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: sourceHero.id,
          team: 'hero',
          text: 'HIGH NOON VERDICT!',
          style: 'gold',
          isBanner: true,
        });
        const enemies = this.units.filter((u) => u.team === 'enemy' && isConscious(u));
        const diceCount = 1 + this.actNumber;
        for (const e of enemies) {
          this.events.push({
            t: this.time,
            type: 'SPELL_CAST',
            unitId: sourceHero.id,
            unitName: 'Amaunator',
            abilityId: 'sacred_flame',
            abilityName: 'High Noon Verdict',
            slotLevel: 3,
            targetId: e.id,
          });
          this.applyDamage(sourceHero, e, this.rng.roll(`${diceCount}d6`).total, 'radiant', false, "Amaunator's Sun");
        }
        const strongest = [...enemies].filter((e) => isConscious(e)).sort((a, b) => b.hp - a.hp)[0];
        if (strongest) strongest.justiceMarked = true;
      }
    }

    // Auril's opening hero chill thaws at 8s
    if (this.hasBlessing('auril_frostmaiden_rime') && !this.aurilHeroChillCleared && this.time >= 8.0) {
      this.aurilHeroChillCleared = true;
      for (const u of this.units) {
        if (u.team === 'hero' && !u.isShadowDecoy) {
          u.speedFt += 10;
        }
      }
    }

    // 3. Boss Legendary Actions
    for (const u of this.units) {
      if (
        u.isBoss &&
        u.legendary &&
        isConscious(u) &&
        u.state !== 'casting' &&
        !hasStatus(u, 'restrained') &&
        !hasStatus(u, 'prone') &&
        !hasStatus(u, 'stunned') &&
        !hasStatus(u, 'banished')
      ) {
        u.legendary.actionTimer += dt;
        if (u.legendary.actionTimer >= u.legendary.actionPeriod) {
          u.legendary.actionTimer = 0;
          this.triggerBossLegendaryAction(u);
        }
      }
    }

    // 4. Zone checks (Web entry / periodic check)
    this.checkWebZones();

    // 5. Timers, windups, pending actions, turns
    for (const u of this.units) {
      if (u.state === 'dead' || u.state === 'stable') continue;

      if (u.state === 'downed') {
        u.timer += dt / u.basePeriod;
        if (u.timer >= 1) {
          u.timer = 0;
          this.rollDeathSave(u);
        }
        continue;
      }

      if (!isConscious(u)) continue;

      if (u.state === 'casting' && u.pendingAction) {
        u.windupRemaining -= dt;
        if (u.windupRemaining <= 0) {
          this.finishCasting(u);
        }
        continue;
      }

      if (u.state === 'pending' && u.pendingAction) {
        if (!this.isPendingTargetValid(u)) {
          u.pendingAction = null;
          u.state = 'idle';
        } else if (this.isPendingActionInRange(u)) {
          this.executeOrWindupPending(u);
        } else if (this.time - u.pendingAction.startedAt >= 3.0) {
          // Re-pick after 3s pending
          u.pendingAction = null;
          u.state = 'idle';
          this.startUnitTurn(u);
        }
        continue;
      }

      // Freeze timer while restrained, prone, stunned, or banished
      if (
        hasStatus(u, 'restrained') ||
        hasStatus(u, 'prone') ||
        hasStatus(u, 'stunned') ||
        hasStatus(u, 'banished')
      ) {
        continue;
      }

      const hastedMult = hasStatus(u, 'hasted') ? 1.5 : 1;
      const enragedMult = hasStatus(u, 'enraged') ? 1.25 : 1;
      u.timer += (dt / u.basePeriod) * hastedMult * enragedMult;

      if (u.timer >= 1) {
        if (u.skipNextTurn) {
          u.skipNextTurn = false;
          u.timer = 0;
          this.removeStatusesByKind(u, 'lethargic');
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: u.id,
            team: u.team,
            text: 'LETHARGIC!',
            style: 'danger',
          });
        } else {
          this.startUnitTurn(u);
        }
      }
    }

    // 6. Continuous movement & collision
    this.stepMovement(dt);
    this.separateCollisions();

    // 7. Opportunity attacks on reach exit
    this.checkOpportunityAttacks();

    // 8. Telegraphs
    this.stepTelegraphs();

    // 9. Victory / Defeat check
    this.checkCombatEnd();
  }

  private expireEffects(): void {
    for (const u of this.units) {
      if (u.statuses.length === 0) continue;
      const kept: StatusEffect[] = [];
      for (const s of u.statuses) {
        if (s.expiresAt <= this.time) {
          this.events.push({
            t: this.time,
            type: 'STATUS_EXPIRED',
            unitId: u.id,
            unitName: u.name,
            kind: s.kind,
          });
        } else {
          kept.push(s);
        }
      }
      u.statuses = kept;
    }

    // Expire zones
    const activeZones: Zone[] = [];
    for (const z of this.zones) {
      if (z.expiresAt <= this.time) {
        this.events.push({ t: this.time, type: 'ZONE_REMOVED', zoneId: z.id });
      } else {
        activeZones.push(z);
      }
    }
    this.zones = activeZones;

    // Expire summons
    const activeSummons: Summon[] = [];
    for (const s of this.summons) {
      if (s.expiresAt <= this.time) {
        this.events.push({ t: this.time, type: 'SUMMON_REMOVED', summonId: s.id });
      } else {
        activeSummons.push(s);
      }
    }
    this.summons = activeSummons;
  }

  private removeStatusesByKind(unit: Unit, kind: StatusKind): void {
    unit.statuses = unit.statuses.filter((s) => s.kind !== kind);
  }

  private addStatus(
    unit: Unit,
    kind: StatusKind,
    sourceId: string,
    duration: number,
    concentrationOf?: string,
  ): string {
    if (unit.immuneProneRestrained && (kind === 'prone' || kind === 'restrained')) {
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'TITAN IMMUNE!',
        style: 'gold',
      });
      return '';
    }
    const id = uid('st');
    this.removeStatusesByKind(unit, kind);
    unit.statuses.push({
      id,
      kind,
      sourceId,
      expiresAt: this.time + duration,
      concentrationOf,
    });
    this.events.push({
      t: this.time,
      type: 'STATUS_APPLIED',
      unitId: unit.id,
      unitName: unit.name,
      kind,
      sourceId,
    });
    return id;
  }

  private breakConcentration(caster: Unit, reason: string): void {
    if (!caster.concentration) return;
    const { spellId, spellName, effectIds } = caster.concentration;
    caster.concentration = null;

    this.events.push({
      t: this.time,
      type: 'CONCENTRATION_BROKEN',
      unitId: caster.id,
      unitName: caster.name,
      spellId,
      spellName,
      reason,
    });
    this.events.push({
      t: this.time,
      type: 'CALLOUT',
      unitId: caster.id,
      team: caster.team,
      text: `${spellName.toUpperCase()} DROPPED!`,
      style: 'danger',
    });

    let hasteVictimName: string | null = null;
    // Remove linked statuses; trigger Haste Lethargy if Haste was broken early!
    for (const u of this.units) {
      const removed = u.statuses.filter((s) => effectIds.includes(s.id));
      if (removed.length > 0) {
        u.statuses = u.statuses.filter((s) => !effectIds.includes(s.id));
        for (const r of removed) {
          this.events.push({
            t: this.time,
            type: 'STATUS_EXPIRED',
            unitId: u.id,
            unitName: u.name,
            kind: r.kind,
          });
          if (r.kind === 'hasted' && isConscious(u)) {
            hasteVictimName = u.name;
            u.timer = 0;
            u.skipNextTurn = true;
            this.addStatus(u, 'lethargic', caster.id, 12);
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: u.id,
              team: u.team,
              text: 'LETHARGY!',
              style: 'danger',
            });
          }
        }
      }
    }

    if (caster.team === 'hero' && reason.startsWith('Cast ')) {
      const newSpell = reason.slice(5);
      const isHaste = spellId === 'haste';
      this.events.push({
        t: this.time,
        type: 'AI_BLUNDER',
        unitId: caster.id,
        unitName: caster.name,
        text: isHaste && hasteVictimName
          ? `${caster.name} dropped Haste on ${hasteVictimName} to cast ${newSpell} — ${hasteVictimName} is lethargic!`
          : `${caster.name} broke Concentration on ${spellName} to cast ${newSpell}!`,
        severity: isHaste ? 3 : 1,
      });
    }

    // Remove linked zones (e.g., Web)
    const remainingZones: Zone[] = [];
    for (const z of this.zones) {
      if (z.concentrationOf === caster.id && z.kind === spellId) {
        this.events.push({ t: this.time, type: 'ZONE_REMOVED', zoneId: z.id });
      } else {
        remainingZones.push(z);
      }
    }
    this.zones = remainingZones;
  }

  private isCatastrophicBlunder(unit: Unit, chosen: CandidateAction): boolean {
    if (unit.team !== 'hero') return false;
    const ab = unit.abilities.find((a) => a.id === chosen.abilityId);
    if (!ab) return false;

    // 1. Ignoring a downed or critical (<25% HP) ally while holding an affordable ally heal
    const hasHealReady = unit.abilities.some(
      (a) =>
        a.tags.includes('heal') &&
        a.targeting === 'ally' &&
        (a.slotLevel === 0 || unit.slots[a.slotLevel as 1 | 2 | 3].cur > 0),
    );
    if (hasHealReady && !ab.tags.includes('heal')) {
      const needHeal = this.units.some(
        (a) =>
          a.team === 'hero' &&
          (a.state === 'downed' || (isConscious(a) && a.hp < a.maxHp * 0.25)),
      );
      if (needHeal) return true;
    }

    // 2. Dropping active Haste concentration for another concentration spell
    if (ab.concentration && unit.concentration?.spellId === 'haste') {
      return true;
    }

    // 3. Fireball blast hitting an ally
    if (ab.id === 'fireball' && chosen.point) {
      const r = ab.aoe?.radius ?? 15;
      const hitsAlly = this.units.some(
        (u) =>
          u.team === 'hero' &&
          isConscious(u) &&
          dist(chosen.point!, u.pos) <= r + u.radius * 0.5,
      );
      if (hitsAlly) return true;
    }

    return false;
  }

  private startUnitTurn(unit: Unit): void {
    this.removeStatusesByKind(unit, 'shielded');
    this.removeStatusesByKind(unit, 'disengaged');
    this.removeStatusesByKind(unit, 'dodging');
    unit.sneakUsedThisTurn = false;
    unit.martialAdvantageUsedThisTurn = false;
    unit.vetoedThisTurn = [];
    unit.turnsTaken += 1;

    // Equipment Regeneration per cycle (Ring of Regeneration, Periapt, Ioun Stone, Trollblood Talisman, etc.)
    if (unit.team === 'hero' && (unit.regenPerCycle ?? 0) > 0 && unit.hp < unit.maxHp && isConscious(unit)) {
      this.applyHealing(unit, unit, unit.regenPerCycle!, 'Regeneration');
    }

    // Enemy Regenerator trait (e.g. Mire-Troll): heals 4 + 2*(Act-1) HP/cycle unless seared by Fire/Acid/Radiant!
    if (
      unit.team === 'enemy' &&
      unit.enemyTraits?.includes('regenerator') &&
      unit.hp < unit.maxHp &&
      isConscious(unit) &&
      (unit.regenSuppressedUntil ?? 0) <= this.time
    ) {
      const regenAmt = 4 + (this.actNumber - 1) * 2;
      this.applyHealing(unit, unit, regenAmt, 'Foul Regeneration');
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: `REGEN +${regenAmt}`,
        style: 'danger',
      });
    }

    if (unit.team === 'enemy' && this.hasBlessing('talona_virulent_plague') && hasStatus(unit, 'poisoned')) {
      this.applyDamage(unit, unit, this.rng.d(6), 'necrotic', false, "Talona's Rot");
      if (!isConscious(unit)) return;
    }

    let decision = chooseAction(unit, 'action', this.units, this.summons, this.rng, this.resourceStance);
    if (!decision.chosen) {
      unit.timer = 0;
      unit.state = 'idle';
      this.tryBonusAction(unit);
      return;
    }

    if (
      unit.team === 'hero' &&
      this.hasBlessing('cyric_fractured_mind') &&
      decision.chosen.targetId &&
      this.rng.chance() < 0.15
    ) {
      const validAny = this.units.filter((u) => u.id !== unit.id && isConscious(u));
      if (validAny.length > 0) {
        const randTgt = validAny[Math.floor(this.rng.chance() * validAny.length)];
        decision.chosen = {
          ...decision.chosen,
          targetId: randTgt.id,
          targetName: randTgt.name,
        };
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'FRACTURED MIND!',
          style: 'danger',
        });
      }
    }

    // Automatic DM Inspiration Safety Net (100% hands-off combat)
    if (
      unit.team === 'hero' &&
      this.inspiration.cur > 0 &&
      this.isCatastrophicBlunder(unit, decision.chosen)
    ) {
      const vetoedId = decision.chosen.abilityId;
      const vetoedName = decision.chosen.abilityName;
      unit.vetoedThisTurn.push(vetoedId);
      const rerollDecision = chooseAction(unit, 'action', this.units, this.summons, this.rng, this.resourceStance);
      if (rerollDecision.chosen && rerollDecision.chosen.abilityId !== vetoedId) {
        this.inspiration.cur -= 1;
        const trayRoll = this.rng.d(20);
        decision = rerollDecision;
        this.events.push({
          t: this.time,
          type: 'INSPIRATION_REROLL',
          unitId: unit.id,
          unitName: unit.name,
          vetoedName,
          newName: decision.chosen!.abilityName,
          chargesLeft: this.inspiration.cur,
          roll: trayRoll,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'AUTO-INSPIRATION!',
          style: 'gold',
        });
      }
    }

    this.events.push({
      t: this.time,
      type: 'AI_DECISION',
      unitId: unit.id,
      unitName: unit.name,
      economy: 'action',
      chosenAbilityId: decision.chosen!.abilityId,
      chosenName: decision.chosen!.abilityName,
      topOptions: decision.topOptions,
    });

    // Blunder check: hero ignored a downed or critical (<25% HP) ally while holding an affordable heal
    if (unit.team === 'hero') {
      const chosenAb = unit.abilities.find((a) => a.id === decision.chosen?.abilityId);
      const hasHealReady = unit.abilities.some(
        (a) =>
          a.tags.includes('heal') &&
          a.targeting === 'ally' &&
          (a.slotLevel === 0 || unit.slots[a.slotLevel as 1 | 2 | 3].cur > 0),
      );
      if (hasHealReady && chosenAb && !chosenAb.tags.includes('heal')) {
        const downedAlly = this.units.find((a) => a.team === 'hero' && a.state === 'downed');
        const critAlly = downedAlly ?? this.units.find(
          (a) => a.team === 'hero' && isConscious(a) && a.hp < a.maxHp * 0.25,
        );
        if (critAlly) {
          this.events.push({
            t: this.time,
            type: 'AI_BLUNDER',
            unitId: unit.id,
            unitName: unit.name,
            text: `${unit.name} used ${chosenAb.name} while ${critAlly.name} lay at ${critAlly.hp} HP!`,
            severity: downedAlly ? 3 : 2,
          });
        }
      }
    }

    this.beginCandidateAction(unit, decision.chosen!);
  }

  private beginCandidateAction(unit: Unit, cand: CandidateAction): void {
    if (cand.isSummonAttack) {
      this.resolveSpiritualWeaponAttack(unit, cand);
      unit.timer = 0;
      unit.state = 'idle';
      return;
    }

    unit.pendingAction = {
      abilityId: cand.abilityId,
      targetId: cand.targetId,
      point: cand.point ? { ...cand.point } : undefined,
      dir: cand.dir ? { ...cand.dir } : undefined,
      startedAt: this.time,
      economy: cand.economy,
    };

    if (this.isPendingActionInRange(unit)) {
      this.executeOrWindupPending(unit);
    } else {
      unit.state = 'pending';
    }
  }

  private isPendingTargetValid(unit: Unit): boolean {
    const p = unit.pendingAction;
    if (!p) return false;
    if (p.point || p.dir) return true;
    if (!p.targetId) return true;
    const ab = unit.abilities.find((a) => a.id === p.abilityId);
    const tgt = this.units.find((u) => u.id === p.targetId);
    if (!tgt || tgt.state === 'dead' || tgt.state === 'stable') return false;
    if (ab?.tags.includes('heal')) return true; // can heal downed allies
    return isConscious(tgt);
  }

  private isPendingActionInRange(unit: Unit): boolean {
    const p = unit.pendingAction;
    if (!p) return false;
    const ab = unit.abilities.find((a) => a.id === p.abilityId);
    if (!ab) return false;
    if (ab.targeting === 'self' || ab.targeting === 'multi-ally') return true;
    if (p.point) {
      return edgeDistanceToPoint(unit, p.point) <= ab.rangeFt;
    }
    if (p.targetId) {
      const tgt = this.units.find((u) => u.id === p.targetId);
      if (!tgt) return false;
      const reqRange = ab.targeting === 'cone' ? (ab.aoe?.radius ?? 18) : ab.rangeFt;
      return edgeDistance(unit, tgt) <= reqRange;
    }
    return true;
  }

  private executeOrWindupPending(unit: Unit): void {
    const p = unit.pendingAction;
    if (!p) return;
    const ab = unit.abilities.find((a) => a.id === p.abilityId);
    if (!ab) {
      unit.pendingAction = null;
      unit.state = 'idle';
      unit.timer = 0;
      return;
    }

    // Automatic Counterspell Reaction (heroes with Counterspell + L3 slot within 60 ft)
    if (
      unit.team === 'enemy' &&
      ab.kind === 'spell' &&
      ab.slotLevel >= 1 &&
      this.resourceStance !== 'conserve'
    ) {
      const counterer = this.units.find(
        (h) =>
          h.team === 'hero' &&
          isConscious(h) &&
          h.reactionAvailable &&
          h.abilities.some((a) => a.id === 'counterspell' || a.effect === 'counterspell') &&
          h.slots[3].cur > 0 &&
          edgeDistance(h, unit) <= 60,
      );
      if (counterer) {
        counterer.reactionAvailable = false;
        counterer.slots[3].cur -= 1;
        unit.pendingAction = null;
        unit.state = 'idle';
        unit.timer = 0;
        this.events.push({
          t: this.time,
          type: 'REACTION_TRIGGERED',
          unitId: counterer.id,
          unitName: counterer.name,
          reactionName: 'Counterspell',
          triggerDesc: `Countered ${unit.name}'s ${ab.name}`,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: counterer.id,
          team: 'hero',
          text: 'COUNTERSPELL!',
          style: 'gold',
        });
        return;
      }
    }

    if (ab.windup > 0) {
      unit.state = 'casting';
      unit.windupRemaining = ab.windup;
      unit.windupDuration = ab.windup;
      this.events.push({
        t: this.time,
        type: 'CAST_WINDUP_START',
        unitId: unit.id,
        unitName: unit.name,
        team: unit.team,
        abilityId: ab.id,
        abilityName: ab.name,
        duration: ab.windup,
      });
      const isBossTelegraph = ab.id === 'brutal_cleave';
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: isBossTelegraph
          ? 'BRUTAL CLEAVE!'
          : `${unit.displayTitle}: ${ab.name.toUpperCase()}!`,
        style: isBossTelegraph ? 'gold' : 'normal',
        isWindup: true,
      });

      if (isBossTelegraph && p.dir) {
        const tgt = this.units.find((u) => u.id === p.targetId);
        if (tgt) {
          const dx = tgt.pos.x - unit.pos.x;
          const dy = tgt.pos.y - unit.pos.y;
          const len = Math.hypot(dx, dy) || 1;
          p.dir = { x: dx / len, y: dy / len };
        }
        const tg: Telegraph = {
          id: uid('tg'),
          ownerId: unit.id,
          abilityId: ab.id,
          name: ab.name,
          shape: 'cone',
          origin: { ...unit.pos },
          dir: { ...p.dir },
          radius: ab.aoe?.radius ?? 18,
          angleDeg: ab.aoe?.angleDeg ?? 120,
          startAt: this.time,
          resolveAt: this.time + ab.windup,
          saveAbility: ab.saveAbility ?? 'dex',
          saveDc: ab.saveDc ?? 14,
          damageDice: ab.damageDice ?? '3d8+4',
          damageType: ab.damageType ?? 'slashing',
        };
        this.telegraphs.push(tg);
        this.events.push({ t: this.time, type: 'TELEGRAPH_START', telegraph: tg });
      }
    } else {
      this.finishCasting(unit);
    }
  }

  private finishCasting(unit: Unit): void {
    const p = unit.pendingAction;
    if (!p) {
      unit.state = 'idle';
      unit.timer = 0;
      return;
    }
    const ab = unit.abilities.find((a) => a.id === p.abilityId);
    unit.pendingAction = null;

    if (!ab) {
      unit.state = 'idle';
      unit.timer = 0;
      return;
    }

    // Consume persistent spell slots (supports spell slots 1..6)
    if (ab.slotLevel >= 1 && ab.slotLevel <= 6) {
      const pool = unit.slots[ab.slotLevel as 1 | 2 | 3 | 4 | 5 | 6];
      if (pool && pool.cur > 0) {
        // Grimoire of the Shattered Weave + Item Spell Slot Refund (Ring of Spell Storing, Pearl of Power, Staff of the Magi, etc.)
        const refundChance = Math.min(
          0.75,
          (unit.legendaryEffects?.includes('grimoire_shattered_weave') ? 0.25 : 0) +
            (unit.spellSlotRefundChance ?? 0),
        );
        if (ab.slotLevel <= 3 && refundChance > 0 && this.rng.chance() < refundChance) {
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: unit.id,
            team: unit.team,
            text: 'SLOT PRESERVED!',
            style: 'gold',
          });
        } else {
          pool.cur -= 1;
        }
      }
    }
    // Consume persistent class charge pool if keyed
    if (ab.chargeKey && unit.classCharges?.[ab.chargeKey]) {
      const cp = unit.classCharges[ab.chargeKey];
      if (cp.cur > 0) cp.cur -= 1;
    }
    if (ab.perFightLimit !== undefined) {
      unit.perFightUses[ab.id] = (unit.perFightUses[ab.id] ?? 0) + 1;
    }
    unit.abilityLastTurn[ab.id] = unit.turnsTaken;
    unit.actionsThisFight = (unit.actionsThisFight ?? 0) + 1;

    // Anti-Mage Ward (Enemy Composition Counter): casting leveled spells within 45 ft triggers Force Spell-Punish!
    if (unit.team === 'hero' && ab.kind === 'spell' && ab.slotLevel >= 1 && isConscious(unit)) {
      const mageBane = this.units.find(
        (e) =>
          e.team === 'enemy' &&
          isConscious(e) &&
          e.enemyTraits?.includes('anti_mage_ward') &&
          edgeDistance(unit, e) <= 45,
      );
      if (mageBane) {
        const lashDmg = this.rng.d(6) + this.actNumber;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'MAGE-BANE LASH!',
          style: 'danger',
        });
        this.applyDamage(mageBane, unit, lashDmg, 'force', false, 'Mage-Bane Ward');
      }
    }

    // Mantle of the Spell-Sovereign: casting a L2+ spell grants 1d6+4 Temp HP
    if (
      ab.kind === 'spell' &&
      ab.slotLevel >= 2 &&
      unit.legendaryEffects?.includes('mantle_spell_sovereign') &&
      isConscious(unit)
    ) {
      const thp = this.rng.d(6) + 4;
      if (this.grantTempHp(unit, thp)) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: `SOVEREIGN WARD +${thp}`,
          style: 'gold',
        });
      }
    }

    // Arcane Backlash Aura (Hard / Hell): casting L3+ spell within 20 ft of a Backlash enemy deals 1d6*slotLevel Psychic recoil!
    if (
      unit.team === 'hero' &&
      ab.kind === 'spell' &&
      ab.slotLevel >= 3 &&
      (this.difficulty === 'hard' || this.difficulty === 'hell')
    ) {
      const auraEnemy = this.units.find(
        (e) =>
          e.team === 'enemy' &&
          isConscious(e) &&
          e.arcaneBacklashAura &&
          edgeDistance(unit, e) <= 20,
      );
      if (auraEnemy) {
        const recoil = this.rng.roll(`${ab.slotLevel}d6`).total;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'ARCANE BACKLASH!',
          style: 'danger',
        });
        this.applyDamage(auraEnemy, unit, recoil, 'psychic', false, 'Arcane Backlash Aura');
        if (!isConscious(unit)) {
          unit.timer = 0;
          return;
        }
      }
    }

    // Concentration swap if casting a new Concentration spell
    if (ab.concentration && unit.concentration) {
      this.breakConcentration(unit, `Cast ${ab.name}`);
    }

    if (ab.kind === 'spell') {
      unit.spellsCastThisFight = (unit.spellsCastThisFight ?? 0) + 1;
      this.events.push({
        t: this.time,
        type: 'SPELL_CAST',
        unitId: unit.id,
        unitName: unit.name,
        abilityId: ab.id,
        abilityName: ab.name,
        slotLevel: ab.slotLevel,
        targetId: p.targetId,
        point: p.point,
        aoeRadius: ab.aoe?.radius,
      });
    }

    this.resolveAbilityEffect(unit, ab, p.targetId, p.point, 1.0);

    // Mystra's Spell-Echo: every 3rd spell cast by a hero echoes automatically at 60% power for free
    if (
      unit.team === 'hero' &&
      ab.kind === 'spell' &&
      this.hasBlessing('mystra_spell_echo') &&
      (unit.spellsCastThisFight ?? 0) % 3 === 0 &&
      isConscious(unit)
    ) {
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'SPELL-ECHO!',
        style: 'gold',
      });
      this.resolveAbilityEffect(unit, ab, p.targetId, p.point, 0.6);
    }

    // Oghma's Forbidden Grimoire: 20% Wild Magic Surge on non-cantrip casts
    if (
      unit.team === 'hero' &&
      ab.kind === 'spell' &&
      ab.slotLevel >= 1 &&
      this.hasBlessing('oghma_forbidden_grimoire') &&
      this.rng.chance() < 0.2 &&
      isConscious(unit)
    ) {
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'WILD MAGIC SURGE!',
        style: 'gold',
      });
      if (this.rng.chance() < 0.5) {
        const foe = this.units.find((u) => u.team === 'enemy' && isConscious(u));
        if (foe) this.applyDamage(unit, foe, this.rng.roll('2d8').total, 'force', false, 'Wild Magic Surge');
      } else {
        for (const ally of this.units) {
          if (ally.team === 'hero' && isConscious(ally)) {
            this.grantTempHp(ally, this.rng.d(8) + 4);
          }
        }
      }
    }

    // Cyric's Fractured Mind: every 3rd action triggers a free bonus attack/cantrip
    if (
      unit.team === 'hero' &&
      p.economy === 'action' &&
      this.hasBlessing('cyric_fractured_mind') &&
      (unit.actionsThisFight ?? 0) % 3 === 0 &&
      isConscious(unit)
    ) {
      this.triggerFreeCounterStrike(unit, 'CYRIC SURGE!');
    }

    // Silvanus's Living Roots: every 2nd hero action entangles nearest foe for 1d6 Piercing + DC 13 STR save or Restrained (4s)
    if (
      unit.team === 'hero' &&
      !unit.isShadowDecoy &&
      p.economy === 'action' &&
      this.hasBlessing('silvanus_living_roots') &&
      (unit.actionsThisFight ?? 0) % 2 === 0 &&
      isConscious(unit)
    ) {
      const foe = this.units
        .filter((u) => u.team === 'enemy' && isConscious(u))
        .sort((a, b) => dist(unit.pos, a.pos) - dist(unit.pos, b.pos))[0];
      if (foe) {
        this.applyDamage(unit, foe, this.rng.d(6), 'piercing', false, "Silvanus's Roots");
        if (isConscious(foe)) {
          const save = rollSave(this.rng, foe, 'str', 13);
          if (!save.success) {
            this.addStatus(foe, 'restrained', unit.id, 4);
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: foe.id,
              team: foe.team,
              text: 'ROOT-BOUND!',
              style: 'gold',
            });
          }
        }
      }
    }

    // Bahamut's Platinum Breath: every 4th party action blasts nearest enemy 2d8 Radiant & grants +6 Temp HP to lowest-HP ally
    if (unit.team === 'hero' && !unit.isShadowDecoy && p.economy === 'action' && this.hasBlessing('bahamut_platinum_breath')) {
      this.bahamutPartyActions += 1;
      if (this.bahamutPartyActions % 4 === 0 && isConscious(unit)) {
        const foe = this.units
          .filter((u) => u.team === 'enemy' && isConscious(u))
          .sort((a, b) => dist(unit.pos, a.pos) - dist(unit.pos, b.pos))[0];
        if (foe) {
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: unit.id,
            team: unit.team,
            text: 'PLATINUM BREATH!',
            style: 'gold',
          });
          this.applyDamage(unit, foe, this.rng.roll('2d8').total, 'radiant', false, "Bahamut's Breath");
        }
        const lowest = this.units
          .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u))
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (lowest) {
          this.grantTempHp(lowest, 6, true);
        }
      }
    }

    // If main action finished, allow Haste extra attack + Bonus Action!
    if (p.economy === 'action') {
      if (hasStatus(unit, 'hasted') && isConscious(unit)) {
        this.performHasteExtraAttack(unit);
      }

      if (isConscious(unit)) {
        const startedBonusWindup = this.tryBonusAction(unit);
        if (!startedBonusWindup) {
          unit.timer = 0;
          unit.state = 'idle';
        }
      } else {
        unit.timer = 0;
      }
    } else {
      // Bonus action finished -> end turn
      unit.timer = 0;
      if (isConscious(unit)) unit.state = 'idle';
    }
  }

  private tryBonusAction(unit: Unit): boolean {
    if (!isConscious(unit)) return false;
    const decision = chooseAction(unit, 'bonus', this.units, this.summons, this.rng, this.resourceStance);
    if (!decision.chosen) return false;

    this.events.push({
      t: this.time,
      type: 'AI_DECISION',
      unitId: unit.id,
      unitName: unit.name,
      economy: 'bonus',
      chosenAbilityId: decision.chosen.abilityId,
      chosenName: decision.chosen.abilityName,
      topOptions: decision.topOptions,
    });

    if (decision.chosen.isBeltSlot !== undefined) {
      this.resolveBeltConsumable(unit, decision.chosen.isBeltSlot);
      return false;
    }

    if (decision.chosen.isSummonAttack) {
      this.resolveSpiritualWeaponAttack(unit, decision.chosen);
      return false;
    }

    const ab = unit.abilities.find((a) => a.id === decision.chosen?.abilityId);
    if (!ab) return false;

    // Only start bonus windup if in range right now
    unit.pendingAction = {
      abilityId: decision.chosen.abilityId,
      targetId: decision.chosen.targetId,
      point: decision.chosen.point ? { ...decision.chosen.point } : undefined,
      startedAt: this.time,
      economy: 'bonus',
    };
    if (!this.isPendingActionInRange(unit)) {
      unit.pendingAction = null;
      return false;
    }

    if (ab.windup > 0) {
      this.executeOrWindupPending(unit);
      return true;
    } else {
      this.finishCasting(unit);
      return false;
    }
  }

  private resolveBeltConsumable(unit: Unit, slotIdx: 0 | 1): void {
    if (!unit.quickBelt) return;
    const def = unit.quickBelt[slotIdx];
    if (!def) return;

    unit.quickBelt[slotIdx] = null;

    if (def.effect === 'heal' || def.effect === 'greater_heal' || def.effect === 'superior_heal') {
      let amount =
        def.effect === 'superior_heal'
          ? this.rng.roll('8d4').total + 8
          : def.effect === 'greater_heal'
            ? this.rng.roll('4d4').total + 4
            : this.rng.roll('2d4').total + 2;
      const drunk = unit.potionsDrunkThisFight ?? 0;
      unit.potionsDrunkThisFight = drunk + 1;
      // Potion Sickness on Hard Bosses & all Hell fights after drinking >1 healing potion
      if (this.isHardBossOrHell() && drunk >= 1) {
        amount = Math.max(1, Math.floor(amount * 0.5));
        this.addStatus(unit, 'potion_sickness', unit.id, 18);
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'POTION SICKNESS!',
          style: 'danger',
        });
      } else {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: `${def.name.toUpperCase()}!`,
          style: 'gold',
        });
      }
      this.applyHealing(unit, unit, amount, def.name);
    } else if (def.effect === 'antitoxin') {
      this.removeStatusesByKind(unit, 'poisoned');
      unit.resistances = Array.from(new Set([...(unit.resistances ?? []), 'poison']));
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'ANTITOXIN!',
        style: 'gold',
      });
    } else if (def.effect === 'resist_fire') {
      unit.resistances = Array.from(
        new Set([...(unit.resistances ?? []), 'fire', 'cold', 'lightning']),
      );
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'ELEMENTAL WARD!',
        style: 'gold',
      });
    } else if (def.effect === 'speed') {
      this.addStatus(unit, 'hasted', unit.id, 18);
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'POTION OF SPEED!',
        style: 'gold',
      });
    } else if (def.effect === 'oil_sharpness') {
      unit.stagedBuffs = [...(unit.stagedBuffs ?? []), 'oil_sharpness'];
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'OIL OF SHARPNESS!',
        style: 'gold',
      });
    } else if (def.effect === 'scroll_fireball') {
      const foe = this.units
        .filter((u) => u.team !== unit.team && isConscious(u))
        .sort((a, b) => edgeDistance(unit, a) - edgeDistance(unit, b))[0];
      if (foe) {
        const dc = unit.spellSaveDc ?? 15;
        const baseDmg = this.rng.roll('6d6').total;
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...unit.pos },
          to: { ...foe.pos },
          kind: 'fireball',
          aoeRadius: 15,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'SCROLL OF FIREBALL!',
          style: 'gold',
        });
        for (const u of this.units) {
          if (u.team !== unit.team && isConscious(u) && dist(foe.pos, u.pos) <= 15 + u.radius * 0.5) {
            const save = rollSave(this.rng, u, 'dex', dc, false, true);
            const evaded = save.success && Boolean(u.enemyTraits?.includes('skirmisher_evasion'));
            const dmg = evaded ? 0 : save.success ? Math.floor(baseDmg / 2) : baseDmg;
            if (dmg > 0) this.applyDamage(unit, u, dmg, 'fire', false, 'Scroll of Fireball');
          }
        }
      }
    } else if (def.effect === 'scroll_healing') {
      const healAmt = this.rng.roll('2d6').total + 4;
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'SCROLL OF HEALING!',
        style: 'gold',
      });
      for (const ally of this.units) {
        if (ally.team === unit.team && ally.state !== 'dead' && ally.state !== 'stable') {
          this.applyHealing(unit, ally, healAmt, 'Scroll of Healing');
        }
      }
    }
  }

  private performHasteExtraAttack(unit: Unit): void {
    const weapon = unit.abilities.find((a) => a.kind === 'weapon' && !a.isRanged) ??
      unit.abilities.find((a) => a.kind === 'weapon');
    if (!weapon) return;
    const enemies = this.units.filter(
      (u) => u.team !== unit.team && isConscious(u) && edgeDistance(unit, u) <= weapon.rangeFt,
    );
    if (enemies.length === 0) return;
    enemies.sort((a, b) => a.hp - b.hp);
    this.resolveWeaponAttack(unit, weapon, enemies[0], true);
  }

  private triggerFreeCounterStrike(unit: Unit, calloutText: string): void {
    const target = this.units
      .filter((u) => u.team !== unit.team && isConscious(u))
      .sort((a, b) => edgeDistance(unit, a) - edgeDistance(unit, b))[0];
    if (!target) return;
    this.events.push({
      t: this.time,
      type: 'CALLOUT',
      unitId: unit.id,
      team: unit.team,
      text: calloutText,
      style: 'gold',
    });
    const cantrip = unit.abilities.find((a) => a.kind === 'spell' && a.slotLevel === 0 && a.targeting === 'enemy');
    const weapon = unit.abilities.find((a) => a.kind === 'weapon');
    if (weapon && edgeDistance(unit, target) <= weapon.rangeFt) {
      this.resolveWeaponAttack(unit, weapon, target, true);
    } else if (cantrip) {
      this.resolveAbilityEffect(unit, cantrip, target.id, target.pos, 1.0);
    } else if (weapon) {
      this.resolveWeaponAttack(unit, weapon, target, true);
    }
  }

  private resolveAbilityEffect(
    unit: Unit,
    ab: AbilityDef,
    targetId?: string,
    point?: Vec2,
    powerMult = 1.0,
  ): void {
    const agonyBonus =
      (unit.team === 'hero' && this.hasBlessing('loviatar_agony_pact') ? (unit.agonyStacks ?? 0) : 0) +
      this.getWaukeenBonus(unit) -
      (unit.team === 'enemy' ? (unit.psychicFractureStacks ?? 0) : 0);
    const hazardSpellMult = this.endlessHazard === 'Arcane Overcharge' && ab.kind === 'spell' ? 1.25 : 1.0;
    const totalMult = powerMult * hazardSpellMult;

    switch (ab.effect) {
      case 'melee_attack':
      case 'ranged_attack':
      case 'wolf_bite':
      case 'reckless_attack': {
        const tgt = this.units.find((u) => u.id === targetId);
        if (!tgt || !isConscious(tgt)) return;
        const count = ab.multiattack ?? 1;
        for (let i = 0; i < count; i++) {
          if (!isConscious(tgt)) break;
          this.resolveWeaponAttack(unit, ab, tgt, false);
        }
        break;
      }
      case 'maneuver_trip': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        this.resolveWeaponAttack(unit, ab, tgt, false);
        if (isConscious(tgt)) {
          const dc = (ab.saveDc ?? 13) + agonyBonus;
          const save = rollSave(this.rng, tgt, 'str', dc);
          if (!save.success) this.addStatus(tgt, 'prone', unit.id, ab.statusDuration ?? 6);
        }
        break;
      }
      case 'divine_smite': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'DIVINE SMITE!', style: 'gold' });
        this.resolveWeaponAttack(unit, ab, tgt, false);
        if (isConscious(tgt)) {
          const smiteDmg = Math.max(1, Math.round(this.rng.roll('2d8').total * totalMult));
          this.applyDamage(unit, tgt, smiteDmg, 'radiant', false, 'Divine Smite');
        }
        break;
      }
      case 'barbarian_rage': {
        this.addStatus(unit, 'raging', unit.id, 24);
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'RAGE!', style: 'danger' });
        break;
      }
      case 'wild_shape': {
        const bonusHp = this.rng.roll(ab.healDice ?? '2d8').total + (ab.healFlat ?? 10);
        this.grantTempHp(unit, bonusHp);
        this.addStatus(unit, 'raging', unit.id, 18);
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: `WILD SHAPE (+${bonusHp} THP)!`, style: 'gold' });
        break;
      }
      case 'self_dodge': {
        this.addStatus(unit, 'dodging', unit.id, 6);
        break;
      }
      case 'shield_spell': {
        this.addStatus(unit, 'shielded', unit.id, 6);
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'SHIELD (+5 AC)!', style: 'normal' });
        break;
      }
      case 'misty_step': {
        this.addStatus(unit, 'disengaged', unit.id, 4);
        const dirX = unit.team === 'hero' ? 1 : -1;
        unit.pos.x = clamp(unit.pos.x + dirX * 22, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'MISTY STEP!', style: 'normal' });
        break;
      }
      case 'bless_single': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u)) ?? unit;
        this.addStatus(tgt, 'blessed', unit.id, 12);
        break;
      }
      case 'greater_invisibility': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u)) ?? unit;
        const eid = this.addStatus(tgt, 'invisible', unit.id, 18, ab.id);
        unit.concentration = { spellId: ab.id, spellName: ab.name, effectIds: [eid] };
        break;
      }
      case 'mark_target': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        const eid = this.addStatus(tgt, 'marked', unit.id, 18, ab.id);
        if (ab.concentration) unit.concentration = { spellId: ab.id, spellName: ab.name, effectIds: [eid] };
        break;
      }
      case 'counterspell': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        if (tgt.state === 'casting') {
          tgt.pendingAction = null;
          tgt.windupRemaining = 0;
          tgt.state = 'idle';
        }
        if (tgt.concentration) this.breakConcentration(tgt, 'Counterspelled');
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'COUNTERSPELL!', style: 'gold' });
        break;
      }
      case 'magic_missile': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        this.events.push({ t: this.time, type: 'PROJECTILE', from: { ...unit.pos }, to: { ...tgt.pos }, kind: 'sacred_flame', targetId: tgt.id });
        const dmg = Math.max(1, Math.round(this.rng.roll(ab.damageDice ?? '3d4+3').total * totalMult));
        this.applyDamage(unit, tgt, dmg, 'force', false, ab.name);
        break;
      }
      case 'spell_attack': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        this.events.push({ t: this.time, type: 'PROJECTILE', from: { ...unit.pos }, to: { ...tgt.pos }, kind: ab.damageType === 'fire' ? 'firebolt' : 'sacred_flame', targetId: tgt.id });
        const sharAmbush = unit.team === 'hero' && this.hasBlessing('shar_empty_veil') && hasStatus(unit, 'invisible');
        const suneAtk = unit.team === 'hero' && this.hasBlessing('sune_rapturous_aura') && this.hasConsciousAllyWithin(unit, 15) ? 2 : 0;
        const suneDefPenalty = tgt.team === 'hero' && this.hasBlessing('sune_rapturous_aura') && this.hasConsciousAllyWithin(tgt, 15) ? -1 : 0;
        const baneAtk = unit.team === 'hero' && this.hasBlessing('bane_iron_tyranny') ? (unit.baneKillStacks ?? 0) * 2 : 0;
        let spellCritMin = sharAmbush ? 18 : 20;
        if (unit.team === 'enemy' && this.hasBlessing('tharizdun_entropic_rift')) spellCritMin = Math.min(spellCritMin, 19);
        const atk = rollAttack(
          this.rng,
          unit,
          tgt,
          (ab.attackBonus ?? unit.spellAttackBonus ?? 5) + agonyBonus + suneAtk + suneDefPenalty + baneAtk,
          ab.isRanged,
          spellCritMin,
          this.units,
        );
        if (sharAmbush) {
          unit.statuses = unit.statuses.filter((s) => s.kind !== 'invisible');
        }
        if (atk.result === 'crit' && unit.team === 'enemy' && this.hasBlessing('tyr_scales_of_justice') && !unit.justiceMarked) {
          unit.justiceMarked = true;
          this.events.push({ t: this.time, type: 'CALLOUT', unitId: unit.id, team: unit.team, text: 'MARKED BY JUSTICE!', style: 'gold' });
        }
        this.emitAttackEvent(unit, tgt, ab.name, atk);
        if (atk.result === 'hit' || atk.result === 'crit') {
          const arcaneBonus = unit.team === 'hero' && this.hasBlessing('blessing_arcane') ? 3 : 0;
          const raw = this.rng.roll(ab.damageDice ?? '1d10', atk.result === 'crit').total + arcaneBonus;
          const dmg = Math.max(1, Math.round(raw * totalMult));
          this.applyDamage(unit, tgt, dmg, ab.damageType ?? 'force', atk.result === 'crit', ab.name);
          if (unit.team === 'hero') {
            this.applyHeroOnHitPatronProcs(unit, tgt, atk.result === 'crit', true);
          }
          if (ab.statusEffect && isConscious(tgt)) {
            this.addStatus(tgt, ab.statusEffect, unit.id, ab.statusDuration ?? 6);
          }
        }
        break;
      }
      case 'spell_save': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        const dc = (ab.saveDc ?? unit.spellSaveDc ?? 13) + agonyBonus;
        const save = rollSave(this.rng, tgt, ab.saveAbility ?? 'wis', dc, false, true);
        this.events.push({
          t: this.time,
          type: 'SAVE_ROLLED',
          unitId: tgt.id,
          unitName: tgt.name,
          ability: ab.saveAbility ?? 'wis',
          roll: save.roll,
          blessBonus: save.blessBonus,
          bonus: save.bonus,
          total: save.total,
          dc,
          success: save.success,
          sourceName: ab.name,
        });
        if (!save.success) {
          if (ab.damageDice) {
            const dmg = Math.max(1, Math.round(this.rng.roll(ab.damageDice).total * totalMult));
            this.applyDamage(unit, tgt, dmg, ab.damageType ?? 'psychic', false, ab.name);
          }
          if (ab.statusEffect && isConscious(tgt)) {
            const eid = this.addStatus(tgt, ab.statusEffect, unit.id, ab.statusDuration ?? 8, ab.concentration ? ab.id : undefined);
            if (ab.concentration) unit.concentration = { spellId: ab.id, spellName: ab.name, effectIds: [eid] };
          }
        }
        break;
      }
      case 'aoe_save':
      case 'aoe_save_enemies_only': {
        const center = point ?? unit.pos;
        const radius = ab.aoe?.radius ?? 15;
        const dc = (ab.saveDc ?? unit.spellSaveDc ?? 13) + agonyBonus;
        const baseDmg = ab.damageDice ? Math.max(1, Math.round(this.rng.roll(ab.damageDice).total * totalMult)) : 0;
        const enemiesOnly = ab.effect === 'aoe_save_enemies_only';
        const saveAbil = ab.saveAbility ?? 'dex';
        const isSpellAbility = Boolean(ab.slotLevel || ab.kind === 'spell');
        for (const u of this.units) {
          if (!isConscious(u)) continue;
          if (enemiesOnly && u.team === unit.team) continue;
          if (dist(center, u.pos) <= radius + u.radius * 0.5) {
            const save = rollSave(this.rng, u, saveAbil, dc, false, isSpellAbility);
            if (baseDmg > 0) {
              const evaded =
                save.success &&
                saveAbil === 'dex' &&
                Boolean(u.enemyTraits?.includes('skirmisher_evasion'));
              const dmg = evaded ? 0 : save.success ? Math.floor(baseDmg / 2) : baseDmg;
              if (dmg > 0) this.applyDamage(unit, u, dmg, ab.damageType ?? 'force', false, ab.name);
            }
            if (!save.success && ab.statusEffect && isConscious(u)) {
              this.addStatus(u, ab.statusEffect, unit.id, ab.statusDuration ?? 6);
            }
          }
        }
        break;
      }
      case 'mass_heal': {
        const baseHeal = Math.max(1, Math.round((this.rng.roll(ab.healDice ?? '3d8').total + (ab.healFlat ?? 5)) * powerMult));
        for (const ally of this.units) {
          if (ally.team === unit.team && ally.state !== 'dead' && ally.state !== 'stable') {
            this.applyHealing(unit, ally, baseHeal, ab.name);
          }
        }
        break;
      }
      case 'revivify':
      case 'heal_major': {
        const tgt = this.units.find((u) => u.id === targetId && u.state !== 'dead' && u.state !== 'stable');
        if (!tgt) return;
        const amt = Math.max(1, Math.round((this.rng.roll(ab.healDice ?? '2d8').total + (ab.healFlat ?? 10)) * powerMult));
        this.applyHealing(unit, tgt, amt, ab.name);
        if (ab.effect === 'heal_major') {
          this.removeStatusesByKind(tgt, 'poisoned');
          this.removeStatusesByKind(tgt, 'burning');
          this.removeStatusesByKind(tgt, 'frightened');
        }
        break;
      }
      case 'action_surge': {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'ACTION SURGE!',
          style: 'gold',
        });
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u)) ??
          this.units.find(
            (u) => u.team !== unit.team && isConscious(u) && edgeDistance(unit, u) <= ab.rangeFt,
          );
        if (tgt) {
          this.resolveWeaponAttack(unit, ab, tgt, false);
        }
        break;
      }
      case 'second_wind': {
        const roll = this.rng.roll(ab.healDice ?? '1d10');
        const amount = roll.total + (ab.healFlat ?? 3);
        this.applyHealing(unit, unit, amount, ab.name);
        break;
      }
      case 'cure_wounds':
      case 'healing_word': {
        const tgt = this.units.find((u) => u.id === targetId);
        if (!tgt || tgt.state === 'dead' || tgt.state === 'stable') return;
        const roll = this.rng.roll(ab.healDice ?? '1d4');
        const amount = roll.total + (ab.healFlat ?? 3);
        this.applyHealing(unit, tgt, amount, ab.name);
        break;
      }
      case 'sacred_flame': {
        const tgt = this.units.find((u) => u.id === targetId);
        if (!tgt || !isConscious(tgt)) return;
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...unit.pos },
          to: { ...tgt.pos },
          kind: 'sacred_flame',
          targetId: tgt.id,
        });
        const dc = ab.saveDc ?? unit.spellSaveDc ?? 13;
        const save = rollSave(this.rng, tgt, 'dex', dc, false, true);
        this.events.push({
          t: this.time,
          type: 'SAVE_ROLLED',
          unitId: tgt.id,
          unitName: tgt.name,
          ability: 'dex',
          roll: save.roll,
          blessBonus: save.blessBonus,
          bonus: save.bonus,
          total: save.total,
          dc,
          success: save.success,
          sourceName: ab.name,
        });
        if (!save.success) {
          const arcaneBonus = unit.team === 'hero' && this.hasBlessing('blessing_arcane') ? 3 : 0;
          const dmg = this.rng.roll(ab.damageDice ?? '1d8').total + arcaneBonus;
          this.applyDamage(unit, tgt, dmg, 'radiant', false, ab.name);
        } else {
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: tgt.id,
            team: tgt.team,
            text: 'SAVED!',
            style: 'normal',
          });
        }
        break;
      }
      case 'bless': {
        const allies = this.units
          .filter(
            (u) =>
              u.team === unit.team &&
              isConscious(u) &&
              edgeDistance(unit, u) <= ab.rangeFt + 15,
          )
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, 3);
        const effectIds: string[] = [];
        for (const a of allies) {
          effectIds.push(this.addStatus(a, 'blessed', unit.id, 18, ab.id));
        }
        if (ab.concentration) {
          unit.concentration = { spellId: ab.id, spellName: ab.name, effectIds };
          this.events.push({
            t: this.time,
            type: 'CONCENTRATION_STARTED',
            unitId: unit.id,
            unitName: unit.name,
            spellId: ab.id,
            spellName: ab.name,
          });
        }
        break;
      }
      case 'leadership': {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'FOR THE WARLORD!',
          style: 'gold',
        });
        for (const a of this.units) {
          if (a.team === unit.team && isConscious(a) && edgeDistance(unit, a) <= ab.rangeFt) {
            this.addStatus(a, 'leadership', unit.id, 12);
          }
        }
        break;
      }
      case 'spiritual_weapon': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        const pos = tgt ? { x: tgt.pos.x + 3, y: tgt.pos.y } : { x: unit.pos.x - 10, y: unit.pos.y };
        const sw: Summon = {
          id: uid('sw'),
          ownerId: unit.id,
          team: unit.team,
          kind: 'spiritual_weapon',
          name: 'Spiritual Weapon',
          pos,
          expiresAt: this.time + 18,
          attackBonus: ab.attackBonus ?? 5,
          damageDice: ab.damageDice ?? '1d8+3',
          damageType: ab.damageType ?? 'force',
        };
        this.summons.push(sw);
        this.events.push({ t: this.time, type: 'SUMMON_CREATED', summon: sw });
        if (tgt) {
          this.resolveSummonAttack(unit, sw, tgt);
        }
        break;
      }
      case 'fire_bolt': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...unit.pos },
          to: { ...tgt.pos },
          kind: 'firebolt',
          targetId: tgt.id,
        });
        const atk = rollAttack(
          this.rng,
          unit,
          tgt,
          ab.attackBonus ?? 5,
          true,
          20,
          this.units,
        );
        this.emitAttackEvent(unit, tgt, ab.name, atk);
        if (atk.result === 'hit' || atk.result === 'crit') {
          const arcaneBonus = unit.team === 'hero' && this.hasBlessing('blessing_arcane') ? 3 : 0;
          const dmg =
            this.rng.roll(ab.damageDice ?? '1d10', atk.result === 'crit').total + arcaneBonus;
          this.applyDamage(unit, tgt, dmg, 'fire', atk.result === 'crit', ab.name);
        }
        break;
      }
      case 'fireball': {
        if (!point) return;
        const radius = ab.aoe?.radius ?? 15;
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...unit.pos },
          to: { ...point },
          kind: 'fireball',
          aoeRadius: radius,
        });
        const dc = ab.saveDc ?? unit.spellSaveDc ?? 13;
        const arcaneBonus = unit.team === 'hero' && this.hasBlessing('blessing_arcane') ? 3 : 0;
        const baseDmg = this.rng.roll(ab.damageDice ?? '6d6').total + arcaneBonus;
        let alliesHit = 0;
        let friendlyDmgTotal = 0;
        let allyDownedByBlast = false;
        for (const u of this.units) {
          if (!isConscious(u)) continue;
          if (dist(point, u.pos) <= radius + u.radius * 0.5) {
            const save = rollSave(this.rng, u, 'dex', dc, false, true);
            this.events.push({
              t: this.time,
              type: 'SAVE_ROLLED',
              unitId: u.id,
              unitName: u.name,
              ability: 'dex',
              roll: save.roll,
              blessBonus: save.blessBonus,
              bonus: save.bonus,
              total: save.total,
              dc,
              success: save.success,
              sourceName: ab.name,
            });
            const evaded = save.success && Boolean(u.enemyTraits?.includes('skirmisher_evasion'));
            const dmg = evaded ? 0 : save.success ? Math.floor(baseDmg / 2) : baseDmg;
            if (dmg > 0) {
              const isFriendly = u.team === unit.team;
              this.applyDamage(
                unit,
                u,
                dmg,
                'fire',
                false,
                isFriendly ? `${ab.name} (Friendly Fire!)` : ab.name,
              );
              if (isFriendly) {
                alliesHit += 1;
                friendlyDmgTotal += dmg;
                if (u.hp === 0) allyDownedByBlast = true;
              }
            }
          }
        }
        if (unit.team === 'hero' && alliesHit > 0) {
          this.events.push({
            t: this.time,
            type: 'AI_BLUNDER',
            unitId: unit.id,
            unitName: unit.name,
            text: `${unit.name} roasted ${alliesHit} ${alliesHit === 1 ? 'ally' : 'allies'} with Fireball (${friendlyDmgTotal} friendly fire)!`,
            severity: 2 + (allyDownedByBlast ? 2 : 0),
          });
        }
        break;
      }
      case 'haste': {
        const tgt = this.units.find((u) => u.id === targetId && isConscious(u));
        if (!tgt) return;
        const statusId = this.addStatus(tgt, 'hasted', unit.id, 18, ab.id);
        unit.concentration = {
          spellId: ab.id,
          spellName: ab.name,
          effectIds: [statusId],
        };
        this.events.push({
          t: this.time,
          type: 'CONCENTRATION_STARTED',
          unitId: unit.id,
          unitName: unit.name,
          spellId: ab.id,
          spellName: ab.name,
        });
        break;
      }
      case 'web': {
        if (!point) return;
        const zone: Zone = {
          id: uid('web'),
          ownerId: unit.id,
          team: unit.team,
          kind: 'web',
          pos: { ...point },
          radius: ab.aoe?.radius ?? 10,
          expiresAt: this.time + 18,
          saveDc: ab.saveDc ?? 13,
          concentrationOf: unit.id,
        };
        this.zones.push(zone);
        this.events.push({ t: this.time, type: 'ZONE_CREATED', zone });
        unit.concentration = {
          spellId: ab.id,
          spellName: ab.name,
          effectIds: [],
        };
        this.events.push({
          t: this.time,
          type: 'CONCENTRATION_STARTED',
          unitId: unit.id,
          unitName: unit.name,
          spellId: ab.id,
          spellName: ab.name,
        });
        this.checkWebZones();
        break;
      }
      case 'cunning_disengage':
      case 'nimble_escape': {
        this.addStatus(unit, 'disengaged', unit.id, 4);
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: ab.id === 'nimble_escape' ? 'NIMBLE ESCAPE!' : 'DISENGAGE!',
          style: 'normal',
        });
        // Immediate tactical step away or toward flank
        const isSkirmisher =
          unit.visualKind === 'rogue' || unit.visualKind === 'monk' || unit.visualKind === 'ranger';
        const dirX = unit.team === 'hero' ? (isSkirmisher ? -6 : 6) : -8;
        unit.pos.x = clamp(unit.pos.x + dirX, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        break;
      }
      case 'brutal_cleave': {
        // Damage happens in stepTelegraphs() at resolveAt!
        break;
      }
      case 'earthshaker_leap': {
        // Act 1 Boss (Krag-Maw): Leaps onto the target cluster, dealing 2d8+3 Bludgeoning + DC 14 STR save or Prone!
        const dst = point ?? unit.pos;
        unit.pos.x = clamp(dst.x, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        unit.pos.y = clamp(dst.y, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        const rad = ab.aoe?.radius ?? 14;
        const dc = ab.saveDc ?? 14;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'EARTHSHAKER LEAP!',
          style: 'danger',
          isBanner: true,
        });
        for (const h of this.units) {
          if (h.team === unit.team || !isConscious(h)) continue;
          if (dist(unit.pos, h.pos) <= rad + h.radius * 0.5) {
            const raw = this.rng.roll(ab.damageDice ?? '2d8+3').total;
            const save = rollSave(this.rng, h, 'str', dc);
            this.events.push({
              t: this.time,
              type: 'SAVE_ROLLED',
              unitId: h.id,
              unitName: h.name,
              ability: 'str',
              roll: save.roll,
              blessBonus: save.blessBonus,
              bonus: save.bonus,
              total: save.total,
              dc,
              success: save.success,
              sourceName: ab.name,
            });
            const dealt = save.success ? Math.floor(raw / 2) : raw;
            this.applyDamage(unit, h, dealt, 'bludgeoning', false, ab.name);
            if (!save.success && isConscious(h) && !h.immuneProneRestrained) {
              this.addStatus(h, 'prone', unit.id, 4);
            }
          }
        }
        break;
      }
      case 'soul_harvest_nova': {
        // Act 2 Boss (Malakor): 18 ft Necrotic Nova, DC 15 CON or 3d6 Necrotic + Grievous Wounds, heals boss 4 HP/hero hit!
        const center = point ?? unit.pos;
        const rad = ab.aoe?.radius ?? 18;
        const dc = ab.saveDc ?? 15;
        let hitCount = 0;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'SOUL HARVEST NOVA!',
          style: 'danger',
          isBanner: true,
        });
        for (const h of this.units) {
          if (h.team === unit.team || !isConscious(h)) continue;
          if (dist(center, h.pos) <= rad + h.radius * 0.5) {
            hitCount++;
            const raw = this.rng.roll(ab.damageDice ?? '3d6').total;
            const save = rollSave(this.rng, h, 'con', dc);
            this.events.push({
              t: this.time,
              type: 'SAVE_ROLLED',
              unitId: h.id,
              unitName: h.name,
              ability: 'con',
              roll: save.roll,
              blessBonus: save.blessBonus,
              bonus: save.bonus,
              total: save.total,
              dc,
              success: save.success,
              sourceName: ab.name,
            });
            const dealt = save.success ? Math.floor(raw / 2) : raw;
            this.applyDamage(unit, h, dealt, 'necrotic', false, ab.name);
            if (!save.success && isConscious(h)) {
              this.addStatus(h, 'grievous_wounds', unit.id, 6);
            }
          }
        }
        if (hitCount > 0 && isConscious(unit)) {
          this.applyHealing(unit, unit, hitCount * 4, 'Soul Harvest');
        }
        break;
      }
      case 'meteor_rupture': {
        // Act 3 Final Boss (Ignis-Vael): Calls a blazing Obsidian Meteor onto the hero cluster!
        const center = point ?? unit.pos;
        const rad = ab.aoe?.radius ?? 14;
        const dc = ab.saveDc ?? 16;
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...unit.pos },
          to: { ...center },
          kind: 'fireball',
          aoeRadius: rad,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: unit.id,
          team: unit.team,
          text: 'METEOR RUPTURE!',
          style: 'danger',
          isBanner: true,
        });
        for (const h of this.units) {
          if (h.team === unit.team || !isConscious(h)) continue;
          if (dist(center, h.pos) <= rad + h.radius * 0.5) {
            const raw = this.rng.roll(ab.damageDice ?? '4d6+4').total;
            const save = rollSave(this.rng, h, 'dex', dc);
            this.events.push({
              t: this.time,
              type: 'SAVE_ROLLED',
              unitId: h.id,
              unitName: h.name,
              ability: 'dex',
              roll: save.roll,
              blessBonus: save.blessBonus,
              bonus: save.bonus,
              total: save.total,
              dc,
              success: save.success,
              sourceName: ab.name,
            });
            const dealt = save.success ? Math.floor(raw / 2) : raw;
            this.applyDamage(unit, h, dealt, 'fire', false, ab.name);
            if (!save.success && isConscious(h)) {
              this.addStatus(h, 'burning', unit.id, 6);
              if (!h.immuneProneRestrained) this.addStatus(h, 'prone', unit.id, 4);
            }
          }
        }
        break;
      }
    }
  }

  private resolveSpiritualWeaponAttack(caster: Unit, cand: CandidateAction): void {
    const sw = this.summons.find((s) => s.id === cand.summonId);
    const tgt = this.units.find((u) => u.id === cand.targetId && isConscious(u));
    if (!sw || !tgt) return;
    sw.pos = { x: tgt.pos.x + (caster.team === 'hero' ? 3.5 : -3.5), y: tgt.pos.y };
    this.resolveSummonAttack(caster, sw, tgt);
  }

  private resolveSummonAttack(caster: Unit, sw: Summon, tgt: Unit): void {
    const atk = rollAttack(this.rng, caster, tgt, sw.attackBonus, false, 20, this.units);
    this.emitAttackEvent(caster, tgt, sw.name, atk);
    if (atk.result === 'hit' || atk.result === 'crit') {
      const dmg = this.rng.roll(sw.damageDice, atk.result === 'crit').total;
      this.applyDamage(caster, tgt, dmg, sw.damageType, atk.result === 'crit', sw.name);
    }
  }

  private resolveWeaponAttack(
    attacker: Unit,
    ab: AbilityDef,
    target: Unit,
    isHasteExtra: boolean,
  ): void {
    if (!isConscious(target)) return;
    attacker.facing = Math.atan2(target.pos.y - attacker.pos.y, target.pos.x - attacker.pos.x);

    if (ab.isRanged) {
      this.events.push({
        t: this.time,
        type: 'PROJECTILE',
        from: { ...attacker.pos },
        to: { ...target.pos },
        kind: attacker.visualKind === 'rogue' ? 'dagger' : 'arrow',
        targetId: target.id,
      });
    }

    // Bahamut's Guardian Wings: 1/battle, when an enemy attacks your lowest-HP backliner in melee,
    // your healthiest frontliner swaps positions with them to intercept the blow!
    if (
      !ab.isRanged &&
      attacker.team === 'enemy' &&
      target.team === 'hero' &&
      !target.isShadowDecoy &&
      this.hasBlessing('bahamut_platinum_breath')
    ) {
      const consciousHeroes = this.units.filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u));
      const anyUsed = consciousHeroes.some((h) => h.bahamutSwapUsed);
      if (!anyUsed && consciousHeroes.length >= 2) {
        const lowest = [...consciousHeroes].sort((a, b) => a.hp - b.hp)[0];
        const healthiest = [...consciousHeroes].filter((h) => h.id !== lowest.id).sort((a, b) => b.hp - a.hp)[0];
        if (lowest && healthiest && target.id === lowest.id) {
          healthiest.bahamutSwapUsed = true;
          const tmpPos = { ...target.pos };
          target.pos = { ...healthiest.pos };
          healthiest.pos = tmpPos;
          target = healthiest;
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: healthiest.id,
            team: healthiest.team,
            text: 'GUARDIAN WINGS!',
            style: 'gold',
          });
        }
      }
    }

    const oilBonus = attacker.stagedBuffs?.includes('oil_sharpness') ? 2 : 0;
    const warAtkBonus =
      attacker.team === 'hero' && this.hasBlessing('blessing_war') ? 1 : 0;
    const ascWrathAtk =
      attacker.team === 'hero' && this.hasBlessing('asc_domain_wrath') ? 2 : 0;
    const ascOverloadAtk =
      attacker.team === 'hero' && this.hasBlessing('asc_pact_overload') ? 3 : 0;
    const agonyBonus =
      attacker.team === 'hero' && this.hasBlessing('loviatar_agony_pact') ? (attacker.agonyStacks ?? 0) : 0;
    const quickDrawPenalty = attacker.quirks?.includes('quick_draw') ? -1 : 0;
    const isShadowStrike =
      attacker.team === 'hero' &&
      this.hasBlessing('blessing_shadow') &&
      (attacker.archetype === 'skirmisher' || ab.damageType === 'piercing');
    const wasInvisible = hasStatus(attacker, 'invisible');
    let effCritMin = isShadowStrike ? Math.min(ab.critMin ?? 20, 19) : (ab.critMin ?? 20);
    if (
      attacker.team === 'hero' &&
      (this.hasBlessing('bhaal_crimson_tithe') || this.hasBlessing('asc_pact_overload'))
    ) {
      effCritMin = Math.min(effCritMin, 19);
    }
    if (this.endlessHazard === 'Bloodmoon Frenzy') {
      effCritMin = Math.min(effCritMin, 19);
    }
    if (
      attacker.team === 'hero' &&
      target.team === 'enemy' &&
      ab.damageType === 'piercing' &&
      this.hasBlessing('shevarash_pinning_volley')
    ) {
      const pierceHits = this.getTargetDamageTypeHits(target.id, 'piercing');
      if (pierceHits > 0) {
        effCritMin = Math.max(16, effCritMin - Math.min(4, pierceHits));
      }
    }

    const psychicPenalty = attacker.team === 'enemy' ? -(attacker.psychicFractureStacks ?? 0) : 0;
    const totalAtkBonus =
      (ab.attackBonus ?? 4) +
      oilBonus +
      warAtkBonus +
      ascWrathAtk +
      ascOverloadAtk +
      agonyBonus +
      quickDrawPenalty +
      psychicPenalty;

    let atk = rollAttack(
      this.rng,
      attacker,
      target,
      totalAtkBonus,
      ab.isRanged,
      effCritMin,
      this.units,
    );

    // Tharizdun's Inverted d20: BOTH sides Crit on 1-2 and Auto-Miss on 19-20!
    if (this.hasBlessing('tharizdun_entropic_rift')) {
      if (atk.kept <= 2) {
        atk = { ...atk, result: 'crit' };
      } else if (atk.kept >= 19) {
        atk = { ...atk, result: 'nat1' };
      }
    }

    if (wasInvisible) {
      attacker.statuses = attacker.statuses.filter((s) => s.kind !== 'invisible');
    }

    // Spell-Scarred Quirk: Nat 1 deals 1d4 Psychic self-feedback
    if (atk.result === 'nat1' && attacker.quirks?.includes('spell_scarred') && isConscious(attacker)) {
      this.applyDamage(attacker, attacker, this.rng.d(4), 'psychic', false, 'Spell-Scarred Feedback');
    }

    // Beshaba's Loaded Dice: Hero Nat 1 triggers free counter-attack/cantrip; Enemy Nat 20 deals 2d6 Psychic backlash!
    if (this.hasBlessing('beshaba_loaded_dice')) {
      if (atk.result === 'nat1' && attacker.team === 'hero' && !isHasteExtra) {
        this.triggerFreeCounterStrike(attacker, "BESHABA'S COUNTER!");
      } else if (atk.kept === 20 && attacker.team === 'enemy') {
        const backlash = this.rng.roll('2d6').total;
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: attacker.id, team: attacker.team, text: 'LOADED DICE BACKLASH!', style: 'gold' });
        this.applyDamage(target, attacker, backlash, 'psychic', false, "Beshaba's Backlash");
      }
    }

    // Favor of the Laughing Coin: reroll 1st Nat 1 attack fumble per hero per fight
    if (
      atk.result === 'nat1' &&
      attacker.team === 'hero' &&
      this.hasBlessing('blessing_fortune') &&
      !this.fortuneRerollUsed.has(attacker.id)
    ) {
      this.fortuneRerollUsed.add(attacker.id);
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: attacker.id,
        team: attacker.team,
        text: 'FORTUNE REROLL!',
        style: 'gold',
      });
      atk = rollAttack(
        this.rng,
        attacker,
        target,
        totalAtkBonus,
        ab.isRanged,
        effCritMin,
        this.units,
      );
    }

    // Shield Reaction check (any hero knowing Shield + L1 slot)
    const canShield =
      target.visualKind === 'wizard' || target.abilities.some((a) => a.id === 'shield');
    if (
      atk.result === 'hit' &&
      target.reactionAvailable &&
      canShield &&
      target.slots[1].cur > 0 &&
      !hasStatus(target, 'shielded') &&
      atk.total < effectiveAc(target) + 5 &&
      (this.resourceStance !== 'conserve' || target.hp <= target.maxHp * 0.45) &&
      this.rng.chance() < 0.85
    ) {
      target.reactionAvailable = false;
      target.slots[1].cur -= 1;
      this.addStatus(target, 'shielded', target.id, 6);
      const newAc = effectiveAc(target);
      const turnedMiss = atk.total < newAc;
      this.events.push({
        t: this.time,
        type: 'REACTION_TRIGGERED',
        unitId: target.id,
        unitName: target.name,
        reactionName: 'Shield',
        triggerDesc: `Raised AC to ${newAc} vs ${atk.total}`,
        mitigated: turnedMiss ? Math.round(ab.avgDmg) : 0,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: 'SHIELD!',
        style: 'normal',
      });
      atk = {
        ...atk,
        ac: newAc,
        result: turnedMiss ? 'miss' : 'hit',
      };
    }

    // Chaotic alignment Nat 1 fumble: loses Reaction
    if (atk.result === 'nat1' && attacker.alignment?.law === 'chaotic') {
      attacker.reactionAvailable = false;
    }

    this.emitAttackEvent(attacker, target, isHasteExtra ? `${ab.name} (Haste)` : ab.name, atk);

    // Aegis of the Eternal Bastion: reflects 1d8 Force to melee attackers once per 6s cycle
    if (
      !ab.isRanged &&
      target.legendaryEffects?.includes('aegis_eternal_bastion') &&
      !target.bastionReflectUsedThisCycle &&
      isConscious(target) &&
      isConscious(attacker)
    ) {
      target.bastionReflectUsedThisCycle = true;
      const forceDmg = this.rng.d(8);
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: 'BASTION RIPOSTE!',
        style: 'gold',
      });
      this.applyDamage(target, attacker, forceDmg, 'force', false, 'Aegis of the Eternal Bastion');
    }

    // Riposte Reaction (Battle Master or Sentinel) when an enemy melee attack misses
    if (
      !ab.isRanged &&
      (atk.result === 'miss' || atk.result === 'nat1') &&
      target.team === 'hero' &&
      target.reactionAvailable &&
      isConscious(target) &&
      isConscious(attacker) &&
      (target.subclassName === 'Battle Master' || target.feats?.includes('Sentinel'))
    ) {
      const meleeWpn = target.abilities.find((a) => a.kind === 'weapon' && !a.isRanged);
      if (meleeWpn && edgeDistance(target, attacker) <= meleeWpn.rangeFt + 2) {
        target.reactionAvailable = false;
        this.events.push({
          t: this.time,
          type: 'REACTION_TRIGGERED',
          unitId: target.id,
          unitName: target.name,
          reactionName: 'Riposte',
          triggerDesc: `Counter-struck ${attacker.name} after miss`,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: target.team,
          text: 'RIPOSTE!',
          style: 'gold',
        });
        this.resolveWeaponAttack(target, meleeWpn, attacker, true);
      }
    }

    if (atk.result === 'hit' || atk.result === 'crit') {
      const isCrit = atk.result === 'crit' && !target.critImmune;
      let dmg = this.rng.roll(ab.damageDice ?? '1d6', isCrit).total + oilBonus;
      if (isCrit && attacker.critExtraDice) {
        dmg += this.rng.roll(attacker.critExtraDice).total;
      }
      if (attacker.team === 'hero' && !ab.isRanged && this.hasBlessing('blessing_war')) {
        dmg += 2;
      }
      if (attacker.team === 'hero' && this.hasBlessing('gond_clockwork_arsenal')) {
        dmg += 1;
      }
      if (attacker.team === 'hero' && this.hasBlessing('asc_domain_wrath')) {
        dmg += this.rng.d(6);
      }
      if (
        attacker.team === 'hero' &&
        this.hasBlessing('asc_pact_dominion') &&
        !this.dominionBonusUsedThisTurn.has(attacker.id)
      ) {
        this.dominionBonusUsedThisTurn.add(attacker.id);
        dmg += this.rng.roll('2d6', isCrit).total;
      }
      // Hero Aura Damage bonuses from nearby allies (Marshal's Signet, Horn of Valhalla, Choir-Bell, etc.)
      if (attacker.team === 'hero') {
        for (const ally of this.units) {
          if (
            ally.team === 'hero' &&
            ally.id !== attacker.id &&
            isConscious(ally) &&
            (ally.auraAllyDamage ?? 0) > 0 &&
            dist(attacker.pos, ally.pos) <= 18
          ) {
            dmg += ally.auraAllyDamage!;
          }
        }
      }
      if (!ab.isRanged && hasStatus(attacker, 'raging')) {
        dmg += 2;
      }
      if (hasStatus(target, 'marked')) {
        dmg += this.rng.d(6);
      }
      if (isShadowStrike) {
        dmg += 3;
      }
      if (isCrit && attacker.alignment?.law === 'chaotic') {
        dmg += this.rng.d(6);
      }
      if (attacker.alignment?.moral === 'evil' && target.hp <= target.maxHp * 0.5) {
        dmg += 1;
      }
      let extraNote = '';

      // Enemy Composition-Countering Traits: Backline Predator (Anti-Squishy) & Armor Sunder (Anti-Tank)
      if (attacker.team === 'enemy' && attacker.enemyTraits?.length) {
        if (
          attacker.enemyTraits.includes('sniper_hunter') &&
          (effectiveAc(target) <= 14 || Boolean(target.concentration))
        ) {
          dmg += this.rng.d(6);
          extraNote = extraNote || 'Backline Predator';
        }
        if (attacker.enemyTraits.includes('armor_shredder') && effectiveAc(target) >= 17) {
          dmg += this.rng.d(6);
          this.addStatus(target, 'marked', attacker.id, 6);
          extraNote = extraNote || 'Armor Sunder';
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: target.id,
            team: target.team,
            text: 'ARMOR SUNDERED!',
            style: 'danger',
          });
        }
      }

      // Enemy Iron Phalanx (Anti-Frontline): reduces melee weapon damage by 3 + (act-1) & reflects thorns when 2+ heroes in melee!
      if (!ab.isRanged && target.team === 'enemy' && target.enemyTraits?.includes('phalanx_bulwark')) {
        const dr = 3 + (this.actNumber - 1);
        dmg = Math.max(1, dmg - dr);
        const adjacentHeroes = this.units.filter(
          (u) => u.team === 'hero' && isConscious(u) && edgeDistance(u, target) <= 8,
        ).length;
        if (adjacentHeroes >= 2 && isConscious(attacker)) {
          const thornDmg = this.rng.d(4) + this.actNumber;
          this.applyDamage(target, attacker, thornDmg, 'piercing', false, 'Iron Phalanx');
        }
      }

      // Sneak Attack (Rogue: scales 2d6..6d6; Mask's Shadow Twin allows solo Sneak Attack!)
      const isRogueUnit = attacker.classId === 'rogue' || (attacker.visualKind === 'rogue' && !attacker.classId && !attacker.isShadowDecoy);
      const maskSoloSneak = attacker.team === 'hero' && this.hasBlessing('mask_shadow_twin');
      if (
        isRogueUnit &&
        !attacker.sneakUsedThisTurn &&
        (maskSoloSneak || atk.advState === 'adv' || hasAllyWithinEdgeOf(attacker, target, this.units, 5))
      ) {
        attacker.sneakUsedThisTurn = true;
        const sDice = Math.max(2, attacker.sneakDice ?? 2);
        dmg += this.rng.roll(`${sDice}d6`, isCrit).total;
        extraNote = `Sneak Attack (${sDice}d6)!`;
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: attacker.id,
          team: attacker.team,
          text: 'SNEAK ATTACK!',
          style: 'gold',
        });
      }

      // Martial Advantage (Hobgoblin Captain)
      if (
        attacker.visualKind === 'hobgoblin_captain' &&
        !attacker.martialAdvantageUsedThisTurn &&
        hasAllyWithinEdgeOf(attacker, target, this.units, 5)
      ) {
        attacker.martialAdvantageUsedThisTurn = true;
        dmg += this.rng.roll('2d6', isCrit).total;
        extraNote = 'Martial Advantage';
      }

      // Surprise Attack (Bugbear War-Chief)
      if ((attacker.visualKind === 'bugbear_warchief' || attacker.bossKind === 'warchief') && !attacker.surpriseUsed) {
        attacker.surpriseUsed = true;
        dmg += this.rng.roll('2d6', isCrit).total;
        extraNote = 'Surprise Attack!';
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: attacker.id,
          team: attacker.team,
          text: 'SURPRISE ATTACK!',
          style: 'danger',
        });
      }

      // Uncanny Dodge Reaction (Rogue)
      if (
        (target.classId === 'rogue' || (target.visualKind === 'rogue' && !target.classId && !target.isShadowDecoy)) &&
        target.reactionAvailable &&
        dmg >= 5 &&
        isConscious(target)
      ) {
        target.reactionAvailable = false;
        const origDmg = dmg;
        dmg = Math.floor(dmg / 2);
        this.events.push({
          t: this.time,
          type: 'REACTION_TRIGGERED',
          unitId: target.id,
          unitName: target.name,
          reactionName: 'Uncanny Dodge',
          triggerDesc: `Halved damage to ${dmg}`,
          mitigated: origDmg - dmg,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: target.team,
          text: 'UNCANNY DODGE!',
          style: 'normal',
        });
      }

      this.applyDamage(
        attacker,
        target,
        dmg,
        ab.damageType ?? 'slashing',
        isCrit,
        extraNote || ab.name,
      );

      // Act 2 Boss (Ossuary Dread-Lord): Soulreaver drains 30% life into Boss!
      if (attacker.bossKind === 'dreadlord' && isConscious(attacker) && dmg > 0) {
        const drain = Math.max(2, Math.round(dmg * 0.3));
        this.applyHealing(attacker, attacker, drain, 'Soulreaver Drain');
      }

      // Enemy Sweeping Cleave (Anti-Cluster Frontline): splashes 50% damage to another hero within 7 ft!
      if (!ab.isRanged && attacker.team === 'enemy' && attacker.enemyTraits?.includes('reckless_cleaver') && dmg >= 2) {
        const splashTarget = this.units.find(
          (u) => u.team === 'hero' && u.id !== target.id && isConscious(u) && dist(u.pos, target.pos) <= 7,
        );
        if (splashTarget) {
          this.applyDamage(
            attacker,
            splashTarget,
            Math.max(1, Math.floor(dmg * 0.5)),
            ab.damageType ?? 'slashing',
            false,
            'Sweeping Cleave',
          );
        }
      }

      // Equipment Thorns (Spiked Battlerager Mail, Dragonscale, Briar Ring, Frostheart Pendant, etc.)
      if (!ab.isRanged && (target.thornsDamage ?? 0) > 0 && isConscious(target) && isConscious(attacker)) {
        this.applyDamage(
          target,
          attacker,
          target.thornsDamage!,
          target.thornsDamageType ?? 'piercing',
          false,
          'Thorns',
        );
      }

      // Off-Hand extra elemental damage dice & on-hit status when using offhand_strike
      if (ab.id === 'offhand_strike' && isConscious(target)) {
        if (attacker.offhandExtraDmgDice) {
          const ex = this.rng.roll(attacker.offhandExtraDmgDice, isCrit).total;
          this.applyDamage(attacker, target, ex, attacker.offhandExtraDmgType ?? 'force', isCrit, 'Off-Hand Bonus');
        }
        if (attacker.offhandOnHitStatus && this.rng.chance() < attacker.offhandOnHitStatus.chance && isConscious(target)) {
          if (!(target.immuneProneRestrained && (attacker.offhandOnHitStatus.kind === 'prone' || attacker.offhandOnHitStatus.kind === 'restrained'))) {
            this.addStatus(target, attacker.offhandOnHitStatus.kind, attacker.id, attacker.offhandOnHitStatus.duration);
          }
        }
      }

      // Equipment Synergy: Bonus Damage vs Status (Burning, Poisoned, Prone, Restrained, Frightened, Marked!)
      if (attacker.bonusDamageVsStatuses?.length && isConscious(target)) {
        for (const syn of attacker.bonusDamageVsStatuses) {
          if (hasStatus(target, syn.status)) {
            const synDmg = this.rng.roll(syn.dice, isCrit).total;
            this.applyDamage(
              attacker,
              target,
              synDmg,
              syn.damageType ?? ab.damageType ?? 'force',
              isCrit,
              `Synergy (${syn.status})`,
            );
          }
        }
      }

      // Equipment Synergy: On-Hit Status Procs (Rings, Gems, Weapons, Gauntlets!)
      if (attacker.onHitStatuses?.length && isConscious(target)) {
        for (const proc of attacker.onHitStatuses) {
          if (this.rng.chance() < proc.chance && isConscious(target)) {
            if (target.immuneProneRestrained && (proc.kind === 'prone' || proc.kind === 'restrained')) continue;
            if (target.enemyTraits?.includes('undead_fortitude') && proc.kind === 'frightened') continue;
            this.addStatus(target, proc.kind, attacker.id, proc.duration);
          }
        }
      }

      // Sunblade of the First Dawn: first hit grants +30% timer surge; crits Stun 4s!
      if (attacker.legendaryEffects?.includes('sunblade_dawn')) {
        if (!attacker.firstStrikeSurgeUsed && isConscious(attacker)) {
          attacker.firstStrikeSurgeUsed = true;
          attacker.timer = Math.min(0.95, attacker.timer + 0.3);
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: attacker.id,
            team: attacker.team,
            text: 'DAWN SURGE!',
            style: 'gold',
          });
        }
        if (isCrit && isConscious(target)) {
          this.addStatus(target, 'stunned', attacker.id, 4);
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: target.id,
            team: target.team,
            text: 'SUNBLADE STUN!',
            style: 'gold',
          });
        }
      }

      // Grievous Wounds (Hard Bosses & all Hell crits / boss strikes): -50% healing for 1 cycle (6s)
      if (
        attacker.team === 'enemy' &&
        target.team === 'hero' &&
        isConscious(target) &&
        this.isHardBossOrHell() &&
        (isCrit || attacker.isBoss)
      ) {
        this.addStatus(target, 'grievous_wounds', attacker.id, 6);
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: target.team,
          text: 'GRIEVOUS WOUNDS!',
          style: 'danger',
        });
      }

      // Loviatar's Agony Pact: reflects 50% of melee damage taken by a hero back as Psychic!
      if (!ab.isRanged && target.team === 'hero' && this.hasBlessing('loviatar_agony_pact') && dmg > 0 && isConscious(attacker)) {
        const refl = Math.max(1, Math.floor(dmg * 0.5));
        this.applyDamage(target, attacker, refl, 'psychic', false, "Loviatar's Reflect");
      }
      // Subclass melee thorns (Tempest Cleric, Spores Druid, Storm Herald, Conquest/Redemption Paladin)
      if (!ab.isRanged && target.team === 'hero' && dmg > 0 && isConscious(attacker)) {
        const tSub = getSubclassDef(target.subclassName);
        if (tSub?.thornsDice && tSub.thornsType) {
          this.applyDamage(target, attacker, this.rng.roll(tSub.thornsDice).total, tSub.thornsType, false, tSub.name);
        }
      }

      // Bhaal's Crimson Tithe: +1d8 Necrotic on hero melee/single-target hits
      if (attacker.team === 'hero' && this.hasBlessing('bhaal_crimson_tithe') && isConscious(target)) {
        this.applyDamage(attacker, target, this.rng.d(8), 'necrotic', isCrit, "Bhaal's Tithe");
      }

      // Myrkul's Death Harvest: spend 1 stack for +1d6 Necrotic on next party hit
      if (attacker.team === 'hero' && this.hasBlessing('myrkul_death_harvest') && this.myrkulHarvestStacks > 0 && isConscious(target)) {
        this.myrkulHarvestStacks -= 1;
        this.applyDamage(attacker, target, this.rng.d(6), 'necrotic', false, "Myrkul's Harvest");
      }

      // Kossuth's Pyrebrand: melee hits vs Burning targets detonate a 10 ft 1d8 Fire Cinder Blast!
      if (!ab.isRanged && attacker.team === 'hero' && this.hasBlessing('kossuth_pyrebrand') && hasStatus(target, 'burning')) {
        const blast = this.rng.d(8);
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: target.id, team: target.team, text: 'CINDER BLAST!', style: 'gold' });
        for (const foe of this.units) {
          if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 10 + foe.radius) {
            this.applyDamage(attacker, foe, blast, 'fire', false, 'Cinder Blast');
          }
        }
      }

      if (attacker.team === 'hero') {
        const isFinesseOrRanged = Boolean(
          ab.isRanged ||
            ab.damageType === 'piercing' ||
            attacker.stats.dex >= attacker.stats.str,
        );
        this.applyHeroOnHitPatronProcs(attacker, target, isCrit, isFinesseOrRanged);
      }

      if (attacker.extraWeaponDmgDice && isConscious(target)) {
        const extraDmg = this.rng.roll(attacker.extraWeaponDmgDice, isCrit).total;
        if (extraDmg > 0) {
          this.applyDamage(
            attacker,
            target,
            extraDmg,
            attacker.extraWeaponDmgType ?? 'fire',
            isCrit,
            'Weapon Enchant',
          );
        }
      }

      // Dire Wolf Bite knockdown save
      if (ab.effect === 'wolf_bite' && isConscious(target)) {
        const dc = ab.saveDc ?? 13;
        const save = rollSave(this.rng, target, 'str', dc);
        this.events.push({
          t: this.time,
          type: 'SAVE_ROLLED',
          unitId: target.id,
          unitName: target.name,
          ability: 'str',
          roll: save.roll,
          blessBonus: save.blessBonus,
          bonus: save.bonus,
          total: save.total,
          dc,
          success: save.success,
          sourceName: 'Wolf Knockdown',
        });
        if (!save.success) {
          this.addStatus(target, 'prone', attacker.id, 1.5);
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: target.id,
            team: target.team,
            text: 'PRONE!',
            style: 'danger',
          });
        }
      }
    }
  }

  private applyHeroOnHitPatronProcs(
    attacker: Unit,
    target: Unit,
    isCrit: boolean,
    isRangedOrFinesseOrSpell: boolean,
  ): void {
    if (attacker.team !== 'hero' || target.team !== 'enemy') return;

    // All 104 Official 5e Subclasses on-hit hooks
    const subDef = getSubclassDef(attacker.subclassName);
    if (subDef && isConscious(target)) {
      if (subDef.bonusDamageDice && subDef.bonusDamageType) {
        const cond = subDef.bonusDamageCondition ?? 'always';
        let matches = false;
        if (cond === 'always') matches = true;
        else if (cond === 'first_hit' && !attacker.subclassFirstHitUsed) {
          matches = true;
          attacker.subclassFirstHitUsed = true;
        } else if (cond === 'wounded_target' && target.hp < target.maxHp) matches = true;
        else if (cond === 'melee' && !isRangedOrFinesseOrSpell) matches = true;
        else if (cond === 'ranged' && isRangedOrFinesseOrSpell) matches = true;
        else if (cond === 'spell' && isRangedOrFinesseOrSpell) matches = true;

        if (matches) {
          const dmg = this.rng.roll(subDef.bonusDamageDice).total;
          this.applyDamage(attacker, target, dmg, subDef.bonusDamageType, false, subDef.name);
        }
      }
      if (subDef.onHitPushFt && isConscious(target)) {
        const dx = target.pos.x - attacker.pos.x;
        const dy = target.pos.y - attacker.pos.y;
        const d = Math.hypot(dx, dy) || 1;
        target.pos.x = clamp(target.pos.x + (dx / d) * subDef.onHitPushFt, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
        target.pos.y = clamp(target.pos.y + (dy / d) * subDef.onHitPushFt, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
      }
      if (subDef.onHitCondition && isConscious(target) && this.rng.chance() < subDef.onHitCondition.chance) {
        const dur = subDef.onHitCondition.duration ?? 2.5;
        this.addStatus(target, subDef.onHitCondition.status, attacker.id, dur);
      }
    }

    // Hero Quirk on-hit hooks
    if (attacker.quirks?.includes('spell_scarred') && isConscious(target)) {
      this.applyDamage(attacker, target, this.rng.d(4), 'force', false, 'Spell-Scarred');
    }
    if (attacker.quirks?.includes('storm_kissed') && isConscious(target)) {
      const dx = target.pos.x - attacker.pos.x;
      const dy = target.pos.y - attacker.pos.y;
      const d = Math.hypot(dx, dy) || 1;
      target.pos.x = clamp(target.pos.x + (dx / d) * 5, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
      target.pos.y = clamp(target.pos.y + (dy / d) * 5, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
    }

    // Fighting Style & Feat & Skill & Racial on-hit hooks
    if (isConscious(target)) {
      const feats = attacker.feats ?? [];
      if (!isRangedOrFinesseOrSpell) {
        if (
          attacker.fightingStyle === 'Two-Weapon Fighting' ||
          attacker.fightingStyle === 'Unarmed Fighting' ||
          attacker.fightingStyle === 'Superior Technique'
        ) {
          this.applyDamage(attacker, target, this.rng.d(4), 'slashing', false, attacker.fightingStyle);
        }
        if (feats.includes('Dual Wielder') && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.d(6), 'slashing', false, 'Dual Wielder');
        }
        if (feats.includes('Savage Attacker') && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.d(4), 'slashing', false, 'Savage Attacker');
        }
        if (feats.includes('Tavern Brawler') && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.d(4), 'bludgeoning', false, 'Tavern Brawler');
        }
        if (feats.includes('Crusher') && isConscious(target)) {
          const dx = target.pos.x - attacker.pos.x;
          const dy = target.pos.y - attacker.pos.y;
          const d = Math.hypot(dx, dy) || 1;
          target.pos.x = clamp(target.pos.x + (dx / d) * 5, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
          target.pos.y = clamp(target.pos.y + (dy / d) * 5, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        }
        if (feats.includes('Slasher') && isConscious(target)) {
          this.addStatus(target, 'restrained', attacker.id, 3);
        }
        if (feats.includes('Shield Master') && isConscious(target) && this.rng.chance() < 0.25) {
          this.addStatus(target, 'prone', attacker.id, 3);
        }
      } else {
        if (feats.includes('Elemental Adept') && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.d(6), 'fire', false, 'Elemental Adept');
        }
        if (feats.includes('Telekinetic') && isConscious(target)) {
          const dx = target.pos.x - attacker.pos.x;
          const dy = target.pos.y - attacker.pos.y;
          const d = Math.hypot(dx, dy) || 1;
          target.pos.x = clamp(target.pos.x + (dx / d) * 5, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
          target.pos.y = clamp(target.pos.y + (dy / d) * 5, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        }
      }

      if (feats.includes('Gift of the Chromatic Dragon') && isConscious(target)) {
        this.applyDamage(attacker, target, this.rng.d(4), 'lightning', false, 'Chromatic Infusion');
      }
      if (isCrit && feats.includes('Piercer') && isConscious(target)) {
        this.applyDamage(attacker, target, this.rng.d(8), 'piercing', true, 'Piercer Crit');
      }
      if (
        feats.includes('Mage Slayer') &&
        isConscious(target) &&
        target.abilities.some((a) => a.kind === 'spell')
      ) {
        this.applyDamage(attacker, target, this.rng.d(6), 'force', false, 'Mage Slayer');
      }
      // Opening-strike triggers (first action of combat)
      if ((attacker.actionsThisFight ?? 0) <= 1 && isConscious(target)) {
        if (feats.includes('Shadow Touched')) {
          this.applyDamage(attacker, target, this.rng.d(6), 'necrotic', false, 'Shadow Touched');
        }
        if (feats.includes('Skulker') && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.d(6), 'piercing', false, 'Skulker Ambush');
        }
        if (attacker.skills?.includes('stealth') && isConscious(target)) {
          const stealthDie = attacker.expertise?.includes('stealth') ? 6 : 4;
          this.applyDamage(attacker, target, this.rng.d(stealthDie), 'piercing', false, 'Stealth Ambush');
        }
        if (attacker.raceId === 'dragonborn' && isConscious(target)) {
          this.applyDamage(attacker, target, this.rng.roll('2d6').total, 'fire', false, 'Dragonborn Breath');
        }
      }
    }

    // Tiamat's Fivefold Tithe: cycling +1d4 elemental (Fire/Cold/Lightning/Acid/Poison)
    if (this.hasBlessing('tiamat_five_heads') && isConscious(target)) {
      const elems: DamageType[] = ['fire', 'cold', 'lightning', 'acid', 'poison'];
      const idx = (attacker.tiamatCycleIdx ?? 0) % elems.length;
      attacker.tiamatCycleIdx = idx + 1;
      this.applyDamage(attacker, target, this.rng.d(4), elems[idx], isCrit, "Tiamat's Fang");
    }
  }

  private emitAttackEvent(
    attacker: Unit,
    target: Unit,
    weaponName: string,
    atk: ReturnType<typeof rollAttack>,
  ): void {
    this.events.push({
      t: this.time,
      type: 'ATTACK_ROLLED',
      attackerId: attacker.id,
      attackerName: attacker.name,
      targetId: target.id,
      targetName: target.name,
      weaponName,
      rolls: atk.rolls,
      kept: atk.kept,
      blessBonus: atk.blessBonus,
      bonus: atk.bonus,
      total: atk.total,
      ac: atk.ac,
      advState: atk.advState,
      result: atk.result,
    });
    if (atk.result === 'crit') {
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: attacker.id,
        team: attacker.team,
        text: 'NAT 20! CRIT!',
        style: 'crit',
      });
    }
  }

  private applyDamage(
    source: Unit,
    target: Unit,
    amount: number,
    damageType: DamageType,
    isCrit: boolean,
    extraNote?: string,
    isSynergyProc = false,
  ): void {
    if (target.state === 'dead') return;
    if (source.team === 'enemy' && amount > 0) {
      let mult = this.difficultyConfig.enemyDamageMult * this.enemyDamageScale;
      if (this.hasBlessing('asc_pact_treasury') && this.startingGold > 100) {
        mult *= 1.1;
      }
      if (mult !== 1) amount = Math.max(1, Math.round(amount * mult));
    }

    // Ilmater's Martyrdom Price: -25% hero damage vs targets above 75% HP
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      this.hasBlessing('ilmater_martyrdom') &&
      target.hp > target.maxHp * 0.75 &&
      amount > 0
    ) {
      amount = Math.max(1, Math.round(amount * 0.75));
    }

    // Damage-Type Synergy Engine Pre-Damage Scaling (Hero -> Enemy)
    if (source.team === 'hero' && target.team === 'enemy' && amount > 0) {
      // Azuth's Force Bounty: +1 bonus Force damage per 20 Gold carried (up to +12)
      if (damageType === 'force' && this.hasBlessing('azuth_arcane_bounty')) {
        const goldBonus = Math.min(12, Math.floor(Math.max(0, this.startingGold + this.combatBonusGold) / 20));
        if (goldBonus > 0) amount += goldBonus;
      }
      // Red Knight's Arterial Gambit: +2 bonus Slashing per prior Slashing hit on this foe (up to +12)
      if (damageType === 'slashing' && this.hasBlessing('red_knight_arterial_combo')) {
        const priorSlash = this.getTargetDamageTypeHits(target.id, 'slashing');
        const hemBonus = Math.min(12, priorSlash * 2);
        if (hemBonus > 0) amount += hemBonus;
      }
      // Levistus's Stygian Tempo: +2 bonus Cold per Chilled/Restrained enemy on the battlefield
      if (damageType === 'cold' && this.hasBlessing('levistus_glacial_echo')) {
        const chilledCount = this.units.filter(
          (u) =>
            u.team === 'enemy' &&
            isConscious(u) &&
            (this.coldChilledUnits.has(u.id) || hasStatus(u, 'restrained')),
        ).length;
        if (chilledCount > 0) amount += chilledCount * 2;
      }
      // Ghaunadaur's Acidic Meltdown: +5% ALL incoming damage per Acid hit target has received (up to +35%)
      if (this.hasBlessing('ghaunadaur_corrosive_melt')) {
        const acidHits = this.getTargetDamageTypeHits(target.id, 'acid');
        if (acidHits > 0) {
          const amp = 1 + Math.min(0.35, acidHits * 0.05);
          amount = Math.max(1, Math.round(amount * amp));
        }
      }
    }

    const isPhysical =
      damageType === 'slashing' || damageType === 'piercing' || damageType === 'bludgeoning';
    const isElementalOrArcane =
      damageType === 'fire' ||
      damageType === 'cold' ||
      damageType === 'lightning' ||
      damageType === 'force' ||
      damageType === 'acid' ||
      damageType === 'thunder' ||
      damageType === 'psychic' ||
      damageType === 'radiant' ||
      damageType === 'necrotic';

    // Equipment Spell Damage Bonus on elemental/arcane spells
    if (
      source.team === 'hero' &&
      !isPhysical &&
      amount > 0 &&
      (source.spellDamageBonus ?? 0) > 0 &&
      extraNote !== 'Thorns'
    ) {
      amount += source.spellDamageBonus!;
    }

    // Enemy Mage-Bane Ward: -25% incoming elemental/arcane spell damage
    if (
      target.team === 'enemy' &&
      !isPhysical &&
      amount > 0 &&
      target.enemyTraits?.includes('anti_mage_ward')
    ) {
      amount = Math.max(1, Math.round(amount * 0.75));
    }

    // Enemy Arcane Siphon (spell_absorber): Fire/Cold/Lightning/Force spell hits surge timer +12% & grant +4 Temp HP!
    if (
      target.team === 'enemy' &&
      amount > 0 &&
      target.enemyTraits?.includes('spell_absorber') &&
      (damageType === 'fire' || damageType === 'cold' || damageType === 'lightning' || damageType === 'force') &&
      isConscious(target)
    ) {
      target.timer = Math.min(0.95, target.timer + 0.12);
      this.grantTempHp(target, 4);
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: 'ARCANE SIPHON!',
        style: 'danger',
      });
    }

    // Enemy Regenerator suppression: Fire, Acid, or Radiant halts regeneration for 7s!
    if (
      target.team === 'enemy' &&
      amount > 0 &&
      target.enemyTraits?.includes('regenerator') &&
      (damageType === 'fire' || damageType === 'acid' || damageType === 'radiant')
    ) {
      target.regenSuppressedUntil = this.time + 7;
    }

    // 12-Damage-Type Immunity / Resistance / Vulnerability Matrix
    const ignoresRes = false;
    if (target.immunities?.includes(damageType)) {
      amount = 0;
    } else {
      if (
        amount > 0 &&
        !ignoresRes &&
        (target.resistances?.includes(damageType) || (isPhysical && hasStatus(target, 'raging')))
      ) {
        amount = Math.floor(amount / 2);
      }
      if (amount > 0 && target.vulnerabilities?.includes(damageType)) {
        amount = amount * 2;
      }
      if (amount > 0 && isPhysical && target.feats?.includes('Heavy Armor Master')) {
        amount = Math.max(1, amount - 3);
      }
      if (amount > 0 && isPhysical && (target.physicalDmgReduction ?? 0) > 0) {
        amount = Math.max(1, amount - (target.physicalDmgReduction ?? 0));
      }
    }

    // Equipment Lifesteal (Bloodwell Vial, Sanguine Signet, Gloves of Soul Catching, etc.)
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      amount > 0 &&
      (source.lifestealPct ?? 0) > 0 &&
      isConscious(source) &&
      source.hp < source.maxHp &&
      extraNote !== 'Thorns' &&
      (isPhysical || isElementalOrArcane)
    ) {
      const leech = Math.max(1, Math.round(amount * source.lifestealPct!));
      this.applyHealing(source, source, leech, 'Lifesteal');
    }

    if (this.fatigueStacks > 0 && amount > 0) {
      amount = Math.round(amount * (1 + 0.25 * this.fatigueStacks));
    }

    // Gruumsh's Bloodied Fury: heroes below 50% HP deal +1d8 brutal damage; heroes above 50% HP take +15% dmg
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      amount > 0 &&
      source.hp > 0 &&
      source.hp < source.maxHp * 0.5 &&
      this.hasBlessing('gruumsh_one_eyed_fury') &&
      extraNote !== "Gruumsh's Fury"
    ) {
      amount += this.rng.d(8);
    }
    if (
      target.team === 'hero' &&
      !target.isShadowDecoy &&
      amount > 0 &&
      target.hp > target.maxHp * 0.5 &&
      this.hasBlessing('gruumsh_one_eyed_fury')
    ) {
      amount = Math.round(amount * 1.15);
    }

    // Auril's Frostmaiden Rime price: heroes take +25% Fire damage
    if (
      target.team === 'hero' &&
      !target.isShadowDecoy &&
      amount > 0 &&
      damageType === 'fire' &&
      this.hasBlessing('auril_frostmaiden_rime')
    ) {
      amount = Math.round(amount * 1.25);
    }

    // Lolth's Demonweb Snare boon: +1d6 Poison damage vs Restrained or Poisoned foes
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      amount > 0 &&
      this.hasBlessing('lolth_web_of_betrayal') &&
      (hasStatus(target, 'restrained') || hasStatus(target, 'poisoned')) &&
      extraNote !== "Lolth's Venom"
    ) {
      amount += this.rng.d(6);
    }

    // Ilmater's Martyrdom Boon: Healthiest ally intercepts lethal blows meant for companions!
    if (
      target.team === 'hero' &&
      !target.isShadowDecoy &&
      this.hasBlessing('ilmater_martyrdom') &&
      amount >= target.hp + (target.tempHp ?? 0) &&
      target.hp > 0
    ) {
      const martyr = this.units
        .filter((u) => u.team === 'hero' && !u.isShadowDecoy && u.id !== target.id && isConscious(u) && u.hp > amount)
        .sort((a, b) => b.hp - a.hp)[0];
      if (martyr) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: martyr.id,
          team: martyr.team,
          text: "ILMATER'S INTERCEPT!",
          style: 'gold',
        });
        target = martyr;
      }
    }

    // Temp HP absorption
    const hitLanded = amount > 0;
    if ((target.tempHp ?? 0) > 0 && amount > 0) {
      const absorbed = Math.min(target.tempHp ?? 0, amount);
      target.tempHp = (target.tempHp ?? 0) - absorbed;
      amount -= absorbed;
    }

    const prevHp = target.hp;
    target.hp = Math.max(0, target.hp - amount);

    this.events.push({
      t: this.time,
      type: 'DAMAGE_DEALT',
      sourceId: source.id,
      sourceName: source.name,
      targetId: target.id,
      targetName: target.name,
      amount,
      damageType,
      isCrit,
      extraNote,
    });

    // === 13 DAMAGE-TYPE SYNERGY ENGINE & COMBO ITEM TRACKING + PROCS (Hero -> Enemy) ===
    if (source.team === 'hero' && target.team === 'enemy' && hitLanded) {
      const prevPartyHits = this.partyDamageTypeHits[damageType] ?? 0;
      const partyHitsNow = prevPartyHits + 1;
      this.partyDamageTypeHits[damageType] = partyHitsNow;
      const targetHitsNow = this.incrementTargetDamageTypeHits(target.id, damageType);

      // 1. Akadi's First Thunder: every 3rd party Thunder hit unleashes a 12 ft Sonic Shockwave (1d8 Thunder + Prone)!
      if (
        damageType === 'thunder' &&
        this.hasBlessing('akadi_first_thunder') &&
        extraNote !== "Akadi's Shockwave" &&
        partyHitsNow % 3 === 0
      ) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: 'hero',
          text: 'SONIC SHOCKWAVE!',
          style: 'gold',
        });
        const waveDmg = this.rng.d(8);
        for (const foe of this.units) {
          if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 12 + foe.radius) {
            this.addStatus(foe, 'prone', source.id, 4);
            this.applyDamage(source, foe, waveDmg, 'thunder', false, "Akadi's Shockwave", true);
          }
        }
      }

      // 2. Jergal's Soul Ledger: every 3rd party Necrotic hit triggers Soul Harvest (2d6 Necrotic drain -> 100% heal to lowest-HP hero)!
      if (
        damageType === 'necrotic' &&
        this.hasBlessing('jergal_soul_ledger') &&
        extraNote !== "Jergal's Harvest" &&
        partyHitsNow % 3 === 0
      ) {
        const drainTarget = this.units
          .filter((u) => u.team === 'enemy' && isConscious(u))
          .sort((a, b) => a.hp - b.hp)[0];
        if (drainTarget) {
          const drainDmg = this.rng.roll('2d6').total;
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: drainTarget.id,
            team: 'hero',
            text: 'SOUL HARVEST!',
            style: 'gold',
          });
          this.applyDamage(source, drainTarget, drainDmg, 'necrotic', false, "Jergal's Harvest", true);
          const lowestHero = this.units
            .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u))
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
          if (lowestHero) {
            this.applyHealing(source, lowestHero, drainDmg, "Jergal's Soul Harvest");
          }
        }
      }

      // 3. Pelor's Solar Prism: every 4th party Radiant hit unleashes a 14 ft Solar Nova (2d6 Radiant)!
      if (
        damageType === 'radiant' &&
        this.hasBlessing('pelor_solar_prism') &&
        extraNote !== "Pelor's Nova" &&
        partyHitsNow % 4 === 0
      ) {
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: 'hero',
          text: 'SOLAR NOVA!',
          style: 'gold',
        });
        const novaDmg = this.rng.roll('2d6').total;
        for (const foe of this.units) {
          if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 14 + foe.radius) {
            this.applyDamage(source, foe, novaDmg, 'radiant', false, "Pelor's Nova", true);
          }
        }
      }

      // Non-recursive Synergy Engine & Combo Item Procs
      if (!isSynergyProc) {
        // Valkur's Chain Conduit: first hit per hero adds +1d8 Lightning
        if (
          this.hasBlessing('valkur_arc_conduit') &&
          !this.valkurConduitUsed.has(source.id) &&
          target.hp > 0
        ) {
          this.valkurConduitUsed.add(source.id);
          this.applyDamage(source, target, this.rng.d(8), 'lightning', false, "Valkur's Conduit", true);
        }

        // Valkur's Chain Conduit: Lightning hits arc 50% (min 2) Lightning to nearest enemy within 15 ft!
        if (damageType === 'lightning' && this.hasBlessing('valkur_arc_conduit')) {
          const arcTarget = this.units
            .filter((u) => u.team === 'enemy' && u.id !== target.id && isConscious(u) && dist(u.pos, target.pos) <= 15)
            .sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos))[0];
          if (arcTarget) {
            const arcDmg = Math.max(2, Math.floor(Math.max(1, amount) * 0.5));
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: arcTarget.id,
              team: 'hero',
              text: 'CHAIN ARC!',
              style: 'gold',
            });
            this.applyDamage(source, arcTarget, arcDmg, 'lightning', false, "Valkur's Arc", true);
          }
        }

        // Shevarash's Weakpoint Volley: Piercing Crits fire a free 1d8 Piercing Ricochet Bolt at nearest other enemy!
        if (damageType === 'piercing' && isCrit && this.hasBlessing('shevarash_pinning_volley')) {
          const ricTarget = this.units
            .filter((u) => u.team === 'enemy' && u.id !== target.id && isConscious(u))
            .sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos))[0];
          if (ricTarget) {
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: ricTarget.id,
              team: 'hero',
              text: 'RICOCHET BOLT!',
              style: 'crit',
            });
            this.applyDamage(source, ricTarget, this.rng.d(8), 'piercing', false, "Shevarash's Ricochet", true);
          }
        }

        // Clangeddin's Concussive Hammer: Bludgeoning hits shred -1 AC (cap -5); every 3rd hit on target Stuns 2.5s + 10 ft 1d8 Tremor!
        if (damageType === 'bludgeoning' && this.hasBlessing('clangeddin_concussive_echo')) {
          if (target.hp > 0 && (target.bludgeoningAcShred ?? 0) < 5) {
            target.bludgeoningAcShred = (target.bludgeoningAcShred ?? 0) + 1;
            target.ac = Math.max(6, target.ac - 1);
          }
          if (targetHitsNow % 3 === 0) {
            if (target.hp > 0) this.addStatus(target, 'stunned', source.id, 2.5);
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: target.id,
              team: 'hero',
              text: 'CONCUSSIVE TREMOR!',
              style: 'gold',
            });
            const tremDmg = this.rng.d(8);
            for (const foe of this.units) {
              if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 10 + foe.radius) {
                this.applyDamage(source, foe, tremDmg, 'bludgeoning', false, "Clangeddin's Tremor", true);
              }
            }
          }
        }

        // Imix's Wildfire Cascade: Fire hits vs Burning foes erupt ALL Burning foes for +1d4 Fire!
        if (
          damageType === 'fire' &&
          this.hasBlessing('imix_pyre_cascade') &&
          hasStatus(target, 'burning') &&
          extraNote !== "Imix's Cinder Wave"
        ) {
          const burningFoes = this.units.filter(
            (u) => u.team === 'enemy' && isConscious(u) && hasStatus(u, 'burning'),
          );
          if (burningFoes.length > 0) {
            const cascadeDmg = this.rng.d(4);
            for (const foe of burningFoes) {
              this.applyDamage(source, foe, cascadeDmg, 'fire', false, "Imix's Cascade", true);
            }
          }
        }

        // Levistus's Stygian Tempo: Cold hits chill (-5 ft speed) & surge attacker Action Timer +15%!
        if (damageType === 'cold' && this.hasBlessing('levistus_glacial_echo')) {
          if (target.hp > 0 && !this.coldChilledUnits.has(target.id)) {
            this.coldChilledUnits.add(target.id);
            target.speedFt = Math.max(10, target.speedFt - 5);
          }
          const lastSurge = this.timerSurgeLastTime.get(`lev_${source.id}`) ?? -1;
          if (isConscious(source) && this.time !== lastSurge) {
            this.timerSurgeLastTime.set(`lev_${source.id}`, this.time);
            source.timer = Math.min(0.98, source.timer + 0.15);
          }
        }

        // Ghaunadaur's Acidic Meltdown: Acid hits strip -1 AC (up to -6 total)
        if (
          damageType === 'acid' &&
          this.hasBlessing('ghaunadaur_corrosive_melt') &&
          extraNote !== "Ghaunadaur's Ooze" &&
          target.hp > 0 &&
          (target.acidAcShred ?? 0) < 6
        ) {
          target.acidAcShred = (target.acidAcShred ?? 0) + 1;
          target.ac = Math.max(6, target.ac - 1);
        }

        // Moander's Venom Catalyst: Poison hits vs Poisoned foes detonate 1d6 Poison across ALL Poisoned foes!
        if (
          damageType === 'poison' &&
          this.hasBlessing('moander_venom_catalyst') &&
          hasStatus(target, 'poisoned') &&
          extraNote !== "Moander's Spores"
        ) {
          const poisonedFoes = this.units.filter(
            (u) => u.team === 'enemy' && isConscious(u) && hasStatus(u, 'poisoned'),
          );
          if (poisonedFoes.length > 0) {
            const catDmg = this.rng.d(6);
            for (const foe of poisonedFoes) {
              this.applyDamage(source, foe, catDmg, 'poison', false, "Moander's Catalyst", true);
            }
          }
        }

        // Pelor's Solar Prism: every Radiant hit heals lowest-HP hero for 3 HP
        if (damageType === 'radiant' && this.hasBlessing('pelor_solar_prism')) {
          const lowestHero = this.units
            .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u) && u.hp < u.maxHp)
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
          if (lowestHero) {
            this.applyHealing(source, lowestHero, 3, "Pelor's Prism");
          }
        }

        // Savras's Mind Fracture: Psychic hits inflict -1 Atk/DC (cap -4) & surge slowest hero's Action Timer +12%
        if (damageType === 'psychic' && this.hasBlessing('savras_mind_fracture')) {
          if (target.hp > 0) {
            target.psychicFractureStacks = Math.min(4, (target.psychicFractureStacks ?? 0) + 1);
          }
          const lastSav = this.timerSurgeLastTime.get('savras_party') ?? -1;
          if (this.time !== lastSav) {
            this.timerSurgeLastTime.set('savras_party', this.time);
            const slowestHero = this.units
              .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u))
              .sort((a, b) => a.timer - b.timer)[0];
            if (slowestHero) {
              slowestHero.timer = Math.min(0.98, slowestHero.timer + 0.12);
            }
          }
        }

        // === ITEM COMBO PAYOFFS ===
        // A. Party Damage-Type Hit Counter Scaling (e.g., Stormcaller's Tuning Fork: +1 Thunder dmg per party Thunder hit!)
        if (source.damageTypeHitScaleBonuses?.length && target.hp > 0) {
          for (const entry of source.damageTypeHitScaleBonuses) {
            if (entry.triggerOn === 'any' || damageType === entry.damageType) {
              const count = this.partyDamageTypeHits[entry.damageType] ?? 0;
              const bonus = Math.min(entry.cap ?? 25, Math.floor(count * entry.perHitDamage));
              if (bonus > 0 && target.hp > 0) {
                this.applyDamage(
                  source,
                  target,
                  bonus,
                  entry.damageType,
                  false,
                  `${entry.damageType.toUpperCase()} Combo (${count}x)`,
                  true,
                );
              }
            }
          }
        }

        // B. Item Damage-Type On-Hit Echoes (single-target or AoE splash)
        if (source.damageTypeOnHitEchoes?.length) {
          for (const echo of source.damageTypeOnHitEchoes) {
            if (damageType !== echo.triggerType) continue;
            const echoDmg = this.rng.roll(echo.bonusDice).total;
            if (echo.aoeRadius && echo.aoeRadius > 0) {
              for (const foe of this.units) {
                if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= echo.aoeRadius + foe.radius) {
                  this.applyDamage(source, foe, echoDmg, echo.bonusType, false, `${echo.bonusType.toUpperCase()} Echo`, true);
                }
              }
            } else if (target.hp > 0) {
              this.applyDamage(source, target, echoDmg, echo.bonusType, false, `${echo.bonusType.toUpperCase()} Echo`, true);
            }
          }
        }

        // C. Item Damage-Type Heal On Hit
        if (source.damageTypeHealOnHits?.length) {
          for (const healCfg of source.damageTypeHealOnHits) {
            if (damageType !== healCfg.damageType) continue;
            const recipient =
              healCfg.target === 'lowest_ally'
                ? this.units
                    .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u))
                    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
                : isConscious(source)
                  ? source
                  : undefined;
            if (recipient) {
              this.applyHealing(source, recipient, healCfg.healFlat, `${healCfg.damageType.toUpperCase()} Siphon`);
            }
          }
        }

        // D. Item Damage-Type Action Timer Surge (capped once per attack/cast timestamp)
        if (source.damageTypeTimerSurges?.length && isConscious(source)) {
          for (const surgeCfg of source.damageTypeTimerSurges) {
            if (damageType !== surgeCfg.damageType) continue;
            const key = `item_surge_${source.id}_${surgeCfg.damageType}`;
            if (this.timerSurgeLastTime.get(key) !== this.time) {
              this.timerSurgeLastTime.set(key, this.time);
              source.timer = Math.min(0.98, source.timer + surgeCfg.surgePct);
            }
          }
        }
      }
    }

    // Chronomancer's Pocket Astrolabe: once per fight when damaged, surge turn timer +35%
    if (
      target.team === 'hero' &&
      amount > 0 &&
      target.hp > 0 &&
      target.legendaryEffects?.includes('chronomancer_astrolabe') &&
      !target.timeSlipUsed
    ) {
      target.timeSlipUsed = true;
      target.timer = Math.min(0.98, target.timer + 0.35);
      this.events.push({
        t: this.time,
        type: 'REACTION_TRIGGERED',
        unitId: target.id,
        unitName: target.name,
        reactionName: 'Time Slip',
        triggerDesc: 'Astrolabe accelerated turn timer by +35%',
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: 'TIME SLIP!',
        style: 'gold',
      });
    }

    // Loviatar's Agony Pact: taking damage grants +2 Attack & Spell Save DC (up to +6)
    if (target.team === 'hero' && amount > 0 && this.hasBlessing('loviatar_agony_pact')) {
      target.agonyStacks = Math.min(6, (target.agonyStacks ?? 0) + 2);
    }

    // Tempus's Bloodrush: dropping below 50% HP once/battle resets 50% Action cooldown + +15 ft speed
    if (
      target.team === 'hero' &&
      !target.bloodrushUsed &&
      target.hp > 0 &&
      target.hp <= target.maxHp * 0.5 &&
      this.hasBlessing('tempus_bloodrush')
    ) {
      target.bloodrushUsed = true;
      target.timer = Math.min(0.98, target.timer + 0.5);
      target.speedFt += 15;
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: 'TEMPUS BLOODRUSH!',
        style: 'gold',
      });
    }

    // Kossuth's Pyrebrand: Fire damage applies Burning!
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      damageType === 'fire' &&
      amount > 0 &&
      target.hp > 0 &&
      this.hasBlessing('kossuth_pyrebrand') &&
      extraNote !== 'Burning'
    ) {
      this.addStatus(target, 'burning', source.id, 12);
    }

    // Auril's Everfrost Shatter: hero hits coat enemies in Rime Frost (-10 ft speed); striking a chilled foe <=30% HP shatters for 3d6 Cold AoE!
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      amount > 0 &&
      this.hasBlessing('auril_frostmaiden_rime') &&
      extraNote !== "Auril's Shatter"
    ) {
      const wasChilled = this.rimeChilledUnits.has(target.id);
      if (!wasChilled && target.hp > 0) {
        this.rimeChilledUnits.add(target.id);
        target.speedFt = Math.max(10, target.speedFt - 10);
      } else if (wasChilled && target.hp > 0 && target.hp <= target.maxHp * 0.3) {
        this.rimeChilledUnits.delete(target.id);
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: target.team,
          text: 'EVERFROST SHATTER!',
          style: 'gold',
        });
        this.events.push({
          t: this.time,
          type: 'SPELL_CAST',
          unitId: source.id,
          unitName: source.name,
          abilityId: 'ice_storm',
          abilityName: 'Everfrost Shatter',
          slotLevel: 4,
          point: { x: target.pos.x, y: target.pos.y },
          aoeRadius: 10,
        });
        const shatterDmg = this.rng.roll('3d6').total;
        for (const foe of this.units) {
          if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 10 + foe.radius) {
            this.applyDamage(source, foe, shatterDmg, 'cold', false, "Auril's Shatter");
          }
        }
      }
    }

    // Talona's Virulent Plague: Poison/Acid damage spreads Poisoned to nearest foe within 15 ft
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      (damageType === 'poison' || damageType === 'acid') &&
      amount > 0 &&
      this.hasBlessing('talona_virulent_plague')
    ) {
      if (target.hp > 0) this.addStatus(target, 'poisoned', source.id, 12);
      const nearby = this.units
        .filter((u) => u.team === 'enemy' && u.id !== target.id && isConscious(u) && dist(u.pos, target.pos) <= 15)
        .sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos))[0];
      if (nearby) this.addStatus(nearby, 'poisoned', source.id, 12);
    }

    // Umberlee's Crashing Tide: Cold/Lightning hits knock back 10 ft; slamming wall/unit deals 2d6 Bludgeoning + Prone
    if (
      source.team === 'hero' &&
      target.team === 'enemy' &&
      (damageType === 'cold' || damageType === 'lightning') &&
      amount > 0 &&
      target.hp > 0 &&
      this.hasBlessing('umberlee_crashing_tide')
    ) {
      const dx = target.pos.x - source.pos.x;
      const dy = target.pos.y - source.pos.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = target.pos.x + (dx / len) * 10;
      const ny = target.pos.y + (dy / len) * 10;
      const hitWall = nx < ARENA_BOUNDS.minX || nx > ARENA_BOUNDS.maxX || ny < ARENA_BOUNDS.minY || ny > ARENA_BOUNDS.maxY;
      target.pos.x = clamp(nx, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
      target.pos.y = clamp(ny, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
      const hitUnit = this.units.some(
        (u) => u.id !== target.id && isConscious(u) && dist(u.pos, target.pos) <= target.radius + u.radius + 1,
      );
      if (hitWall || hitUnit) {
        this.addStatus(target, 'prone', source.id, 6);
        this.applyDamage(source, target, this.rng.roll('2d6').total, 'bludgeoning', false, "Umberlee's Slam");
      }
    }

    // If downed hero takes damage -> death save failure
    const deathFailCap = this.hasBlessing('vecna_severed_eye') ? 2 : 3;
    if (prevHp === 0 && target.team === 'hero' && target.state === 'downed') {
      target.deathSaves.f = Math.min(3, target.deathSaves.f + (isCrit ? 2 : 1));
      if (target.deathSaves.f >= deathFailCap) {
        target.state = 'dead';
        this.events.push({
          t: this.time,
          type: 'UNIT_DIED',
          unitId: target.id,
          unitName: target.name,
          team: target.team,
        });
      }
      return;
    }

    // Concentration check (respects War Caster / Mantle of the Spell-Sovereign Advantage!)
    if (target.hp > 0 && target.concentration) {
      const dc = Math.max(10, Math.floor(amount / 2));
      const save = rollSave(this.rng, target, 'con', dc, true);
      this.events.push({
        t: this.time,
        type: 'SAVE_ROLLED',
        unitId: target.id,
        unitName: target.name,
        ability: 'con',
        roll: save.roll,
        blessBonus: save.blessBonus,
        bonus: save.bonus,
        total: save.total,
        dc,
        success: save.success,
        sourceName: 'Concentration',
      });
      if (!save.success) {
        this.breakConcentration(target, `Failed CON save (${save.total} vs DC ${dc})`);
      }
    }

    // Phase 2 Boss Transformation (<=40% HP on Hard/Hell with instant Legendary surge; <=50% on Story/Normal)
    const enrageFrac =
      this.difficulty === 'hard' || this.difficulty === 'hell' ? 0.4 : 0.5;
    if (
      target.isBoss &&
      target.legendary &&
      !target.legendary.phase2Triggered &&
      target.hp > 0 &&
      target.hp <= target.maxHp * enrageFrac
    ) {
      target.legendary.phase2Triggered = true;
      this.addStatus(target, 'enraged', target.id, 999);
      if (this.difficulty === 'hard' || this.difficulty === 'hell') {
        target.legendary.actionTimer += target.legendary.actionPeriod * 0.5;
      }

      let phaseLabel = target.bossPhase2Name ?? 'Phase 2: Enraged';
      let bannerText = 'WAR-CHIEF ENTERS BLOOD-FRENZY!';
      if (target.bossKind === 'dreadlord') {
        bannerText = 'PHYLACTERY UNBOUND!';
        this.grantTempHp(target, 25, true);
        // Dread wave across heroes
        for (const h of this.units) {
          if (h.team === 'hero' && isConscious(h)) {
            const save = rollSave(this.rng, h, 'wis', 14);
            if (!save.success) this.addStatus(h, 'frightened', target.id, 4);
          }
        }
      } else if (target.bossKind === 'archwarlord') {
        bannerText = 'CATACLYSM ASCENDANT!';
        target.statuses = target.statuses.filter(
          (s) => s.kind !== 'poisoned' && s.kind !== 'restrained' && s.kind !== 'prone' && s.kind !== 'frightened',
        );
        this.grantTempHp(target, 35, true);
        target.legendary.actionPeriod = Math.max(6, target.legendary.actionPeriod * 0.8);
        for (const h of this.units) {
          if (h.team === 'hero' && isConscious(h) && dist(target.pos, h.pos) <= 16) {
            this.applyDamage(target, h, this.rng.d(8) + 2, 'fire', false, 'Cataclysm Ignition');
            if (isConscious(h)) this.addStatus(h, 'burning', target.id, 6);
          }
        }
      } else {
        // Act 1 Bugbear War-Chief: summons a flanking wolf if fewer than 2 wolves alive!
        const wolvesAlive = this.units.filter((u) => u.team === 'enemy' && u.visualKind === 'dire_wolf' && isConscious(u)).length;
        if (wolvesAlive < 2) {
          this.spawnBossMinion('dire_wolf', { x: clamp(target.pos.x - 4, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX), y: clamp(target.pos.y + 10, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY) }, 'Blood-Frenzy Wolf');
        }
      }

      this.events.push({
        t: this.time,
        type: 'PHASE_CHANGE',
        unitId: target.id,
        unitName: target.name,
        phaseName: phaseLabel,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: bannerText,
        style: 'gold',
        isBanner: true,
      });
    }

    // Drop to 0 HP (guard against double-death if a nested synergy proc already killed/downed target)
    if (
      target.hp === 0 &&
      prevHp > 0 &&
      target.state !== 'dead' &&
      target.state !== 'downed' &&
      target.state !== 'stable'
    ) {
      if (target.concentration) {
        this.breakConcentration(target, 'Dropped to 0 HP');
      }
      target.pendingAction = null;
      target.windupRemaining = 0;
      target.timer = 0;

      // Mask's Shadow Decoy bursts into blinding smoke on death
      if (target.isShadowDecoy) {
        target.state = 'dead';
        this.events.push({ t: this.time, type: 'CALLOUT', unitId: target.id, team: 'hero', text: 'SMOKE BURST!', style: 'gold' });
        for (const foe of this.units) {
          if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 18) {
            this.addStatus(foe, 'frightened', target.id, 6);
          }
        }
        return;
      }

      if (target.team === 'hero') {
        // Half-Orc Relentless Endurance: once per fight, drop to 1 HP instead of 0 HP
        if (target.raceId === 'half_orc' && !target.relentlessEnduranceUsed) {
          target.relentlessEnduranceUsed = true;
          target.hp = 1;
          target.state = 'idle';
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: target.id,
            team: target.team,
            text: 'RELENTLESS ENDURANCE!',
            style: 'gold',
          });
          return;
        }

        // Lathander's Dawn Rebirth: once per fight per hero, dropping to 0 HP revives at 25% HP and blasts foes within 15 ft for 1d8 Radiant!
        if (this.hasBlessing('lathander_dawn_rebirth') && !target.lathanderRebirthUsed) {
          target.lathanderRebirthUsed = true;
          target.hp = Math.max(1, Math.ceil(target.maxHp * 0.25));
          target.state = 'idle';
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: target.id,
            team: target.team,
            text: 'DAWN REBIRTH!',
            style: 'gold',
          });
          for (const foe of this.units) {
            if (foe.team === 'enemy' && isConscious(foe) && dist(foe.pos, target.pos) <= 15 + foe.radius) {
              this.applyDamage(target, foe, this.rng.d(8), 'radiant', false, "Lathander's Dawn");
            }
          }
          return;
        }

        target.state = 'downed';
        target.deathSaves = { s: 0, f: 0 };
        this.events.push({
          t: this.time,
          type: 'UNIT_DOWNED',
          unitId: target.id,
          unitName: target.name,
          team: target.team,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: target.id,
          team: target.team,
          text: 'DOWNED!',
          style: 'danger',
        });

        // Tyr's Scales of Justice: any enemy that downs a hero is Marked by Justice
        if (
          source.team === 'enemy' &&
          this.hasBlessing('tyr_scales_of_justice') &&
          !source.justiceMarked &&
          isConscious(source)
        ) {
          source.justiceMarked = true;
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: source.id,
            team: source.team,
            text: 'MARKED BY JUSTICE!',
            style: 'gold',
          });
        }
      } else {
        target.state = 'dead';
        this.events.push({
          t: this.time,
          type: 'UNIT_DIED',
          unitId: target.id,
          unitName: target.name,
          team: target.team,
        });
        if (source.team === 'hero') {
          this.partyDamageTypeKills[damageType] = (this.partyDamageTypeKills[damageType] ?? 0) + 1;

          // Azuth's Force Bounty: killing an enemy with Force damage immediately grants +5 Gold!
          if (damageType === 'force' && this.hasBlessing('azuth_arcane_bounty')) {
            this.combatBonusGold += 5;
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: source.id,
              team: 'hero',
              text: '+5G FORCE BOUNTY!',
              style: 'gold',
            });
          }

          // Red Knight's Arterial Gambit: killing a foe with 3+ Slashing Hemorrhage stacks surges Timer +50%!
          if (
            this.hasBlessing('red_knight_arterial_combo') &&
            this.getTargetDamageTypeHits(target.id, 'slashing') >= 3 &&
            isConscious(source)
          ) {
            source.timer = Math.min(0.98, source.timer + 0.5);
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: source.id,
              team: 'hero',
              text: 'ARTERIAL SURGE!',
              style: 'gold',
            });
          }

          // Item Damage-Type Kill Gold Bounties (e.g., Aether-Mint Signet +5G Force kill, Astral Forceblade +3G, Viper-Spite Dirk +4G Poison)
          if (source.damageTypeKillGolds?.length) {
            let itemGold = 0;
            for (const kg of source.damageTypeKillGolds) {
              if (kg.damageType === damageType) itemGold += kg.gold;
            }
            if (itemGold > 0) {
              this.combatBonusGold += itemGold;
              this.events.push({
                t: this.time,
                type: 'CALLOUT',
                unitId: source.id,
                team: 'hero',
                text: `+${itemGold}G ${damageType.toUpperCase()} KILL!`,
                style: 'gold',
              });
            }
          }
        }
        // Bloodreaver, Scythe of the Cinder Lord: killing an enemy refunds +50% timer & heals 2d6 HP!
        if (
          source.team === 'hero' &&
          source.legendaryEffects?.includes('bloodreaver_scythe') &&
          isConscious(source)
        ) {
          source.timer = Math.min(0.98, source.timer + 0.5);
          this.applyHealing(source, source, this.rng.roll('2d6').total, 'Bloodreaver Reap');
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: source.id,
            team: 'hero',
            text: 'CINDER REAP!',
            style: 'gold',
          });
        }
        // Equipment On-Kill Synergies (Executioner's Band, Grave-Warden Locket, Soul-Cage Crystal, Nine Lives Stealer)
        if (source.team === 'hero' && isConscious(source)) {
          if ((source.killActionSurge ?? 0) > 0) {
            source.timer = Math.min(0.98, source.timer + source.killActionSurge!);
            this.events.push({
              t: this.time,
              type: 'CALLOUT',
              unitId: source.id,
              team: 'hero',
              text: 'KILL SURGE!',
              style: 'gold',
            });
          }
          if ((source.killHeal ?? 0) > 0) {
            this.applyHealing(source, source, source.killHeal!, 'Soul Siphon');
          }
        }
        // Bhaal's Crimson Tithe: full action reset on kill!
        if (source.team === 'hero' && this.hasBlessing('bhaal_crimson_tithe') && isConscious(source)) {
          source.timer = 0.99;
          this.events.push({ t: this.time, type: 'CALLOUT', unitId: source.id, team: 'hero', text: 'KILL RESET!', style: 'crit' });
        }
        // Eilistraee's Moonlit Sword Dance: leap up to 15 ft toward next foe, gain 1d8 + Level Temp HP, +50% cooldown surge!
        if (source.team === 'hero' && this.hasBlessing('eilistraee_moonlit_sword') && isConscious(source)) {
          const nextFoe = this.units
            .filter((u) => u.team === 'enemy' && isConscious(u))
            .sort((a, b) => dist(source.pos, a.pos) - dist(source.pos, b.pos))[0];
          if (nextFoe) {
            const dx = nextFoe.pos.x - source.pos.x;
            const dy = nextFoe.pos.y - source.pos.y;
            const d = Math.hypot(dx, dy) || 1;
            const step = Math.min(15, Math.max(0, d - 5));
            source.pos.x = clamp(source.pos.x + (dx / d) * step, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
            source.pos.y = clamp(source.pos.y + (dy / d) * step, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
          }
          const thp = this.rng.d(8) + source.prof * 2;
          this.grantTempHp(source, thp, true);
          source.timer = Math.min(0.98, source.timer + 0.5);
          this.events.push({
            t: this.time,
            type: 'CALLOUT',
            unitId: source.id,
            team: 'hero',
            text: 'MOONLIT DANCE!',
            style: 'gold',
          });
        }
        // Subclass & Quirk on-kill Temp HP (Fiend Warlock, Necromancy Wizard, Phantom Rogue, Beast Barbarian, Spirits Bard, Grave-Touched)
        if (source.team === 'hero' && isConscious(source)) {
          const kSub = getSubclassDef(source.subclassName);
          const killThp =
            (kSub?.onKillTempHp ?? 0) + (source.quirks?.includes('grave_touched') ? 6 : 0);
          if (killThp > 0) {
            this.grantTempHp(source, killThp, true);
          }
        }
      }

      // Myrkul's Death Harvest: any death grants lowest-HP hero 1d8+3 Temp HP & +1d6 Necrotic stack (max 3x)
      if (this.hasBlessing('myrkul_death_harvest')) {
        const lowest = this.units
          .filter((u) => u.team === 'hero' && !u.isShadowDecoy && isConscious(u))
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (lowest) {
          const thp = this.rng.d(8) + 3;
          this.grantTempHp(lowest, thp, true);
          this.myrkulHarvestStacks = Math.min(3, this.myrkulHarvestStacks + 1);
          this.events.push({ t: this.time, type: 'CALLOUT', unitId: lowest.id, team: 'hero', text: `HARVEST +${thp} THP`, style: 'gold' });
        }
      }
    }

    // Hard/Hell Reinforcement Waves on Elite & Boss encounters once enemies drop to <=50% count or HP
    const isBossEnc =
      this.encounterId === 'miniboss' ||
      this.encounterId === 'act2_boss' ||
      this.encounterId === 'act3_boss';
    const isEliteEnc =
      this.encounterId === 'elite_pack' ||
      this.encounterId === 'act1_elite_ogre' ||
      this.encounterId === 'act1_elite_gnoll_pack' ||
      this.encounterId === 'act2_elite' ||
      this.encounterId === 'act2_elite_golem' ||
      this.encounterId === 'act3_elite' ||
      this.encounterId === 'act3_elite_titans';
    if (
      target.team === 'enemy' &&
      !this.reinforcementsSpawned &&
      (this.difficulty === 'hard' || this.difficulty === 'hell') &&
      (isEliteEnc || isBossEnc)
    ) {
      const aliveEnemies = this.units.filter((u) => u.team === 'enemy' && u.state !== 'dead');
      const remainingHp = aliveEnemies.reduce((sum, u) => sum + u.hp, 0);
      if (
        aliveEnemies.length > 0 &&
        (aliveEnemies.length <= Math.ceil(this.initialEnemyCount * 0.5) ||
          remainingHp <= this.initialEnemyTotalHp * 0.5)
      ) {
        this.spawnReinforcements(isBossEnc);
      }
    }
  }

  private spawnReinforcements(isBossEnc: boolean): void {
    this.reinforcementsSpawned = true;
    const dc = this.difficultyConfig;
    const actHpScale = this.actNumber === 3 ? 2.45 : this.actNumber === 2 ? 1.65 : 1.0;
    const endlessHpScale = this.endlessWave > 0 ? 2.6 * Math.pow(1.12, this.endlessWave - 1) : 1;
    const tierHpMult = this.endlessWave > 0 ? endlessHpScale : actHpScale;
    const tierAtkMod =
      this.endlessWave > 0
        ? Math.min(8, 3 + Math.floor(this.endlessWave / 3))
        : this.actNumber === 3
          ? 3
          : this.actNumber === 2
            ? 2
            : 0;

    type ReinfKey = keyof typeof ENEMY_TEMPLATES;
    const pool: Array<{ tplId: ReinfKey; y: number }> =
      this.actNumber === 3
        ? isBossEnc
          ? [
              { tplId: 'abyssal_warlock', y: -14 },
              { tplId: 'hellhound_alpha', y: 14 },
            ]
          : [
              { tplId: 'cambion_lancer', y: -14 },
              { tplId: 'hellhound_alpha', y: 14 },
            ]
        : this.actNumber === 2
          ? isBossEnc
            ? [
                { tplId: 'cult_fanatic', y: -14 },
                { tplId: 'skeleton_guard', y: 14 },
              ]
            : [
                { tplId: 'skeleton_marksman', y: -14 },
                { tplId: 'skeleton_guard', y: 14 },
              ]
          : isBossEnc
            ? [
                { tplId: 'goblin_shaman', y: -14 },
                { tplId: 'orc_raider', y: 14 },
              ]
            : [
                { tplId: 'bandit_crossbowman', y: -14 },
                { tplId: 'kobold_skirmisher', y: 14 },
              ];

    for (const sp of pool) {
      const tpl = ENEMY_TEMPLATES[sp.tplId];
      const dexMod = mod(tpl.stats.dex);
      const basePeriod = clamp(6 - 0.4 * dexMod, 3.5, 6) * dc.enemyTimerPeriodMult;
      const scaledMaxHp = Math.max(1, Math.round(tpl.maxHp * dc.enemyHpMult * tierHpMult * 0.85));
      const scaledAbilities = tpl.abilities.map((a) => ({
        ...a,
        attackBonus:
          a.attackBonus !== undefined ? a.attackBonus + dc.enemyAttackDcMod + tierAtkMod : undefined,
        saveDc:
          a.saveDc !== undefined ? Math.max(5, a.saveDc + dc.enemyAttackDcMod + tierAtkMod) : undefined,
      }));
      this.units.push({
        id: uid(`reinf_${tpl.templateId}`),
        name: `${tpl.name} (Reinforcement)`,
        displayTitle: tpl.displayTitle,
        classOrKind: tpl.classOrKind,
        visualKind: tpl.visualKind,
        team: 'enemy',
        archetype: tpl.archetype,
        stats: { ...tpl.stats },
        saveProfs: [...tpl.saveProfs],
        prof: tpl.prof,
        maxHp: scaledMaxHp,
        baseMaxHp: scaledMaxHp,
        hp: scaledMaxHp,
        ac: tpl.ac,
        speedFt: tpl.speedFt,
        radius: tpl.radius,
        pos: { x: -46, y: sp.y },
        facing: 0,
        state: 'idle',
        timer: 0.35,
        basePeriod,
        slots: {
          1: { ...tpl.slots[1] },
          2: { ...tpl.slots[2] },
          3: { ...tpl.slots[3] },
        },
        concentration: null,
        reactionAvailable: true,
        statuses: [],
        deathSaves: { s: 0, f: 0 },
        trait: tpl.trait,
        alignment: null,
        abilities: scaledAbilities,
        perFightUses: {},
        abilityLastTurn: {},
        turnsTaken: 0,
        sneakUsedThisTurn: false,
        martialAdvantageUsedThisTurn: false,
        surpriseUsed: false,
        skipNextTurn: false,
        pendingAction: null,
        windupRemaining: 0,
        windupDuration: 0,
        vetoedThisTurn: [],
        desiredPoint: { x: -30, y: sp.y },
        isBoss: false,
        initBonus: 0,
        initRoll: 12,
        spellAttackBonus:
          tpl.spellAttackBonus !== undefined ? tpl.spellAttackBonus + dc.enemyAttackDcMod : undefined,
        spellSaveDc:
          tpl.spellSaveDc !== undefined ? Math.max(5, tpl.spellSaveDc + dc.enemyAttackDcMod) : undefined,
        arcaneBacklashAura: tpl.arcaneBacklashAura,
      });
    }

    this.events.push({
      t: this.time,
      type: 'CALLOUT',
      text: 'REINFORCEMENTS ARRIVE!',
      style: 'danger',
      isBanner: true,
    });
  }

  private applyHealing(source: Unit, target: Unit, amount: number, spellName: string): void {
    if (target.state === 'dead') return;
    if (source.team === 'hero') {
      if (source.feats?.includes('Healer')) amount += 4;
      if ((source.healingBonus ?? 0) > 0 && spellName !== 'Lifesteal' && spellName !== 'Regeneration' && spellName !== 'Soul Siphon') {
        amount += source.healingBonus!;
      }
      if (source.skills?.includes('medicine')) {
        amount += source.expertise?.includes('medicine') ? 4 : 2;
      }
    }
    if (target.team === 'hero' && target.feats?.includes('Durable')) {
      amount = Math.ceil(amount * 1.2);
    }
    if (source.team === 'hero' && this.hasBlessing('blessing_mercy')) {
      amount = Math.ceil(amount * 1.3);
    }
    if (target.team === 'hero' && this.hasBlessing('bhaal_crimson_tithe')) {
      amount = Math.max(1, Math.floor(amount * 0.5));
    }
    if (target.team === 'hero' && this.hasBlessing('bane_iron_tyranny')) {
      amount = Math.max(1, Math.floor(amount * 0.5));
    }
    if (target.team === 'hero' && this.hasBlessing('lolth_web_of_betrayal')) {
      const capHp = Math.max(1, Math.floor(target.maxHp * 0.75));
      if (target.hp >= capHp) return;
      amount = Math.min(amount, capHp - target.hp);
    }
    if (target.team === 'hero' && target.quirks?.includes('iron_lunged')) {
      amount = Math.max(1, Math.floor(amount * 0.8));
    }
    if (target.team === 'hero' && this.hasBlessing('asc_pact_dominion')) {
      amount = Math.max(1, Math.floor(amount * 0.8));
    }
    if (hasStatus(target, 'grievous_wounds')) {
      amount = Math.max(1, Math.floor(amount * 0.5));
    }
    if (this.endlessHazard === 'Miasma of the Catacombs') {
      amount = Math.max(1, Math.floor(amount * 0.8));
    }
    if (target.alignment?.moral === 'good') {
      amount = Math.ceil(amount * 1.1);
    }
    if (this.fatigueStacks > 0) {
      amount = Math.floor(amount * Math.max(0, 1 - 0.25 * this.fatigueStacks));
    }
    const wasDowned = target.state === 'downed' || target.state === 'stable';

    if (wasDowned) {
      const hasKelemvor = target.team === 'hero' && this.hasBlessing('kelemvor_fated_verdict');
      const mercyFirstRevive =
        target.team === 'hero' &&
        this.hasBlessing('blessing_mercy') &&
        !this.mercyUsedByUnit.has(target.id);

      let reviveAmount = amount;
      if (mercyFirstRevive) {
        this.mercyUsedByUnit.add(target.id);
        reviveAmount = Math.round(amount * 1.5);
      }
      target.state = 'idle';
      target.deathSaves = { s: 0, f: 0 };
      target.hp = Math.min(target.maxHp, reviveAmount);
      if (hasKelemvor) {
        this.grantTempHp(target, 10, true);
      }

      this.events.push({
        t: this.time,
        type: 'UNIT_REVIVED',
        unitId: target.id,
        unitName: target.name,
        hp: target.hp,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: target.id,
        team: target.team,
        text: hasKelemvor || mercyFirstRevive ? 'SPARED!' : 'BACK UP!',
        style: hasKelemvor || mercyFirstRevive ? 'gold' : 'normal',
      });
    } else {
      target.hp = Math.min(target.maxHp, target.hp + amount);
    }

    this.events.push({
      t: this.time,
      type: 'HEALED',
      sourceId: source.id,
      sourceName: source.name,
      targetId: target.id,
      targetName: target.name,
      amount,
      spellName,
    });
  }

  private rollDeathSave(unit: Unit): void {
    const uSub = getSubclassDef(unit.subclassName);
    // Kelemvor's Spare the Dying, subclass autoStabilize (Zealot/Grave/Shadow), or Grave-Touched quirk:
    // downed heroes immediately stabilize instead of risking failed Death Saves!
    if (
      unit.team === 'hero' &&
      (this.hasBlessing('kelemvor_fated_verdict') ||
        uSub?.autoStabilize ||
        unit.quirks?.includes('grave_touched'))
    ) {
      unit.deathSaves.s = 3;
      unit.state = 'stable';
      this.events.push({
        t: this.time,
        type: 'DEATH_SAVE_ROLLED',
        unitId: unit.id,
        unitName: unit.name,
        roll: 20,
        outcome: 'success',
        successes: 3,
        failures: unit.deathSaves.f,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'STABILIZED!',
        style: 'gold',
      });
      return;
    }

    const roll = this.rng.d(20);
    let outcome: 'success' | 'fail' | 'crit_fail' | 'nat20';

    if (roll === 20) {
      outcome = 'nat20';
      unit.hp = 1;
      unit.state = 'idle';
      unit.deathSaves = { s: 0, f: 0 };
      if (unit.team === 'hero' && this.hasBlessing('kelemvor_fated_verdict')) {
        this.grantTempHp(unit, 10, true);
      }
      this.events.push({
        t: this.time,
        type: 'DEATH_SAVE_ROLLED',
        unitId: unit.id,
        unitName: unit.name,
        roll,
        outcome,
        successes: 0,
        failures: 0,
      });
      this.events.push({
        t: this.time,
        type: 'UNIT_REVIVED',
        unitId: unit.id,
        unitName: unit.name,
        hp: 1,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'NAT 20! BACK UP!',
        style: 'crit',
      });
      return;
    }

    if (roll === 1) {
      outcome = 'crit_fail';
      unit.deathSaves.f = Math.min(3, unit.deathSaves.f + 2);
    } else if (roll >= 10) {
      outcome = 'success';
      unit.deathSaves.s = Math.min(3, unit.deathSaves.s + 1);
    } else {
      outcome = 'fail';
      unit.deathSaves.f = Math.min(3, unit.deathSaves.f + 1);
    }

    this.events.push({
      t: this.time,
      type: 'DEATH_SAVE_ROLLED',
      unitId: unit.id,
      unitName: unit.name,
      roll,
      outcome,
      successes: unit.deathSaves.s,
      failures: unit.deathSaves.f,
    });

    const deathFailCap = this.hasBlessing('vecna_severed_eye') ? 2 : 3;
    if (unit.deathSaves.f >= deathFailCap) {
      unit.state = 'dead';
      this.events.push({
        t: this.time,
        type: 'UNIT_DIED',
        unitId: unit.id,
        unitName: unit.name,
        team: unit.team,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'FALLEN!',
        style: 'danger',
      });
    } else if (unit.deathSaves.s >= 3) {
      unit.state = 'stable';
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: unit.id,
        team: unit.team,
        text: 'STABLE',
        style: 'normal',
      });
    }
  }

  private spawnBossMinion(templateId: string, pos: Vec2, label: string): void {
    const tpl = ENEMY_TEMPLATES[templateId];
    if (!tpl) return;
    const dc = this.difficultyConfig;
    const dexMod = mod(tpl.stats.dex);
    const basePeriod = clamp(6 - 0.4 * dexMod, 3.5, 6) * dc.enemyTimerPeriodMult;
    const scaledMaxHp = Math.max(8, Math.round(tpl.maxHp * dc.enemyHpMult * 0.7));
    const idx = this.units.length;
    this.units.push({
      id: `enemy_${idx}_${tpl.templateId}_summon`,
      name: label,
      displayTitle: tpl.displayTitle,
      classOrKind: tpl.classOrKind,
      visualKind: tpl.visualKind,
      team: 'enemy',
      archetype: tpl.archetype,
      stats: { ...tpl.stats },
      saveProfs: [...tpl.saveProfs],
      prof: tpl.prof,
      maxHp: scaledMaxHp,
      baseMaxHp: scaledMaxHp,
      hp: scaledMaxHp,
      ac: tpl.ac,
      speedFt: tpl.speedFt,
      radius: tpl.radius,
      pos: { x: clamp(pos.x, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX), y: clamp(pos.y, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY) },
      facing: 0,
      state: 'idle',
      timer: 0.35,
      basePeriod,
      slots: { 1: { max: 0, cur: 0 }, 2: { max: 0, cur: 0 }, 3: { max: 0, cur: 0 } },
      concentration: null,
      reactionAvailable: true,
      statuses: [],
      deathSaves: { s: 0, f: 0 },
      trait: tpl.trait,
      alignment: null,
      abilities: tpl.abilities.map((a) => ({ ...a })),
      perFightUses: {},
      abilityLastTurn: {},
      turnsTaken: 0,
      sneakUsedThisTurn: false,
      martialAdvantageUsedThisTurn: false,
      surpriseUsed: false,
      skipNextTurn: false,
      pendingAction: null,
      windupRemaining: 0,
      windupDuration: 0,
      vetoedThisTurn: [],
      desiredPoint: { ...pos },
      isBoss: false,
      initBonus: 0,
      initRoll: 10,
      resistances: tpl.resistances ? [...tpl.resistances] : undefined,
      immunities: tpl.immunities ? [...tpl.immunities] : undefined,
      vulnerabilities: tpl.vulnerabilities ? [...tpl.vulnerabilities] : undefined,
      enemyTraits: tpl.enemyTraits ? [...tpl.enemyTraits] : undefined,
      tacticalNote: tpl.tacticalNote,
    });
  }

  private triggerBossLegendaryAction(boss: Unit): void {
    const heroes = this.units.filter((u) => u.team === 'hero' && isConscious(u));

    if (boss.bossKind === 'dreadlord') {
      // Act 2 Boss (Malakor): Raise a Barrow Skeleton if <2 non-boss enemies alive, else Soul Drain lowest-HP hero!
      const minionsAlive = this.units.filter(
        (u) => u.team === 'enemy' && !u.isBoss && isConscious(u),
      ).length;
      if (minionsAlive < 2) {
        this.spawnBossMinion(
          'skeleton_guard',
          { x: boss.pos.x + 6, y: clamp(boss.pos.y + (this.rng.chance() < 0.5 ? 9 : -9), ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY) },
          'Risen Ossuary Guard',
        );
        this.events.push({
          t: this.time,
          type: 'LEGENDARY_ACTION',
          unitId: boss.id,
          unitName: boss.name,
          actionName: 'Raise the Fallen',
          detail: 'Summoned a Risen Ossuary Guard from the crypt floor!',
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: boss.id,
          team: boss.team,
          text: 'LEGENDARY: RAISE THE FALLEN!',
          style: 'gold',
          isBanner: true,
        });
      } else if (heroes.length > 0) {
        const prey = [...heroes].sort((a, b) => a.hp - b.hp)[0];
        const drain = this.rng.roll('2d6+2').total;
        this.applyDamage(boss, prey, drain, 'necrotic', false, 'Soul Drain');
        this.applyHealing(boss, boss, Math.ceil(drain * 0.6), 'Soul Drain');
        this.events.push({
          t: this.time,
          type: 'LEGENDARY_ACTION',
          unitId: boss.id,
          unitName: boss.name,
          actionName: 'Soul Drain',
          detail: `Siphoned ${drain} Necrotic life from ${prey.name}!`,
        });
        this.events.push({
          t: this.time,
          type: 'CALLOUT',
          unitId: boss.id,
          team: boss.team,
          text: 'LEGENDARY: SOUL DRAIN!',
          style: 'gold',
          isBanner: true,
        });
      }
      return;
    }

    if (boss.bossKind === 'archwarlord') {
      // Act 3 Final Boss (Ignis-Vael): Sovereign's Decree — Hellfire Bolts at 2 farthest heroes + 12 ft shockwave!
      const farthest = [...heroes]
        .sort((a, b) => edgeDistance(boss, b) - edgeDistance(boss, a))
        .slice(0, 2);
      for (const h of farthest) {
        this.events.push({
          t: this.time,
          type: 'PROJECTILE',
          from: { ...boss.pos },
          to: { ...h.pos },
          kind: 'firebolt',
          targetId: h.id,
        });
        this.applyDamage(boss, h, this.rng.roll('2d6+3').total, 'fire', false, "Sovereign's Decree");
      }
      for (const h of heroes) {
        if (dist(boss.pos, h.pos) <= 12 && !h.immuneProneRestrained) {
          const dx = h.pos.x - boss.pos.x;
          const dy = h.pos.y - boss.pos.y;
          const d = Math.hypot(dx, dy) || 1;
          h.pos.x = clamp(h.pos.x + (dx / d) * 8, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
          h.pos.y = clamp(h.pos.y + (dy / d) * 8, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
        }
      }
      this.events.push({
        t: this.time,
        type: 'LEGENDARY_ACTION',
        unitId: boss.id,
        unitName: boss.name,
        actionName: "Sovereign's Decree",
        detail: `Unleashed Hellfire Bolts at ${farthest.map((h) => h.name).join(' & ')} + 12 ft shockwave!`,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: boss.id,
        team: boss.team,
        text: "LEGENDARY: SOVEREIGN'S DECREE!",
        style: 'gold',
        isBanner: true,
      });
      return;
    }

    // Act 1 Boss (Krag-Maw, Bugbear War-Chief): War Howl — Wolves surge (+45%), War-Chief advances 10 ft & gains +8 Temp HP!
    const wolves = this.units.filter(
      (u) => u.team === boss.team && u.visualKind === 'dire_wolf' && isConscious(u),
    );
    for (const w of wolves) {
      w.timer = Math.min(0.98, w.timer + 0.45);
    }
    this.grantTempHp(boss, 8);

    if (heroes.length > 0) {
      heroes.sort((a, b) => edgeDistance(boss, a) - edgeDistance(boss, b));
      const nearest = heroes[0];
      const dx = nearest.pos.x - boss.pos.x;
      const dy = nearest.pos.y - boss.pos.y;
      const d = Math.hypot(dx, dy) || 1;
      const stepDist = Math.min(10, Math.max(0, d - boss.radius - nearest.radius - 2));
      boss.pos.x = clamp(boss.pos.x + (dx / d) * stepDist, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
      boss.pos.y = clamp(boss.pos.y + (dy / d) * stepDist, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
    }

    this.events.push({
      t: this.time,
      type: 'LEGENDARY_ACTION',
      unitId: boss.id,
      unitName: boss.name,
      actionName: 'War Howl',
      detail: 'Wolves surge (+45% timer), War-Chief charges 10 ft & gains +8 Temp HP!',
    });
    this.events.push({
      t: this.time,
      type: 'CALLOUT',
      unitId: boss.id,
      team: boss.team,
      text: 'LEGENDARY ACTION: WAR HOWL!',
      style: 'gold',
      isBanner: true,
    });
  }

  private checkWebZones(): void {
    for (const u of this.units) {
      if (!isConscious(u)) continue;
      let insideZone: Zone | null = null;
      for (const z of this.zones) {
        if (dist(u.pos, z.pos) <= z.radius + u.radius * 0.4) {
          insideZone = z;
          break;
        }
      }
      const key = `${u.id}:${insideZone?.id ?? ''}`;
      if (insideZone && !this.unitInWeb.has(key)) {
        this.unitInWeb.add(key);
        if (!hasStatus(u, 'restrained')) {
          const save = rollSave(this.rng, u, 'dex', insideZone.saveDc);
          this.events.push({
            t: this.time,
            type: 'SAVE_ROLLED',
            unitId: u.id,
            unitName: u.name,
            ability: 'dex',
            roll: save.roll,
            blessBonus: save.blessBonus,
            bonus: save.bonus,
            total: save.total,
            dc: insideZone.saveDc,
            success: save.success,
            sourceName: 'Web',
          });
          if (!save.success) {
            if (u.isBoss && u.legendary && u.legendary.resist > 0) {
              u.legendary.resist -= 1;
              this.events.push({
                t: this.time,
                type: 'LEGENDARY_RESISTANCE',
                unitId: u.id,
                unitName: u.name,
                sourceName: 'Web',
                remaining: u.legendary.resist,
              });
              this.events.push({
                t: this.time,
                type: 'CALLOUT',
                unitId: u.id,
                team: u.team,
                text: 'LEGENDARY RESISTANCE!',
                style: 'gold',
              });
            } else {
              this.addStatus(u, 'restrained', insideZone.ownerId, 4.5);
              this.events.push({
                t: this.time,
                type: 'CALLOUT',
                unitId: u.id,
                team: u.team,
                text: 'RESTRAINED!',
                style: 'danger',
              });
            }
          }
        }
      }
    }
  }

  private isInsideAnyWeb(unit: Unit): boolean {
    return this.zones.some((z) => dist(unit.pos, z.pos) <= z.radius);
  }

  private stepMovement(dt: number): void {
    for (const u of this.units) {
      if (!isConscious(u)) continue;
      if (u.state === 'casting') continue;
      if (hasStatus(u, 'restrained') || hasStatus(u, 'prone')) {
        if (u.state === 'moving') u.state = 'idle';
        continue;
      }

      u.desiredPoint = computeDesiredPoint(u, this.units);
      const dx = u.desiredPoint.x - u.pos.x;
      const dy = u.desiredPoint.y - u.pos.y;
      const d = Math.hypot(dx, dy);

      // Stop if already close enough to desired target
      const stopThreshold = u.pendingAction?.targetId ? 2.5 : 1.0;
      if (d <= stopThreshold) {
        if (u.state === 'moving') u.state = 'idle';
        continue;
      }

      let dirX = dx / d;
      let dirY = dy / d;

      // Tangential sidestepping if direct path crosses another conscious unit's circle
      for (const other of this.units) {
        if (other.id === u.id || !isConscious(other)) continue;
        if (u.pendingAction?.targetId === other.id) continue;
        const ox = other.pos.x - u.pos.x;
        const oy = other.pos.y - u.pos.y;
        const proj = ox * dirX + oy * dirY;
        const lookAhead = u.radius + other.radius + 3.0;
        if (proj > 0 && proj < lookAhead) {
          const perpDist = Math.abs(ox * -dirY + oy * dirX);
          const minSep = u.radius + other.radius + 0.5;
          if (perpDist < minSep) {
            const cross = ox * dirY - oy * dirX;
            const sign = cross >= 0 ? -1 : 1;
            const tx = -dirY * sign;
            const ty = dirX * sign;
            dirX = dirX * 0.45 + tx * 0.89;
            dirY = dirY * 0.45 + ty * 0.89;
            const norm = Math.hypot(dirX, dirY) || 1;
            dirX /= norm;
            dirY /= norm;
            break;
          }
        }
      }

      // Zone of Control: moving away while within an enemy's reach halves speed
      let zocSlow = 1;
      for (const enemy of this.units) {
        if (enemy.team !== u.team && isConscious(enemy)) {
          const reach = getUnitMeleeReach(enemy);
          if (edgeDistance(u, enemy) <= reach) {
            const toEnemyX = enemy.pos.x - u.pos.x;
            const toEnemyY = enemy.pos.y - u.pos.y;
            if (toEnemyX * dirX + toEnemyY * dirY < 0) {
              zocSlow = 0.5;
              break;
            }
          }
        }
      }

      const hastedMult = hasStatus(u, 'hasted') ? 2.0 : 1.0;
      const webMult = this.isInsideAnyWeb(u) ? 0.33 : 1.0;
      const speedFtPerSec = (u.speedFt / 4) * hastedMult * webMult * zocSlow;
      const moveAmt = Math.min(d, speedFtPerSec * dt);

      u.pos.x = clamp(u.pos.x + dirX * moveAmt, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
      u.pos.y = clamp(u.pos.y + dirY * moveAmt, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
      u.facing = Math.atan2(dirY, dirX);

      if (u.state === 'idle' && moveAmt > 0.01) {
        u.state = 'moving';
      }
    }
  }

  private separateCollisions(): void {
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.units.length; i++) {
        const a = this.units[i];
        if (!isConscious(a)) continue;

        for (let j = i + 1; j < this.units.length; j++) {
          const b = this.units[j];
          if (!isConscious(b)) continue;

          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const d = Math.hypot(dx, dy);
          const minD = a.radius + b.radius;
          if (d < minD) {
            const overlap = minD - d;
            const ux = d > 0.001 ? dx / d : 1;
            const uy = d > 0.001 ? dy / d : 0;
            const half = overlap * 0.5;
            a.pos.x = clamp(a.pos.x - ux * half, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
            a.pos.y = clamp(a.pos.y - uy * half, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
            b.pos.x = clamp(b.pos.x + ux * half, ARENA_BOUNDS.minX, ARENA_BOUNDS.maxX);
            b.pos.y = clamp(b.pos.y + uy * half, ARENA_BOUNDS.minY, ARENA_BOUNDS.maxY);
          }
        }
      }
    }
  }

  private computeWithinReachSet(): Set<string> {
    const set = new Set<string>();
    for (const watcher of this.units) {
      if (!isConscious(watcher)) continue;
      const reach = getUnitMeleeReach(watcher);
      for (const mover of this.units) {
        if (mover.team === watcher.team || !isConscious(mover)) continue;
        if (edgeDistance(watcher, mover) <= reach) {
          set.add(`${watcher.id}->${mover.id}`);
        }
      }
    }
    return set;
  }

  private checkOpportunityAttacks(): void {
    const nowSet = this.computeWithinReachSet();

    for (const pair of this.prevWithinReach) {
      if (nowSet.has(pair)) continue;
      const [watcherId, moverId] = pair.split('->');
      const watcher = this.units.find((u) => u.id === watcherId);
      const mover = this.units.find((u) => u.id === moverId);
      if (!watcher || !mover) continue;
      if (!isConscious(watcher) || !isConscious(mover)) continue;
      if (!watcher.reactionAvailable || watcher.state === 'casting') continue;
      if (hasStatus(mover, 'disengaged') || hasStatus(watcher, 'restrained') || hasStatus(watcher, 'prone')) {
        continue;
      }

      const meleeWeapon = watcher.abilities.find((a) => a.kind === 'weapon' && !a.isRanged);
      if (!meleeWeapon) continue;

      watcher.reactionAvailable = false;
      this.events.push({
        t: this.time,
        type: 'REACTION_TRIGGERED',
        unitId: watcher.id,
        unitName: watcher.name,
        reactionName: 'Opportunity Attack',
        triggerDesc: `${mover.name} left melee reach`,
      });
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        unitId: watcher.id,
        team: watcher.team,
        text: 'OPPORTUNITY ATTACK!',
        style: 'gold',
      });
      this.resolveWeaponAttack(watcher, meleeWeapon, mover, false);
    }

    this.prevWithinReach = nowSet;
  }

  private stepTelegraphs(): void {
    const remaining: Telegraph[] = [];
    for (const tg of this.telegraphs) {
      if (this.time >= tg.resolveAt) {
        const owner = this.units.find((u) => u.id === tg.ownerId);
        this.events.push({
          t: this.time,
          type: 'TELEGRAPH_RESOLVE',
          telegraphId: tg.id,
          ownerId: tg.ownerId,
          name: tg.name,
        });
        if (owner && isConscious(owner)) {
          const baseDmg = this.rng.roll(tg.damageDice).total;
          for (const u of this.units) {
            if (u.team === owner.team || !isConscious(u)) continue;
            if (pointInCone(tg.origin, tg.dir, tg.radius, tg.angleDeg, u.pos, u.radius)) {
              const save = rollSave(this.rng, u, tg.saveAbility, tg.saveDc);
              this.events.push({
                t: this.time,
                type: 'SAVE_ROLLED',
                unitId: u.id,
                unitName: u.name,
                ability: tg.saveAbility,
                roll: save.roll,
                blessBonus: save.blessBonus,
                bonus: save.bonus,
                total: save.total,
                dc: tg.saveDc,
                success: save.success,
                sourceName: tg.name,
              });
              const dmg = save.success ? Math.floor(baseDmg / 2) : baseDmg;
              if (dmg > 0) {
                this.applyDamage(owner, u, dmg, tg.damageType, false, tg.name);
              }
            }
          }
        }
      } else {
        remaining.push(tg);
      }
    }
    this.telegraphs = remaining;
  }

  private checkCombatEnd(): void {
    const livingEnemies = this.units.some((u) => u.team === 'enemy' && u.state !== 'dead');
    if (!livingEnemies) {
      this.phase = 'victory';
      this.events.push({
        t: this.time,
        type: 'COMBAT_END',
        result: 'victory',
        duration: this.time,
      });
      return;
    }

    const consciousHeroes = this.units.some((u) => u.team === 'hero' && isConscious(u));
    if (!consciousHeroes) {
      this.phase = 'defeat';
      this.events.push({
        t: this.time,
        type: 'CALLOUT',
        text: 'PARTY WIPED',
        style: 'danger',
        isBanner: true,
      });
      this.events.push({
        t: this.time,
        type: 'COMBAT_END',
        result: 'defeat',
        duration: this.time,
      });
    }
  }
}
