import { BACKGROUNDS } from '../data/backgrounds.ts';
import {
  BLESSINGS,
  type BlessingId,
  type PatronId,
} from '../data/blessings.ts';
import { ENCOUNTERS } from '../data/encounters.ts';
import { ENEMY_TEMPLATES } from '../data/enemies.ts';
import {
  CONSUMABLES,
  CONSUMABLES_BY_ID,
  ITEMS_BY_ID,
  pickRandomGear,
  pickUnweightedRandomGear,
  rollStsGearBatch,
  rollStsGearDrop,
  STS_INITIAL_RARE_OFFSET,
  type ConsumableDef,
  type GearItemDef,
  type GearSlot,
  type ItemRarity,
} from '../data/items.ts';
import { ALL_HERO_SPELL_IDS, SPELLS } from '../data/spells.ts';
import {
  buildHeroAbilities,
  CAMP_FEAT_POOL,
  cloneSlots,
  computeEffectiveSheet,
  createLevel12EndlessParty,
  generateHero,
  generateLegendaryHero,
  getMaxCastableSlotLevel,
  isHeroCaster,
  rerollPartyTymora,
  restoreHeroResources,
  unprepareHeroSpell,
  type HeroCharacter,
} from './characterGen.ts';
import { SeededRng } from './dice.ts';
import {
  DEFAULT_DIFFICULTY,
  getDifficultyConfig,
  type DifficultyId,
} from './difficulty.ts';
import { generateActMap, generateTutorialMap, type ActMapState } from './mapGen.ts';
import type { DamageType, EncounterId, ResourceStance, Unit } from './types.ts';

export interface MercenaryContract {
  id: string;
  hero: HeroCharacter;
  level: number;
  costGold: number;
  pinned: boolean;
}

export interface GuildServiceOffer {
  id: string;
  kind: 'consumable' | 'gear_crate' | 'ai_reeducate' | 'inn_rest' | 'temple_revive';
  name: string;
  description: string;
  costGold: number;
  purchased: boolean;
  consumableId?: string;
  itemId?: string;
  /** Equipment slot tag for structured Outfitter stocking (weapon, offhand, armor, attunement) */
  gearSlot?: GearSlot;
  /** True for the guaranteed static Act-scaled Healing Potion/Elixir in Outfitter */
  isStaticActPotion?: boolean;
}

export interface WaystationState {
  contracts: MercenaryContract[];
  services: GuildServiceOffer[];
  rerollCount: number;
  /** Separate reroll counter for Town Outfitter & Armory (same cost curve as Tavern) */
  outfitterRerollCount: number;
  /** Number of spells dropped from spellbooks during this Town visit (max 1 per visit). */
  spellDropsUsed: number;
}

export interface EndlessState {
  wave: number;
  hazardName: string;
  hazardDesc: string;
  pitStopReady: boolean;
}

export interface RunState {
  mode: 'run' | 'sandbox' | 'endless';
  difficulty: DifficultyId;
  seed: number;
  act: 1 | 2 | 3;
  nodeIndex: number;
  encountersWon: number;
  gold: number;
  guildTier: 1 | 2 | 3 | 4 | 5;
  inspiration: { cur: number; max: number };
  selectedPatronId: PatronId | null;
  blessings: BlessingId[];
  seenEventIds: string[];
  resourceStance: ResourceStance;
  /** Slay the Spire-style progressive rare/legendary pity offset (starts at -0.05, resets on Legendary). */
  rarePityOffset: number;
  pendingEventEncounterReward?: { minRarity: ItemRarity; nodeId: string | null } | null;
  actMap: ActMapState;
  activeNodeId: string | null;
  campfiresUsed: number;
  act1Cleared: boolean;
  act2Cleared: boolean;
  act3Cleared: boolean;
  firstCombatStarted: boolean;
  isTutorial?: boolean;
  tymoraFreeSwapUsed?: boolean;
  /** Number of combat victories whose Gold reward is forfeited (Ao's Mortal Avatar pact = 2). */
  goldForfeitFightsRemaining?: number;
  /** Tracks victories toward Lathander's auto Short Rest every 2nd victory. */
  lathanderShortRestCounter?: number;
  /** Mutating Relic from '?' events that hatches into a Golden Legendary after surviving fights. */
  mutatingRelic?: { name: string; fightsRemaining: number } | null;
  endless?: EndlessState;
  activeParty: HeroCharacter[];
  bench: HeroCharacter[];
  /** When enabled, automatically swaps Reserve Bench heroes into Active Party for favorable enemy matchups before each fight */
  autoSwapBench?: boolean;
  /** Hero IDs who participated in the most recent combat (used to auto-equip Healing Potions & Silvanus forage). */
  lastCombatHeroIds?: string[];
  /** Last staged battlefield coordinates keyed by heroId and slot index ('slot_0'..'slot_3'). */
  savedFormationPositions?: Record<string, { x: number; y: number }>;
  partyPack: GearItemDef[];
  consumableBelt: Array<ConsumableDef | null>;
  waystation: WaystationState | null;
  pinnedContracts: MercenaryContract[];
}

/** Flat probability of seeing a Legendary Recruit per shop open or shop reroll (15%). */
export const SHOP_LEGENDARY_RECRUIT_CHANCE = 0.15;

export interface HireOutcome {
  ok: boolean;
  error?: string;
  needsDismiss?: boolean;
  hiredHero?: HeroCharacter;
}

export const ENDLESS_HAZARDS: Array<{ name: string; desc: string }> = [
  { name: 'Scorching Brazier Arena', desc: 'All combatants take 2 Fire sear every cycle unless resistant.' },
  { name: 'Miasma of the Catacombs', desc: 'Healing received is reduced by 20% across the arena.' },
  { name: 'Arcane Overcharge', desc: 'All spell damage deals +25% volatile surge damage.' },
  { name: 'Bloodmoon Frenzy', desc: 'All attacks crit on 19–20 across both teams.' },
];

let nextEconId = 1;

/**
 * Pricing scales strictly by Level (with Noble discount / Tiamat surcharge if active),
 * NEVER by stat rolls, spell cleanliness, or trait synergy.
 */
export function calculateHireCost(
  level: number,
  _guildTier = 1,
  hasNoble = false,
  isLegendary = false,
  priceMult = 1,
): number {
  const base = (6 + level * 3) * (isLegendary ? 1.45 : 1);
  return Math.max(4, Math.round(base * (hasNoble ? 0.85 : 1) * priceMult));
}

export function calculateSeveranceRefund(hero: HeroCharacter): number {
  return Math.max(2, Math.floor(hero.hireCostBasis * 0.5));
}

export function getPartyLevel(party: HeroCharacter[]): number {
  const living = party.filter((h) => h.alive);
  if (living.length === 0) return 3;
  return Math.max(3, Math.min(12, Math.round(living.reduce((s, h) => s + h.level, 0) / living.length)));
}

export function getPartyBackgroundFlags(party: HeroCharacter[]): {
  hasNoble: boolean;
  hasCriminal: boolean;
  hasCharlatan: boolean;
  hasAcolyte: boolean;
  partyInitBonus: number;
} {
  let hasNoble = false;
  let hasCriminal = false;
  let hasCharlatan = false;
  let hasAcolyte = false;
  let partyInitBonus = 0;

  for (const h of party) {
    if (!h.alive) continue;
    const bg = BACKGROUNDS[h.background];
    if (h.background === 'noble') hasNoble = true;
    if (h.background === 'criminal') hasCriminal = true;
    if (h.background === 'charlatan') hasCharlatan = true;
    if (h.background === 'acolyte') hasAcolyte = true;
    if (bg.partyInitBonus) partyInitBonus += bg.partyInitBonus;
  }
  return { hasNoble, hasCriminal, hasCharlatan, hasAcolyte, partyInitBonus };
}

export function createRunFromDraft(
  seed: number,
  draftedHeroes: HeroCharacter[],
  _rng: SeededRng,
  mode: 'run' | 'sandbox' | 'endless' = 'run',
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
): RunState {
  return {
    mode,
    difficulty,
    seed,
    act: 1,
    nodeIndex: 1,
    encountersWon: 0,
    gold: 15,
    guildTier: 1,
    inspiration: { cur: 2, max: 2 },
    selectedPatronId: null,
    blessings: [],
    seenEventIds: [],
    resourceStance: 'balanced',
    rarePityOffset: STS_INITIAL_RARE_OFFSET,
    pendingEventEncounterReward: null,
    actMap: generateActMap(1, seed),
    activeNodeId: null,
    campfiresUsed: 0,
    act1Cleared: false,
    act2Cleared: false,
    act3Cleared: false,
    firstCombatStarted: false,
    activeParty: draftedHeroes.slice(0, 4),
    bench: [],
    partyPack: [],
    consumableBelt: [null, null, null, null],
    waystation: null,
    pinnedContracts: [],
  };
}

/**
 * Creates a guided Tutorial Expedition featuring 1 of every node type
 * (Skirmish -> '?' Event -> Town Hub -> Elite -> Act Boss) on Story difficulty
 * with a balanced 4-hero starter party + 1 bench recruit so players can practice bench swaps!
 */
export function createTutorialRun(
  seed: number,
  activeParty: HeroCharacter[],
  rng: SeededRng,
): RunState {
  const run = createRunFromDraft(seed, activeParty, rng, 'run', 'story');
  run.isTutorial = true;
  run.actMap = generateTutorialMap(seed);
  run.gold = 35; // Enough gold to test Town shopping, rerolls, and equipping
  // Give 1 reserve hero on the bench so the player can practice dragging bench <-> battlefield!
  const benchHero = generateHero(rng, { level: 3, classId: 'bard', idPrefix: 'tut_bench', starterBelt: false });
  run.bench = [benchHero];
  return run;
}

export function createEndlessRun(
  seed: number,
  rng: SeededRng,
  difficulty: DifficultyId,
  existingRun?: RunState,
): RunState {
  const party = existingRun
    ? existingRun.activeParty.map((h) => {
        const copy = { ...h, currentHp: h.maxHp, alive: true };
        restoreHeroResources(copy, 'long', existingRun.blessings);
        return copy;
      })
    : createLevel12EndlessParty(rng);
  const base = existingRun
    ? {
        ...existingRun,
        mode: 'endless' as const,
        difficulty,
        activeParty: party,
        firstCombatStarted: true,
        waystation: null,
      }
    : createRunFromDraft(seed, party, rng, 'endless', difficulty);

  if (!existingRun) {
    base.gold = 50;
    const roll = rollStsGearBatch(rng, 'elite', 4, base.rarePityOffset, [], 'uncommon');
    base.partyPack = roll.items;
    base.rarePityOffset = roll.nextOffset;
    base.firstCombatStarted = true;
  }
  base.endless = {
    wave: 1,
    hazardName: '',
    hazardDesc: '',
    pitStopReady: false,
  };
  return base;
}

export function getEndlessWaveMeta(wave: number, seed: number): {
  isElite: boolean;
  isBoss: boolean;
  encounterId: EncounterId;
  hazardName: string;
  hazardDesc: string;
} {
  const isBoss = wave % 5 === 0;
  const isElite = !isBoss && wave % 3 === 0;
  const bossPool: EncounterId[] = ['act3_boss', 'act2_boss', 'miniboss'];
  const elitePool: EncounterId[] = [
    'act3_elite',
    'act3_elite_titans',
    'act2_elite',
    'act2_elite_golem',
    'act1_elite_ogre',
    'act1_elite_gnoll_pack',
  ];
  const stdPool: EncounterId[] = [
    'endless_wave',
    'act3_skirmish',
    'act3_infernal_vanguard',
    'act3_astral_raiders',
    'act2_skirmish',
    'act2_cult_coven',
    'act2_mire_stalkers',
    'act1_orc_raiders',
  ];
  const idx = Math.abs(wave + seed);
  const encounterId: EncounterId = isBoss
    ? bossPool[Math.floor(wave / 5 + seed) % bossPool.length]
    : isElite
      ? elitePool[idx % elitePool.length]
      : stdPool[idx % stdPool.length];
  if (isBoss) {
    const hz = ENDLESS_HAZARDS[(wave / 5 + seed) % ENDLESS_HAZARDS.length];
    return { isElite, isBoss, encounterId, hazardName: hz.name, hazardDesc: hz.desc };
  }
  return { isElite, isBoss, encounterId, hazardName: '', hazardDesc: '' };
}

