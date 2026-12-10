import { BACKGROUND_LIST } from '../data/backgrounds.ts';
import { BLESSINGS } from '../data/blessings.ts';
import type { DungeonEventChoice, DungeonEventDef, EventOutcomeSpec } from '../data/events.ts';
import {
  CONSUMABLES_BY_ID,
  getNextHigherRarity,
  pickRandomGear,
  rollStsGearBatch,
  STS_INITIAL_RARE_OFFSET,
  type GearItemDef,
} from '../data/items.ts';
import { HERO_QUIRKS } from '../data/quirks.ts';
import { RACE_LIST } from '../data/races.ts';
import { getSkillsForAbility, normalizeSkillId, SKILLS, type SkillId } from '../data/skills.ts';
import { SPELLS } from '../data/spells.ts';
import {
  CAMP_FEAT_POOL,
  CLASS_SPECS,
  CLASS_SUBCLASSES,
  computeEffectiveSheet,
  generateLegendaryHero,
  getDefaultClassCharges,
  getSlotsForClassLevel,
  isHeroCaster,
  swapStarterSubclass,
  type HeroCharacter,
} from './characterGen.ts';
import { SeededRng } from './dice.ts';
import { getDifficultyConfig } from './difficulty.ts';
import {
  autoEquipHealingPotion,
  ensureHeroQuickBelt,
  getPartyLevel,
  isHealingPotion,
  performRoadShortRest,
  type RunState,
} from './economy.ts';
import { rerollNextTwoMapRows } from './mapGen.ts';
import { mod } from './rules5e.ts';
import type { AbilityScore, EncounterId } from './types.ts';

export interface EventCheckAffinity {
  kind: 'race' | 'background' | 'skill' | 'proficiency';
  key: string;
  label: string;
}

export interface EventResolutionResult {
  ok: boolean;
  error?: string;
  passed: boolean;
  autoPassed: boolean;
  heroName?: string;
  roll?: number;
  bonus?: number;
  total?: number;
  dc?: number;
  skillLabel?: string;
  affinity?: EventCheckAffinity;
  affinityMatched?: boolean;
  rolledWithAdvantage?: boolean;
  narrative: string;
  effectsSummary: string[];
  triggeredEncounterId?: EncounterId;
  droppedItem?: GearItemDef;
}

const EVENT_PROFICIENCIES: Array<{ key: string; label: string }> = [
  { key: 'heavy_armor', label: 'Heavy Armor' },
  { key: 'medium_armor', label: 'Medium Armor' },
  { key: 'light_armor', label: 'Light Armor' },
  { key: 'martial_weapons', label: 'Martial Weapons' },
  { key: 'simple_weapons', label: 'Simple Weapons' },
  { key: 'arcane_focus', label: 'Arcane Focus' },
];

const ALL_SKILL_DEFS = Object.values(SKILLS);

