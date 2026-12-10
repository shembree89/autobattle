export interface KeywordDef {
  title: string;
  body: string;
}

export const KEYWORDS: Record<string, KeywordDef> = {
  concentration: {
    title: 'Concentration',
    body: 'A caster can maintain only 1 Concentration spell at a time. Taking damage triggers a CON save (DC max(10, dmg/2)). Casting another Concentration spell breaks the first immediately.',
  },
  advantage: {
    title: 'Advantage',
    body: 'Roll 2d20 and take the higher result. Cancels out if Disadvantage also applies.',
  },
  disadvantage: {
    title: 'Disadvantage',
    body: 'Roll 2d20 and take the lower result. Ranged attacks suffer Disadvantage when an enemy is within 5 ft.',
  },
  reach: {
    title: 'Weapon Reach',
    body: 'Edge-to-edge melee distance (5 ft standard, 10 ft for long spears/morningstars). Determines body-blocking and Opportunity Attacks.',
  },
  opportunity_attack: {
    title: 'Opportunity Attack',
    body: 'Uses a unit’s Reaction to strike an enemy that walks out of its melee reach without Disengaging.',
  },
  reaction: {
    title: 'Reaction',
    body: '1 charge refreshed every 6 seconds. Fires automatically for Opportunity Attacks, Shield, or Uncanny Dodge.',
  },
  bonus_action: {
    title: 'Bonus Action',
    body: 'Secondary turn action (e.g., Healing Word, Spiritual Weapon, Second Wind, Cunning Action).',
  },
  death_saves: {
    title: 'Death Saving Throws',
    body: 'At 0 HP, heroes roll d20 on timer cycles: 10+ succeeds, 1 = 2 fails, 20 revives at 1 HP. 3 fails = permanent death.',
  },
  legendary_resistance: {
    title: 'Legendary Resistance',
    body: 'Bosses can spend a shield pip to automatically turn a failed saving throw into a success.',
  },
  legendary_action: {
    title: 'Legendary Action',
    body: 'Off-cycle boss interjection executed every 12–15 seconds regardless of Action Timers.',
  },
  lethargy: {
    title: 'Haste Lethargy',
    body: 'When Haste ends early because Concentration breaks, the target loses its next turn and resets its Action Timer.',
  },
  restrained: {
    title: 'Restrained',
    body: 'Speed becomes 0, Action Timer freezes, attacks against the unit have Advantage, and its attacks have Disadvantage.',
  },
  prone: {
    title: 'Prone',
    body: 'Knocked down briefly: Action Timer freezes, melee attacks against it have Advantage, ranged attacks have Disadvantage.',
  },
  blessed: {
    title: 'Blessed',
    body: 'Adds +1d4 to all Attack Rolls and Saving Throws.',
  },
  hasted: {
    title: 'Hasted',
    body: '+2 AC, 2x movement speed, 1.5x Action Timer fill, Advantage on DEX saves, and +1 extra weapon attack per Action.',
  },
  sudden_death: {
    title: 'Sudden Death Fatigue',
    body: 'Triggers at 75s (+1 stack every 10s): +25% global damage dealt and -25% healing received per stack.',
  },
  dm_inspiration: {
    title: 'DM Inspiration (Auto Safety Net)',
    body: 'Combat is 100% hands-off. When a hero is about to make a catastrophic blunder (ignoring a downed ally, dropping Haste, or blasting allies with Fireball), an Inspiration pip automatically fires to force a smarter local AI reroll.',
  },
  initiative: {
    title: 'd20 Initiative',
    body: 'Rolled at second 0 (d20 + DEX mod). High rolls start with an almost-full Action Timer.',
  },
  spell_slots: {
    title: 'Spell Slots',
    body: 'Expended when leveled spells finish casting. Restored on Long Rest.',
  },
  alignment: {
    title: 'Alignment',
    body: 'Tertiary stat modifier: Lawful (+1 Saves, tight variance), Chaotic (+1 Init, +1d6 Nat 20, Nat 1 loses Reaction), Good (+10% heal), Evil (+1 dmg <=50% HP), Neutral (+1 AC).',
  },
  // Personality Traits
  stalwart: {
    title: 'Trait: Stalwart',
    body: 'Holds the frontline, doubles priority on peeling threats off hurt allies, and never retreats.',
  },
  glory_hound: {
    title: 'Trait: Glory Hound',
    body: 'Doubles offensive/finisher weights and halves healing/buff weights—may attack even when allies are critical!',
  },
  opportunist: {
    title: 'Trait: Opportunist',
    body: '2.5x weight on targets flanked by allies or below 50% HP; repositions to flank behind enemies.',
  },
  trigger_happy: {
    title: 'Trait: Trigger-Happy',
    body: 'Burns high-level slots early, shrugs off friendly fire, and barely hesitates to drop Concentration.',
  },
  over_preparer: {
    title: 'Trait: Over-Preparer',
    body: 'Prioritizes buffs and setup spells even late in combat.',
  },
  self_preservationist: {
    title: 'Trait: Self-Preservationist',
    body: 'Prioritizes self-heals, Dodging, and defensive Reactions over helping allies.',
  },
  protector: {
    title: 'Trait: Protector',
    body: 'Strongly boosts healing and peel weights when allies fall below 40% HP.',
  },
  methodical: {
    title: 'Trait: Methodical',
    body: 'Heavily penalizes breaking active Concentration.',
  },
};
