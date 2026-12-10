import { TRAITS } from '../data/traits.ts';
import {
  ARENA_BOUNDS,
  clamp,
  clampToArena,
  dist,
  edgeDistance,
  edgeDistanceToPoint,
  hasHostileWithinEdge,
  hasStatus,
  isConscious,
  pointInCone,
} from './rules5e.ts';
import type {
  AbilityDef,
  AIOptionScore,
  ResourceStance,
  RngLike,
  Summon,
  Unit,
  Vec2,
} from './types.ts';

function noiseFor(unit: Unit, rng: RngLike): number {
  if (unit.alignment?.law === 'lawful') return 0.85 + 0.3 * rng.chance();
  if (unit.alignment?.law === 'chaotic') return 0.6 + 0.8 * rng.chance();
  return 0.75 + 0.5 * rng.chance();
}

export interface CandidateAction {
  abilityId: string;
  abilityName: string;
  economy: 'action' | 'bonus';
  targetId?: string;
  targetName?: string;
  point?: Vec2;
  dir?: Vec2;
  weight: number;
  isNone?: boolean;
  isSummonAttack?: boolean;
  summonId?: string;
  isBeltSlot?: 0 | 1;
}

export interface AIDecisionResult {
  chosen: CandidateAction | null;
  topOptions: AIOptionScore[];
}

function getAllEnemies(unit: Unit, units: Unit[]): Unit[] {
  return units.filter((u) => u.team !== unit.team && isConscious(u));
}

function getAllAllies(unit: Unit, units: Unit[], includeDowned = false): Unit[] {
  return units.filter(
    (u) =>
      u.team === unit.team &&
      u.state !== 'dead' &&
      u.state !== 'stable' &&
      (includeDowned ? u.hp >= 0 : isConscious(u)),
  );
}

function hasResources(
  unit: Unit,
  ab: AbilityDef,
  units: Unit[],
  resourceStance: ResourceStance = 'balanced',
): boolean {
  if (ab.kind === 'spell' && unit.nonProficientArmor) return false;
  if (ab.slotLevel >= 1 && ab.slotLevel <= 6) {
    const pool = unit.slots[ab.slotLevel as 1 | 2 | 3 | 4 | 5 | 6];
    if (!pool || pool.cur <= 0) return false;
    // Cantrips & Steel Only stance: conserve spell slots unless an ally is downed/critical (<20% HP) and this is a heal!
    if (unit.team === 'hero' && resourceStance === 'conserve') {
      const emergencyHeal =
        ab.tags.includes('heal') &&
        units.some(
          (a) =>
            a.team === 'hero' &&
            (a.state === 'downed' || (isConscious(a) && a.hp < a.maxHp * 0.2)),
        );
      if (!emergencyHeal) return false;
    }
  }
  if (ab.chargeKey && unit.classCharges) {
    const ch = unit.classCharges[ab.chargeKey];
    if (ch && ch.cur <= 0) return false;
    if (unit.team === 'hero' && resourceStance === 'conserve' && ab.restType === 'long') {
      return false;
    }
  }
  if (ab.perFightLimit !== undefined) {
    const used = unit.perFightUses[ab.id] ?? 0;
    if (used >= ab.perFightLimit) return false;
  }
  const nextTurn = unit.turnsTaken + 1;
  if (ab.minTurn !== undefined && nextTurn < ab.minTurn) return false;
  if (ab.cooldownTurns !== undefined && unit.abilityLastTurn[ab.id] !== undefined) {
    if (nextTurn - unit.abilityLastTurn[ab.id] < ab.cooldownTurns) return false;
  }
  return true;
}

function isEngagedByEnemy(unit: Unit, units: Unit[]): boolean {
  return hasHostileWithinEdge(unit, units, 6);
}

function countAlliesEngaging(unit: Unit, target: Unit, units: Unit[]): number {
  let count = 0;
  for (const u of units) {
    if (u.id !== unit.id && u.team === unit.team && isConscious(u)) {
      if (edgeDistance(u, target) <= 6) count++;
    }
  }
  return count;
}

function findMostHurtAlly(unit: Unit, units: Unit[]): Unit | null {
  let best: Unit | null = null;
  let minFrac = 1;
  for (const u of units) {
    if (u.team === unit.team && u.state !== 'dead' && u.state !== 'stable') {
      const frac = u.hp / Math.max(1, u.maxHp);
      if (frac < minFrac) {
        minFrac = frac;
        best = u;
      }
    }
  }
  return best;
}

function findThreatToAlly(ally: Unit, enemies: Unit[]): Unit | null {
  let closest: Unit | null = null;
  let bestD = Infinity;
  for (const e of enemies) {
    const d = edgeDistance(ally, e);
    if (d < bestD) {
      bestD = d;
      closest = e;
    }
  }
  return bestD <= 12 ? closest : null;
}

