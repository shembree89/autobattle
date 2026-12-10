/**
 * Deterministic seeded PRNG (mulberry32) and 5e dice roller.
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 1;
  }

  /** Uniform float in [0, 1) */
  chance(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [1, sides] */
  d(sides: number): number {
    return 1 + Math.floor(this.chance() * sides);
  }

  /** Roll a dice expression like '2d6+3', '1d8', '3d8+4', or '1d4-1' */
  roll(expr: string, doubleDice = false): { total: number; diceRolls: number[]; flat: number } {
    const clean = expr.replace(/\s+/g, '').toLowerCase();
    const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(clean);
    if (!match) {
      const flatOnly = Number(clean);
      return { total: Number.isFinite(flatOnly) ? flatOnly : 0, diceRolls: [], flat: 0 };
    }
    const count = Number(match[1]) * (doubleDice ? 2 : 1);
    const sides = Number(match[2]);
    const flat = match[3] ? Number(match[3]) : 0;
    const diceRolls: number[] = [];
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const r = this.d(sides);
      diceRolls.push(r);
      sum += r;
    }
    return { total: Math.max(0, sum + flat), diceRolls, flat };
  }

  /** Roll 1d20 with optional Advantage or Disadvantage */
  d20(mode: 'adv' | 'dis' | 'normal' = 'normal'): { rolls: number[]; kept: number } {
    const a = this.d(20);
    if (mode === 'normal') {
      return { rolls: [a], kept: a };
    }
    const b = this.d(20);
    const kept = mode === 'adv' ? Math.max(a, b) : Math.min(a, b);
    return { rolls: [a, b], kept };
  }
}
