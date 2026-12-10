import { EVENTS_BY_ACT } from '../data/events.ts';
import { SeededRng } from './dice.ts';
import type { EncounterId } from './types.ts';

export type MapNodeType =
  | 'combat'
  | 'elite'
  | 'outpost'
  | 'campfire'
  | 'event'
  | 'boss';

export interface MapNode {
  id: string;
  act: 1 | 2 | 3;
  rank: number; // 1..10
  lane: number; // 0 (top), 1 (mid), 2 (bottom)
  type: MapNodeType;
  label: string;
  subtitle: string;
  nextIds: string[];
  encounterId?: EncounterId;
  eventId?: string;
  hiddenRewardHint?: string;
}

export interface ActMapState {
  act: 1 | 2 | 3;
  seed: number;
  nodes: MapNode[];
  currentNodeId: string | null;
  visitedNodeIds: string[];
  bossDefeated: boolean;
  bloodInkActive?: boolean;
  isTutorial?: boolean;
}

/**
 * Generates the Guided Tutorial Map containing EXACTLY 1 of every node type:
 * 1) Standard Skirmish -> 2) '?' Event -> 3) Town Hub (Rest/Level/Multiclass/Shop)
 * -> 4) Elite Encounter -> 5) Act Boss.
 */
export function generateTutorialMap(seed: number): ActMapState {
  const nodes: MapNode[] = [
    {
      id: 'tut_r1_combat',
      act: 1,
      rank: 1,
      lane: 1,
      type: 'combat',
      label: 'Borderland Scouts',
      subtitle: 'Tutorial 1/5 · Standard Skirmish — Staging, Positioning & Overhead Bars',
      nextIds: ['tut_r2_event'],
      encounterId: 'wave1',
    },
    {
      id: 'tut_r2_event',
      act: 1,
      rank: 2,
      lane: 1,
      type: 'event',
      label: 'Unknown Encounter (?)',
      subtitle: 'Tutorial 2/5 · Narrative Event — d20 Skill Checks & Background Auto-Passes',
      nextIds: ['tut_r3_town'],
      eventId: 'ev_courier_chest',
    },
    {
      id: 'tut_r3_town',
      act: 1,
      rank: 3,
      lane: 1,
      type: 'campfire',
      label: 'Sanctuary Town Hub',
      subtitle: 'Tutorial 3/5 · Town — Long Rest, Level-Up, Multiclass, Tavern & Outfitter',
      nextIds: ['tut_r4_elite'],
    },
    {
      id: 'tut_r4_elite',
      act: 1,
      rank: 4,
      lane: 1,
      type: 'elite',
      label: 'Goblin Raider Pack',
      subtitle: 'Tutorial 4/5 · Elite Battle — High-Threat Enemies & Rare Loot Pity',
      nextIds: ['tut_r5_boss'],
      encounterId: 'elite_pack',
    },
    {
      id: 'tut_r5_boss',
      act: 1,
      rank: 5,
      lane: 1,
      type: 'boss',
      label: 'Bugbear War-Chief',
      subtitle: 'Tutorial 5/5 · Act Boss — Telegraphed Attacks, Enrage & Patron Ascension',
      nextIds: [],
      encounterId: 'miniboss',
    },
  ];
  return {
    act: 1,
    seed,
    nodes,
    currentNodeId: null,
    visitedNodeIds: [],
    bossDefeated: false,
    isTutorial: true,
  };
}

export const ACT_NAMES: Record<1 | 2 | 3, string> = {
  1: 'Act 1: The Shattered Borderlands (Lvl 3 → 6)',
  2: 'Act 2: The Sunken & Ashen Marches (Lvl 6 → 9)',
  3: 'Act 3: The Shattered Sanctum & Abyssal Spire (Lvl 9 → 12)',
};

export const ACT_BACKDROPS: Record<1 | 2 | 3, string> = {
  1: './assets/art/acts/act1_backdrop.png',
  2: './assets/art/acts/act2_backdrop.png',
  3: './assets/art/acts/act3_backdrop.png',
};

