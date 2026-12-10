import { SeededRng } from './dice.ts';
import type { AbilityScore, StatusKind, Unit, Vec2 } from './types.ts';

export function mod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Playable combat arena bounds sized strictly inside the 3D camera frustum
 * and safe-zone HUD margins so units never walk, kite, or knock back off screen.
 */
export const ARENA_BOUNDS = {
  minX: -38,
  maxX: 38,
  minY: -17,
  maxY: 17,
  heroStageMinX: 4,
  heroStageMaxX: 36,
} as const;

export function clampToArena(pos: Vec2, margin = 0): Vec2 {
  return {
    x: clamp(pos.x, ARENA_BOUNDS.minX + margin, ARENA_BOUNDS.maxX - margin),
    y: clamp(pos.y, ARENA_BOUNDS.minY + margin, ARENA_BOUNDS.maxY - margin),
  };
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function edgeDistance(a: Unit, b: Unit): number {
  return Math.max(0, dist(a.pos, b.pos) - a.radius - b.radius);
}

export function edgeDistanceToPoint(u: Unit, pt: Vec2): number {
  return Math.max(0, dist(u.pos, pt) - u.radius);
}

export function hasStatus(unit: Unit, kind: StatusKind): boolean {
  return unit.statuses.some((s) => s.kind === kind);
}

export function isConscious(unit: Unit): boolean {
  return (
    unit.state !== 'downed' &&
    unit.state !== 'stable' &&
    unit.state !== 'dead' &&
    unit.hp > 0
  );
}

export function isTargetableAlive(unit: Unit): boolean {
  return unit.state !== 'dead';
}

export function effectiveAc(unit: Unit): number {
  let ac = unit.ac;
  if (hasStatus(unit, 'hasted')) ac += 2;
  if (hasStatus(unit, 'shielded')) ac += 5;
  if (unit.alignment && (unit.alignment.law === 'neutral' || unit.alignment.moral === 'neutral')) {
    ac += 1;
  }
  return ac;
}

export function getUnitMeleeReach(unit: Unit): number {
  let reach = 5;
  for (const ab of unit.abilities) {
    if (ab.reachFt > reach) reach = ab.reachFt;
  }
  return reach;
}

export function hasHostileWithinEdge(unit: Unit, units: Unit[], rangeFt: number): boolean {
  for (const other of units) {
    if (other.team !== unit.team && isConscious(other)) {
      if (edgeDistance(unit, other) <= rangeFt) return true;
    }
  }
  return false;
}

export function hasAllyWithinEdgeOf(
  attacker: Unit,
  target: Unit,
  units: Unit[],
  rangeFt: number,
): boolean {
  for (const other of units) {
    if (
      other.id !== attacker.id &&
      other.team === attacker.team &&
      isConscious(other) &&
      edgeDistance(other, target) <= rangeFt
    ) {
      return true;
    }
  }
  return false;
}

export function computeAttackAdvantage(
  attacker: Unit,
  target: Unit,
  isRanged: boolean,
  units: Unit[],
): 'adv' | 'dis' | 'normal' {
  let adv = false;
  let dis = false;

  if (hasStatus(target, 'restrained')) adv = true;
  if (hasStatus(target, 'stunned')) adv = true;
  if (hasStatus(attacker, 'invisible')) adv = true;
  if (attacker.team === 'hero' && target.justiceMarked) adv = true;
  if (hasStatus(target, 'prone')) {
    if (!isRanged) adv = true;
    else dis = true;
  }
  if (attacker.visualKind === 'dire_wolf' && hasAllyWithinEdgeOf(attacker, target, units, 5)) {
    adv = true; // Pack Tactics
  }
  if (
    !isRanged &&
    attacker.enemyTraits?.includes('pack_frenzy') &&
    hasAllyWithinEdgeOf(attacker, target, units, 10)
  ) {
    adv = true; // Pack Frenzy melee advantage
  }

  if (hasStatus(attacker, 'restrained')) dis = true;
  if (hasStatus(attacker, 'prone')) dis = true;
  if (hasStatus(attacker, 'poisoned')) dis = true;
  if (hasStatus(attacker, 'frightened')) dis = true;
  if (attacker.nonProficientArmor) dis = true;
  if (hasStatus(target, 'dodging')) dis = true;
  if (hasStatus(target, 'invisible')) dis = true;
  if (target.attackersDisadvantage) dis = true;
  if (isRanged && !attacker.ignoreRangedMeleeDisadv && hasHostileWithinEdge(attacker, units, 5)) {
    dis = true;
  }

  if (adv && dis) return 'normal';
  if (adv) return 'adv';
  if (dis) return 'dis';
  return 'normal';
}

export interface AttackRollResult {
  rolls: number[];
  kept: number;
  blessBonus: number;
  bonus: number;
  total: number;
  ac: number;
  advState: 'adv' | 'dis' | 'normal';
  result: 'hit' | 'miss' | 'crit' | 'nat1';
}

export function rollAttack(
  rng: SeededRng,
  attacker: Unit,
  target: Unit,
  bonus: number,
  isRanged: boolean,
  critMin: number,
  units: Unit[],
): AttackRollResult {
  const advState = computeAttackAdvantage(attacker, target, isRanged, units);
  const { rolls, kept } = rng.d20(advState);
  let blessBonus = 0;
  if (hasStatus(attacker, 'blessed')) blessBonus += rng.d(4);
  if (hasStatus(attacker, 'leadership')) blessBonus += rng.d(4);

  let auraAc = 0;
  for (const ally of units) {
    if (
      ally.id !== target.id &&
      ally.team === target.team &&
      isConscious(ally) &&
      ally.auraAllyAc &&
      dist(ally.pos, target.pos) <= 18
    ) {
      auraAc += ally.auraAllyAc;
    }
  }
  const ac = effectiveAc(target) + auraAc;
  const total = kept + bonus + blessBonus;

  let result: AttackRollResult['result'];
  if (kept === 1) {
    result = 'nat1';
  } else if (kept >= critMin) {
    result = 'crit';
  } else if (total >= ac) {
    result = 'hit';
  } else {
    result = 'miss';
  }

  return { rolls, kept, blessBonus, bonus, total, ac, advState, result };
}

export interface SaveRollResult {
  roll: number;
  blessBonus: number;
  bonus: number;
  total: number;
  dc: number;
  success: boolean;
}

export function rollSave(
  rng: SeededRng,
  unit: Unit,
  ability: AbilityScore,
  dc: number,
  isConcentration = false,
  isSpell = false,
): SaveRollResult {
  let bonus = mod(unit.stats[ability]) + (unit.saveProfs.includes(ability) ? unit.prof : 0);
  if (unit.alignment?.law === 'lawful') bonus += 1;
  if (unit.itemSaveBonus) bonus += unit.itemSaveBonus;
  const hasConcAdv =
    isConcentration &&
    (unit.concAdvantage ||
      Boolean(unit.feats?.some((f) => f === 'War Caster' || f.startsWith('War Caster'))));
  const hasSpellWardAdv = isSpell && Boolean(unit.enemyTraits?.includes('anti_mage_ward'));
  const advMode =
    unit.nonProficientArmor && (ability === 'str' || ability === 'dex')
      ? 'dis'
      : hasConcAdv || hasSpellWardAdv || (ability === 'dex' && hasStatus(unit, 'hasted'))
        ? 'adv'
        : 'normal';
  const { kept } = rng.d20(advMode);
  const blessBonus = hasStatus(unit, 'blessed') ? rng.d(4) : 0;
  const total = kept + bonus + blessBonus;
  return {
    roll: kept,
    blessBonus,
    bonus,
    total,
    dc,
    success: total >= dc,
  };
}

export function pointInCone(
  origin: Vec2,
  dir: Vec2,
  radius: number,
  angleDeg: number,
  targetPos: Vec2,
  targetRadius: number,
): boolean {
  const dx = targetPos.x - origin.x;
  const dy = targetPos.y - origin.y;
  const d = Math.hypot(dx, dy);
  if (d > radius + targetRadius) return false;
  if (d < 0.001) return true;

  const dirLen = Math.hypot(dir.x, dir.y) || 1;
  const nx = dir.x / dirLen;
  const ny = dir.y / dirLen;
  const tx = dx / d;
  const ty = dy / d;
  const dot = clamp(nx * tx + ny * ty, -1, 1);
  const halfAngle = ((angleDeg * Math.PI) / 180) * 0.5;
  const angle = Math.acos(dot);
  return angle <= halfAngle + Math.asin(clamp(targetRadius / Math.max(d, targetRadius), 0, 1)) * 0.4;
}