export function grantBlessing(
  run: RunState,
  blessingId: BlessingId,
  rng: SeededRng = new SeededRng(run.seed + run.blessings.length * 73 + 19),
): void {
  const def = BLESSINGS[blessingId];
  if (def && !run.selectedPatronId && !def.isAscension) {
    run.selectedPatronId = def.patronId;
  }

  if (!run.blessings.includes(blessingId)) {
    run.blessings.push(blessingId);
  }

  if (
    blessingId === 'blessing_fortune' ||
    blessingId === 'tymora_wild_reroll' ||
    blessingId === 'asc_domain_aegis'
  ) {
    run.inspiration.max += 1;
    run.inspiration.cur = Math.min(run.inspiration.max, run.inspiration.cur + 1);
  }
  if (blessingId === 'tymora_wild_reroll') {
    rerollPartyTymora([...run.activeParty, ...run.bench], rng);
  }
  if (blessingId === 'lathander_dawn_rebirth') {
    // Every party member starts with 2 Healing Potions in their Quick-Belt
    const pot = CONSUMABLES_BY_ID.potion_healing;
    if (pot) {
      for (const h of [...run.activeParty, ...run.bench]) {
        h.quickBelt = [{ ...pot }, { ...pot }];
      }
    }
    run.lathanderShortRestCounter = 0;
  }
  if (blessingId === 'moradin_anvil_heart') {
    const unc = pickUnweightedRandomGear(rng, 1, run.partyPack.map((i) => i.id), 'uncommon')[0];
    if (unc) run.partyPack.push(unc);
  }
  if (blessingId === 'sune_rapturous_aura' || blessingId === 'bane_iron_tyranny') {
    // Immediately recruit 1 extra companion onto the Reserve Bench
    if (run.bench.length < 2) {
      const lvl = getPartyLevel(run.activeParty);
      const bonusHero = generateHero(rng, { level: lvl, idPrefix: 'patron_ally', hireCostBasis: 0 });
      run.bench.push(bonusHero);
    }
  }
  if (blessingId === 'ao_mortal_avatar') {
    run.goldForfeitFightsRemaining = 2;
  }
  if (blessingId === 'asmodeus_infernal_ledger' || blessingId === 'asc_pact_treasury') {
    run.gold += blessingId === 'asc_pact_treasury' ? 80 : 65;
    for (const h of [...run.activeParty, ...run.bench]) {
      while (h.equipment.attunement.length < 4) {
        h.equipment.attunement.push(null);
      }
    }
  }
  if (blessingId === 'asc_domain_relic' || blessingId === 'asc_pact_treasury') {
    if (blessingId === 'asc_domain_relic') {
      run.gold += 45;
      for (const h of [...run.activeParty, ...run.bench]) {
        if (h.alive) restoreHeroResources(h, 'long', run.blessings);
      }
    }
    const leg = pickUnweightedRandomGear(rng, 1, run.partyPack.map((i) => i.id), 'legendary')[0];
    if (leg) run.partyPack.push(leg);
  }
  if (blessingId === 'asc_domain_champion') {
    const ownedLegends = [...run.activeParty, ...run.bench]
      .map((h) => h.legendaryTemplateId)
      .filter((x): x is string => Boolean(x));
    const totalRoster = run.activeParty.length + run.bench.length;
    if (totalRoster < 6) {
      const hero = generateLegendaryHero(rng, getPartyLevel(run.activeParty), ownedLegends);
      if (run.activeParty.length < 4) run.activeParty.push(hero);
      else run.bench.push(hero);
    } else {
      for (const h of [...run.activeParty, ...run.bench]) {
        if (!h.alive) continue;
        const avail = CAMP_FEAT_POOL.filter((f) => !h.campFeats.includes(f.id));
        if (avail.length > 0) {
          h.campFeats.push(avail[Math.floor(rng.chance() * avail.length)].id);
        }
      }
    }
    for (const h of [...run.activeParty, ...run.bench]) {
      if (h.alive) h.currentHp = h.maxHp;
    }
  }
  if (blessingId === 'asc_pact_dominion') {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (h.alive) restoreHeroResources(h, 'long', run.blessings);
    }
  }
  if (blessingId === 'oghma_forbidden_grimoire' || blessingId === 'vecna_severed_eye') {
    const highTierOnly = blessingId === 'vecna_severed_eye';
    for (const h of [...run.activeParty, ...run.bench]) {
      if (!isHeroCaster(h)) continue;
      const maxSlot = Math.min(6, getMaxCastableSlotLevel(h.classId, h.level, h.subclassName) + (highTierOnly ? 1 : 0));
      const pool = ALL_HERO_SPELL_IDS.filter((sid) => {
        const sp = SPELLS[sid];
        if (!sp || h.preparedSpellIds.includes(sid)) return false;
        return highTierOnly ? sp.slotLevel >= Math.min(3, maxSlot) && sp.slotLevel <= maxSlot : sp.slotLevel <= maxSlot;
      });
      for (let i = 0; i < 2 && pool.length > 0; i++) {
        const idx = Math.floor(rng.chance() * pool.length);
        h.preparedSpellIds.push(pool.splice(idx, 1)[0]);
      }
    }
  }
  if (blessingId === 'ilmater_martyrdom') {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (h.equipment.weapon?.isMagicWeapon) {
        run.partyPack.push(h.equipment.weapon);
        h.equipment.weapon = null;
      }
    }
  }

  for (const h of [...run.activeParty, ...run.bench]) {
    const sheet = computeEffectiveSheet(h, run.blessings);
    h.maxHp = sheet.maxHp;
    h.currentHp = Math.min(h.currentHp, h.maxHp);
  }
}

/**
 * Pivots the player off their starting (non-ascension) build-defining boon,
 * replacing it with a freshly drafted starting boon and updating their Patron.
 */
export function swapStartingBoon(
  run: RunState,
  newBlessingId: BlessingId,
  rng: SeededRng = new SeededRng(run.seed + run.blessings.length * 101 + 37),
): { removedName?: string; grantedName: string } {
  const startIdx = run.blessings.findIndex((id) => !BLESSINGS[id]?.isAscension);
  let removedName: string | undefined;
  if (startIdx >= 0) {
    const oldId = run.blessings[startIdx];
    removedName = BLESSINGS[oldId]?.name ?? oldId;
    run.blessings.splice(startIdx, 1);
  }
  const nextDef = BLESSINGS[newBlessingId];
  if (nextDef && !nextDef.isAscension) {
    run.selectedPatronId = nextDef.patronId;
  }
  grantBlessing(run, newBlessingId, rng);
  return {
    removedName,
    grantedName: nextDef?.name ?? newBlessingId,
  };
}

export function isHealingPotion(def: ConsumableDef | null | undefined): boolean {
  return Boolean(def && (def.id === 'potion_healing' || def.effect === 'heal'));
}

export function ensureHeroQuickBelt(hero: HeroCharacter): Array<ConsumableDef | null> {
  if (!hero.quickBelt) hero.quickBelt = [null, null];
  while (hero.quickBelt.length < 2) hero.quickBelt.push(null);
  return hero.quickBelt;
}

/**
 * Automatically equips a Potion of Healing onto a living party member who fought
 * in the most recent combat (favoring fewest healing potions carried, then lowest HP%),
 * falling back to any living active party member, then the Party Pouch.
 */
export function autoEquipHealingPotion(
  run: RunState,
  potion: ConsumableDef,
): { ok: boolean; equippedToHero: boolean; heroName?: string; destination: string } {
  const rankCandidates = (heroes: HeroCharacter[]): HeroCharacter[] =>
    heroes
      .filter((h) => h.alive)
      .filter((h) => ensureHeroQuickBelt(h).some((c) => c === null))
      .sort((a, b) => {
        const aPots = ensureHeroQuickBelt(a).filter((c) => isHealingPotion(c)).length;
        const bPots = ensureHeroQuickBelt(b).filter((c) => isHealingPotion(c)).length;
        if (aPots !== bPots) return aPots - bPots;
        const aRatio = a.currentHp / Math.max(1, a.maxHp);
        const bRatio = b.currentHp / Math.max(1, b.maxHp);
        return aRatio - bRatio;
      });

  const lastIds = new Set(run.lastCombatHeroIds ?? []);
  const allHeroes = [...run.activeParty, ...run.bench];
  const lastFightHeroes =
    lastIds.size > 0 ? rankCandidates(allHeroes.filter((h) => lastIds.has(h.id))) : [];
  const activeCandidates = rankCandidates(run.activeParty);
  const chosen = lastFightHeroes[0] ?? activeCandidates[0];

  if (chosen) {
    const belt = ensureHeroQuickBelt(chosen);
    const slotIdx = belt.findIndex((c) => c === null);
    if (slotIdx >= 0) {
      belt[slotIdx] = { ...potion };
      return {
        ok: true,
        equippedToHero: true,
        heroName: chosen.name,
        destination: `${chosen.name}'s Quick-Belt`,
      };
    }
  }

  const pouchIdx = run.consumableBelt.findIndex((c) => c === null);
  if (pouchIdx >= 0) {
    run.consumableBelt[pouchIdx] = { ...potion };
    return {
      ok: true,
      equippedToHero: false,
      destination: `Party Pouch slot ${pouchIdx + 1}`,
    };
  }

  return { ok: false, equippedToHero: false, destination: 'full' };
}

/**
 * Replaces the chosen starting party member with the player's custom-built Mortal Avatar
 * (Ao's Mortal Avatar pact). Any equipped items on the departing companion are returned safely to Party Pack.
 */
export function installMortalAvatar(
  run: RunState,
  dismissHeroId: string,
  avatarHero: HeroCharacter,
): { ok: boolean; dismissedName?: string } {
  const idx = run.activeParty.findIndex((h) => h.id === dismissHeroId);
  if (idx < 0) {
    if (run.activeParty.length > 0) {
      const removed = run.activeParty[0];
      stripAllGear(removed, run.partyPack);
      run.activeParty[0] = avatarHero;
      return { ok: true, dismissedName: removed.name };
    }
    run.activeParty.push(avatarHero);
    return { ok: true };
  }
  const removed = run.activeParty[idx];
  stripAllGear(removed, run.partyPack);
  run.activeParty[idx] = avatarHero;
  return { ok: true, dismissedName: removed.name };
}

export function advanceToNextAct(run: RunState): boolean {
  if (run.act >= 3) return false;
  run.act = (run.act + 1) as 1 | 2 | 3;
  run.actMap = generateActMap(run.act, run.seed + run.act * 991);
  run.activeNodeId = null;
  run.waystation = null;
  return true;
}

export function completeMapNode(run: RunState, nodeId: string | null): void {
  if (!nodeId) return;
  run.actMap.currentNodeId = nodeId;
  if (!run.actMap.visitedNodeIds.includes(nodeId)) {
    run.actMap.visitedNodeIds.push(nodeId);
  }
  const node = run.actMap.nodes.find((n) => n.id === nodeId);
  if (node?.type === 'boss') {
    run.actMap.bossDefeated = true;
    if (run.act === 1) run.act1Cleared = true;
    else if (run.act === 2) run.act2Cleared = true;
    else if (run.act === 3) run.act3Cleared = true;
  }
  run.activeNodeId = null;
}

export interface CampfireRestReport {
  heroId: string;
  heroName: string;
  healedHp: number;
  levelsGained: number;
  newLevel: number;
  hpGained: number;
  unlockedSubclass: boolean;
  newSpells: string[];
  earnedInteractiveLevel: boolean;
}

/**
 * Unified Long Rest inside Camp/Town Waystation:
 * - Restores 100% HP, refills ALL Spell Slots (1-6), Pact Slots & Class Charges!
 * - Level-ups are strictly XP-driven (no free rest levels injected, preventing double-leveling bugs).
 */
export function performCampfireLongRest(run: RunState): CampfireRestReport[] {
  const reports: CampfireRestReport[] = [];
  for (const h of [...run.activeParty, ...run.bench]) {
    if (!h.alive) continue;
    const prevHp = h.currentHp;
    const sheet = computeEffectiveSheet(h, run.blessings);
    h.maxHp = sheet.maxHp;
    h.currentHp = h.maxHp;
    h.stagedBuffs = [];
    restoreHeroResources(h, 'long', run.blessings);
    reports.push({
      heroId: h.id,
      heroName: h.name,
      healedHp: Math.max(0, h.currentHp - prevHp),
      levelsGained: 0,
      newLevel: h.level,
      hpGained: 0,
      unlockedSubclass: false,
      newSpells: [],
      earnedInteractiveLevel: false,
    });
  }

  run.campfiresUsed += 1;
  return reports;
}

/** Road Short Rest (e.g., Hearth of the Silver Harp): 50% HP heal + Short-Rest & Pact slot recovery. */
export function performRoadShortRest(run: RunState): void {
  for (const h of [...run.activeParty, ...run.bench]) {
    if (!h.alive) continue;
    h.currentHp = Math.min(h.maxHp, h.currentHp + Math.ceil(h.maxHp * 0.5));
    restoreHeroResources(h, 'short', run.blessings);
  }
}

export function applyEndlessPitStopHeal(run: RunState): void {
  for (const h of [...run.activeParty, ...run.bench]) {
    if (!h.alive) continue;
    h.currentHp = Math.min(h.maxHp, h.currentHp + Math.ceil(h.maxHp * 0.35));
    restoreHeroResources(h, 'short', run.blessings);
  }
}

export function performCampAction(
  run: RunState,
  action: 'sharpen' | 'briefing' | 'forage',
  _rng: SeededRng,
): string {
  const hasChauntea = run.blessings.includes('chauntea_golden_harvest');
  if (action === 'briefing') {
    run.inspiration.cur = run.inspiration.max;
    if (hasChauntea) {
      run.gold += 10;
      for (const h of run.activeParty) {
        if (h.alive && !h.stagedBuffs.includes('oil_sharpness')) h.stagedBuffs.push('oil_sharpness');
      }
      return `Chauntea's Harvest Briefing! DM Inspiration refilled (${run.inspiration.cur}/${run.inspiration.max}), +10 Gold, and Oil of Sharpness for all active heroes!`;
    }
    return `Tactical Briefing complete! DM Inspiration refilled (${run.inspiration.cur}/${run.inspiration.max}).`;
  }
  if (action === 'sharpen') {
    const targets = hasChauntea ? [...run.activeParty, ...run.bench] : run.activeParty;
    for (const h of targets) {
      if (h.alive && !h.stagedBuffs.includes('oil_sharpness')) {
        h.stagedBuffs.push('oil_sharpness');
      }
    }
    if (hasChauntea) {
      run.gold += 10;
      return "Chauntea's Double Sharpen! Entire roster (Active + Bench) gains Oil of Sharpness (+2 Atk/Dmg) and +10 Gold!";
    }
    return 'Honed blades by firelight! Active party gains Oil of Sharpness (+2 Atk/Dmg) for the next battle.';
  }
  const baseGold = hasChauntea ? 12 : 6;
  const maxPotions = hasChauntea ? 2 : 1;
  run.gold += baseGold;
  let brewed = 0;
  const equippedNotes: string[] = [];
  for (let p = 0; p < maxPotions; p++) {
    const res = autoEquipHealingPotion(run, { ...CONSUMABLES_BY_ID.potion_healing });
    if (res.ok) {
      brewed++;
      if (res.equippedToHero && res.heroName) equippedNotes.push(res.heroName);
    } else {
      run.gold += 4;
    }
  }
  if (brewed > 0) {
    const equipTag = equippedNotes.length > 0 ? ` (auto-equipped to ${equippedNotes.join(', ')})` : '';
    return `${hasChauntea ? "Chauntea's Bountiful Forage! " : ''}Foraged healing herbs (+${brewed} Potion${brewed > 1 ? 's' : ''} of Healing${equipTag}) and +${baseGold + (maxPotions - brewed) * 4} Gold!`;
  }
  return `Belts full — traded foraged herbs at camp for +${baseGold + maxPotions * 4} Gold!`;
}

