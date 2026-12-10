import type { BackgroundId } from './backgrounds.ts';
import type { ItemRarity } from './items.ts';
import type { HeroQuirkId } from './quirks.ts';
import type { AbilityScore, EncounterId } from '../sim/types.ts';

export type EventDisposition = 'GOOD' | 'BAD' | 'NEUTRAL' | 'SKILL_CHECK';

export type InteractiveEventKind =
  | 'mirror_swap'
  | 'profane_forge'
  | 'spell_stitcher'
  | 'patron_altar'
  | 'peddler_trade';

export interface EventOutcomeSpec {
  goldDelta?: number;
  xpGrant?: number;
  healPct?: number;
  damageAll?: number;
  damageDiceAll?: string;
  hpPctCostAll?: number;
  maxHpBonusAll?: number;
  inspirationDelta?: number;
  grantGearRarity?: ItemRarity[];
  unweightedGearCount?: number;
  unweightedMinRarity?: ItemRarity;
  grantConsumableId?: string;
  grantConsumableIds?: string[];
  tempHpFights?: { amount: number; fights: number };
  shortRest?: boolean;
  rerollNextTwoRows?: boolean;
  triggerEncounterId?: EncounterId;
  encounterRewardMinRarity?: ItemRarity;
  gambleAlchemist?: boolean;
  stagedBuffAll?: string;
  deepenPatron?: boolean;
  cleansePatron?: boolean;
  grantLegendaryRecruit?: boolean;
  grantRandomFeatOneHero?: boolean;
  statBoostRandomHero?: { stat: AbilityScore | 'primary'; delta: number };
  refillSlotsAll?: boolean;
  upgradeRandomPackItem?: boolean;
  grantQuirkOneHero?: HeroQuirkId;
  grantMutatingRelic?: { name: string; fightsRemaining: number };
  transformNextSkirmishTo?: 'elite' | 'campfire';
  rerollOneHeroSubclass?: boolean;
  narrative: string;
}

export interface DungeonEventChoice {
  id: string;
  label: string;
  costGold?: number;
  checkAbility?: AbilityScore;
  skillLabel?: string;
  dc?: number;
  autoPassBackground?: BackgroundId;
  summary: string;
  onSuccess: EventOutcomeSpec;
  onFailure?: EventOutcomeSpec;
}

export interface DungeonEventDef {
  id: string;
  act: 1 | 2 | 3;
  disposition: EventDisposition;
  interactiveKind?: InteractiveEventKind;
  title: string;
  subtitle: string;
  artPath: string;
  prompt: string;
  choices: DungeonEventChoice[];
}

export const DISPOSITION_META: Record<EventDisposition, { label: string; tone: string }> = {
  GOOD: { label: 'Fortune', tone: 'emerald' },
  BAD: { label: 'Peril', tone: 'crimson' },
  NEUTRAL: { label: 'Crossroads', tone: 'gold' },
  SKILL_CHECK: { label: 'Skill Check', tone: 'arcane' },
};