const ACT_BOSS_META: Record<1 | 2 | 3, { label: string; subtitle: string; enc: EncounterId }> = {
  1: { label: 'Bugbear War-Chief', subtitle: 'Act 1 Boss · Shattered Citadel', enc: 'miniboss' },
  2: { label: 'Ossuary Dread-Lord', subtitle: 'Act 2 Boss · Sunken & Ashen Marches', enc: 'act2_boss' },
  3: { label: 'Obsidian Arch-Warlord', subtitle: 'Act 3 Final Boss · Abyssal Spire (Unlocks Endless)', enc: 'act3_boss' },
};

const ACT_ENCOUNTER_POOLS: Record<
  1 | 2 | 3,
  { opener1: EncounterId[]; opener2: EncounterId[]; std: EncounterId[]; elite: EncounterId[] }
> = {
  1: {
    opener1: ['act1_opener_kobolds', 'act1_opener_bandits', 'act1_opener_spiders', 'wave1'],
    opener2: ['act1_opener_undead', 'act1_opener_gnolls', 'act1_opener_bandits', 'wave2'],
    std: [
      'act1_orc_raiders',
      'act1_bandit_company',
      'act1_spider_brood',
      'act1_barrow_undead',
      'goblin_patrol',
      'skirmish',
    ],
    elite: ['act1_elite_ogre', 'act1_elite_gnoll_pack', 'elite_pack'],
  },
  2: {
    opener1: ['act2_skirmish', 'act2_mire_stalkers'],
    opener2: ['act2_cult_coven', 'act2_orc_reavers'],
    std: ['act2_skirmish', 'act2_cult_coven', 'act2_mire_stalkers', 'act2_orc_reavers'],
    elite: ['act2_elite', 'act2_elite_golem'],
  },
  3: {
    opener1: ['act3_skirmish', 'act3_infernal_vanguard'],
    opener2: ['act3_astral_raiders', 'act3_skirmish'],
    std: ['act3_skirmish', 'act3_infernal_vanguard', 'act3_astral_raiders'],
    elite: ['act3_elite', 'act3_elite_titans'],
  },
};

const ENCOUNTER_NODE_LABELS: Partial<Record<EncounterId, string>> = {
  wave1: 'Borderland Scouts',
  wave2: 'Roadside Raiders',
  act1_opener_kobolds: 'Kobold Warren Scouts',
  act1_opener_bandits: 'Red-Mask Outriders',
  act1_opener_spiders: 'Webbed Hollow',
  act1_opener_undead: 'Roadside Barrow',
  act1_opener_gnolls: 'Hyena Ridge Pack',
  goblin_patrol: 'Borderland Patrol',
  skirmish: 'Goblin Warband',
  act1_orc_raiders: 'Bloodtusk Orcs',
  act1_bandit_company: 'Red-Mask Brigands',
  act1_spider_brood: 'Venomfang Brood',
  act1_barrow_undead: 'Barrow-Crypt Watch',
  elite_pack: 'Ironfang Elite',
  act1_elite_ogre: 'Ogre Toll-Crusher',
  act1_elite_gnoll_pack: 'Fang of Yeenoghu',
  act2_skirmish: 'Crypt Vanguard',
  act2_cult_coven: 'Ashen Cult Coven',
  act2_mire_stalkers: 'Sunken Mire Predators',
  act2_orc_reavers: 'Ashen War-Reavers',
  act2_elite: 'Sepulcher Wardens',
  act2_elite_golem: 'Reliquary Guardians',
  act3_skirmish: 'Spire Garrison',
  act3_infernal_vanguard: 'Infernal Vanguard',
  act3_astral_raiders: 'Astral Skiff Raiders',
  act3_elite: 'Crownbreaker Guard',
  act3_elite_titans: 'Obsidian Titans',
};