function computeBestCircleAoE(
  caster: Unit,
  ab: AbilityDef,
  enemies: Unit[],
  allies: Unit[],
): { point: Vec2; enemiesHit: number; alliesHit: number } | null {
  if (enemies.length === 0 || !ab.aoe) return null;
  const radius = ab.aoe.radius;
  const trait = TRAITS[caster.trait];
  const ffSlope = trait.friendlyFireSlope ?? 0.6;
  const ffFloor = trait.friendlyFireFloor ?? 0.05;

  const candidates: Vec2[] = [];
  for (const e of enemies) {
    candidates.push({ x: e.pos.x, y: e.pos.y });
  }
  for (let i = 0; i < enemies.length; i++) {
    for (let j = i + 1; j < enemies.length; j++) {
      candidates.push({
        x: (enemies[i].pos.x + enemies[j].pos.x) * 0.5,
        y: (enemies[i].pos.y + enemies[j].pos.y) * 0.5,
      });
    }
  }

  let bestScore = -1;
  let best: { point: Vec2; enemiesHit: number; alliesHit: number } | null = null;

  for (const pt of candidates) {
    let eHit = 0;
    let aHit = 0;
    for (const e of enemies) {
      if (dist(pt, e.pos) <= radius + e.radius * 0.5) eHit++;
    }
    if (eHit === 0) continue;
    for (const a of allies) {
      if (dist(pt, a.pos) <= radius + a.radius * 0.5) aHit++;
    }
    const eMult = 1 + 0.6 * (eHit - 1);
    const aMult = Math.max(ffFloor, 1 - ffSlope * aHit);
    const rangePenalty = edgeDistanceToPoint(caster, pt) <= ab.rangeFt ? 1 : 0.6;
    const score = eMult * aMult * rangePenalty;
    if (score > bestScore) {
      bestScore = score;
      best = { point: pt, enemiesHit: eHit, alliesHit: aHit };
    }
  }
  return best;
}

function computeBestConeAoE(
  caster: Unit,
  ab: AbilityDef,
  enemies: Unit[],
): { dir: Vec2; targetId: string; enemiesHit: number } | null {
  if (enemies.length === 0 || !ab.aoe) return null;
  const radius = ab.aoe.radius;
  const angleDeg = ab.aoe.angleDeg ?? 120;

  let bestHit = -1;
  let best: { dir: Vec2; targetId: string; enemiesHit: number } | null = null;

  for (const e of enemies) {
    const dx = e.pos.x - caster.pos.x;
    const dy = e.pos.y - caster.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    const dir = { x: dx / len, y: dy / len };
    let hits = 0;
    for (const other of enemies) {
      if (pointInCone(caster.pos, dir, radius, angleDeg, other.pos, other.radius)) {
        hits++;
      }
    }
    const distBonus = edgeDistance(caster, e) <= radius ? 1 : 0;
    const score = hits * 10 + distBonus;
    if (score > bestHit && hits > 0) {
      bestHit = score;
      best = { dir, targetId: e.id, enemiesHit: hits };
    }
  }

  if (!best && enemies.length > 0) {
    // Allow boss to walk toward closest hero to execute cone
    let closest = enemies[0];
    let minD = edgeDistance(caster, closest);
    for (const e of enemies) {
      const d = edgeDistance(caster, e);
      if (d < minD) {
        minD = d;
        closest = e;
      }
    }
    const dx = closest.pos.x - caster.pos.x;
    const dy = closest.pos.y - caster.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    best = { dir: { x: dx / len, y: dy / len }, targetId: closest.id, enemiesHit: 1 };
  }

  return best;
}

function getTraitTagMultiplier(unit: Unit, ab: AbilityDef): number {
  const trait = TRAITS[unit.trait];
  let mult = 1;
  for (const tag of ab.tags) {
    const tagMult = trait.tagMultipliers[tag];
    if (tagMult !== undefined) {
      mult *= tagMult;
    }
  }
  if (unit.aiBias === 'aggressive') {
    if (ab.tags.includes('damage') || ab.tags.includes('aoe') || ab.tags.includes('finisher')) {
      mult *= 1.35;
    } else if (ab.tags.includes('defensive')) {
      mult *= 0.8;
    }
  } else if (unit.aiBias === 'protective') {
    if (ab.tags.includes('heal') || ab.tags.includes('buff') || ab.tags.includes('defensive') || ab.tags.includes('peel')) {
      mult *= 1.4;
    }
  }
  // Keep Glory Hound's combined damage+summon from stacking too wildly on Spiritual Weapon
  if (unit.trait === 'glory_hound' && ab.tags.includes('summon') && ab.tags.includes('damage')) {
    mult = 1.45;
  }
  if (ab.tags.includes('highSlot')) {
    if (unit.turnsTaken < 2 && trait.highSlotEarlyMult !== undefined) {
      mult *= trait.highSlotEarlyMult;
    } else if (trait.highSlotLateMult !== undefined) {
      mult *= trait.highSlotLateMult;
    }
  }
  return mult;
}