export function findHeroInRun(
  run: RunState,
  heroId: string,
): { hero: HeroCharacter; zone: 'active' | 'bench'; index: number } | null {
  const aIdx = run.activeParty.findIndex((h) => h.id === heroId);
  if (aIdx >= 0) return { hero: run.activeParty[aIdx], zone: 'active', index: aIdx };
  const bIdx = run.bench.findIndex((h) => h.id === heroId);
  if (bIdx >= 0) return { hero: run.bench[bIdx], zone: 'bench', index: bIdx };
  return null;
}

export function stripAllGear(hero: HeroCharacter, pack: GearItemDef[]): number {
  let count = 0;
  if (hero.equipment.weapon) {
    pack.push(hero.equipment.weapon);
    hero.equipment.weapon = null;
    count++;
  }
  if (hero.equipment.offhand) {
    pack.push(hero.equipment.offhand);
    hero.equipment.offhand = null;
    count++;
  }
  if (hero.equipment.armor) {
    pack.push(hero.equipment.armor);
    hero.equipment.armor = null;
    count++;
  }
  for (let i = 0; i < hero.equipment.attunement.length; i++) {
    const att = hero.equipment.attunement[i];
    if (att) {
      pack.push(att);
      hero.equipment.attunement[i] = null;
      count++;
    }
  }
  return count;
}

export function equipFromPack(
  run: RunState,
  heroId: string,
  packIdx: number,
  attuneSlotIdx?: number,
  targetSlot?: 'weapon' | 'offhand' | 'armor' | 'attunement',
): { ok: boolean; warning?: string } {
  const found = findHeroInRun(run, heroId);
  const item = run.partyPack[packIdx];
  if (!found || !item) return { ok: false };

  if (run.blessings.includes('ilmater_martyrdom') && item.isMagicWeapon) {
    return { ok: false, warning: "Ilmater's Martyrdom forbids equipping Magic Weapons!" };
  }

  const { hero } = found;
  const maxAttune =
    run.blessings.includes('asmodeus_infernal_ledger') || run.blessings.includes('asc_pact_treasury')
      ? 4
      : 3;
  while (hero.equipment.attunement.length < maxAttune) {
    hero.equipment.attunement.push(null);
  }

  run.partyPack.splice(packIdx, 1);

  if (
    item.slot === 'offhand' ||
    (targetSlot === 'offhand' && Boolean(item.offhandCapable))
  ) {
    if (hero.equipment.offhand) run.partyPack.push(hero.equipment.offhand);
    hero.equipment.offhand = item;
  } else if (item.slot === 'weapon') {
    if (hero.equipment.weapon) run.partyPack.push(hero.equipment.weapon);
    hero.equipment.weapon = item;
  } else if (item.slot === 'armor') {
    if (hero.equipment.armor) run.partyPack.push(hero.equipment.armor);
    hero.equipment.armor = item;
  } else {
    const emptyIdx = hero.equipment.attunement.findIndex((a) => a === null);
    const targetIdx =
      attuneSlotIdx !== undefined && attuneSlotIdx < maxAttune
        ? attuneSlotIdx
        : emptyIdx >= 0
          ? emptyIdx
          : 0;
    const prev = hero.equipment.attunement[targetIdx];
    if (prev) run.partyPack.push(prev);
    hero.equipment.attunement[targetIdx] = item;
  }

  const sheet = computeEffectiveSheet(hero, run.blessings);
  hero.maxHp = sheet.maxHp;
  hero.currentHp = Math.min(hero.currentHp, hero.maxHp);

  return {
    ok: true,
    warning: sheet.proficiencyWarnings[0],
  };
}

export function unequipToPack(
  run: RunState,
  heroId: string,
  slot: 'weapon' | 'offhand' | 'armor' | 'attunement',
  attuneIdx?: number,
): boolean {
  const found = findHeroInRun(run, heroId);
  if (!found) return false;
  const { hero } = found;

  const recalcHp = (): void => {
    const sheet = computeEffectiveSheet(hero, run.blessings);
    hero.maxHp = sheet.maxHp;
    hero.currentHp = Math.min(hero.currentHp, hero.maxHp);
  };

  if (slot === 'weapon' && hero.equipment.weapon) {
    run.partyPack.push(hero.equipment.weapon);
    hero.equipment.weapon = null;
    recalcHp();
    return true;
  }
  if (slot === 'offhand' && hero.equipment.offhand) {
    run.partyPack.push(hero.equipment.offhand);
    hero.equipment.offhand = null;
    recalcHp();
    return true;
  }
  if (slot === 'armor' && hero.equipment.armor) {
    run.partyPack.push(hero.equipment.armor);
    hero.equipment.armor = null;
    recalcHp();
    return true;
  }
  if (slot === 'attunement' && attuneIdx !== undefined) {
    const it = hero.equipment.attunement[attuneIdx];
    if (it) {
      run.partyPack.push(it);
      hero.equipment.attunement[attuneIdx] = null;
      recalcHp();
      return true;
    }
  }
  return false;
}

export function sellPackItem(run: RunState, packIdx: number): { ok: boolean; gold: number; name?: string } {
  const item = run.partyPack[packIdx];
  if (!item || item.soulbound) return { ok: false, gold: 0 };
  const mult = run.blessings.includes('waukeen_gilded_tide') ? 1.0 : 0.5;
  const gold = Math.max(4, Math.floor(item.costGold * mult));
  run.partyPack.splice(packIdx, 1);
  run.gold += gold;
  return { ok: true, gold, name: item.name };
}

export function assignConsumableToHeroBelt(
  run: RunState,
  partyBeltIdx: number,
  heroId: string,
  heroSlotIdx?: 0 | 1,
): { ok: boolean; message: string } {
  const item = run.consumableBelt[partyBeltIdx];
  const found = findHeroInRun(run, heroId);
  if (!item || !found) return { ok: false, message: 'No consumable or hero.' };
  const { hero } = found;
  if (!hero.quickBelt) hero.quickBelt = [null, null];
  const targetSlot =
    heroSlotIdx !== undefined
      ? heroSlotIdx
      : hero.quickBelt[0] === null
        ? 0
        : hero.quickBelt[1] === null
          ? 1
          : 0;
  const displaced = hero.quickBelt[targetSlot];
  hero.quickBelt[targetSlot] = { ...item };
  run.consumableBelt[partyBeltIdx] = displaced ? { ...displaced } : null;
  return { ok: true, message: `Loaded ${item.name} into ${hero.name}'s Quick-Belt Slot ${targetSlot + 1}.` };
}

export function unequipHeroBeltConsumable(
  run: RunState,
  heroId: string,
  heroSlotIdx: 0 | 1,
): { ok: boolean; message: string } {
  const found = findHeroInRun(run, heroId);
  if (!found) return { ok: false, message: 'Hero not found.' };
  const item = found.hero.quickBelt?.[heroSlotIdx];
  if (!item) return { ok: false, message: 'Quick-Belt slot is empty.' };
  const emptyParty = run.consumableBelt.findIndex((c) => c === null);
  if (emptyParty < 0) return { ok: false, message: 'Party Consumable Pouch is full (4/4).' };
  run.consumableBelt[emptyParty] = { ...item };
  found.hero.quickBelt[heroSlotIdx] = null;
  return { ok: true, message: `Returned ${item.name} from ${found.hero.name}'s Quick-Belt.` };
}

export function swapActiveBench(run: RunState, activeIdx: number, benchIdx: number): boolean {
  const a = run.activeParty[activeIdx];
  const b = run.bench[benchIdx];
  if (!a || !b) return false;
  run.activeParty[activeIdx] = b;
  run.bench[benchIdx] = a;
  return true;
}

export function deployFromBench(run: RunState, benchIdx: number): HeroCharacter | null {
  if (run.activeParty.length >= 4) return null;
  const hero = run.bench[benchIdx];
  if (!hero) return null;
  run.bench.splice(benchIdx, 1);
  run.activeParty.push(hero);
  return hero;
}

export function useConsumable(
  run: RunState,
  beltIdx: number,
  heroId: string,
  rng: SeededRng,
): { ok: boolean; message: string } {
  const item = run.consumableBelt[beltIdx];
  const found = findHeroInRun(run, heroId);
  if (!item || !found) return { ok: false, message: 'No consumable or hero.' };
  const { hero } = found;

  if (!hero.alive) return { ok: false, message: `${hero.name} is fallen and needs Temple Revival.` };
  if (item.effect === 'diamond') {
    return { ok: false, message: '300gp Diamond is reserved for Revivify/Temple Revival.' };
  }
  if (item.effect === 'scroll_fireball' || item.effect === 'scroll_healing') {
    return assignConsumableToHeroBelt(run, beltIdx, heroId);
  }

  run.consumableBelt[beltIdx] = null;

  if (item.effect === 'heal') {
    const amt = rng.roll('2d4+2').total;
    hero.currentHp = Math.min(hero.maxHp, hero.currentHp + amt);
    return { ok: true, message: `${hero.name} drank Potion of Healing (+${amt} HP).` };
  }
  if (item.effect === 'greater_heal') {
    const amt = rng.roll('4d4+4').total;
    hero.currentHp = Math.min(hero.maxHp, hero.currentHp + amt);
    return { ok: true, message: `${hero.name} drank Greater Healing Potion (+${amt} HP).` };
  }
  if (item.effect === 'superior_heal') {
    const amt = rng.roll('8d4+8').total;
    hero.currentHp = Math.min(hero.maxHp, hero.currentHp + amt);
    return { ok: true, message: `${hero.name} drank Superior Healing Potion (+${amt} HP).` };
  }
  if (item.effect === 'antitoxin') {
    if (!hero.stagedBuffs.includes('antitoxin')) hero.stagedBuffs.push('antitoxin');
    return { ok: true, message: `${hero.name} prepared Antitoxin (Poison Resistance) for next fight!` };
  }
  if (!hero.stagedBuffs.includes(item.effect)) {
    hero.stagedBuffs.push(item.effect);
  }
  return { ok: true, message: `${hero.name} applied ${item.name} for next combat!` };
}

/**
 * Generates unified Town Tavern (4-5 mercenaries across ALL 12 classes rolled at current party level,
 * with Open Wildcard Subclasses AND rare Named Legendary Recruits!)
 * and Town Outfitter & Armory (100% unweighted random loot including Legendary gear + consumables).
 */
export function generateWaystation(run: RunState, rng: SeededRng): WaystationState {
  const bgPool = run.blessings.includes('sune_rapturous_aura')
    ? [...run.activeParty, ...run.bench]
    : run.activeParty;
  const flags = getPartyBackgroundFlags(bgPool);
  const partyLvl = getPartyLevel(run.activeParty);
  const hasWaukeen = run.blessings.includes('waukeen_gilded_tide');
  const hasBane = run.blessings.includes('bane_iron_tyranny');
  const targetCount = (flags.hasCharlatan ? 5 : 4) + (hasWaukeen ? 2 : 0);
  const contracts: MercenaryContract[] = run.pinnedContracts.map((c) => ({ ...c, pinned: true }));
  const ownedLegendIds = [
    ...run.activeParty,
    ...run.bench,
    ...contracts.map((c) => c.hero),
  ]
    .map((h) => h.legendaryTemplateId)
    .filter((id): id is string => Boolean(id));

  const tiamatPriceMult = run.blessings.includes('tiamat_five_heads') ? 1.5 : 1;
  const alreadyHasLegend = contracts.some((c) => c.hero.isLegendary);
  const openSlots = Math.max(0, targetCount - contracts.length);
  const willSpawnLegend =
    !alreadyHasLegend && openSlots > 0 && rng.chance() < SHOP_LEGENDARY_RECRUIT_CHANCE;
  const legendSlotOffset = willSpawnLegend ? Math.floor(rng.chance() * openSlots) : -1;

  let slotOffset = 0;
  while (contracts.length < targetCount) {
    const rollLegend = slotOffset === legendSlotOffset;
    const costGold = hasBane
      ? 0
      : calculateHireCost(partyLvl, run.guildTier, flags.hasNoble, rollLegend, tiamatPriceMult);
    const hero = rollLegend
      ? generateLegendaryHero(rng, partyLvl, ownedLegendIds, costGold)
      : generateHero(rng, { level: partyLvl, idPrefix: 'merc', hireCostBasis: costGold });
    if (rollLegend && hero.legendaryTemplateId) {
      ownedLegendIds.push(hero.legendaryTemplateId);
    }
    if (run.blessings.includes('asmodeus_infernal_ledger') || run.blessings.includes('asc_pact_treasury')) {
      while (hero.equipment.attunement.length < 4) hero.equipment.attunement.push(null);
    }
    contracts.push({
      id: `ctr_${nextEconId++}`,
      hero,
      level: partyLvl,
      costGold,
      pinned: false,
    });
    slotOffset++;
  }
  run.pinnedContracts = [];

  const services = buildOutfitterServices(run, rng);

  const ws: WaystationState = {
    contracts,
    services,
    rerollCount: 0,
    outfitterRerollCount: 0,
    spellDropsUsed: 0,
  };
  run.waystation = ws;
  return ws;
}

/**
 * Returns the static Act-scaled Healing Potion / Elixir ID for the Town Outfitter:
 * - Act 1: Potion of Healing (regular)
 * - Act 2: Greater Healing Potion
 * - Act 3 / Endless: Superior Healing Potion
 */
export function getActHealingPotionId(act: 1 | 2 | 3, isEndless = false): string {
  if (isEndless || act >= 3) return 'potion_superior_healing';
  if (act === 2) return 'potion_greater_healing';
  return 'potion_healing';
}

/**
 * Builds guaranteed Town Outfitter stock:
 * - Always 1 Weapon + 1 Off-Hand + 1 Armor + 3 Attunements (+2 Waukeen bonus gear if blessed)
 * - Always 1 static Act-scaled Healing Potion / Elixir (Act 1 Regular, Act 2 Greater, Act 3 Superior)
 * - 2 additional tactical consumables (scrolls, oils, elixirs) + Temple Resurrection if needed
 */
