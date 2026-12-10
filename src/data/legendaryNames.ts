import type { RngLike } from '../sim/types.ts';

/**
 * Procedural Legendary Name, Surname, Epithet, and Signature Quirk Generator.
 * Supports tens of thousands of distinct mythic combinations so Legendary Recruits
 * and Natural-20 Legendaries remain fresh across runs.
 */

export const HONORIFIC_TITLES: Record<string, string[]> = {
  paladin: ['Ser', 'Dame', 'Paladin', 'Exarch', 'Vanguard', 'Lord', 'Lady', 'Justicar'],
  cleric: ['Sister', 'Brother', 'Saint', 'Prelate', 'Cantor', 'High', 'Abbess', 'Deacon'],
  fighter: ['Ser', 'Captain', 'Commander', 'Marshal', 'Warden', 'Dame', 'General', 'Iron'],
  barbarian: ['Jarl', 'Warchief', 'Skald', 'Blood', 'Thane', 'Chieftain', 'Grim', 'Storm'],
  rogue: ['Shade', 'Whisper', 'Silvertongue', 'Viper', 'Phantom', 'Captain', 'Dame', 'Night'],
  ranger: ['Warden', 'Strider', 'Tracker', 'Huntmaster', 'Scout', 'Pathfinder', 'Wild', 'Outrider'],
  wizard: ['Archmage', 'Magister', 'Savant', 'Sage', 'High', 'Lorekeeper', 'Chronicle', 'Arcanist'],
  sorcerer: ['Scion', 'Aether', 'Stormborn', 'Cinder', 'Sovereign', 'Lady', 'Lord', 'Starborn'],
  warlock: ['Hexlord', 'Pactbound', 'Harbinger', 'Empress', 'Oathbreaker', 'Veiled', 'Dread', 'Seer'],
  bard: ['Virtuoso', 'Maestro', 'Cantor', 'Balladeer', 'Sovereign', 'Muse', 'Silver', 'Chronicler'],
  druid: ['Archdruid', 'Hierophant', 'Speaker', 'Grovekeeper', 'Elder', 'Wildheart', 'Thorn', 'Keeper'],
  monk: ['Master', 'Grandmaster', 'Sifu', 'Sensei', 'Silent', 'Zenith', 'Abbot', 'Venerable'],
};

export const LEGENDARY_FIRST_NAMES: string[] = [
  'Aelindra', 'Alaric', 'Alden', 'Alistair', 'Amara', 'Anselm', 'Ariadne', 'Aurelia',
  'Baelor', 'Balthazar', 'Bramwell', 'Brienne', 'Bruk', 'Brynn', 'Caelum', 'Calista',
  'Cassian', 'Cedric', 'Celeste', 'Corvus', 'Cyra', 'Darian', 'Dorian', 'Draven',
  'Elowen', 'Elara', 'Erevan', 'Evander', 'Faelar', 'Fenris', 'Freya', 'Garrick',
  'Gideon', 'Gwendolyn', 'Hadrian', 'Haldor', 'Helena', 'Ignatius', 'Illyria', 'Isolde',
  'Jareth', 'Jorvik', 'Kaelen', 'Kaelith', 'Kaira', 'Kallista', 'Kieran', 'Korrin',
  'Leander', 'Lirael', 'Lucian', 'Lyra', 'Lysander', 'Magnus', 'Malakor', 'Maren',
  'Mireille', 'Mordecai', 'Morwen', 'Nadia', 'Nerissa', 'Nikolai', 'Nyx', 'Oberon',
  'Octavia', 'Oren', 'Orin', 'Orpheus', 'Ozric', 'Percival', 'Phaedra', 'Quentin',
  'Ragnar', 'Ravenna', 'Renata', 'Rhiannon', 'Roland', 'Ronan', 'Rowan', 'Sabine',
  'Soren', 'Seraphine', 'Severin', 'Shen-Lu', 'Sigrid', 'Silas', 'Skadi', 'Solvig',
  'Sylvan', 'Talia', 'Talon', 'Tamsin', 'Tenzin', 'Thalia', 'Theron', 'Torin',
  'Torva', 'Tristan', 'Ulric', 'Valen', 'Vaelen', 'Valeria', 'Vespera', 'Vex',
  'Victor', 'Vorn', 'Weyland', 'Wren', 'Xander', 'Xylia', 'Yennefer', 'Yorick',
  'Zariel', 'Zephyr', 'Zora', 'Zoltan',
];

