import type { Alignment, LawAxis, MoralAxis } from '../sim/types.ts';

export function alignmentLabel(a: Alignment | null): string {
  if (!a) return 'Unaligned';
  if (a.law === 'neutral' && a.moral === 'neutral') return 'True Neutral';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(a.law)} ${cap(a.moral)}`;
}

export const ALIGNMENT_EFFECT_TEXT: Record<LawAxis | MoralAxis, string> = {
  lawful: 'Lawful: +1 all Saving Throws, tighter AI variance (0.85–1.15).',
  chaotic: 'Chaotic: +1 Initiative, wider AI variance (0.60–1.40), +1d6 Nat 20 crit dmg, Nat 1 loses Reaction.',
  good: 'Good: +10% healing received (rounded up).',
  evil: 'Evil: +1 damage vs targets at <= 50% HP.',
  neutral: 'Neutral: +1 Armor Class.',
};

export function alignmentSummary(a: Alignment | null): string {
  if (!a) return 'No alignment modifier.';
  const parts: string[] = [ALIGNMENT_EFFECT_TEXT[a.law]];
  if (a.moral !== a.law) {
    parts.push(ALIGNMENT_EFFECT_TEXT[a.moral]);
  }
  return parts.join(' ');
}