// =========================================================================
// ACT 1: 15 NON-REPEATING '?' EVENTS (The Shattered Borderlands)
// =========================================================================
export const ACT1_EVENTS: DungeonEventDef[] = [
  {
    id: 'mirror_of_inverted_fates',
    act: 1,
    disposition: 'NEUTRAL',
    interactiveKind: 'mirror_swap',
    title: 'The Mirror of Inverted Fates',
    subtitle: 'Candlelit Ruin · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'An ornate silver-and-obsidian mirror stands untouched amid the rubble. Your heroes stare into its astral glass—seeing versions of themselves whose strengths and weaknesses are reversed.',
    choices: [
      {
        id: 'shatter_mirror',
        label: 'Shatter the Mirror for Silver Shards',
        summary: 'Gain +40 Gold & +1 DM Inspiration charge.',
        onSuccess: {
          goldDelta: 40,
          inspirationDelta: 1,
          xpGrant: 45,
          narrative:
            'Silver glass bursts into glittering shards worth 40 Gold, and destiny steadies your hand (+1 DM Inspiration).',
        },
      },
    ],
  },
  {
    id: 'forge_of_profane_master',
    act: 1,
    disposition: 'NEUTRAL',
    interactiveKind: 'profane_forge',
    title: 'Forge of the Profane Master',
    subtitle: 'Abandoned Cliffside Smithy · Crossroads',
    artPath: './assets/art/events/profane_forge.png',
    prompt:
      'Violet flames lick across a black-iron anvil etched with heretical runes. A spectral smith offers to strip every proficiency restriction from one item in your Pack—or melt it down for double gold.',
    choices: [
      {
        id: 'leave_forge',
        label: 'Leave the Profane Anvil Untouched',
        summary: 'Safe option: Gain +45 Roster XP.',
        onSuccess: {
          xpGrant: 45,
          narrative: 'You back away from the whispering bellows with your steel unaltered.',
        },
      },
    ],
  },
  {
    id: 'wandering_spell_stitcher',
    act: 1,
    disposition: 'NEUTRAL',
    interactiveKind: 'spell_stitcher',
    title: 'The Wandering Spell-Stitcher',
    subtitle: 'Lantern-Lit Crossroads · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'A masked arcanist carries silver needles threaded with raw Weave. For 20% of one hero’s Max HP, she can stitch a Level 1–2 spell directly into any hero’s soul—or expand a caster’s prepared grimoire.',
    choices: [
      {
        id: 'decline_stitch',
        label: 'Decline the Needle & Trade Notes',
        summary: 'Safe option: Gain +50 Roster XP.',
        onSuccess: {
          xpGrant: 50,
          narrative: 'The Spell-Stitcher tips her wide hat and vanishes into the pine mist.',
        },
      },
    ],
  },
  {
    id: 'altar_of_forgotten_patron',
    act: 1,
    disposition: 'NEUTRAL',
    interactiveKind: 'patron_altar',
    title: 'Altar of the Forgotten Patron',
    subtitle: 'Overgrown Sanctuary · Crossroads',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'A moss-draped altar pulses with resonance from your sworn Patron. Offerings here can cleanse a harsh Sacrificial Pact, deepen its dark power, or invoke a fleeting blessing for the next two battles.',
    choices: [
      {
        id: 'cleanse_pact',
        label: 'Cleanse Active Sacrificial Pact (100 Gold & -8 HP)',
        costGold: 100,
        summary: 'Pay 100G & suffer 8 HP searing damage across the party to purge an active Sacrificial Pact.',
        onSuccess: {
          cleansePatron: true,
          damageAll: 8,
          xpGrant: 50,
          narrative:
            'Golden fire burns away the dark contract from your ledger, leaving every hero singed (-8 HP) yet free.',
        },
      },
      {
        id: 'deepen_pact',
        label: 'Deepen Your Patron Covenant',
        summary: 'Empower your Patron bond: +35 Gold, +1 DM Inspiration, & Oil of Sharpness across party.',
        onSuccess: {
          deepenPatron: true,
          goldDelta: 35,
          inspirationDelta: 1,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 60,
          narrative:
            'Your Patron answers in thunderous resonance, sharpening steel and bolstering your resolve.',
        },
      },
      {
        id: 'two_fight_blessing',
        label: 'Kneel for a 2-Fight Altar Blessing',
        summary: 'Safe option: Grant +10 Temporary HP for your next 2 battles & +40 XP.',
        onSuccess: {
          tempHpFights: { amount: 10, fights: 2 },
          xpGrant: 40,
          narrative: 'Gentle golden radiance settles over your party for the next two clashes.',
        },
      },
    ],
  },
  {
    id: 'crossroads_peddler',
    act: 1,
    disposition: 'NEUTRAL',
    interactiveKind: 'peddler_trade',
    title: 'The Crossroads Peddler',
    subtitle: 'Covered Wagon · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'A grinning relic-broker taps a velvet-lined trunk. "Give me any single item from your Party Pack, and I’ll hand you an unweighted random relic one full rarity tier higher—even Legendary!"',
    choices: [
      {
        id: 'pass_peddler',
        label: 'Keep Your Gear & Buy Road Rumors',
        summary: 'Safe option: Gain +40 Roster XP & +10 Gold.',
        onSuccess: {
          goldDelta: 10,
          xpGrant: 40,
          narrative: 'You swap borderland gossip and salvage a forgotten guild voucher (+10 Gold).',
        },
      },
    ],
  },
  {
    id: 'time_locked_hourglass',
    act: 1,
    disposition: 'NEUTRAL',
    title: 'The Time-Locked Hourglass',
    subtitle: 'Chronomancer Waystone · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt:
      'Suspended between two weathered pillars floats a giant brass hourglass filled with glowing violet sand. Turning it will reshape the road ahead—rerolling every node type across the next two rows of the Act Map.',
    choices: [
      {
        id: 'turn_hourglass',
        label: 'Invert the Hourglass (Reroll Next 2 Map Rows)',
        summary: 'Rerolls upcoming non-Town node types on the next two rows of your Act Map + 50 XP.',
        onSuccess: {
          rerollNextTwoRows: true,
          xpGrant: 50,
          narrative:
            'Violet sand rushes upward! Across your expedition atlas, ink dissolves and redraws the next two ranks.',
        },
      },
      {
        id: 'leave_hourglass',
        label: 'Leave Time Untouched',
        summary: 'Keep the current map unchanged and gain +1 DM Inspiration.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 35,
          narrative: 'Respecting the weave of time rewards your party with steady clarity (+1 DM Inspiration).',
        },
      },
    ],
  },
  {
    id: 'cartographers_blood_ink',
    act: 1,
    disposition: 'NEUTRAL',
    title: "The Cartographer's Blood-Ink",
    subtitle: 'Surveyor Alcove · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt:
      'A hooded cartographer dips a silver quill into crimson alchemical ink. "A tithe of 15% of your party’s current vitality will bind a blood-ink war ward—yielding an Uncommon+ relic and a surge of DM Inspiration."',
    choices: [
      {
        id: 'sign_blood_ink',
        label: 'Pay 15% Current HP for Blood-Ink War Ward',
        summary: 'Lose 15% current HP across active party: gain 1 Uncommon+ relic, +1 DM Inspiration & +65 XP!',
        onSuccess: {
          hpPctCostAll: 0.15,
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          inspirationDelta: 1,
          xpGrant: 65,
          narrative:
            'Crimson sigils bloom across your ledger—a hidden relic materializes on the table alongside +1 DM Inspiration!',
        },
      },
      {
        id: 'refuse_blood_ink',
        label: 'Decline the Quill & March On',
        summary: 'Keep HP intact and gain +35 Roster XP.',
        onSuccess: {
          xpGrant: 35,
          narrative: 'You keep your blood inside your veins and rely on standard trails.',
        },
      },
    ],
  },
  {
    id: 'abandoned_royal_armory',
    act: 1,
    disposition: 'GOOD',
    title: 'The Abandoned Royal Armory',
    subtitle: 'Collapsed Border Fortress · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'Behind a rusted portcullis lies an untouched royal supply room! Polished chests, ruby healing flasks, and a wrapped weapon rack gleam beneath dust-motes.',
    choices: [
      {
        id: 'claim_armory',
        label: 'Claim the Royal Supply Cache',
        summary: 'Gain +60 Gold, 2 Healing Potions, and 1 pure random unweighted item (can roll Legendary!).',
        onSuccess: {
          goldDelta: 60,
          grantConsumableIds: ['potion_healing', 'potion_healing'],
          unweightedGearCount: 1,
          xpGrant: 55,
          narrative:
            'Your party packs 60 Gold, two ruby Healing Potions, and an untouched relic from the armory rack!',
        },
      },
    ],
  },
  {
    id: 'hearth_of_silver_harp',
    act: 1,
    disposition: 'GOOD',
    title: 'Hearth of the Silver Harp',
    subtitle: 'Sheltered Roadside Fire · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'A crackling stone hearth glows beside an enchanted silver harp that plays softly on its own. Warm broth and clean bandages invite an immediate road Short Rest.',
    choices: [
      {
        id: 'take_short_rest',
        label: 'Take a Roadside Short Rest',
        summary: 'Heal 50% Max HP, restore Warlock Pact Slots & Short-Rest Class Charges, and gain +1 DM Inspiration.',
        onSuccess: {
          shortRest: true,
          inspirationDelta: 1,
          xpGrant: 45,
          narrative:
            'The silver melody knits wounds (+50% HP), restores Short-Rest skills & Pact Slots, and renews your Inspiration!',
        },
      },
    ],
  },
  {
    id: 'fountain_of_dawns_grace',
    act: 1,
    disposition: 'GOOD',
    title: "Fountain of Dawn's Grace",
    subtitle: 'Sunlit Alabaster Basin · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Golden springwater spills over an alabaster bowl warmed by perpetual dawn-light. Drinking from the basin washes away battle fatigue and wraps heroes in a sunlit ward.',
    choices: [
      {
        id: 'drink_dawn_grace',
        label: 'Drink & Anoint the Party',
        summary: 'Restore +20% HP and grant +10 Temporary HP for the next 2 battles.',
        onSuccess: {
          tempHpFights: { amount: 10, fights: 2 },
          healPct: 0.25,
          xpGrant: 45,
          narrative:
            'Golden mist knits bruises away, and every hero carries +10 Temporary HP into the next 2 battles!',
        },
      },
    ],
  },
  {
    id: 'mimics_banquet',
    act: 1,
    disposition: 'BAD',
    title: "The Mimic's Banquet",
    subtitle: 'Torchlit Dining Hall · Peril',
    artPath: './assets/art/events/mimic_banquet.png',
    prompt:
      'A lavish roast steams beside a jewel-encrusted chest—until the chest splits open with a hideous screech, snapping iron fangs and lashing out with acidic tendrils!',
    choices: [
      {
        id: 'fight_mimic',
        label: 'Stand & Fight the Banquet Mimic!',
        summary: 'Triggers a Mimic Ambush battle! Victory awards a guaranteed Rare+ unweighted item.',
        onSuccess: {
          triggerEncounterId: 'mimic_ambush',
          encounterRewardMinRarity: 'rare',
          narrative: 'Steel clears leather as the monstrous chest lunges across the banquet table!',
        },
      },
      {
        id: 'flee_mimic',
        label: 'Scatter & Escape the Hall',
        summary: 'Avoid combat, but lose 15% current HP and drop 15 Gold in the scramble.',
        onSuccess: {
          hpPctCostAll: 0.15,
          goldDelta: -15,
          xpGrant: 25,
          narrative: 'Acid splatters your cloaks as you slam the oak doors behind you (-15% HP, -15 Gold).',
        },
      },
    ],
  },
  {
    id: 'cursed_fog_of_barrow',
    act: 1,
    disposition: 'BAD',
    title: 'Cursed Fog of the Barrow',
    subtitle: 'Mire-Shrouded Cairn · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'Choking grave-mist rolls out of an ancient barrow, numbing limbs and corroding coin pouches with spectral frost before you can break clear of the valley.',
    choices: [
      {
        id: 'endure_fog',
        label: 'Push Through the Barrow Fog',
        summary: 'Deals 8 Necrotic damage across the party and costs 15 Gold in corroded tribute.',
        onSuccess: {
          damageAll: 8,
          goldDelta: -15,
          xpGrant: 40,
          narrative:
            'Grave-chill bites every hero (-8 HP) and blackens 15 Gold in your purse.',
        },
      },
      {
        id: 'resist_fog_con',
        label: 'Brace Lungs & Outrun the Mist (CON Check)',
        checkAbility: 'con',
        skillLabel: 'Constitution Save (CON)',
        dc: 14,
        summary: 'DC 14 CON: Avoid harm & lose only 5G; fail suffers -8 HP & -15 Gold.',
        onSuccess: {
          goldDelta: -5,
          xpGrant: 55,
          narrative: 'You sprint clear of the grave-mist unscathed, dropping only 5 Gold in the brambles!',
        },
        onFailure: {
          damageAll: 8,
          goldDelta: -15,
          xpGrant: 30,
          narrative: 'The choking miasma overtakes the march (-8 HP, -15 Gold).',
        },
      },
    ],
  },
  {
    id: 'ambush_sunken_toll',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: 'Ambush at the Sunken Toll',
    subtitle: 'Flooded Stone Bridge · Skill Check',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'Armed highwaymen block the crumbling bridge archway behind spiked barricades. Their captain flashes a crooked grin: "Forty-five gold to cross—unless you fancy testing our blades."',
    choices: [
      {
        id: 'pay_toll',
        label: 'Pay the 45 Gold Toll',
        costGold: 45,
        summary: 'Pay 45G for safe passage and +35 XP.',
        onSuccess: {
          xpGrant: 35,
          narrative: 'The bandits lower their crossbows and wave you across the sunken span.',
        },
      },
      {
        id: 'bluff_toll',
        label: 'Fast-Talk & Pickpocket the Captain (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Persuasion / Deception (CHA)',
        dc: 13,
        autoPassBackground: 'charlatan',
        summary: 'DC 13 CHA (Charlatan auto-passes): Slip past free & lift +25 Gold; fail triggers ambush!',
        onSuccess: {
          goldDelta: 25,
          xpGrant: 60,
          narrative:
            'Posing as royal tax auditors, you walk past unmolested and relieve the captain of 25 Gold!',
        },
        onFailure: {
          triggerEncounterId: 'toll_bandits',
          encounterRewardMinRarity: 'uncommon',
          narrative: 'The captain sees through your bluff and whistles his crew to attack!',
        },
      },
      {
        id: 'fight_bandits',
        label: 'Charge the Bandits!',
        summary: 'Fight the Sunken Toll Highwaymen for a guaranteed Uncommon+ unweighted item drop.',
        onSuccess: {
          triggerEncounterId: 'toll_bandits',
          encounterRewardMinRarity: 'uncommon',
          narrative: 'You draw steel and storm the barricade!',
        },
      },
    ],
  },
  {
    id: 'alchemists_cart_mire',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: "Alchemist's Cart in the Mire",
    subtitle: 'Overturned Apothecary Wagon · Skill Check',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt:
      'A half-sunk apothecary wagon bristles with unlabeled vials glowing emerald, amber, and violet. An astute scholar could identify the combat elixirs—or you could drink blindly and pray.',
    choices: [
      {
        id: 'identify_elixirs',
        label: 'Identify Safe Vials (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana / Nature (INT)',
        dc: 13,
        autoPassBackground: 'sage',
        summary: 'DC 13 INT (Sage auto-passes): Claim 2 Combat Elixirs (Speed + Resistance); fail yields 1 Antitoxin.',
        onSuccess: {
          grantConsumableIds: ['potion_speed', 'elixir_resist_fire'],
          xpGrant: 55,
          narrative:
            'You deftly label and pocket a sparkling Potion of Speed and a Resistance Elixir!',
        },
        onFailure: {
          grantConsumableIds: ['antitoxin'],
          xpGrant: 35,
          narrative: 'Most labels are dissolved, yet you salvage one clean Vial of Antitoxin.',
        },
      },
      {
        id: 'gamble_vial',
        label: 'Drink an Unlabeled Violet Vial Blindly (50/50 Gamble)',
        summary: '50% Permanent +1 Primary Stat across all heroes vs. 50% Poisoned & 15 Acid damage!',
        onSuccess: {
          gambleAlchemist: true,
          xpGrant: 50,
          narrative: 'You uncork the glowing flask and swallow deeply...',
        },
      },
    ],
  },
  {
    id: 'ruinous_cache_cursed_lock',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: 'Ruinous Cache & Cursed Lock',
    subtitle: 'Collapsed Reliquary Vault · Skill Check',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'A gilded iron reliquary sits beneath a necrotic sigil-lock humming with dark energy. Delicate lockpicks could open it cleanly, or sheer muscle could crack the lid through the curse.',
    choices: [
      {
        id: 'pick_cursed_lock',
        label: 'Disarm & Pick the Cursed Lock (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 14,
        autoPassBackground: 'criminal',
        summary: 'DC 14 DEX (Criminal auto-passes): Clean Rare+ unweighted item! Fail triggers 2d8 Necrotic trap.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 65,
          narrative:
            'The tumblers yield without disturbing the ward—revealing a pristine high-tier relic!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 45,
          narrative:
            'The necrotic sigil detonates (2d8 Necrotic across the party), though you claim the Rare+ relic within!',
        },
      },
      {
        id: 'force_cursed_lock',
        label: 'Smash the Lock Open with Brute Force (STR)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 12,
        summary: 'Force the chest: take 2d8 Necrotic trap damage, guaranteed Rare+ unweighted item!',
        onSuccess: {
          damageDiceAll: '2d8',
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 55,
          narrative:
            'Necrotic lightning lashes the party (2d8 damage) as you rip the iron lid off and seize the relic!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 40,
          narrative:
            'The curse sears your arms (2d8 Necrotic), yet the shattered vault yields its Rare+ prize!',
        },
      },
      {
        id: 'leave_cache',
        label: 'Leave the Cursed Reliquary Sealed',
        summary: 'Safe option: Gain +40 Roster XP.',
        onSuccess: {
          xpGrant: 40,
          narrative: 'You leave the humming iron vault undisturbed and keep your party healthy.',
        },
      },
    ],
  },
  // === 15 NEW ACT 1 EVENTS (16–30) ===
  {
    id: 'act1_kobold_contraption',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: "Tinker-Chief's Kobold Contraption",
    subtitle: 'Canyon Bridge · Skill Check',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt:
      'A rickety dragon-shaped siege cart rigged with oil pots and tripwires blocks the ravine bridge while kobold engineers snicker from the rocks above.',
    choices: [
      {
        id: 'disarm_cart',
        label: 'Disarm the Spring-Rigged Cart (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 13,
        autoPassBackground: 'criminal',
        summary: 'DC 13 DEX (Criminal Auto-Pass): Uncommon+ gear & Fireball Scroll; fail takes 2d6 Fire blast.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          grantConsumableId: 'scroll_fireball',
          xpGrant: 55,
          narrative: 'You snip the brass trigger wire cleanly, salvaging a Fireball Scroll and a hidden chest of loot!',
        },
        onFailure: {
          damageDiceAll: '2d6',
          goldDelta: 30,
          xpGrant: 45,
          narrative: 'An oil pot ignites in a smoky blast (2d6), though you still scoop 30 Gold from the scorched axle.',
        },
      },
      {
        id: 'raid_warren',
        label: 'Charge the Kobold Warren!',
        summary: 'Ambush battle vs Kobold Warren — Victory guarantees a Rare+ relic!',
        onSuccess: {
          triggerEncounterId: 'kobold_warren',
          encounterRewardMinRarity: 'rare',
          narrative: 'Shrill horns echo through the canyon as the Kobold Warren swarms out to defend its hoard!',
        },
      },
      {
        id: 'barter_kobolds',
        label: 'Toss 15 Gold for Safe Passage & Potions',
        costGold: 15,
        summary: 'Pay 15 Gold: Gain Potion of Healing + Antitoxin & +40 XP.',
        onSuccess: {
          grantConsumableIds: ['potion_healing', 'antitoxin'],
          xpGrant: 40,
          narrative: 'The kobold tinkerer happily swaps a Healing Potion and Antitoxin for shiny coin and rolls the cart aside.',
        },
      },
    ],
  },
  {
    id: 'act1_deck_of_minor_things',
    act: 1,
    disposition: 'NEUTRAL',
    title: "The Peddler's Deck of Minor Things",
    subtitle: 'Milestone Tavern Porch · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'A grinning halfling with mismatched eyes fans out three gilded tarot cards atop an overturned barrel. "One draw, friend—no souls required today!"',
    choices: [
      {
        id: 'draw_sun',
        label: 'Draw the Card of the Rising Sun',
        summary: '1 random hero permanently gains +1 Primary Stat, plus +35 Gold.',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          goldDelta: 35,
          xpGrant: 45,
          narrative: 'Warm golden ink flares off the card, infusing one of your champions with lasting vigor!',
        },
      },
      {
        id: 'read_cards',
        label: 'Call Out His Marked Deck (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Deception (CHA)',
        dc: 13,
        autoPassBackground: 'charlatan',
        summary: 'DC 13 CHA (Charlatan Auto-Pass): Reroll next 2 map rows + +55 Gold + +1 Inspiration.',
        onSuccess: {
          rerollNextTwoRows: true,
          goldDelta: 55,
          inspirationDelta: 1,
          xpGrant: 50,
          narrative: 'Caught red-handed, the halfling laughs, pays hush money, and reshuffles the road ahead in your favor.',
        },
        onFailure: {
          goldDelta: -10,
          inspirationDelta: 1,
          xpGrant: 35,
          narrative: 'He out-talks you for 10 Gold, yet leaves a lucky brass coin (+1 DM Inspiration).',
        },
      },
      {
        id: 'decline_deck',
        label: 'Keep Your Hand Off the Cards',
        summary: 'Safe option: Gain +1 DM Inspiration & +40 XP.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 40,
          narrative: 'Wise adventurers know never to trifle lightly with enchanted decks.',
        },
      },
    ],
  },
  {
    id: 'act1_wandering_blademaster',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: 'Duel of the Wandering Blademaster',
    subtitle: 'Stone Cairn Overlook · Skill Check',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'An aging swordmaster wrapped in a patched cloak meditates beside a wooden practice rack. "Show me a true warrior\'s footing, and I will pass on a secret technique."',
    choices: [
      {
        id: 'match_stance',
        label: 'Match His Blade Form (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 14,
        autoPassBackground: 'soldier',
        summary: 'DC 14 STR (Soldier Auto-Pass): 1 active hero masters a permanent Bonus Feat!',
        onSuccess: {
          grantRandomFeatOneHero: true,
          xpGrant: 60,
          narrative: 'Wooden blades blur in crisp parries! Impressed, the old master drills a lifelong combat Feat into your champion.',
        },
        onFailure: {
          damageDiceAll: '1d8',
          xpGrant: 60,
          stagedBuffAll: 'oil_sharpness',
          narrative: 'His wooden staff leaves stinging welts (1d8), yet he gifts whetstone oil (+2 Atk/Dmg next fight) and hard-won XP.',
        },
      },
      {
        id: 'light_spar',
        label: 'Ask for Basic Conditioning Drills',
        summary: 'Safe option: +4 Max HP to all heroes & +50 XP.',
        onSuccess: {
          maxHpBonusAll: 4,
          xpGrant: 50,
          narrative: 'An hour of footwork and breathing exercises leaves the whole party noticeably tougher (+4 Max HP).',
        },
      },
    ],
  },
  {
    id: 'act1_whispering_well',
    act: 1,
    disposition: 'GOOD',
    title: 'The Whispering Wishing Well',
    subtitle: 'Mossy Clearing · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Silver ripples answer every footstep around a mossy stone well. Faint celestial chimes rise from the water below.',
    choices: [
      {
        id: 'toss_coin',
        label: 'Drop 20 Gold into the Silver Water',
        costGold: 20,
        summary: 'Pay 20 Gold: Restore ALL Spell Slots & Class Charges + Heal 45% HP.',
        onSuccess: {
          refillSlotsAll: true,
          healPct: 0.45,
          xpGrant: 45,
          narrative: 'Radiant mist rises from the basin, mending wounds and refilling every arcane reservoir and martial charge!',
        },
      },
      {
        id: 'listen_sage',
        label: 'Attune to the Well\'s Whispers (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Insight (WIS)',
        dc: 13,
        autoPassBackground: 'acolyte',
        summary: 'DC 13 WIS (Acolyte Auto-Pass): +10 Temp HP for 2 fights & +1 DM Inspiration.',
        onSuccess: {
          tempHpFights: { amount: 10, fights: 2 },
          inspirationDelta: 1,
          xpGrant: 50,
          narrative: 'A gentle blessing coats your party in shimmering moonlight (+10 Temp HP for 2 battles).',
        },
        onFailure: {
          healPct: 0.2,
          xpGrant: 40,
          narrative: 'The voices fade into a soothing lullaby, restoring 20% HP.',
        },
      },
      {
        id: 'fish_coins',
        label: 'Dredge the Bottom for Coins (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 14,
        summary: 'DC 14 DEX: +65 Gold; fail suffers 2d6 Cold shock.',
        onSuccess: {
          goldDelta: 65,
          xpGrant: 40,
          narrative: 'You snag a leather pouch of old offerings without disturbing the water spirits (+65 Gold).',
        },
        onFailure: {
          damageDiceAll: '2d6',
          goldDelta: 20,
          narrative: 'Freezing water erupts over the party (2d6 Cold), leaving only a few wet silver pieces.',
        },
      },
    ],
  },
  {
    id: 'act1_silk_choked_shrine',
    act: 1,
    disposition: 'BAD',
    title: 'The Silk-Choked Wayshrine',
    subtitle: 'Pine Hollow · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'Thick silver webs drape an ancient Silvanus shrine. Beneath the glistening strands, traveler packs and an ornate relic glint in the dim light.',
    choices: [
      {
        id: 'burn_webs',
        label: 'Torch the Webs & Fight the Brood!',
        summary: 'Ambush vs Giant Spider Brood — Victory guarantees a Rare+ relic!',
        onSuccess: {
          triggerEncounterId: 'act1_spider_brood',
          encounterRewardMinRarity: 'rare',
          narrative: 'Flames roar through the canopy as chittering Giant Wolf Spiders drop from the pines!',
        },
      },
      {
        id: 'slip_webs',
        label: 'Cut Loose a Pack Quietly (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Stealth (DEX)',
        dc: 14,
        autoPassBackground: 'outlander',
        summary: 'DC 14 DEX (Outlander Auto-Pass): Uncommon+ gear & Antitoxin; fail deals 1d8 Poison.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          grantConsumableId: 'antitoxin',
          xpGrant: 50,
          narrative: 'With surgical care, you slice free an adventurer\'s relic and a vial of Antitoxin.',
        },
        onFailure: {
          damageDiceAll: '1d8',
          grantConsumableId: 'antitoxin',
          xpGrant: 40,
          narrative: 'A web-lurker nips your flank (1d8) before you bolt clear with an Antitoxin vial.',
        },
      },
      {
        id: 'skirt_shrine',
        label: 'Circle Wide Around the Hollow',
        summary: 'Safe option: +40 XP.',
        onSuccess: {
          xpGrant: 40,
          narrative: 'You leave the chittering pines behind without a scratch.',
        },
      },
    ],
  },
  {
    id: 'act1_sunken_barge_ledger',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: 'The Sunken Merchant Barge',
    subtitle: 'Reed-Choked Riverbend · Skill Check',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt:
      'A half-sunken guild riverbarge lies wedged against mossy rocks, its brass-bound lockbox still dry atop the tilted deckhouse.',
    choices: [
      {
        id: 'pry_strongbox',
        label: 'Wrench Open the Iron Strongbox (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 13,
        summary: 'DC 13 STR: +65 Gold & Upgrade 1 Pack item; fail takes 1d8 strain + 25 Gold.',
        onSuccess: {
          goldDelta: 65,
          upgradeRandomPackItem: true,
          xpGrant: 50,
          narrative: 'The rusted hasp snaps! Inside are guild sovereigns and masterwork tempering oils.',
        },
        onFailure: {
          damageDiceAll: '1d8',
          goldDelta: 25,
          xpGrant: 40,
          narrative: 'The deck planks collapse (1d8), though you salvage 25 Gold from the drift.',
        },
      },
      {
        id: 'audit_manifest',
        label: 'Decode the Guild Shipping Cipher (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Investigation (INT)',
        dc: 12,
        autoPassBackground: 'noble',
        summary: 'DC 12 INT (Noble Auto-Pass): +55 Gold, +1 DM Inspiration & 1 salvaged gear item.',
        onSuccess: {
          goldDelta: 55,
          inspirationDelta: 1,
          unweightedGearCount: 1,
          xpGrant: 50,
          narrative: 'The guild ledger pinpoints a sealed smuggling locker holding 55 Gold and a stowed relic!',
        },
        onFailure: {
          goldDelta: 30,
          xpGrant: 40,
          narrative: 'Water blurred half the ink, yet you still find a dry stash of 30 Gold.',
        },
      },
      {
        id: 'salvage_crates',
        label: 'Grab Floating Supply Crates',
        summary: 'Safe option: Gain 2 Potions of Healing.',
        onSuccess: {
          grantConsumableIds: ['potion_healing', 'potion_healing'],
          xpGrant: 35,
          narrative: 'Two wax-sealed apothecary crates bob cleanly into your reach.',
        },
      },
    ],
  },
  {
    id: 'act1_goblin_dice_den',
    act: 1,
    disposition: 'NEUTRAL',
    title: 'The Hollow-Oak Dice Den',
    subtitle: 'Roadside Root Cellar · Crossroads',
    artPath: './assets/art/events/mimic_banquet.png',
    prompt:
      'Off-duty highwaymen and slick-fingered gamblers rattle bone dice inside a hollowed ancient oak. One gestures toward an empty seat and a pile of shiny gear.',
    choices: [
      {
        id: 'play_liars_dice',
        label: "Bluff the Table at Liar's Dice (CHA Check)",
        checkAbility: 'cha',
        skillLabel: 'Deception (CHA)',
        dc: 14,
        autoPassBackground: 'charlatan',
        summary: 'DC 14 CHA (Charlatan Auto-Pass): +80 Gold & Uncommon+ Gear; fail loses 15 Gold & 1d6 brawl.',
        onSuccess: {
          goldDelta: 80,
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          xpGrant: 55,
          narrative: 'With an ice-cold poker face, you sweep the pot and claim the dealer\'s prized weapon!',
        },
        onFailure: {
          goldDelta: -15,
          damageDiceAll: '1d6',
          xpGrant: 40,
          narrative: 'Your bluff collapses into a quick tavern scuffle (1d6) and a lighter purse.',
        },
      },
      {
        id: 'trade_upgrade',
        label: 'Pay 15 Gold for a Back-Alley Relic Swap',
        costGold: 15,
        summary: 'Pay 15 Gold: Upgrade 1 Pack item to the next Rarity tier!',
        onSuccess: {
          upgradeRandomPackItem: true,
          xpGrant: 40,
          narrative: 'A hooded fence grins and swaps one of your Pack pieces for a markedly finer heirloom.',
        },
      },
      {
        id: 'walk_away',
        label: 'Keep Walking Down the Road',
        summary: 'Safe option: +35 XP.',
        onSuccess: {
          xpGrant: 35,
          narrative: 'You leave the rattle of loaded dice behind.',
        },
      },
    ],
  },
  {
    id: 'act1_moonlit_fairy_ring',
    act: 1,
    disposition: 'NEUTRAL',
    title: 'The Moonlit Fairy Ring',
    subtitle: 'Silver Glade · Crossroads',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'Luminous blue toadstools form a perfect circle in the tall grass. Invisible flutes trill an irresistible waltz from the Feywild\'s edge.',
    choices: [
      {
        id: 'dance_fey',
        label: 'Step Inside & Dance the Fey Reel (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Performance (CHA)',
        dc: 14,
        summary: 'DC 14 CHA: Refill ALL Spell Slots + +1 Primary Stat on 1 hero; fail deals 8 HP exhaustion.',
        onSuccess: {
          refillSlotsAll: true,
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          xpGrant: 60,
          narrative: 'Delighted Fey sprites shower your party in starlight, refilling all magic and blessing one hero with lasting prowess!',
        },
        onFailure: {
          damageAll: 8,
          refillSlotsAll: true,
          xpGrant: 45,
          narrative: 'Hours vanish in an exhausting spin (-8 HP), though arcane energy still refills your slots.',
        },
      },
      {
        id: 'leave_tribute',
        label: 'Leave 15 Gold as Fey Tribute',
        costGold: 15,
        summary: 'Pay 15 Gold: +12 Temp HP for 2 fights across the party.',
        onSuccess: {
          tempHpFights: { amount: 12, fights: 2 },
          xpGrant: 45,
          narrative: 'Warm dew lifts every ache from your bones and wraps your party in Fey glamour.',
        },
      },
      {
        id: 'bow_depart',
        label: 'Bow Courteously & Depart',
        summary: 'Safe option: +45 XP.',
        onSuccess: {
          xpGrant: 45,
          narrative: 'The flutes trill an appreciative farewell as you continue safely onward.',
        },
      },
    ],
  },
  {
    id: 'act1_crumbling_watchtower',
    act: 1,
    disposition: 'GOOD',
    title: 'Signal Fire of the Old Watch',
    subtitle: 'Borderland Ridge · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'A crumbling stone watchtower overlooks three valleys. Up on its creaking parapet sits a locked garrison chest and an unlit signal brazier.',
    choices: [
      {
        id: 'climb_parapet',
        label: 'Scale the Crumbling Stairs (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 13,
        autoPassBackground: 'outlander',
        summary: 'DC 13 STR (Outlander Auto-Pass): Upgrade 1 Pack item + Oil of Sharpness next fight.',
        onSuccess: {
          upgradeRandomPackItem: true,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 50,
          narrative: 'You hoist up the garrison armory trunk—tempering your gear and coating every blade in Oil of Sharpness!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          grantConsumableId: 'potion_healing',
          xpGrant: 45,
          narrative: 'A stone step gives way (1d8), but you still rescue a garrison Healing Potion from the dust.',
        },
      },
      {
        id: 'light_beacon',
        label: 'Light the Watchfire Beacon',
        summary: 'Safe option: +1 DM Inspiration & +55 Roster XP.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 55,
          narrative: 'Orange flame leaps into the dusk, lifting your companions\' morale (+1 DM Inspiration).',
        },
      },
      {
        id: 'loot_cellar',
        label: 'Check the Dry Provision Cellar',
        summary: 'Safe option: +45 Gold & Potion of Healing.',
        onSuccess: {
          goldDelta: 45,
          grantConsumableId: 'potion_healing',
          xpGrant: 35,
          narrative: 'You uncover a paymaster\'s tin and a dusty vial of red restorative.',
        },
      },
    ],
  },
  {
    id: 'act1_sleeping_owlbear_den',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: "The Slumbering Owlbear's Lair",
    subtitle: 'Hollow Bramble Cave · Skill Check',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'A colossal feathered owlbear snores loudly atop a mound of adventurer shields and glittering coins inside a dry limestone cave.',
    choices: [
      {
        id: 'soothe_owlbear',
        label: 'Calm the Beast with Trail Lore (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Animal Handling (WIS)',
        dc: 14,
        autoPassBackground: 'outlander',
        summary: 'DC 14 WIS (Outlander Auto-Pass): Uncommon+ gear & +4 Max HP all; fail takes 2d6 claw swipe.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          maxHpBonusAll: 4,
          xpGrant: 55,
          narrative: 'With gentle clicks and dried meat, you lull the owlbear back to sleep and claim a splendid relic!',
        },
        onFailure: {
          damageDiceAll: '2d6',
          xpGrant: 50,
          narrative: 'An irritated hoot and sweeping talons catch your vanguard (2d6) as you scramble back outside!',
        },
      },
      {
        id: 'swipe_pouch',
        label: 'Snatch the Nearest Belt Pouch (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Stealth (DEX)',
        dc: 13,
        autoPassBackground: 'criminal',
        summary: 'DC 13 DEX (Criminal Auto-Pass): +60 Gold & Greater Healing Potion; fail takes 1d8.',
        onSuccess: {
          goldDelta: 60,
          grantConsumableId: 'potion_greater_healing',
          xpGrant: 45,
          narrative: 'Silent as shadows, you slip away with 60 Gold and a Greater Healing Potion.',
        },
        onFailure: {
          damageDiceAll: '1d8',
          goldDelta: 25,
          narrative: 'A snapping beak clips your cloak (1d8) as you dart away with 25 Gold.',
        },
      },
      {
        id: 'leave_owlbear',
        label: 'Let Sleeping Monsters Lie',
        summary: 'Safe option: +40 XP.',
        onSuccess: {
          xpGrant: 40,
          narrative: 'You tiptoe past the cave mouth without disturbing a single feather.',
        },
      },
    ],
  },
  {
    id: 'act1_dwarven_tinker_wagon',
    act: 1,
    disposition: 'GOOD',
    title: 'The Dwarven Tinkering Wagon',
    subtitle: 'Roadside Forge-Cart · Fortune',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'A soot-smudged hill dwarf waves from a creaking forge-wagon piled with tempered blades, brass trinkets, and bubbling quenching oil. "Pull up a stool, travelers—first temper\'s on the house!"',
    choices: [
      {
        id: 'temper_weapons',
        label: "Let Him Temper Your Party's Gear",
        summary: 'Gain Oil of Sharpness next fight, +10 Temp HP for 2 fights & +50 XP.',
        onSuccess: {
          stagedBuffAll: 'oil_sharpness',
          tempHpFights: { amount: 10, fights: 2 },
          xpGrant: 50,
          narrative: 'Sparks fly across his portable anvil—every weapon gleams razor-keen and every shield gets reinforced!',
        },
      },
      {
        id: 'reforge_pack_item',
        label: 'Commission a Masterwork Reforge (15 Gold)',
        costGold: 15,
        summary: 'Pay 15 Gold: Upgrade 1 Party Pack item upward in rarity (or +20G refund if Pack empty) + +55 XP.',
        onSuccess: {
          upgradeRandomPackItem: true,
          xpGrant: 55,
          narrative: 'With three ringing hammer blows, the dwarf folds glowing runes right into your gear!',
        },
      },
      {
        id: 'work_bellows',
        label: 'Help Work the Forge Bellows (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 13,
        autoPassBackground: 'soldier',
        summary: 'DC 13 STR (Soldier Auto-Pass): 1 active hero permanently gains +1 Primary Stat & +45 Gold!',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          goldDelta: 45,
          xpGrant: 55,
          narrative: 'Pumping the iron bellows builds raw grit—the grateful smith pays 45 Gold and drills your hero in stance work!',
        },
        onFailure: {
          goldDelta: 20,
          xpGrant: 45,
          narrative: 'The heat nearly singes your brows, yet the smith tosses you 20 Gold for the effort.',
        },
      },
    ],
  },
  {
    id: 'act1_roadside_apothecary',
    act: 1,
    disposition: 'NEUTRAL',
    title: "The Hedge-Witch's Kettle",
    subtitle: 'Willow Brook · Crossroads',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt:
      'A cheerful old herbalist stirs a steaming iron cauldron perfumed with rosemary, star-anise, and glowing moss. "Sip for strength, or dare the experimental brew?"',
    choices: [
      {
        id: 'vitality_broth',
        label: 'Buy Bowls of Vitality Broth (15 Gold)',
        costGold: 15,
        summary: 'Pay 15 Gold: +6 Max HP permanently to all heroes.',
        onSuccess: {
          maxHpBonusAll: 6,
          healPct: 0.25,
          xpGrant: 40,
          narrative: 'Hearty herbal warmth mends bruises and permanently strengthens every hero (+6 Max HP)!',
        },
      },
      {
        id: 'experimental_brew',
        label: 'Sample the Glowing Star-Moss Tonic',
        summary: '50% chance: +1 Primary Stat to ALL active heroes! 50% chance: 15 Acid dmg.',
        onSuccess: {
          gambleAlchemist: true,
          xpGrant: 55,
          narrative: 'You raise the bubbling wooden ladles together...',
        },
      },
      {
        id: 'buy_poultices',
        label: 'Ask for Travel Remedies',
        summary: 'Safe option: Gain Mass Healing Scroll & Antitoxin.',
        onSuccess: {
          grantConsumableIds: ['scroll_healing', 'antitoxin'],
          xpGrant: 35,
          narrative: 'She tucks a healing scroll and an antitoxin vial into your pack with a wink.',
        },
      },
    ],
  },
  {
    id: 'act1_cursed_bounty_board',
    act: 1,
    disposition: 'BAD',
    title: 'The Weeping Bounty Post',
    subtitle: 'Hillside Barrow Gate · Peril',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Silvered guild bounties flap beside an unsealed stone barrow. Cold drafts rattle bones inside—alongside the glint of a forgotten reliquary.',
    choices: [
      {
        id: 'clear_barrow',
        label: 'Descend & Purge the Undead Crypt!',
        summary: 'Ambush vs Undead Crypt — Victory guarantees a Rare+ relic & +55 Gold!',
        onSuccess: {
          goldDelta: 55,
          triggerEncounterId: 'undead_crypt',
          encounterRewardMinRarity: 'rare',
          narrative: 'Skeletal swordsmen and a grim Cult Fanatic rise from the alcoves as you cross the threshold!',
        },
      },
      {
        id: 'study_wards',
        label: 'Siphon the Threshold Runes (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 13,
        autoPassBackground: 'sage',
        summary: 'DC 13 INT (Sage Auto-Pass): Refill ALL Spell Slots & Gain Fireball Scroll.',
        onSuccess: {
          refillSlotsAll: true,
          grantConsumableId: 'scroll_fireball',
          xpGrant: 50,
          narrative: 'You unravel the warding sigils safely, channeling their stored magic into your party!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          xpGrant: 40,
          narrative: 'A ward snaps back with icy fire (1d8) before collapsing.',
        },
      },
      {
        id: 'take_silver_nails',
        label: 'Pry Off the Silver Bounty Seals',
        summary: 'Safe option: +35 Gold & +35 XP.',
        onSuccess: {
          goldDelta: 35,
          xpGrant: 35,
          narrative: 'You pocket the silver clasps and keep well clear of the cold barrow.',
        },
      },
    ],
  },
  {
    id: 'act1_fallen_paladin_banner',
    act: 1,
    disposition: 'GOOD',
    title: 'The Tattered Standard of Dawn',
    subtitle: 'Sunlit Ridge · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'A sun-bleached knight\'s standard stands planted in a cleft boulder, humming softly with Lathander\'s lingering grace.',
    choices: [
      {
        id: 'kneel_pray',
        label: 'Offer a Vigil Prayer (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Religion (WIS)',
        dc: 13,
        autoPassBackground: 'acolyte',
        summary: 'DC 13 WIS (Acolyte Auto-Pass): Heal 60% HP & +10 Temp HP for 2 fights.',
        onSuccess: {
          healPct: 0.6,
          tempHpFights: { amount: 10, fights: 2 },
          xpGrant: 50,
          narrative: 'A warm beam of sunrise breaks through the clouds, restoring vitality and warding every champion!',
        },
        onFailure: {
          healPct: 0.35,
          xpGrant: 40,
          narrative: 'Quiet warmth eases your wounds and clears fatigue.',
        },
      },
      {
        id: 'bless_gear',
        label: 'Anoint a Pack Relic Beneath the Banner',
        summary: 'Upgrade 1 Pack item to the next Rarity tier & +40 XP.',
        onSuccess: {
          upgradeRandomPackItem: true,
          xpGrant: 40,
          narrative: 'Golden light traces along steel and leather, awakening dormant enchantments in your Pack!',
        },
      },
      {
        id: 'claim_finial',
        label: 'Salvage the Gilded Spear-Finial',
        summary: 'Safe option: +50 Gold.',
        onSuccess: {
          goldDelta: 50,
          xpGrant: 35,
          narrative: 'You respectfully claim the gilded finial to fund your expedition.',
        },
      },
    ],
  },
  {
    id: 'act1_bridge_toll_riddle',
    act: 1,
    disposition: 'SKILL_CHECK',
    title: "The Stone Gargoyle's Riddle",
    subtitle: 'Old Viaduct Arch · Skill Check',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'A moss-covered bridge gargoyle grinds its stone jaw open: "Answer true, mortals, or pay my toll: What grows heavier the more you lose?"',
    choices: [
      {
        id: 'answer_riddle',
        label: 'Answer "Regret — or a Debt of Pride" (INT Check)',
        checkAbility: 'int',
        skillLabel: 'History (INT)',
        dc: 13,
        autoPassBackground: 'sage',
        summary: 'DC 13 INT (Sage Auto-Pass): Uncommon+ gear & +1 DM Inspiration.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          inspirationDelta: 1,
          xpGrant: 55,
          narrative: 'The gargoyle chuckles like grinding millstones and spits out a glittering chest of adventurer gear!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          xpGrant: 40,
          narrative: 'It huffs a cloud of choking gravel (1d8) before grudgingly letting you pass.',
        },
      },
      {
        id: 'pay_gargoyle',
        label: 'Drop 18 Gold into Its Stone Palm',
        costGold: 18,
        summary: 'Pay 18 Gold: Road Short Rest & +55 Roster XP.',
        onSuccess: {
          shortRest: true,
          xpGrant: 55,
          narrative: 'The gargoyle guards the bridge head while your heroes take a safe Short Rest.',
        },
      },
      {
        id: 'dash_across',
        label: 'Sprint Past Before It Finishes Speaking (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Acrobatics (DEX)',
        dc: 14,
        summary: 'DC 14 DEX: Clean escape + +60 XP; fail takes 1d8 falling masonry.',
        onSuccess: {
          xpGrant: 60,
          goldDelta: 25,
          narrative: 'You vault the parapet cleanly and snag coins dropped by slower travelers!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          xpGrant: 40,
          narrative: 'Loose stonework clips your heels (1d8) as you race off the far span.',
        },
      },
    ],
  },
  {
    id: 'act1_ash_wyrm_egg',
    act: 1,
    disposition: 'GOOD',
    title: 'The Ash-Wyrm’s Nest',
    subtitle: 'Smoldering Hollow · Mutating Relic',
    artPath: './assets/art/event_forge.png',
    prompt:
      'Nestled in warm cinders rests an obsidian-shelled egg pulsing with golden veins. Carry it through battle and it will hatch into a fabled relic—or study its runic shell now for a massive burst of combat insight.',
    choices: [
      {
        id: 'carry_egg',
        label: 'Carry the Unhatched Ash-Wyrm Egg',
        summary: 'Mutating Relic: Hatches into a Golden Legendary item after 3 combat victories!',
        onSuccess: {
          grantMutatingRelic: { name: 'Unhatched Ash-Wyrm Egg', fightsRemaining: 3 },
          xpGrant: 60,
          narrative: 'The warm obsidian egg hums inside your pack—three battles of heat will crack it open.',
        },
      },
      {
        id: 'study_runes',
        label: 'Transcribe the Draconic Shell Runes',
        summary: 'XP Surge: +210 XP to the party (accelerated level-up!).',
        onSuccess: {
          xpGrant: 210,
          narrative: 'Ancient draconic battle-memory floods your party’s instincts (+210 XP)!',
        },
      },
    ],
  },
  {
    id: 'act1_feywild_stone',
    act: 1,
    disposition: 'NEUTRAL',
    title: 'The Feywild Stepping-Stone',
    subtitle: 'Mossy Ring · Quirk & Map Twist',
    artPath: './assets/art/event_shrine.png',
    prompt:
      'A ring of silver toadstools shimmers beside the trail. Step inside to trade a shred of mortal vitality for a permanent Fey Quirk—or bend the mist ahead to turn an upcoming Skirmish into a hidden Sanctuary Camp.',
    choices: [
      {
        id: 'fey_quirk',
        label: 'Accept the Fey Bargain (Permanent Quirk)',
        summary: '1 hero gains Fey-Touched (Start every battle Invisible; -10% Max HP) + 120 XP.',
        onSuccess: {
          grantQuirkOneHero: 'fey_touched',
          xpGrant: 120,
          narrative: 'Silver mist clings to your champion’s cloak—they now begin every fight unseen!',
        },
      },
      {
        id: 'conjure_camp',
        label: 'Fold the Road Into a Hidden Camp',
        summary: 'Map Twist: Transforms an upcoming Skirmish node into a Sanctuary Campfire!',
        onSuccess: {
          transformNextSkirmishTo: 'campfire',
          xpGrant: 70,
          narrative: 'The borderland trail bends through faerie mist, revealing a quiet campfire ahead.',
        },
      },
    ],
  },
];

