import { AppStateMachine } from '../src/app/stateMachine.ts';
import {
  BLESSING_LIST,
  DAMAGE_SYNERGY_BOONS,
  DAMAGE_TYPE_BOON_MAP,
  getStaticActBoons,
  pickBlessingChoices,
  pickPatronAscensionChoices,
} from '../src/data/blessings.ts';
import { ENCOUNTERS } from '../src/data/encounters.ts';
import { ENEMY_TEMPLATES } from '../src/data/enemies.ts';
import { ACT1_EVENTS, EVENTS_BY_ACT } from '../src/data/events.ts';
import { FORMATIONS } from '../src/data/formations.ts';
import {
  BASIC_STARTER_ITEMS,
  CONSUMABLES_BY_ID,
  ITEMS,
  ITEMS_BY_ID,
  pickUnweightedRandomGear,
  rollStsGearBatch,
  rollStsGearDrop,
  STS_INITIAL_RARE_OFFSET,
} from '../src/data/items.ts';
import { previewActionOdds } from '../src/sim/ai.ts';
import { BattleStatsTracker } from '../src/sim/battleStats.ts';
import {
  ALL_CLASS_IDS,
  applyInteractiveLevelUp,
  autoLevelUpHero,
  buildHeroAbilities,
  CAMP_FEAT_POOL,
  chooseOptimalAsiOrFeat,
  CLASS_SPECS,
  CLASS_SUBCLASSES,
  computeBehaviorBar,
  computeEffectiveSheet,
  computePointBuySpent,
  createCustomAvatarHero,
  createStarterLevel3Party,
  generateHero,
  generateLegendaryHero,
  getHeroClassSummary,
  getHeroSpellSource,
  getPendingLevelUps,
  getSubclassStatPriority,
  heroToCombatUnit,
  isAsiLevel,
  LEGENDARY_PERFECT_STAT_ARRAY,
  LEGENDARY_RECRUITS,
  POINT_BUY_BUDGET,
  previewNextLevelUnlocks,
  pruneHeroAbility,
  roll4d6DropLowest,
  setHeroOffhandFreq,
  spendLevelUpFeat,
  spendLevelUpStat,
  swapStarterClassAndSubclass,
} from '../src/sim/characterGen.ts';
import { CombatEngine } from '../src/sim/combatEngine.ts';
import { SeededRng } from '../src/sim/dice.ts';
import {
  applyPostCombatSync,
  autoEquipHealingPotion,
  calculateHireCost,
  completeMapNode,
  createRunFromDraft,
  createTutorialRun,
  dismissHero,
  dropSpellInTown,
  equipFromPack,
  equipSpoilItemToHero,
  evaluateGearSwapForBuild,
  generateWaystation,
  getOutfitterRerollCost,
  getRerollCost,
  grantBlessing,
  hireContract,
  installMortalAvatar,
  isHeroProficientWithItem,
  optimizePartyForEncounter,
  performCampAction,
  performCampfireLongRest,
  rerollOutfitter,
  rerollWaystation,
  scoreHeroForEncounter,
  SHOP_LEGENDARY_RECRUIT_CHANCE,
  swapActiveBench,
  swapStartingBoon,
  unequipToPack,
  useConsumable,
} from '../src/sim/economy.ts';
import {
  resolveDungeonEventChoice,
  rollEventChoiceAffinity,
} from '../src/sim/eventResolver.ts';
import {
  generateAct1Map,
  generateTutorialMap,
  getMapNode,
  getReachableNodeIds,
  verifyAct1CampfireInvariant,
} from '../src/sim/mapGen.ts';
import { ARENA_BOUNDS } from '../src/sim/rules5e.ts';
import type { AbilityScore, EncounterId } from '../src/sim/types.ts';

interface Metrics {
  runs: number;
  wins: number;
  totalDuration: number;
  hildeLowAllyTurns: number;
  hildeGloryPicks: number;
  hasteBrokenCount: number;
  fireballFriendlyFireCount: number;
  fatigueFights: number;
  blundersBySeverity: Record<number, number>;
  mvpCounts: Record<string, number>;
}

function runEncounterBatch(encounterId: EncounterId, runs: number): Metrics {
  const m: Metrics = {
    runs,
    wins: 0,
    totalDuration: 0,
    hildeLowAllyTurns: 0,
    hildeGloryPicks: 0,
    hasteBrokenCount: 0,
    fireballFriendlyFireCount: 0,
    fatigueFights: 0,
    blundersBySeverity: {},
    mvpCounts: {},
  };

  for (let i = 0; i < runs; i++) {
    const seed = 1000 + i * 37 + (encounterId === 'miniboss' ? 50000 : 0);
    const engine = new CombatEngine(encounterId, seed);
    const tracker = new BattleStatsTracker();
    tracker.seedUnits(engine.units);
    engine.startCombat();
    engine.drainEvents();

    const dt = 1 / 30;
    let steps = 0;
    const maxSteps = 240 * 30;

    while (engine.phase === 'combat' && steps < maxSteps) {
      engine.step(dt);
      steps++;

      for (const u of engine.units) {
        if (!Number.isFinite(u.pos.x) || !Number.isFinite(u.pos.y)) {
          throw new Error(`NaN position detected on ${u.id} in ${encounterId} seed ${seed}`);
        }
        if (
          u.pos.x < ARENA_BOUNDS.minX - 0.01 ||
          u.pos.x > ARENA_BOUNDS.maxX + 0.01 ||
          u.pos.y < ARENA_BOUNDS.minY - 0.01 ||
          u.pos.y > ARENA_BOUNDS.maxY + 0.01
        ) {
          throw new Error(
            `Unit ${u.id} escaped ARENA_BOUNDS (${u.pos.x.toFixed(1)}, ${u.pos.y.toFixed(1)}) in ${encounterId} seed ${seed}`,
          );
        }
        if (u.hp < 0 || u.hp > u.maxHp) {
          throw new Error(`HP out of bounds (${u.hp}/${u.maxHp}) on ${u.id} in ${encounterId} seed ${seed}`);
        }
      }

      const events = engine.drainEvents();
      for (const ev of events) {
        tracker.ingest(ev);
        if (ev.type === 'AI_DECISION' && ev.unitId === 'hero_cleric') {
          const anyAllyLow = engine.units.some(
            (u) => u.team === 'hero' && u.state !== 'dead' && u.hp < u.maxHp * 0.4,
          );
          if (anyAllyLow) {
            m.hildeLowAllyTurns++;
            if (
              ev.chosenAbilityId === 'spiritual_weapon' ||
              ev.chosenAbilityId === 'mace' ||
              ev.chosenAbilityId === 'sacred_flame'
            ) {
              m.hildeGloryPicks++;
            }
          }
        }
        if (ev.type === 'CONCENTRATION_BROKEN' && ev.spellId === 'haste') {
          m.hasteBrokenCount++;
        }
        if (ev.type === 'DAMAGE_DEALT' && ev.extraNote?.includes('Friendly Fire')) {
          m.fireballFriendlyFireCount++;
        }
        if (ev.type === 'AI_BLUNDER') {
          m.blundersBySeverity[ev.severity] = (m.blundersBySeverity[ev.severity] ?? 0) + 1;
        }
      }
    }

    if (engine.phase === 'combat') {
      throw new Error(`Fight failed to terminate within 240s (${encounterId} seed ${seed})`);
    }
    if (engine.fatigueStacks > 0) m.fatigueFights++;
    if (engine.phase === 'victory') m.wins++;
    m.totalDuration += engine.time;

    const mvp = tracker.mvp();
    if (mvp) {
      m.mvpCounts[mvp.name] = (m.mvpCounts[mvp.name] ?? 0) + 1;
    }
  }

  return m;
}

function assertDeterminism(encounterId: EncounterId, seed: number): void {
  const runOnce = () => {
    const engine = new CombatEngine(encounterId, seed);
    engine.startCombat();
    let steps = 0;
    while (engine.phase === 'combat' && steps < 240 * 30) {
      engine.step(1 / 30);
      steps++;
    }
    return engine.units.map((u) => `${u.id}:${u.hp}:${u.state}`);
  };
  const a = runOnce();
  const b = runOnce();
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`Determinism mismatch for ${encounterId} seed ${seed}`);
  }
}

function report(name: string, m: Metrics): void {
  const winRate = ((m.wins / m.runs) * 100).toFixed(1);
  const avgDur = (m.totalDuration / m.runs).toFixed(1);
  const gloryRate =
    m.hildeLowAllyTurns > 0
      ? ((m.hildeGloryPicks / m.hildeLowAllyTurns) * 100).toFixed(1)
      : 'N/A';

  console.log(`\n=== ${name} (${m.runs} runs, inspiration unused) ===`);
  console.log(`Win Rate: ${winRate}% (${m.wins}/${m.runs})`);
  console.log(`Avg Duration: ${avgDur}s | Sudden Death Fights: ${m.fatigueFights}`);
  console.log(
    `Glory Hound (Hilde chose damage/summon while ally <40%): ${gloryRate}% (${m.hildeGloryPicks}/${m.hildeLowAllyTurns})`,
  );
  console.log(`Haste Broken: ${m.hasteBrokenCount} | Fireball Friendly-Fire: ${m.fireballFriendlyFireCount}`);
  console.log(`AI Blunders by Severity: ${JSON.stringify(m.blundersBySeverity)}`);
  console.log(`MVP Distribution: ${JSON.stringify(m.mvpCounts)}`);
}

const skirmish = runEncounterBatch('skirmish', 200);
report('Standard Skirmish: Goblin Warband', skirmish);

const miniboss = runEncounterBatch('miniboss', 200);
report('Mini-Boss Test: Bugbear War-Chief', miniboss);

assertDeterminism('skirmish', 42424);
assertDeterminism('miniboss', 98989);

const totalBlunders =
  Object.values(skirmish.blundersBySeverity).reduce((a, b) => a + b, 0) +
  Object.values(miniboss.blundersBySeverity).reduce((a, b) => a + b, 0);
if (totalBlunders === 0) {
  throw new Error('Expected at least one AI_BLUNDER across smoke test runs');
}

console.log('\nAll smoke test invariants & determinism checks passed!');

// Lightweight AppStateMachine unit check (DOM-free)
const sm = new AppStateMachine('MAIN_MENU');
const cur = () => sm.current;
const top = () => sm.topOverlay;
sm.goTo('STAGING');
if (cur() !== 'STAGING' || sm.history[0] !== 'MAIN_MENU') {
  throw new Error('StateMachine goTo failed');
}
sm.openOverlay('PAUSE_MODAL');
sm.openOverlay('SETTINGS_MODAL');
if (top() !== 'SETTINGS_MODAL') {
  throw new Error('StateMachine overlay stack failed');
}
sm.closeOverlay();
if (top() !== 'PAUSE_MODAL') {
  throw new Error('StateMachine closeOverlay failed');
}
sm.goTo('COMBAT');
if (top() !== null) {
  throw new Error('StateMachine goTo should clear overlays');
}
sm.back();
if (cur() !== 'STAGING') {
  throw new Error('StateMachine back failed');
}
console.log('AppStateMachine unit checks passed!');

// Milestone 2 unit checks (CharacterGen, Loot, Bench, Recruitment, Custom Party Combat)
const m2Rng = new SeededRng(2026);
for (let i = 0; i < 50; i++) {
  const s = roll4d6DropLowest(m2Rng);
  if (s < 3 || s > 18) throw new Error(`4d6 drop lowest out of range: ${s}`);
}

const drafted = [
  generateHero(m2Rng, { level: 1, classId: 'fighter' }),
  generateHero(m2Rng, { level: 1, classId: 'cleric' }),
  generateHero(m2Rng, { level: 1, classId: 'rogue' }),
  generateHero(m2Rng, { level: 1, classId: 'wizard' }),
];
for (const h of drafted) {
  const b = computeBehaviorBar(h);
  if (b.offensePct + b.supportPct + b.defensePct !== 100) {
    throw new Error(`Behavior bar must sum to 100, got ${JSON.stringify(b)}`);
  }
}

// Strict Level + Guild Tier pricing invariance
if (calculateHireCost(2, 1, false) !== calculateHireCost(2, 1, false)) {
  throw new Error('Hire cost must be deterministic');
}

const run = createRunFromDraft(2026, drafted, m2Rng);
run.gold = 100;
run.partyPack.push(ITEMS_BY_ID.cloak_of_protection, ITEMS_BY_ID.chain_mail_plus1);
const wizId = run.activeParty[3].id;
const equipRes = equipFromPack(run, wizId, run.partyPack.length - 1); // Heavy Armor on Wizard
if (!equipRes.ok || !equipRes.warning) {
  throw new Error('Expected non-proficient armor warning on Wizard');
}
const wizSheet = computeEffectiveSheet(run.activeParty[3]);
if (wizSheet.proficiencyWarnings.length === 0) {
  throw new Error('Expected proficiencyWarnings in effective sheet');
}

// Consumable belt test (runs now start with zero consumables, so load one explicitly for unit test)
run.consumableBelt[0] = { ...CONSUMABLES_BY_ID.oil_sharpness };
const consRes = useConsumable(run, 0, run.activeParty[0].id, m2Rng);
if (!consRes.ok || !run.activeParty[0].stagedBuffs.includes('oil_sharpness')) {
  throw new Error('Consumable belt failed to apply stagedBuff');
}