export function buildOutfitterServices(
  run: RunState,
  rng: SeededRng,
  existingStaticPotion?: GuildServiceOffer | null,
): GuildServiceOffer[] {
  const bgPool = run.blessings.includes('sune_rapturous_aura')
    ? [...run.activeParty, ...run.bench]
    : run.activeParty;
  const flags = getPartyBackgroundFlags(bgPool);
  const hasWaukeen = run.blessings.includes('waukeen_gilded_tide');
  const tiamatPriceMult = run.blessings.includes('tiamat_five_heads') ? 1.5 : 1;

  const excluded = [...run.partyPack.map((i) => i.id)];
  let offset = run.rarePityOffset ?? STS_INITIAL_RARE_OFFSET;
  const guaranteedSlots: GearSlot[] = [
    'weapon',
    'offhand',
    'armor',
    'attunement',
    'attunement',
    'attunement',
  ];

  const armoryItems: GearItemDef[] = [];
  for (const slot of guaranteedSlots) {
    const res = rollStsGearDrop(rng, 'shop', offset, excluded, undefined, slot);
    offset = res.nextOffset;
    if (res.item) {
      armoryItems.push(res.item);
      excluded.push(res.item.id);
    }
  }

  // Waukeen's Merchant Charter grants +2 extra Outfitter items
  if (hasWaukeen) {
    const bonus = rollStsGearBatch(rng, 'shop', 2, offset, excluded);
    offset = bonus.nextOffset;
    for (const item of bonus.items) {
      armoryItems.push(item);
      excluded.push(item.id);
    }
  }
  run.rarePityOffset = offset;

  const services: GuildServiceOffer[] = [];
  for (const gear of armoryItems) {
    services.push({
      id: `srv_gear_${nextEconId++}`,
      kind: 'gear_crate',
      name: gear.name,
      description: `${gear.rarity.toUpperCase()} ${gear.slot.toUpperCase()}: ${gear.summary}`,
      costGold: Math.max(1, Math.round(gear.costGold * tiamatPriceMult)),
      purchased: false,
      itemId: gear.id,
      gearSlot: gear.slot,
    });
  }

  // Guaranteed static Act-scaled Healing Potion / Elixir (Act 1 Regular, Act 2 Greater, Act 3 Superior)
  const staticPotId = getActHealingPotionId(run.act, run.mode === 'endless');
  const staticPotDef = CONSUMABLES_BY_ID[staticPotId] ?? CONSUMABLES_BY_ID.potion_healing;
  if (existingStaticPotion && existingStaticPotion.consumableId === staticPotDef.id) {
    services.push({ ...existingStaticPotion });
  } else {
    services.push({
      id: `srv_static_pot_${nextEconId++}`,
      kind: 'consumable',
      name: staticPotDef.name,
      description: `[Act ${run.mode === 'endless' ? 'III+' : run.act} Static Stock] ${staticPotDef.summary}`,
      costGold: Math.max(1, Math.round(staticPotDef.costGold * tiamatPriceMult)),
      purchased: false,
      consumableId: staticPotDef.id,
      isStaticActPotion: true,
    });
  }

  // 2 additional random tactical consumables (excluding diamond_300gp and the static healing potion)
  const extraConsPool = CONSUMABLES.filter(
    (c) => c.id !== 'diamond_300gp' && c.id !== staticPotDef.id,
  );
  const pickedConsIds = new Set<string>();
  for (let i = 0; i < 2 && extraConsPool.length > 0; i++) {
    const remaining = extraConsPool.filter((c) => !pickedConsIds.has(c.id));
    const pool = remaining.length > 0 ? remaining : extraConsPool;
    const potOffer = pool[Math.floor(rng.chance() * pool.length)];
    pickedConsIds.add(potOffer.id);
    services.push({
      id: `srv_cons_${nextEconId++}`,
      kind: 'consumable',
      name: potOffer.name,
      description: potOffer.summary,
      costGold: Math.max(1, Math.round(potOffer.costGold * tiamatPriceMult)),
      purchased: false,
      consumableId: potOffer.id,
    });
  }

  const hasDead = [...run.activeParty, ...run.bench].some((h) => !h.alive);
  if (hasDead) {
    const reviveCost = Math.round((flags.hasAcolyte ? 15 : 20) * tiamatPriceMult);
    services.push({
      id: `srv_revive_${nextEconId++}`,
      kind: 'temple_revive',
      name: 'Temple Resurrection',
      description: 'Restores a fallen hero to life at full HP.',
      costGold: reviveCost,
      purchased: false,
    });
  }

  return services;
}

/**
 * Drops a single prepared spell from a hero's spellbook during a Town visit.
 * Strictly capped at 1 spell drop per Town visit across the party.
 */
export function dropSpellInTown(
  run: RunState,
  hero: HeroCharacter,
  spellId: string,
): { ok: boolean; error?: string } {
  if (run.waystation && run.waystation.spellDropsUsed >= 1) {
    return {
      ok: false,
      error: 'You can only drop 1 spell from your spellbook per Town visit.',
    };
  }
  if (!unprepareHeroSpell(hero, spellId)) {
    return {
      ok: false,
      error: 'Cannot drop that spell (heroes must keep at least 1 prepared spell).',
    };
  }
  if (run.waystation) {
    run.waystation.spellDropsUsed += 1;
  }
  return { ok: true };
}

function computeBoardRerollCost(run: RunState, count: number): number {
  const hasFreeFirst =
    run.blessings.includes('asmodeus_infernal_ledger') ||
    run.blessings.includes('waukeen_gilded_tide');
  if (hasFreeFirst && count === 0) {
    return 0; // Asmodeus / Waukeen grant 1 free Town board reroll per visit
  }
  const paidCount = hasFreeFirst ? Math.max(0, count - 1) : count;
  const bgPool = run.blessings.includes('sune_rapturous_aura')
    ? [...run.activeParty, ...run.bench]
    : run.activeParty;
  const flags = getPartyBackgroundFlags(bgPool);
  const base = flags.hasNoble ? 2 : 3;
  return Math.max(1, Math.round(base * Math.pow(1.75, paidCount)));
}

export function getRerollCost(run: RunState): number {
  return computeBoardRerollCost(run, run.waystation?.rerollCount ?? 0);
}

export function getOutfitterRerollCost(run: RunState): number {
  return computeBoardRerollCost(run, run.waystation?.outfitterRerollCount ?? 0);
}

/**
 * Rerolls the Town Outfitter & Armory using the exact same escalating cost curve as the Tavern!
 * Always restocks 1 Weapon, 1 Off-Hand, 1 Armor, 3 Attunements (+2 Waukeen) & 2 tactical consumables,
 * while preserving the guaranteed static Act Healing Potion.
 */
export function rerollOutfitter(run: RunState, rng: SeededRng): boolean {
  if (!run.waystation) return false;
  const cost = getOutfitterRerollCost(run);
  if (run.gold < cost) return false;
  run.gold -= cost;

  const existingStaticPot = run.waystation.services.find((s) => s.isStaticActPotion) ?? null;
  run.waystation.services = buildOutfitterServices(run, rng, existingStaticPot);
  run.waystation.outfitterRerollCount = (run.waystation.outfitterRerollCount ?? 0) + 1;
  return true;
}

export function rerollWaystation(run: RunState, rng: SeededRng): boolean {
  if (!run.waystation) return false;
  const cost = getRerollCost(run);
  if (run.gold < cost) return false;
  run.gold -= cost;

  const bgPool = run.blessings.includes('sune_rapturous_aura')
    ? [...run.activeParty, ...run.bench]
    : run.activeParty;
  const flags = getPartyBackgroundFlags(bgPool);
  const partyLvl = getPartyLevel(run.activeParty);
  const hasWaukeen = run.blessings.includes('waukeen_gilded_tide');
  const hasBane = run.blessings.includes('bane_iron_tyranny');
  const targetCount = (flags.hasCharlatan ? 5 : 4) + (hasWaukeen ? 2 : 0);
  const pinned = run.waystation.contracts.filter((c) => c.pinned);
  const next: MercenaryContract[] = [...pinned];
  const ownedLegendIds = [...run.activeParty, ...run.bench, ...pinned.map((c) => c.hero)]
    .map((h) => h.legendaryTemplateId)
    .filter((id): id is string => Boolean(id));
  const tiamatPriceMult = run.blessings.includes('tiamat_five_heads') ? 1.5 : 1;
  const alreadyHasLegend = pinned.some((c) => c.hero.isLegendary);
  const openSlots = Math.max(0, targetCount - next.length);
  const willSpawnLegend =
    !alreadyHasLegend && openSlots > 0 && rng.chance() < SHOP_LEGENDARY_RECRUIT_CHANCE;
  const legendSlotOffset = willSpawnLegend ? Math.floor(rng.chance() * openSlots) : -1;

  let slotOffset = 0;
  while (next.length < targetCount) {
    const rollLegend = slotOffset === legendSlotOffset;
    const hireCost = hasBane
      ? 0
      : calculateHireCost(partyLvl, run.guildTier, flags.hasNoble, rollLegend, tiamatPriceMult);
    const hero = rollLegend
      ? generateLegendaryHero(rng, partyLvl, ownedLegendIds, hireCost)
      : generateHero(rng, { level: partyLvl, idPrefix: 'merc', hireCostBasis: hireCost });
    if (rollLegend && hero.legendaryTemplateId) {
      ownedLegendIds.push(hero.legendaryTemplateId);
    }
    if (run.blessings.includes('asmodeus_infernal_ledger') || run.blessings.includes('asc_pact_treasury')) {
      while (hero.equipment.attunement.length < 4) hero.equipment.attunement.push(null);
    }
    next.push({
      id: `ctr_${nextEconId++}`,
      hero,
      level: partyLvl,
      costGold: hireCost,
      pinned: false,
    });
    slotOffset++;
  }

  run.waystation.contracts = next;
  run.waystation.rerollCount += 1;
  return true;
}

export function togglePinContract(run: RunState, contractId: string): boolean {
  if (!run.waystation) return false;
  const c = run.waystation.contracts.find((x) => x.id === contractId);
  if (!c) return false;
  c.pinned = !c.pinned;
  run.pinnedContracts = run.waystation.contracts.filter((x) => x.pinned);
  return c.pinned;
}

export function getGuildUpgradeCost(guildTier: number): number {
  return 12 + (guildTier - 1) * 6;
}

export function upgradeGuildTier(run: RunState): boolean {
  if (run.guildTier >= 5) return false;
  const cost = getGuildUpgradeCost(run.guildTier);
  if (run.gold < cost) return false;
  run.gold -= cost;
  run.guildTier = (run.guildTier + 1) as 1 | 2 | 3 | 4 | 5;
  return true;
}

export function dismissHero(
  run: RunState,
  heroId: string,
): { ok: boolean; refund: number; strippedCount: number; error?: string } {
  if (run.blessings.includes('bane_iron_tyranny')) {
    return {
      ok: false,
      refund: 0,
      strippedCount: 0,
      error: "Bane's Press-Gang forbids dismissing heroes!",
    };
  }
  const total = run.activeParty.length + run.bench.length;
  if (total <= 1) return { ok: false, refund: 0, strippedCount: 0 };

  const found = findHeroInRun(run, heroId);
  if (!found) return { ok: false, refund: 0, strippedCount: 0 };

  const strippedCount = stripAllGear(found.hero, run.partyPack);
  const refund = calculateSeveranceRefund(found.hero);
  run.gold += refund;

  if (found.zone === 'active') {
    run.activeParty.splice(found.index, 1);
    if (run.bench.length > 0 && run.activeParty.length < 4) {
      const promoted = run.bench.shift()!;
      run.activeParty.push(promoted);
    }
  } else {
    run.bench.splice(found.index, 1);
  }

  return { ok: true, refund, strippedCount };
}

export function hireContract(
  run: RunState,
  contractId: string,
  _rng: SeededRng,
  dismissHeroId?: string,
): HireOutcome {
  if (!run.waystation) return { ok: false, error: 'Waystation not active.' };
  const idx = run.waystation.contracts.findIndex((c) => c.id === contractId);
  if (idx < 0) return { ok: false, error: 'Contract not found.' };

  const contract = run.waystation.contracts[idx];
  if (run.gold < contract.costGold) {
    return { ok: false, error: `Need ${contract.costGold}G.` };
  }

  const totalCount = run.activeParty.length + run.bench.length;
  if (totalCount >= 6) {
    if (!dismissHeroId) {
      return { ok: false, needsDismiss: true };
    }
    const dis = dismissHero(run, dismissHeroId);
    if (!dis.ok) return { ok: false, error: 'Could not dismiss selected hero.' };
  }

  run.gold -= contract.costGold;
  run.waystation.contracts.splice(idx, 1);

  if (run.activeParty.length < 4) {
    run.activeParty.push(contract.hero);
  } else {
    run.bench.push(contract.hero);
  }

  return { ok: true, hiredHero: contract.hero };
}

