export type HeroQuirkId =
  | 'fey_touched'
  | 'iron_lunged'
  | 'spell_scarred'
  | 'storm_kissed'
  | 'grave_touched'
  | 'quick_draw';

export interface HeroQuirkDef {
  id: HeroQuirkId;
  name: string;
  summary: string;
  boon: string;
  drawback: string;
}

export const HERO_QUIRKS: Record<HeroQuirkId, HeroQuirkDef> = {
  fey_touched: {
    id: 'fey_touched',
    name: 'Fey-Touched',
    summary: 'Start every battle Invisible until your first strike; -10% Max HP.',
    boon: 'Start battles Invisible (opening Advantage)',
    drawback: '-10% Max HP',
  },
  iron_lunged: {
    id: 'iron_lunged',
    name: 'Iron-Lunged',
    summary: 'Immune to Poisoned & +10 ft movement speed; in-combat healing reduced by 20%.',
    boon: 'Poisoned immunity & +10 ft speed',
    drawback: '-20% healing received',
  },
  spell_scarred: {
    id: 'spell_scarred',
    name: 'Spell-Scarred',
    summary: '+1 Spell Save DC & +1d4 Force on hits; rolling a Nat 1 deals 1d4 Psychic feedback.',
    boon: '+1 Spell DC & +1d4 Force on hits',
    drawback: 'Nat 1 deals 1d4 Psychic self-feedback',
  },
  storm_kissed: {
    id: 'storm_kissed',
    name: 'Storm-Kissed',
    summary: '+3 Initiative & hits knock foes back 5 ft; -1 AC.',
    boon: '+3 Initiative & 5 ft knockback on hit',
    drawback: '-1 AC',
  },
  grave_touched: {
    id: 'grave_touched',
    name: 'Grave-Touched',
    summary: 'Auto-stabilize at 0 HP & +6 Temp HP on kills; -1 to Saving Throws.',
    boon: 'Auto-stabilize & +6 Temp HP on kill',
    drawback: '-1 Saving Throws',
  },
  quick_draw: {
    id: 'quick_draw',
    name: 'Quick-Draw',
    summary: '15% faster Action cycles; -1 Attack Roll on all strikes.',
    boon: '15% faster Actions',
    drawback: '-1 Attack Roll',
  },
};

export const HERO_QUIRK_LIST: HeroQuirkDef[] = Object.values(HERO_QUIRKS);