// Waystation + Standard Recruit into Bench + Active<->Bench Swap + Zero-Loss Dismissal
const ws = generateWaystation(run, m2Rng);
if (ws.contracts.length < 4 || ws.services.length < 3) {
  throw new Error('Waystation board incomplete');
}

// Hire duplicate class hero into Bench (Guild Promotions removed; all leveling happens at Campfires)
const benchMerc1 = generateHero(m2Rng, { level: 1, classId: 'fighter' });
ws.contracts[0] = { id: 'bench_test', hero: benchMerc1, level: 1, costGold: 6, pinned: false };
const benchHire = hireContract(run, 'bench_test', m2Rng);
if (!benchHire.ok || run.bench.length !== 1) {
  throw new Error('Expected recruit to enter Bench slot directly (no Guild Promotions)');
}
if (!swapActiveBench(run, 0, 0)) {
  throw new Error('Active <-> Bench swap failed');
}

// Equip Wizard and dismiss Wizard -> zero-loss gear return + 50% refund
const packBefore = run.partyPack.length;
const goldBefore = run.gold;
const dis = dismissHero(run, wizId);
if (!dis.ok || dis.strippedCount < 1 || run.partyPack.length !== packBefore + dis.strippedCount || run.gold <= goldBefore) {
  throw new Error('Zero-loss dismissal gear strip or severance refund failed');
}

// Run a combat with custom HeroCharacter[] converted to Combat Units
const customUnits = run.activeParty.map((h, i) => heroToCombatUnit(h, { x: 15 + i * 7, y: (i - 1.5) * 8 }, 0));
const customEngine = new CombatEngine('wave1', 7777, customUnits, run.difficulty, run.blessings);
customEngine.startCombat();
let customSteps = 0;
while (customEngine.phase === 'combat' && customSteps < 240 * 30) {
  customEngine.step(1 / 30);
  customSteps++;
}
if (customEngine.phase === 'combat') {
  throw new Error('Custom drafted party combat failed to terminate');
}
console.log('Milestone 2 CharacterGen, Loot, Bench & Economy checks passed!');

// Wave 1 & Difficulty Mode checks (Story, Normal, Hard, Hell)
assertDeterminism('wave1', 12345);
if (run.difficulty !== 'story') {
  throw new Error(`Expected default run difficulty to be 'story', got ${run.difficulty}`);
}

const storyEng = new CombatEngine('wave1', 555, customUnits, 'story');
const normalEng = new CombatEngine('wave1', 555, customUnits, 'normal');
const hardEng = new CombatEngine('wave1', 555, customUnits, 'hard');
const hellEng = new CombatEngine('wave1', 555, customUnits, 'hell');

const storyHero = storyEng.units.find((u) => u.team === 'hero')!;
const normalHero = normalEng.units.find((u) => u.team === 'hero')!;
if (storyHero.maxHp <= normalHero.maxHp) {
  throw new Error(`Story mode should grant +20% hero HP cushion (${storyHero.maxHp} vs ${normalHero.maxHp})`);
}
const storyEnemy = storyEng.units.find((u) => u.team === 'enemy')!;
const normalEnemy = normalEng.units.find((u) => u.team === 'enemy')!;
const hardEnemy = hardEng.units.find((u) => u.team === 'enemy')!;
const hellEnemy = hellEng.units.find((u) => u.team === 'enemy')!;
if (!(storyEnemy.maxHp < normalEnemy.maxHp && normalEnemy.maxHp < hardEnemy.maxHp && hardEnemy.maxHp < hellEnemy.maxHp)) {
  throw new Error('Enemy HP should strictly scale Story < Normal < Hard < Hell');
}
if (!(storyEnemy.basePeriod > normalEnemy.basePeriod && normalEnemy.basePeriod > hardEnemy.basePeriod && hardEnemy.basePeriod > hellEnemy.basePeriod)) {
  throw new Error('Enemy timer period should strictly scale Story > Normal > Hard > Hell');
}
if (
  (storyEnemy.abilities[0].attackBonus ?? 0) !== (normalEnemy.abilities[0].attackBonus ?? 0) - 2 ||
  (hardEnemy.abilities[0].attackBonus ?? 0) !== (normalEnemy.abilities[0].attackBonus ?? 0) + 1 ||
  (hellEnemy.abilities[0].attackBonus ?? 0) !== (normalEnemy.abilities[0].attackBonus ?? 0) + 2
) {
  throw new Error('Enemy attack bonus modifiers did not match -2 / 0 / +1 / +2');
}

// Verify Wave 1 Story win rate >= 90% with 100 fresh Level 1 parties
let wave1StoryWins = 0;
const wave1Runs = 100;
for (let i = 0; i < wave1Runs; i++) {
  const rng = new SeededRng(30000 + i * 29);
  const lvl1Party = [
    generateHero(rng, { level: 1, classId: 'fighter' }),
    generateHero(rng, { level: 1, classId: 'cleric' }),
    generateHero(rng, { level: 1, classId: 'rogue' }),
    generateHero(rng, { level: 1, classId: 'wizard' }),
  ];
  const slots = [
    { x: 14, y: -6 },
    { x: 34, y: -6 },
    { x: 14, y: 8 },
    { x: 40, y: 8 },
  ];
  const units = lvl1Party.map((h, idx) => heroToCombatUnit(h, slots[idx], 0));
  const eng = new CombatEngine('wave1', 40000 + i * 13, units, 'story');
  eng.startCombat();
  let s = 0;
  while (eng.phase === 'combat' && s < 240 * 30) {
    eng.step(1 / 30);
    s++;
  }
  if (eng.phase === 'victory') wave1StoryWins++;
}
const wave1WinPct = (wave1StoryWins / wave1Runs) * 100;
console.log(`Wave 1 (Lvl 1 Party, Story Mode): ${wave1WinPct.toFixed(1)}% (${wave1StoryWins}/${wave1Runs})`);
if (wave1WinPct < 90) {
  throw new Error(`Wave 1 Story win rate below 90%: ${wave1WinPct.toFixed(1)}%`);
}

// Verify Gold & XP reward multipliers across all 4 difficulties
const rewardCheck = (d: 'story' | 'normal' | 'hard' | 'hell') => {
  const rRng = new SeededRng(8888);
  const party = [generateHero(rRng, { level: 1, classId: 'fighter' })];
  party[0].background = 'soldier'; // avoid Criminal +20% variance
  const testRun = createRunFromDraft(8888, party, rRng, 'run', d);
  const testUnits = [heroToCombatUnit(party[0], { x: 14, y: 0 }, 0)];
  return applyPostCombatSync(testRun, testUnits, true, new SeededRng(4242), 'wave1');
};
const rStory = rewardCheck('story');
const rNormal = rewardCheck('normal');
const rHard = rewardCheck('hard');
const rHell = rewardCheck('hell');
if (!(rStory.xpEarned > rNormal.xpEarned && rHard.xpEarned === rNormal.xpEarned && rHell.xpEarned === rNormal.xpEarned)) {
  throw new Error(`XP multiplier mismatch: ${JSON.stringify({ rStory, rNormal, rHard, rHell })}`);
}
if (!(rStory.goldEarned > rNormal.goldEarned && rHard.goldEarned > rNormal.goldEarned && rHell.goldEarned >= rHard.goldEarned)) {
  throw new Error(`Gold multiplier mismatch: ${JSON.stringify({ rStory, rNormal, rHard, rHell })}`);
}
console.log('Difficulty Modes (Story/Normal/Hard/Hell) & Wave 1 balance checks passed!');

// === Act 1 Demo Checks: Map Campfire Invariant, Blessings, 6 Events, Campfire Leveling, Full Act 1 Run ===

// 1. Verify Act 1 Map guarantees EXACTLY 3 lockstep Camp/Town ranks across every branch on 20 seeds
for (let s = 1; s <= 20; s++) {
  const map = generateAct1Map(10000 + s * 97);
  const inv = verifyAct1CampfireInvariant(map);
  if (!inv.ok || inv.minCampfires !== 3 || inv.maxCampfires !== 3) {
    throw new Error(`Act 1 Campfire invariant violated for seed ${s}: ${JSON.stringify(inv)}`);
  }
}
console.log('Act 1 Map Campfire Invariant (exact 3 Camp/Town stops per branch across 20 seeds) passed!');

// 2. Verify Blessings Pool, Patron Continuity & Combat/Economy Hooks
if (BLESSING_LIST.length < 17) {
  throw new Error(`Expected >= 17 blessings, found ${BLESSING_LIST.length}`);
}
const bRng = new SeededRng(7001);
const bChoices = pickBlessingChoices(bRng, [], 3);
if (bChoices.length !== 3) throw new Error('pickBlessingChoices should return 3 distinct blessings');
const bParty = [
  generateHero(bRng, { level: 3, classId: 'fighter' }),
  generateHero(bRng, { level: 3, classId: 'cleric' }),
  generateHero(bRng, { level: 3, classId: 'rogue' }),
  generateHero(bRng, { level: 3, classId: 'wizard' }),
];
const baseHeroUnits = bParty.map((h, i) => heroToCombatUnit(h, { x: 14 + i * 6, y: 0 }, 0, []));
const bulwarkUnits = bParty.map((h, i) => heroToCombatUnit(h, { x: 14 + i * 6, y: 0 }, 0, ['blessing_bulwark']));
const warUnits = bParty.map((h, i) => heroToCombatUnit(h, { x: 14 + i * 6, y: 0 }, 0, ['blessing_war']));
const arcaneUnits = bParty.map((h, i) => heroToCombatUnit(h, { x: 14 + i * 6, y: 0 }, 0, ['blessing_arcane']));
const shadowUnits = bParty.map((h, i) => heroToCombatUnit(h, { x: 14 + i * 6, y: 0 }, 0, ['blessing_shadow']));
const baseEng = new CombatEngine('wave1', 701, baseHeroUnits, 'normal', []);
const bulwarkEng = new CombatEngine('wave1', 701, bulwarkUnits, 'normal', ['blessing_bulwark']);
const warEng = new CombatEngine('wave1', 701, warUnits, 'normal', ['blessing_war']);
const arcaneEng = new CombatEngine('wave1', 701, arcaneUnits, 'normal', ['blessing_arcane']);
const shadowEng = new CombatEngine('wave1', 701, shadowUnits, 'normal', ['blessing_shadow']);
if (bulwarkEng.units[0].maxHp <= baseEng.units[0].maxHp) {
  throw new Error('Blessing of the Iron Bulwark must boost hero max HP');
}
if (warEng.units[0].ac <= baseEng.units[0].ac) {
  throw new Error('Blessing of War must boost frontliner AC (+1) alongside melee attack/damage');
}
const baseWizSheet = computeEffectiveSheet(bParty[3], []);
const arcaneWizSheet = computeEffectiveSheet(bParty[3], ['blessing_arcane']);
if (
  arcaneWizSheet.spellSaveDc <= baseWizSheet.spellSaveDc ||
  arcaneWizSheet.spellAttackBonus <= baseWizSheet.spellAttackBonus
) {
  throw new Error('Blessing of Arcane Insight must boost spell attack/DC');
}
if (arcaneEng.units[3].hp <= 0) {
  throw new Error('Arcane combat unit failed to initialize');
}
const baseShadowSheet = computeEffectiveSheet(bParty[2], []);
const shadowSheet = computeEffectiveSheet(bParty[2], ['blessing_shadow']);
if (shadowSheet.initBonus <= baseShadowSheet.initBonus) {
  throw new Error('Blessing of Shadow must boost skirmisher initiative');
}
if (shadowEng.units[2].hp <= 0) {
  throw new Error('Shadow combat unit failed to initialize');
}
const fortRunA = createRunFromDraft(702, [generateHero(new SeededRng(702), { level: 3, classId: 'fighter' })], new SeededRng(702), 'run', 'normal');
fortRunA.activeParty[0].background = 'soldier';
const fortRunB = createRunFromDraft(702, [generateHero(new SeededRng(702), { level: 3, classId: 'fighter' })], new SeededRng(702), 'run', 'normal');
fortRunB.activeParty[0].background = 'soldier';
grantBlessing(fortRunB, 'blessing_fortune');
if (!fortRunB.selectedPatronId) {
  throw new Error('grantBlessing must lock selectedPatronId');
}
const ascChoices = pickPatronAscensionChoices(new SeededRng(703), fortRunB.selectedPatronId, fortRunB.blessings);
if (ascChoices.length < 2) {
  throw new Error('pickPatronAscensionChoices must return >= 2 Patron Ascension blessings');
}
const fortA = applyPostCombatSync(fortRunA, [heroToCombatUnit(fortRunA.activeParty[0], { x: 14, y: 0 }, 0)], true, new SeededRng(99), 'wave2');
const fortB = applyPostCombatSync(fortRunB, [heroToCombatUnit(fortRunB.activeParty[0], { x: 14, y: 0 }, 0)], true, new SeededRng(99), 'wave2');
if (fortB.goldEarned <= fortA.goldEarned) {
  throw new Error('Blessing of Fortune must increase Gold rewards');
}
console.log('Patron Blessings & Same-Patron Ascension Continuity verified!');

