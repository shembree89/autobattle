import type { Vec2, VisualKind } from '../sim/types.ts';

export type FormationId = '2F2B' | '1T3B' | 'SPREAD';

export interface FormationDef {
  id: FormationId;
  label: string;
  description: string;
  positions: Partial<Record<VisualKind, Vec2>>;
}

export const FORMATIONS: Record<FormationId, FormationDef> = {
  '2F2B': {
    id: '2F2B',
    label: '2F / 2B',
    description: 'Frontliners & Skirmishers hold the front; Supports & Casters operate from behind.',
    positions: {
      fighter: { x: 12, y: -5 },
      barbarian: { x: 12, y: -5 },
      paladin: { x: 12, y: -5 },
      rogue: { x: 12, y: 6 },
      monk: { x: 12, y: 6 },
      ranger: { x: 12, y: 6 },
      cleric: { x: 26, y: -5 },
      druid: { x: 26, y: -5 },
      bard: { x: 26, y: -5 },
      wizard: { x: 32, y: 6 },
      sorcerer: { x: 32, y: 6 },
      warlock: { x: 32, y: 6 },
    },
  },
  '1T3B': {
    id: '1T3B',
    label: '1T / 3B',
    description: 'Lead tank solo-anchors the center while the party forms a protective triangle.',
    positions: {
      fighter: { x: 10, y: 0 },
      barbarian: { x: 10, y: 0 },
      paladin: { x: 10, y: 0 },
      cleric: { x: 26, y: -10 },
      druid: { x: 26, y: -10 },
      bard: { x: 26, y: -10 },
      rogue: { x: 25, y: 10 },
      monk: { x: 25, y: 10 },
      ranger: { x: 25, y: 10 },
      wizard: { x: 34, y: 0 },
      sorcerer: { x: 34, y: 0 },
      warlock: { x: 34, y: 0 },
    },
  },
  SPREAD: {
    id: 'SPREAD',
    label: 'Spread',
    description: 'Wide lane coverage to minimize Fireball/Cone AoE and intercept flankers.',
    positions: {
      fighter: { x: 12, y: -13 },
      barbarian: { x: 12, y: -13 },
      paladin: { x: 12, y: -13 },
      rogue: { x: 16, y: 13 },
      monk: { x: 16, y: 13 },
      ranger: { x: 16, y: 13 },
      cleric: { x: 25, y: -4 },
      druid: { x: 25, y: -4 },
      bard: { x: 25, y: -4 },
      wizard: { x: 34, y: 8 },
      sorcerer: { x: 34, y: 8 },
      warlock: { x: 34, y: 8 },
    },
  },
};