export function buyGuildService(
  run: RunState,
  serviceId: string,
  equipHeroId?: string | null,
): { ok: boolean; msg: string } {
  if (!run.waystation) return { ok: false, msg: 'No waystation.' };
  const srv = run.waystation.services.find((s) => s.id === serviceId);
  if (!srv || srv.purchased) return { ok: false, msg: 'Unavailable.' };
  if (run.gold < srv.costGold) return { ok: false, msg: `Need ${srv.costGold}G.` };

  if (srv.kind === 'consumable' && srv.consumableId) {
    const def = CONSUMABLES_BY_ID[srv.consumableId];
    if (!def) return { ok: false, msg: 'Unknown consumable.' };
    if (isHealingPotion(def)) {
      const placed = autoEquipHealingPotion(run, { ...def });
      if (placed.ok) {
        run.gold -= srv.costGold;
        srv.purchased = true;
        return {
          ok: true,
          msg: placed.equippedToHero
            ? `Bought ${def.name} — auto-equipped to ${placed.destination}!`
            : `Bought ${def.name} into ${placed.destination}.`,
        };
      }
      return { ok: false, msg: 'Party Pouch and all Hero Quick-Belts are full!' };
    }
    const emptyIdx = run.consumableBelt.findIndex((c) => c === null);
    if (emptyIdx >= 0) {
      run.gold -= srv.costGold;
      srv.purchased = true;
      run.consumableBelt[emptyIdx] = { ...def };
      return { ok: true, msg: `Bought ${def.name} into Party Pouch slot ${emptyIdx + 1}.` };
    }
    // Try placing directly into an active hero's 2-slot Quick-Belt if Party Pouch is full!
    for (const h of run.activeParty) {
      const belt = ensureHeroQuickBelt(h);
      const hSlot = belt.findIndex((c) => c === null);
      if (hSlot >= 0) {
        run.gold -= srv.costGold;
        srv.purchased = true;
        belt[hSlot] = { ...def };
        return { ok: true, msg: `Loaded ${def.name} directly into ${h.name}'s Quick-Belt!` };
      }
    }
    return { ok: false, msg: 'Party Pouch and all Hero Quick-Belts are full!' };
  }

  if (srv.kind === 'gear_crate' && srv.itemId) {
    const def = ITEMS_BY_ID[srv.itemId];
    if (!def) return { ok: false, msg: 'Unknown item.' };
    run.gold -= srv.costGold;
    srv.purchased = true;
    run.partyPack.push({ ...def });
    const packIdx = run.partyPack.length - 1;
    if (equipHeroId) {
      const target = findHeroInRun(run, equipHeroId);
      if (target) {
        const res = equipFromPack(run, target.hero.id, packIdx);
        if (res.ok) {
          return { ok: true, msg: `Bought & equipped ${def.name} onto ${target.hero.name}!` };
        }
        return {
          ok: true,
          msg: `Bought ${def.name} into Party Pack (${res.warning ?? 'could not auto-equip'}).`,
        };
      }
    }
    return { ok: true, msg: `Added ${def.name} to Party Pack.` };
  }

  if (srv.kind === 'inn_rest') {
    run.gold -= srv.costGold;
    srv.purchased = true;
    performRoadShortRest(run);
    return { ok: true, msg: 'Field Medic patched the party (+50% HP & Short-Rest charges).' };
  }

  if (srv.kind === 'temple_revive') {
    const fallen = [...run.activeParty, ...run.bench].find((h) => !h.alive);
    if (!fallen) return { ok: false, msg: 'No fallen heroes to revive.' };
    run.gold -= srv.costGold;
    srv.purchased = true;
    fallen.alive = true;
    fallen.currentHp = fallen.maxHp;
    restoreHeroResources(fallen, 'long', run.blessings);
    return { ok: true, msg: `${fallen.name} revived at full HP & resources!` };
  }

  return { ok: false, msg: 'Unsupported service.' };
}

export interface PostCombatSyncSummary {
  goldEarned: number;
  combatBonusGold?: number;
  xpEarned: number;
  benchXpSharedCount?: number;
  strippedFallenCount: number;
  droppedItemName?: string;
  droppedItem?: GearItemDef;
  droppedItems?: GearItemDef[];
  droppedConsumable?: { item: ConsumableDef; destination: string };
  silvanusForaged?: { itemName: string; item?: ConsumableDef; destination: string };
  autoEquippedPotions?: string[];
  bossFullHealed?: boolean;
  goldForfeitedByAvatar?: boolean;
  goldForfeitRemaining?: number;
}

export function applyPostCombatSync(
  run: RunState,
  combatUnits: Unit[],
  victory: boolean,
  rng: SeededRng,
  encounterId: EncounterId = 'wave1',
  combatBonusGold = 0,
): PostCombatSyncSummary {
  run.firstCombatStarted = true;
  let strippedFallenCount = 0;

  // Record which heroes participated in this fight for Healing Potion auto-equip & Silvanus foraging
  const foughtHeroIds: string[] = [];

  for (const unit of combatUnits) {
    if (unit.team !== 'hero' || unit.isShadowDecoy) continue;
    const heroId = unit.heroCharacterId ?? unit.id;
    foughtHeroIds.push(heroId);
    const found = findHeroInRun(run, heroId);
    if (!found) continue;
    const { hero } = found;
    hero.stagedBuffs = [];

    // Persist remaining Spell Slots, Warlock Pact Slots, Class Charges, and 2-slot Quick-Belt!
    if (run.mode !== 'sandbox') {
      hero.currentSlots = cloneSlots(unit.slots);
      if (unit.classCharges) {
        hero.classCharges = Object.fromEntries(
          Object.entries(unit.classCharges).map(([k, v]) => [k, { ...v }]),
        );
      }
      if (unit.quickBelt) {
        hero.quickBelt = unit.quickBelt.map((c) =>
          c && CONSUMABLES_BY_ID[c.id] ? { ...CONSUMABLES_BY_ID[c.id] } : null,
        );
      }
      ensureHeroQuickBelt(hero);
      if (hero.tempHpFights && hero.tempHpFights.fightsLeft > 0) {
        hero.tempHpFights.fightsLeft -= 1;
        if (hero.tempHpFights.fightsLeft <= 0) hero.tempHpFights = undefined;
      }
    }

    if (unit.state === 'dead') {
      hero.alive = false;
      hero.currentHp = 0;
      strippedFallenCount += stripAllGear(hero, run.partyPack);
    } else if (unit.state === 'downed' || unit.state === 'stable') {
      hero.currentHp = 1;
    } else {
      hero.currentHp = Math.max(1, Math.min(hero.maxHp, unit.hp));
    }
  }

  if (foughtHeroIds.length > 0) {
    run.lastCombatHeroIds = foughtHeroIds;
  }

  let goldEarned = 0;
  let xpEarned = 0;
  let benchXpSharedCount = 0;
  let droppedItemName: string | undefined;
  let droppedItem: GearItemDef | undefined;
  const droppedItems: GearItemDef[] = [];
  let droppedConsumable: { item: ConsumableDef; destination: string } | undefined;
  let silvanusForaged: { itemName: string; item?: ConsumableDef; destination: string } | undefined;
  const autoEquippedPotions: string[] = [];
  let bossFullHealed = false;
  let goldForfeitedByAvatar = false;

  if (victory) {
    run.encountersWon += 1;
    run.nodeIndex += 1;
    if (run.mode === 'run' && run.activeNodeId) {
      completeMapNode(run, run.activeNodeId);
    }

    const diff = getDifficultyConfig(run.difficulty);
    const bgPool = run.blessings.includes('sune_rapturous_aura')
      ? [...run.activeParty, ...run.bench]
      : run.activeParty;
    const flags = getPartyBackgroundFlags(bgPool);
    const fortuneMult = run.blessings.includes('blessing_fortune') ? 1.25 : 1;
    const isBoss =
      encounterId === 'miniboss' ||
      encounterId === 'act2_boss' ||
      encounterId === 'act3_boss' ||
      Boolean(run.mode === 'endless' && run.endless && run.endless.wave % 5 === 0);
    const isElite =
      encounterId === 'elite_pack' ||
      encounterId === 'act1_elite_ogre' ||
      encounterId === 'act1_elite_gnoll_pack' ||
      encounterId === 'act2_elite' ||
      encounterId === 'act2_elite_golem' ||
      encounterId === 'act3_elite' ||
      encounterId === 'act3_elite_titans';
    const isOpener =
      encounterId === 'wave1' ||
      encounterId === 'wave2' ||
      encounterId.startsWith('act1_opener_');

    const actGoldMult = 1 + (run.act - 1) * 0.25;
    const baseGold = isBoss
      ? 22 + Math.floor(rng.chance() * 8)
      : isElite
        ? 14 + Math.floor(rng.chance() * 5)
        : isOpener
          ? 7 + Math.floor(rng.chance() * 4)
          : 9 + Math.floor(rng.chance() * 4);

    const hasSharVow = run.blessings.includes('shar_empty_veil');
    if (hasSharVow) {
      goldEarned = 0;
    } else if ((run.goldForfeitFightsRemaining ?? 0) > 0) {
      run.goldForfeitFightsRemaining = Math.max(0, (run.goldForfeitFightsRemaining ?? 0) - 1);
      goldEarned = 0;
      goldForfeitedByAvatar = true;
    } else {
      goldEarned = Math.round(
        baseGold * actGoldMult * (flags.hasCriminal ? 1.2 : 1) * diff.goldMult * fortuneMult,
      );
      run.gold += goldEarned;
    }
    const appliedCombatBounty = !hasSharVow && combatBonusGold > 0 ? combatBonusGold : 0;
    if (appliedCombatBounty > 0) {
      goldEarned += appliedCombatBounty;
      run.gold += appliedCombatBounty;
    }

    const actXpMult = 1 + (run.act - 1) * 0.45;
    const baseXp = isBoss ? 240 : isElite ? 170 : 120;
    const sharXpMult = hasSharVow ? 1.4 : 1;
    xpEarned = Math.round(baseXp * actXpMult * diff.xpMult * sharXpMult);
    // Share 100% of party EXP across ALL living roster members (active party + reserve bench / non-participants)
    for (const h of run.activeParty) {
      if (h.alive) h.xp += xpEarned;
    }
    for (const h of run.bench) {
      if (h.alive) {
        h.xp += xpEarned;
        benchXpSharedCount += 1;
      }
    }

    // Boss Fight Victory Full Heal: restore 100% Max HP to all living party & bench heroes!
    if (isBoss) {
      bossFullHealed = true;
      for (const h of [...run.activeParty, ...run.bench]) {
        if (h.alive) {
          h.currentHp = h.maxHp;
        }
      }
    }

    // Chauntea's Bountiful Harvest: heal all living heroes by 20% Max HP after every victory
    if (run.blessings.includes('chauntea_golden_harvest')) {
      for (const h of [...run.activeParty, ...run.bench]) {
        if (h.alive) {
          h.currentHp = Math.min(h.maxHp, h.currentHp + Math.ceil(h.maxHp * 0.2));
        }
      }
    }

    // Lathander's Apothecary Pack: free road Short Rest after every 2nd combat victory
    if (run.blessings.includes('lathander_dawn_rebirth')) {
      run.lathanderShortRestCounter = (run.lathanderShortRestCounter ?? 0) + 1;
      if (run.lathanderShortRestCounter >= 2) {
        run.lathanderShortRestCounter = 0;
        performRoadShortRest(run);
      }
    }

    // Silvanus's Forager Pouch: guaranteed usable consumable after every combat victory
    if (run.blessings.includes('silvanus_living_roots')) {
      const usableConsumables = Object.values(CONSUMABLES_BY_ID).filter(
        (c) => c.id !== 'diamond_300gp',
      );
      if (usableConsumables.length > 0) {
        const picked =
          usableConsumables[Math.floor(rng.chance() * usableConsumables.length)];
        if (picked) {
          let destination = '';
          if (isHealingPotion(picked)) {
            const placed = autoEquipHealingPotion(run, { ...picked });
            if (placed.ok) {
              destination = placed.destination;
              if (placed.equippedToHero && placed.heroName) {
                autoEquippedPotions.push(`${picked.name} → ${placed.heroName}`);
              }
            }
          } else {
            const lastIds = new Set(run.lastCombatHeroIds ?? []);
            const orderedHeroes = [
              ...run.activeParty.filter((h) => h.alive && lastIds.has(h.id)),
              ...run.activeParty.filter((h) => h.alive && !lastIds.has(h.id)),
            ];
            for (const h of orderedHeroes) {
              const belt = ensureHeroQuickBelt(h);
              const slotIdx = belt.findIndex((c) => c === null);
              if (slotIdx >= 0) {
                belt[slotIdx] = { ...picked };
                destination = `${h.name}'s Quick-Belt`;
                break;
              }
            }
            if (!destination) {
              const pIdx = run.consumableBelt.findIndex((c) => c === null);
              if (pIdx >= 0) {
                run.consumableBelt[pIdx] = { ...picked };
                destination = `Party Pouch slot ${pIdx + 1}`;
              }
            }
            if (!destination) {
              for (const b of run.bench) {
                if (!b.alive) continue;
                const belt = ensureHeroQuickBelt(b);
                const slotIdx = belt.findIndex((c) => c === null);
                if (slotIdx >= 0) {
                  belt[slotIdx] = { ...picked };
                  destination = `${b.name}'s Quick-Belt (Bench)`;
                  break;
                }
              }
            }
          }
          if (!destination) {
            run.gold += 8;
            goldEarned += 8;
            destination = 'Belts full (+8G forage value)';
          }
          silvanusForaged = { itemName: picked.name, item: { ...picked }, destination };
        }
      }
    }

    // Mutating Relic ('?' event): hatches into a Golden Legendary after surviving fights
    if (run.mutatingRelic && run.mutatingRelic.fightsRemaining > 0) {
      run.mutatingRelic.fightsRemaining -= 1;
      if (run.mutatingRelic.fightsRemaining === 0) {
        const leg = pickUnweightedRandomGear(
          rng,
          1,
          run.partyPack.map((i) => i.id),
          'legendary',
        )[0];
        if (leg) {
          run.partyPack.push(leg);
          droppedItems.push(leg);
          droppedItem = leg;
          droppedItemName = `${run.mutatingRelic.name} hatched → ${leg.name}!`;
        }
        run.mutatingRelic = null;
      }
    }

    // Slay the Spire–style progressive rarity drop table (100% class-unweighted across all 12 classes!)
    const currentOffset = run.rarePityOffset ?? STS_INITIAL_RARE_OFFSET;
    const packIds = run.partyPack.map((i) => i.id);
    if (run.pendingEventEncounterReward) {
      const roll = rollStsGearDrop(
        rng,
        isBoss ? 'boss' : isElite ? 'elite' : 'event',
        currentOffset,
        packIds,
        run.pendingEventEncounterReward.minRarity,
      );
      run.rarePityOffset = roll.nextOffset;
      if (roll.item) {
        run.partyPack.push(roll.item);
        droppedItems.push(roll.item);
        droppedItem = roll.item;
        droppedItemName = roll.item.name;
      }
      run.pendingEventEncounterReward = null;
    } else if (isElite || isBoss) {
      const minR: ItemRarity = isBoss ? 'rare' : 'uncommon';
      const roll = rollStsGearDrop(rng, isBoss ? 'boss' : 'elite', currentOffset, packIds, minR);
      run.rarePityOffset = roll.nextOffset;
      if (roll.item) {
        run.partyPack.push(roll.item);
        droppedItems.push(roll.item);
        droppedItem = roll.item;
        droppedItemName = roll.item.name;
      }
    } else {
      const hasAnyPotionSpace =
        run.activeParty.some((h) => h.alive && ensureHeroQuickBelt(h).some((c) => c === null)) ||
        run.consumableBelt.some((c) => c === null);
      if (hasAnyPotionSpace && rng.chance() < 0.38) {
        const pot = { ...CONSUMABLES_BY_ID.potion_healing };
        const placed = autoEquipHealingPotion(run, pot);
        if (placed.ok) {
          droppedConsumable = { item: pot, destination: placed.destination };
          droppedItemName = placed.equippedToHero
            ? `${pot.name} (auto-equipped → ${placed.heroName})`
            : pot.name;
          if (placed.equippedToHero && placed.heroName) {
            autoEquippedPotions.push(`${pot.name} → ${placed.heroName}`);
          }
        }
      } else {
        const roll = rollStsGearDrop(rng, 'skirmish', currentOffset, packIds);
        run.rarePityOffset = roll.nextOffset;
        if (roll.item) {
          run.partyPack.push(roll.item);
          droppedItems.push(roll.item);
          droppedItem = roll.item;
          droppedItemName = roll.item.name;
        }
      }
    }

    // Auto-equip any idle Potions of Healing from Party Pouch onto members who fought in the last battle
    for (let idx = 0; idx < run.consumableBelt.length; idx++) {
      const c = run.consumableBelt[idx];
      if (!isHealingPotion(c)) continue;
      // Only move out of pouch if a hero actually has space
      const candidateHasSpace = [...run.activeParty, ...run.bench].some(
        (h) =>
          h.alive &&
          ((run.lastCombatHeroIds?.includes(h.id) ?? false) || run.activeParty.includes(h)) &&
          ensureHeroQuickBelt(h).some((slot) => slot === null),
      );
      if (!candidateHasSpace) break;
      run.consumableBelt[idx] = null;
      const moved = autoEquipHealingPotion(run, { ...c! });
      if (moved.equippedToHero && moved.heroName) {
        autoEquippedPotions.push(`${c!.name} → ${moved.heroName}`);
      } else if (!moved.ok) {
        run.consumableBelt[idx] = c;
      }
    }
  } else {
    run.pendingEventEncounterReward = null;
  }

  // Asmodeus's Infernal Ledger Price: lose 15% of current Gold after every fight
  if (run.blessings.includes('asmodeus_infernal_ledger') && run.gold > 0) {
    const tithe = Math.max(1, Math.floor(run.gold * 0.15));
    run.gold = Math.max(0, run.gold - tithe);
  }

  const reportedBounty =
    victory && !run.blessings.includes('shar_empty_veil') && combatBonusGold > 0
      ? combatBonusGold
      : undefined;

  return {
    goldEarned,
    combatBonusGold: reportedBounty,
    xpEarned,
    benchXpSharedCount: benchXpSharedCount > 0 ? benchXpSharedCount : undefined,
    strippedFallenCount,
    droppedItemName,
    droppedItem,
    droppedItems: droppedItems.length > 0 ? droppedItems : undefined,
    droppedConsumable,
    silvanusForaged,
    autoEquippedPotions: autoEquippedPotions.length > 0 ? autoEquippedPotions : undefined,
    bossFullHealed: bossFullHealed || undefined,
    goldForfeitedByAvatar,
    goldForfeitRemaining: run.goldForfeitFightsRemaining ?? 0,
  };
}