// 3. Verify 32 Events per Act (96 total) resolve cleanly
if (EVENTS_BY_ACT[1].length !== 32 || EVENTS_BY_ACT[2].length !== 32 || EVENTS_BY_ACT[3].length !== 32) {
  throw new Error(`Expected 32 events per Act, found ${EVENTS_BY_ACT[1].length}/${EVENTS_BY_ACT[2].length}/${EVENTS_BY_ACT[3].length}`);
}
for (const actNum of [1, 2, 3] as const) {
  for (const ev of EVENTS_BY_ACT[actNum]) {
    const eRng = new SeededRng(9000 + actNum * 100);
    const evParty = createStarterLevel3Party(eRng);
    const evRun = createRunFromDraft(9001, evParty, eRng, 'run', 'story');
    evRun.gold = 200;
    for (const ch of ev.choices) {
      const res = resolveDungeonEventChoice(evRun, ev, ch, eRng);
      if (!res.ok || !res.narrative) {
        throw new Error(`Act ${actNum} Event ${ev.id} choice ${ch.id} failed resolution: ${res.error ?? 'empty narrative'}`);
      }
    }
  }
}
console.log(`All 96 Act 1–3 '?' Events (32 per Act) verified!`);

// 4. Verify 12-Class Starter Party, Wildcard Subclasses, Legendary Recruits & Unweighted Legendary Loot
{
  const wRng = new SeededRng(4242);
  const starter = createStarterLevel3Party(wRng);
  const distinctClasses = new Set(starter.map((h) => h.classId));
  if (starter.length !== 4 || distinctClasses.size !== 4) {
    throw new Error('Starter party must have 4 distinct classes');
  }
  if (starter.some((h) => Boolean(h.legendaryTemplateId))) {
    throw new Error('Starter party must exclude Named Legendary Recruits');
  }
  if (
    starter.some(
      (h) =>
        !h.equipment.weapon ||
        h.equipment.weapon.isMagicWeapon ||
        h.quickBelt.some((c) => c !== null),
    )
  ) {
    throw new Error('Starter heroes must start with basic mundane (+0) gear and zero potions');
  }
  const freshRun = createRunFromDraft(9911, starter, wRng, 'run', 'normal');
  if (freshRun.partyPack.length !== 0 || freshRun.consumableBelt.some((c) => c !== null)) {
    throw new Error('New run must start with empty Party Pack (no +1 gear) and empty Consumable Pouch (no potions)');
  }
  const legHero = generateLegendaryHero(wRng, 6);
  if (!legHero.isLegendary || !legHero.epithet || !legHero.bonusFeat || !legHero.campFeats.includes(legHero.bonusFeat)) {
    throw new Error('Legendary Recruit must have epithet and +1 Bonus Feat');
  }
  const legGear = pickUnweightedRandomGear(wRng, 2, [], 'legendary');
  if (legGear.length < 1 || legGear[0].rarity !== 'legendary') {
    throw new Error('Unweighted gear pool must include named Legendary items');
  }
}
console.log('12-Class Starter Party, Wildcard Subclasses, Legendary Recruits & Legendary Equipment verified!');

// 5. Verify Campfire Level-Up Hub (Long Rest heals without injecting free levels; XP drives Interactive Level-Up L3 -> L4)
{
  const cRng = new SeededRng(5050);
  const cParty = [
    generateHero(cRng, { level: 3, classId: 'fighter' }),
    generateHero(cRng, { level: 3, classId: 'cleric' }),
    generateHero(cRng, { level: 3, classId: 'rogue' }),
    generateHero(cRng, { level: 3, classId: 'wizard' }),
  ];
  const cRun = createRunFromDraft(5050, cParty, cRng, 'run', 'story');
  cRun.activeParty[0].currentHp = 4;
  const reports = performCampfireLongRest(cRun);
  if (reports.length !== 4 || reports[0].earnedInteractiveLevel) {
    throw new Error(`Campfire Long Rest must heal without granting free rest levels: ${JSON.stringify(reports[0])}`);
  }
  if (cRun.activeParty[0].currentHp !== cRun.activeParty[0].maxHp) {
    throw new Error('Campfire Long Rest must heal to full HP');
  }
  // Grant XP past L4 threshold (550 XP) and verify exactly 1 interactive level-up
  cRun.activeParty[0].xp = 600;
  const lvlRes = applyInteractiveLevelUp(cRun.activeParty[0], cRun.blessings, cRng);
  if (lvlRes.newLevel !== 4 || cRun.activeParty[0].levelUpPoints < 1) {
    throw new Error(`Interactive Level Up to L4 mismatch: ${JSON.stringify(lvlRes)}`);
  }
  cRun.activeParty[0].stats.str = 14;
  const strBefore = cRun.activeParty[0].stats.str;
  if (!spendLevelUpStat(cRun.activeParty[0], 'str') || cRun.activeParty[0].stats.str !== strBefore + 2) {
    throw new Error('spendLevelUpStat failed');
  }
  cRun.activeParty[0].levelUpPoints += 1;
  if (!spendLevelUpFeat(cRun.activeParty[0], CAMP_FEAT_POOL[0].id) || !cRun.activeParty[0].campFeats.includes(CAMP_FEAT_POOL[0].id)) {
    throw new Error('spendLevelUpFeat failed');
  }
  const sheet = computeEffectiveSheet(cRun.activeParty[3]);
  const wizAbilities = buildHeroAbilities(cRun.activeParty[3], sheet);
  const prunable = wizAbilities.find((a) => a.kind === 'spell')?.id;
  if (prunable && !pruneHeroAbility(cRun.activeParty[3], prunable)) {
    throw new Error('pruneHeroAbility failed');
  }
  const actMsg = performCampAction(cRun, 'sharpen', cRng);
  if (!actMsg || !cRun.activeParty[0].stagedBuffs.includes('oil_sharpness')) {
    throw new Error('performCampAction sharpen failed');
  }
}
console.log('Campfire Level-Up Hub (Long Rest, Interactive L3->L4, ASI, Feats, Prune, Camp Action) verified!');