function scoreAbilityCandidate(
  unit: Unit,
  ab: AbilityDef,
  units: Unit[],
  rng: RngLike,
): CandidateAction | null {
  const enemies = getAllEnemies(unit, units);
  const alliesConscious = getAllAllies(unit, units, false);
  const alliesAll = getAllAllies(unit, units, true);
  const trait = TRAITS[unit.trait];

  if (ab.targeting === 'enemy') {
    if (enemies.length === 0) return null;

    // Special: Rogue thrown dagger suppressed when enemy already within 15 ft
    const enemyWithin15 = enemies.some((e) => edgeDistance(unit, e) <= 15);

    let bestTarget: Unit | null = null;
    let bestWeight = -1;

    for (const target of enemies) {
      let w = ab.baseWeight;
      const dmgNorm = ab.avgDmg > 0 ? ab.avgDmg / 8 : 1;
      w *= dmgNorm;

      // Finisher check
      if (ab.tags.includes('finisher') && ab.avgDmg > 0 && target.hp <= ab.avgDmg) {
        w *= 1.5;
      }

      // Tactical damage-type awareness (exploit weaknesses, avoid immunities)
      if (ab.damageType) {
        if (target.immunities?.includes(ab.damageType)) {
          w *= 0.12;
        } else if (target.resistances?.includes(ab.damageType)) {
          w *= 0.65;
        } else if (target.vulnerabilities?.includes(ab.damageType)) {
          w *= 1.65;
        }
      }

      // Trait multipliers
      w *= getTraitTagMultiplier(unit, ab);

      // Opportunist bonus
      const engagedByAlly = countAlliesEngaging(unit, target, units) > 0;
      const belowHalf = target.hp <= target.maxHp * 0.5;
      if (trait.allyEngagedOrLowHpMult !== undefined && (engagedByAlly || belowHalf)) {
        w *= trait.allyEngagedOrLowHpMult;
      }

      // Stalwart peel bonus
      if (trait.peelMult !== undefined && ab.tags.includes('peel')) {
        const hurtAlly = findMostHurtAlly(unit, units);
        if (hurtAlly && hurtAlly.hp < hurtAlly.maxHp * 0.7) {
          const threat = findThreatToAlly(hurtAlly, enemies);
          if (threat && threat.id === target.id) {
            w *= trait.peelMult;
          }
        }
      }

      // Archetype target preferences
      if (unit.archetype === 'sniper') {
        const acFactor = clamp(1.8 - (target.ac - 12) * 0.12, 0.7, 1.8);
        w *= acFactor;
        if (target.concentration) w *= 2.0;
      } else if (unit.archetype === 'flanker') {
        const acHpScore = clamp(2.0 - (target.ac - 12) * 0.1, 0.8, 2.0);
        w *= acHpScore;
        if (target.hp < target.maxHp * 0.6) w *= 1.3;
      } else if (unit.archetype === 'leader') {
        const alliesNear = countAlliesEngaging(unit, target, units);
        if (alliesNear > 0) w *= 1 + 0.4 * alliesNear;
      }

      // Range feasibility
      const d = edgeDistance(unit, target);
      const inRange = d <= ab.rangeFt;
      w *= inRange ? 1.0 : 0.6;

      if (ab.id === 'thrown_dagger' && enemyWithin15) {
        w *= 0.05;
      }

      // Slot conservation
      if (ab.slotLevel > 0 && !trait.ignoreSlotConservation) {
        w *= Math.max(0.3, 1 - 0.12 * ab.slotLevel);
      }

      // Concentration swap penalty
      if (ab.concentration && unit.concentration) {
        w *= trait.concDropPenalty ?? 0.3;
      }

      if (w > bestWeight) {
        bestWeight = w;
        bestTarget = target;
      }
    }

    if (!bestTarget || bestWeight <= 0) return null;
    const noise = noiseFor(unit, rng);
    return {
      abilityId: ab.id,
      abilityName: ab.name,
      economy: ab.economy === 'bonus' ? 'bonus' : 'action',
      targetId: bestTarget.id,
      targetName: bestTarget.name,
      weight: bestWeight * noise,
    };
  }

  if (ab.targeting === 'ally') {
    if (ab.tags.includes('heal')) {
      // Only heal if an ally is below 60% HP (or downed)
      const injured = alliesAll.filter((a) => a.hp < a.maxHp * 0.6 || a.state === 'downed');
      if (injured.length === 0) return null;

      let bestTarget: Unit | null = null;
      let bestWeight = -1;

      for (const ally of injured) {
        const hpFrac = clamp(ally.hp / Math.max(1, ally.maxHp), 0, 1);
        let w = ab.baseWeight;
        w *= 1 + 4 * (1 - hpFrac);
        if (ally.state === 'downed') w *= 3.0;
        w *= getTraitTagMultiplier(unit, ab);

        if (trait.lowAllyHealBoost && hpFrac < 0.4) {
          w *= trait.lowAllyHealBoost;
        }
        if (unit.healWeightMult) {
          w *= unit.healWeightMult;
        }

        // Enemy Shaman heals allies under 50%
        if (unit.team === 'enemy' && hpFrac >= 0.5) continue;

        const d = edgeDistance(unit, ally);
        w *= d <= ab.rangeFt ? 1.0 : 0.6;
        if (ab.slotLevel > 0 && !trait.ignoreSlotConservation) {
          w *= Math.max(0.3, 1 - 0.12 * ab.slotLevel);
        }
        if (w > bestWeight) {
          bestWeight = w;
          bestTarget = ally;
        }
      }
      if (!bestTarget || bestWeight <= 0) return null;
      const noise = noiseFor(unit, rng);
      return {
        abilityId: ab.id,
        abilityName: ab.name,
        economy: ab.economy === 'bonus' ? 'bonus' : 'action',
        targetId: bestTarget.id,
        targetName: bestTarget.name,
        weight: bestWeight * noise,
      };
    }

    if (ab.id === 'haste') {
      const candidates = alliesConscious.filter((a) => !hasStatus(a, 'hasted'));
      if (candidates.length === 0) return null;

      let bestTarget: Unit | null = null;
      let bestWeight = -1;
      for (const ally of candidates) {
        let w = ab.baseWeight;
        w *= getTraitTagMultiplier(unit, ab);
        if (
          ally.visualKind === 'fighter' ||
          ally.visualKind === 'barbarian' ||
          ally.visualKind === 'paladin' ||
          ally.visualKind === 'rogue' ||
          ally.visualKind === 'monk' ||
          ally.visualKind === 'ranger'
        ) {
          w *= 2.2;
        } else if (
          ally.visualKind === 'cleric' ||
          ally.visualKind === 'druid' ||
          ally.visualKind === 'bard'
        ) {
          w *= 0.6;
        } else {
          w *= 0.2;
        }
        const d = edgeDistance(unit, ally);
        w *= d <= ab.rangeFt ? 1.0 : 0.6;
        if (ab.slotLevel > 0 && !trait.ignoreSlotConservation) {
          w *= Math.max(0.3, 1 - 0.12 * ab.slotLevel);
        }
        if (ab.concentration && unit.concentration) {
          w *= trait.concDropPenalty ?? 0.3;
        }
        if (w > bestWeight) {
          bestWeight = w;
          bestTarget = ally;
        }
      }
      if (!bestTarget || bestWeight <= 0) return null;
      const noise = noiseFor(unit, rng);
      return {
        abilityId: ab.id,
        abilityName: ab.name,
        economy: 'action',
        targetId: bestTarget.id,
        targetName: bestTarget.name,
        weight: bestWeight * noise,
      };
    }
  }

  if (ab.targeting === 'multi-ally') {
    const statusKind = ab.effect === 'leadership' ? 'leadership' : 'blessed';
    const unbuffed = alliesConscious.filter(
      (a) => !hasStatus(a, statusKind) && edgeDistance(unit, a) <= ab.rangeFt + 15,
    );
    if (unbuffed.length === 0) return null;
    let w = ab.baseWeight * getTraitTagMultiplier(unit, ab);
    w *= Math.min(1.5, 0.7 + 0.3 * unbuffed.length);
    if (ab.slotLevel > 0 && !trait.ignoreSlotConservation) {
      w *= Math.max(0.3, 1 - 0.12 * ab.slotLevel);
    }
    if (ab.concentration && unit.concentration) {
      w *= trait.concDropPenalty ?? 0.3;
    }
    if (w <= 0) return null;
    const noise = noiseFor(unit, rng);
    return {
      abilityId: ab.id,
      abilityName: ab.name,
      economy: ab.economy === 'bonus' ? 'bonus' : 'action',
      targetId: unit.id,
      targetName: 'Party',
      weight: w * noise,
    };
  }

  if (ab.targeting === 'self') {
    if (ab.id === 'second_wind') {
      const missingFrac = 1 - unit.hp / Math.max(1, unit.maxHp);
      if (missingFrac < 0.25) return null;
      const w = ab.baseWeight * (0.5 + 3.5 * missingFrac) * getTraitTagMultiplier(unit, ab);
      const noise = noiseFor(unit, rng);
      return {
        abilityId: ab.id,
        abilityName: ab.name,
        economy: 'bonus',
        targetId: unit.id,
        targetName: unit.name,
        weight: w * noise,
      };
    }
    if (ab.id === 'nimble_escape') {
      if (!isEngagedByEnemy(unit, units)) return null;
      const w = ab.baseWeight * 1.5;
      const noise = noiseFor(unit, rng);
      return {
        abilityId: ab.id,
        abilityName: ab.name,
        economy: 'bonus',
        targetId: unit.id,
        targetName: unit.name,
        weight: w * noise,
      };
    }
    if (ab.id === 'cunning_action') {
      const engaged = isEngagedByEnemy(unit, units);
      if (!engaged && enemies.length === 0) return null;
      const w = (engaged ? ab.baseWeight * 1.3 : ab.baseWeight * 0.45) * getTraitTagMultiplier(unit, ab);
      const noise = noiseFor(unit, rng);
      return {
        abilityId: ab.id,
        abilityName: ab.name,
        economy: 'bonus',
        targetId: unit.id,
        targetName: unit.name,
        weight: w * noise,
      };
    }
  }

  if (ab.targeting === 'point-aoe') {
    const best = computeBestCircleAoE(unit, ab, enemies, alliesConscious);
    if (!best) return null;
    let w = ab.baseWeight;
    if (ab.avgDmg > 0) {
      w *= ab.avgDmg / 8;
    }
    w *= 1 + 0.6 * (best.enemiesHit - 1);
    const ffSlope = trait.friendlyFireSlope ?? 0.6;
    const ffFloor = trait.friendlyFireFloor ?? 0.05;
    w *= Math.max(ffFloor, 1 - ffSlope * best.alliesHit);
    w *= getTraitTagMultiplier(unit, ab);

    const d = edgeDistanceToPoint(unit, best.point);
    w *= d <= ab.rangeFt ? 1.0 : 0.6;
    if (ab.slotLevel > 0 && !trait.ignoreSlotConservation) {
      w *= Math.max(0.3, 1 - 0.12 * ab.slotLevel);
    }
    if (ab.concentration && unit.concentration) {
      w *= trait.concDropPenalty ?? 0.3;
    }
    if (w <= 0) return null;
    const noise = noiseFor(unit, rng);
    return {
      abilityId: ab.id,
      abilityName: ab.name,
      economy: 'action',
      point: best.point,
      targetName: `${best.enemiesHit} foes`,
      weight: w * noise,
    };
  }

  if (ab.targeting === 'cone') {
    const best = computeBestConeAoE(unit, ab, enemies);
    if (!best) return null;
    let w = ab.baseWeight * (ab.avgDmg / 8);
    w *= 1 + 0.55 * (best.enemiesHit - 1);
    const target = enemies.find((e) => e.id === best.targetId);
    const d = target ? edgeDistance(unit, target) : 0;
    w *= d <= (ab.aoe?.radius ?? 18) ? 1.2 : 0.6;
    const noise = noiseFor(unit, rng);
    return {
      abilityId: ab.id,
      abilityName: ab.name,
      economy: 'action',
      targetId: best.targetId,
      dir: best.dir,
      targetName: `${best.enemiesHit} heroes`,
      weight: w * noise,
    };
  }

  return null;
}