export const SURNAME_PREFIXES: string[] = [
  'Aether', 'Amber', 'Ash', 'Astral', 'Barrow', 'Black', 'Blood', 'Bone',
  'Bramble', 'Bright', 'Bronze', 'Cinder', 'Cloud', 'Copper', 'Crest', 'Crimson',
  'Crown', 'Dark', 'Dawn', 'Deep', 'Dread', 'Dusk', 'Elder', 'Ember',
  'Fell', 'Flame', 'Frost', 'Gale', 'Gilded', 'Gloom', 'Gold', 'Grave',
  'Grim', 'Hearth', 'High', 'Hollow', 'Iron', 'Ivory', 'Jade', 'Mist',
  'Mire', 'Moon', 'Night', 'Oak', 'Oath', 'Obsidian', 'Onyx', 'Pale',
  'Pyre', 'Quartz', 'Raven', 'Red', 'Rime', 'Rune', 'Sable', 'Shadow',
  'Shatter', 'Silver', 'Sky', 'Sol', 'Star', 'Steel', 'Stone', 'Storm',
  'Sun', 'Swift', 'Tempest', 'Thorn', 'Thunder', 'Timber', 'Twilight', 'Umbra',
  'Valor', 'Veil', 'Venom', 'Void', 'White', 'Wild', 'Winter', 'Wolf',
  'Wyrm',
];

export const SURNAME_SUFFIXES: string[] = [
  'bane', 'binder', 'blade', 'bloom', 'born', 'brand', 'breaker', 'brook',
  'caller', 'claw', 'crest', 'crown', 'drift', 'eye', 'fall', 'fang',
  'flare', 'forge', 'fury', 'gaze', 'guard', 'hand', 'heart', 'helm',
  'horn', 'keeper', 'lance', 'light', 'mantle', 'mark', 'maw', 'mender',
  'reaver', 'rend', 'runner', 'scar', 'seeker', 'shade', 'shard', 'shield',
  'singer', 'smith', 'song', 'spear', 'spire', 'step', 'strike', 'strider',
  'sworn', 'thorn', 'tongue', 'vale', 'veil', 'walker', 'ward', 'watch',
  'weaver', 'whisper', 'wind', 'wing', 'wright',
];

const EPITHET_ROLES_BY_CLASS: Record<string, string[]> = {
  barbarian: ['Breaker', 'Ravager', 'Scourge', 'Colossus', 'Berserker', 'Fury', 'War-Cleaver', 'Titan'],
  bard: ['Virtuoso', 'Chronicler', 'Cantor', 'Sovereign', 'Silver-Voice', 'Balladeer', 'Harbinger', 'Muse'],
  cleric: ['Voice', 'Shepherd', 'Beacon', 'Sanctifier', 'Aegis', 'Herald', 'Hierophant', 'Mender'],
  druid: ['Speaker', 'Warden', 'Grove-Lord', 'Root-Binder', 'Voice', 'Wild-Heart', 'Shaper', 'Keeper'],
  fighter: ['Vanguard', 'Bastion', 'Blademaster', 'Standard', 'Marshal', 'Sentinel', 'Champion', 'Duelist'],
  monk: ['Silent Fist', 'Tempest', 'Zenith', 'Empty Palm', 'Ascendant', 'Stillness', 'Wind-Step', 'Master'],
  paladin: ['Oathkeeper', 'Paragon', 'Dawnbringer', 'Bulwark', 'Justicar', 'Templar', 'Crusader', 'Shield'],
  ranger: ['Warden', 'Stalker', 'Deadeye', 'Pathfinder', 'Tracker', 'Outrider', 'Shadow-Bow', 'Hunter'],
  rogue: ['Whisper', 'Phantom', 'Nightblade', 'Velvet Fang', 'Reaper', 'Shadow', 'Cutpurse', 'Eclipse'],
  sorcerer: ['Scion', 'Conduit', 'Tempest', 'Cinder-Soul', 'Arcanist', 'Sovereign', 'Phoenix', 'Avatar'],
  warlock: ['Harbinger', 'Empress', 'Pact-Lord', 'Hex-Weaver', 'Oath-Binder', 'Rift-Walker', 'Prophet', 'Seer'],
  wizard: ['Archivist', 'Archmage', 'Star-Weaver', 'Chronomancer', 'Magister', 'Loremaster', 'Savant', 'Oracle'],
};

