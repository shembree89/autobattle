// Milestone 4: Act Completion Boss Relics Registry

export interface BossRelicDef {
  id: string;
  name: string;
  summary: string;
}

// TODO (Milestone 4): Wire relic hooks into CombatEngine and EconomyState.
export const SAMPLE_RELICS: BossRelicDef[] = [
  {
    id: 'tome_of_the_tactician',
    name: 'Tome of the Tactician',
    summary: '+1 Max DM Inspiration charge and +1 free Tactical Directive slot per hero.',
  },
  {
    id: 'hourglass_of_quickening',
    name: 'Hourglass of Quickening',
    summary: 'All heroes start combat with +25% Action Timer fill.',
  },
];