export interface HeroMatchupScore {
  heroId: string;
  heroName: string;
  hpPct: number;
  healthTier: 0 | 1 | 2 | 3;
  matchupScore: number;
  score: number;
  reasons: string[];
}

export interface BenchOptimizationResult {
  swapped: boolean;
  swaps: Array<{
    inHeroId: string;
    inHeroName: string;
    outHeroId?: string;
    outHeroName?: string;
    reason: string;
  }>;
}

function getHeroHealthTier(hero: HeroCharacter): { hpPct: number; healthTier: 0 | 1 | 2 | 3 } {
  if (!hero.alive || hero.currentHp <= 0) {
    return { hpPct: 0, healthTier: 0 };
  }
  const hpPct = Math.max(0, Math.min(1, hero.currentHp / Math.max(1, hero.maxHp)));
  const healthTier: 1 | 2 | 3 = hpPct >= 0.7 ? 3 : hpPct >= 0.4 ? 2 : 1;
  return { hpPct, healthTier };
}

/**
 * Evaluates a hero's readiness and tactical matchup against an upcoming encounter.
 * Current Health (healthTier + hpPct) is weighted PRIOR to matchup strengths
 * (enemy vulnerabilities, resistances, immunities, tactical traits, and hero strengths).
 */
export function scoreHeroForEncounter(
  hero: HeroCharacter,
  encounterId: EncounterId,
  blessings: BlessingId[] = [],
): HeroMatchupScore {
  if (!hero.alive) {
    return {
      heroId: hero.id,
      heroName: hero.name,
      hpPct: 0,
      healthTier: 0,
      matchupScore: -9999,
      score: -9999,
      reasons: ['Fallen'],
    };
  }

  const { hpPct, healthTier } = getHeroHealthTier(hero);
  const enc = ENCOUNTERS[encounterId];
  const sheet = computeEffectiveSheet(hero, blessings);
  const abilities = buildHeroAbilities(hero, sheet);
  const reasons = new Set<string>();

  // Gather hero's offensive damage types, primary damage types, AoE/save capability, and resistances
  const allHeroDmgTypes = new Set<DamageType>();
  const primaryDmgTypes = new Set<DamageType>();
  let hasAoe = false;
  let hasSaveSpell = false;
  const isPureArcaneCaster = ['wizard', 'sorcerer', 'warlock'].includes(hero.classId);
  const isMartial = ['fighter', 'barbarian', 'rogue', 'ranger', 'monk', 'paladin'].includes(hero.classId);
  const heroRes = new Set<DamageType>();

  for (const ab of abilities) {
    if (ab.damageType) {
      allHeroDmgTypes.add(ab.damageType);
      if (ab.slotLevel === 0 && (ab.kind === 'weapon' || ab.kind === 'spell')) {
        primaryDmgTypes.add(ab.damageType);
      }
    }
    if (ab.tags.includes('aoe') || ab.targeting === 'point-aoe' || ab.targeting === 'cone') {
      hasAoe = true;
    }
    if (ab.kind === 'spell' && ab.saveAbility) {
      hasSaveSpell = true;
    }
  }

  const eqItems = [
    hero.equipment.weapon,
    hero.equipment.offhand,
    hero.equipment.armor,
    ...hero.equipment.attunement,
  ].filter((it): it is GearItemDef => Boolean(it));
  for (const it of eqItems) {
    if (it.bonuses.extraDamageType) allHeroDmgTypes.add(it.bonuses.extraDamageType);
    if (it.bonuses.convertWeaponDamageType) {
      allHeroDmgTypes.add(it.bonuses.convertWeaponDamageType);
      primaryDmgTypes.add(it.bonuses.convertWeaponDamageType);
    }
    if (it.bonuses.resistances) {
      for (const r of it.bonuses.resistances) heroRes.add(r);
    }
  }
  if (hero.classId === 'paladin') {
    allHeroDmgTypes.add('radiant'); // Divine Smite
  }

  let matchupScore = hero.level * 2 + (hero.isLegendary ? 4 : 0);

  if (enc) {
    for (const spawn of enc.enemies) {
      const tpl = ENEMY_TEMPLATES[spawn.templateId];
      if (!tpl) continue;

      // 1. Damage Vulnerabilities (huge bonus!)
      if (tpl.vulnerabilities?.length) {
        for (const vuln of tpl.vulnerabilities) {
          if (allHeroDmgTypes.has(vuln)) {
            matchupScore += 14;
            reasons.add(`${vuln.toUpperCase()} vs vulnerable ${tpl.name}`);
          }
        }
      }

      // 2. Resistances & Immunities penalty vs hero's primary attack/cantrip types
      for (const dt of primaryDmgTypes) {
        if (tpl.immunities?.includes(dt)) {
          matchupScore -= 12;
        } else if (tpl.resistances?.includes(dt)) {
          matchupScore -= 5;
        }
      }

      // 3. Enemy Tactical Traits vs Hero Archetype / Damage Strengths
      const traits = tpl.enemyTraits ?? [];
      for (const tr of traits) {
        switch (tr) {
          case 'regenerator':
            if (allHeroDmgTypes.has('fire') || allHeroDmgTypes.has('acid') || allHeroDmgTypes.has('radiant')) {
              matchupScore += 12;
              reasons.add('Fire/Acid/Radiant suppresses Regenerator');
            }
            break;
          case 'undead_fortitude':
            if (allHeroDmgTypes.has('radiant')) {
              matchupScore += 12;
              reasons.add('Radiant bypasses Undead Fortitude');
            }
            break;
          case 'anti_mage_ward':
          case 'spell_absorber':
            if (isMartial) {
              matchupScore += 8;
              reasons.add('Martial counter vs Anti-Mage/Spell-Absorber');
            } else if (isPureArcaneCaster) {
              matchupScore -= 8;
            }
            break;
          case 'phalanx_bulwark':
            if (hasSaveSpell || allHeroDmgTypes.has('force') || allHeroDmgTypes.has('radiant') || allHeroDmgTypes.has('fire')) {
              matchupScore += 9;
              reasons.add('Saves/Elemental bypass Phalanx Bulwark');
            } else if (hero.archetype === 'frontliner' || hero.archetype === 'skirmisher') {
              matchupScore -= 4;
            }
            break;
          case 'pack_frenzy':
            if (hasAoe) {
              matchupScore += 8;
              reasons.add('AoE clears Pack Frenzy');
            }
            break;
          case 'sniper_hunter':
            if (sheet.ac >= 16 || hero.archetype === 'frontliner') {
              matchupScore += 6;
              reasons.add('High AC resists Sniper Hunter');
            } else if (sheet.ac <= 13) {
              matchupScore -= 4;
            }
            break;
          case 'skirmisher_evasion':
            if (hasSaveSpell || hero.classId === 'ranger' || hero.classId === 'fighter' || hero.classId === 'monk') {
              matchupScore += 6;
              reasons.add('Reliable pressure vs Skirmisher Evasion');
            }
            break;
          case 'armor_shredder':
          case 'reckless_cleaver':
            if (hero.archetype === 'caster' || hero.classId === 'ranger' || hero.classId === 'barbarian') {
              matchupScore += 5;
              reasons.add('Strong matchup vs Heavy Cleavers');
            }
            break;
        }
      }

      // 4. Defensive Resistance Matchups (hero resists enemy's primary damage type)
      for (const eAb of tpl.abilities) {
        if (eAb.damageType && heroRes.has(eAb.damageType)) {
          matchupScore += 5;
          reasons.add(`Resists ${eAb.damageType.toUpperCase()}`);
          break;
        }
      }
    }
  }

  // Health-first composite score: current health tier & HP% dominate matchup strengths
  const healthScore = healthTier * 60 + hpPct * 40;
  const totalScore = Math.round((healthScore + matchupScore) * 10) / 10;

  return {
    heroId: hero.id,
    heroName: hero.name,
    hpPct,
    healthTier,
    matchupScore: Math.round(matchupScore * 10) / 10,
    score: totalScore,
    reasons: Array.from(reasons).slice(0, 3),
  };
}

/**
 * Automatically swaps living Reserve Bench heroes into the Active Party:
 * 1. Fills open or fallen active slots with the healthiest (then best-matchup) bench hero.
 * 2. Prioritizes CURRENT HEALTH first — rotates injured active heroes out for healthier bench teammates.
 * 3. Among similarly healthy teammates, swaps in heroes with stronger matchup scores against enemy weaknesses/traits.
 */