const EPITHET_ADJECTIVES: string[] = [
  'Ashen', 'Astral', 'Blackened', 'Blazing', 'Bleeding', 'Broken', 'Cinder', 'Crimson',
  'Crowned', 'Ebon', 'Eternal', 'Fading', 'Fallen', 'Forgotten', 'Frozen', 'Gilded',
  'Glass', 'Golden', 'Hollow', 'Immortal', 'Iron', 'Ivory', 'Last', 'Moonlit',
  'Obsidian', 'Pale', 'Platinum', 'Radiant', 'Riven', 'Runic', 'Sable', 'Sacred',
  'Scarlet', 'Shattered', 'Silent', 'Silver', 'Solar', 'Starlit', 'Sunken', 'Thorned',
  'Twilit', 'Unbroken', 'Unwritten', 'Velvet', 'Verdant', 'Weeping', 'Whispering', 'Wintry',
];

const EPITHET_NOUNS: string[] = [
  'Aegis', 'Altar', 'Anvil', 'Bastion', 'Bell', 'Blade', 'Cairn', 'Cathedral',
  'Chalice', 'Choir', 'Citadel', 'Codex', 'Crown', 'Crypt', 'Dawn', 'Eclipse',
  'Fen', 'Flame', 'Forge', 'Gate', 'Glacier', 'Grove', 'Hearth', 'Horizon',
  'Labyrinth', 'Lantern', 'March', 'Monolith', 'Moon', 'Oath', 'Oracle', 'Pact',
  'Pyre', 'Reliquary', 'Root', 'Sanctum', 'Shroud', 'Spire', 'Star', 'Storm',
  'Tempest', 'Throne', 'Tide', 'Tome', 'Tower', 'Vale', 'Vault', 'Vigil', 'Wall',
];

const QUIRK_VERBS_BY_CLASS: Record<string, string[]> = {
  barbarian: [
    'Shrugs off siege bolts and tears through enemy frontlines in a relentless battle roar.',
    'Carves runes of fallen warlords across their weapon before charging heedless into the fray.',
    'Refuses to kneel even at death’s door, answering heavy blows with seismic counter-swings.',
  ],
  bard: [
    'Weaves cutting harmonies that unravel enemy formations while steadying allies under fire.',
    'Turns every narrow escape into an inspiring refrain that sharpens the entire party’s timing.',
    'Commands the battlefield cadence with razor-sharp wit and resonant arcane chords.',
  ],
  cleric: [
    'Chants unbroken silver hymns that anchor Concentration and mend shattered shields.',
    'Channels radiant dawnfire through every prayer, punishing undead and dark cultists alike.',
    'Stands unmoved amid chaos, turning desperate last stands into miraculous recoveries.',
  ],
  druid: [
    'Commands ancient briar-wards and primal wrath that turn bare stone into tangled wilderness.',
    'Calls down elemental fury with serene poise, shifting effortlessly between guardian and predator.',
    'Listens to the pulse of the earth to anticipate ambushes before the first arrow flies.',
  ],
  fighter: [
    'Locks down enemy flankers with disciplined maneuvers and textbook battlefield footwork.',
    'Reads an opponent’s stance in half a heartbeat, punishing every overextension with cold steel.',
    'Holds the line with iron composure, rallying bruised companions through sheer martial mastery.',
  ],
  monk: [
    'Turns incoming momentum aside with hurricane Ki flurries and effortless footwork.',
    'Strikes pressure points with blinding precision, staggering hulking brutes before they can swing.',
    'Moves like wind across still water, slipping past heavy guards straight to enemy casters.',
  ],
  paladin: [
    'Oath-forged vows ignite every smite with ruthless precision and radiant authority.',
    'Projects an aura of unbreakable conviction that steadies allies against fear and dark magic.',
    'Steps fearlessly into the teeth of monsters so softer companions never face the blade alone.',
  ],
  ranger: [
    'Draws first in shadow before foes raise their shields, pinning snipers from extreme range.',
    'Marks high-value targets with practiced calm, exploiting every gap in monstrous armor.',
    'Reads wind and terrain effortlessly, slipping out of danger while loosing lethal volleys.',
  ],
  rogue: [
    'Strikes from blind spots before foes can react for surgical, fight-ending Sneak Attacks.',
    'Turns enemy confusion into opportunity, darting between shields with uncanny grace.',
    'Carries a dozen contingencies on their belt and never lets a clean opening go to waste.',
  ],
  sorcerer: [
    'Bends raw innate magic until the air crackles with volatile, high-impact arcane surges.',
    'Sculpts elemental blasts around allies with effortless flair and blazing bloodline power.',
    'Unleashes twin-threaded spells that overwhelm enemy wards before they can retaliate.',
  ],
  warlock: [
    'Bends otherworldly pacts to deliver relentless eldritch volleys and sinister hexes.',
    'Draws forbidden clarity from dark whispers, sniping priority foes from across the arena.',
    'Wields eldritch fire with cold precision, thriving when battles stretch into attrition.',
  ],
  wizard: [
    'Reads planar ley-lines to dismantle enemy formations with surgical spellcraft.',
    'Maintains spotless arcane geometry under fire, turning single casts into decisive turning points.',
    'Carries a lifetime of annotated counter-tactics inked in starlight across their spellbook.',
  ],
};