// =========================================================================
// ACT 2: 30 NON-REPEATING '?' EVENTS (The Sunken & Ashen Marches)
// =========================================================================
export const ACT2_EVENTS: DungeonEventDef[] = [
  {
    id: 'act2_ashen_foundry',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'profane_forge',
    title: 'Kiln of the Ashen Artificer',
    subtitle: 'Sunken Aqueduct · Crossroads',
    artPath: './assets/art/events/profane_forge.png',
    prompt: 'Emerald flames still roar inside a half-drowned dwarven kiln. Strip proficiency limits off one Pack item or melt it for double Gold.',
    choices: [
      { id: 'leave', label: 'Keep Moving', summary: '+60 Roster XP.', onSuccess: { xpGrant: 60, narrative: 'You pass the emerald kiln without disturbing its ward.' } },
    ],
  },
  {
    id: 'act2_drowned_tavern_hero',
    act: 2,
    disposition: 'GOOD',
    title: 'The Lantern of a Fallen Legend',
    subtitle: 'Half-Sunken Watchhouse · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt: 'Beside a green-flamed brazier sits a famed veteran champion whose former company perished in the Marches. They offer to swear into your banner—or bestow their supply stash.',
    choices: [
      {
        id: 'recruit_legend',
        label: 'Swear the Legendary Champion into Your Company',
        summary: 'Recruit a named Legendary Hero (+1 Bonus Feat) directly to your roster!',
        onSuccess: { grantLegendaryRecruit: true, xpGrant: 70, narrative: 'A named Legend joins your expedition, bringing battle-hardened mastery!' },
      },
      {
        id: 'take_stash',
        label: 'Accept Their Supply Cache Instead',
        summary: '+75 Gold & 1 Rare+ unweighted item.',
        onSuccess: { goldDelta: 75, unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 60, narrative: 'They salute and hand over 75 Gold and a prized relic.' },
      },
    ],
  },
  {
    id: 'act2_blight_sluice',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'The Blighted Sluice Gate',
    subtitle: 'Mire Canal · Skill Check',
    artPath: './assets/art/events/cursed_fog.png',
    prompt: 'Toxic spores billow across the sunken bridge. A rusted wheel could divert the poisoned current and uncover a flooded lockbox.',
    choices: [
      {
        id: 'turn_wheel',
        label: 'Heave the Sluice Wheel (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 14,
        summary: 'DC 14 STR: Uncover Rare+ item & +50G; fail deals 10 Acid damage.',
        onSuccess: { goldDelta: 50, unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 70, narrative: 'The gate groans open, draining the blight to expose a sunken strongbox!' },
        onFailure: { damageAll: 10, goldDelta: 20, xpGrant: 45, narrative: 'Blight spray scalds your party (-10 HP) as you salvage 20 Gold.' },
      },
      {
        id: 'detour',
        label: 'Skirt the Mire Edge',
        summary: 'Safe option: Gain 1 Antitoxin & +45 XP.',
        onSuccess: { grantConsumableIds: ['antitoxin'], xpGrant: 45, narrative: 'You harvest clean moss and distill a Vial of Antitoxin.' },
      },
    ],
  },
  {
    id: 'act2_sunken_reliquary',
    act: 2,
    disposition: 'GOOD',
    title: 'Crypt of the Gilded Saint',
    subtitle: 'Submerged Nave · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt: 'Dry air shimmers inside an untouched marble reliquary beneath the aqueduct. Healing candles burn beside a velvet casket.',
    choices: [
      {
        id: 'claim_saint',
        label: 'Rest & Claim the Saint’s Offering',
        summary: 'Short Rest (50% HP + Short-Rest/Pact slots) & +55 Gold.',
        onSuccess: { shortRest: true, goldDelta: 55, xpGrant: 60, narrative: 'Warm gold light restores strength and fills your coffers.' },
      },
    ],
  },
  {
    id: 'act2_ashen_peddler',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'peddler_trade',
    title: 'The Ferryman’s Relic Bargain',
    subtitle: 'Ash-River Dock · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt: 'A cloaked ferryman trades items across rarities: surrender one item from your Party Pack for an unweighted relic one tier higher.',
    choices: [
      { id: 'pass', label: 'Keep Your Pack', summary: '+55 Roster XP.', onSuccess: { xpGrant: 55, narrative: 'The ferryman poles silently back into the mist.' } },
    ],
  },
  {
    id: 'act2_mirror_ash',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'mirror_swap',
    title: 'Pool of Ashen Reflection',
    subtitle: 'Still Cistern · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt: 'Gazing into the quicksilver cistern lets heroes swap any two Ability Scores—or scoop up 55 Gold in sunken silver.',
    choices: [
      { id: 'scoop', label: 'Collect Sunken Silver Coins', summary: '+55 Gold & +1 DM Inspiration.', onSuccess: { goldDelta: 55, inspirationDelta: 1, xpGrant: 50, narrative: 'You gather 55 Gold from the clear basin.' } },
    ],
  },
  {
    id: 'act2_spore_ambush',
    act: 2,
    disposition: 'BAD',
    title: 'Spores of the Weeping Crypt',
    subtitle: 'Collapsed Ossuary · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt: 'Ash-spores burst from a cracked sarcophagus, threatening to sap vitality across the expedition.',
    choices: [
      {
        id: 'fortify_con',
        label: 'Hold Breath & Burn the Spores (CON Check)',
        checkAbility: 'con',
        skillLabel: 'Constitution (CON)',
        dc: 15,
        summary: 'DC 15 CON: Take no harm & loot +45G; fail deals -10 HP.',
        onSuccess: { goldDelta: 45, xpGrant: 70, narrative: 'Torchfire incinerates the cloud cleanly, uncovering 45 Gold!' },
        onFailure: { damageAll: 10, xpGrant: 40, narrative: 'Choking spores coat your lungs (-10 HP).' },
      },
    ],
  },
  {
    id: 'act2_weavestitcher',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'spell_stitcher',
    title: 'The Catacomb Spell-Graft',
    subtitle: 'Runic Alcove · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt: 'An ancient arcane loom offers to stitch a 1/combat spell onto any hero for 20% Max HP.',
    choices: [
      { id: 'skip', label: 'Leave the Loom', summary: '+55 XP.', onSuccess: { xpGrant: 55, narrative: 'You leave the glowing threads untouched.' } },
    ],
  },
  {
    id: 'act2_sunken_arsenal',
    act: 2,
    disposition: 'GOOD',
    title: 'Vault of the Marsh Wardens',
    subtitle: 'Submerged Bastion · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt: 'Sealed behind bronze floodgates lies the Marsh Wardens’ emergency cache.',
    choices: [
      {
        id: 'loot_vault',
        label: 'Claim the Warden Cache',
        summary: '+70 Gold, Superior Healing Potion, Spell Scroll, & 1 unweighted item.',
        onSuccess: { goldDelta: 70, grantConsumableIds: ['potion_superior_healing', 'scroll_fireball'], unweightedGearCount: 1, xpGrant: 65, narrative: 'Your pack bulges with gold, a Superior Healing Potion, a Fireball Scroll, and a relic!' },
      },
    ],
  },
  {
    id: 'act2_hourglass',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'The Sunken Chronometer',
    subtitle: 'Drowned Observatory · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt: 'A half-submerged brass chronometer can reroll the next two rows of the Act 2 Map.',
    choices: [
      { id: 'reroll', label: 'Spin the Chronometer', summary: 'Rerolls upcoming non-Town nodes on next 2 rows + 60 XP.', onSuccess: { rerollNextTwoRows: true, xpGrant: 60, narrative: 'The Marches shift beneath drifting ash!' } },
      { id: 'keep', label: 'Study the Stars Instead', summary: '+1 DM Inspiration & +55 XP.', onSuccess: { inspirationDelta: 1, xpGrant: 55, narrative: 'You chart safe sightlines (+1 DM Inspiration).' } },
    ],
  },
  {
    id: 'act2_blood_atlas',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'Surveyor of the Sunken Causeway',
    subtitle: 'Lantern Pier · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt: 'A hooded surveyor dips a silver quill into crimson ink: pay 15% current HP to claim a Rare+ relic and +12 Temp HP for your next 2 battles.',
    choices: [
      { id: 'pay', label: 'Sign the Blood-Ink Charter (-15% HP)', summary: 'Lose 15% current HP: gain 1 Rare+ relic, +12 Temp HP (2 fights) & +70 XP.', onSuccess: { hpPctCostAll: 0.15, unweightedGearCount: 1, unweightedMinRarity: 'rare', tempHpFights: { amount: 12, fights: 2 }, xpGrant: 70, narrative: 'Crimson ink binds a warding glyph over your party and unlocks a hidden relic cache!' } },
      { id: 'skip', label: 'Decline', summary: '+45 XP.', onSuccess: { xpGrant: 45, narrative: 'You stick to the main stone causeways.' } },
    ],
  },
  {
    id: 'act2_alchemist_mire',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'Laboratory of the Bog Alchemist',
    subtitle: 'Moss-Covered Shed · Skill Check',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt: 'Bubbling retorts line a sunken shelf—identify high-grade elixirs with INT or drink blindly.',
    choices: [
      {
        id: 'int_check',
        label: 'Decipher Alchemical Formulas (INT)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 14,
        autoPassBackground: 'sage',
        summary: 'DC 14 INT: Superior Healing Potion + Resistance Elixir.',
        onSuccess: { grantConsumableIds: ['potion_superior_healing', 'elixir_resist_fire'], xpGrant: 65, narrative: 'Two pristine combat draughts join your supplies!' },
        onFailure: { grantConsumableIds: ['potion_greater_healing'], xpGrant: 40, narrative: 'You salvage one Greater Healing Potion.' },
      },
      {
        id: 'gamble',
        label: 'Drink the Glowing Alembic (50/50)',
        summary: '50% permanent +1 primary stat to all heroes vs. 50% 15 Acid damage.',
        onSuccess: { gambleAlchemist: true, xpGrant: 60, narrative: 'The emerald tonic burns down your throat...' },
      },
    ],
  },
  {
    id: 'act2_mimic_sepulcher',
    act: 2,
    disposition: 'BAD',
    title: 'The Sepulcher Mimic Hoard',
    subtitle: 'Gilded Tomb · Peril',
    artPath: './assets/art/events/mimic_banquet.png',
    prompt: 'A golden coffin springs open with razor teeth!',
    choices: [
      { id: 'fight', label: 'Slay the Sepulcher Mimic!', summary: 'Ambush battle rewarding guaranteed Rare+ unweighted item.', onSuccess: { triggerEncounterId: 'mimic_ambush', encounterRewardMinRarity: 'rare', narrative: 'The gilded monstrosity lunges!' } },
      { id: 'flee', label: 'Retreat (-15% HP, -20G)', summary: 'Escape combat losing 15% HP & 20 Gold.', onSuccess: { hpPctCostAll: 0.15, goldDelta: -20, xpGrant: 30, narrative: 'You slip out of the tomb battered.' } },
    ],
  },
  {
    id: 'act2_patron_shrine',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'patron_altar',
    title: 'Ashen Shrine of Your Patron',
    subtitle: 'Ruined Belfry · Crossroads',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt: 'Your Patron’s sigil blazes through the ashen mist.',
    choices: [
      { id: 'blessing', label: 'Invoke a 2-Fight Barrier', summary: '+14 Temp HP for 2 fights across your warband.', onSuccess: { tempHpFights: { amount: 14, fights: 2 }, xpGrant: 55, narrative: 'Your Patron shields your company for the next two fights!' } },
      { id: 'deepen', label: 'Offer Battle Vows', summary: '+50 Gold, +1 DM Inspiration, Oil of Sharpness across party.', onSuccess: { goldDelta: 50, inspirationDelta: 1, stagedBuffAll: 'oil_sharpness', xpGrant: 60, narrative: 'Your vow echoes across the sunken marsh.' } },
    ],
  },
  {
    id: 'act2_cursed_coffer',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'The Drowned Warchest',
    subtitle: 'Mossy Crypt · Skill Check',
    artPath: './assets/art/events/royal_armory.png',
    prompt: 'A warded obsidian chest gleams beneath dark water.',
    choices: [
      {
        id: 'dex_open',
        label: 'Disarm the Arcane Seal (DEX)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 15,
        autoPassBackground: 'criminal',
        summary: 'DC 15 DEX: Clean Rare+ unweighted item; fail takes 2d8 Necrotic + Rare+ item.',
        onSuccess: { unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 75, narrative: 'The ward clicks off cleanly—revealing a high-tier relic!' },
        onFailure: { damageDiceAll: '2d8', unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 55, narrative: 'Dark sparks scorch the party (2d8), but the Rare+ relic is yours!' },
      },
      { id: 'leave', label: 'Leave It Sealed', summary: '+50 XP.', onSuccess: { xpGrant: 50, narrative: 'You move onward unharmed.' } },
    ],
  },
  // === 15 NEW ACT 2 EVENTS (16–30) ===
  {
    id: 'act2_sunken_bell_tower',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'The Toll of the Sunken Belfry',
    subtitle: 'Ashen Cathedral Ruins · Skill Check',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'A colossal bronze cathedral bell rests half-buried in gray ash. Arcane runes shimmer inside its rim, humming with dormant ward-magic.',
    choices: [
      {
        id: 'ring_bell',
        label: 'Heave the Clapper & Sound the Resonance (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 15,
        autoPassBackground: 'soldier',
        summary: 'DC 15 STR (Soldier Auto-Pass): +8 Max HP all & Refill ALL Spell Slots; fail deals 2d6 Thunder.',
        onSuccess: {
          maxHpBonusAll: 8,
          refillSlotsAll: true,
          xpGrant: 70,
          narrative: 'A golden shockwave clears the ash skyward—fortifying every hero (+8 Max HP) and restoring all Spell Slots!',
        },
        onFailure: {
          damageDiceAll: '2d6',
          xpGrant: 50,
          narrative: 'Discordant bronze echoes rattle your bones (2d6 Thunder) before fading.',
        },
      },
      {
        id: 'read_bell_runes',
        label: 'Decode the Reliquary Compartment (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 14,
        autoPassBackground: 'sage',
        summary: 'DC 14 INT (Sage Auto-Pass): Rare+ unweighted relic & +55 XP.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 55,
          narrative: 'A hidden panel beneath the crown springs open, revealing an untouched sanctuary relic!',
        },
        onFailure: {
          goldDelta: 45,
          xpGrant: 45,
          narrative: 'The secret latch jams, though you gather 45 Gold in ceremonial silver bells.',
        },
      },
      {
        id: 'salvage_bronze',
        label: 'Salvage Gilded Chimes',
        summary: 'Safe option: +75 Gold & +45 XP.',
        onSuccess: {
          goldDelta: 75,
          xpGrant: 45,
          narrative: 'You pry loose fine silver-inlaid chimes worth 75 Gold.',
        },
      },
    ],
  },
  {
    id: 'act2_ashen_blood_coven',
    act: 2,
    disposition: 'BAD',
    title: 'Circle of the Ashen Blood-Coven',
    subtitle: 'Cracked Courtyard · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'Hooded cult fanatics chant around a glowing iron reliquary while skeletal sentries pace the flagstones.',
    choices: [
      {
        id: 'ambush_coven',
        label: 'Shatter the Ritual & Fight the Coven!',
        summary: 'Ambush vs Ashen Cult Coven — Victory guarantees a Rare+ relic!',
        onSuccess: {
          triggerEncounterId: 'act2_cult_coven',
          encounterRewardMinRarity: 'rare',
          narrative: 'Crimson torches flare as the Ashen Cult Coven whirls to meet your charge!',
        },
      },
      {
        id: 'bluff_coven',
        label: 'Pose as Visiting High-Inquisitors (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Deception (CHA)',
        dc: 15,
        autoPassBackground: 'charlatan',
        summary: 'DC 15 CHA (Charlatan Auto-Pass): +1 Primary Stat on 1 hero & Fireball Scroll.',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          grantConsumableId: 'scroll_fireball',
          xpGrant: 70,
          narrative: 'The cowed acolytes hand over a sealed ritual scroll and an empowering tonic before bowing out!',
        },
        onFailure: {
          damageDiceAll: '2d6',
          xpGrant: 50,
          narrative: 'Your disguise cracks under questioning—arcane bolts graze your retreat (2d6)!',
        },
      },
      {
        id: 'loot_supply_tent',
        label: 'Ransack Their Unattended Supply Cart',
        summary: 'Safe option: +65 Gold & Greater Healing Potion.',
        onSuccess: {
          goldDelta: 65,
          grantConsumableId: 'potion_greater_healing',
          xpGrant: 45,
          narrative: 'You quietly empty the cultists\' traveling chest while their chants drown out your footsteps.',
        },
      },
    ],
  },
  {
    id: 'act2_clockwork_automaton',
    act: 2,
    disposition: 'GOOD',
    title: 'The Stalled Gondian Automaton',
    subtitle: 'Sunken Workshop · Fortune',
    artPath: './assets/art/events/profane_forge.png',
    prompt:
      'A masterwork brass war-construct kneels motionless inside a flooded workshop, its chest-forge still faintly glowing.',
    choices: [
      {
        id: 'repair_gears',
        label: 'Rewind Its Mainspring & Recalibrate (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 15,
        autoPassBackground: 'sage',
        summary: 'DC 15 INT (Sage Auto-Pass): Upgrade 1 Pack item + Rare+ gear!',
        onSuccess: {
          upgradeRandomPackItem: true,
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 70,
          narrative: 'Whirring back to life, the construct tempers your Pack gear and salutes with a masterwork weapon!',
        },
        onFailure: {
          goldDelta: 65,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 50,
          narrative: 'The spring snaps, but you recover 65 Gold in gears and pressurized sharpening oil.',
        },
      },
      {
        id: 'salvage_core',
        label: 'Harvest Its Brass Power Core & Oils',
        summary: 'Safe option: +90 Gold & Oil of Sharpness next fight.',
        onSuccess: {
          goldDelta: 90,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 50,
          narrative: 'Its enchanted flywheel fetches top coin and coats your weapons in precision lubricant.',
        },
      },
    ],
  },
  {
    id: 'act2_ossuary_chess_match',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: "The Lich-Scholar's Chessboard",
    subtitle: 'Bone-Carved Cloister · Skill Check',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'Two skeletal hands rest beside an ivory chessboard frozen one move from checkmate. A whisper offers eternal tactical insight—if you see the winning line.',
    choices: [
      {
        id: 'play_sacrifice',
        label: 'Find the Queen-Sacrifice Mate in Two (INT Check)',
        checkAbility: 'int',
        skillLabel: 'History (INT)',
        dc: 15,
        autoPassBackground: 'noble',
        summary: 'DC 15 INT (Noble Auto-Pass): 1 active hero masters a permanent Bonus Feat!',
        onSuccess: {
          grantRandomFeatOneHero: true,
          xpGrant: 75,
          narrative: '"Brilliant!" rasps the disembodied scholar—imprinting a master combat Feat directly into your champion\'s mind!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          xpGrant: 55,
          narrative: 'The ivory pieces burst in necrotic frost (2d8) as the scholar sneers at your blunder.',
        },
      },
      {
        id: 'flip_board',
        label: 'Sweep the Board Aside & Seize the Vault!',
        summary: 'Ambush vs Ossuary Legion — Victory guarantees a Rare+ relic!',
        onSuccess: {
          triggerEncounterId: 'act2_skirmish',
          encounterRewardMinRarity: 'rare',
          narrative: 'Ancient armor rattles upright along the cloister walls as the Ossuary Legion marches!',
        },
      },
      {
        id: 'bow_leave',
        label: 'Offer a Respectful Bow & Move On',
        summary: 'Safe option: +55 Roster XP.',
        onSuccess: {
          xpGrant: 55,
          narrative: 'You leave the timeless game undisturbed.',
        },
      },
    ],
  },
  {
    id: 'act2_mire_lantern_bargain',
    act: 2,
    disposition: 'BAD',
    title: 'Will-o\'-the-Wisp Lanterns',
    subtitle: 'Sunken Bog Causeway · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'Emerald marsh-lights drift lazily above half-sunken merchant chests. Are they marking treasure—or luring travelers toward mire-predators?',
    choices: [
      {
        id: 'follow_wisp',
        label: 'Read the Safe Stepping Stones (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Survival (WIS)',
        dc: 15,
        autoPassBackground: 'outlander',
        summary: 'DC 15 WIS (Outlander Auto-Pass): Rare+ gear & Antitoxin; fail triggers Mire Stalkers ambush!',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          grantConsumableId: 'antitoxin',
          xpGrant: 70,
          narrative: 'You skirt the false sinkholes cleanly and hoist a waterproof iron relic-chest from the peat!',
        },
        onFailure: {
          triggerEncounterId: 'act2_mire_stalkers',
          encounterRewardMinRarity: 'rare',
          narrative: 'The muck erupts beneath your boots—a Mire Troll and Plague Stalkers lunge out of the reeds!',
        },
      },
      {
        id: 'bottle_wisp',
        label: 'Trap a Marsh-Light in a Glass Flask (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 14,
        summary: 'DC 14 DEX: Refill ALL Spell Slots & +15 Temp HP for 2 fights; fail deals 1d8 Lightning.',
        onSuccess: {
          refillSlotsAll: true,
          tempHpFights: { amount: 15, fights: 2 },
          xpGrant: 60,
          narrative: 'Captured ethereal radiance surges through your spellcasters and shields the vanguard!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          xpGrant: 45,
          narrative: 'The wisp crackles through your gloves (1d8) and darts into the mist.',
        },
      },
      {
        id: 'skirt_bog',
        label: 'Keep Strictly to the High Stone Causeway',
        summary: 'Safe option: +50 XP.',
        onSuccess: {
          xpGrant: 50,
          narrative: 'You keep dry boots and leave the deceitful lights behind.',
        },
      },
    ],
  },
  {
    id: 'act2_petrified_vanguard',
    act: 2,
    disposition: 'GOOD',
    title: 'The Garden of Petrified Heroes',
    subtitle: 'Basalt Courtyard · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'Lifelike stone statues of fallen adventurers stand frozen mid-charge around a dry fountain, still clutching polished packs and charms.',
    choices: [
      {
        id: 'search_plinths',
        label: 'Pry Loose Their Unpetrified Relics (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 14,
        autoPassBackground: 'criminal',
        summary: 'DC 14 DEX (Criminal Auto-Pass): Rare+ gear & +55 Gold.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          goldDelta: 55,
          xpGrant: 60,
          narrative: 'You deftly free a gleaming enchanted relic and a coin-belt without chipping a single statue.',
        },
        onFailure: {
          goldDelta: 40,
          xpGrant: 50,
          narrative: 'Stone fingers refuse to budge, though you gather 40 Gold scattered around the plinths.',
        },
      },
      {
        id: 'anoint_statue',
        label: 'Anoint a Fallen Champion with Sacred Oil (25 Gold)',
        costGold: 25,
        summary: 'Pay 25 Gold: 1 active hero gains +1 Primary Stat.',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          xpGrant: 60,
          narrative: 'A grateful spirit drifts free from the marble, bestowing its battle prowess upon one of your heroes!',
        },
      },
      {
        id: 'pay_respects',
        label: 'Salute the Fallen Vanguard',
        summary: 'Safe option: +1 DM Inspiration & +60 XP.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 60,
          narrative: 'Solemn resolve steels your party for the Marches ahead.',
        },
      },
    ],
  },
  {
    id: 'act2_plague_doctor_wagon',
    act: 2,
    disposition: 'NEUTRAL',
    title: "The Masked Apothecary's Caravan",
    subtitle: 'Foggy Crossroads · Crossroads',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt:
      'A beaked plague-doctor leans out of a lacquered black wagon rattling with emerald flasks. "The Mire rots lungs—care for an inoculation, or something bolder?"',
    choices: [
      {
        id: 'buy_inoculation',
        label: 'Purchase Full Party Inoculation (25 Gold)',
        costGold: 25,
        summary: 'Pay 25 Gold: +8 Max HP all & Gain 2 Antitoxins.',
        onSuccess: {
          maxHpBonusAll: 8,
          grantConsumableIds: ['antitoxin', 'antitoxin'],
          xpGrant: 50,
          narrative: 'Bitter herbal draughts fortify every hero\'s constitution (+8 Max HP) and fill your belt with Antitoxin!',
        },
      },
      {
        id: 'risk_crimson_tincture',
        label: 'Drink the Experimental Crimson Tincture',
        summary: '50% chance: +1 Primary Stat ALL active heroes! 50% chance: 15 Acid dmg.',
        onSuccess: {
          gambleAlchemist: true,
          xpGrant: 65,
          narrative: 'The doctor unstoppers four glowing red ampoules...',
        },
      },
      {
        id: 'trade_medical_lore',
        label: 'Exchange Field-Medicine Notes (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Medicine (WIS)',
        dc: 14,
        autoPassBackground: 'acolyte',
        summary: 'DC 14 WIS (Acolyte Auto-Pass): Heal 60% HP & Gain Mass Healing Scroll.',
        onSuccess: {
          healPct: 0.6,
          grantConsumableId: 'scroll_healing',
          xpGrant: 55,
          narrative: 'Delighted by your surgical advice, he patches every wound and gifts a Mass Healing Scroll!',
        },
        onFailure: {
          healPct: 0.25,
          xpGrant: 45,
          narrative: 'He grunts politely and hands over clean bandages (25% HP healed).',
        },
      },
    ],
  },
  {
    id: 'act2_whispering_gallows',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'The Whispering Crossroads Gibbet',
    subtitle: 'Ash-Swept Junction · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt:
      'A silvered mariner\'s compass swings gently from an iron signpost, its needle spinning toward hidden paths across the Ashen Marches.',
    choices: [
      {
        id: 'claim_compass',
        label: 'Salvage the Wayfinder Stash',
        summary: 'Gain +70 Gold, a Greater Healing Potion, Oil of Sharpness & +55 XP.',
        onSuccess: {
          goldDelta: 70,
          grantConsumableIds: ['potion_greater_healing', 'oil_sharpness'],
          xpGrant: 55,
          narrative: 'Tucked beneath the signpost is a sealed courier pouch holding 70 Gold, a Greater Healing Potion, and Oil of Sharpness!',
        },
      },
      {
        id: 'consult_spirits',
        label: 'Listen to the Crossroads Omens (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Insight (WIS)',
        dc: 14,
        autoPassBackground: 'acolyte',
        summary: 'DC 14 WIS (Acolyte Auto-Pass): Reroll next 2 map rows & +1 DM Inspiration.',
        onSuccess: {
          rerollNextTwoRows: true,
          inspirationDelta: 1,
          xpGrant: 60,
          narrative: 'Spectral warnings steer you clear of ambushes and reshape the upcoming routes!',
        },
        onFailure: {
          inspirationDelta: 1,
          xpGrant: 45,
          narrative: 'Only fragments come through, yet fate still grants +1 DM Inspiration.',
        },
      },
    ],
  },
  {
    id: 'act2_dwarven_vault_door',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'The Sealed Runesmith Vault',
    subtitle: 'Collapsed Mine Gallery · Skill Check',
    artPath: './assets/art/events/profane_forge.png',
    prompt:
      'Three rotating mithral cipher-rings seal a forgotten dwarven clan treasury untouched since the Ashen Fall.',
    choices: [
      {
        id: 'crack_tumbler',
        label: 'Pick the Mithral Cipher Rings (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 15,
        autoPassBackground: 'criminal',
        summary: 'DC 15 DEX (Criminal Auto-Pass): Upgrade 1 Pack item & Rare+ relic; fail triggers 2d8 Fire glyph.',
        onSuccess: {
          upgradeRandomPackItem: true,
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 70,
          narrative: 'Three resonant clicks! The vault swings open onto masterwork dwarven relics and rune-oils!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          unweightedGearCount: 1,
          unweightedMinRarity: 'uncommon',
          xpGrant: 50,
          narrative: 'A scorching ward flashes (2d8), yet blows the door ajar enough to grab an Uncommon+ item.',
        },
      },
      {
        id: 'force_bar',
        label: 'Shatter the Stone Latch with Brute Force (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 16,
        autoPassBackground: 'soldier',
        summary: 'DC 16 STR (Soldier Auto-Pass): +110 Gold & Oil of Sharpness; fail deals 1d10 recoil.',
        onSuccess: {
          goldDelta: 110,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 65,
          narrative: 'Masonry cracks and yields a gleaming coffer of dwarven bullion and tempering oil!',
        },
        onFailure: {
          damageDiceAll: '1d10',
          goldDelta: 45,
          narrative: 'The iron bar rebounds painfully (1d10), dislodging a small sack of 45 Gold.',
        },
      },
      {
        id: 'leave_vault',
        label: 'Leave the Clan Treasury Sealed',
        summary: 'Safe option: +55 XP.',
        onSuccess: {
          xpGrant: 55,
          narrative: 'You leave the sleeping dwarven runes undisturbed.',
        },
      },
    ],
  },
  {
    id: 'act2_spectral_tavern',
    act: 2,
    disposition: 'GOOD',
    title: 'The Inn of the Last Lantern',
    subtitle: 'Phantasmal Timber Hall · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'Warm hearthlight and lively fiddle music pour from a tidy timber inn standing impossibly whole amid the ash wastes.',
    choices: [
      {
        id: 'feast_rest',
        label: 'Pay 20 Gold for Hot Stew & Hearth-Rest',
        costGold: 20,
        summary: 'Pay 20 Gold: Road Short Rest & Refill ALL Spell Slots!',
        onSuccess: {
          shortRest: true,
          refillSlotsAll: true,
          xpGrant: 60,
          narrative: 'Spiced mutton stew and roaring hearth-fire restore mind, body, and every single spell slot!',
        },
      },
      {
        id: 'duel_bard',
        label: 'Trade Tall Tales with the Spectral Bard (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Performance (CHA)',
        dc: 15,
        autoPassBackground: 'charlatan',
        summary: 'DC 15 CHA (Charlatan Auto-Pass): +15 Temp HP for 2 fights & +1 DM Inspiration.',
        onSuccess: {
          tempHpFights: { amount: 15, fights: 2 },
          inspirationDelta: 1,
          xpGrant: 65,
          narrative: 'The spectral crowd erupts in cheers, weaving a heroic ballad that shields your party for 2 fights!',
        },
        onFailure: {
          healPct: 0.25,
          xpGrant: 50,
          narrative: 'Your joke lands flat, yet the innkeeper still pours everyone a revitalizing mug (25% HP).',
        },
      },
      {
        id: 'buy_provisions',
        label: 'Pack Two Greater Healing Draughts',
        summary: 'Safe option: Gain 2 Greater Healing Potions.',
        onSuccess: {
          grantConsumableIds: ['potion_greater_healing', 'potion_greater_healing'],
          xpGrant: 45,
          narrative: 'The ghostly barkeep slides two corked ruby bottles across the counter with a wink.',
        },
      },
    ],
  },
  {
    id: 'act2_weeping_obsidian_idol',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'Idol of the Weeping Sun',
    subtitle: 'Basalt Amphitheater · Crossroads',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Tears of liquid gold trickle down a fractured sun-idol into a basin of warm ash. The shrine hums with both purification and fierce power.',
    choices: [
      {
        id: 'drink_tears',
        label: 'Drink the Liquid Solar Gold (CON Check)',
        checkAbility: 'con',
        skillLabel: 'Endurance (CON)',
        dc: 15,
        summary: 'DC 15 CON: +8 Max HP all & +1 Primary Stat on 1 hero; fail deals -8 HP + +75 Gold.',
        onSuccess: {
          maxHpBonusAll: 8,
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          xpGrant: 70,
          narrative: 'Radiant heat courses through your veins without burning, permanently elevating your vitality and might!',
        },
        onFailure: {
          damageAll: 8,
          goldDelta: 75,
          xpGrant: 50,
          narrative: 'The scalding draft blisters throats (-8 HP), though cooled droplets leave 75 Gold behind.',
        },
      },
      {
        id: 'cleanse_idol',
        label: 'Purify a Dark Pact at the Sun Basin',
        summary: 'Cleanse 1 active Sacrificial Pact (or +1 Inspiration) & Heal 35% HP.',
        onSuccess: {
          cleansePatron: true,
          healPct: 0.35,
          xpGrant: 55,
          narrative: 'Golden steam lifts dark oaths from your shoulders and eases battle fatigue.',
        },
      },
      {
        id: 'scrape_gold',
        label: 'Collect the Cooled Gold Droplets',
        summary: 'Safe option: +80 Gold.',
        onSuccess: {
          goldDelta: 80,
          xpGrant: 45,
          narrative: 'You gather a tidy pouch of pure gilded nuggets.',
        },
      },
    ],
  },
  {
    id: 'act2_mercenary_quartermaster',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'The Deserter Quartermaster',
    subtitle: 'Overturned Siege Wagon · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'A scarred quartermaster sits atop a cracked siege-wagon crammed with army whetstones, stolen armor crates, and ciphered orders.',
    choices: [
      {
        id: 'buy_reforge',
        label: 'Pay 30 Gold for a Field-Armory Reforge',
        costGold: 30,
        summary: 'Pay 30 Gold: Upgrade 1 Pack item to next Rarity & Oil of Sharpness next fight.',
        onSuccess: {
          upgradeRandomPackItem: true,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 55,
          narrative: 'He hammers masterwork steel plates into your gear and coats your weapons in war-oil!',
        },
      },
      {
        id: 'intimidate_qm',
        label: 'Demand His Contraband Chest (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Intimidation (STR)',
        dc: 15,
        autoPassBackground: 'soldier',
        summary: 'DC 15 STR (Soldier Auto-Pass): Rare+ gear & +50 Gold; fail takes 1d8 crossbolt graze.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          goldDelta: 50,
          xpGrant: 65,
          narrative: 'Recognizing veterans who mean business, he tosses over the officers\' strongbox and bolts!',
        },
        onFailure: {
          damageDiceAll: '1d8',
          goldDelta: 30,
          xpGrant: 45,
          narrative: 'He fires a warning bolt (1d8) while fleeing, leaving 30 Gold spilled in the mud.',
        },
      },
      {
        id: 'swap_intel',
        label: 'Trade Frontier Scouting Reports',
        summary: 'Safe option: +1 DM Inspiration & +65 Roster XP.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 65,
          narrative: 'He marks enemy patrol timings in your ledger before tipping his cap.',
        },
      },
    ],
  },
  {
    id: 'act2_mirror_pool_reflection',
    act: 2,
    disposition: 'NEUTRAL',
    interactiveKind: 'mirror_swap',
    title: 'The Quicksilver Cistern',
    subtitle: 'Underground Aqueduct · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'An underground basin of mirror-smooth liquid mercury reflects your party\'s hidden potential—letting one hero swap any two Ability Scores permanently.',
    choices: [
      {
        id: 'harvest_mercury',
        label: 'Bottle Alchemical Quicksilver Instead',
        summary: '+65 Gold & Spell Scroll: Fireball.',
        onSuccess: {
          goldDelta: 65,
          grantConsumableId: 'scroll_fireball',
          xpGrant: 55,
          narrative: 'You fill sealed glass phials with gleaming quicksilver and recover a submerged Fireball Scroll.',
        },
      },
    ],
  },
  {
    id: 'act2_cursed_warhorn',
    act: 2,
    disposition: 'GOOD',
    title: 'Horn of the Ashen Vanguard',
    subtitle: 'Shattered Palisade · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'A mammoth-ivory warhorn banded in bronze rests atop a ruined bastion. Faint ancestral battle-hymns echo from its mouthpiece.',
    choices: [
      {
        id: 'sound_horn',
        label: 'Sound a Rallying Blast Across the Ridge',
        summary: 'Oil of Sharpness next fight, +15 Temp HP for 2 fights & +1 DM Inspiration!',
        onSuccess: {
          stagedBuffAll: 'oil_sharpness',
          tempHpFights: { amount: 15, fights: 2 },
          inspirationDelta: 1,
          xpGrant: 60,
          narrative: 'A thunderous note rolls across the Marches—igniting battle-fervor across your entire company!',
        },
      },
      {
        id: 'study_carvings',
        label: 'Decipher the Horn\'s Runic Tactics (INT Check)',
        checkAbility: 'int',
        skillLabel: 'History (INT)',
        dc: 14,
        autoPassBackground: 'sage',
        summary: 'DC 14 INT (Sage Auto-Pass): 1 active hero permanently gains +1 Primary Stat!',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          xpGrant: 65,
          narrative: 'Centuries of war-craft engraved along the ivory unlock a permanent leap in combat skill!',
        },
        onFailure: {
          xpGrant: 55,
          goldDelta: 35,
          narrative: 'The ancient runes resist translation, though bronze fittings net 35 Gold.',
        },
      },
      {
        id: 'sell_horn',
        label: 'Carry the Ivory Trophy for Trade',
        summary: 'Safe option: +80 Gold.',
        onSuccess: {
          goldDelta: 80,
          xpGrant: 45,
          narrative: 'Collectors in the next town will pay handsomely for pristine mammoth ivory.',
        },
      },
    ],
  },
  {
    id: 'act2_blind_oracle_cards',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'The Blind Oracle of the Marches',
    subtitle: 'Cinder Pavilion · Crossroads',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'A veiled seer lays three ash-stained arcana face up on a stone slab: the Iron Crown, the Overflowing Chalice, and the Gilded Coin.',
    choices: [
      {
        id: 'take_crown',
        label: 'Claim the Iron Crown (Blood-Bought Mastery)',
        summary: 'Active Party loses 20% current HP, but 1 active hero masters a permanent Bonus Feat!',
        onSuccess: {
          hpPctCostAll: 0.2,
          grantRandomFeatOneHero: true,
          xpGrant: 70,
          narrative: 'Crimson thorns bite lightly—and crown one champion with a permanent D&D Feat!',
        },
      },
      {
        id: 'take_chalice',
        label: 'Claim the Overflowing Chalice',
        summary: 'Heal 70% HP & Refill ALL Spell Slots and Class Charges!',
        onSuccess: {
          healPct: 0.7,
          refillSlotsAll: true,
          xpGrant: 55,
          narrative: 'Cool silver light washes over your party, mending wounds and refilling all magic!',
        },
      },
      {
        id: 'take_coin',
        label: 'Claim the Gilded Coin',
        summary: 'Safe option: +95 Gold & +50 XP.',
        onSuccess: {
          goldDelta: 95,
          xpGrant: 50,
          narrative: 'Heavy sovereigns materialize inside your pack as the pavilion dissolves into drifting embers.',
        },
      },
    ],
  },
  {
    id: 'act2_ghost_blademaster',
    act: 2,
    disposition: 'NEUTRAL',
    title: 'The Ghostly Blademaster’s Spar',
    subtitle: 'Ashen Courtyard · Training & Subclass Epiphany',
    artPath: './assets/art/event_obelisk.png',
    prompt:
      'A translucent grandmaster leans on a notched wooden blade. “Show me your stance, and I will sharpen your reflexes—or shatter your habits into a brand-new discipline.”',
    choices: [
      {
        id: 'spar_xp_quirk',
        label: 'Spar Until Dawn (Huge XP + Quick-Draw Quirk)',
        summary: '+260 XP to the party & 1 hero gains Quick-Draw (15% faster Actions; -1 Atk).',
        onSuccess: {
          xpGrant: 260,
          grantQuirkOneHero: 'quick_draw',
          narrative: 'Bruised but razor-sharp, your warband leaves the courtyard with massive combat mastery!',
        },
      },
      {
        id: 'subclass_epiphany',
        label: 'Seek a Subclass Epiphany',
        summary: '1 hero shifts into a new natural 5e Subclass from the full catalog + 160 XP.',
        onSuccess: {
          rerollOneHeroSubclass: true,
          xpGrant: 160,
          narrative: 'A single strike shatters old muscle memory—unlocking a completely new subclass discipline!',
        },
      },
    ],
  },
  {
    id: 'act2_blood_compass',
    act: 2,
    disposition: 'SKILL_CHECK',
    title: 'The Cartographer’s Storm-Compass',
    subtitle: 'Shattered Watchtower · Map & Quirk',
    artPath: './assets/art/event_vault.png',
    prompt:
      'A brass storm-compass spins wildly on an oak map table, humming with static. You can mark a nearby ambush for Elite hunting—or absorb its crackling charge.',
    choices: [
      {
        id: 'mark_elite_hunt',
        label: 'Chart an Elite Hunt on the Road Ahead',
        summary: 'Map Twist: Transforms an upcoming Skirmish into a High-XP / High-Loot Elite Hunt + 110 XP!',
        onSuccess: {
          transformNextSkirmishTo: 'elite',
          xpGrant: 110,
          narrative: 'Red ink bleeds across your scroll—an Elite warband’s cache is now marked for plunder!',
        },
      },
      {
        id: 'absorb_storm',
        label: 'Touch the Spinning Needle (Storm-Kissed Quirk)',
        summary: '1 hero gains Storm-Kissed (+3 Init & 5 ft knockback on hit; -1 AC) + 140 XP.',
        onSuccess: {
          grantQuirkOneHero: 'storm_kissed',
          xpGrant: 140,
          narrative: 'Static arcs down your hero’s weapon—every strike now carries a thunderclap shove!',
        },
      },
    ],
  },
];