/**
 * Generates a deterministic 13-Rank branching Act map (Acts 1, 2, or 3):
 * - 9 encounter/event ranks per Act (more skirmishes & tactical choices before each Town!)
 * - Ranks 4, 8, and 12 are GUARANTEED unified Rest/Town Waystations across ALL lanes
 *   (3 Rest/Town stops per Act = 9 total across Acts 1-3, advancing Level 3 -> 12!).
 * - Zero standalone Outpost nodes (Tavern & Outfitter live inside every Town stop).
 * - Rank 13 is the Act Boss.
 */
export function generateActMap(act: 1 | 2 | 3, seed: number): ActMapState {
  const rng = new SeededRng(seed ^ (0x51a7 * act));
  const eventPool = [...EVENTS_BY_ACT[act]];
  for (let i = eventPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng.chance() * (i + 1));
    [eventPool[i], eventPool[j]] = [eventPool[j], eventPool[i]];
  }
  let eventCursor = 0;
  const nextEventId = () => {
    const ev = eventPool[eventCursor % eventPool.length];
    eventCursor++;
    return ev.id;
  };

  const shuffle = <T>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng.chance() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const pools = ACT_ENCOUNTER_POOLS[act];
  const makeDeck = (list: EncounterId[]) => {
    let deck = shuffle(list);
    let idx = 0;
    return (): EncounterId => {
      if (idx >= deck.length) {
        deck = shuffle(list);
        idx = 0;
      }
      return deck[idx++];
    };
  };
  const nextOpener1 = makeDeck(pools.opener1);
  const nextOpener2 = makeDeck(pools.opener2);
  const nextStd = makeDeck(pools.std);
  const nextElite = makeDeck(pools.elite);

  const nodes: MapNode[] = [];
  const byRank = new Map<number, MapNode[]>();

  const pushNode = (node: MapNode) => {
    nodes.push(node);
    const list = byRank.get(node.rank) ?? [];
    list.push(node);
    byRank.set(node.rank, list);
  };

  // Rank 1: Act Opener #1 (2 distinct entry lanes!)
  const r1EncA = nextOpener1();
  const r1EncB = nextOpener1();
  pushNode({
    id: `a${act}_r1_l0`,
    act,
    rank: 1,
    lane: 0,
    type: 'combat',
    label: ENCOUNTER_NODE_LABELS[r1EncA] ?? 'Borderland Vanguard',
    subtitle: act === 1 ? 'Opener I · Gentle Entry' : `Act ${act} Standard Tier`,
    nextIds: [`a${act}_r2_l0`, `a${act}_r2_l2`],
    encounterId: r1EncA,
  });
  pushNode({
    id: `a${act}_r1_l2`,
    act,
    rank: 1,
    lane: 2,
    type: 'combat',
    label: ENCOUNTER_NODE_LABELS[r1EncB] ?? 'Old Mill Outriders',
    subtitle: act === 1 ? 'Opener I · Gentle Entry' : `Act ${act} Standard Tier`,
    nextIds: [`a${act}_r2_l0`, `a${act}_r2_l2`],
    encounterId: r1EncB,
  });

  // Rank 2: Act Opener #2 (2 distinct lanes -> fans out into Rank 3)
  const r2EncA = nextOpener2();
  const r2EncB = nextOpener2();
  pushNode({
    id: `a${act}_r2_l0`,
    act,
    rank: 2,
    lane: 0,
    type: 'combat',
    label: ENCOUNTER_NODE_LABELS[r2EncA] ?? 'North Trail Raiders',
    subtitle: act === 1 ? 'Opener II · Light Raiders' : `Act ${act} Standard Tier`,
    nextIds: [`a${act}_r3_l0`, `a${act}_r3_l1`],
    encounterId: r2EncA,
  });
  pushNode({
    id: `a${act}_r2_l2`,
    act,
    rank: 2,
    lane: 2,
    type: 'combat',
    label: ENCOUNTER_NODE_LABELS[r2EncB] ?? 'South Watch Raiders',
    subtitle: act === 1 ? 'Opener II · Light Raiders' : `Act ${act} Standard Tier`,
    nextIds: [`a${act}_r3_l1`, `a${act}_r3_l2`],
    encounterId: r2EncB,
  });

  // Rank 3: Early Skirmish / Skirmish / Event (extra skirmishes before Town 1!)
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'combat', enc: nextStd() },
    { type: 'event' },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 3, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 4: GUARANTEED REST / TOWN HUB #1 across ALL 3 lanes (+1 Level -> L4 / L7 / L10)
  for (let lane = 0; lane < 3; lane++) {
    pushNode({
      id: `a${act}_r4_l${lane}`,
      act,
      rank: 4,
      lane,
      type: 'campfire',
      label: `Town Waystation I (Act ${act})`,
      subtitle: 'Long Rest (+1 Level), Interactive Level-Up Folio, Tavern & Armory',
      nextIds: [],
    });
  }

  // Rank 5: Standard / Event / Standard
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'event' },
    { type: 'combat', enc: nextStd() },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 5, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 6: Standard / Elite / Event
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'elite', enc: nextElite() },
    { type: 'event' },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 6, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 7: Standard / Standard / Elite (extra skirmish rank before Town 2!)
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'combat', enc: nextStd() },
    { type: 'elite', enc: nextElite() },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 7, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 8: GUARANTEED REST / TOWN HUB #2 across ALL 3 lanes (+1 Level -> L5 / L8 / L11)
  for (let lane = 0; lane < 3; lane++) {
    pushNode({
      id: `a${act}_r8_l${lane}`,
      act,
      rank: 8,
      lane,
      type: 'campfire',
      label: `Town Waystation II (Act ${act})`,
      subtitle: 'Long Rest (+1 Level), Interactive Level-Up Folio, Tavern & Armory',
      nextIds: [],
    });
  }

  // Rank 9: Standard / Event / Elite
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'event' },
    { type: 'elite', enc: nextElite() },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 9, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 10: Standard / Standard / Event (extra skirmish rank before Town 3!)
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'combat', enc: nextStd() },
    { type: 'combat', enc: nextStd() },
    { type: 'event' },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 10, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 11: Elite / Standard / Elite
  shuffle<Array<{ type: MapNodeType; enc?: EncounterId }>[number]>([
    { type: 'elite', enc: nextElite() },
    { type: 'combat', enc: nextStd() },
    { type: 'elite', enc: nextElite() },
  ]).forEach((spec, lane) => {
    pushNode(makeBranchNode(act, 11, lane, spec.type, spec.enc, nextEventId));
  });

  // Rank 12: GUARANTEED REST / TOWN HUB #3 across ALL 3 lanes (+1 Level -> L6 / L9 / L12)
  const bossId = `a${act}_r13_boss`;
  for (let lane = 0; lane < 3; lane++) {
    pushNode({
      id: `a${act}_r12_l${lane}`,
      act,
      rank: 12,
      lane,
      type: 'campfire',
      label: `Pre-Boss Town Sanctuary (Act ${act})`,
      subtitle: 'Final Long Rest (+1 Level), Tavern & Outfitter Before Act Boss',
      nextIds: [bossId],
    });
  }

  // Rank 13: Act Boss
  const bMeta = ACT_BOSS_META[act];
  pushNode({
    id: bossId,
    act,
    rank: 13,
    lane: 1,
    type: 'boss',
    label: bMeta.label,
    subtitle: bMeta.subtitle,
    nextIds: [],
    encounterId: bMeta.enc,
  });

  const connect3to3 = (fromRank: number, toRank: number) => {
    const fromNodes = byRank.get(fromRank) ?? [];
    for (const fn of fromNodes) {
      const targets = new Set<string>();
      targets.add(`a${act}_r${toRank}_l${fn.lane}`);
      if (fn.lane === 0 && rng.chance() < 0.7) targets.add(`a${act}_r${toRank}_l1`);
      if (fn.lane === 1) {
        targets.add(`a${act}_r${toRank}_l0`);
        targets.add(`a${act}_r${toRank}_l2`);
      }
      if (fn.lane === 2 && rng.chance() < 0.7) targets.add(`a${act}_r${toRank}_l1`);
      fn.nextIds = Array.from(targets);
    }
  };

  connect3to3(3, 4);
  connect3to3(4, 5);
  connect3to3(5, 6);
  connect3to3(6, 7);
  connect3to3(7, 8);
  connect3to3(8, 9);
  connect3to3(9, 10);
  connect3to3(10, 11);
  connect3to3(11, 12);

  return {
    act,
    seed,
    nodes,
    currentNodeId: null,
    visitedNodeIds: [],
    bossDefeated: false,
  };
}