function pick<T>(arr: readonly T[], rng: RngLike): T {
  return arr[Math.floor(rng.chance() * arr.length)];
}

export function generateProceduralLegendaryIdentity(
  rng: RngLike,
  classId: string,
  excludeNames: string[] = [],
): { name: string; epithet: string; signatureQuirk: string } {
  const excluded = new Set(excludeNames.map((n) => n.toLowerCase()));
  let name = '';
  for (let attempt = 0; attempt < 16; attempt++) {
    const first = pick(LEGENDARY_FIRST_NAMES, rng);
    const pfx = pick(SURNAME_PREFIXES, rng);
    let sfx = pick(SURNAME_SUFFIXES, rng);
    if (pfx.toLowerCase() === sfx.toLowerCase()) {
      sfx = SURNAME_SUFFIXES[(SURNAME_SUFFIXES.indexOf(sfx) + 7) % SURNAME_SUFFIXES.length];
    }
    const surname = `${pfx}${sfx}`;
    const useHonorific = rng.chance() < 0.28;
    const titles = HONORIFIC_TITLES[classId] ?? HONORIFIC_TITLES.fighter;
    const candidate = useHonorific ? `${pick(titles, rng)} ${first} ${surname}` : `${first} ${surname}`;
    if (!excluded.has(candidate.toLowerCase())) {
      name = candidate;
      break;
    }
    name = candidate;
  }

  const roles = EPITHET_ROLES_BY_CLASS[classId] ?? EPITHET_ROLES_BY_CLASS.fighter;
  const role = pick(roles, rng);
  const adj = pick(EPITHET_ADJECTIVES, rng);
  const noun = pick(EPITHET_NOUNS, rng);
  const epithet = `${role} of the ${adj} ${noun}`;

  const quirks = QUIRK_VERBS_BY_CLASS[classId] ?? QUIRK_VERBS_BY_CLASS.fighter;
  const signatureQuirk = pick(quirks, rng);

  return { name, epithet, signatureQuirk };
}

export function generateProceduralEpithet(rng: RngLike, classId: string): string {
  const roles = EPITHET_ROLES_BY_CLASS[classId] ?? EPITHET_ROLES_BY_CLASS.fighter;
  return `${pick(roles, rng)} of the ${pick(EPITHET_ADJECTIVES, rng)} ${pick(EPITHET_NOUNS, rng)}`;
}