// =========================================================================
// ACT 3: 30 NON-REPEATING '?' EVENTS (The Shattered Sanctum & Abyssal Spire)
// =========================================================================
export const ACT3_EVENTS: DungeonEventDef[] = [
  {
    id: 'act3_planar_forge',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'profane_forge',
    title: 'Anvil of the Astral Smith',
    subtitle: 'Floating Crucible · Crossroads',
    artPath: './assets/art/events/profane_forge.png',
    prompt: 'Starfire burns across a hovering obsidian anvil. Strip proficiency requirements from one Pack item (`Universal Mastery`) or melt it for 2x Gold.',
    choices: [
      { id: 'skip', label: 'Pass the Crucible', summary: '+80 Roster XP.', onSuccess: { xpGrant: 80, narrative: 'You step across the floating bridge toward the Spire.' } },
    ],
  },
  {
    id: 'act3_legendary_vanguard',
    act: 3,
    disposition: 'GOOD',
    title: 'Oath of the Shattered Champion',
    subtitle: 'Sanctum Bastion · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt: 'A legendary hero stands solitary watch at the edge of the Abyssal Spire, ready to lend their mythic blade to your Level 9–12 assault.',
    choices: [
      {
        id: 'recruit',
        label: 'Recruit the Legendary Champion',
        summary: 'Recruit a named Legendary Hero (+1 Bonus Feat) directly to your roster!',
        onSuccess: { grantLegendaryRecruit: true, xpGrant: 90, narrative: 'A legendary hero swears to shatter the Spire alongside you!' },
      },
      {
        id: 'gift',
        label: 'Accept Their Legendary Relic Instead',
        summary: 'Guaranteed Golden Legendary Equipment item!',
        onSuccess: { unweightedGearCount: 1, unweightedMinRarity: 'legendary', xpGrant: 85, narrative: 'They press a gleaming Golden Legendary artifact into your hands!' },
      },
    ],
  },
  {
    id: 'act3_astral_mirror',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'mirror_swap',
    title: 'Prism of Shattered Selves',
    subtitle: 'Obsidian Gallery · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt: 'Swap any two Ability Scores on your heroes before the final ascent—or shatter it for 85 Gold & +1 DM Inspiration.',
    choices: [
      { id: 'shatter', label: 'Shatter the Prism (+85G, +1 Insp)', summary: 'Gain +85 Gold & +1 DM Inspiration.', onSuccess: { goldDelta: 85, inspirationDelta: 1, xpGrant: 75, narrative: 'Astral shards turn to pure gold in your pack!' } },
    ],
  },
  {
    id: 'act3_celestial_hearth',
    act: 3,
    disposition: 'GOOD',
    title: 'Sanctuary of the Silver Chord',
    subtitle: 'Shielded Spire Terrace · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt: 'A quiet pocket of silver light shelters your heroes from the planar storm.',
    choices: [
      { id: 'rest', label: 'Take a Planar Short Rest', summary: '50% HP heal, Short-Rest/Pact slots restored, +1 Inspiration.', onSuccess: { shortRest: true, inspirationDelta: 1, xpGrant: 75, narrative: 'Restored and focused, your champions prepare for the Spire peak!' } },
    ],
  },
  {
    id: 'act3_void_broker',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'peddler_trade',
    title: 'The Abyssal Artifact Broker',
    subtitle: 'Rift Bazaar · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt: 'Trade 1 item from your Pack for a pure random unweighted item one rarity tier higher—Rare items ascend straight to Golden Legendary!',
    choices: [
      { id: 'leave', label: 'Decline the Trade', summary: '+70 XP.', onSuccess: { xpGrant: 70, narrative: 'You pocket your relics and press onward.' } },
    ],
  },
  {
    id: 'act3_spell_loom',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'spell_stitcher',
    title: 'Weave-Loom of the High Spire',
    subtitle: 'Arcane Vault · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt: 'Sacrifice 20% Max HP on a hero to graft a free 1/combat spell or expand a caster’s grimoire.',
    choices: [
      { id: 'leave', label: 'Step Away from the Loom', summary: '+70 XP.', onSuccess: { xpGrant: 70, narrative: 'The silver loom hums silently behind you.' } },
    ],
  },
  {
    id: 'act3_imperial_treasury',
    act: 3,
    disposition: 'GOOD',
    title: 'The Shattered Vault of Kings',
    subtitle: 'Floating Treasury · Fortune',
    artPath: './assets/art/events/royal_armory.png',
    prompt: 'An unguarded planar treasury spills golden coins and mythic armaments.',
    choices: [
      { id: 'claim', label: 'Claim the Spire Spoils', summary: '+95 Gold, 2 Superior Healing Potions, & 1 Rare+ unweighted item.', onSuccess: { goldDelta: 95, grantConsumableIds: ['potion_superior_healing', 'potion_superior_healing'], unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 85, narrative: 'You claim 95 Gold, two Superior Healing Potions, and a gleaming high-tier relic!' } },
    ],
  },
  {
    id: 'act3_dawn_well',
    act: 3,
    disposition: 'GOOD',
    title: 'Wellspring of Astral Dawn',
    subtitle: 'Radiant Rift · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt: 'Starlight pools in an obsidian crater, washing away every scar.',
    choices: [
      { id: 'drink', label: 'Bathe in Starlight', summary: 'Heal 35% HP & +18 Temporary HP for 2 fights.', onSuccess: { tempHpFights: { amount: 18, fights: 2 }, healPct: 0.35, xpGrant: 75, narrative: 'Radiant starlight wraps the party in +18 Temp HP for 2 fights!' } },
    ],
  },
  {
    id: 'act3_chrono_rift',
    act: 3,
    disposition: 'NEUTRAL',
    title: 'Fractured Hourglass of the Spire',
    subtitle: 'Temporal Bridge · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt: 'Shattered temporal sand lets you reroll the next two rows of the Act 3 Map.',
    choices: [
      { id: 'reroll', label: 'Turn the Temporal Rift', summary: 'Rerolls upcoming non-Town nodes on next 2 rows + 80 XP.', onSuccess: { rerollNextTwoRows: true, xpGrant: 80, narrative: 'The Spire’s corridors reconfigure across your atlas!' } },
      { id: 'keep', label: 'Anchor Present Time', summary: '+1 DM Inspiration & +70 XP.', onSuccess: { inspirationDelta: 1, xpGrant: 70, narrative: 'Time steadies around your heroes (+1 DM Inspiration).' } },
    ],
  },
  {
    id: 'act3_blood_charter',
    act: 3,
    disposition: 'NEUTRAL',
    title: 'Blood-Ink of the Obsidian Spire',
    subtitle: 'Planar Waystation · Crossroads',
    artPath: './assets/art/events/cartographer_ink.png',
    prompt: 'An astral surveyor dips a silver quill into crimson ink: pay 15% current HP to claim a Very-Rare+ relic and restore all Spell Slots before the final climb.',
    choices: [
      { id: 'pay', label: 'Sign the Obsidian Charter (-15% HP)', summary: 'Lose 15% current HP: gain 1 Very-Rare+ relic, restore all Spell Slots & +90 XP.', onSuccess: { hpPctCostAll: 0.15, unweightedGearCount: 1, unweightedMinRarity: 'very-rare', refillSlotsAll: true, xpGrant: 90, narrative: 'Crimson runes sear into your ledger, conjuring an astral relic and refilling every spell slot!' } },
      { id: 'skip', label: 'Decline', summary: '+60 XP.', onSuccess: { xpGrant: 60, narrative: 'You preserve your vitality for the final boss.' } },
    ],
  },
  {
    id: 'act3_patron_obelisk',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'patron_altar',
    title: 'Pinnacle Altar of Your Patron',
    subtitle: 'Spire Sanctum · Crossroads',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt: 'Your Patron’s voice booms through the planar thunder before the final battle.',
    choices: [
      { id: 'cleanse', label: 'Cleanse Sacrificial Pact (100G & -8 HP)', costGold: 100, summary: 'Purge an active Sacrificial Pact before the Final Boss.', onSuccess: { cleansePatron: true, damageAll: 8, xpGrant: 75, narrative: 'Your dark debt dissolves in astral fire.' } },
      { id: 'empower', label: 'Receive Final War-Blessing', summary: '+60 Gold, +1 Inspiration, Oil of Sharpness & +15 Temp HP for 2 fights.', onSuccess: { goldDelta: 60, inspirationDelta: 1, stagedBuffAll: 'oil_sharpness', tempHpFights: { amount: 15, fights: 2 }, xpGrant: 85, narrative: 'Your Patron’s full might blazes across your blades!' } },
    ],
  },
  {
    id: 'act3_abyssal_fog',
    act: 3,
    disposition: 'BAD',
    title: 'Abyssal Rift Miasma',
    subtitle: 'Cracked Causeway · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt: 'Violet planar fallout sweeps across the bridge, draining stamina and scorching gold.',
    choices: [
      {
        id: 'save_con',
        label: 'Channel Fortitude Through the Rift (CON Check)',
        checkAbility: 'con',
        skillLabel: 'Constitution (CON)',
        dc: 16,
        summary: 'DC 16 CON: Avoid harm & claim +60G; fail deals -8 HP & -20 Gold.',
        onSuccess: { goldDelta: 60, xpGrant: 85, narrative: 'You stride through the planar storm and harvest 60G in star-crystals!' },
        onFailure: { damageAll: 8, goldDelta: -20, xpGrant: 50, narrative: 'Planar static batters the party (-8 HP, -20 Gold).' },
      },
    ],
  },
  {
    id: 'act3_mimic_throne',
    act: 3,
    disposition: 'BAD',
    title: 'The Mimic Reliquary',
    subtitle: 'Obsidian Antechamber · Peril',
    artPath: './assets/art/events/mimic_banquet.png',
    prompt: 'A throne of gilded skulls twists into a colossal planar Mimic!',
    choices: [
      { id: 'fight', label: 'Battle the Planar Mimic!', summary: 'Ambush combat rewarding guaranteed Rare+ unweighted item.', onSuccess: { triggerEncounterId: 'mimic_ambush', encounterRewardMinRarity: 'rare', narrative: 'The gilded monstrosity erupts in acid and teeth!' } },
      { id: 'flee', label: 'Break Contact (-15% HP, -25G)', summary: 'Escape losing 15% HP & 25 Gold.', onSuccess: { hpPctCostAll: 0.15, goldDelta: -25, xpGrant: 40, narrative: 'You vault over the collapsing dais.' } },
    ],
  },
  {
    id: 'act3_planar_alchemist',
    act: 3,
    disposition: 'SKILL_CHECK',
    title: 'Spire Apothecary Vault',
    subtitle: 'Crystalline Lab · Skill Check',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt: 'Volatile planar elixirs shimmer behind cracked glass.',
    choices: [
      {
        id: 'int_check',
        label: 'Extract Combat Elixirs (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 15,
        autoPassBackground: 'sage',
        summary: 'DC 15 INT: Claim Potion of Speed + Spell Scroll: Mass Healing.',
        onSuccess: { grantConsumableIds: ['potion_speed', 'scroll_healing'], xpGrant: 85, narrative: 'You bottle pristine planar consumables!' },
        onFailure: { grantConsumableIds: ['elixir_resist_fire'], xpGrant: 50, narrative: 'You salvage a Resistance Elixir.' },
      },
      { id: 'gamble', label: 'Quaff the Star-Elixir Blindly (50/50)', summary: '50% permanent +1 primary stat to all heroes vs. 50% 15 Acid damage.', onSuccess: { gambleAlchemist: true, xpGrant: 75, narrative: 'Liquid starfire floods your veins...' } },
    ],
  },
  {
    id: 'act3_sealed_vault',
    act: 3,
    disposition: 'SKILL_CHECK',
    title: 'The Abyssal Lockbox',
    subtitle: 'Sanctum Gate · Skill Check',
    artPath: './assets/art/events/royal_armory.png',
    prompt: 'A mythic seal guards an obsidian vault overflowing with golden aura.',
    choices: [
      {
        id: 'dex_pick',
        label: 'Disarm the Planar Lock (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Sleight of Hand (DEX)',
        dc: 16,
        autoPassBackground: 'criminal',
        summary: 'DC 16 DEX: Clean Legendary/Rare+ item; fail deals 2d8 Necrotic + Rare+ item.',
        onSuccess: { unweightedGearCount: 1, unweightedMinRarity: 'legendary', xpGrant: 95, narrative: 'The planar lock opens cleanly—revealing a Golden Legendary Relic!' },
        onFailure: { damageDiceAll: '2d8', unweightedGearCount: 1, unweightedMinRarity: 'rare', xpGrant: 65, narrative: 'Planar feedback burns the party (2d8), yet yields a Rare+ relic!' },
      },
      { id: 'leave', label: 'Leave It Sealed', summary: '+65 XP.', onSuccess: { xpGrant: 65, narrative: 'You preserve your HP for the Obsidian Arch-Warlord.' } },
    ],
  },
  // === 15 NEW ACT 3 EVENTS (16–30) ===
  {
    id: 'act3_astral_corsair_ambush',
    act: 3,
    disposition: 'BAD',
    title: 'Deck of the Astral Raiders',
    subtitle: 'Floating Spire Span · Peril',
    artPath: './assets/art/events/cursed_fog.png',
    prompt:
      'A sleek silver planar skiff glides alongside the chasm bridge, its sharp-eyed Astral Sharpshooters aiming humming crystal crossbows down at your company.',
    choices: [
      {
        id: 'board_skiff',
        label: 'Vault the Grappling Lines & Fight the Raiders!',
        summary: 'Ambush vs Astral Raiders — Victory guarantees a Legendary/Rare+ relic!',
        onSuccess: {
          triggerEncounterId: 'act3_astral_raiders',
          encounterRewardMinRarity: 'legendary',
          narrative: 'You charge straight across the boarding planks as Astral Sharpshooters and Cambion Lancers engage!',
        },
      },
      {
        id: 'parley_corsairs',
        label: 'Negotiate under Planar Charter Law (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Persuasion (CHA)',
        dc: 16,
        autoPassBackground: 'noble',
        summary: 'DC 16 CHA (Noble Auto-Pass): Rare+ relic & +110 Gold.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          goldDelta: 110,
          xpGrant: 85,
          narrative: 'Impressed by your command of astral law, the captain shares tribute and a captured spire relic!',
        },
        onFailure: {
          goldDelta: -30,
          xpGrant: 60,
          narrative: 'They laugh off your treaty and demand 30 Gold passage toll before drifting away.',
        },
      },
      {
        id: 'sever_cables',
        label: 'Slice the Grapnels & Sprint Clear (DEX Check)',
        checkAbility: 'dex',
        skillLabel: 'Acrobatics (DEX)',
        dc: 15,
        summary: 'DC 15 DEX: Clean escape + +85 XP; fail takes 2d8 Force volley.',
        onSuccess: {
          xpGrant: 85,
          inspirationDelta: 1,
          narrative: 'Steel flashes—snapping their lines and leaving the raiders spinning harmlessly over the void!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          xpGrant: 65,
          narrative: 'A parting volley of force bolts scorches your backs (2d8) as you reach cover.',
        },
      },
    ],
  },
  {
    id: 'act3_infernal_contract_desk',
    act: 3,
    disposition: 'NEUTRAL',
    title: "The Devil's Notary Desk",
    subtitle: 'Lava-Lit Rotunda · Crossroads',
    artPath: './assets/art/events/mimic_banquet.png',
    prompt:
      'A impeccably dressed horned notary sits behind a floating mahogany desk, dipping a brass nib into liquid ruby. "One signature—extraordinary power, modest fine print."',
    choices: [
      {
        id: 'sign_valor_clause',
        label: 'Sign the Valor Clause (-20% Current HP)',
        summary: 'Lose 20% current HP across active party: 1 active hero masters a Bonus Feat & +100 Gold!',
        onSuccess: {
          hpPctCostAll: 0.2,
          grantRandomFeatOneHero: true,
          goldDelta: 100,
          xpGrant: 80,
          narrative: 'Blood-red wax seals the parchment—empowering one champion with a permanent D&D Feat and an infernal stipend!',
        },
      },
      {
        id: 'exploit_loophole',
        label: 'Rewrite Clause 9b Before Signing (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Investigation (INT)',
        dc: 16,
        autoPassBackground: 'charlatan',
        summary: 'DC 16 INT (Charlatan Auto-Pass): Free Legendary/Rare+ relic without paying a drop of blood!',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'legendary',
          xpGrant: 95,
          narrative: 'The devil blinks twice, mutters "Curse mortal lawyers," and forfeits a Golden Legendary Relic!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          goldDelta: 50,
          xpGrant: 60,
          narrative: 'He catches your sleight of pen and triggers a hellfire penalty clause (2d8), leaving 50 Gold behind.',
        },
      },
      {
        id: 'shred_contract',
        label: 'Shred the Parchment & Fight His Escort!',
        summary: 'Ambush vs Infernal Vanguard — Victory guarantees a Legendary relic!',
        onSuccess: {
          triggerEncounterId: 'act3_infernal_vanguard',
          encounterRewardMinRarity: 'legendary',
          narrative: 'The mahogany desk erupts into brimstone as Cambion Lancers and Hellhounds materialize!',
        },
      },
    ],
  },
  {
    id: 'act3_starlight_observatory',
    act: 3,
    disposition: 'GOOD',
    title: 'The Shattered Starlight Orrery',
    subtitle: 'Astral Dome · Fortune',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'Orbiting brass planets and sapphire lenses drift lazily beneath a fractured dome open to the Astral Sea.',
    choices: [
      {
        id: 'align_spheres',
        label: 'Align the Celestial Conjunction (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 16,
        autoPassBackground: 'sage',
        summary: 'DC 16 INT (Sage Auto-Pass): Refill ALL Spell Slots, +1 Primary Stat on 1 hero & +1 Inspiration!',
        onSuccess: {
          refillSlotsAll: true,
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          inspirationDelta: 1,
          xpGrant: 90,
          narrative: 'Starlight locks into harmonic alignment, flooding your party with renewed magic and permanent mastery!',
        },
        onFailure: {
          refillSlotsAll: true,
          xpGrant: 65,
          narrative: 'The alignment slips slightly, yet stray starlight still refills every Spell Slot and Class Charge!',
        },
      },
      {
        id: 'harvest_stardust',
        label: 'Collect Fallen Astral Lenses',
        summary: 'Safe option: +115 Gold & Spell Scroll: Fireball.',
        onSuccess: {
          goldDelta: 115,
          grantConsumableId: 'scroll_fireball',
          xpGrant: 65,
          narrative: 'Pure crystalline lenses fetch astronomical coin, plus an intact Fireball Scroll.',
        },
      },
      {
        id: 'rest_dome',
        label: 'Take Shelter Beneath the Starlight Dome',
        summary: 'Road Short Rest (+50% HP & Short-Rest Charges).',
        onSuccess: {
          shortRest: true,
          xpGrant: 60,
          narrative: 'Silent starlight shields your brief rest before the final ascent.',
        },
      },
    ],
  },
  {
    id: 'act3_titan_armory_golem',
    act: 3,
    disposition: 'BAD',
    title: 'Vault of the Obsidian Sentinels',
    subtitle: 'Arch-Warlord Reserve · Peril',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'Colossal rune-etched iron doors guard the Arch-Warlord\'s personal war-armory, watched over by glowing obsidian constructs.',
    choices: [
      {
        id: 'fight_sentinels',
        label: 'Challenge the Obsidian Guard for the Vault!',
        summary: 'Ambush vs Obsidian Guard — Victory guarantees a Legendary relic!',
        onSuccess: {
          triggerEncounterId: 'act3_elite_titans',
          encounterRewardMinRarity: 'legendary',
          narrative: 'The towering Obsidian Golem steps forward as runed halberds ignite around you!',
        },
      },
      {
        id: 'spoof_command',
        label: 'Issue a Forged Officer Stand-Down (INT Check)',
        checkAbility: 'int',
        skillLabel: 'History (INT)',
        dc: 16,
        autoPassBackground: 'soldier',
        summary: 'DC 16 INT (Soldier Auto-Pass): Upgrade 1 Pack item & Oil of Sharpness next fight.',
        onSuccess: {
          upgradeRandomPackItem: true,
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 85,
          narrative: 'The sentinels freeze at attention while you temper a Pack item on their runic forge!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          xpGrant: 60,
          narrative: 'A sentinel swats you back with a shockwave (2d8) as the vault doors slam shut.',
        },
      },
      {
        id: 'loot_outer',
        label: 'Empty the Guardhouse Pay-Chest',
        summary: 'Safe option: +95 Gold.',
        onSuccess: {
          goldDelta: 95,
          xpGrant: 55,
          narrative: 'You snag 95 Gold from the outer desk without rousing the obsidian titans.',
        },
      },
    ],
  },
  {
    id: 'act3_fountain_of_first_dawn',
    act: 3,
    disposition: 'GOOD',
    title: 'Wellspring of the First Dawn',
    subtitle: 'Crystalline Sanctuary · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Inside a shattered spire chapel, a fountain of liquid golden daylight defies the surrounding abyssal gloom.',
    choices: [
      {
        id: 'bathe_dawn',
        label: 'Step into the Solar Mist',
        summary: 'Heal 80% HP, Refill ALL Spell Slots & +20 Temp HP for 2 fights!',
        onSuccess: {
          healPct: 0.8,
          refillSlotsAll: true,
          tempHpFights: { amount: 20, fights: 2 },
          xpGrant: 75,
          narrative: 'Luminous dawnlight mends every scar, restores every spell slot, and cloaks your heroes in radiant armor!',
        },
      },
      {
        id: 'bottle_solar',
        label: 'Fill Your Pouches with Solar Restoratives',
        summary: 'Gain 2 Superior Healing Potions & Spell Scroll: Mass Healing.',
        onSuccess: {
          grantConsumableIds: ['potion_superior_healing', 'potion_superior_healing', 'scroll_healing'],
          xpGrant: 65,
          narrative: 'Liquid sunlight seals cleanly inside crystal vials—ready for the Arch-Warlord.',
        },
      },
      {
        id: 'purify_pact',
        label: 'Wash Away a Dark Pact & Temper Your Bodies',
        summary: 'Cleanse 1 Sacrificial Pact (or +1 Inspiration) & +10 Max HP all heroes!',
        onSuccess: {
          cleansePatron: true,
          maxHpBonusAll: 10,
          xpGrant: 75,
          narrative: 'Golden water burns away shadowy chains and fills every hero with radiant endurance (+10 Max HP)!',
        },
      },
    ],
  },
  {
    id: 'act3_echo_of_fallen_champions',
    act: 3,
    disposition: 'GOOD',
    title: 'Hall of Echoing Legends',
    subtitle: 'Shattered Throne Gallery · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'Translucent champions from forgotten timelines kneel beside broken banners, awaiting worthy successors to carry their banners into the final fight.',
    choices: [
      {
        id: 'summon_legend',
        label: 'Pay 45 Gold in Astral Tribute to Recruit a Legendary Hero!',
        costGold: 45,
        summary: 'Pay 45 Gold: A named Legendary Hero (+Bonus Feat, optimal stats) joins your roster immediately!',
        onSuccess: {
          grantLegendaryRecruit: true,
          xpGrant: 80,
          narrative: 'A storied champion steps through the shimmering veil and pledges their blade to your chronicle!',
        },
      },
      {
        id: 'inherit_stance',
        label: 'Duel an Ancestral Echo for Mastery (STR Check)',
        checkAbility: 'str',
        skillLabel: 'Athletics (STR)',
        dc: 16,
        autoPassBackground: 'soldier',
        summary: 'DC 16 STR (Soldier Auto-Pass): 1 active hero masters a permanent Bonus Feat!',
        onSuccess: {
          grantRandomFeatOneHero: true,
          xpGrant: 85,
          narrative: 'Sparks fly off ghostly steel—passing an ancient masterwork Feat to your champion!',
        },
        onFailure: {
          damageDiceAll: '2d6',
          xpGrant: 70,
          narrative: 'The spectral knight sweeps your footing (2d6), yet salutes your grit with battle experience.',
        },
      },
      {
        id: 'claim_banner_relic',
        label: 'Claim a Forgotten Champion\'s Relic',
        summary: 'Safe option: Rare+ unweighted relic & +75 XP.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 75,
          narrative: 'An echoing sentinel bows and lays a pristine enchanted relic across your hands.',
        },
      },
    ],
  },
  {
    id: 'act3_void_alchemist_crucible',
    act: 3,
    disposition: 'NEUTRAL',
    title: 'Crucible of the Void Alchemist',
    subtitle: 'Rift-Edge Laboratory · Crossroads',
    artPath: './assets/art/events/alchemist_cart.png',
    prompt:
      'Suspended over an abyssal rift by brass chains, a crystal alembic distills shimmering liquid starlight drop by drop.',
    choices: [
      {
        id: 'drink_starlight',
        label: 'Drink the Unstable Starlight Elixir',
        summary: '50% chance: +1 Primary Stat to ALL active heroes! 50% chance: 15 Acid dmg.',
        onSuccess: {
          gambleAlchemist: true,
          xpGrant: 85,
          narrative: 'Each hero tips back a smoking vial of liquid cosmos...',
        },
      },
      {
        id: 'stabilize_alembic',
        label: 'Stabilize the Distillation Ratios (INT Check)',
        checkAbility: 'int',
        skillLabel: 'Arcana (INT)',
        dc: 16,
        autoPassBackground: 'sage',
        summary: 'DC 16 INT (Sage Auto-Pass): +10 Max HP all & 2 Superior Healing Potions!',
        onSuccess: {
          maxHpBonusAll: 10,
          grantConsumableIds: ['potion_superior_healing', 'potion_superior_healing'],
          xpGrant: 85,
          narrative: 'Your steady adjustments turn volatile void-dew into pure life-nectar!',
        },
        onFailure: {
          grantConsumableId: 'potion_greater_healing',
          xpGrant: 60,
          narrative: 'Half the batch boils away, leaving one Greater Healing Potion.',
        },
      },
      {
        id: 'sell_glassware',
        label: 'Salvage the Platinum Alembic Coils',
        summary: 'Safe option: +95 Gold.',
        onSuccess: {
          goldDelta: 95,
          xpGrant: 55,
          narrative: 'Pure platinum tubing coils neatly into your saddlebags.',
        },
      },
    ],
  },
  {
    id: 'act3_chronomancer_hourglass',
    act: 3,
    disposition: 'GOOD',
    title: 'The Inverted Hourglass',
    subtitle: 'Sapphire Belfry · Fortune',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'Blue sand pours upward inside a ten-foot sapphire hourglass, rewinding cracks in the floor and echoes of lost hours.',
    choices: [
      {
        id: 'turn_hourglass',
        label: 'Invert the Chronomancer\'s Glass',
        summary: 'Heal 60% HP, Refill ALL Spell Slots & Reroll the next 2 Map Rows!',
        onSuccess: {
          healPct: 0.6,
          refillSlotsAll: true,
          rerollNextTwoRows: true,
          xpGrant: 80,
          narrative: 'Time ripples backward—closing wounds, refilling spellbooks, and reshaping fate along the spire!',
        },
      },
      {
        id: 'study_time',
        label: 'Meditate on the Flowing Timelines (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Insight (WIS)',
        dc: 15,
        autoPassBackground: 'acolyte',
        summary: 'DC 15 WIS (Acolyte Auto-Pass): +2 DM Inspiration & +85 Roster XP.',
        onSuccess: {
          inspirationDelta: 2,
          xpGrant: 85,
          narrative: 'You glimpse future Nat 1s before they happen—banking +2 DM Inspiration!',
        },
        onFailure: {
          inspirationDelta: 1,
          xpGrant: 65,
          narrative: 'Brief flashes of foresight grant +1 DM Inspiration.',
        },
      },
      {
        id: 'pocket_sapphires',
        label: 'Pry Loose Sapphire Time-Shards',
        summary: 'Safe option: +120 Gold.',
        onSuccess: {
          goldDelta: 120,
          xpGrant: 55,
          narrative: 'Brilliant blue gems glint warmly in your purse (+120 Gold).',
        },
      },
    ],
  },
  {
    id: 'act3_angelic_feathers_shrine',
    act: 3,
    disposition: 'GOOD',
    title: 'Reliquary of the Fallen Solar',
    subtitle: 'Obsidian Spire Alcove · Fortune',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'Six luminous white-gold feathers hover silently over a cracked pedestal, still radiating celestial defiance inside the enemy citadel.',
    choices: [
      {
        id: 'weave_feathers',
        label: 'Weave Solar Plumes into Your Pack Gear',
        summary: 'Upgrade 1 Pack item to next Rarity & +18 Temp HP for 2 fights!',
        onSuccess: {
          upgradeRandomPackItem: true,
          tempHpFights: { amount: 18, fights: 2 },
          xpGrant: 75,
          narrative: 'Celestial fire gilds one of your Pack relics and wraps every hero in golden wards!',
        },
      },
      {
        id: 'swear_light_oath',
        label: 'Swear the Solar\'s Oath of Vengeance (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Religion (WIS)',
        dc: 15,
        autoPassBackground: 'acolyte',
        summary: 'DC 15 WIS (Acolyte Auto-Pass): +1 Primary Stat on 1 hero.',
        onSuccess: {
          statBoostRandomHero: { stat: 'primary', delta: 1 },
          xpGrant: 80,
          narrative: 'A feather dissolves into warm starlight across one hero\'s brow—permanently raising their prime ability!',
        },
        onFailure: {
          healPct: 0.4,
          xpGrant: 60,
          narrative: 'Gentle radiance clears all wounds and restores 40% HP.',
        },
      },
      {
        id: 'claim_plume',
        label: 'Carry One Plume & a Healing Scroll',
        summary: 'Safe option: +95 Gold & Spell Scroll: Mass Healing.',
        onSuccess: {
          goldDelta: 95,
          grantConsumableId: 'scroll_healing',
          xpGrant: 60,
          narrative: 'The sacred plume and parchment scroll hum softly in your pack.',
        },
      },
    ],
  },
  {
    id: 'act3_abyssal_gladiator_ring',
    act: 3,
    disposition: 'BAD',
    title: 'Pit of the Crimson Chain',
    subtitle: 'Abyssal Arena Tier · Peril',
    artPath: './assets/art/events/royal_armory.png',
    prompt:
      'Roaring fiendish spectators lean over a sunken iron pit where a gilded Legendary weapon rack rests under burning chains.',
    choices: [
      {
        id: 'enter_pit',
        label: 'Step into the Pit & Claim the Grand Prize!',
        summary: 'Ambush vs Infernal Vanguard — Victory guarantees a Legendary relic!',
        onSuccess: {
          triggerEncounterId: 'act3_infernal_vanguard',
          encounterRewardMinRarity: 'legendary',
          narrative: 'The iron gate slams shut behind you as the pit champions surge forward!',
        },
      },
      {
        id: 'con_pitmaster',
        label: 'Rig the Betting Ledger with the Pit-Master (CHA Check)',
        checkAbility: 'cha',
        skillLabel: 'Deception (CHA)',
        dc: 16,
        autoPassBackground: 'charlatan',
        summary: 'DC 16 CHA (Charlatan Auto-Pass): Rare+ gear & +85 Gold.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          goldDelta: 85,
          xpGrant: 80,
          narrative: 'You talk the greedy pit-master into paying an "exhibition advance" and walk out with his prized relic!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          xpGrant: 60,
          narrative: 'Enforcers hurl cinders down the stairwell (2d8) as you slip into the corridor.',
        },
      },
      {
        id: 'bypass_pit',
        label: 'Slip Past in the Roaring Crowd',
        summary: 'Safe option: +75 Roster XP.',
        onSuccess: {
          xpGrant: 75,
          narrative: 'You use the deafening cheers as cover to advance deeper into the Spire.',
        },
      },
    ],
  },
  {
    id: 'act3_prismatic_prism_chamber',
    act: 3,
    disposition: 'SKILL_CHECK',
    title: 'The Seven-Fold Prism',
    subtitle: 'Refracted Vault · Skill Check',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'A hovering diamond prism splits raw planar energy into seven blinding beams of fire, frost, radiance, and pure arcane force.',
    choices: [
      {
        id: 'channel_prism',
        label: 'Endure the Prismatic Surge Together (CON Check)',
        checkAbility: 'con',
        skillLabel: 'Endurance (CON)',
        dc: 16,
        summary: 'DC 16 CON: +12 Max HP all & Fireball Scroll; fail takes 2d8 Psychic but Refills ALL Slots.',
        onSuccess: {
          maxHpBonusAll: 12,
          grantConsumableId: 'scroll_fireball',
          xpGrant: 85,
          narrative: 'Seven beams temper every hero like forged glass—granting +12 Max HP across the party!',
        },
        onFailure: {
          damageDiceAll: '2d8',
          refillSlotsAll: true,
          xpGrant: 65,
          narrative: 'The spectrum sears your senses (2d8), yet overcharges every Spell Slot and Class Charge to full!',
        },
      },
      {
        id: 'refract_weapon',
        label: 'Hold a Pack Relic in the Violet Beam',
        summary: 'Upgrade 1 Pack item to the next Rarity tier & +65 XP.',
        onSuccess: {
          upgradeRandomPackItem: true,
          xpGrant: 65,
          narrative: 'Crystalline light crystallizes along steel and rune-wood, ascending your relic to a higher tier!',
        },
      },
      {
        id: 'pass_prism',
        label: 'Shield Your Eyes & Move On',
        summary: 'Safe option: +70 XP.',
        onSuccess: {
          xpGrant: 70,
          narrative: 'You leave the humming prism spinning silently in the dark.',
        },
      },
    ],
  },
  {
    id: 'act3_forgotten_king_crown',
    act: 3,
    disposition: 'SKILL_CHECK',
    title: "The Hollow Sovereign's Throne",
    subtitle: 'Ash-Choked Dais · Skill Check',
    artPath: './assets/art/events/forgotten_altar.png',
    prompt:
      'An ancient mortal monarch who challenged the Spire long ago sits enthroned in blackened mail, still gripping an unbroken golden scepter and iron crown.',
    choices: [
      {
        id: 'don_crown',
        label: 'Claim the Sovereign\'s Iron Crown (WIS Check)',
        checkAbility: 'wis',
        skillLabel: 'Willpower (WIS)',
        dc: 16,
        autoPassBackground: 'noble',
        summary: 'DC 16 WIS (Noble Auto-Pass): 1 active hero masters a Bonus Feat & +100 Gold; fail deals -8 HP + 120 Gold.',
        onSuccess: {
          grantRandomFeatOneHero: true,
          goldDelta: 100,
          xpGrant: 90,
          narrative: 'You master the crown\'s ancient battle-memories, unlocking a permanent D&D Feat and royal treasury!',
        },
        onFailure: {
          damageAll: 8,
          goldDelta: 120,
          xpGrant: 65,
          narrative: 'The crown\'s psychic weight bruises your resolve (-8 HP), though its gems yield 120 Gold.',
        },
      },
      {
        id: 'take_scepter',
        label: 'Claim Only the Enchanted Scepter',
        summary: 'Safe option: Rare+ unweighted relic & +70 XP.',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          xpGrant: 70,
          narrative: 'The skeleton\'s fingers uncurl cleanly, yielding a gleaming royal relic.',
        },
      },
      {
        id: 'salute_king',
        label: 'Salute the Fallen Monarch',
        summary: 'Safe option: +1 DM Inspiration & +80 XP.',
        onSuccess: {
          inspirationDelta: 1,
          xpGrant: 80,
          narrative: 'A faint ghost of approval settles over your party (+1 DM Inspiration).',
        },
      },
    ],
  },
  {
    id: 'act3_planar_smuggler_skiff',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'peddler_trade',
    title: "The Planar Smuggler's Hold",
    subtitle: 'Sigil Contraband Port · Crossroads',
    artPath: './assets/art/events/crossroads_peddler.png',
    prompt:
      'A tiefling captain parts a shimmering portal curtain, displaying contraband relics from the City of Doors. Trade any Pack item upward in rarity—or buy her sealed spire crate.',
    choices: [
      {
        id: 'buy_spire_crate',
        label: 'Buy the Sealed Contraband Crate (35 Gold)',
        costGold: 35,
        summary: 'Pay 35 Gold: Rare+ relic, Superior Healing Potion & Oil of Sharpness next fight!',
        onSuccess: {
          unweightedGearCount: 1,
          unweightedMinRarity: 'rare',
          grantConsumableId: 'potion_superior_healing',
          stagedBuffAll: 'oil_sharpness',
          xpGrant: 70,
          narrative: 'Packed in astral straw: a top-tier relic, Superior Healing Potion, and masterwork weapon oils!',
        },
      },
      {
        id: 'buy_astral_draught',
        label: 'Drink Her Astral Focus Draught',
        summary: 'Restore all Spell Slots across the party, +1 DM Inspiration & +75 XP.',
        onSuccess: {
          refillSlotsAll: true,
          inspirationDelta: 1,
          xpGrant: 75,
          narrative: 'Starlight cools your veins—every expended spell slot snaps back to full potency (+1 DM Inspiration)!',
        },
      },
    ],
  },
  {
    id: 'act3_shattered_soul_mirror',
    act: 3,
    disposition: 'NEUTRAL',
    interactiveKind: 'mirror_swap',
    title: 'The Obsidian Soul-Glass',
    subtitle: 'Spire Gallery · Crossroads',
    artPath: './assets/art/events/mirror_fates.png',
    prompt:
      'A towering mirror of volcanic glass hums with planar symmetry—allowing one hero to swap any two Ability Scores before the final confrontation.',
    choices: [
      {
        id: 'shatter_soul_glass',
        label: 'Shatter the Glass & Absorb Its Destiny',
        summary: '+95 Gold & +2 DM Inspiration charges!',
        onSuccess: {
          goldDelta: 95,
          inspirationDelta: 2,
          xpGrant: 75,
          narrative: 'Obsidian shards rain down as golden coins and pure DM Inspiration (+2)!',
        },
      },
    ],
  },
  {
    id: 'act3_spire_war_council',
    act: 3,
    disposition: 'GOOD',
    title: 'Vigil Before the Obsidian Throne',
    subtitle: 'High Spire Parapet · Fortune',
    artPath: './assets/art/events/silver_harp.png',
    prompt:
      'From a windswept parapet high above the clouds of ash, you look straight across at the Obsidian Arch-Warlord\'s citadel. Your companions gather for one final council.',
    choices: [
      {
        id: 'grand_drill',
        label: 'Hold a Final War Council & Strategy Drill',
        summary: 'Road Short Rest, Refill ALL Spell Slots, Oil of Sharpness & +1 DM Inspiration!',
        onSuccess: {
          shortRest: true,
          refillSlotsAll: true,
          stagedBuffAll: 'oil_sharpness',
          inspirationDelta: 1,
          xpGrant: 85,
          narrative: 'Blades gleam, spells are memorized, and every hero stands ready to break the Obsidian Arch-Warlord!',
        },
      },
      {
        id: 'final_mastery',
        label: 'Spend 35 Gold on Rare Reagents for Final Mastery',
        costGold: 35,
        summary: 'Pay 35 Gold: 1 active hero masters a permanent Bonus Feat & Heal 40% HP!',
        onSuccess: {
          grantRandomFeatOneHero: true,
          healPct: 0.4,
          xpGrant: 80,
          narrative: 'Focused meditation and astral incense unlock a decisive final D&D Feat!',
        },
      },
    ],
  },
  {
    id: 'act3_astral_cocoon',
    act: 3,
    disposition: 'GOOD',
    title: 'The Astral Relic Cocoon',
    subtitle: 'Starlit Rift · Mutating Relic & Spell-Scar',
    artPath: './assets/art/event_obelisk.png',
    prompt:
      'Floating in zero gravity hangs a crystalline cocoon woven from fractured Weave-threads. Carry it through two battles to birth a Golden Legendary—or crack its arcane shell for raw power and experience.',
    choices: [
      {
        id: 'carry_cocoon',
        label: 'Bind the Astral Cocoon to Your Pack',
        summary: 'Mutating Relic: Hatches into a Golden Legendary after 2 combat victories!',
        onSuccess: {
          grantMutatingRelic: { name: 'Astral Relic Cocoon', fightsRemaining: 2 },
          xpGrant: 120,
          narrative: 'The starlit cocoon tethers to your belt, resonating with every clash to come.',
        },
      },
      {
        id: 'drink_weave',
        label: 'Absorb the Fractured Weave (+300 XP & Spell-Scarred)',
        summary: '+300 XP to party & 1 hero gains Spell-Scarred (+1 Spell DC & +1d4 Force on hits; Nat 1 self-feedback).',
        onSuccess: {
          xpGrant: 300,
          grantQuirkOneHero: 'spell_scarred',
          narrative: 'Violet runes etch across your champion’s knuckles as centuries of arcane lore surge home!',
        },
      },
    ],
  },
  {
    id: 'act3_ossuary_choir',
    act: 3,
    disposition: 'NEUTRAL',
    title: 'The Ossuary Choir',
    subtitle: 'Cathedral of Dust · Permanent Quirks',
    artPath: './assets/art/event_shrine.png',
    prompt:
      'Rows of gilded skulls hum a resonant chord that hardens flesh against poison and death itself. Choose which vow to echo back.',
    choices: [
      {
        id: 'echo_grave',
        label: 'Echo the Grave-Touched Vow',
        summary: '1 hero gains Grave-Touched (Auto-stabilize at 0 HP & +6 Temp HP on kill; -1 Saves) + 220 XP.',
        onSuccess: {
          grantQuirkOneHero: 'grave_touched',
          xpGrant: 220,
          narrative: 'A pale halo steadies your hero’s pulse—even mortal blows cannot claim them easily.',
        },
      },
      {
        id: 'echo_iron_lungs',
        label: 'Inhale the Ash-Incense (Iron-Lunged)',
        summary: '1 hero gains Iron-Lunged (Immune to Poisoned & +10 ft speed; -20% healing) + 240 XP.',
        onSuccess: {
          grantQuirkOneHero: 'iron_lunged',
          xpGrant: 240,
          narrative: 'Bitter incense tempers their lungs like forged iron—toxins slide off harmlessly.',
        },
      },
    ],
  },
];

export const EVENTS_BY_ACT: Record<1 | 2 | 3, DungeonEventDef[]> = {
  1: ACT1_EVENTS,
  2: ACT2_EVENTS,
  3: ACT3_EVENTS,
};

export const ALL_EVENTS: DungeonEventDef[] = [...ACT1_EVENTS, ...ACT2_EVENTS, ...ACT3_EVENTS];

export const ALL_EVENTS_BY_ID: Record<string, DungeonEventDef> = Object.fromEntries(
  ALL_EVENTS.map((e) => [e.id, e]),
);

export const ACT1_EVENTS_BY_ID: Record<string, DungeonEventDef> = Object.fromEntries(
  ACT1_EVENTS.map((e) => [e.id, e]),
);