function scoreCandidates(
  unit: Unit,
  economy: 'action' | 'bonus',
  units: Unit[],
  summons: Summon[],
  rng: RngLike,
  resourceStance: ResourceStance = 'balanced',
): CandidateAction[] {
  const candidates: CandidateAction[] = [];

  for (const ab of unit.abilities) {
    if (ab.economy !== economy) continue;
    if (unit.vetoedThisTurn.includes(ab.id)) continue;
    if (!hasResources(unit, ab, units, resourceStance)) continue;
    if (unit.suppressMelee && ab.kind === 'weapon' && !ab.isRanged) continue;
    if (unit.cursedLockMelee && ab.kind !== 'weapon') continue;

    // Cannot cast Spiritual Weapon again while one is already active
    if (ab.id === 'spiritual_weapon' && summons.some((s) => s.ownerId === unit.id)) {
      continue;
    }

    // Off-Hand weapon usage frequency (configured at Camp Sites)
    if (ab.id === 'offhand_strike' && unit.offhandFreq === 'never') {
      continue;
    }

    const cand = scoreAbilityCandidate(unit, ab, units, rng);
    if (cand && cand.weight > 0) {
      if (ab.id === 'offhand_strike') {
        const freq = unit.offhandFreq ?? 'balanced';
        const freqMult =
          freq === 'rare' ? 0.35 : freq === 'often' ? 2.4 : freq === 'always' ? 6.0 : 1.0;
        cand.weight *= freqMult;
      }
      if (unit.team === 'hero' && resourceStance === 'unleash' && (ab.slotLevel >= 2 || ab.chargeKey)) {
        cand.weight *= 1.45;
      }
      candidates.push(cand);
    }
  }

  // Active Spiritual Weapon bonus attack + Automatic Hero 2-Slot Quick-Belt Consumables!
  if (economy === 'bonus') {
    const activeSw = summons.find((s) => s.ownerId === unit.id);
    if (activeSw) {
      const enemies = getAllEnemies(unit, units);
      if (enemies.length > 0) {
        let bestEnemy = enemies[0];
        let bestD = dist(activeSw.pos, bestEnemy.pos);
        for (const e of enemies) {
          const d = dist(activeSw.pos, e.pos);
          if (d < bestD || e.hp < bestEnemy.hp * 0.5) {
            bestD = d;
            bestEnemy = e;
          }
        }
        const noise = noiseFor(unit, rng);
        candidates.push({
          abilityId: 'spiritual_weapon_strike',
          abilityName: 'Spiritual Mace Strike',
          economy: 'bonus',
          targetId: bestEnemy.id,
          targetName: bestEnemy.name,
          weight: 12 * noise,
          isSummonAttack: true,
          summonId: activeSw.id,
        });
      }
    }

    // Automatic AI Quick-Belt Consumable Scoring (2-slot Hero Quick-Belt)
    if (unit.team === 'hero' && unit.quickBelt && unit.quickBelt.length > 0) {
      const hpFrac = unit.hp / Math.max(1, unit.maxHp);
      const enemies = getAllEnemies(unit, units);
      const allies = getAllAllies(unit, units, true);
      const stanceMult = resourceStance === 'unleash' ? 1.4 : resourceStance === 'conserve' ? 0.35 : 1.0;

      for (let slotIdx = 0; slotIdx < Math.min(2, unit.quickBelt.length); slotIdx++) {
        const cons = unit.quickBelt[slotIdx];
        if (!cons) continue;
        let w = 0;
        if (cons.effect === 'heal' || cons.effect === 'greater_heal' || cons.effect === 'superior_heal') {
          const thresh = resourceStance === 'conserve' ? 0.25 : 0.48;
          if (hpFrac < thresh) {
            w = 18 * (1.2 - hpFrac) * (hasStatus(unit, 'potion_sickness') ? 0.55 : 1.0);
          }
        } else if (cons.effect === 'antitoxin') {
          if (hasStatus(unit, 'poisoned')) w = 24;
        } else if (cons.effect === 'resist_fire') {
          if (resourceStance !== 'conserve' && !unit.resistances?.includes('fire')) w = 9.5 * stanceMult;
        } else if (cons.effect === 'speed') {
          if (resourceStance !== 'conserve' && !hasStatus(unit, 'hasted')) w = 13 * stanceMult;
        } else if (cons.effect === 'oil_sharpness') {
          if (resourceStance !== 'conserve' && !unit.stagedBuffs?.includes('oil_sharpness')) w = 10 * stanceMult;
        } else if (cons.effect === 'scroll_fireball') {
          if (resourceStance !== 'conserve' && enemies.length >= 2) w = 13.5 * stanceMult;
        } else if (cons.effect === 'scroll_healing') {
          const hurtCount = allies.filter((a) => a.hp < a.maxHp * 0.55 || a.state === 'downed').length;
          if (hurtCount >= 2 || allies.some((a) => a.state === 'downed')) w = 22;
        }
        if (w > 0) {
          candidates.push({
            abilityId: `belt_use_${slotIdx}`,
            abilityName: cons.name,
            economy: 'bonus',
            targetId: unit.id,
            targetName: unit.name,
            weight: w * noiseFor(unit, rng),
            isBeltSlot: slotIdx as 0 | 1,
          });
        }
      }
    }

    // Add "None" option for bonus actions at base 4
    if (candidates.length > 0) {
      candidates.push({
        abilityId: 'bonus_none',
        abilityName: 'Hold Bonus',
        economy: 'bonus',
        weight: 4 * noiseFor(unit, rng),
        isNone: true,
      });
    }
  }

  return candidates;
}