export function generateAct1Map(seed: number): ActMapState {
  return generateActMap(1, seed);
}

function makeBranchNode(
  act: 1 | 2 | 3,
  rank: number,
  lane: number,
  type: MapNodeType,
  enc: EncounterId | undefined,
  nextEventId: () => string,
): MapNode {
  const id = `a${act}_r${rank}_l${lane}`;
  if (type === 'event') {
    return {
      id,
      act,
      rank,
      lane,
      type: 'event',
      label: 'Mystery Event',
      subtitle: 'D&D Skill Check & Choices',
      nextIds: [],
      eventId: nextEventId(),
    };
  }
  if (type === 'elite') {
    const eliteEnc = enc ?? ACT_ENCOUNTER_POOLS[act].elite[0];
    return {
      id,
      act,
      rank,
      lane,
      type: 'elite',
      label:
        ENCOUNTER_NODE_LABELS[eliteEnc] ??
        (act === 1 ? 'Ironfang Elite' : act === 2 ? 'Sepulcher Wardens' : 'Crownbreaker Guard'),
      subtitle: 'Elite Clash · Higher Rare/Legendary Drop Chance',
      nextIds: [],
      encounterId: eliteEnc,
    };
  }
  const stdEnc = enc ?? ACT_ENCOUNTER_POOLS[act].std[0];
  return {
    id,
    act,
    rank,
    lane,
    type: 'combat',
    label:
      ENCOUNTER_NODE_LABELS[stdEnc] ??
      (act === 1 ? 'Borderland Skirmish' : act === 2 ? 'Crypt Vanguard' : 'Spire Garrison'),
    subtitle: `Act ${act} Standard Skirmish · Gold & XP`,
    nextIds: [],
    encounterId: stdEnc,
  };
}