export function optimizePartyForEncounter(
  run: RunState,
  encounterId: EncounterId,
): BenchOptimizationResult {
  const livingBench = run.bench.filter((h) => h.alive);
  if (livingBench.length === 0) {
    return { swapped: false, swaps: [] };
  }

  const swaps: BenchOptimizationResult['swaps'] = [];

  // Step 1: Fill any open active slot (<4) or replace any fallen active hero (healthiest bench hero first, then matchup)
  while (run.bench.some((b) => b.alive)) {
    const deadActiveIdx = run.activeParty.findIndex((h) => !h.alive);
    const hasOpenSlot = run.activeParty.length < 4;
    if (!hasOpenSlot && deadActiveIdx < 0) break;

    const bestBench = run.bench
      .map((h, idx) => ({ h, idx, eval: scoreHeroForEncounter(h, encounterId, run.blessings) }))
      .filter((x) => x.h.alive)
      .sort((a, b) => {
        if (b.eval.healthTier !== a.eval.healthTier) return b.eval.healthTier - a.eval.healthTier;
        if (Math.abs(b.eval.hpPct - a.eval.hpPct) >= 0.15) return b.eval.hpPct - a.eval.hpPct;
        return b.eval.matchupScore - a.eval.matchupScore;
      })[0];
    if (!bestBench) break;

    if (hasOpenSlot) {
      const [promoted] = run.bench.splice(bestBench.idx, 1);
      run.activeParty.push(promoted);
      swaps.push({
        inHeroId: promoted.id,
        inHeroName: promoted.name,
        reason: bestBench.eval.reasons[0] ?? `Deployed (${Math.round(bestBench.eval.hpPct * 100)}% HP)`,
      });
    } else if (deadActiveIdx >= 0) {
      const outHero = run.activeParty[deadActiveIdx];
      swapActiveBench(run, deadActiveIdx, bestBench.idx);
      swaps.push({
        inHeroId: bestBench.h.id,
        inHeroName: bestBench.h.name,
        outHeroId: outHero.id,
        outHeroName: outHero.name,
        reason: bestBench.eval.reasons[0] ?? `Replaced fallen ally (${Math.round(bestBench.eval.hpPct * 100)}% HP)`,
      });
    }
  }

  // Step 2: HEALTH-FIRST SWAP PASS — prioritize current health BEFORE matchup strengths!
  for (let pass = 0; pass < run.bench.length; pass++) {
    const activeScores = run.activeParty.map((h, idx) => ({
      h,
      idx,
      eval: scoreHeroForEncounter(h, encounterId, run.blessings),
    }));
    const benchScores = run.bench
      .map((h, idx) => ({
        h,
        idx,
        eval: scoreHeroForEncounter(h, encounterId, run.blessings),
      }))
      .filter((x) => x.h.alive);

    if (benchScores.length === 0 || activeScores.length === 0) break;

    // Pick the most injured active hero who has a meaningfully healthier bench replacement
    const injuredActives = activeScores
      .filter((a) => a.eval.hpPct < 0.75)
      .sort((a, b) => a.eval.hpPct - b.eval.hpPct);

    let healthSwap: {
      activeIdx: number;
      benchIdx: number;
      inHero: HeroCharacter;
      outHero: HeroCharacter;
      inHpPct: number;
      outHpPct: number;
      matchupNote?: string;
    } | null = null;

    for (const a of injuredActives) {
      const healthierBench = benchScores.filter(
        (b) => b.eval.healthTier > a.eval.healthTier || b.eval.hpPct - a.eval.hpPct >= 0.25,
      );
      if (healthierBench.length === 0) continue;

      // Among healthier bench candidates, choose highest health tier -> highest HP% -> best matchup
      healthierBench.sort((x, y) => {
        if (y.eval.healthTier !== x.eval.healthTier) return y.eval.healthTier - x.eval.healthTier;
        if (Math.abs(y.eval.hpPct - x.eval.hpPct) >= 0.15) return y.eval.hpPct - x.eval.hpPct;
        return y.eval.matchupScore - x.eval.matchupScore;
      });
      const chosen = healthierBench[0];
      healthSwap = {
        activeIdx: a.idx,
        benchIdx: chosen.idx,
        inHero: chosen.h,
        outHero: a.h,
        inHpPct: chosen.eval.hpPct,
        outHpPct: a.eval.hpPct,
        matchupNote: chosen.eval.reasons[0],
      };
      break;
    }

    if (!healthSwap) break;
    swapActiveBench(run, healthSwap.activeIdx, healthSwap.benchIdx);
    const hpNote = `Healthier (${Math.round(healthSwap.inHpPct * 100)}% vs ${Math.round(healthSwap.outHpPct * 100)}% HP)`;
    swaps.push({
      inHeroId: healthSwap.inHero.id,
      inHeroName: healthSwap.inHero.name,
      outHeroId: healthSwap.outHero.id,
      outHeroName: healthSwap.outHero.name,
      reason: healthSwap.matchupNote ? `${hpNote} · ${healthSwap.matchupNote}` : hpNote,
    });
  }

  // Step 3: MATCHUP-STRENGTHS SWAP PASS — only among comparably healthy, battle-ready heroes
  for (let pass = 0; pass < run.bench.length; pass++) {
    const activeScores = run.activeParty.map((h, idx) => ({
      h,
      idx,
      eval: scoreHeroForEncounter(h, encounterId, run.blessings),
    }));
    const benchScores = run.bench
      .map((h, idx) => ({
        h,
        idx,
        eval: scoreHeroForEncounter(h, encounterId, run.blessings),
      }))
      .filter((x) => x.h.alive);

    if (benchScores.length === 0 || activeScores.length === 0) break;

    const frontlinerCount = run.activeParty.filter(
      (h) => h.alive && h.archetype === 'frontliner',
    ).length;

    let bestPair: {
      activeIdx: number;
      benchIdx: number;
      gain: number;
      inHero: HeroCharacter;
      outHero: HeroCharacter;
      reasons: string[];
    } | null = null;

    for (const b of benchScores) {
      // Never swap in a low-HP bench hero purely for a matchup
      if (b.eval.hpPct < 0.55) continue;
      for (const a of activeScores) {
        // Strict health-first guard: never downgrade health tier or drop >10% HP for a matchup swap
        if (b.eval.healthTier < a.eval.healthTier) continue;
        if (b.eval.hpPct < a.eval.hpPct - 0.1) continue;

        const gain = b.eval.matchupScore - a.eval.matchupScore;
        // Soft role guard: avoid benching the sole frontliner unless bench replacement is also a frontliner or gain is huge
        const wouldLoseLastTank =
          frontlinerCount === 1 &&
          a.h.archetype === 'frontliner' &&
          b.h.archetype !== 'frontliner';
        const threshold = wouldLoseLastTank ? 14 : 3;
        if (gain >= threshold && (!bestPair || gain > bestPair.gain)) {
          bestPair = {
            activeIdx: a.idx,
            benchIdx: b.idx,
            gain,
            inHero: b.h,
            outHero: a.h,
            reasons: b.eval.reasons,
          };
        }
      }
    }

    if (!bestPair) break;
    swapActiveBench(run, bestPair.activeIdx, bestPair.benchIdx);
    swaps.push({
      inHeroId: bestPair.inHero.id,
      inHeroName: bestPair.inHero.name,
      outHeroId: bestPair.outHero.id,
      outHeroName: bestPair.outHero.name,
      reason: bestPair.reasons.length > 0 ? bestPair.reasons.join(' · ') : `Higher matchup score (+${Math.round(bestPair.gain)})`,
    });
  }

  return { swapped: swaps.length > 0, swaps };
}

function estimateDiceAvg(expr?: string): number {
  if (!expr) return 0;
  const cleaned = expr.trim().toLowerCase();
  const m = cleaned.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m) return 0;
  const count = Number(m[1]);
  const sides = Number(m[2]);
  const flat = m[3] ? Number(m[3]) : 0;
  return count * ((sides + 1) / 2) + flat;
}

/** True if the hero satisfies the item's proficiency requirement (or none applies / Moradin removes restrictions). */
export function isHeroProficientWithItem(
  hero: HeroCharacter,
  item: GearItemDef,
  blessings: BlessingId[] = [],
): boolean {
  if (!item.proficiencyReq || item.universalMastery) return true;
  if (blessings.includes('moradin_anvil_heart')) return true;
  return hero.proficiencies.includes(item.proficiencyReq);
}

/** Returns a blocking patron pact reason if the hero cannot effectively equip the item, else undefined. */
export function getItemEquipBlockReason(
  hero: HeroCharacter,
  item: GearItemDef,
  blessings: BlessingId[] = [],
): string | undefined {
  if (blessings.includes('ilmater_martyrdom') && item.isMagicWeapon) {
    return "Ilmater's Martyrdom forbids Magic Weapons";
  }
  if (
    blessings.includes('loviatar_agony_pact') &&
    !item.universalMastery &&
    (item.proficiencyReq === 'medium_armor' || item.proficiencyReq === 'heavy_armor')
  ) {
    return "Loviatar's Agony Pact negates Medium/Heavy Armor";
  }
  if (!hero.alive) return 'Hero is fallen';
  return undefined;
}

function collectPartyBuildDamageTypes(run: RunState): {
  boonTypes: Set<DamageType>;
  partyTypeCounts: Partial<Record<DamageType, number>>;
} {
  const boonTypes = new Set<DamageType>();
  for (const bid of run.blessings) {
    const def = BLESSINGS[bid];
    if (def?.damageType) boonTypes.add(def.damageType);
  }
  const partyTypeCounts: Partial<Record<DamageType, number>> = {};
  const addType = (dt: DamageType | undefined) => {
    if (!dt) return;
    partyTypeCounts[dt] = (partyTypeCounts[dt] ?? 0) + 1;
  };
  for (const member of run.activeParty) {
    if (!member.alive) continue;
    for (const spId of member.preparedSpellIds) {
      const sp = SPELLS[spId];
      if (sp?.damageType) addType(sp.damageType);
    }
    const eqItems = [
      member.equipment.weapon,
      member.equipment.offhand,
      member.equipment.armor,
      ...member.equipment.attunement,
    ];
    for (const it of eqItems) {
      if (!it) continue;
      addType(it.bonuses.extraDamageType);
      addType(it.bonuses.convertWeaponDamageType);
      addType(it.bonuses.damageTypeOnHitEcho?.bonusType);
      addType(it.offhandDamageType);
    }
    if (member.classId === 'paladin') addType('radiant');
    if (member.classId === 'barbarian' || member.classId === 'fighter') addType('slashing');
    if (member.classId === 'rogue' || member.classId === 'ranger') addType('piercing');
    if (member.classId === 'monk') addType('bludgeoning');
    if (member.classId === 'warlock') addType('force');
  }
  return { boonTypes, partyTypeCounts };
}

function cloneHeroWithSlotItem(
  hero: HeroCharacter,
  slot: GearSlot,
  item: GearItemDef | null,
  attuneIdx?: number,
): HeroCharacter {
  const att = [...hero.equipment.attunement];
  const eq = {
    weapon: hero.equipment.weapon,
    offhand: hero.equipment.offhand,
    armor: hero.equipment.armor,
    attunement: att,
  };
  if (slot === 'weapon') eq.weapon = item;
  else if (slot === 'offhand') eq.offhand = item;
  else if (slot === 'armor') eq.armor = item;
  else {
    const idx = attuneIdx ?? 0;
    while (eq.attunement.length <= idx) eq.attunement.push(null);
    eq.attunement[idx] = item;
  }
  return { ...hero, equipment: eq };
}

