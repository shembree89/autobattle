import { DISCOVERED_AUDIO_FILES, type DiscoveredAudioFile } from 'virtual:audio-manifest';

export type SfxId =
  | 'dice'
  | 'sword'
  | 'miss'
  | 'spell'
  | 'nat20'
  | 'nat1'
  | 'heal'
  | 'shatter'
  | 'blip'
  | 'confirm'
  | 'boss'
  | 'loot'
  | 'equip'
  | 'event'
  | 'npc'
  | 'campfire';

/** Canonical logical music channel names */
export type MusicChannelId =
  | 'music:title'
  | 'music:map'
  | 'music:combat'
  | 'music:elite'
  | 'music:boss'
  | 'music:camp_town'
  | 'music:event'
  | 'music:npc'
  | 'music:victory'
  | 'music:defeat';

/** Backwards-compatible shorthand aliases + canonical music channel IDs */
export type MusicTrackId =
  | MusicChannelId
  | 'title'
  | 'map'
  | 'combat'
  | 'elite'
  | 'boss'
  | 'camp_town'
  | 'campfire'
  | 'tavern'
  | 'waystation'
  | 'event'
  | 'npc'
  | 'victory'
  | 'defeat'
  | 'none';

export type LogicalAudioChannel =
  | MusicChannelId
  | `sfx:${SfxId}`
  | 'ambient:fire';

export interface PinnedMusicMap {
  title: string;
  map: string;
  combat: string;
  elite: string;
  boss: string;
  campTown: string;
  event: string;
  npc: string;
  victory: string;
  defeat: string;
}

export interface DiscoveredAudioResolution {
  relPath: string;
  /** Canonical public URL starting with `/assets/audio/...` */
  url: string;
  normalizedStem: string;
  channel: LogicalAudioChannel | 'unmatched';
  reason: 'pinned' | 'explicit-path' | 'explicit-name' | 'music-folder' | 'filename-heuristic' | 'folder-heuristic' | 'none';
}

export interface ResolvedAudioRouting {
  music: Record<MusicChannelId, string[]>;
  sfx: Record<SfxId, string[]>;
  ambientFire: string[];
  resolutions: DiscoveredAudioResolution[];
  totalFiles: number;
}

/**
 * Additional explicit overrides checked right after PINNED_MUSIC and before heuristics.
 */
export const EXPLICIT_AUDIO_ROUTES: Record<string, LogicalAudioChannel> = {
  'music/title theme/first_light_particles.wav': 'music:title',
  'first light particles': 'music:title',
  'title theme': 'music:title',
  'main title': 'music:title',
  'main menu theme': 'music:title',
  'map theme': 'music:map',
  'world map': 'music:map',
  'act map': 'music:map',
  'act 1 map': 'music:map',
  'overworld': 'music:map',
  'overworld theme': 'music:map',
  'exploration': 'music:map',
  'exploration theme': 'music:map',
  'act 1 normal': 'music:combat',
  'battle theme': 'music:combat',
  'battle music': 'music:combat',
  'combat theme': 'music:combat',
  'combat music': 'music:combat',
  'fight theme': 'music:combat',
  'fight music': 'music:combat',
  'encounter music': 'music:combat',
  'encounter theme': 'music:combat',
  'act 1 elite': 'music:elite',
  'elite theme': 'music:elite',
  'elite music': 'music:elite',
  'elite battle': 'music:elite',
  'elite fight': 'music:elite',
  'act 1 boss': 'music:boss',
  'boss theme': 'music:boss',
  'boss music': 'music:boss',
  'boss battle': 'music:boss',
  'boss fight': 'music:boss',
  'camp theme': 'music:camp_town',
  'campfire theme': 'music:camp_town',
  'town theme': 'music:camp_town',
  'tavern theme': 'music:camp_town',
  'waystation theme': 'music:camp_town',
  'outpost theme': 'music:camp_town',
  'camp town': 'music:camp_town',
  'camp town bg': 'music:camp_town',
  'event theme': 'music:event',
  'event music': 'music:event',
  'event ominous': 'music:event',
  'altar theme': 'music:npc',
  'blessing theme': 'music:npc',
  'patron theme': 'music:npc',
  'god theme': 'music:npc',
  'victory': 'music:victory',
  'defeat': 'music:defeat',
};