export function getMapNode(map: ActMapState, id: string | null): MapNode | null {
  if (!id) return null;
  return map.nodes.find((n) => n.id === id) ?? null;
}

export function getReachableNodeIds(map: ActMapState): string[] {
  if (map.bossDefeated) return [];
  if (!map.currentNodeId) {
    return map.nodes.filter((n) => n.rank === 1).map((n) => n.id);
  }
  const cur = getMapNode(map, map.currentNodeId);
  if (!cur) return [];
  if (map.bloodInkActive) {
    const nextRankNodes = map.nodes.filter((n) => n.rank === cur.rank + 1).map((n) => n.id);
    if (nextRankNodes.length > 0) return nextRankNodes;
  }
  return [...cur.nextIds];
}

export function enableBloodInkMap(map: ActMapState): void {
  map.bloodInkActive = true;
  const maxRank = Math.max(...map.nodes.map((n) => n.rank), 13);
  const byRank = new Map<number, MapNode[]>();
  for (const n of map.nodes) {
    const arr = byRank.get(n.rank) ?? [];
    arr.push(n);
    byRank.set(n.rank, arr);
    if (n.type === 'elite') {
      n.hiddenRewardHint = 'High Rare/Legendary Relic Chance + Bonus Gold';
    } else if (n.type === 'combat') {
      n.hiddenRewardHint = 'Gold Spoils + Gear / Consumable Roll';
    } else if (n.type === 'event') {
      n.hiddenRewardHint = `Event: ${(n.eventId ?? 'Mystery').replace(/_/g, ' ')}`;
    } else if (n.type === 'campfire') {
      n.hiddenRewardHint = '+1 Party Level, Full HP/Slot Rest, 12-Class Tavern & Outfitter';
    } else if (n.type === 'boss') {
      n.hiddenRewardHint = 'Act Boss Victory + Patron Ascension Visitation';
    }
  }
  for (const n of map.nodes) {
    if (n.rank >= maxRank) continue;
    const nextRank = byRank.get(n.rank + 1) ?? [];
    const merged = new Set([...n.nextIds, ...nextRank.map((t) => t.id)]);
    n.nextIds = Array.from(merged);
  }
}