function scoreSingleSlotItem(
  run: RunState,
  hero: HeroCharacter,
  item: GearItemDef | null,
  slot: GearSlot,
  attuneIdx: number | undefined,
  partyTypes: { boonTypes: Set<DamageType>; partyTypeCounts: Partial<Record<DamageType, number>> },
): { score: number; reasons: string[] } {
  if (!item) return { score: 0, reasons: [] };

  const reasons: string[] = [];
  const blockReason = getItemEquipBlockReason(hero, item, run.blessings);
  if (blockReason) {
    return { score: -120, reasons: [blockReason] };
  }

  const baseHero = cloneHeroWithSlotItem(hero, slot, null, attuneIdx);
  const equippedHero = cloneHeroWithSlotItem(hero, slot, item, attuneIdx);
  const baseSheet = computeEffectiveSheet(baseHero, run.blessings);
  const eqSheet = computeEffectiveSheet(equippedHero, run.blessings);

  const isFrontliner =
    hero.archetype === 'frontliner' ||
    hero.classId === 'fighter' ||
    hero.classId === 'paladin' ||
    hero.classId === 'barbarian' ||
    hero.classId === 'monk';
  const isFullCaster = ['wizard', 'sorcerer', 'warlock', 'cleric', 'druid', 'bard'].includes(
    hero.classId,
  );
  const isHalfCaster = hero.classId === 'paladin' || hero.classId === 'ranger';
  const isHealer = ['cleric', 'druid', 'bard', 'paladin'].includes(hero.classId);
  const isMartial = ['fighter', 'barbarian', 'paladin', 'rogue', 'ranger', 'monk'].includes(
    hero.classId,
  );

  let score = 0;

  // Proficiency gate
  const profOk = isHeroProficientWithItem(hero, item, run.blessings);
  if (!profOk) {
    score -= item.slot === 'armor' || item.proficiencyReq === 'shields' ? 48 : 28;
    reasons.push('Not proficient');
  }

  const b = item.bonuses;

  // Real 5e effective sheet deltas (AC, HP, Saves, Init, Spell DC, Spell Attack)
  const dAc = eqSheet.ac - baseSheet.ac;
  const dHp = eqSheet.maxHp - baseSheet.maxHp;
  const dSave = eqSheet.saveBonus - baseSheet.saveBonus;
  const dInit = eqSheet.initBonus - baseSheet.initBonus;
  const dDc = eqSheet.spellSaveDc - baseSheet.spellSaveDc;
  const dSpellAtk = eqSheet.spellAttackBonus - baseSheet.spellAttackBonus;

  score += dAc * (isFrontliner ? 4.8 : 3.2);
  score += dHp * (isFrontliner ? 0.65 : 0.45);
  score += dSave * 4.2;
  score += dInit * 1.8;
  score += dDc * (isFullCaster ? 6.5 : isHalfCaster ? 2.5 : 0.4);
  score += dSpellAtk * (isFullCaster ? 3.8 : isHalfCaster ? 1.5 : 0.2);

  // Weapon / attack / damage bonuses
  const atkWeight = isMartial ? 5.2 : isFullCaster ? 1.0 : 3.2;
  const dmgWeight = isMartial ? 4.4 : isFullCaster ? 1.0 : 2.8;
  score += (b.attackBonus ?? 0) * atkWeight;
  score += (b.damageBonus ?? 0) * dmgWeight;
  score += estimateDiceAvg(b.extraDamageDice) * (isMartial ? 3.0 : 1.5);

  // Off-hand specific bonuses
  if (item.isOffhandWeapon || item.offhandDamageDice) {
    const ohAvg = estimateDiceAvg(item.offhandDamageDice);
    score += ohAvg * (isMartial ? 2.4 : 0.6);
  }
  score += (b.offhandAttackBonus ?? 0) * (isMartial ? 3.2 : 0.7);
  score += (b.offhandDamageBonus ?? 0) * (isMartial ? 2.8 : 0.6);
  if (b.offhandCritMin && b.offhandCritMin < 20) {
    score += (20 - b.offhandCritMin) * (isMartial ? 3.0 : 0.8);
  }

  // Spell & healing power
  score += (b.spellDamageBonus ?? 0) * (isFullCaster ? 4.5 : isHalfCaster ? 1.6 : 0.2);
  score += (b.healingBonus ?? 0) * (isHealer ? 4.6 : 0.5);
  if (b.healWeightMult && b.healWeightMult > 1 && isHealer) score += 3;
  if (b.spellSlotRefundChance) {
    score += b.spellSlotRefundChance * (isFullCaster ? 48 : isHalfCaster ? 22 : 2);
  }
  if (b.concAdvantage) {
    score += isFullCaster || isHalfCaster ? 8.5 : 1.5;
  }

  // Defense, sustain, utility & crit mechanics
  if (b.speedBonusFt) score += b.speedBonusFt * 0.25;
  if (b.physicalDmgReduction) score += b.physicalDmgReduction * (isFrontliner ? 4.8 : 2.8);
  if (b.attackersDisadvantage) score += isFrontliner ? 14 : 9;
  if (b.critImmune) score += isFrontliner ? 9 : 5;
  if (b.critMin && b.critMin < 20) score += (20 - b.critMin) * (isMartial ? 4.8 : 1.4);
  if (b.critExtraDice) score += estimateDiceAvg(b.critExtraDice) * (isMartial ? 2.0 : 0.7);
  if (b.lifestealPct) score += b.lifestealPct * (isMartial ? 38 : 24);
  if (b.startTempHp) score += b.startTempHp * 0.65;
  if (b.regenPerCycle) score += b.regenPerCycle * (isFrontliner ? 3.4 : 2.2);
  if (b.thornsDamage) score += b.thornsDamage * (isFrontliner ? 2.4 : 0.9);
  if (b.actionSpeedMult && b.actionSpeedMult < 1) {
    score += (1 - b.actionSpeedMult) * 58;
  }
  if (b.killActionSurge) score += b.killActionSurge * 16;
  if (b.killHeal) score += b.killHeal * 1.1;
  if (b.immuneProneRestrained) score += 5;
  if (b.ignoreRangedMeleeDisadv) {
    score += hero.classId === 'ranger' || hero.classId === 'rogue' || isFullCaster ? 6 : 1;
  }
  if (b.resistances?.length) score += b.resistances.length * 4.5;
  if (b.onHitStatus) score += 6.5 * Math.min(1, b.onHitStatus.chance + 0.35);
  if (b.bonusDamageVsStatus) score += estimateDiceAvg(b.bonusDamageVsStatus.dice) * 1.8;

  // Party-wide auras (always huge for party build!)
  if (b.auraAllyAc) {
    score += b.auraAllyAc * 15;
    reasons.push(`Party +${b.auraAllyAc} AC aura`);
  }
  if (b.auraAllyDamage) {
    score += b.auraAllyDamage * 10;
    reasons.push(`Party +${b.auraAllyDamage} Dmg aura`);
  }

  // Legendary signature effect power
  if (b.specialEffect) {
    score += 22;
    if (item.legendaryEffectName) reasons.push(`Legendary: ${item.legendaryEffectName}`);
  }

  // Curse / anti-role penalties
  if (b.cursedLockMelee && (isFullCaster || hero.classId === 'ranger')) {
    score -= 28;
    reasons.push('Cursed melee lock hurts ranged/caster');
  }
  if (b.suppressMelee && isFrontliner && !isFullCaster) {
    score -= 22;
    reasons.push('Suppresses melee attacks');
  }

  // Damage-Type Synergy Engine & Party Build Matching!
  const itemSynergyTypes = new Set<DamageType>();
  if (b.damageTypeHitScaleBonus) itemSynergyTypes.add(b.damageTypeHitScaleBonus.damageType);
  if (b.damageTypeKillGold) itemSynergyTypes.add(b.damageTypeKillGold.damageType);
  if (b.damageTypeOnHitEcho) {
    itemSynergyTypes.add(b.damageTypeOnHitEcho.triggerType);
    itemSynergyTypes.add(b.damageTypeOnHitEcho.bonusType);
  }
  if (b.damageTypeHealOnHit) itemSynergyTypes.add(b.damageTypeHealOnHit.damageType);
  if (b.damageTypeTimerSurge) itemSynergyTypes.add(b.damageTypeTimerSurge.damageType);
  if (b.convertWeaponDamageType) itemSynergyTypes.add(b.convertWeaponDamageType);
  if (b.extraDamageType) itemSynergyTypes.add(b.extraDamageType);

  let matchedBoonType: DamageType | null = null;
  let matchedPartyType: DamageType | null = null;
  for (const dt of itemSynergyTypes) {
    if (partyTypes.boonTypes.has(dt)) {
      matchedBoonType = dt;
      break;
    }
    if ((partyTypes.partyTypeCounts[dt] ?? 0) >= 2) {
      matchedPartyType = dt;
    }
  }

  const hasDedicatedComboHook = Boolean(
    b.damageTypeHitScaleBonus ||
      b.damageTypeKillGold ||
      b.damageTypeOnHitEcho ||
      b.damageTypeHealOnHit ||
      b.damageTypeTimerSurge ||
      b.convertWeaponDamageType,
  );

  if (matchedBoonType) {
    score += hasDedicatedComboHook ? 26 : 12;
    reasons.push(`Matches party ${matchedBoonType.toUpperCase()} boon synergy`);
  } else if (matchedPartyType) {
    score += hasDedicatedComboHook ? 13 : 6;
    reasons.push(`Synergizes with party ${matchedPartyType} damage`);
  } else if (hasDedicatedComboHook) {
    // Still gives baseline value for its raw combo hook, though lower without party support
    score += b.convertWeaponDamageType ? 5 : 4;
  }

  // Slight tiebreaker by rarity so strictly better-tier gear wins close calls cleanly
  const rarityTie: Record<ItemRarity, number> = {
    common: 0.5,
    uncommon: 2.0,
    rare: 4.0,
    'very-rare': 6.0,
    legendary: 9.0,
    cursed: -1.0,
  };
  score += rarityTie[item.rarity] ?? 0;

  return { score: Math.round(score * 10) / 10, reasons };
}

export interface GearComparisonResult {
  slot: GearSlot;
  attuneIdx?: number;
  currentItem: GearItemDef | null;
  candidateItem: GearItemDef;
  currentScore: number;
  candidateScore: number;
  delta: number;
  winner: 'candidate' | 'current' | 'tie';
  proficient: boolean;
  blockedReason?: string;
  summaryLines: string[];
}

/**
 * Evaluates equipping `candidate` onto `hero` in the context of the full party's active blessings & build,
 * comparing it side-by-side against whatever item currently occupies the target slot (or empty slot).
 */
export function evaluateGearSwapForBuild(
  run: RunState,
  hero: HeroCharacter,
  candidate: GearItemDef,
  targetSlotOverride?: GearSlot,
  attuneIdxOverride?: number,
): GearComparisonResult {
  const effectiveSlot: GearSlot =
    candidate.slot === 'offhand' || (targetSlotOverride === 'offhand' && Boolean(candidate.offhandCapable))
      ? 'offhand'
      : candidate.slot === 'weapon'
        ? 'weapon'
        : candidate.slot === 'armor'
          ? 'armor'
          : 'attunement';

  const maxAttune =
    run.blessings.includes('asmodeus_infernal_ledger') || run.blessings.includes('asc_pact_treasury')
      ? 4
      : 3;

  const partyTypes = collectPartyBuildDamageTypes(run);
  let attuneIdx: number | undefined;
  let currentItem: GearItemDef | null = null;

  if (effectiveSlot === 'weapon') {
    currentItem = hero.equipment.weapon;
  } else if (effectiveSlot === 'offhand') {
    currentItem = hero.equipment.offhand;
  } else if (effectiveSlot === 'armor') {
    currentItem = hero.equipment.armor;
  } else {
    if (attuneIdxOverride !== undefined && attuneIdxOverride < maxAttune) {
      attuneIdx = attuneIdxOverride;
      currentItem = hero.equipment.attunement[attuneIdx] ?? null;
    } else {
      let emptyIdx = -1;
      for (let i = 0; i < maxAttune; i++) {
        if (!hero.equipment.attunement[i]) {
          emptyIdx = i;
          break;
        }
      }
      if (emptyIdx >= 0) {
        attuneIdx = emptyIdx;
        currentItem = null;
      } else {
        // Pick the lowest-scoring attuned item to compare/replace so we don't blindly overwrite slot 0
        let worstIdx = 0;
        let worstScore = Infinity;
        for (let i = 0; i < maxAttune; i++) {
          const it = hero.equipment.attunement[i] ?? null;
          const sc = scoreSingleSlotItem(run, hero, it, 'attunement', i, partyTypes).score;
          if (sc < worstScore) {
            worstScore = sc;
            worstIdx = i;
          }
        }
        attuneIdx = worstIdx;
        currentItem = hero.equipment.attunement[worstIdx] ?? null;
      }
    }
  }

  const profOk = isHeroProficientWithItem(hero, candidate, run.blessings);
  const blockedReason = getItemEquipBlockReason(hero, candidate, run.blessings);

  const curEval = scoreSingleSlotItem(run, hero, currentItem, effectiveSlot, attuneIdx, partyTypes);
  const candEval = scoreSingleSlotItem(run, hero, candidate, effectiveSlot, attuneIdx, partyTypes);
  const delta = Math.round((candEval.score - curEval.score) * 10) / 10;

  let winner: 'candidate' | 'current' | 'tie' = 'tie';
  if (blockedReason) {
    winner = 'current';
  } else if (delta >= 1.5) {
    winner = 'candidate';
  } else if (delta <= -1.5) {
    winner = 'current';
  }

  // Compute concrete effective sheet stat deltas for display
  const curHeroClone = cloneHeroWithSlotItem(hero, effectiveSlot, currentItem, attuneIdx);
  const candHeroClone = cloneHeroWithSlotItem(hero, effectiveSlot, candidate, attuneIdx);
  const curSheet = computeEffectiveSheet(curHeroClone, run.blessings);
  const candSheet = computeEffectiveSheet(candHeroClone, run.blessings);

  const summaryLines: string[] = [];
  if (blockedReason) {
    summaryLines.push(blockedReason);
  } else {
    const pushDelta = (label: string, d: number) => {
      if (d !== 0) summaryLines.push(`${d > 0 ? '+' : ''}${d} ${label}`);
    };
    pushDelta('AC', candSheet.ac - curSheet.ac);
    pushDelta('Max HP', candSheet.maxHp - curSheet.maxHp);
    if (isHeroCaster(hero)) {
      pushDelta('Spell DC', candSheet.spellSaveDc - curSheet.spellSaveDc);
    }
    pushDelta('Saves', candSheet.saveBonus - curSheet.saveBonus);
    pushDelta('Init', candSheet.initBonus - curSheet.initBonus);
    const atkDiff = (candidate.bonuses.attackBonus ?? 0) - (currentItem?.bonuses.attackBonus ?? 0);
    const dmgDiff = (candidate.bonuses.damageBonus ?? 0) - (currentItem?.bonuses.damageBonus ?? 0);
    pushDelta('Atk', atkDiff);
    pushDelta('Dmg', dmgDiff);
    for (const r of candEval.reasons) {
      if (!summaryLines.includes(r) && summaryLines.length < 5) {
        summaryLines.push(r);
      }
    }
    if (summaryLines.length === 0) {
      summaryLines.push(
        winner === 'candidate'
          ? 'Stronger overall bonuses for this party build'
          : winner === 'current'
            ? 'Current item fits this hero & party build better'
            : 'Roughly even value for this build',
      );
    }
  }

  return {
    slot: effectiveSlot,
    attuneIdx,
    currentItem,
    candidateItem: candidate,
    currentScore: curEval.score,
    candidateScore: candEval.score,
    delta,
    winner,
    proficient: profOk,
    blockedReason,
    summaryLines,
  };
}

/**
 * Equips a dropped spoil item directly from the Post-Combat screen onto `heroId`.
 * Supports moving an item already equipped from the same Post-Combat screen (`prevEquippedHeroId`)
 * cleanly to another hero without losing items.
 */
export function equipSpoilItemToHero(
  run: RunState,
  itemId: string,
  heroId: string,
  prevEquippedHeroId?: string,
  preferredAttuneIdx?: number,
  targetSlot?: GearSlot,
): { ok: boolean; heroName?: string; replacedItemName?: string; warning?: string } {
  const dest = findHeroInRun(run, heroId);
  if (!dest) return { ok: false, warning: 'Hero not found.' };

  // If the player already equipped this spoil to another hero on the spoils screen, unequip it back to pack first
  if (prevEquippedHeroId && prevEquippedHeroId !== heroId) {
    const prev = findHeroInRun(run, prevEquippedHeroId);
    if (prev) {
      const ph = prev.hero;
      if (ph.equipment.weapon?.id === itemId) unequipToPack(run, ph.id, 'weapon');
      else if (ph.equipment.offhand?.id === itemId) unequipToPack(run, ph.id, 'offhand');
      else if (ph.equipment.armor?.id === itemId) unequipToPack(run, ph.id, 'armor');
      else {
        const aIdx = ph.equipment.attunement.findIndex((a) => a?.id === itemId);
        if (aIdx >= 0) unequipToPack(run, ph.id, 'attunement', aIdx);
      }
    }
  } else if (prevEquippedHeroId === heroId) {
    return { ok: true, heroName: dest.hero.name };
  }

  const packIdx = run.partyPack.findIndex((it) => it.id === itemId);
  if (packIdx < 0) {
    return { ok: false, warning: 'Item is no longer in Party Pack.' };
  }

  const item = run.partyPack[packIdx];
  const comp = evaluateGearSwapForBuild(run, dest.hero, item, targetSlot, preferredAttuneIdx);
  const replacedItemName = comp.currentItem?.name;
  const attIdx = comp.slot === 'attunement' ? (preferredAttuneIdx ?? comp.attuneIdx) : undefined;
  const res = equipFromPack(run, heroId, packIdx, attIdx, comp.slot);
  if (!res.ok) {
    return { ok: false, warning: res.warning ?? 'Could not equip item.' };
  }
  return {
    ok: true,
    heroName: dest.hero.name,
    replacedItemName,
    warning: res.warning,
  };
}

export { pickRandomGear };