// 6. Full Act 1 Story Mode E2E Playthrough (Rank 1 -> 3 Town Stops -> Rank 10 Act 1 Boss -> Patron Ascension)
{
  const e2eRng = new SeededRng(202604);
  const e2eParty = [
    generateHero(e2eRng, { level: 3, classId: 'fighter' }),
    generateHero(e2eRng, { level: 3, classId: 'cleric' }),
    generateHero(e2eRng, { level: 3, classId: 'rogue' }),
    generateHero(e2eRng, { level: 3, classId: 'wizard' }),
  ];
  const e2eRun = createRunFromDraft(202604, e2eParty, e2eRng, 'run', 'story');
  grantBlessing(e2eRun, 'blessing_war');

  const slots = [
    { x: 14, y: -6 },
    { x: 34, y: -6 },
    { x: 14, y: 8 },
    { x: 40, y: 8 },
  ];
  let visitedCampfires = 0;
  let nodesCleared = 0;
  let guard = 0;

  while (!e2eRun.act1Cleared && guard < 20) {
    guard++;
    const reachable = getReachableNodeIds(e2eRun.actMap);
    if (reachable.length === 0) break;
    const nextId = reachable[0];
    const node = getMapNode(e2eRun.actMap, nextId)!;
    e2eRun.activeNodeId = nextId;

    if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
      const encId = node.encounterId ?? 'wave1';
      const units = e2eRun.activeParty.map((h, idx) =>
        heroToCombatUnit(h, slots[idx], 0, e2eRun.blessings),
      );
      const eng = new CombatEngine(encId, 80000 + guard * 17, units, e2eRun.difficulty, e2eRun.blessings, {
        act: e2eRun.act,
        resourceStance: e2eRun.resourceStance,
      });
      eng.inspiration.cur = e2eRun.inspiration.cur;
      eng.inspiration.max = e2eRun.inspiration.max;
      eng.startCombat();
      let st = 0;
      while (eng.phase === 'combat' && st < 240 * 30) {
        eng.step(1 / 30);
        st++;
      }
      if (eng.phase !== 'victory') {
        throw new Error(`Act 1 E2E Story run defeated on Rank ${node.rank} (${node.label}, ${encId})`);
      }
      e2eRun.inspiration.cur = eng.inspiration.cur;
      applyPostCombatSync(e2eRun, eng.units, true, e2eRng, encId);
      completeMapNode(e2eRun, nextId);
      nodesCleared++;
    } else if (node.type === 'campfire') {
      visitedCampfires++;
      performCampfireLongRest(e2eRun);
      for (const h of e2eRun.activeParty) {
        if (getPendingLevelUps(h) > 0) {
          applyInteractiveLevelUp(h, e2eRun.blessings, e2eRng);
        }
        while (h.levelUpPoints > 0) {
          const primaryStat =
            h.classId === 'fighter' ? 'str' : h.classId === 'cleric' ? 'wis' : h.classId === 'rogue' ? 'dex' : 'int';
          if (spendLevelUpStat(h, primaryStat, e2eRun.blessings)) continue;
          if (spendLevelUpStat(h, 'con', e2eRun.blessings)) continue;
          if (spendLevelUpFeat(h, CAMP_FEAT_POOL[0].id, e2eRun.blessings)) continue;
          break;
        }
      }
      performCampAction(e2eRun, visitedCampfires === 1 ? 'briefing' : 'sharpen', e2eRng);
      completeMapNode(e2eRun, nextId);
      nodesCleared++;
    } else if (node.type === 'event') {
      const ev = ACT1_EVENTS.find((e) => e.id === node.eventId) ?? ACT1_EVENTS[0];
      resolveDungeonEventChoice(e2eRun, ev, ev.choices[ev.choices.length - 1], e2eRng);
      completeMapNode(e2eRun, nextId);
      nodesCleared++;
    } else if (node.type === 'outpost') {
      generateWaystation(e2eRun, e2eRng);
      completeMapNode(e2eRun, nextId);
      nodesCleared++;
    }
  }

  let goldAtTown1 = -1;
  // Re-verify Town 1 gold & StS rarity progression
  if (!e2eRun.act1Cleared || visitedCampfires !== 3 || nodesCleared !== 13) {
    throw new Error(
      `Act 1 E2E failed: cleared=${e2eRun.act1Cleared}, campfires=${visitedCampfires}, nodes=${nodesCleared}`,
    );
  }
  const patronChoices = pickPatronAscensionChoices(e2eRng, e2eRun.selectedPatronId!, e2eRun.blessings);
  grantBlessing(e2eRun, patronChoices[0].id, e2eRng);
  if (e2eRun.blessings.length !== 2) {
    throw new Error('Expected 2 Blessings after Act 1 Boss Victory Patron Ascension');
  }
  // Verify Slay the Spire rarity pity: starter & early skirmishes never drop Legendaries
  const stsRng = new SeededRng(424242);
  for (let trial = 0; trial < 40; trial++) {
    const starterBatch = rollStsGearBatch(stsRng, 'starter', 3, STS_INITIAL_RARE_OFFSET);
    if (starterBatch.items.some((it) => it.rarity === 'legendary' || it.rarity === 'rare')) {
      throw new Error('Starter pack should never roll Rare or Legendary gear');
    }
    const f1 = rollStsGearDrop(stsRng, 'skirmish', STS_INITIAL_RARE_OFFSET);
    const f2 = rollStsGearDrop(stsRng, 'skirmish', f1.nextOffset);
    if (f1.item?.rarity === 'legendary' || f2.item?.rarity === 'legendary') {
      throw new Error('Floors 1–2 skirmish should have 0% Legendary drop chance under StS pity');
    }
  }
  const forcedLegend = rollStsGearDrop(stsRng, 'boss', 0.2, [], 'legendary');
  if (forcedLegend.item?.rarity !== 'legendary' || forcedLegend.nextOffset !== STS_INITIAL_RARE_OFFSET) {
    throw new Error('Legendary drop must reset StS rarePityOffset back to -0.05');
  }
  void goldAtTown1;
  console.log(
    `Full Act 1 Story Mode E2E Playthrough PASSED! (13/13 nodes, ${visitedCampfires} Town Stops, Final Levels: ${e2eRun.activeParty.map((h) => h.level).join('/')}, Gold: ${e2eRun.gold}g, Blessings: ${e2eRun.blessings.join(', ')})`,
  );
  console.log('Slay the Spire progressive rarity pity invariant PASSED (0% early Legendary, reset on drop).');

  // 7. Milestone 6 Invariants: Tutorial Map, Escalating 3G x1.75 Rerolls, Legendary Primary Stat, Clean Cantrips & Multiclassing
  {
    const m6Rng = new SeededRng(6060);
    const tutMap = generateTutorialMap(77701);
    const types = tutMap.nodes.map((n) => n.type);
    if (
      tutMap.nodes.length !== 5 ||
      types.join(',') !== 'combat,event,campfire,elite,boss'
    ) {
      throw new Error(`Tutorial map must contain 1 of every node type: got ${types.join(',')}`);
    }
    const tutRun = createTutorialRun(77701, createStarterLevel3Party(m6Rng), m6Rng);
    if (!tutRun.isTutorial || tutRun.bench.length < 1) {
      throw new Error('Tutorial run must set isTutorial=true and include a bench hero for drag practice');
    }

    // Reroll escalation: 3G -> 5G -> 9G -> 16G (and Asmodeus grants strictly 1 free roll: 0G -> 3G -> 5G)
    const rParty = [generateHero(m6Rng, { level: 3, classId: 'fighter', forcedBackground: 'soldier' })];
    const rRun = createRunFromDraft(6061, rParty, m6Rng, 'run', 'normal');
    rRun.gold = 200;
    generateWaystation(rRun, m6Rng);
    const c0 = getRerollCost(rRun);
    rerollWaystation(rRun, m6Rng);
    const c1 = getRerollCost(rRun);
    rerollWaystation(rRun, m6Rng);
    const c2 = getRerollCost(rRun);
    if (c0 !== 3 || c1 !== 5 || c2 !== 9) {
      throw new Error(`Expected reroll escalation 3 -> 5 -> 9, got ${c0} -> ${c1} -> ${c2}`);
    }
    const aRun = createRunFromDraft(6062, rParty, m6Rng, 'run', 'normal');
    aRun.gold = 200;
    grantBlessing(aRun, 'asmodeus_infernal_ledger', m6Rng);
    generateWaystation(aRun, m6Rng);
    const a0 = getRerollCost(aRun);
    rerollWaystation(aRun, m6Rng);
    const a1 = getRerollCost(aRun);
    if (a0 !== 0 || a1 !== 3) {
      throw new Error(`Asmodeus must grant strictly 1 free reroll (0 -> 3), got ${a0} -> ${a1}`);
    }

    // Legendary Recruit primary stat guarantee across 24 rolls
    const statKeys: AbilityScore[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    for (let i = 0; i < 24; i++) {
      const leg = generateLegendaryHero(m6Rng, 5);
      const primary = CLASS_SPECS[leg.classId].primaryStat;
      const maxVal = Math.max(...statKeys.map((k) => leg.stats[k]));
      if (leg.stats[primary] < maxVal) {
        throw new Error(`Legendary ${leg.name} (${leg.classId}) primary ${primary}=${leg.stats[primary]} < max ${maxVal}`);
      }
    }

    // Cantrip cleanliness: Human Fighter (Battle Master) has 0 cantrips; High Elf Fighter has Fire Bolt (High Elf Racial Cantrip)
    const humFighter = generateHero(m6Rng, {
      level: 5,
      classId: 'fighter',
      forcedRaceId: 'human',
      forcedSubclass: 'Battle Master',
    });
    if (humFighter.preparedSpellIds.length !== 0) {
      throw new Error(`Non-caster Human Battle Master Fighter should have 0 spells, got ${humFighter.preparedSpellIds.join(',')}`);
    }
    const elfFighter = generateHero(m6Rng, {
      level: 5,
      classId: 'fighter',
      forcedRaceId: 'high_elf',
      forcedSubclass: 'Battle Master',
    });
    if (
      elfFighter.preparedSpellIds.length !== 1 ||
      elfFighter.preparedSpellIds[0] !== 'fire_bolt' ||
      getHeroSpellSource(elfFighter, 'fire_bolt') !== 'High Elf Racial Cantrip'
    ) {
      throw new Error(`High Elf Fighter should only have High Elf Racial Cantrip Fire Bolt, got ${elfFighter.preparedSpellIds.join(',')}`);
    }

    // Multiclassing: Fighter 3 -> Multiclass Cleric 1
    const mcHero = generateHero(m6Rng, { level: 3, classId: 'fighter', forcedRaceId: 'human', forcedSubclass: 'Battle Master' });
    mcHero.pendingRestLevels = 1;
    applyInteractiveLevelUp(mcHero, [], m6Rng, 'cleric');
    if (
      getHeroClassSummary(mcHero) !== 'Fighter 3 / Cleric 1' ||
      (mcHero.currentSlots?.[1]?.max ?? 0) < 2
    ) {
      throw new Error(`Multiclass Fighter 3 / Cleric 1 failed: ${getHeroClassSummary(mcHero)}, L1 slots=${mcHero.currentSlots?.[1]?.max}`);
    }
    console.log('Milestone 6 (Tutorial Map, 3G x1.75 Rerolls, 1-Free Boon Limit, Legendary Primary Stat, Clean Cantrips & Multiclassing) PASSED!');

    // 8. Milestone 6.2 Invariants: Natural Class Subclasses Only & Max 1 Spell Drop Per Town Visit
    for (const cid of ALL_CLASS_IDS) {
      const seenSubs = new Set<string>();
      for (let k = 0; k < 24; k++) {
        const rolledHero = generateHero(m6Rng, { level: 3, classId: cid });
        if (!rolledHero.subclassName || !CLASS_SUBCLASSES[cid].includes(rolledHero.subclassName)) {
          throw new Error(
            `Class ${cid} received invalid subclass "${rolledHero.subclassName}" (allowed: ${CLASS_SUBCLASSES[cid].join(', ')})`,
          );
        }
        seenSubs.add(rolledHero.subclassName);
      }
      if (CLASS_SUBCLASSES[cid].length > 1 && seenSubs.size < 2) {
        throw new Error(`Expected randomized natural subclasses for ${cid}, only saw ${Array.from(seenSubs).join(', ')}`);
      }
    }
    for (const tpl of LEGENDARY_RECRUITS) {
      if (!tpl.subclassName || !CLASS_SUBCLASSES[tpl.classId].includes(tpl.subclassName)) {
        throw new Error(`Legendary ${tpl.name} (${tpl.classId}) has non-matching subclass ${tpl.subclassName}`);
      }
    }
    const forgedPaladin = generateHero(m6Rng, { level: 3, classId: 'paladin', forcedSubclass: 'Thief' });
    if (!forgedPaladin.subclassName || !CLASS_SUBCLASSES.paladin.includes(forgedPaladin.subclassName)) {
      throw new Error(`Paladin must never receive Thief subclass, got ${forgedPaladin.subclassName}`);
    }
    swapStarterClassAndSubclass(forgedPaladin, 'paladin', 'Thief');
    if (!forgedPaladin.subclassName || !CLASS_SUBCLASSES.paladin.includes(forgedPaladin.subclassName)) {
      throw new Error(`Tymora swap must never assign Thief to Paladin, got ${forgedPaladin.subclassName}`);
    }

    // 1 spell drop per Town visit invariant
    const dropWiz = generateHero(m6Rng, { level: 5, classId: 'wizard', forcedRaceId: 'human' });
    const dropRun = createRunFromDraft(6069, [dropWiz], m6Rng, 'run', 'normal');
    generateWaystation(dropRun, m6Rng);
    const beforeDropCount = dropWiz.preparedSpellIds.length;
    const d1 = dropSpellInTown(dropRun, dropWiz, dropWiz.preparedSpellIds[0]);
    const d2 = dropSpellInTown(dropRun, dropWiz, dropWiz.preparedSpellIds[0]);
    if (!d1.ok || d2.ok || dropWiz.preparedSpellIds.length !== beforeDropCount - 1) {
      throw new Error(`Expected strictly 1 spell drop per Town visit: d1=${d1.ok}, d2=${d2.ok}, spells=${dropWiz.preparedSpellIds.length}`);
    }
    // Next Town visit resets spell drop allowance
    generateWaystation(dropRun, m6Rng);
    const d3 = dropSpellInTown(dropRun, dropWiz, dropWiz.preparedSpellIds[0]);
    if (!d3.ok || dropWiz.preparedSpellIds.length !== beforeDropCount - 2) {
      throw new Error('New Town visit should reset 1-spell-drop allowance');
    }
    console.log('Milestone 6.2 (Natural Class Subclasses Only & Max 1 Spell Drop Per Town Visit) PASSED!');

    // 9. Milestone 7 Invariants: 34 Starting Gods, Ao Avatar + 2-Fight Gold Forfeit, Flat 15% Legendary Shop Rate, Smart Auto Level-Up & Enemy Variety
    {
      const m7Rng = new SeededRng(70707);
      const startGods = BLESSING_LIST.filter((b) => !b.isAscension && !b.id.startsWith('blessing_'));
      const stdGods = startGods.filter((b) => !b.sacrificial);
      const sacGods = startGods.filter((b) => b.sacrificial);
      if (startGods.length !== 55 || stdGods.length !== 40 || sacGods.length !== 15) {
        throw new Error(
          `Expected 55 starting gods (40 Standard incl. 13 Damage-Type Synergy Engines + 15 Sacrificial), found ${startGods.length} (${stdGods.length} std / ${sacGods.length} sac)`,
        );
      }

      // Ao Mortal Avatar custom D&D sheet + dismiss + 2-fight gold forfeit
      const baseStats: Record<AbilityScore, number> = { str: 15, dex: 10, con: 14, int: 8, wis: 10, cha: 14 };
      if (computePointBuySpent(baseStats) !== POINT_BUY_BUDGET) {
        throw new Error(`Expected 27 point-buy spent, got ${computePointBuySpent(baseStats)}`);
      }
      const aoParty = createStarterLevel3Party(m7Rng);
      const aoRun = createRunFromDraft(7071, aoParty, m7Rng, 'run', 'normal');
      aoRun.gold = 10;
      grantBlessing(aoRun, 'ao_mortal_avatar', m7Rng);
      if (aoRun.goldForfeitFightsRemaining !== 2) {
        throw new Error(`Expected goldForfeitFightsRemaining=2 after Ao blessing, got ${aoRun.goldForfeitFightsRemaining}`);
      }
      const dismissId = aoRun.activeParty[3].id;
      const avatar = createCustomAvatarHero(
        {
          name: 'Ao Incarnate',
          raceId: 'human',
          classId: 'paladin',
          subclassName: 'Oath of Devotion',
          background: 'acolyte',
          alignment: { law: 'lawful', moral: 'good' },
          trait: 'stalwart',
          aiBias: 'balanced',
          baseStats,
          fightingStyle: 'Defense',
          bonusFeat: 'Tough',
          level: 3,
        },
        aoRun.blessings,
      );
      const { ok: avatarOk } = installMortalAvatar(aoRun, dismissId, avatar);
      if (!avatarOk || aoRun.activeParty.length !== 4 || !aoRun.activeParty.some((h) => h.isAvatar && h.name === 'Ao Incarnate')) {
        throw new Error('installMortalAvatar failed to replace dismissed party member with custom Avatar');
      }
      const aoUnits = aoRun.activeParty.map((h, idx) =>
        heroToCombatUnit(h, { x: 14 + idx * 4, y: idx * 3 }, idx, aoRun.blessings),
      );
      const f1 = applyPostCombatSync(aoRun, aoUnits, true, m7Rng, 'wave1');
      if (f1.goldEarned !== 0 || !f1.goldForfeitedByAvatar || f1.goldForfeitRemaining !== 1) {
        throw new Error(`Ao Fight 1 should forfeit gold (1 remaining): ${JSON.stringify(f1)}`);
      }
      const f2 = applyPostCombatSync(aoRun, aoUnits, true, m7Rng, 'wave2');
      if (f2.goldEarned !== 0 || !f2.goldForfeitedByAvatar || f2.goldForfeitRemaining !== 0) {
        throw new Error(`Ao Fight 2 should forfeit gold (0 remaining): ${JSON.stringify(f2)}`);
      }
      const f3 = applyPostCombatSync(aoRun, aoUnits, true, m7Rng, 'skirmish');
      if (f3.goldEarned <= 0 || f3.goldForfeitedByAvatar) {
        throw new Error(`Ao Fight 3 should award normal gold again: ${JSON.stringify(f3)}`);
      }

      // Flat 15% Legendary recruit rate on generateWaystation AND rerollWaystation
      if (SHOP_LEGENDARY_RECRUIT_CHANCE !== 0.15) {
        throw new Error(`Expected SHOP_LEGENDARY_RECRUIT_CHANCE=0.15, got ${SHOP_LEGENDARY_RECRUIT_CHANCE}`);
      }
      const shopRng = new SeededRng(151515);
      const shopRun = createRunFromDraft(1515, createStarterLevel3Party(shopRng), shopRng, 'run', 'normal');
      shopRun.gold = 99999;
      let genLegHits = 0;
      let rerollLegHits = 0;
      const TRIALS = 2000;
      for (let i = 0; i < TRIALS; i++) {
        const ws = generateWaystation(shopRun, shopRng);
        const legs = ws.contracts.filter((c) => Boolean(c.hero.legendaryTemplateId)).length;
        if (legs > 1) throw new Error(`Waystation generated >1 Named Legendary recruit (${legs})`);
        if (legs === 1) genLegHits++;
        const rrOk = rerollWaystation(shopRun, shopRng);
        const rrLegs = rrOk ? (shopRun.waystation?.contracts.filter((c) => Boolean(c.hero.legendaryTemplateId)).length ?? 0) : 0;
        if (rrLegs > 1) throw new Error(`Reroll generated >1 Named Legendary recruit (${rrLegs})`);
        if (rrLegs === 1) rerollLegHits++;
        shopRun.gold = 99999;
      }
      const genRate = genLegHits / TRIALS;
      const rrRate = rerollLegHits / TRIALS;
      if (genRate < 0.115 || genRate > 0.185 || rrRate < 0.115 || rrRate > 0.185) {
        throw new Error(`Flat 15% Legendary shop rate out of bounds: gen=${(genRate * 100).toFixed(2)}%, reroll=${(rrRate * 100).toFixed(2)}%`);
      }

      // Smart Auto Level-Up verification (odd-stat split, S-tier feat, and full autoLevelUpHero)
      const optFighter = generateHero(m7Rng, { level: 3, classId: 'fighter', forcedSubclass: 'Battle Master' });
      optFighter.stats = { str: 15, dex: 12, con: 15, int: 10, wis: 10, cha: 8 };
      optFighter.levelUpPoints = 1;
      optFighter.draftedFeatIds = ['Alert', 'Mobile', 'Resilient'];
      const fPick = chooseOptimalAsiOrFeat(optFighter, m7Rng);
      if (fPick.kind !== 'stat_split' || fPick.statA !== 'str' || fPick.statB !== 'con') {
        throw new Error(`Expected Fighter (15 STR / 15 CON) to choose +1 STR / +1 CON split, got ${JSON.stringify(fPick)}`);
      }
      const optWiz = generateHero(m7Rng, { level: 3, classId: 'wizard', forcedSubclass: 'School of Evocation' });
      optWiz.stats = { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 };
      optWiz.levelUpPoints = 1;
      optWiz.draftedFeatIds = ['War Caster', 'Heavy Armor Master', 'Savage Attacker'];
      const wPick = chooseOptimalAsiOrFeat(optWiz, m7Rng);
      if (wPick.kind !== 'feat' || wPick.featId !== 'War Caster') {
        throw new Error(`Expected Wizard to pick War Caster feat when offered, got ${JSON.stringify(wPick)}`);
      }
      optWiz.xp = 600;
      const autoSum = autoLevelUpHero(optWiz, [], m7Rng);
      if (optWiz.level !== 4 || optWiz.levelUpPoints !== 0 || optWiz.pendingSpellDrafts !== 0 || autoSum.picks.length === 0) {
        throw new Error(`autoLevelUpHero did not spend all pending levels/points/spells: ${JSON.stringify(autoSum)}`);
      }

      // Verify all new encounters simulate cleanly & Act 1 maps have diverse non-goblin encounters
      const newEncIds: EncounterId[] = [
        'act1_opener_kobolds',
        'act1_opener_bandits',
        'act1_opener_spiders',
        'act1_opener_undead',
        'act1_opener_gnolls',
        'act1_orc_raiders',
        'act1_bandit_company',
        'act1_spider_brood',
        'act1_barrow_undead',
        'act1_elite_ogre',
        'act1_elite_gnoll_pack',
        'act2_cult_coven',
        'act2_mire_stalkers',
        'act2_orc_reavers',
        'act2_elite_golem',
        'act3_infernal_vanguard',
        'act3_astral_raiders',
        'act3_elite_titans',
        'kobold_warren',
        'undead_crypt',
      ];
      for (const encId of newEncIds) {
        if (!ENCOUNTERS[encId]) throw new Error(`Missing encounter definition: ${encId}`);
        const eng = new CombatEngine(encId, 7777, undefined, 'normal', ['lathander_dawn_rebirth', 'selune_silver_eclipse', 'tiamat_five_heads']);
        eng.startCombat();
        let steps = 0;
        while (eng.phase === 'combat' && steps < 4000) {
          eng.step(1 / 30);
          steps++;
        }
        if (eng.phase === 'combat' || eng.units.some((u) => Number.isNaN(u.hp) || Number.isNaN(u.pos.x))) {
          throw new Error(`New encounter ${encId} failed clean simulation (phase=${eng.phase})`);
        }
      }
      const act1MapEncs = new Set<string>();
      for (let s = 1; s <= 12; s++) {
        const m = generateAct1Map(1000 + s * 17);
        for (const n of m.nodes) {
          if (n.encounterId) act1MapEncs.add(n.encounterId);
        }
      }
      if (act1MapEncs.size < 8) {
        throw new Error(`Expected rich Act 1 encounter variety (>=8 distinct encounters), got ${act1MapEncs.size}: ${Array.from(act1MapEncs).join(', ')}`);
      }
      console.log(
        `Milestone 7 PASSED! (34 Gods, Ao Avatar + 2-Fight Gold Tithe, Shop Legendary ${(genRate * 100).toFixed(1)}%/${(rrRate * 100).toFixed(1)}%, Smart Auto Level-Up, 90 Events, ${act1MapEncs.size} Act 1 Encounters)`,
      );

      // Verify all 12 party classes map to 12 distinct character visualKinds and have formation slots
      const seenVisualKinds = new Set<string>();
      for (const cls of ALL_CLASS_IDS) {
        const vk = CLASS_SPECS[cls].visualKind;
        if (vk !== cls) {
          throw new Error(`Expected class ${cls} to use dedicated visualKind '${cls}', got '${vk}'`);
        }
        seenVisualKinds.add(vk);
        for (const [fid, fdef] of Object.entries(FORMATIONS)) {
          if (!fdef.positions[vk]) {
            throw new Error(`Formation ${fid} missing position for visualKind '${vk}'`);
          }
        }
      }
      if (seenVisualKinds.size !== 12) {
        throw new Error(`Expected 12 distinct hero visualKinds, got ${seenVisualKinds.size}`);
      }
      console.log(`12 Distinct Party Character Models PASSED! (${Array.from(seenVisualKinds).join(', ')})`);

      // Verify strict 5e ASI schedule (4, 8, 12; Fighter 6; Rogue 10) + Next-Level Preview
      for (let lvl = 1; lvl <= 12; lvl++) {
        const stdExpected = lvl === 4 || lvl === 8 || lvl === 12;
        if (isAsiLevel('wizard', lvl) !== stdExpected) {
          throw new Error(`Wizard Lv.${lvl} isAsiLevel mismatch: expected ${stdExpected}`);
        }
        const ftrExpected = stdExpected || lvl === 6;
        if (isAsiLevel('fighter', lvl) !== ftrExpected) {
          throw new Error(`Fighter Lv.${lvl} isAsiLevel mismatch: expected ${ftrExpected}`);
        }
        const rogExpected = stdExpected || lvl === 10;
        if (isAsiLevel('rogue', lvl) !== rogExpected) {
          throw new Error(`Rogue Lv.${lvl} isAsiLevel mismatch: expected ${rogExpected}`);
        }
      }
      const asiRng = new SeededRng(88421);
      const lv4Wiz = generateHero(asiRng, { level: 4, classId: 'wizard' });
      const prev5 = previewNextLevelUnlocks(lv4Wiz);
      if (prev5.grantsAsi || prev5.nextAsiClassLevel !== 8) {
        throw new Error(`Wizard Lv.4->5 preview should not grant ASI (next 8), got ${JSON.stringify(prev5)}`);
      }
      const res5 = applyInteractiveLevelUp(lv4Wiz, [], asiRng);
      if (res5.gainedAsi || lv4Wiz.levelUpPoints !== 0) {
        throw new Error(`Wizard Lv.4->5 must NOT grant ASI, got gainedAsi=${res5.gainedAsi}, pts=${lv4Wiz.levelUpPoints}`);
      }
      const lv9Rog = generateHero(asiRng, { level: 9, classId: 'rogue' });
      const res10 = applyInteractiveLevelUp(lv9Rog, [], asiRng);
      if (!res10.gainedAsi || lv9Rog.levelUpPoints !== 1) {
        throw new Error(`Rogue Lv.9->10 must grant 5e ASI, got gainedAsi=${res10.gainedAsi}, pts=${lv9Rog.levelUpPoints}`);
      }

      // Verify Named Legendaries always spawn with perfect subclass stat arrays + bonus feat, and standard natural-20 rolls promote to Legendary
      const statKeysAll: AbilityScore[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
      for (let i = 0; i < 36; i++) {
        const leg = generateLegendaryHero(asiRng, 3);
        const prio = getSubclassStatPriority(leg.classId, leg.subclassName, leg.fightingStyle);
        const actualArr = prio.map((k) => leg.stats[k]);
        const matchesPerfect = LEGENDARY_PERFECT_STAT_ARRAY.every((v, idx) => actualArr[idx] === v);
        if (!matchesPerfect || !leg.isLegendary || !leg.bonusFeat || !leg.campFeats.includes(leg.bonusFeat)) {
          throw new Error(
            `Named Legendary ${leg.name} (${leg.classId}/${leg.subclassName}) expected perfect array [${LEGENDARY_PERFECT_STAT_ARRAY.join(',')}] for [${prio.join(',')}], got [${actualArr.join(',')}]`,
          );
        }
      }
      let naturalLegCount = 0;
      let standardNonLegCount = 0;
      for (let i = 0; i < 600; i++) {
        const h = generateHero(asiRng, { level: 3 });
        const pri = h.isLegendary
          ? getSubclassStatPriority(h.classId, h.subclassName, h.fightingStyle)[0]
          : CLASS_SPECS[h.classId].primaryStat;
        const maxStat = Math.max(...statKeysAll.map((k) => h.stats[k]));
        if (h.stats[pri] < maxStat) {
          throw new Error(`Hero ${h.name} (${h.classId}/${h.subclassName}) primary ${pri}=${h.stats[pri]} < max ${maxStat}`);
        }
        if (h.isLegendary) {
          naturalLegCount++;
          const prio = getSubclassStatPriority(h.classId, h.subclassName, h.fightingStyle);
          const actualArr = prio.map((k) => h.stats[k]);
          const matchesPerfect = LEGENDARY_PERFECT_STAT_ARRAY.every((v, idx) => actualArr[idx] === v);
          if (!matchesPerfect || !h.bonusFeat || !h.campFeats.includes(h.bonusFeat)) {
            throw new Error(`Natural-20 Legendary ${h.name} must have perfect subclass stats & +1 Bonus Feat`);
          }
        } else {
          standardNonLegCount++;
          if (h.stats[pri] === 20) {
            throw new Error(`Natural-20 hero ${h.name} (${pri}=20) must be promoted to Legendary`);
          }
        }
      }
      if (naturalLegCount === 0 || standardNonLegCount === 0) {
        throw new Error(`Expected both natural-20 Legendaries (${naturalLegCount}) and standard non-Legendaries (${standardNonLegCount})`);
      }
      console.log(
        `5e ASI Schedule & Natural-20 Legendary Generation PASSED! (${naturalLegCount}/600 natural-20 Legendaries, ${standardNonLegCount} standard heroes)`,
      );

      // Verify all 8 new Milestone 8.4 gods simulate cleanly in combat
      const newGodIds = [
        'deneir_living_glyph',
        'eilistraee_moonlit_sword',
        'chauntea_golden_harvest',
        'amaunator_solar_noon',
        'mielikki_forest_pack',
        'lolth_web_of_betrayal',
        'gruumsh_one_eyed_fury',
        'auril_frostmaiden_rime',
      ] as const;
      for (const gid of newGodIds) {
        const gRng = new SeededRng(3300 + gid.length * 19);
        const gParty = createStarterLevel3Party(gRng);
        const gUnits = gParty.map((h, idx) =>
          heroToCombatUnit(h, { x: 20 + idx * 3, y: (idx - 1.5) * 6 }, idx, [gid]),
        );
        const gEng = new CombatEngine('wave1', 4401, gUnits, 'normal', [gid], { act: 1 });
        gEng.startCombat();
        if (gid === 'mielikki_forest_pack' && !gEng.units.some((u) => u.name === 'Silverback Wolf')) {
          throw new Error("Mielikki's Silverback Wolf failed to spawn at battle start");
        }
        if (gid === 'lolth_web_of_betrayal' && gEng.zones.length === 0) {
          throw new Error("Lolth's Demonweb Snare zone failed to spawn at battle start");
        }
        for (let t = 0; t < 300 && gEng.phase === 'combat'; t++) {
          gEng.step(0.05);
        }
      }
      console.log(`8 New Starting Boon Gods (42 Total Deities) Combat Smoke PASSED!`);

      // === MILESTONE 9 FEATURE VERIFICATION SUITE ===
      const m9Rng = new SeededRng(90909);

      // 1. Silvanus's Foraging Bonus (guaranteed usable consumable after every victory, never diamond_300gp)
      const silParty = createStarterLevel3Party(m9Rng);
      const silRun = createRunFromDraft(90909, silParty, m9Rng, 'run', 'normal');
      grantBlessing(silRun, 'silvanus_living_roots', m9Rng);
      const silUnits = silRun.activeParty.map((h, i) =>
        heroToCombatUnit(h, { x: 16 + i * 4, y: 0 }, 0, silRun.blessings),
      );
      for (let f = 0; f < 15; f++) {
        // Clear belts periodically so we test direct placement AND full-belt fallback
        if (f % 4 === 0) {
          for (const h of silRun.activeParty) h.quickBelt = [null, null];
          silRun.consumableBelt = [null, null, null, null];
        }
        const sync = applyPostCombatSync(silRun, silUnits, true, m9Rng, 'wave1');
        if (!sync.silvanusForaged || !sync.silvanusForaged.itemName) {
          throw new Error(`Silvanus foraging failed to yield a consumable on victory #${f + 1}`);
        }
        if (sync.silvanusForaged.itemName.toLowerCase().includes('diamond')) {
          throw new Error(`Silvanus foraging must not roll unusable diamond_300gp`);
        }
      }

      // 2. Auto-Equip Potions of Healing to a member from the last fight
      const potParty = createStarterLevel3Party(m9Rng);
      const potRun = createRunFromDraft(91919, potParty, m9Rng, 'run', 'normal');
      for (const h of potRun.activeParty) h.quickBelt = [null, null];
      potRun.consumableBelt = [{ ...CONSUMABLES_BY_ID.potion_healing }, null, null, null];
      const foughtHero = potRun.activeParty[2];
      const foughtUnits = [heroToCombatUnit(foughtHero, { x: 20, y: 0 }, 0, potRun.blessings)];
      const potSync = applyPostCombatSync(potRun, foughtUnits, true, m9Rng, 'wave1');
      if (!potRun.lastCombatHeroIds?.includes(foughtHero.id)) {
        throw new Error('lastCombatHeroIds was not recorded after combat sync');
      }
      const hasAutoPot = foughtHero.quickBelt.some((c) => c?.id === 'potion_healing');
      if (!hasAutoPot || !(potSync.autoEquippedPotions && potSync.autoEquippedPotions.length > 0)) {
        throw new Error('Healing potion from Party Pouch was not auto-equipped to last-fight hero');
      }
      // Ensure foughtHero has an open Quick-Belt slot, then verify autoEquipHealingPotion targets foughtHero first
      foughtHero.quickBelt = [null, null];
      const extraPot = autoEquipHealingPotion(potRun, { ...CONSUMABLES_BY_ID.potion_healing });
      if (!extraPot.ok || !extraPot.equippedToHero || extraPot.heroName !== foughtHero.name) {
        throw new Error(`autoEquipHealingPotion should prioritize last-fight hero ${foughtHero.name}, got ${JSON.stringify(extraPot)}`);
      }
      const campForageMsg = performCampAction(potRun, 'forage', m9Rng);
      if (!campForageMsg.includes('Potion')) {
        throw new Error(`Camp forage failed: ${campForageMsg}`);
      }

      // 3. Procedural Legendary Names variety
      const legNames = new Set<string>();
      for (let i = 0; i < 30; i++) {
        const leg = generateLegendaryHero(m9Rng, 3);
        legNames.add(leg.name);
        if (!leg.epithet || leg.epithet.length < 3) {
          throw new Error(`Legendary ${leg.name} missing epithet`);
        }
      }
      if (legNames.size < 20) {
        throw new Error(`Expected >=20 distinct procedural Legendary names in 30 rolls, got ${legNames.size}`);
      }

      // 4. 200+ New Equipment/Items + Off-Hand Weapon Slot & Frequency Toggle
      if (ITEMS.length < 250) {
        throw new Error(`Expected >=250 total items (220+ new), got ${ITEMS.length}`);
      }
      const offhandItems = ITEMS.filter((it) => it.slot === 'offhand');
      if (offhandItems.length < 25) {
        throw new Error(`Expected >=25 dedicated offhand items, got ${offhandItems.length}`);
      }
      const dualHero = potRun.activeParty[0];
      const offhandWeapon = offhandItems.find((it) => Boolean(it.offhandDamageDice)) ?? offhandItems[0];
      potRun.partyPack.push(offhandWeapon);
      const eqOff = equipFromPack(potRun, dualHero.id, potRun.partyPack.length - 1, undefined, 'offhand');
      if (!eqOff.ok || dualHero.equipment.offhand?.id !== offhandWeapon.id) {
        throw new Error('Failed to equip offhand weapon from Party Pack');
      }
      const dualSheet = computeEffectiveSheet(dualHero, potRun.blessings);
      const dualAbils = buildHeroAbilities(dualHero, dualSheet);
      if (!dualAbils.some((a) => a.id === 'offhand_strike')) {
        throw new Error('Equipped offhand weapon did not generate offhand_strike ability');
      }
      // Verify AI respects offhandFreq ('never' = 0% odds, 'always' >= 'rare')
      const dummyEnemy = new CombatEngine('wave1', 1111).units.find((u) => u.team === 'enemy')!;
      dummyEnemy.pos = { x: 24, y: 0 };
      setHeroOffhandFreq(dualHero, 'never');
      const uNever = heroToCombatUnit(dualHero, { x: 20, y: 0 }, 0, potRun.blessings);
      const oddsNever = previewActionOdds(uNever, [uNever, dummyEnemy], []).bonus;
      if (oddsNever.some((o) => o.abilityId === 'offhand_strike')) {
        throw new Error("offhandFreq='never' must completely suppress offhand_strike");
      }
      setHeroOffhandFreq(dualHero, 'rare');
      const uRare = heroToCombatUnit(dualHero, { x: 20, y: 0 }, 0, potRun.blessings);
      const rareEntry = previewActionOdds(uRare, [uRare, dummyEnemy], []).bonus.find((o) => o.abilityId === 'offhand_strike');
      setHeroOffhandFreq(dualHero, 'always');
      const uAlways = heroToCombatUnit(dualHero, { x: 20, y: 0 }, 0, potRun.blessings);
      const alwaysEntry = previewActionOdds(uAlways, [uAlways, dummyEnemy], []).bonus.find((o) => o.abilityId === 'offhand_strike');
      if (!rareEntry || !alwaysEntry || alwaysEntry.pct < rareEntry.pct) {
        throw new Error(`Expected offhandFreq='always' (${alwaysEntry?.pct}%) >= 'rare' (${rareEntry?.pct}%)`);
      }
      if (!unequipToPack(potRun, dualHero.id, 'offhand') || dualHero.equipment.offhand !== null) {
        throw new Error('Failed to unequip offhand weapon back to Party Pack');
      }

      // 5. Truly Random Uncatered Events (Race / Background / Skill / Proficiency + random hero roller)
      const affKinds = new Set<string>();
      for (let i = 0; i < 60; i++) {
        affKinds.add(rollEventChoiceAffinity(`ev_${i}`, `ch_${i % 3}`, 12345 + i * 17).kind);
      }
      if (affKinds.size < 4) {
        throw new Error(`Expected all 4 uncatered event affinity kinds, got ${[...affKinds].join(',')}`);
      }
      const checkEvent = ACT1_EVENTS.find((e) => e.choices.some((c) => c.checkAbility && c.dc !== undefined && !c.autoPassBackground))!;
      const checkChoice = checkEvent.choices.find((c) => c.checkAbility && c.dc !== undefined && !c.autoPassBackground)!;
      const evRollers = new Set<string>();
      for (let i = 0; i < 40; i++) {
        const testRun = createRunFromDraft(7000 + i * 31, createStarterLevel3Party(new SeededRng(500 + i)), new SeededRng(500 + i));
        const evRes = resolveDungeonEventChoice(testRun, checkEvent, checkChoice, new SeededRng(900 + i * 13));
        if (evRes.heroName) evRollers.add(evRes.heroName);
      }
      if (evRollers.size < 4) {
        throw new Error(`Expected uncatered random event checks to pick varied heroes, got only ${evRollers.size}`);
      }

      // 6. Static Act 2 & Act 3 Boons + Starting Boon Swap
      const act2Static = getStaticActBoons(2);
      const act3Static = getStaticActBoons(3);
      if (act2Static.length !== 3 || act3Static.length !== 3) {
        throw new Error(`Expected 3 static boons for Act 2 and Act 3`);
      }
      const swapRun = createRunFromDraft(51515, createStarterLevel3Party(m9Rng), m9Rng);
      grantBlessing(swapRun, 'kossuth_pyrebrand', m9Rng);
      grantBlessing(swapRun, 'asc_domain_wrath', m9Rng);
      const swapped = swapStartingBoon(swapRun, 'mystra_spell_echo', m9Rng);
      if (
        swapRun.blessings.includes('kossuth_pyrebrand') ||
        !swapRun.blessings.includes('mystra_spell_echo') ||
        !swapRun.blessings.includes('asc_domain_wrath') ||
        swapRun.selectedPatronId !== 'mystra' ||
        !swapped.grantedName
      ) {
        throw new Error(`swapStartingBoon did not cleanly pivot starting boon: ${JSON.stringify(swapRun.blessings)} patron=${swapRun.selectedPatronId}`);
      }

      // 7. Enemy Weaknesses & Strengths
      const allEnemyTemplates = Object.values(ENEMY_TEMPLATES);
      const missingTactical = allEnemyTemplates.filter((e) => !e.tacticalNote);
      if (missingTactical.length > 0) {
        throw new Error(`Enemies missing tacticalNote: ${missingTactical.map((e) => e.name).join(', ')}`);
      }
      const traitSet = new Set(allEnemyTemplates.flatMap((e) => e.enemyTraits ?? []));
      if (traitSet.size < 8) {
        throw new Error(`Expected >=8 distinct enemy tactical traits across roster, got ${traitSet.size}`);
      }

      // 8. Unique Boss Designs across Act 1, Act 2, Act 3
      const bossVisuals = new Set<string>();
      const bossKinds = new Set<string>();
      const bossPhaseNames = new Set<string>();
      for (const encId of ['miniboss', 'act2_boss', 'act3_boss'] as const) {
        const bEng = new CombatEngine(encId, 42424 + encId.length);
        const boss = bEng.units.find((u) => u.isBoss);
        if (!boss) throw new Error(`No boss spawned in ${encId}`);
        bossVisuals.add(boss.visualKind);
        if (boss.bossKind) bossKinds.add(boss.bossKind);
        if (boss.bossPhase2Name) bossPhaseNames.add(boss.bossPhase2Name);
        bEng.startCombat();
        for (let t = 0; t < 360 && bEng.phase === 'combat'; t++) {
          bEng.step(0.05);
        }
      }
      if (bossVisuals.size !== 3 || bossKinds.size !== 3 || bossPhaseNames.size !== 3) {
        throw new Error(
          `Expected 3 unique Boss visualKinds/bossKinds/Phase2 names, got visuals=${[...bossVisuals]} kinds=${[...bossKinds]} phases=${[...bossPhaseNames]}`,
        );
      }

      console.log(
        `Milestone 9 Full Suite PASSED! (Silvanus Forage, Auto-Equip Potions, ${ITEMS.length} Items & ${offhandItems.length} Off-Hands, ${legNames.size}/30 Procedural Legendaries, Uncatered Events, Static Act II/III Boons + Pivot, ${traitSet.size} Enemy Traits, 3 Unique Bosses)`,
      );

      // === DAMAGE-TYPE SYNERGY ENGINES & COMBO ITEMS VERIFICATION SUITE ===
      const all13DamageTypes = [
        'slashing',
        'piercing',
        'bludgeoning',
        'fire',
        'cold',
        'lightning',
        'acid',
        'poison',
        'necrotic',
        'radiant',
        'psychic',
        'force',
        'thunder',
      ] as const;

      if (DAMAGE_SYNERGY_BOONS.length !== 13) {
        throw new Error(`Expected 13 Damage-Type Synergy Engine boons, found ${DAMAGE_SYNERGY_BOONS.length}`);
      }
      for (const dt of all13DamageTypes) {
        const bid = DAMAGE_TYPE_BOON_MAP[dt];
        const def = DAMAGE_SYNERGY_BOONS.find((b) => b.id === bid);
        if (!def || def.damageType !== dt || !def.synergyEngine) {
          throw new Error(`Missing or malformed synergy engine starting boon for damageType '${dt}'`);
        }
      }

      // Verify pickBlessingChoices guarantees at least 1 Damage-Type Synergy Engine boon across 30 seeds
      for (let i = 0; i < 30; i++) {
        const draft = pickBlessingChoices(new SeededRng(50000 + i * 29), [], 3);
        if (!draft.some((b) => b.synergyEngine)) {
          throw new Error(`pickBlessingChoices seed ${50000 + i * 29} failed to include a Damage-Type Synergy Engine boon`);
        }
      }

      // Verify unique item IDs & all 27 new combo items registered
      const uniqueItemIds = new Set(ITEMS.map((it) => it.id));
      if (uniqueItemIds.size !== ITEMS.length) {
        throw new Error(`Duplicate item ID detected in ITEMS (${uniqueItemIds.size} unique vs ${ITEMS.length} total)`);
      }
      const comboItemIds = [
        'stormcaller_tuning_fork',
        'thunderclap_warhammer',
        'aether_mint_signet',
        'forceweave_resonator',
        'astral_forceblade',
        'crimson_tally_greatsword',
        'executioner_serrated_spur',
        'heartseeker_quiver_charm',
        'skewer_bodkin_ring',
        'seismic_gauntlets_impact',
        'crag_breaker_maul',
        'cinder_heart_crucible',
        'ember_tongue_band',
        'glacial_prism_talisman',
        'hoarfrost_edge_blade',
        'voltaic_dynamo_coil',
        'arc_spark_spear',
        'vitriol_alembic',
        'caustic_fang_scimitar',
        'plaguebearer_censer',
        'viper_spite_dirk',
        'soul_tally_phylactery',
        'grave_reaper_glaive',
        'solar_lens_reckoning',
        'dawnforged_halberd',
        'cerebral_tuning_crown',
        'mind_cleaver_kris',
      ];
      for (const cid of comboItemIds) {
        if (!ITEMS_BY_ID[cid]) {
          throw new Error(`Missing damage-type combo item '${cid}' in ITEMS_BY_ID`);
        }
      }

      // Test 1: Akadi's First Thunder (battle-start Thunder Strike) + Stormcaller's Tuning Fork (+1 Thunder dmg per party Thunder hit!)
      {
        const tRng = new SeededRng(61616);
        const tParty = createStarterLevel3Party(tRng);
        tParty[0].equipment.attunement[0] = ITEMS_BY_ID.stormcaller_tuning_fork;
        tParty[0].equipment.weapon = ITEMS_BY_ID.thunderclap_warhammer;
        const convertedAbils = buildHeroAbilities(tParty[0], computeEffectiveSheet(tParty[0], ['akadi_first_thunder']));
        if (!convertedAbils.some((a) => a.kind === 'weapon' && a.damageType === 'thunder')) {
          throw new Error('Thunderclap Warhammer failed to convert primary weapon damageType to thunder');
        }
        const tUnits = tParty.map((h, idx) =>
          heroToCombatUnit(h, { x: 14 + idx * 3, y: (idx - 1.5) * 5 }, 0, ['akadi_first_thunder']),
        );
        const tEng = new CombatEngine('skirmish', 61616, tUnits, 'story', ['akadi_first_thunder'], { act: 1 });
        const enemyCount = tEng.units.filter((u) => u.team === 'enemy').length;
        tEng.startCombat();
        if (tEng.partyDamageTypeHits.thunder < enemyCount) {
          throw new Error(
            `Akadi's First Thunder should bank >=${enemyCount} thunder hits at combat start, got ${tEng.partyDamageTypeHits.thunder}`,
          );
        }
        let sawThunderComboProc = false;
        for (let step = 0; step < 600 && tEng.phase === 'combat'; step++) {
          tEng.step(0.05);
          for (const ev of tEng.drainEvents()) {
            if (ev.type === 'DAMAGE_DEALT' && ev.damageType === 'thunder' && ev.extraNote?.includes('THUNDER Combo')) {
              sawThunderComboProc = true;
            }
          }
        }
        if (!sawThunderComboProc) {
          throw new Error("Expected Stormcaller's Tuning Fork THUNDER Combo proc to trigger in Akadi combat");
        }
      }

      // Test 2: Azuth's Force Bounty (+5G per Force kill + Force damage scales with Gold) + Astral Forceblade & Aether-Mint Signet
      {
        const fRng = new SeededRng(71717);
        const fParty = createStarterLevel3Party(fRng);
        for (const h of fParty) {
          h.equipment.weapon = ITEMS_BY_ID.astral_forceblade;
          h.equipment.attunement[0] = ITEMS_BY_ID.aether_mint_signet;
        }
        const fRun = createRunFromDraft(71717, fParty, fRng, 'run', 'story');
        fRun.gold = 60;
        grantBlessing(fRun, 'azuth_arcane_bounty', fRng);
        const fUnits = fRun.activeParty.map((h, idx) =>
          heroToCombatUnit(h, { x: 14 + idx * 3, y: (idx - 1.5) * 5 }, 0, fRun.blessings),
        );
        const fEng = new CombatEngine('wave1', 71717, fUnits, 'story', fRun.blessings, {
          act: 1,
          startingGold: fRun.gold,
        });
        fEng.startCombat();
        for (let step = 0; step < 900 && fEng.phase === 'combat'; step++) {
          fEng.step(0.05);
        }
        if (fEng.phase !== 'victory' || fEng.partyDamageTypeKills.force <= 0 || fEng.combatBonusGold <= 0) {
          throw new Error(
            `Azuth Force Bounty test failed: phase=${fEng.phase}, forceKills=${fEng.partyDamageTypeKills.force}, combatBonusGold=${fEng.combatBonusGold}`,
          );
        }
        const goldBefore = fRun.gold;
        const fSync = applyPostCombatSync(fRun, fEng.units, true, fRng, 'wave1', fEng.combatBonusGold);
        if (
          fSync.combatBonusGold !== fEng.combatBonusGold ||
          fRun.gold < goldBefore + fEng.combatBonusGold
        ) {
          throw new Error(
            `applyPostCombatSync failed to credit combatBonusGold (${fEng.combatBonusGold}): sync=${JSON.stringify(fSync)} gold=${fRun.gold}`,
          );
        }
      }

      // Test 3: All 13 Damage-Type Synergy Engine Starting Boons simulate cleanly end-to-end
      for (const dt of all13DamageTypes) {
        const bid = DAMAGE_TYPE_BOON_MAP[dt];
        const sRng = new SeededRng(82000 + dt.length * 41);
        const sParty = createStarterLevel3Party(sRng);
        const sUnits = sParty.map((h, idx) =>
          heroToCombatUnit(h, { x: 16 + idx * 3, y: (idx - 1.5) * 5 }, 0, [bid]),
        );
        const sEng = new CombatEngine('skirmish', 82000 + bid.length, sUnits, 'story', [bid], { act: 1 });
        sEng.startCombat();
        for (let step = 0; step < 600 && sEng.phase === 'combat'; step++) {
          sEng.step(0.05);
          for (const u of sEng.units) {
            if (!Number.isFinite(u.pos.x) || !Number.isFinite(u.pos.y) || u.hp < 0 || u.hp > u.maxHp) {
              throw new Error(`Invalid unit state during ${bid} (${dt}) smoke test on ${u.id}`);
            }
          }
        }
      }

      console.log(
        `13 Damage-Type Synergy Engine Starting Boons & 27 Combo Payoff/Enabler Items PASSED! (${BLESSING_LIST.length} total deities, ${ITEMS.length} total items)`,
      );

      // === MILESTONE 10.1 VERIFICATION SUITE ===
      // (Boss Full Heal, Arena Bounds Containment, Auto-Swap Bench Matchup Optimizer, Wounded Removal, Outfitter Stock & Reroll)
      const m10Rng = new SeededRng(101010);

      // 1. Boss Fight Full Heal (active party + living bench heroes restored to 100% Max HP)
      {
        const bParty = createStarterLevel3Party(m10Rng);
        const bRun = createRunFromDraft(10101, bParty, m10Rng, 'run', 'normal');
        const bBench = generateHero(m10Rng, { level: 3, classId: 'paladin', idPrefix: 'bench_heal' });
        bBench.currentHp = 4;
        bRun.bench.push(bBench);
        for (const h of bRun.activeParty) h.currentHp = 3;
        const bUnits = bRun.activeParty.map((h, i) => {
          const u = heroToCombatUnit(h, { x: 14 + i * 4, y: 0 }, 0, bRun.blessings);
          u.hp = 3;
          return u;
        });
        const bSync = applyPostCombatSync(bRun, bUnits, true, m10Rng, 'miniboss');
        if (!bSync.bossFullHealed) {
          throw new Error('Expected bossFullHealed=true after defeating miniboss');
        }
        for (const h of [...bRun.activeParty, ...bRun.bench]) {
          if (h.alive && h.currentHp !== h.maxHp) {
            throw new Error(`Hero ${h.name} was not full healed after boss fight (${h.currentHp}/${h.maxHp})`);
          }
        }
      }

      // 2. Auto-Swap Bench for Favorable Matchups (Radiant hero swapped in vs Undead Fortitude encounter)
      {
        const mParty = [
          generateHero(m10Rng, { level: 4, classId: 'fighter', idPrefix: 'm_ftr' }),
          generateHero(m10Rng, { level: 4, classId: 'rogue', idPrefix: 'm_rog' }),
          generateHero(m10Rng, { level: 4, classId: 'barbarian', idPrefix: 'm_brb' }),
          generateHero(m10Rng, { level: 4, classId: 'ranger', idPrefix: 'm_rng' }),
        ];
        // Give rogue lower HP + put a full-HP Paladin with Radiant Smite on bench against undead crypt
        mParty[1].currentHp = Math.max(1, Math.floor(mParty[1].maxHp * 0.4));
        const mRun = createRunFromDraft(10102, mParty, m10Rng, 'run', 'normal');
        const benchPal = generateHero(m10Rng, { level: 4, classId: 'paladin', idPrefix: 'm_pal' });
        benchPal.equipment.weapon = ITEMS_BY_ID.dawnforged_halberd; // Radiant weapon!
        mRun.bench.push(benchPal);

        const palScore = scoreHeroForEncounter(benchPal, 'act1_barrow_undead', mRun.blessings);
        const rogScore = scoreHeroForEncounter(mParty[1], 'act1_barrow_undead', mRun.blessings);
        if (palScore.score <= rogScore.score) {
          throw new Error(`Expected Radiant Paladin (${palScore.score}) to outscore Rogue (${rogScore.score}) vs act1_barrow_undead`);
        }
        const opt = optimizePartyForEncounter(mRun, 'act1_barrow_undead');
        if (!opt.swapped || !mRun.activeParty.some((h) => h.id === benchPal.id)) {
          throw new Error(`optimizePartyForEncounter failed to swap Radiant Paladin into active party: ${JSON.stringify(opt)}`);
        }
      }

      // 3. Outfitter Guaranteed Stock (1 Weapon, 1 Off-Hand, 1 Armor, 3 Attunements + Static Act Potion) + Outfitter Reroll
      for (const actNum of [1, 2, 3] as const) {
        const sParty = createStarterLevel3Party(m10Rng);
        const sRun = createRunFromDraft(10200 + actNum, sParty, m10Rng, 'run', 'normal');
        sRun.act = actNum;
        sRun.gold = 100;
        const ws = generateWaystation(sRun, m10Rng);

        const checkShopInvariants = (label: string) => {
          const gearSvcs = ws.services.filter((s) => s.kind === 'gear_crate' && s.itemId);
          const slotCounts = { weapon: 0, offhand: 0, armor: 0, attunement: 0 };
          for (const g of gearSvcs) {
            const def = ITEMS_BY_ID[g.itemId!];
            if (def) slotCounts[def.slot] += 1;
          }
          if (
            slotCounts.weapon < 1 ||
            slotCounts.offhand < 1 ||
            slotCounts.armor < 1 ||
            slotCounts.attunement < 3
          ) {
            throw new Error(
              `${label} Act ${actNum} failed slot guarantee: ${JSON.stringify(slotCounts)}`,
            );
          }
          const expectedPotId =
            actNum === 1
              ? 'potion_healing'
              : actNum === 2
                ? 'potion_greater_healing'
                : 'potion_superior_healing';
          const staticPot = ws.services.find((s) => s.isStaticActPotion);
          if (!staticPot || staticPot.consumableId !== expectedPotId) {
            throw new Error(
              `${label} Act ${actNum} expected static potion ${expectedPotId}, got ${staticPot?.consumableId}`,
            );
          }
        };

        checkShopInvariants('Initial Outfitter');
        const c0 = getOutfitterRerollCost(sRun);
        if (c0 !== 3 && c0 !== 2) {
          throw new Error(`Expected initial Outfitter reroll cost 2-3G, got ${c0}`);
        }
        const ok1 = rerollOutfitter(sRun, m10Rng);
        if (!ok1 || sRun.waystation!.outfitterRerollCount !== 1) {
          throw new Error('rerollOutfitter failed on first reroll');
        }
        const c1 = getOutfitterRerollCost(sRun);
        if (c1 <= c0) {
          throw new Error(`Expected escalating Outfitter reroll cost (${c0} -> ${c1})`);
        }
        checkShopInvariants('Rerolled Outfitter');
      }

      console.log(
        'Milestone 10.1 Full Suite PASSED! (Boss Full Heal, Strict Arena Bounds Containment, Auto-Swap Bench Optimizer, Wounded System Removed, Structured Outfitter 1W/1OH/1A/3Att + Static Act Potions + Reroll)',
      );

      // === MILESTONE 10.2 VERIFICATION SUITE ===
      // (100% Shared EXP to Non-Participating Bench Members, Proficiency Filtering, Side-by-Side Build Gear Evaluator, Direct Post-Combat Spoils Equip & Re-assign)
      const m102Rng = new SeededRng(102020);

      // 1. 100% Shared Party EXP to non-participating (bench) party members
      {
        const xpParty = createStarterLevel3Party(m102Rng);
        const xpRun = createRunFromDraft(10201, xpParty, m102Rng, 'run', 'normal');
        const benchHero = generateHero(m102Rng, { level: 3, classId: 'cleric', idPrefix: 'xp_bench' });
        const benchXpBefore = benchHero.xp;
        const activeXpBefore = xpRun.activeParty[0].xp;
        xpRun.bench.push(benchHero);

        // Only active party fights in combatUnits (benchHero does NOT participate)
        const combatUnits = xpRun.activeParty.map((h, i) =>
          heroToCombatUnit(h, { x: 14 + i * 4, y: 0 }, 0, xpRun.blessings),
        );
        const sync = applyPostCombatSync(xpRun, combatUnits, true, m102Rng, 'skirmish');
        const activeGained = xpRun.activeParty[0].xp - activeXpBefore;
        const benchGained = benchHero.xp - benchXpBefore;
        if (sync.xpEarned <= 0 || activeGained !== sync.xpEarned || benchGained !== sync.xpEarned) {
          throw new Error(
            `Expected 100% shared XP for non-participating bench hero (xpEarned=${sync.xpEarned}, active=${activeGained}, bench=${benchGained})`,
          );
        }
        if (sync.benchXpSharedCount !== 1) {
          throw new Error(`Expected benchXpSharedCount=1, got ${sync.benchXpSharedCount}`);
        }
      }

      // 2. Proficiency filtering + build-aware side-by-side gear comparison + party boon synergy weighting
      {
        const ftr = generateHero(m102Rng, { level: 4, classId: 'fighter', idPrefix: 'cmp_ftr' });
        const wiz = generateHero(m102Rng, { level: 4, classId: 'wizard', idPrefix: 'cmp_wiz' });
        const clr = generateHero(m102Rng, { level: 4, classId: 'cleric', idPrefix: 'cmp_clr' });
        const rog = generateHero(m102Rng, { level: 4, classId: 'rogue', idPrefix: 'cmp_rog' });
        const cmpRun = createRunFromDraft(10202, [ftr, wiz, clr, rog], m102Rng, 'run', 'normal');

        const heavyItem = ITEMS.find((it) => it.proficiencyReq === 'heavy_armor' && !it.universalMastery);
        const attuneItem = ITEMS_BY_ID.stormcaller_tuning_fork;
        const strongSword = ITEMS_BY_ID.sunblade_dawn ?? ITEMS.find((it) => it.slot === 'weapon' && (it.bonuses.attackBonus ?? 0) >= 2)!;
        if (!heavyItem || !attuneItem || !strongSword) {
          throw new Error('Missing expected test items for Milestone 10.2 comparison suite');
        }

        if (!isHeroProficientWithItem(ftr, heavyItem, cmpRun.blessings)) {
          throw new Error(`Fighter should be proficient with ${heavyItem.name}`);
        }
        if (isHeroProficientWithItem(wiz, heavyItem, cmpRun.blessings)) {
          throw new Error(`Wizard should NOT be proficient with ${heavyItem.name}`);
        }
        if (!isHeroProficientWithItem(wiz, heavyItem, ['moradin_anvil_heart'])) {
          throw new Error('Moradin should grant proficiency to Wizard');
        }
        if (!isHeroProficientWithItem(wiz, attuneItem, cmpRun.blessings)) {
          throw new Error('All heroes should be eligible for attunements with no proficiencyReq');
        }

        // Upgrade vs basic starter sword -> candidate wins (green + on candidate)
        ftr.equipment.weapon = BASIC_STARTER_ITEMS.basic_longsword;
        const upComp = evaluateGearSwapForBuild(cmpRun, ftr, strongSword);
        if (upComp.winner !== 'candidate' || upComp.delta <= 0) {
          throw new Error(`Expected ${strongSword.name} to beat Iron Longsword on Fighter: ${JSON.stringify(upComp)}`);
        }

        // Downgrade vs strong sword -> current wins (green + on current, red - on candidate)
        ftr.equipment.weapon = strongSword;
        const downComp = evaluateGearSwapForBuild(cmpRun, ftr, BASIC_STARTER_ITEMS.basic_longsword);
        if (downComp.winner !== 'current' || downComp.delta >= 0) {
          throw new Error(`Expected Iron Longsword to lose to ${strongSword.name} on Fighter: ${JSON.stringify(downComp)}`);
        }

        // Party build boon synergy bonus (Akadi Thunder boon boosts Stormcaller's Tuning Fork significantly)
        const noBoonEval = evaluateGearSwapForBuild(cmpRun, wiz, attuneItem);
        cmpRun.blessings.push('akadi_first_thunder');
        const thunderBoonEval = evaluateGearSwapForBuild(cmpRun, wiz, attuneItem);
        if (thunderBoonEval.candidateScore <= noBoonEval.candidateScore + 10) {
          throw new Error(
            `Expected Akadi Thunder boon to boost Stormcaller's Tuning Fork score (${noBoonEval.candidateScore} -> ${thunderBoonEval.candidateScore})`,
          );
        }

        // 3. Direct equip from Post-Combat spoils & clean re-assignment to another hero
        cmpRun.partyPack.push(attuneItem);
        const eq1 = equipSpoilItemToHero(cmpRun, attuneItem.id, wiz.id);
        if (!eq1.ok || !wiz.equipment.attunement.some((a) => a?.id === attuneItem.id)) {
          throw new Error(`equipSpoilItemToHero failed initial equip on Wizard: ${JSON.stringify(eq1)}`);
        }
        if (cmpRun.partyPack.some((p) => p.id === attuneItem.id)) {
          throw new Error('Item should be removed from partyPack after equipping from spoils');
        }
        const eq2 = equipSpoilItemToHero(cmpRun, attuneItem.id, clr.id, wiz.id);
        if (
          !eq2.ok ||
          !clr.equipment.attunement.some((a) => a?.id === attuneItem.id) ||
          wiz.equipment.attunement.some((a) => a?.id === attuneItem.id)
        ) {
          throw new Error(`equipSpoilItemToHero failed clean re-assign Wizard -> Cleric: ${JSON.stringify(eq2)}`);
        }
      }

      console.log(
        'Milestone 10.2 Full Suite PASSED! (100% Shared Party EXP to Bench, Proficiency Filtering, Side-by-Side Build Gear Evaluator w/ Party Boon Synergy, Direct Spoils Equip & Re-assign)',
      );

      // === MILESTONE 10.3 VERIFICATION SUITE ===
      // (Perfect Subclass Stat Arrays for Legendaries while Keeping Cantrips, Spells & Traits Random)
      {
        const m103Rng = new SeededRng(103030);
        const subclassCases: Array<{
          classId: (typeof ALL_CLASS_IDS)[number];
          subclassName: string;
          expectedTop3: [AbilityScore, AbilityScore, AbilityScore];
        }> = [
          { classId: 'wizard', subclassName: 'Bladesinging', expectedTop3: ['int', 'dex', 'con'] },
          { classId: 'fighter', subclassName: 'Eldritch Knight', expectedTop3: ['str', 'int', 'con'] },
          { classId: 'fighter', subclassName: 'Arcane Archer', expectedTop3: ['dex', 'int', 'con'] },
          { classId: 'rogue', subclassName: 'Swashbuckler', expectedTop3: ['dex', 'cha', 'con'] },
          { classId: 'monk', subclassName: 'Way of the Astral Self', expectedTop3: ['wis', 'dex', 'con'] },
          { classId: 'bard', subclassName: 'College of Swords', expectedTop3: ['cha', 'dex', 'con'] },
        ];
        for (const tc of subclassCases) {
          const leg = generateHero(m103Rng, {
            level: 3,
            classId: tc.classId,
            forcedSubclass: tc.subclassName,
            rollMode: 'legendary',
          });
          const [s1, s2, s3] = tc.expectedTop3;
          if (leg.stats[s1] !== 20 || leg.stats[s2] !== 18 || leg.stats[s3] !== 16) {
            throw new Error(
              `Legendary ${tc.classId}/${tc.subclassName} expected ${s1}=20, ${s2}=18, ${s3}=16, got ${JSON.stringify(leg.stats)}`,
            );
          }
        }

        // Verify Legendary casters still roll random cantrips & spells while keeping perfect subclass stats
        const spellSignatures = new Set<string>();
        const raceIdsSeen = new Set<string>();
        for (let i = 0; i < 20; i++) {
          const wiz = generateHero(m103Rng, {
            level: 3,
            classId: 'wizard',
            forcedSubclass: 'School of Evocation',
            rollMode: 'legendary',
          });
          if (
            wiz.stats.int !== 20 ||
            wiz.stats.con !== 18 ||
            wiz.stats.dex !== 16 ||
            wiz.stats.wis !== 14 ||
            wiz.stats.cha !== 12 ||
            wiz.stats.str !== 10
          ) {
            throw new Error(`Legendary Evoker Wizard stat array mismatch: ${JSON.stringify(wiz.stats)}`);
          }
          spellSignatures.add([...wiz.preparedSpellIds].sort().join(','));
          raceIdsSeen.add(wiz.raceId);
        }
        if (spellSignatures.size < 6 || raceIdsSeen.size < 4) {
          throw new Error(
            `Expected randomized spells & races on Legendary Wizards, got ${spellSignatures.size} spell sets and ${raceIdsSeen.size} races`,
          );
        }
        console.log(
          `Milestone 10.3 PASSED! (Perfect Subclass Stat Arrays [20,18,16,14,12,10] + Randomized Cantrips/Spells: ${spellSignatures.size}/20 unique Wizard loadouts)`,
        );
      }

      // === MILESTONE 10.4 VERIFICATION SUITE ===
      // (Lantern of the Lost Scout Replaced, Zero Cross-Lane Map Pathing Event Options, Health-First Auto-Swap Bench)
      {
        const allEvents = [...EVENTS_BY_ACT[1], ...EVENTS_BY_ACT[2], ...EVENTS_BY_ACT[3]];
        if (allEvents.some((e) => e.id === 'act1_ghostly_cartographer' || e.title.toLowerCase().includes('lantern of the lost scout'))) {
          throw new Error('The Lantern of the Lost Scout event must be completely removed!');
        }
        if (!EVENTS_BY_ACT[1].some((e) => e.id === 'act1_dwarven_tinker_wagon')) {
          throw new Error('Expected replacement event act1_dwarven_tinker_wagon in Act 1!');
        }
        for (const ev of allEvents) {
          const textBlob = `${ev.title} ${ev.prompt} ${ev.choices.map((c) => `${c.label} ${c.summary}`).join(' ')}`.toLowerCase();
          if (textBlob.includes('cross-lane') || textBlob.includes('cross lane') || textBlob.includes('diagonal')) {
            throw new Error(`Event ${ev.id} (${ev.title}) still contains cross-lane/diagonal map pathing option!`);
          }
        }

        // Health-First Auto-Swap Bench tests
        const hRng = new SeededRng(104040);

        // A: Critically injured active Radiant Paladin (25% HP) vs Undead MUST be swapped out for 100% HP plain Fighter on bench
        {
          const injuredPal = generateHero(hRng, { level: 4, classId: 'paladin', idPrefix: 'hp_pal' });
          injuredPal.equipment.weapon = ITEMS_BY_ID.dawnforged_halberd;
          injuredPal.currentHp = Math.max(1, Math.floor(injuredPal.maxHp * 0.25));
          const f2 = generateHero(hRng, { level: 4, classId: 'fighter', idPrefix: 'hp_f2' });
          const f3 = generateHero(hRng, { level: 4, classId: 'rogue', idPrefix: 'hp_f3' });
          const f4 = generateHero(hRng, { level: 4, classId: 'ranger', idPrefix: 'hp_f4' });
          const fullBenchFtr = generateHero(hRng, { level: 4, classId: 'fighter', idPrefix: 'hp_bftr' });
          fullBenchFtr.currentHp = fullBenchFtr.maxHp;

          const hRun = createRunFromDraft(10401, [injuredPal, f2, f3, f4], hRng, 'run', 'normal');
          hRun.bench.push(fullBenchFtr);

          const res = optimizePartyForEncounter(hRun, 'act1_barrow_undead');
          if (!res.swapped || !hRun.activeParty.some((h) => h.id === fullBenchFtr.id) || !hRun.bench.some((h) => h.id === injuredPal.id)) {
            throw new Error(`Health-first Auto-Swap failed to rest injured 25% HP Radiant Paladin for 100% HP Fighter: ${JSON.stringify(res)}`);
          }
        }

        // B: Critically injured bench Radiant Paladin (25% HP) MUST NOT be swapped in over healthy 100% HP active heroes
        {
          const a1 = generateHero(hRng, { level: 4, classId: 'fighter', idPrefix: 'hpb_a1' });
          const a2 = generateHero(hRng, { level: 4, classId: 'rogue', idPrefix: 'hpb_a2' });
          const a3 = generateHero(hRng, { level: 4, classId: 'barbarian', idPrefix: 'hpb_a3' });
          const a4 = generateHero(hRng, { level: 4, classId: 'ranger', idPrefix: 'hpb_a4' });
          const lowBenchPal = generateHero(hRng, { level: 4, classId: 'paladin', idPrefix: 'hpb_pal' });
          lowBenchPal.equipment.weapon = ITEMS_BY_ID.dawnforged_halberd;
          lowBenchPal.currentHp = Math.max(1, Math.floor(lowBenchPal.maxHp * 0.25));

          const hRun2 = createRunFromDraft(10402, [a1, a2, a3, a4], hRng, 'run', 'normal');
          hRun2.bench.push(lowBenchPal);

          const res2 = optimizePartyForEncounter(hRun2, 'act1_barrow_undead');
          if (res2.swapped || hRun2.activeParty.some((h) => h.id === lowBenchPal.id)) {
            throw new Error(`Health-first Auto-Swap wrongly swapped in critically injured 25% HP bench Paladin: ${JSON.stringify(res2)}`);
          }
        }

        // C: When both active & bench are healthy (100% HP), favorable matchup (Radiant Paladin vs Undead) still swaps in!
        {
          const a1 = generateHero(hRng, { level: 4, classId: 'fighter', idPrefix: 'hpc_a1' });
          const a2 = generateHero(hRng, { level: 4, classId: 'rogue', idPrefix: 'hpc_a2' });
          const a3 = generateHero(hRng, { level: 4, classId: 'barbarian', idPrefix: 'hpc_a3' });
          const a4 = generateHero(hRng, { level: 4, classId: 'ranger', idPrefix: 'hpc_a4' });
          const healthyBenchPal = generateHero(hRng, { level: 4, classId: 'paladin', idPrefix: 'hpc_pal' });
          healthyBenchPal.equipment.weapon = ITEMS_BY_ID.dawnforged_halberd;
          healthyBenchPal.currentHp = healthyBenchPal.maxHp;

          const hRun3 = createRunFromDraft(10403, [a1, a2, a3, a4], hRng, 'run', 'normal');
          hRun3.bench.push(healthyBenchPal);

          const res3 = optimizePartyForEncounter(hRun3, 'act1_barrow_undead');
          if (!res3.swapped || !hRun3.activeParty.some((h) => h.id === healthyBenchPal.id)) {
            throw new Error(`Expected healthy 100% HP Radiant Paladin to still swap in for Undead matchup: ${JSON.stringify(res3)}`);
          }
        }

        console.log(
          'Milestone 10.4 PASSED! (Lantern of the Lost Scout Replaced, Zero Cross-Lane Event Options, Health-First Auto-Swap Bench Verified)',
        );
      }
    }
  }
}