export function rerollNextTwoMapRows(map: ActMapState, rng: SeededRng, seenEventIds: string[]): number {
  const cur = getMapNode(map, map.currentNodeId);
  const startRank = cur ? cur.rank + 1 : 2;
  const targetRanks = [startRank, startRank + 1].filter(
    (r) => r >= 2 && r <= 11 && r !== 4 && r !== 8,
  );
  const pools = ACT_ENCOUNTER_POOLS[map.act];
  const unseenEvents = EVENTS_BY_ACT[map.act].filter((e) => !seenEventIds.includes(e.id));
  const poolEvents = unseenEvents.length > 0 ? [...unseenEvents] : [...EVENTS_BY_ACT[map.act]];
  let changed = 0;

  for (const r of targetRanks) {
    const row = map.nodes.filter((n) => n.rank === r);
    for (const node of row) {
      if (node.type === 'campfire' || node.type === 'boss') continue;
      const roll = rng.chance();
      const nextType: MapNodeType = roll < 0.34 ? 'event' : roll < 0.67 ? 'elite' : 'combat';
      const ev = poolEvents.length > 0 ? poolEvents[Math.floor(rng.chance() * poolEvents.length)] : undefined;
      const pickedEnc =
        nextType === 'elite'
          ? pools.elite[Math.floor(rng.chance() * pools.elite.length)]
          : pools.std[Math.floor(rng.chance() * pools.std.length)];
      const rebuilt = makeBranchNode(
        map.act,
        node.rank,
        node.lane,
        nextType,
        pickedEnc,
        () => ev?.id ?? EVENTS_BY_ACT[map.act][0].id,
      );
      node.type = rebuilt.type;
      node.label = rebuilt.label;
      node.subtitle = rebuilt.subtitle;
      node.encounterId = rebuilt.encounterId;
      node.eventId = rebuilt.eventId;
      changed++;
    }
  }
  return changed;
}

/** Verifies every path from Rank 1 to Rank 13 Boss visits exact 3 Rest/Town hubs per Act. */
export function verifyAct1CampfireInvariant(map: ActMapState): { ok: boolean; minCampfires: number; maxCampfires: number } {
  const startNodes = map.nodes.filter((n) => n.rank === 1);
  let minC = Infinity;
  let maxC = -Infinity;

  const dfs = (nodeId: string, campCount: number) => {
    const node = getMapNode(map, nodeId);
    if (!node) return;
    const nextCount = campCount + (node.type === 'campfire' ? 1 : 0);
    if (node.nextIds.length === 0) {
      minC = Math.min(minC, nextCount);
      maxC = Math.max(maxC, nextCount);
      return;
    }
    for (const nid of node.nextIds) {
      dfs(nid, nextCount);
    }
  };

  for (const s of startNodes) {
    dfs(s.id, 0);
  }

  return { ok: minC === 3 && maxC === 3, minCampfires: minC, maxCampfires: maxC };
}