export function chooseAction(
  unit: Unit,
  economy: 'action' | 'bonus',
  units: Unit[],
  summons: Summon[],
  rng: RngLike,
  resourceStance: ResourceStance = 'balanced',
): AIDecisionResult {
  const candidates = scoreCandidates(unit, economy, units, summons, rng, resourceStance);
  if (candidates.length === 0) {
    return { chosen: null, topOptions: [] };
  }

  const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
  if (totalWeight <= 0) {
    return { chosen: null, topOptions: [] };
  }

  const sorted = [...candidates].sort((a, b) => b.weight - a.weight);
  const topOptions: AIOptionScore[] = sorted.slice(0, 3).map((c) => ({
    abilityId: c.abilityId,
    abilityName: c.abilityName,
    targetId: c.targetId,
    targetName: c.targetName,
    weight: Number(c.weight.toFixed(2)),
    pct: Math.round((c.weight / totalWeight) * 100),
  }));

  // Roulette-wheel selection
  let roll = rng.chance() * totalWeight;
  let chosen = candidates[candidates.length - 1];
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) {
      chosen = c;
      break;
    }
  }

  if (chosen.isNone) {
    return { chosen: null, topOptions };
  }
  return { chosen, topOptions };
}

export function previewActionOdds(
  unit: Unit,
  units: Unit[],
  summons: Summon[],
  resourceStance: ResourceStance = 'balanced',
): { action: AIOptionScore[]; bonus: AIOptionScore[] } {
  const stubRng: RngLike = { chance: () => 0.5 };
  const format = (economy: 'action' | 'bonus'): AIOptionScore[] => {
    const cands = scoreCandidates(unit, economy, units, summons, stubRng, resourceStance);
    const total = cands.reduce((acc, c) => acc + c.weight, 0);
    if (total <= 0) return [];
    return [...cands]
      .sort((a, b) => b.weight - a.weight)
      .map((c) => ({
        abilityId: c.abilityId,
        abilityName: c.abilityName,
        targetId: c.targetId,
        targetName: c.targetName,
        weight: Number(c.weight.toFixed(2)),
        pct: Math.round((c.weight / total) * 100),
      }));
  };
  return {
    action: format('action'),
    bonus: format('bonus'),
  };
}

