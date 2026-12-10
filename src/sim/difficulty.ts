export type DifficultyId = 'story' | 'normal' | 'hard' | 'hell';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  shortLabel: string;
  tagline: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemyAttackDcMod: number;
  enemyTimerPeriodMult: number;
  heroHpMult: number;
  goldMult: number;
  xpMult: number;
}

export const DEFAULT_DIFFICULTY: DifficultyId = 'story';

export const DIFFICULTY_ORDER: DifficultyId[] = ['story', 'normal', 'hard', 'hell'];

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  story: {
    id: 'story',
    label: 'Story',
    shortLabel: 'STORY',
    tagline: 'Forgiving adventure tuned for reliable Wave 1 clears & build testing',
    enemyHpMult: 0.7,
    enemyDamageMult: 0.65,
    enemyAttackDcMod: -2,
    enemyTimerPeriodMult: 1.15,
    heroHpMult: 1.2,
    goldMult: 1.25,
    xpMult: 1.25,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'NORMAL',
    tagline: 'Standard 5e tabletop balance with unmodified rolls & rewards',
    enemyHpMult: 1.0,
    enemyDamageMult: 1.0,
    enemyAttackDcMod: 0,
    enemyTimerPeriodMult: 1.0,
    heroHpMult: 1.0,
    goldMult: 1.0,
    xpMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortLabel: 'HARD',
    tagline: 'Tougher, faster foes with +1 accuracy/DCs and +20% Gold spoils',
    enemyHpMult: 1.25,
    enemyDamageMult: 1.2,
    enemyAttackDcMod: 1,
    enemyTimerPeriodMult: 0.9,
    heroHpMult: 1.0,
    goldMult: 1.2,
    xpMult: 1.0,
  },
  hell: {
    id: 'hell',
    label: 'Hell',
    shortLabel: 'HELL',
    tagline: 'Lethal gauntlet — relentless foes, +2 Atk/DCs, and +35% Gold spoils',
    enemyHpMult: 1.5,
    enemyDamageMult: 1.4,
    enemyAttackDcMod: 2,
    enemyTimerPeriodMult: 0.8,
    heroHpMult: 1.0,
    goldMult: 1.35,
    xpMult: 1.0,
  },
};

export function isDifficultyId(v: unknown): v is DifficultyId {
  return v === 'story' || v === 'normal' || v === 'hard' || v === 'hell';
}

export function getDifficultyConfig(id?: DifficultyId | null): DifficultyConfig {
  if (id && isDifficultyId(id)) {
    return DIFFICULTIES[id];
  }
  return DIFFICULTIES[DEFAULT_DIFFICULTY];
}

export function formatDifficultySummary(id: DifficultyId): string {
  const c = DIFFICULTIES[id];
  const modStr = c.enemyAttackDcMod >= 0 ? `+${c.enemyAttackDcMod}` : `${c.enemyAttackDcMod}`;
  const parts = [
    `Enemy HP ${Math.round(c.enemyHpMult * 100)}%`,
    `Dmg ${Math.round(c.enemyDamageMult * 100)}%`,
    `Atk/DC ${modStr}`,
    `Timers ${c.enemyTimerPeriodMult.toFixed(2)}x`,
  ];
  if (c.heroHpMult > 1) {
    parts.push(`Hero HP +${Math.round((c.heroHpMult - 1) * 100)}%`);
  }
  if (c.goldMult !== 1 || c.xpMult !== 1) {
    if (c.goldMult === c.xpMult) {
      parts.push(`Gold/XP ${c.goldMult.toFixed(2)}x`);
    } else {
      parts.push(`Gold ${c.goldMult.toFixed(2)}x`);
    }
  } else {
    parts.push('Standard Gold/XP');
  }
  return parts.join(' · ');
}