function hashEventChoiceSeed(eventId: string, choiceId: string, seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  const s = `${eventId}:${choiceId}`;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * Rolls a truly random, party-agnostic check affinity across ALL Races, Backgrounds,
 * Skills, and Proficiencies. Never peeks at the player's party!
 */
export function rollEventChoiceAffinity(
  eventId: string,
  choiceId: string,
  seed: number,
): EventCheckAffinity {
  const rng = new SeededRng(hashEventChoiceSeed(eventId, choiceId, seed));
  const roll = rng.chance();
  if (roll < 0.28) {
    const race = RACE_LIST[Math.floor(rng.chance() * RACE_LIST.length)];
    return { kind: 'race', key: race.id, label: `Race: ${race.name}` };
  }
  if (roll < 0.54) {
    const bg = BACKGROUND_LIST[Math.floor(rng.chance() * BACKGROUND_LIST.length)];
    return { kind: 'background', key: bg.id, label: `Background: ${bg.name}` };
  }
  if (roll < 0.80) {
    const sk = ALL_SKILL_DEFS[Math.floor(rng.chance() * ALL_SKILL_DEFS.length)];
    return { kind: 'skill', key: sk.id, label: `Skill: ${sk.name}` };
  }
  const prof = EVENT_PROFICIENCIES[Math.floor(rng.chance() * EVENT_PROFICIENCIES.length)];
  return { kind: 'proficiency', key: prof.key, label: `Proficiency: ${prof.label}` };
}

export function findMatchingAffinityHero(
  party: HeroCharacter[],
  affinity: EventCheckAffinity,
): HeroCharacter | null {
  const living = party.filter((h) => h.alive);
  for (const h of living) {
    if (affinity.kind === 'race' && h.raceId === affinity.key) return h;
    if (affinity.kind === 'background' && h.background === affinity.key) return h;
    if (affinity.kind === 'skill' && h.skills?.includes(affinity.key as SkillId)) return h;
    if (
      affinity.kind === 'proficiency' &&
      CLASS_SPECS[h.classId]?.proficiencies.includes(affinity.key as never)
    ) {
      return h;
    }
  }
  return null;
}

export function computeHeroCheckBonus(
  hero: HeroCharacter,
  ability: AbilityScore,
  skillLabel?: string,
): number {
  const sheet = computeEffectiveSheet(hero);
  const targetSkill = skillLabel ? normalizeSkillId(skillLabel) : null;
  const abilitySkills = getSkillsForAbility(ability);
  let prof = 0;
  if (targetSkill && hero.skills?.includes(targetSkill)) {
    prof = hero.expertise?.includes(targetSkill) ? sheet.profBonus * 2 : sheet.profBonus;
  } else if (!targetSkill && hero.skills && hero.skills.some((s) => abilitySkills.includes(s))) {
    const hasExp = hero.expertise?.some((s) => abilitySkills.includes(s));
    prof = hasExp ? sheet.profBonus * 2 : sheet.profBonus;
  } else if (hero.saveProfs.includes(ability)) {
    prof = sheet.profBonus;
  }
  return mod(sheet.stats[ability]) + prof;
}

function grantConsumableToRun(run: RunState, cid: string): string {
  const cons = CONSUMABLES_BY_ID[cid];
  if (!cons) return '';
  if (isHealingPotion(cons)) {
    const placed = autoEquipHealingPotion(run, { ...cons });
    if (placed.ok) {
      return placed.equippedToHero
        ? `${placed.heroName}'s Quick-Belt (auto-equipped): +${cons.name}`
        : `Party Pouch: +${cons.name}`;
    }
    run.gold += 8;
    return `Belts full (+8 Gold instead of ${cons.name})`;
  }
  const emptyIdx = run.consumableBelt.findIndex((c) => c === null);
  if (emptyIdx >= 0) {
    run.consumableBelt[emptyIdx] = { ...cons };
    return `Belt: +${cons.name}`;
  }
  for (const h of run.activeParty) {
    const belt = ensureHeroQuickBelt(h);
    const hSlot = belt.findIndex((c) => c === null);
    if (hSlot >= 0) {
      belt[hSlot] = { ...cons };
      return `${h.name}'s Quick-Belt: +${cons.name}`;
    }
  }
  run.gold += 8;
  return `Belts full (+8 Gold instead of ${cons.name})`;
}

// === INLINE INTERACTIVE EVENT RESOLVERS ===

export function applyMirrorStatSwap(
  hero: HeroCharacter,
  statA: AbilityScore,
  statB: AbilityScore,
  run: RunState,
): { ok: boolean; msg: string } {
  if (statA === statB) return { ok: false, msg: 'Pick two different Ability Scores to swap.' };
  const tmp = hero.stats[statA];
  hero.stats[statA] = hero.stats[statB];
  hero.stats[statB] = tmp;
  const sheet = computeEffectiveSheet(hero, run.blessings);
  hero.maxHp = sheet.maxHp;
  hero.currentHp = Math.min(hero.currentHp, hero.maxHp);
  return {
    ok: true,
    msg: `${hero.name} swapped ${statA.toUpperCase()} (${hero.stats[statA]}) ↔ ${statB.toUpperCase()} (${hero.stats[statB]})!`,
  };
}

export function applyProfaneForgeMastery(
  run: RunState,
  packIdx: number,
): EventResolutionResult {
  const item = run.partyPack[packIdx];
  if (!item) {
    return { ok: false, error: 'Select a Party Pack item.', passed: false, autoPassed: false, narrative: '', effectsSummary: [] };
  }
  item.universalMastery = true;
  item.soulbound = true;
  item.proficiencyReq = undefined;
  item.summary = `[Universal Mastery · Soulbound] ${item.summary}`;
  return {
    ok: true,
    passed: true,
    autoPassed: false,
    droppedItem: item,
    narrative: `Violet runes sear into ${item.name}! All class and proficiency barriers dissolve—any hero can now wield it without penalty.`,
    effectsSummary: [`Universal Mastery: ${item.name} (Soulbound)`],
  };
}

export function applyProfaneForgeMelt(
  run: RunState,
  packIdx: number,
): EventResolutionResult {
  const item = run.partyPack[packIdx];
  if (!item) {
    return { ok: false, error: 'Select a Party Pack item.', passed: false, autoPassed: false, narrative: '', effectsSummary: [] };
  }
  const payout = Math.max(10, Math.round(item.costGold * 1.25));
  run.partyPack.splice(packIdx, 1);
  run.gold += payout;
  return {
    ok: true,
    passed: true,
    autoPassed: false,
    narrative: `The Profane Anvil reduces ${item.name} into pure molten bullion worth ${payout} Gold!`,
    effectsSummary: [`Melted ${item.name}`, `+${payout} Gold`],
  };
}

export function applySpellStitcherGraft(
  hero: HeroCharacter,
  spellId: string,
  run: RunState,
): EventResolutionResult {
  const sp = SPELLS[spellId];
  if (!sp || !hero.alive) {
    return { ok: false, error: 'Invalid hero or spell.', passed: false, autoPassed: false, narrative: '', effectsSummary: [] };
  }
  const hpLoss = Math.max(3, Math.round(hero.baseMaxHp * 0.2));
  hero.baseMaxHp = Math.max(8, hero.baseMaxHp - hpLoss);
  const sheet = computeEffectiveSheet(hero, run.blessings);
  hero.maxHp = sheet.maxHp;
  hero.currentHp = Math.min(hero.currentHp, hero.maxHp);

  if (isHeroCaster(hero)) {
    if (!hero.preparedSpellIds.includes(spellId)) {
      hero.preparedSpellIds.push(spellId);
    }
    hero.graftedSpellId = spellId;
    return {
      ok: true,
      passed: true,
      autoPassed: false,
      narrative: `Silver Weave needles stitch ${sp.name} directly into ${hero.name}'s grimoire (-${hpLoss} Max HP, +1 Prepared Spell & 1/combat free cast)!`,
      effectsSummary: [`${hero.name}: -${hpLoss} Max HP`, `+${sp.name} (1/combat free + Prepared)`],
    };
  }
  hero.graftedSpellId = spellId;
  return {
    ok: true,
    passed: true,
    autoPassed: false,
    narrative: `Arcane thread binds ${sp.name} into ${hero.name}'s sinew (-${hpLoss} Max HP, 1/combat free cast)!`,
    effectsSummary: [`${hero.name}: -${hpLoss} Max HP`, `Grafted ${sp.name} (1/combat)`],
  };
}

export function applyPeddlerUpgradeTrade(
  run: RunState,
  packIdx: number,
  rng: SeededRng,
): EventResolutionResult {
  const oldItem = run.partyPack[packIdx];
  if (!oldItem) {
    return { ok: false, error: 'Select a Party Pack item to trade.', passed: false, autoPassed: false, narrative: '', effectsSummary: [] };
  }
  const nextRarity = getNextHigherRarity(oldItem.rarity);
  run.partyPack.splice(packIdx, 1);
  const newItem = pickRandomGear(
    rng,
    [nextRarity],
    1,
    [oldItem.id, ...run.partyPack.map((i) => i.id)],
  )[0];
  if (!newItem) {
    run.gold += 20;
    return {
      ok: true,
      passed: true,
      autoPassed: false,
      narrative: 'The Peddler was out of higher-tier relics and paid 20 Gold instead.',
      effectsSummary: [`Traded ${oldItem.name}`, '+20 Gold'],
    };
  }
  run.partyPack.push(newItem);
  return {
    ok: true,
    passed: true,
    autoPassed: false,
    droppedItem: newItem,
    narrative: `The Crossroads Peddler snaps his trunk shut and hands you ${newItem.name} (${newItem.rarity.toUpperCase()}) in exchange for ${oldItem.name}!`,
    effectsSummary: [`Traded ${oldItem.name}`, `Received ${newItem.name} (${newItem.rarity.toUpperCase()})`],
  };
}

export function resolveDungeonEventChoice(
  run: RunState,
  event: DungeonEventDef,
  choice: DungeonEventChoice,
  rng: SeededRng,
): EventResolutionResult {
  if (choice.costGold && run.gold < choice.costGold) {
    return {
      ok: false,
      error: `Requires ${choice.costGold} Gold.`,
      passed: false,
      autoPassed: false,
      narrative: '',
      effectsSummary: [],
    };
  }

  if (choice.costGold) {
    run.gold -= choice.costGold;
  }

  let passed = true;
  let autoPassed = false;
  let heroName: string | undefined;
  let roll: number | undefined;
  let bonus: number | undefined;
  let total: number | undefined;
  let affinity: EventCheckAffinity | undefined;
  let affinityMatched = false;
  let rolledWithAdvantage = false;

  if (choice.checkAbility && choice.dc !== undefined) {
    affinity = rollEventChoiceAffinity(event.id, choice.id, run.seed + run.act * 911);
    const autoHero = choice.autoPassBackground
      ? run.activeParty.find((h) => h.alive && h.background === choice.autoPassBackground)
      : undefined;

    if (autoHero) {
      passed = true;
      autoPassed = true;
      heroName = autoHero.name;
    } else {
      const living = run.activeParty.filter((h) => h.alive);
      const matchedHero = findMatchingAffinityHero(living, affinity);
      if (matchedHero) {
        // Party happened to match the uncatered Race/Background/Skill/Proficiency roll!
        affinityMatched = true;
        rolledWithAdvantage = true;
        heroName = matchedHero.name;
        bonus = computeHeroCheckBonus(matchedHero, choice.checkAbility, choice.skillLabel) + 2;
        const { kept } = rng.d20('adv');
        roll = kept;
        total = roll + bonus;
        passed = roll === 20 || (roll !== 1 && total >= choice.dc);
      } else if (living.length > 0) {
        // Truly random party member (NOT catered to highest stat!)
        const randomHero = living[Math.floor(rng.chance() * living.length)];
        heroName = randomHero.name;
        bonus = computeHeroCheckBonus(randomHero, choice.checkAbility, choice.skillLabel);
        roll = rng.d(20);
        total = roll + bonus;
        passed = roll === 20 || (roll !== 1 && total >= choice.dc);
      } else {
        heroName = 'Party';
        bonus = 0;
        roll = rng.d(20);
        total = roll;
        passed = roll === 20 || (roll !== 1 && total >= choice.dc);
      }
    }
  }

  const spec: EventOutcomeSpec =
    passed || !choice.onFailure ? choice.onSuccess : choice.onFailure;
  const effects: string[] = [];
  const diff = getDifficultyConfig(run.difficulty);
  let narrative = spec.narrative;
  let droppedItem: GearItemDef | undefined;

  if (choice.costGold) {
    effects.push(`-${choice.costGold} Gold`);
  }

  if (spec.goldDelta) {
    const amt =
      spec.goldDelta > 0
        ? Math.max(4, Math.round(spec.goldDelta * 0.55 * diff.goldMult))
        : spec.goldDelta;
    run.gold = Math.max(0, run.gold + amt);
    effects.push(amt > 0 ? `+${amt} Gold` : `${amt} Gold`);
  }

  if (spec.xpGrant && spec.xpGrant > 0) {
    const xp = Math.round(spec.xpGrant * diff.xpMult);
    for (const h of [...run.activeParty, ...run.bench]) {
      if (h.alive) h.xp += xp;
    }
    effects.push(`+${xp} Roster XP`);
  }

  if (spec.maxHpBonusAll && spec.maxHpBonusAll > 0) {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (!h.alive) continue;
      h.baseMaxHp += spec.maxHpBonusAll;
      h.maxHp += spec.maxHpBonusAll;
      h.currentHp = Math.min(h.maxHp, h.currentHp + spec.maxHpBonusAll);
    }
    effects.push(`+${spec.maxHpBonusAll} Max HP (All Heroes)`);
  }

  if (spec.shortRest) {
    performRoadShortRest(run);
    effects.push('Road Short Rest (+50% HP, Pact & Short-Rest Charges Restored)');
  }

  if (spec.healPct && spec.healPct > 0) {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (!h.alive) continue;
      const amt = Math.max(1, Math.round(h.maxHp * spec.healPct));
      h.currentHp = Math.min(h.maxHp, h.currentHp + amt);
    }
    effects.push(`Healed ${Math.round(spec.healPct * 100)}% HP`);
  }

  if (spec.hpPctCostAll && spec.hpPctCostAll > 0) {
    for (const h of run.activeParty) {
      if (!h.alive) continue;
      const loss = Math.max(1, Math.round(h.currentHp * spec.hpPctCostAll));
      h.currentHp = Math.max(1, h.currentHp - loss);
    }
    effects.push(`-${Math.round(spec.hpPctCostAll * 100)}% Current HP (Active Party)`);
  }

  if (spec.damageAll && spec.damageAll > 0) {
    for (const h of run.activeParty) {
      if (!h.alive) continue;
      h.currentHp = Math.max(1, h.currentHp - spec.damageAll);
    }
    effects.push(`-${spec.damageAll} HP (Active Party)`);
  }

  if (spec.damageDiceAll) {
    const dmg = rng.roll(spec.damageDiceAll).total;
    for (const h of run.activeParty) {
      if (!h.alive) continue;
      h.currentHp = Math.max(1, h.currentHp - dmg);
    }
    effects.push(`-${dmg} Trap Damage (${spec.damageDiceAll}) across Party`);
  }

  if (spec.tempHpFights) {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (!h.alive) continue;
      h.tempHpFights = { amount: spec.tempHpFights.amount, fightsLeft: spec.tempHpFights.fights };
    }
    effects.push(`+${spec.tempHpFights.amount} Temp HP for ${spec.tempHpFights.fights} Fights`);
  }

  if (spec.stagedBuffAll) {
    for (const h of run.activeParty) {
      if (h.alive && !h.stagedBuffs.includes(spec.stagedBuffAll)) {
        h.stagedBuffs.push(spec.stagedBuffAll);
      }
    }
    effects.push(`Staged Party Buff: ${spec.stagedBuffAll.replace(/_/g, ' ')}`);
  }

  if (spec.cleansePatron) {
    const darkIdx = run.blessings.findIndex((id) => BLESSINGS[id]?.sacrificial);
    if (darkIdx >= 0) {
      const removed = BLESSINGS[run.blessings[darkIdx]];
      run.blessings.splice(darkIdx, 1);
      effects.push(`Cleansed Sacrificial Pact: ${removed?.name ?? 'Dark Pact'}`);
    } else {
      effects.push('No Sacrificial Pact active — Altar blessed party with +1 Inspiration');
      run.inspiration.cur = Math.min(run.inspiration.max, run.inspiration.cur + 1);
    }
  }

  if (spec.inspirationDelta && spec.inspirationDelta > 0) {
    run.inspiration.cur = Math.min(
      run.inspiration.max,
      run.inspiration.cur + spec.inspirationDelta,
    );
    effects.push(`+${spec.inspirationDelta} DM Inspiration`);
  }

  if (spec.rerollNextTwoRows) {
    const count = rerollNextTwoMapRows(run.actMap, rng, run.seenEventIds);
    effects.push(`Rerolled ${count} Upcoming Map Nodes`);
  }

  if (spec.gambleAlchemist) {
    if (rng.chance() < 0.5) {
      for (const h of run.activeParty) {
        if (!h.alive) continue;
        const primary = CLASS_SPECS[h.classId].primaryStat;
        h.stats[primary] = Math.min(20, h.stats[primary] + 1);
        const sheet = computeEffectiveSheet(h, run.blessings);
        h.maxHp = sheet.maxHp;
      }
      narrative = 'Golden fire surges harmlessly through every hero—permanently granting +1 Primary Ability Score across the party!';
      effects.push('+1 Primary Stat (Permanent, All Active Heroes!)');
    } else {
      for (const h of run.activeParty) {
        if (!h.alive) continue;
        h.currentHp = Math.max(1, h.currentHp - 15);
      }
      narrative = 'Caustic bile erupts from the vial! Every hero suffers 15 Acid damage.';
      effects.push('-15 Acid Damage across Party');
      passed = false;
    }
  }

  if (spec.grantLegendaryRecruit) {
    const ownedLegends = [...run.activeParty, ...run.bench]
      .map((h) => h.legendaryTemplateId)
      .filter((x): x is string => Boolean(x));
    const hero = generateLegendaryHero(rng, getPartyLevel(run.activeParty), ownedLegends);
    if (run.activeParty.length < 4) run.activeParty.push(hero);
    else if (run.bench.length < 2) run.bench.push(hero);
    else run.bench[run.bench.length - 1] = hero;
    effects.push(`Recruited Legendary Hero: ${hero.name}, ${hero.epithet} (+${hero.bonusFeat})`);
  }

  if (spec.unweightedGearCount && spec.unweightedGearCount > 0) {
    const roll = rollStsGearBatch(
      rng,
      'event',
      spec.unweightedGearCount,
      run.rarePityOffset ?? STS_INITIAL_RARE_OFFSET,
      run.partyPack.map((i) => i.id),
      spec.unweightedMinRarity,
    );
    run.rarePityOffset = roll.nextOffset;
    for (const item of roll.items) {
      run.partyPack.push(item);
      droppedItem = item;
      effects.push(`Found ${item.name} (${item.rarity.toUpperCase()})`);
    }
  } else if (spec.grantGearRarity && spec.grantGearRarity.length > 0) {
    const item = pickRandomGear(
      rng,
      spec.grantGearRarity,
      1,
      run.partyPack.map((i) => i.id),
    )[0];
    if (item) {
      run.partyPack.push(item);
      droppedItem = item;
      effects.push(`Found ${item.name} (${item.rarity.toUpperCase()})`);
    }
  }

  if (spec.grantConsumableId) {
    const msg = grantConsumableToRun(run, spec.grantConsumableId);
    if (msg) effects.push(msg);
  }
  if (spec.grantConsumableIds) {
    for (const cid of spec.grantConsumableIds) {
      const msg = grantConsumableToRun(run, cid);
      if (msg) effects.push(msg);
    }
  }

  if (spec.refillSlotsAll) {
    for (const h of [...run.activeParty, ...run.bench]) {
      if (!h.alive) continue;
      h.currentSlots = getSlotsForClassLevel(h.classId, h.level, h.subclassName, run.blessings);
      h.classCharges = getDefaultClassCharges(h.classId, h.level, h.subclassName, h.stats.cha, run.blessings);
    }
    effects.push('All Spell Slots & Class Charges Fully Restored');
  }

  if (spec.statBoostRandomHero) {
    const living = run.activeParty.filter((h) => h.alive);
    if (living.length > 0) {
      const target = living[Math.floor(rng.chance() * living.length)];
      const statKey: AbilityScore =
        spec.statBoostRandomHero.stat === 'primary'
          ? CLASS_SPECS[target.classId].primaryStat
          : spec.statBoostRandomHero.stat;
      const before = target.stats[statKey];
      target.stats[statKey] = Math.max(3, Math.min(20, before + spec.statBoostRandomHero.delta));
      const sheet = computeEffectiveSheet(target, run.blessings);
      target.maxHp = sheet.maxHp;
      target.currentHp = Math.min(target.maxHp, target.currentHp + Math.max(0, target.maxHp - sheet.maxHp));
      const sign = spec.statBoostRandomHero.delta >= 0 ? '+' : '';
      effects.push(`${target.name}: ${sign}${spec.statBoostRandomHero.delta} ${statKey.toUpperCase()} (${before} → ${target.stats[statKey]})`);
    }
  }

  if (spec.grantRandomFeatOneHero) {
    const living = run.activeParty.filter((h) => h.alive);
    if (living.length > 0) {
      const target = living[Math.floor(rng.chance() * living.length)];
      const avail = CAMP_FEAT_POOL.filter((f) => !target.campFeats.includes(f.id));
      if (avail.length > 0) {
        const picked = avail[Math.floor(rng.chance() * avail.length)];
        target.campFeats.push(picked.id);
        const sheet = computeEffectiveSheet(target, run.blessings);
        target.maxHp = sheet.maxHp;
        target.currentHp = Math.min(target.maxHp, target.currentHp + (picked.id === 'Tough' ? target.level * 2 : 0));
        effects.push(`${target.name} mastered Bonus Feat: ${picked.label}!`);
      } else {
        run.gold += 25;
        effects.push('+25 Gold (all Feats mastered)');
      }
    }
  }

  if (spec.upgradeRandomPackItem) {
    const upgradableIdx = run.partyPack.findIndex((it) => it.rarity !== 'legendary');
    if (upgradableIdx >= 0) {
      const oldIt = run.partyPack[upgradableIdx];
      const nextR = getNextHigherRarity(oldIt.rarity);
      const replacement = pickRandomGear(
        rng,
        [nextR],
        1,
        [oldIt.id, ...run.partyPack.map((i) => i.id)],
      )[0];
      if (replacement) {
        run.partyPack[upgradableIdx] = replacement;
        droppedItem = replacement;
        effects.push(`Reforged ${oldIt.name} → ${replacement.name} (${replacement.rarity.toUpperCase()})`);
      } else {
        run.gold += 20;
        effects.push('+20 Gold (relic already peak tier)');
      }
    } else {
      run.gold += 20;
      effects.push('+20 Gold (no upgradable item in Pack)');
    }
  }

  if (spec.grantQuirkOneHero) {
    const living = run.activeParty.filter((h) => h.alive);
    const quirkDef = HERO_QUIRKS[spec.grantQuirkOneHero];
    if (living.length > 0 && quirkDef) {
      const target = living[Math.floor(rng.chance() * living.length)];
      if (!target.quirks) target.quirks = [];
      if (!target.quirks.includes(quirkDef.id)) {
        target.quirks.push(quirkDef.id);
        const sheet = computeEffectiveSheet(target, run.blessings);
        target.maxHp = sheet.maxHp;
        target.currentHp = Math.min(target.currentHp, target.maxHp);
        effects.push(`${target.name} gained Quirk: ${quirkDef.name} (${quirkDef.summary})`);
      } else {
        effects.push(`${target.name} already bears ${quirkDef.name} (+80 XP instead)`);
        target.xp += 80;
      }
    }
  }

  if (spec.grantMutatingRelic) {
    run.mutatingRelic = {
      name: spec.grantMutatingRelic.name,
      fightsRemaining: spec.grantMutatingRelic.fightsRemaining,
    };
    effects.push(
      `Claimed ${spec.grantMutatingRelic.name} (hatches into a Golden Legendary after ${spec.grantMutatingRelic.fightsRemaining} victories!)`,
    );
  }

  if (spec.transformNextSkirmishTo) {
    const curNode = run.actMap.nodes.find((n) => n.id === run.activeNodeId);
    const curRank = curNode?.rank ?? 0;
    const candidate = run.actMap.nodes.find(
      (n) => !run.actMap.visitedNodeIds.includes(n.id) && n.rank > curRank && n.type === 'combat',
    );
    if (candidate) {
      if (spec.transformNextSkirmishTo === 'elite') {
        candidate.type = 'elite';
        candidate.label = 'Transmuted Elite Hunt';
        candidate.encounterId = run.act === 3 ? 'act3_elite' : run.act === 2 ? 'act2_elite' : 'elite_pack';
        effects.push(`Map Transmuted: Rank ${candidate.rank} Skirmish → High-XP Elite Hunt!`);
      } else {
        candidate.type = 'campfire';
        candidate.label = 'Hidden Sanctuary Camp';
        candidate.encounterId = undefined;
        effects.push(`Map Transmuted: Rank ${candidate.rank} Skirmish → Hidden Sanctuary Camp!`);
      }
    } else {
      run.gold += 20;
      effects.push('+20 Gold (no upcoming Skirmish to transmute)');
    }
  }

  if (spec.rerollOneHeroSubclass) {
    const living = run.activeParty.filter((h) => h.alive);
    if (living.length > 0) {
      const target = living[Math.floor(rng.chance() * living.length)];
      const subs = (CLASS_SUBCLASSES[target.classId] ?? []).filter((s) => s !== target.subclassName);
      if (subs.length > 0) {
        const nextSub = subs[Math.floor(rng.chance() * subs.length)];
        swapStarterSubclass(target, nextSub, run.blessings);
        effects.push(`${target.name} underwent a Subclass Epiphany → ${nextSub}!`);
      }
    }
  }

  if (spec.triggerEncounterId) {
    run.pendingEventEncounterReward = {
      minRarity: spec.encounterRewardMinRarity ?? 'uncommon',
      nodeId: run.activeNodeId,
    };
    effects.push(`Ambush Battle: ${spec.triggerEncounterId.replace(/_/g, ' ')}`);
  }

  return {
    ok: true,
    passed,
    autoPassed,
    heroName,
    roll,
    bonus,
    total,
    dc: choice.dc,
    skillLabel: choice.skillLabel,
    affinity,
    affinityMatched,
    rolledWithAdvantage,
    narrative,
    effectsSummary: effects,
    triggeredEncounterId: spec.triggerEncounterId,
    droppedItem,
  };
}