export function predictInitialTarget(unit: Unit, units: Unit[]): string | null {
  const heroes = units.filter((u) => u.team === 'hero' && isConscious(u));
  if (heroes.length === 0) return null;

  let nearest = heroes[0];
  let nearestD = edgeDistance(unit, nearest);
  for (const h of heroes) {
    const d = edgeDistance(unit, h);
    if (d < nearestD) {
      nearestD = d;
      nearest = h;
    }
  }

  switch (unit.archetype) {
    case 'sniper': {
      let lowAc = heroes[0];
      for (const h of heroes) {
        if (h.ac < lowAc.ac) lowAc = h;
      }
      return lowAc.id;
    }
    case 'flanker': {
      let prey = heroes[0];
      let bestScore = Infinity;
      for (const h of heroes) {
        const score = h.ac * 3 + h.hp;
        if (score < bestScore) {
          bestScore = score;
          prey = h;
        }
      }
      return prey.id;
    }
    default:
      return nearest.id;
  }
}

export function computeDesiredPoint(unit: Unit, units: Unit[]): Vec2 {
  const enemies = getAllEnemies(unit, units);
  if (enemies.length === 0) return { ...unit.pos };

  // If unit has a pending action that is out of range, move directly toward its target/point
  if (unit.pendingAction) {
    if (unit.pendingAction.targetId) {
      const tgt = units.find((u) => u.id === unit.pendingAction?.targetId);
      if (tgt && isConscious(tgt)) {
        // Opportunist flank offset when closing into melee
        if (unit.trait === 'opportunist') {
          const engager = units.find(
            (u) => u.id !== unit.id && u.team === unit.team && isConscious(u) && edgeDistance(u, tgt) <= 6,
          );
          if (engager) {
            const dx = tgt.pos.x - engager.pos.x;
            const dy = tgt.pos.y - engager.pos.y;
            const len = Math.hypot(dx, dy) || 1;
            const offset = tgt.radius + unit.radius + 1.5;
            return clampToArena(
              {
                x: tgt.pos.x + (dx / len) * offset,
                y: tgt.pos.y + (dy / len) * offset,
              },
              1,
            );
          }
        }
        return clampToArena(tgt.pos, 1);
      }
    }
    if (unit.pendingAction.point) {
      return clampToArena(unit.pendingAction.point, 1);
    }
  }

  // Nearest conscious enemy
  let nearest = enemies[0];
  let nearestD = edgeDistance(unit, nearest);
  for (const e of enemies) {
    const d = edgeDistance(unit, e);
    if (d < nearestD) {
      nearestD = d;
      nearest = e;
    }
  }

  switch (unit.archetype) {
    case 'frontliner': {
      // Stalwart moves to peel for hurt allies if needed
      const hurtAlly = findMostHurtAlly(unit, units);
      if (hurtAlly && hurtAlly.hp < hurtAlly.maxHp * 0.65) {
        const threat = findThreatToAlly(hurtAlly, enemies);
        if (threat) return clampToArena(threat.pos, 1);
      }
      return clampToArena(nearest.pos, 1);
    }
    case 'bruiser':
      return clampToArena(nearest.pos, 1);
    case 'leader': {
      let best = nearest;
      let mostAllies = -1;
      for (const e of enemies) {
        const c = countAlliesEngaging(unit, e, units);
        if (c > mostAllies) {
          mostAllies = c;
          best = e;
        }
      }
      return clampToArena(best.pos, 1);
    }
    case 'boss':
      return clampToArena(nearest.pos, 1);
    case 'skirmisher': {
      // Rogue: flank opposite an engaging ally around nearest/engaged enemy
      let target = nearest;
      for (const e of enemies) {
        if (countAlliesEngaging(unit, e, units) > 0) {
          target = e;
          break;
        }
      }
      const engager = units.find(
        (u) => u.id !== unit.id && u.team === unit.team && isConscious(u) && edgeDistance(u, target) <= 6,
      );
      if (engager) {
        const dx = target.pos.x - engager.pos.x;
        const dy = target.pos.y - engager.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        const offset = target.radius + unit.radius + 1.5;
        return clampToArena(
          {
            x: target.pos.x + (dx / len) * offset,
            y: target.pos.y + (dy / len) * offset,
          },
          1,
        );
      }
      return clampToArena(target.pos, 1);
    }
    case 'flanker': {
      // Dire Wolves path along outer lanes inside the arena toward lowest AC/HP hero, then dive
      let prey = enemies[0];
      let preyScore = Infinity;
      for (const e of enemies) {
        const s = e.ac * 3 + e.hp;
        if (s < preyScore) {
          preyScore = s;
          prey = e;
        }
      }
      const laneY = unit.pos.y >= 0 ? ARENA_BOUNDS.maxY - 2 : ARENA_BOUNDS.minY + 2;
      if (unit.pos.x < prey.pos.x - 10 && Math.abs(unit.pos.y - prey.pos.y) > 8) {
        return { x: clamp(prey.pos.x, ARENA_BOUNDS.minX + 2, ARENA_BOUNDS.maxX - 2), y: laneY };
      }
      return clampToArena(prey.pos, 1);
    }
    case 'sniper': {
      // Enemy Archers kite inside the visible arena edge (x >= minX + 2)
      if (nearestD < 26) {
        const awayX = clamp(unit.pos.x - 12, ARENA_BOUNDS.minX + 2, -8);
        const awayY = clamp(
          unit.pos.y + (unit.pos.y >= nearest.pos.y ? 8 : -8),
          ARENA_BOUNDS.minY + 2,
          ARENA_BOUNDS.maxY - 2,
        );
        return { x: awayX, y: awayY };
      }
      return {
        x: ARENA_BOUNDS.minX + 4,
        y: clamp(unit.pos.y, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
      };
    }
    case 'support': {
      if (unit.team === 'hero') {
        // Cleric holds ~14 ft behind frontliner inside visible arena
        const fighter = units.find(
          (u) => u.team === 'hero' && u.id !== unit.id && isConscious(u) && u.archetype === 'frontliner',
        );
        if (fighter) {
          return {
            x: clamp(fighter.pos.x + 14, 4, ARENA_BOUNDS.maxX - 3),
            y: clamp(fighter.pos.y - 3, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
          };
        }
        return {
          x: clamp(nearest.pos.x + 20, ARENA_BOUNDS.minX + 4, ARENA_BOUNDS.maxX - 3),
          y: clamp(unit.pos.y, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
        };
      } else {
        // Enemy Shaman holds 12 ft behind nearest friendly bruiser/leader inside visible arena
        const frontline = units.find(
          (u) =>
            u.team === 'enemy' &&
            u.id !== unit.id &&
            isConscious(u) &&
            (u.archetype === 'bruiser' || u.archetype === 'leader'),
        );
        if (frontline) {
          return {
            x: clamp(frontline.pos.x - 12, ARENA_BOUNDS.minX + 2, -8),
            y: clamp(frontline.pos.y, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
          };
        }
        return {
          x: ARENA_BOUNDS.minX + 6,
          y: clamp(unit.pos.y, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
        };
      }
    }
    case 'caster': {
      // Hero Casters stay around x = 32, retreating inside ARENA_BOUNDS if an enemy closes in
      if (nearestD < 22) {
        return {
          x: clamp(unit.pos.x + 12, 8, ARENA_BOUNDS.maxX - 2),
          y: clamp(
            unit.pos.y + (unit.pos.y >= nearest.pos.y ? 8 : -8),
            ARENA_BOUNDS.minY + 2,
            ARENA_BOUNDS.maxY - 2,
          ),
        };
      }
      return {
        x: ARENA_BOUNDS.maxX - 4,
        y: clamp(unit.pos.y, ARENA_BOUNDS.minY + 2, ARENA_BOUNDS.maxY - 2),
      };
    }
  }
}