/** Temporary mute list for untimed SFX clips and overridden legacy tracks. */
const DISABLED_AUDIO_STEMS = new Set([
  'imminent threat beat a loop',
  'swing',
  'swing2',
  'swing3',
  'sword unsheathe',
  'sword unsheathe2',
  'sword unsheathe3',
  'sword unsheathe4',
  'sword unsheathe5',
]);

/** Normalize filenames or folder segments into lowercase space-separated words. */
export function normalizeAudioName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_\-./\\]+/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalize any path for CASE-INSENSITIVE comparison only (never used to build fetch URLs). */
export function normalizeAudioRelPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^.*\/public\/assets\/audio\//i, '')
    .replace(/^\/?public\/assets\/audio\//i, '')
    .replace(/^\/?assets\/audio\//i, '')
    .replace(/^\.\/assets\/audio\//i, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .toLowerCase()
    .trim();
}

/**
 * Ensure any public URL uses `/assets/audio/...` (never `/public/assets/audio/...`)
 * while STRICTLY PRESERVING ORIGINAL FILENAME CASE (critical on case-sensitive Linux/GitHub Pages!).
 */
export function sanitizePublicAudioUrl(raw: string): string {
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const relPreservedCase = raw
    .replace(/\\/g, '/')
    .replace(/^.*\/public\/assets\/audio\//i, '')
    .replace(/^\/?public\/assets\/audio\//i, '')
    .replace(/^\/?assets\/audio\//i, '')
    .replace(/^\.\/assets\/audio\//i, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .trim();
  if (!relPreservedCase) return '';
  const encoded = relPreservedCase
    .split('/')
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join('/');
  return '/assets/audio/' + encoded;
}

/** Map shorthand track IDs onto canonical music channels. */
export function toMusicChannel(track: MusicTrackId): MusicChannelId | null {
  switch (track) {
    case 'none':
      return null;
    case 'title':
    case 'music:title':
      return 'music:title';
    case 'map':
    case 'music:map':
      return 'music:map';
    case 'combat':
    case 'music:combat':
      return 'music:combat';
    case 'elite':
    case 'music:elite':
      return 'music:elite';
    case 'boss':
    case 'music:boss':
      return 'music:boss';
    case 'camp_town':
    case 'campfire':
    case 'tavern':
    case 'waystation':
    case 'music:camp_town':
      return 'music:camp_town';
    case 'event':
    case 'music:event':
      return 'music:event';
    case 'npc':
    case 'music:npc':
      return 'music:npc';
    case 'victory':
    case 'music:victory':
      return 'music:victory';
    case 'defeat':
    case 'music:defeat':
      return 'music:defeat';
    default:
      return null;
  }
}

function hasAnyPhrase(text: string, phrases: string[]): boolean {
  for (const p of phrases) {
    if (text === p || text.includes(p)) return true;
  }
  return false;
}

function hasAnyWord(words: Set<string>, targets: string[]): boolean {
  for (const t of targets) {
    if (words.has(t)) return true;
  }
  return false;
}

const MUSIC_STRONG_WORDS = [
  'theme',
  'music',
  'bgm',
  'ost',
  'loop',
  'track',
  'song',
  'overture',
  'prelude',
  'suite',
  'ballad',
  'lullaby',
  'hymn',
  'ambience',
  'particles',
];

const SFX_GUARD_WORDS = [
  'sfx',
  'fx',
  'hit',
  'slash',
  'swing',
  'stab',
  'strike',
  'cleave',
  'impact',
  'punch',
  'sword',
  'axe',
  'dagger',
  'mace',
  'spear',
  'bow',
  'arrow',
  'shield',
  'armor',
  'weapon',
  'click',
  'hover',
  'blip',
  'beep',
  'tap',
  'tick',
  'button',
  'confirm',
  'cancel',
  'coin',
  'coins',
  'gold',
  'chest',
  'loot',
  'pickup',
  'drop',
  'equip',
  'unequip',
  'dice',
  'die',
  'd20',
  'roll',
  'reroll',
  'miss',
  'whoosh',
  'woosh',
  'whiff',
  'dodge',
  'parry',
  'block',
  'clank',
  'heal',
  'cure',
  'potion',
  'cast',
  'fireball',
  'bolt',
  'crit',
  'critical',
  'fumble',
  'fail',
  'nat1',
  'nat20',
  'shatter',
  'break',
  'crack',
  'smash',
  'roar',
  'growl',
  'grunt',
  'stomp',
  'slam',
  'horn',
  'step',
  'footstep',
  'door',
  'page',
  'scroll',
  'paper',
  'open',
  'close',
  'chime',
  'bell',
  'fanfare',
  'crackle',
  'whisper',
  'voice',
  'greet',
];

interface MusicRule {
  channel: MusicChannelId;
  filenameStrong: string[];
  filenameWords: string[];
  folderHints: string[];
}

const MUSIC_RULES: MusicRule[] = [
  {
    channel: 'music:map',
    filenameStrong: [
      'map theme',
      'world map',
      'act map',
      'overworld',
      'exploration',
      'travel theme',
      'road theme',
      'journey theme',
      'borderlands',
      'map music',
    ],
    filenameWords: ['map', 'overworld', 'exploration', 'journey', 'travel', 'atlas'],
    folderHints: ['world', 'map', 'overworld'],
  },
  {
    channel: 'music:boss',
    filenameStrong: [
      'boss theme',
      'boss music',
      'boss battle',
      'boss fight',
      'war chief',
      'final battle',
      'final boss',
    ],
    filenameWords: ['boss'],
    folderHints: ['boss'],
  },
  {
    channel: 'music:combat',
    filenameStrong: [
      'battle theme',
      'battle music',
      'combat theme',
      'combat music',
      'fight theme',
      'fight music',
      'encounter music',
      'encounter theme',
      'skirmish theme',
      'war drums',
    ],
    filenameWords: ['battle', 'combat', 'fight', 'skirmish', 'encounter', 'clash'],
    folderHints: ['act 1', 'act1', 'combat', 'battle', 'fight'],
  },
  {
    channel: 'music:title',
    filenameStrong: [
      'title theme',
      'title music',
      'main title',
      'main menu',
      'menu theme',
      'first light',
      'overture',
    ],
    filenameWords: ['title', 'intro', 'opening'],
    folderHints: ['title menu', 'title theme', 'title', 'main menu'],
  },
  {
    channel: 'music:camp_town',
    filenameStrong: [
      'camp theme',
      'campfire theme',
      'camp music',
      'camp town',
      'rest theme',
      'town theme',
      'town music',
      'tavern theme',
      'tavern music',
      'waystation',
      'outpost theme',
      'village theme',
      'inn theme',
      'hearth theme',
      'safe haven',
    ],
    filenameWords: ['campfire', 'camp', 'tavern', 'town', 'waystation', 'outpost', 'village', 'inn', 'hearth', 'lute', 'bard'],
    folderHints: ['camp town', 'camp', 'campfire', 'tavern', 'town', 'waystation', 'outpost'],
  },
  {
    channel: 'music:event',
    filenameStrong: ['event theme', 'event music', 'mystery theme', 'chronicle theme', 'shrine theme'],
    filenameWords: ['event', 'mystery', 'ruins', 'chronicle'],
    folderHints: ['event', 'events'],
  },
  {
    channel: 'music:npc',
    filenameStrong: ['god theme', 'blessing theme', 'altar theme', 'patron theme', 'npc theme', 'sanctuary theme'],
    filenameWords: ['god', 'patron', 'deity', 'blessing', 'altar', 'sanctuary', 'divine', 'visitation'],
    folderHints: ['npc', 'altar', 'blessing'],
  },
];

interface SfxRule {
  id: SfxId;
  filenameStrong: string[];
  filenameWords: string[];
  folderHints: string[];
}

const SFX_RULES: SfxRule[] = [
  {
    id: 'sword',
    filenameStrong: ['sword hit', 'blade hit', 'weapon hit', 'melee hit', 'sword slash', 'axe hit', 'dagger hit'],
    filenameWords: ['sword', 'slash', 'blade', 'strike', 'hit', 'stab', 'cleave', 'impact', 'weapon', 'attack', 'punch', 'arrow', 'bow', 'axe', 'mace', 'spear', 'dagger'],
    folderHints: ['combat'],
  },
  {
    id: 'miss',
    filenameStrong: ['swing miss', 'attack miss', 'whiff', 'dodge'],
    filenameWords: ['miss', 'whoosh', 'woosh', 'whiff', 'dodge', 'parry', 'block', 'clank'],
    folderHints: ['combat'],
  },
  {
    id: 'spell',
    filenameStrong: ['spell cast', 'magic cast', 'arcane cast', 'fireball'],
    filenameWords: ['spell', 'magic', 'cast', 'fireball', 'arcane', 'bolt', 'lightning', 'blast', 'flame', 'wand'],
    folderHints: ['combat'],
  },
  {
    id: 'heal',
    filenameStrong: ['heal spell', 'cure wounds', 'potion drink', 'restored'],
    filenameWords: ['heal', 'cure', 'mend', 'potion', 'restore', 'holy', 'radiant'],
    folderHints: ['combat', 'inventory'],
  },
  {
    id: 'nat20',
    filenameStrong: ['nat 20', 'nat20', 'critical hit', 'level up', 'victory fanfare'],
    filenameWords: ['crit', 'critical', 'nat20', 'triumph', 'fanfare', 'success', 'levelup'],
    folderHints: ['combat', 'event', 'misc'],
  },
  {
    id: 'nat1',
    filenameStrong: ['nat 1', 'nat1', 'critical miss', 'fumble'],
    filenameWords: ['fumble', 'nat1', 'fail', 'error', 'blunder', 'curse', 'doom'],
    folderHints: ['combat', 'event', 'misc'],
  },
  {
    id: 'shatter',
    filenameStrong: ['concentration break', 'glass break', 'shield break'],
    filenameWords: ['shatter', 'break', 'crack', 'smash', 'glass'],
    folderHints: ['combat'],
  },
  {
    id: 'boss',
    filenameStrong: ['boss roar', 'war cry', 'war horn', 'dragon roar', 'telegraph'],
    filenameWords: ['roar', 'horn', 'growl', 'stomp', 'warhorn', 'slam', 'thunder'],
    folderHints: ['combat'],
  },
  {
    id: 'dice',
    filenameStrong: ['dice roll', 'd20 roll', 'reroll'],
    filenameWords: ['dice', 'die', 'd20', 'roll', 'reroll', 'clatter'],
    folderHints: ['misc', 'interface'],
  },
  {
    id: 'blip',
    filenameStrong: ['ui hover', 'menu hover', 'button hover', 'tab switch', 'page turn'],
    filenameWords: ['blip', 'hover', 'tick', 'cursor', 'select', 'tab', 'page', 'scroll', 'paper', 'click', 'tap'],
    folderHints: ['interface'],
  },
  {
    id: 'confirm',
    filenameStrong: ['ui confirm', 'menu confirm', 'button click', 'wax seal', 'stamp'],
    filenameWords: ['confirm', 'accept', 'ok', 'submit', 'seal', 'stamp', 'embark', 'button'],
    folderHints: ['interface'],
  },
  {
    id: 'equip',
    filenameStrong: ['equip item', 'armor equip', 'weapon equip', 'unequip', 'pack'],
    filenameWords: ['equip', 'unequip', 'armor', 'leather', 'cloth', 'bag', 'pack', 'inventory', 'sheath', 'unsheath'],
    folderHints: ['inventory'],
  },
  {
    id: 'loot',
    filenameStrong: ['gold coin', 'coin drop', 'chest open', 'loot pickup', 'treasure'],
    filenameWords: ['gold', 'coin', 'coins', 'loot', 'treasure', 'chest', 'pickup', 'buy', 'sell', 'shop'],
    folderHints: ['inventory', 'misc'],
  },
  {
    id: 'event',
    filenameStrong: ['event cue', 'mystery chime', 'journal open', 'quest'],
    filenameWords: ['journal', 'quest', 'omen', 'whisper', 'bell', 'chime'],
    folderHints: ['event'],
  },
  {
    id: 'npc',
    filenameStrong: ['npc greet', 'patron voice', 'altar chime', 'shrine'],
    filenameWords: ['npc', 'voice', 'greet', 'merchant', 'innkeeper', 'bartender', 'chant'],
    folderHints: ['npc'],
  },
  {
    id: 'campfire',
    filenameStrong: ['campfire crackle', 'fire crackle', 'rest chime'],
    filenameWords: ['fire', 'crackle', 'flame', 'ember'],
    folderHints: ['world'],
  },
];

const PINNED_KEY_TO_CHANNEL: Array<[keyof PinnedMusicMap, MusicChannelId]> = [
  ['title', 'music:title'],
  ['map', 'music:map'],
  ['combat', 'music:combat'],
  ['elite', 'music:elite'],
  ['boss', 'music:boss'],
  ['campTown', 'music:camp_town'],
  ['event', 'music:event'],
  ['npc', 'music:npc'],
  ['victory', 'music:victory'],
  ['defeat', 'music:defeat'],
];

/** Match a file against PINNED_MUSIC (supports exact file path, folder prefix like "/assets/audio/music/camp_town", or exact filename/stem). */
function lookupPinnedMusic(
  file: DiscoveredAudioFile,
  pinned?: Partial<PinnedMusicMap>,
): MusicChannelId | null {
  if (!pinned) return null;
  const normRel = normalizeAudioRelPath(file.relPath);
  const normRelNoExt = normRel.replace(/\.[a-z0-9]+$/i, '');
  const normStem = normalizeAudioName(file.stem);
  const normFolders = file.folders.map((f) => normalizeAudioName(f));
  const inMusicRoot = normFolders[0] === 'music';

  for (const [key, channel] of PINNED_KEY_TO_CHANNEL) {
    const rawPinSpec = pinned[key]?.trim();
    if (!rawPinSpec) continue;
    const candidates = rawPinSpec.split('|').map((s) => s.trim()).filter(Boolean);
    for (const rawPin of candidates) {
      const pinRel = normalizeAudioRelPath(rawPin);
      const pinRelNoExt = pinRel.replace(/\.[a-z0-9]+$/i, '');

      // 1. Exact relative path match (with or without extension)
      if (pinRel === normRel || pinRelNoExt === normRelNoExt) {
        return channel;
      }
      // 2. Folder prefix match (e.g. "/assets/audio/music/camp_town" or "/assets/audio/music/act 1")
      if (pinRel && normRel.startsWith(pinRel + '/')) {
        return channel;
      }
      // 3. Normalized folder-segment match ONLY for files inside `public/assets/audio/music/`
      //    so SFX folders like `public/assets/audio/combat/` NEVER get mistaken for music!
      if (inMusicRoot) {
        const pinLastSeg = normalizeAudioName(pinRel.split('/').pop() ?? '');
        if (pinLastSeg && normFolders.includes(pinLastSeg)) {
          return channel;
        }
      }
      // 4. Exact normalized filename stem match (when pin has no slashes)
      if (!pinRel.includes('/') && normalizeAudioName(rawPin) === normStem) {
        return channel;
      }
    }
  }
  return null;
}

function lookupExplicitOverride(
  file: DiscoveredAudioFile,
  overrides: Record<string, LogicalAudioChannel>,
): { channel: LogicalAudioChannel; reason: 'explicit-path' | 'explicit-name' } | null {
  const normRel = normalizeAudioRelPath(file.relPath);
  const normRelNoExt = normRel.replace(/\.[a-z0-9]+$/i, '');
  const normStem = normalizeAudioName(file.stem);

  for (const [rawKey, channel] of Object.entries(overrides)) {
    const keyPath = normalizeAudioRelPath(rawKey);
    if (keyPath === normRel || keyPath === normRelNoExt) {
      return { channel, reason: 'explicit-path' };
    }
  }
  for (const [rawKey, channel] of Object.entries(overrides)) {
    if (rawKey.includes('/') || rawKey.includes('\\')) continue;
    if (normalizeAudioName(rawKey) === normStem) {
      return { channel, reason: 'explicit-name' };
    }
  }
  return null;
}

function scoreMusicMatch(
  file: DiscoveredAudioFile,
  rule: MusicRule,
): { score: number; reason: 'music-folder' | 'filename-heuristic' | 'folder-heuristic' } {
  const normName = normalizeAudioName(file.stem);
  const nameWords = new Set(normName.split(' ').filter(Boolean));
  const normPath = normalizeAudioName(file.folders.join(' '));
  const pathWords = new Set(normPath.split(' ').filter(Boolean));

  const hasMusicCueWord = hasAnyWord(nameWords, MUSIC_STRONG_WORDS);
  const hasSfxGuardWord = hasAnyWord(nameWords, SFX_GUARD_WORDS);
  const inMusicFolder = pathWords.has('music');
  const inSfxFolder = normPath.includes('sound effects') || pathWords.has('sfx');
  const folderMatches = hasAnyPhrase(normPath, rule.folderHints);

  // 0. If the file lives explicitly under `public/assets/audio/music/<matching-folder>/`, ALWAYS trust the folder!
  if (inMusicFolder && folderMatches && !inSfxFolder) {
    return { score: 170, reason: 'music-folder' };
  }

  // 1. Primary: Strong explicit music phrase in filename (wins even inside "world/sound effects/")
  if (hasAnyPhrase(normName, rule.filenameStrong)) {
    if (hasSfxGuardWord && !hasMusicCueWord) {
      return { score: 0, reason: 'filename-heuristic' };
    }
    let score = 150;
    if (hasMusicCueWord) score += 25;
    if (folderMatches) score += 15;
    return { score, reason: 'filename-heuristic' };
  }

  // Never let an SFX-looking filename outside `music/` hijack a music channel
  if (hasSfxGuardWord && !hasMusicCueWord) {
    return { score: 0, reason: 'filename-heuristic' };
  }

  // 2. Secondary filename word match
  if (hasAnyWord(nameWords, rule.filenameWords)) {
    if (hasMusicCueWord) {
      return { score: 115 + (folderMatches ? 15 : 0), reason: 'filename-heuristic' };
    }
    if (!inSfxFolder && (inMusicFolder || folderMatches || nameWords.size <= 2)) {
      return { score: 85, reason: 'filename-heuristic' };
    }
  }

  // 3. Tertiary: Folder hint ONLY when track is clearly music and not in an SFX folder
  if (folderMatches && !inSfxFolder && (inMusicFolder || hasMusicCueWord)) {
    return { score: 60, reason: 'folder-heuristic' };
  }

  return { score: 0, reason: 'filename-heuristic' };
}

function scoreSfxMatch(
  file: DiscoveredAudioFile,
  rule: SfxRule,
): { score: number; viaFolderOnly: boolean } {
  const normName = normalizeAudioName(file.stem);
  const nameWords = new Set(normName.split(' ').filter(Boolean));
  const normPath = normalizeAudioName(file.folders.join(' '));
  const pathWords = new Set(normPath.split(' ').filter(Boolean));

  if (
    hasAnyWord(nameWords, ['theme', 'bgm', 'ost', 'music', 'overture', 'song']) ||
    pathWords.has('music')
  ) {
    return { score: 0, viaFolderOnly: false };
  }

  let score = 0;
  let viaFolderOnly = false;
  if (hasAnyPhrase(normName, rule.filenameStrong)) {
    score += 110;
  } else if (hasAnyWord(nameWords, rule.filenameWords)) {
    score += 75;
  }

  if (hasAnyPhrase(normPath, rule.folderHints)) {
    if (score > 0) {
      score += 18;
    } else {
      score += 28;
      viaFolderOnly = true;
    }
  }

  return { score, viaFolderOnly };
}

export function buildAudioRouting(
  files: DiscoveredAudioFile[] = DISCOVERED_AUDIO_FILES,
  overrides: Record<string, LogicalAudioChannel> = EXPLICIT_AUDIO_ROUTES,
  pinned?: Partial<PinnedMusicMap>,
): ResolvedAudioRouting {
  const music: Record<MusicChannelId, string[]> = {
    'music:title': [],
    'music:map': [],
    'music:combat': [],
    'music:elite': [],
    'music:boss': [],
    'music:camp_town': [],
    'music:event': [],
    'music:npc': [],
    'music:victory': [],
    'music:defeat': [],
  };
  const sfx: Record<SfxId, string[]> = {
    dice: [],
    sword: [],
    miss: [],
    spell: [],
    nat20: [],
    nat1: [],
    heal: [],
    shatter: [],
    blip: [],
    confirm: [],
    boss: [],
    loot: [],
    equip: [],
    event: [],
    npc: [],
    campfire: [],
  };
  const ambientFire: string[] = [];
  const resolutions: DiscoveredAudioResolution[] = [];

  for (const file of files) {
    const cleanUrl = sanitizePublicAudioUrl(file.url);
    const normStem = normalizeAudioName(file.stem);

    if (DISABLED_AUDIO_STEMS.has(normStem)) {
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: 'unmatched',
        reason: 'none',
      });
      continue;
    }

    // STEP 0: Check PINNED_MUSIC first (zero guessing!)
    const pinnedCh = lookupPinnedMusic(file, pinned);
    if (pinnedCh) {
      music[pinnedCh].unshift(cleanUrl);
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: pinnedCh,
        reason: 'pinned',
      });
      continue;
    }

    // STEP 1: Check EXPLICIT_AUDIO_ROUTES
    const explicit = lookupExplicitOverride(file, overrides);
    if (explicit) {
      const ch = explicit.channel;
      if (ch === 'ambient:fire') {
        ambientFire.push(cleanUrl);
      } else if (ch.startsWith('music:')) {
        music[ch as MusicChannelId].unshift(cleanUrl);
      } else if (ch.startsWith('sfx:')) {
        const sfxId = ch.slice(4) as SfxId;
        if (sfx[sfxId]) sfx[sfxId].unshift(cleanUrl);
      }
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: ch,
        reason: explicit.reason,
      });
      continue;
    }

    // STEP 2: Ambient fire loop detection (only real ambient loop files)
    if (
      (normStem.includes('fire') || normStem.includes('campfire') || normStem.includes('hearth')) &&
      (normStem.includes('ambient') || normStem.includes('loop') || normStem.includes('crackle'))
    ) {
      ambientFire.push(cleanUrl);
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: 'ambient:fire',
        reason: 'filename-heuristic',
      });
      continue;
    }

    // STEP 3: Smarter music matching (music/<folder>/ + explicit cues; SFX guarded)
    let bestMusic: MusicChannelId | null = null;
    let bestMusicScore = 54;
    let bestMusicReason: 'music-folder' | 'filename-heuristic' | 'folder-heuristic' = 'filename-heuristic';
    for (const rule of MUSIC_RULES) {
      const res = scoreMusicMatch(file, rule);
      if (res.score > bestMusicScore) {
        bestMusicScore = res.score;
        bestMusic = rule.channel;
        bestMusicReason = res.reason;
      }
    }
    if (bestMusic) {
      music[bestMusic].push(cleanUrl);
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: bestMusic,
        reason: bestMusicReason,
      });
      continue;
    }

    // STEP 4: SFX heuristic matching
    let bestSfx: SfxId | null = null;
    let bestSfxScore = 24;
    let bestSfxFolderOnly = false;
    for (const rule of SFX_RULES) {
      const res = scoreSfxMatch(file, rule);
      if (res.score > bestSfxScore) {
        bestSfxScore = res.score;
        bestSfx = rule.id;
        bestSfxFolderOnly = res.viaFolderOnly;
      }
    }
    if (bestSfx) {
      sfx[bestSfx].push(cleanUrl);
      resolutions.push({
        relPath: file.relPath,
        url: cleanUrl,
        normalizedStem: normStem,
        channel: `sfx:${bestSfx}`,
        reason: bestSfxFolderOnly ? 'folder-heuristic' : 'filename-heuristic',
      });
      continue;
    }

    resolutions.push({
      relPath: file.relPath,
      url: cleanUrl,
      normalizedStem: normStem,
      channel: 'unmatched',
      reason: 'none',
    });
  }

  // Dedicated Elite/Boss fall back to Combat music; Altar/NPC shrine falls back to Event music when no dedicated track exists.
  if (music['music:elite'].length === 0 && music['music:combat'].length > 0) {
    music['music:elite'].push(...music['music:combat']);
  }
  if (music['music:boss'].length === 0 && music['music:combat'].length > 0) {
    music['music:boss'].push(...music['music:combat']);
  }
  if (music['music:npc'].length === 0 && music['music:event'].length > 0) {
    music['music:npc'].push(...music['music:event']);
  }
  if (sfx.equip.length === 0 && sfx.sword.length > 0) {
    sfx.equip.push(...sfx.sword);
  }

  return {
    music,
    sfx,
    ambientFire,
    resolutions,
    totalFiles: files.length,
  };
}
