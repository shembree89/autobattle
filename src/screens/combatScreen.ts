import { FORMATIONS, type FormationId } from '../data/formations.ts';
import type { Router, Screen } from '../app/router.ts';
import type { SaveManager, Settings } from '../app/saveManager.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import { pickArenaThemeForEncounter } from '../render/dioramas/arenaDiorama.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { VfxManager } from '../render/vfxManager.ts';
import { BattleStatsTracker } from '../sim/battleStats.ts';
import {
  createDefaultSandboxHeroes,
  heroToCombatUnit,
  type HeroCharacter,
} from '../sim/characterGen.ts';
import { CombatEngine } from '../sim/combatEngine.ts';
import { SeededRng } from '../sim/dice.ts';
import {
  applyPostCombatSync,
  createRunFromDraft,
  deployFromBench,
  equipSpoilItemToHero,
  getEndlessWaveMeta,
  getPartyBackgroundFlags,
  optimizePartyForEncounter,
  swapActiveBench,
  useConsumable,
  type PostCombatSyncSummary,
  type RunState,
} from '../sim/economy.ts';
import { ARENA_BOUNDS } from '../sim/rules5e.ts';
import type { EncounterId, SimEvent, Unit, Vec2 } from '../sim/types.ts';
import { BenchDrawerUI, type BenchDragFeedback } from '../ui/benchDrawer.ts';
import { CalloutsUI } from '../ui/callouts.ts';
import { CombatControlsUI } from '../ui/combatControls.ts';
import { CombatLogUI } from '../ui/combatLog.ts';
import { DiceTrayUI } from '../ui/diceTray.ts';
import { DossierUI } from '../ui/dossier.ts';
import { OverheadBarsUI } from '../ui/overheadBars.ts';
import { PostCombatModalUI } from '../ui/postCombatModal.ts';
import { StagingBarUI } from '../ui/stagingBar.ts';
import { StagingControls } from '../ui/stagingControls.ts';
import type { ToastUI } from '../ui/toast.ts';
import { TopBarUI } from '../ui/topBar.ts';

export class CombatScreen implements Screen {
  private currentEncounter: EncounterId = 'wave1';
  private currentSeed = Math.floor(10000 + Math.random() * 89999);
  private engine: CombatEngine;
  private stats = new BattleStatsTracker();

  private vfx: VfxManager | null = null;
  private topBar: TopBarUI | null = null;
  private stagingBar: StagingBarUI | null = null;
  private benchDrawer: BenchDrawerUI | null = null;
  private combatControls: CombatControlsUI | null = null;
  private overheadBars: OverheadBarsUI | null = null;
  private diceTray: DiceTrayUI | null = null;
  private callouts: CalloutsUI | null = null;
  private log: CombatLogUI | null = null;
  private dossier: DossierUI | null = null;
  private stagingControls: StagingControls | null = null;
  private postCombat: PostCombatModalUI | null = null;

  private speed = 1;
  private paused = false;
  private armedInspiration = false;
  private inspireHighlightIds = new Set<string>();
  private freezeTimer = 0;
  private acc = 0;
  private hudAcc = 0;
  private postCombatTimer: number | null = null;
  private activeSubState: ScreenId = 'STAGING';
  private lastPostCombatSummary: PostCombatSyncSummary | null = null;
  private consumablePickerEl: HTMLElement | null = null;
  private readonly FIXED_DT = 1 / 30;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly worldOverlay: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly saveManager: SaveManager,
    private readonly toast: ToastUI,
    private readonly getSettings: () => Settings,
    private readonly getRunState: () => RunState,
    private readonly setRunState: (run: RunState) => void,
  ) {
    const initialRun = this.getRunState();
    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(initialRun),
      initialRun.difficulty,
      initialRun.blessings,
      {
        act: initialRun.act,
        endlessWave: initialRun.mode === 'endless' ? (initialRun.endless?.wave ?? 1) : 0,
        endlessHazard: initialRun.endless?.hazardName ?? '',
        startingGold: initialRun.gold,
        resourceStance: initialRun.resourceStance,
      },
    );
    this.stats.seedUnits(this.engine.units);
  }

  public getEngine(): CombatEngine {
    return this.engine;
  }

  private buildCustomHeroUnits(run: RunState, preservedPositions?: Map<string, Vec2>): Unit[] {
    const slotDefaults: Vec2[] = [
      { x: 14, y: -6 },
      { x: 34, y: -6 },
      { x: 14, y: 8 },
      { x: 40, y: 8 },
    ];
    const living = run.activeParty.filter((h) => h.alive);
    const heroes = living.length > 0 ? living : run.activeParty;
    const flags = getPartyBackgroundFlags(run.activeParty);
    const saved = run.savedFormationPositions;
    const usedPositions = new Set<string>();

    return heroes.map((h, idx) => {
      let pos = preservedPositions?.get(h.id);
      if (!pos && saved) {
        const byHero = saved[h.id];
        const bySlot = saved[`slot_${idx}`];
        const cand = byHero ?? bySlot;
        if (cand) {
          const key = `${Math.round(cand.x)},${Math.round(cand.y)}`;
          if (!usedPositions.has(key)) {
            pos = { x: cand.x, y: cand.y };
            usedPositions.add(key);
          }
        }
      }
      if (!pos) {
        const formPt = FORMATIONS['2F2B'].positions[h.visualKind];
        const key = formPt ? `${formPt.x},${formPt.y}` : '';
        if (formPt && !usedPositions.has(key)) {
          pos = { ...formPt };
          usedPositions.add(key);
        } else {
          pos = { ...(slotDefaults[idx] ?? { x: 18 + idx * 6, y: 0 }) };
        }
      }
      return heroToCombatUnit(h, pos, flags.partyInitBonus, run.blessings);
    });
  }

  private saveCurrentFormation(): void {
    const run = this.getRunState();
    const map: Record<string, Vec2> = { ...(run.savedFormationPositions ?? {}) };
    const heroes = this.engine.units.filter((u) => u.team === 'hero');
    heroes.forEach((u, idx) => {
      const pt = { x: Number(u.pos.x.toFixed(2)), y: Number(u.pos.y.toFixed(2)) };
      map[u.heroCharacterId ?? u.id] = pt;
      map[`slot_${idx}`] = pt;
    });
    run.savedFormationPositions = map;
  }

  public enter(id: ScreenId, params?: Record<string, unknown>): void {
    if (params?.sandbox === true) {
      this.currentEncounter = 'skirmish';
      const rng = new SeededRng(this.currentSeed);
      this.setRunState(
        createRunFromDraft(
          this.currentSeed,
          createDefaultSandboxHeroes(),
          rng,
          'sandbox',
          this.getSettings().gameplay.difficulty,
        ),
      );
    } else if (typeof params?.encounterId === 'string') {
      this.currentEncounter = params.encounterId as EncounterId;
    } else if (params?.newRun === true) {
      this.currentEncounter = 'wave1';
    }

    const enterRun = this.getRunState();
    const enterArenaTheme = pickArenaThemeForEncounter(
      this.currentEncounter,
      enterRun.act,
      enterRun.mode === 'endless' ? (enterRun.endless?.wave ?? 1) : 0,
    );
    this.sceneManager.setDiorama('arena', enterArenaTheme);
    this.audio.startAmbient('fire');
    this.speed = this.getSettings().gameplay.defaultSpeed || 1;

    this.vfx = new VfxManager(this.sceneManager.scene);

    this.topBar = new TopBarUI(this.uiRoot, this.toast, {
      onMenu: () => this.router.openOverlay('PAUSE_MODAL'),
      onOpenRoster: () => this.router.openOverlay('ROSTER_DRAWER'),
      onOpenMap: () => {
        if (this.getRunState().mode === 'run' && this.engine.phase === 'staging') {
          this.router.goTo('ACT_MAP');
        } else {
          this.toast.show('Map is accessible between battles in Act 1 Run mode.');
        }
      },
      onUseConsumable: (beltIdx) => this.openConsumablePicker(beltIdx),
    });

    this.stagingBar = new StagingBarUI(this.uiRoot, {
      onEncounterChange: (enc) => this.setEncounter(enc),
      onFormation: (fid) => this.applyFormation(fid),
      onReset: () => this.reset(),
      onWaystation: () => this.router.goTo('RECRUITMENT'),
      onBackToMap: () => this.router.goTo('ACT_MAP'),
      onRollInitiative: () => this.startCombat(),
      onResourceStanceChange: (stance) => {
        const run = this.getRunState();
        run.resourceStance = stance;
        this.audio.play('blip');
        this.toast.show(
          stance === 'unleash'
            ? 'AI Stance: Unleash All (burn high slots & charges).'
            : stance === 'conserve'
              ? 'AI Stance: Cantrips & Steel Only (save slots for later).'
              : 'AI Stance: Balanced.',
        );
        this.refreshFromRunState();
      },
    });

    this.benchDrawer = new BenchDrawerUI(this.uiRoot, {
      onSwapBench: (activeIdx, benchIdx) => this.handleBenchSwap(activeIdx, benchIdx),
      onAutoMatchup: () => this.runAutoMatchup(false),
      onToggleAutoSwap: () => {
        const run = this.getRunState();
        run.autoSwapBench = !run.autoSwapBench;
        this.audio.play('blip');
        if (run.autoSwapBench) {
          this.toast.show('Auto-Swap Bench ON — automatically swapping favorable matchups before each fight!');
          this.runAutoMatchup(true);
        } else {
          this.toast.show('Auto-Swap Bench OFF — manual Reserve Bench control.');
        }
        this.benchDrawer?.sync(run);
      },
      onBenchDragStart: () => {
        this.audio.play('blip');
        this.dossier?.show(null, this.engine, 0, 0);
      },
      onBenchDragMove: (_benchIdx, hero, clientX, clientY) =>
        this.handleBenchDragMove(hero, clientX, clientY),
      onBenchDragEnd: (benchIdx, hero, clientX, clientY) =>
        this.handleBenchDragEnd(benchIdx, hero, clientX, clientY),
      onBenchDragCancel: () => {
        this.vfx?.clearBenchDragPreview();
      },
    });

    this.combatControls = new CombatControlsUI(this.uiRoot, {
      onSpeedChange: (s) => this.setSpeed(s),
      onTogglePause: () => this.togglePause(),
    });

    this.overheadBars = new OverheadBarsUI(this.worldOverlay, this.sceneManager, this.vfx);
    this.diceTray = new DiceTrayUI(this.uiRoot, this.audio);

    this.callouts = new CalloutsUI(this.worldOverlay, this.sceneManager, this.vfx);

    this.log = new CombatLogUI(this.uiRoot);
    this.dossier = new DossierUI(this.uiRoot);

    this.stagingControls = new StagingControls(
      this.sceneManager,
      this.vfx,
      this.audio,
      () => this.engine,
      (unit, cx, cy) => this.dossier?.show(unit, this.engine, cx, cy),
      () => this.saveCurrentFormation(),
    );

    this.postCombat = new PostCombatModalUI(this.uiRoot, {
      onFightAgain: () => this.reset(),
      onRetrySeed: () => this.retry(),
      onReturnMap: () => this.router.goTo('ACT_MAP'),
      onClaimBossBlessing: () => this.router.goTo('BLESSING_SELECT', { phase: 'post_act' }),
      onNextEndlessWave: () => {
        const run = this.getRunState();
        if (run.endless) {
          run.endless.wave += 1;
          const meta = getEndlessWaveMeta(run.endless.wave, run.seed);
          run.endless.hazardName = meta.hazardName;
          run.endless.hazardDesc = meta.hazardDesc;
          this.currentEncounter = meta.encounterId;
          this.toast.show(
            meta.isBoss
              ? `ENDLESS WAVE ${run.endless.wave} BOSS! Hazard: ${meta.hazardName}`
              : meta.isElite
                ? `ENDLESS WAVE ${run.endless.wave} ELITE!`
                : `ENDLESS WAVE ${run.endless.wave}!`,
          );
          if (run.autoSwapBench && run.bench.some((b) => b.alive)) {
            const opt = optimizePartyForEncounter(run, this.currentEncounter);
            if (opt.swapped) {
              const desc = opt.swaps
                .map((s) => (s.outHeroName ? `${s.inHeroName} ↔ ${s.outHeroName} (${s.reason})` : `${s.inHeroName} deployed`))
                .join(' · ');
              this.toast.show(`⚡ Auto-Matchup Bench: ${desc}`);
            }
          }
          this.reset();
        }
      },
      onEndlessPitStop: () => {
        const run = this.getRunState();
        if (run.endless) {
          run.endless.wave += 1;
          run.endless.pitStopReady = true;
        }
        this.router.goTo('CAMPFIRE', { endlessPit: true });
      },
      onRunSummary: () => this.router.goTo('RUN_SUMMARY', { victory: false }),
      onWaystation: () => this.router.goTo('RECRUITMENT'),
      onMainMenu: () => this.router.goTo('MAIN_MENU'),
      onEquipSpoil: (itemId, heroId, prevEquippedHeroId, attuneIdx, targetSlot) => {
        const run = this.getRunState();
        const res = equipSpoilItemToHero(
          run,
          itemId,
          heroId,
          prevEquippedHeroId,
          attuneIdx,
          targetSlot,
        );
        if (res.ok) {
          this.audio.play('equip');
          const swapNote = res.replacedItemName
            ? ` (replaced ${res.replacedItemName} → Party Pack)`
            : '';
          this.toast.show(`Equipped spoil on ${res.heroName ?? 'hero'}${swapNote}!`);
          this.syncUI(0.016);
        } else {
          this.audio.play('blip');
          this.toast.show(res.warning ?? 'Could not equip item.');
        }
        return res;
      },
    });

    if (enterRun.autoSwapBench && enterRun.bench.some((b) => b.alive)) {
      const opt = optimizePartyForEncounter(enterRun, this.currentEncounter);
      if (opt.swapped) {
        const desc = opt.swaps
          .map((s) => (s.outHeroName ? `${s.inHeroName} ↔ ${s.outHeroName} (${s.reason})` : `${s.inHeroName} deployed`))
          .join(' · ');
        this.toast.show(`⚡ Auto-Matchup Bench: ${desc}`);
      }
    }
    this.reset(this.currentSeed);
    this.changeSubState(id);
  }

  public changeSubState(id: ScreenId): void {
    this.activeSubState = id;
    this.sceneManager.setStagingVisual(id === 'STAGING');

    if (id === 'POST_COMBAT') {
      const res = this.engine.phase === 'victory' ? 'victory' : 'defeat';
      const run = this.getRunState();
      const isBossEnc =
        this.engine.encounterId === 'miniboss' ||
        this.engine.encounterId === 'act2_boss' ||
        this.engine.encounterId === 'act3_boss';
      const endlessWave = run.endless?.wave ?? 1;
      const endlessPitStop = run.mode === 'endless' && res === 'victory' && endlessWave % 3 === 0;

      if (run.mode === 'endless' && res === 'victory') {
        const meta = this.saveManager.loadMeta();
        meta.highestEndlessWave = Math.max(meta.highestEndlessWave ?? 0, endlessWave);
        this.saveManager.saveMeta(meta);
      }

      this.vfx?.setCelebrate(res === 'victory');
      this.audio.playMusic(res === 'victory' ? 'music:victory' : 'music:defeat');
      this.postCombat?.show(
        res,
        this.engine.time,
        this.stats,
        this.lastPostCombatSummary,
        this.engine.difficulty,
        {
          mode: run.mode,
          bossCleared: isBossEnc,
          act: run.act,
          endlessWave,
          endlessPitStop,
          run,
        },
      );
    } else {
      this.vfx?.setCelebrate(false);
      this.postCombat?.hide();
    }
    this.syncUI(0.016);
  }

  public refreshFromRunState(): void {
    if (this.engine.phase !== 'staging') {
      this.syncUI(0);
      return;
    }
    const run = this.getRunState();
    const preserved = new Map<string, Vec2>();
    for (const u of this.engine.units) {
      if (u.team === 'hero') {
        preserved.set(u.heroCharacterId ?? u.id, { ...u.pos });
      }
    }
    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(run, preserved),
      run.difficulty,
      run.blessings,
      {
        act: run.act,
        endlessWave: run.mode === 'endless' ? (run.endless?.wave ?? 1) : 0,
        endlessHazard: run.endless?.hazardName ?? '',
        startingGold: run.gold,
        resourceStance: run.resourceStance,
      },
    );
    this.engine.inspiration = { ...run.inspiration };
    this.stats = new BattleStatsTracker();
    this.stats.seedUnits(this.engine.units);
    this.vfx?.clearAll();
    this.vfx?.syncUnits(this.engine, 0.016);
    this.overheadBars?.clear();
    this.overheadBars?.sync(this.engine);
    this.syncUI(0.016);
  }

  private resolveBenchDropTarget(
    clientX: number,
    clientY: number,
  ): {
    onField: boolean;
    floorPos: Vec2 | null;
    swapHeroUnit: Unit | null;
    swapActiveIdx: number;
  } {
    const dom = this.sceneManager.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    const bottomUiCutoff = window.innerHeight - 92;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top + 48 ||
      clientY > Math.min(rect.bottom, bottomUiCutoff)
    ) {
      return { onField: false, floorPos: null, swapHeroUnit: null, swapActiveIdx: -1 };
    }

    const ndc = this.sceneManager.clientToNdc(clientX, clientY);
    const run = this.getRunState();

    // 1. Direct 3D sprite raycast against battlefield hero units
    let swapHeroUnit: Unit | null = null;
    if (this.vfx) {
      const hitId = this.sceneManager.raycastUnits(ndc, this.vfx.unitGroups);
      if (hitId) {
        swapHeroUnit = this.engine.units.find((u) => u.id === hitId && u.team === 'hero') ?? null;
      }
    }

    // 2. Floor raycast + forgiving 5.5ft proximity snap to nearest active battlefield hero
    const floor = this.sceneManager.raycastFloor(ndc);
    const floorPos = floor
      ? {
          x: Math.max(ARENA_BOUNDS.minX, Math.min(ARENA_BOUNDS.maxX, floor.x)),
          y: Math.max(ARENA_BOUNDS.minY, Math.min(ARENA_BOUNDS.maxY, floor.z)),
        }
      : null;

    if (!swapHeroUnit && floorPos) {
      let bestDist = 5.5;
      for (const u of this.engine.units) {
        if (u.team !== 'hero') continue;
        const d = Math.hypot(u.pos.x - floorPos.x, u.pos.y - floorPos.y);
        if (d < bestDist) {
          bestDist = d;
          swapHeroUnit = u;
        }
      }
    }

    const swapActiveIdx = swapHeroUnit
      ? run.activeParty.findIndex((h) => h.id === (swapHeroUnit!.heroCharacterId ?? swapHeroUnit!.id))
      : -1;

    return {
      onField: Boolean(floorPos || swapHeroUnit),
      floorPos,
      swapHeroUnit,
      swapActiveIdx,
    };
  }

  private handleBenchDragMove(
    hero: HeroCharacter,
    clientX: number,
    clientY: number,
  ): BenchDragFeedback {
    if (this.engine.phase !== 'staging') {
      this.vfx?.clearBenchDragPreview();
      return { status: 'outside', label: '' };
    }

    const run = this.getRunState();
    const target = this.resolveBenchDropTarget(clientX, clientY);
    if (!target.onField || !target.floorPos) {
      this.vfx?.clearBenchDragPreview();
      return { status: 'outside', label: `${hero.name} — Drag onto battlefield` };
    }

    // Hovering over an existing battlefield hero -> GREEN swap!
    if (target.swapHeroUnit && target.swapActiveIdx >= 0) {
      this.vfx?.showBenchDragPreview(
        hero.visualKind,
        target.swapHeroUnit.pos,
        true,
        target.swapHeroUnit,
      );
      return {
        status: 'swap',
        label: `⇄ SWAP ${hero.name} WITH ${target.swapHeroUnit.name}`,
      };
    }

    const livingActiveCount = run.activeParty.filter((h) => h.alive).length;
    const isFull = livingActiveCount >= 4;
    const onHeroSide = target.floorPos.x >= 2;
    const clampedHeroPos: Vec2 = {
      x: Math.max(ARENA_BOUNDS.heroStageMinX, Math.min(ARENA_BOUNDS.heroStageMaxX, target.floorPos.x)),
      y: Math.max(ARENA_BOUNDS.minY, Math.min(ARENA_BOUNDS.maxY, target.floorPos.y)),
    };

    if (isFull) {
      // All 4 active slots are filled -> RED model on empty ground!
      this.vfx?.showBenchDragPreview(hero.visualKind, target.floorPos, false, null);
      return {
        status: 'full',
        label: `4/4 SLOTS FULL — Drop onto a hero to swap`,
      };
    }

    if (!onHeroSide) {
      this.vfx?.showBenchDragPreview(hero.visualKind, target.floorPos, false, null);
      return {
        status: 'full',
        label: `Drop on the right half (Hero side) to deploy`,
      };
    }

    this.vfx?.showBenchDragPreview(hero.visualKind, clampedHeroPos, true, null);
    return {
      status: 'deploy',
      label: `+ DEPLOY ${hero.name} TO FIELD`,
    };
  }

  private handleBenchDragEnd(
    benchIdx: number,
    hero: HeroCharacter,
    clientX: number,
    clientY: number,
  ): void {
    this.vfx?.clearBenchDragPreview();
    if (this.engine.phase !== 'staging') return;

    const run = this.getRunState();
    const target = this.resolveBenchDropTarget(clientX, clientY);
    if (!target.onField || !target.floorPos) return;

    // Dropped onto an existing battlefield hero -> Swap Bench <-> Battlefield!
    if (target.swapHeroUnit && target.swapActiveIdx >= 0) {
      this.handleBenchSwap(target.swapActiveIdx, benchIdx);
      return;
    }

    const livingActiveCount = run.activeParty.filter((h) => h.alive).length;
    if (livingActiveCount >= 4) {
      this.audio.play('blip');
      this.toast.show('All 4 party slots are full — drop directly onto a hero on the field to swap.');
      return;
    }

    if (target.floorPos.x < 2) {
      this.audio.play('blip');
      this.toast.show('Drop onto the right half of the battlefield to deploy.');
      return;
    }

    const deployPos: Vec2 = {
      x: Math.max(ARENA_BOUNDS.heroStageMinX, Math.min(ARENA_BOUNDS.heroStageMaxX, target.floorPos.x)),
      y: Math.max(ARENA_BOUNDS.minY, Math.min(ARENA_BOUNDS.maxY, target.floorPos.y)),
    };
    this.handleBenchDeploy(benchIdx, hero, deployPos);
  }

  private handleBenchDeploy(benchIdx: number, hero: HeroCharacter, pos: Vec2): void {
    if (this.engine.phase !== 'staging') return;
    const run = this.getRunState();

    const preserved = new Map<string, Vec2>();
    for (const u of this.engine.units) {
      if (u.team === 'hero') {
        preserved.set(u.heroCharacterId ?? u.id, { ...u.pos });
      }
    }

    // If activeParty has a fallen hero holding a slot, swap them onto the bench so living hero takes the field
    const deadActiveIdx = run.activeParty.findIndex((h) => !h.alive);
    if (run.activeParty.length >= 4 && deadActiveIdx >= 0) {
      swapActiveBench(run, deadActiveIdx, benchIdx);
    } else {
      const deployed = deployFromBench(run, benchIdx);
      if (!deployed) return;
    }

    preserved.set(hero.id, pos);
    this.audio.play('equip');
    this.toast.show(`Deployed ${hero.name} onto the battlefield!`);

    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(run, preserved),
      run.difficulty,
      run.blessings,
      {
        act: run.act,
        endlessWave: run.mode === 'endless' ? (run.endless?.wave ?? 1) : 0,
        endlessHazard: run.endless?.hazardName ?? '',
        startingGold: run.gold,
        resourceStance: run.resourceStance,
      },
    );
    this.engine.inspiration = { ...run.inspiration };
    this.saveCurrentFormation();
    this.stats = new BattleStatsTracker();
    this.stats.seedUnits(this.engine.units);
    this.vfx?.clearAll();
    this.vfx?.syncUnits(this.engine, 0.016);
    this.syncUI(0.016);
  }

  private handleBenchSwap(activeIdx: number, benchIdx: number): void {
    if (this.engine.phase !== 'staging') return;
    const run = this.getRunState();
    const prevActive = run.activeParty[activeIdx];
    const ok = swapActiveBench(run, activeIdx, benchIdx);
    if (!ok) return;
    const nextActive = run.activeParty[activeIdx];
    const oldUnit = this.engine.units.find(
      (u) => u.team === 'hero' && (u.heroCharacterId ?? u.id) === prevActive?.id,
    );
    this.audio.play('equip');
    this.toast.show(`Swapped ${nextActive.name} in for ${prevActive.name}!`);

    const preserved = new Map<string, Vec2>();
    for (const u of this.engine.units) {
      if (u.team === 'hero') {
        preserved.set(u.heroCharacterId ?? u.id, { ...u.pos });
      }
    }
    if (nextActive && oldUnit) {
      preserved.set(nextActive.id, { ...oldUnit.pos });
    }
    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(run, preserved),
      run.difficulty,
      run.blessings,
      {
        act: run.act,
        endlessWave: run.mode === 'endless' ? (run.endless?.wave ?? 1) : 0,
        endlessHazard: run.endless?.hazardName ?? '',
        startingGold: run.gold,
        resourceStance: run.resourceStance,
      },
    );
    this.engine.inspiration = { ...run.inspiration };
    this.saveCurrentFormation();
    this.stats = new BattleStatsTracker();
    this.stats.seedUnits(this.engine.units);
    this.vfx?.clearAll();
    this.vfx?.syncUnits(this.engine, 0.016);
    this.syncUI(0.016);
  }

  private runAutoMatchup(silentIfNoSwap = false): void {
    if (this.engine.phase !== 'staging') return;
    const run = this.getRunState();
    const res = optimizePartyForEncounter(run, this.currentEncounter);
    if (!res.swapped) {
      if (!silentIfNoSwap) {
        this.audio.play('blip');
        this.toast.show('Active party already has the strongest matchup for this encounter!');
      }
      return;
    }

    const desc = res.swaps
      .map((s) => (s.outHeroName ? `${s.inHeroName} ↔ ${s.outHeroName} (${s.reason})` : `${s.inHeroName} deployed`))
      .join(' · ');
    this.audio.play('equip');
    this.toast.show(`⚡ Auto-Matchup: ${desc}`);

    const preserved = new Map<string, Vec2>();
    for (const u of this.engine.units) {
      if (u.team === 'hero') {
        preserved.set(u.heroCharacterId ?? u.id, { ...u.pos });
      }
    }
    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(run, preserved),
      run.difficulty,
      run.blessings,
      {
        act: run.act,
        endlessWave: run.mode === 'endless' ? (run.endless?.wave ?? 1) : 0,
        endlessHazard: run.endless?.hazardName ?? '',
        startingGold: run.gold,
        resourceStance: run.resourceStance,
      },
    );
    this.engine.inspiration = { ...run.inspiration };
    this.saveCurrentFormation();
    this.stats = new BattleStatsTracker();
    this.stats.seedUnits(this.engine.units);
    this.vfx?.clearAll();
    this.vfx?.syncUnits(this.engine, 0.016);
    this.syncUI(0.016);
  }

  private closeConsumablePicker(): void {
    this.consumablePickerEl?.remove();
    this.consumablePickerEl = null;
  }

  private openConsumablePicker(beltIdx: number): void {
    if (this.engine.phase !== 'staging') return;
    const run = this.getRunState();
    const item = run.consumableBelt[beltIdx];
    if (!item) {
      this.toast.show('That belt slot is empty.');
      return;
    }
    this.closeConsumablePicker();

    const modal = document.createElement('div');
    modal.className = 'retro-panel';
    modal.style.cssText =
      'position:fixed; top:48px; left:50%; transform:translateX(-50%); z-index:260; padding:10px 14px; min-width:250px; pointer-events:auto;';
    modal.innerHTML = `<div class="title-font" style="font-size:17px; color:var(--ink); margin-bottom:4px;">Use ${item.name}</div><div style="font-size:13px; color:var(--ink-muted); margin-bottom:8px;">${item.summary}</div>`;

    const list = document.createElement('div');
    list.style.cssText = 'display:flex; flex-direction:column; gap:4px;';
    for (const hero of [...run.activeParty, ...run.bench]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'retro-btn';
      btn.disabled = !hero.alive;
      btn.textContent = hero.alive
        ? `${hero.name} (${hero.currentHp}/${hero.maxHp} HP)`
        : `${hero.name} (Fallen)`;
      btn.addEventListener('click', () => {
        const res = useConsumable(run, beltIdx, hero.id, this.engine.rng);
        this.closeConsumablePicker();
        this.audio.play(res.ok ? 'heal' : 'blip');
        this.toast.show(res.message);
        this.refreshFromRunState();
      });
      list.appendChild(btn);
    }

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'retro-btn';
    cancel.style.marginTop = '6px';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => this.closeConsumablePicker());

    modal.append(list, cancel);
    this.uiRoot.appendChild(modal);
    this.consumablePickerEl = modal;
  }

  public applyFormation(fid: FormationId): void {
    if (this.engine.phase !== 'staging') return;
    const def = FORMATIONS[fid];
    const heroes = this.engine.units.filter((u) => u.team === 'hero');
    const fallbackPool = Object.values(def.positions);
    const used = new Set<string>();
    heroes.forEach((hero, idx) => {
      const preferred = def.positions[hero.visualKind];
      const prefKey = preferred ? `${preferred.x},${preferred.y}` : '';
      let pt = preferred && !used.has(prefKey) ? preferred : undefined;
      if (!pt) {
        pt =
          fallbackPool.find((p) => !used.has(`${p.x},${p.y}`)) ?? {
            x: 16 + idx * 8,
            y: idx % 2 === 0 ? -8 : 8,
          };
      }
      used.add(`${pt.x},${pt.y}`);
      this.engine.setHeroPosition(hero.id, pt.x, pt.y);
    });
    this.saveCurrentFormation();
    this.audio.play('blip');
    this.vfx?.syncUnits(this.engine, 0.016);
  }

  public setEncounter(id: EncounterId): void {
    this.currentEncounter = id;
    const run = this.getRunState();
    if (run.autoSwapBench && run.bench.some((b) => b.alive)) {
      const opt = optimizePartyForEncounter(run, this.currentEncounter);
      if (opt.swapped) {
        const desc = opt.swaps
          .map((s) => (s.outHeroName ? `${s.inHeroName} ↔ ${s.outHeroName} (${s.reason})` : `${s.inHeroName} deployed`))
          .join(' · ');
        this.toast.show(`⚡ Auto-Matchup Bench: ${desc}`);
      }
    }
    this.reset();
  }

  public reset(newSeed?: number): void {
    this.closeConsumablePicker();
    this.lastPostCombatSummary = null;
    this.currentSeed = newSeed ?? Math.floor(10000 + Math.random() * 89999);
    const run = this.getRunState();
    const endlessWave = run.mode === 'endless' ? (run.endless?.wave ?? 1) : 0;
    this.sceneManager.setArenaTheme(
      pickArenaThemeForEncounter(this.currentEncounter, run.act, endlessWave),
    );
    this.engine = new CombatEngine(
      this.currentEncounter,
      this.currentSeed,
      this.buildCustomHeroUnits(run),
      run.difficulty,
      run.blessings,
      {
        act: run.act,
        endlessWave,
        endlessHazard: run.endless?.hazardName ?? '',
        startingGold: run.gold,
        resourceStance: run.resourceStance,
      },
    );
    this.engine.inspiration = { ...run.inspiration };
    this.stats = new BattleStatsTracker();
    this.stats.seedUnits(this.engine.units);

    this.paused = false;
    this.armedInspiration = false;
    this.inspireHighlightIds.clear();
    this.freezeTimer = 0;
    this.acc = 0;
    this.postCombatTimer = null;
    this.speed = this.getSettings().gameplay.defaultSpeed || 1;

    this.vfx?.clearAll();
    this.overheadBars?.clear();
    this.callouts?.clearAll();
    this.diceTray?.clear();
    this.log?.clear();
    this.postCombat?.hide();
    this.sceneManager.setStagingVisual(true);
    this.vfx?.syncUnits(this.engine, 0.016);
    this.overheadBars?.sync(this.engine);
    this.audio.playMusic(this.getEncounterMusic());

    if (this.router.machine.current !== 'STAGING') {
      this.router.goTo('STAGING');
    } else {
      this.changeSubState('STAGING');
    }
  }

  private getEncounterMusic(): 'music:boss' | 'music:elite' | 'music:combat' {
    if (
      this.currentEncounter === 'miniboss' ||
      this.currentEncounter === 'act2_boss' ||
      this.currentEncounter === 'act3_boss'
    ) {
      return 'music:boss';
    }
    if (
      this.currentEncounter === 'elite_pack' ||
      this.currentEncounter === 'act2_elite' ||
      this.currentEncounter === 'act3_elite'
    ) {
      return 'music:elite';
    }
    return 'music:combat';
  }

  public retry(): void {
    this.reset(this.currentSeed);
  }

  public startCombat(): void {
    if (this.engine.phase !== 'staging') return;
    this.saveCurrentFormation();
    this.closeConsumablePicker();
    this.paused = false;
    this.acc = 0;
    this.postCombatTimer = null;
    this.vfx?.clearBenchDragPreview();
    this.vfx?.showStagingRings(null);
    this.vfx?.showIntentTether(null, null);
    this.sceneManager.setStagingVisual(false);
    this.audio.playMusic(this.getEncounterMusic());
    this.engine.startCombat();
    this.processSimEvents();
    this.router.goTo('COMBAT');
  }

  public setSpeed(s: number): void {
    this.speed = s;
    const settings = this.getSettings();
    if (settings.gameplay.defaultSpeed !== s) {
      settings.gameplay.defaultSpeed = s;
      this.saveManager.saveSettings(settings);
      this.toast.show(`🔒 Battle speed locked at ${s}x.`);
    }
    this.syncUI(0);
  }

  public togglePause(): void {
    if (this.engine.phase !== 'combat') return;
    this.paused = !this.paused;
    this.syncUI(0);
  }

  public triggerInspiration(unitId?: string): boolean {
    const ok = this.engine.useInspiration(unitId);
    if (!ok) return false;

    this.freezeTimer = 0.4;
    this.paused = false;
    this.armedInspiration = false;
    this.inspireHighlightIds.clear();
    this.callouts?.setInspireTargets(this.inspireHighlightIds);
    this.callouts?.triggerGoldFlash(true);
    this.callouts?.showBanner('DM INSPIRATION! REROLL');
    this.audio.play('nat20');
    this.processSimEvents();
    this.syncUI(0);
    return true;
  }

  private processSimEvents(): boolean {
    let shouldAutoPause = false;
    const events = this.engine.drainEvents();
    const settings = this.getSettings();
    const initHeroes: Array<{ name: string; total: number; roll: number }> = [];

    for (const ev of events) {
      this.vfx?.handleEvent(ev);
      this.callouts?.handleEvent(ev);
      this.log?.handleEvent(ev);
      this.stats.ingest(ev);

      this.handleEventSideEffects(ev, settings, initHeroes);

      if (ev.type === 'CAST_WINDUP_START' && ev.team === 'hero') {
        if (this.armedInspiration || settings.gameplay.autoPause.heroWindup) {
          this.armedInspiration = false;
          this.inspireHighlightIds.add(ev.unitId);
          shouldAutoPause = true;
        }
      } else if (ev.type === 'UNIT_DOWNED' && ev.team === 'hero' && settings.gameplay.autoPause.heroDowned) {
        shouldAutoPause = true;
      } else if (ev.type === 'PHASE_CHANGE' && settings.gameplay.autoPause.bossPhase2) {
        shouldAutoPause = true;
      } else if (ev.type === 'ATTACK_ROLLED' && ev.result === 'nat1' && settings.gameplay.autoPause.nat1) {
        const attacker = this.engine.units.find((u) => u.id === ev.attackerId);
        if (attacker?.team === 'hero') shouldAutoPause = true;
      }
    }

    if (initHeroes.length > 0) {
      const topRoll = Math.max(...initHeroes.map((h) => h.roll));
      const summary = initHeroes.map((h) => `${h.name.split(' ').pop()} ${h.total}`).join(' · ');
      this.diceTray?.enqueue({
        title: 'INITIATIVE',
        sub: summary,
        roll: topRoll,
        highlight: 'gold',
      });
    }

    if (shouldAutoPause) {
      this.callouts?.setInspireTargets(this.inspireHighlightIds);
    }

    return shouldAutoPause;
  }

  private handleEventSideEffects(
    ev: SimEvent,
    settings: Settings,
    initHeroes: Array<{ name: string; total: number; roll: number }>,
  ): void {
    const shakeOk = settings.display.screenShake;

    switch (ev.type) {
      case 'INITIATIVE_ROLLED': {
        const u = this.engine.units.find((x) => x.id === ev.unitId);
        if (u?.team === 'hero') {
          initHeroes.push({ name: ev.unitName, total: ev.total, roll: ev.roll });
        }
        break;
      }
      case 'ATTACK_ROLLED': {
        if (ev.result === 'crit') {
          this.audio.play('nat20');
          this.sceneManager.shake(0.6, shakeOk);
        } else if (ev.result === 'nat1') {
          this.audio.play('nat1');
        } else if (ev.result === 'hit') {
          this.audio.play('sword');
        } else {
          this.audio.play('miss');
        }
        break;
      }
      case 'SPELL_CAST': {
        this.audio.play('spell');
        if (ev.abilityId === 'fireball') {
          this.sceneManager.shake(0.5, shakeOk);
        }
        break;
      }
      case 'HEALED':
        this.audio.play('heal');
        break;
      case 'CONCENTRATION_BROKEN':
        this.audio.play('shatter');
        break;
      case 'TELEGRAPH_START':
        break;
      case 'TELEGRAPH_RESOLVE':
        this.audio.play('boss');
        this.sceneManager.shake(0.8, shakeOk);
        break;
      case 'DAMAGE_DEALT': {
        if (settings.display.damageFlash) {
          const tgt = this.engine.units.find((u) => u.id === ev.targetId);
          if (tgt?.team === 'hero' && ev.amount >= tgt.maxHp * 0.15) {
            this.callouts?.triggerDamageFlash();
          }
        }
        break;
      }
      case 'DEATH_SAVE_ROLLED': {
        const u = this.engine.units.find((x) => x.id === ev.unitId);
        if (u?.team === 'hero') {
          this.diceTray?.enqueue({
            title: `DEATH SAVE · ${ev.unitName}`,
            sub: `${ev.outcome.toUpperCase()} (${ev.successes}S/${ev.failures}F)`,
            roll: ev.roll,
            highlight:
              ev.outcome === 'nat20' || ev.outcome === 'success' ? 'gold' : 'crimson',
          });
        }
        break;
      }
      case 'SAVE_ROLLED': {
        const u = this.engine.units.find((x) => x.id === ev.unitId);
        if (u?.isBoss) {
          this.diceTray?.enqueue({
            title: `BOSS ${ev.ability.toUpperCase()} SAVE`,
            sub: `${ev.total} vs DC ${ev.dc} (${ev.success ? 'SAVED' : 'FAIL'})`,
            roll: ev.roll,
            highlight: ev.success ? 'gold' : 'crimson',
          });
        }
        break;
      }
      case 'INSPIRATION_REROLL': {
        this.diceTray?.enqueue({
          title: 'DM INSPIRATION',
          sub: `${ev.unitName} → ${ev.newName}`,
          roll: ev.roll,
          highlight: 'gold',
        });
        break;
      }
      case 'COMBAT_END': {
        this.recordBestiaryProgress();
        const run = this.getRunState();
        run.inspiration.cur = this.engine.inspiration.cur;
        this.lastPostCombatSummary = applyPostCombatSync(
          run,
          this.engine.units,
          this.engine.phase === 'victory',
          this.engine.rng,
          this.engine.encounterId,
          this.engine.combatBonusGold,
        );
        if (this.lastPostCombatSummary.bossFullHealed) {
          this.toast.show('✨ Boss Defeated! Party & Bench restored to 100% HP!');
        }
        if (this.lastPostCombatSummary.silvanusForaged) {
          const sf = this.lastPostCombatSummary.silvanusForaged;
          this.toast.show(`🌿 Silvanus foraged ${sf.itemName} → ${sf.destination}!`);
        }
        this.postCombatTimer = 1.2;
        break;
      }
    }
  }

  private recordBestiaryProgress(): void {
    const meta = this.saveManager.loadMeta();
    for (const u of this.engine.units) {
      if (u.team !== 'enemy') continue;
      // enemy id format: enemy_${idx}_${templateId}
      const parts = u.id.split('_');
      const tplId = parts.slice(2).join('_');
      if (!tplId) continue;
      const cur = meta.bestiary[tplId] ?? { seen: false, kills: 0, name: u.name };
      cur.seen = true;
      if (u.state === 'dead') cur.kills += 1;
      meta.bestiary[tplId] = cur;
    }
    this.saveManager.saveMeta(meta);
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.activeSubState === 'STAGING') {
        this.startCombat();
      } else if (this.activeSubState === 'COMBAT') {
        this.togglePause();
      }
      return true;
    }

    const k = e.key.toLowerCase();
    if (k === 'l') {
      this.log?.toggle();
      return true;
    }

    if (this.activeSubState === 'COMBAT') {
      if (k === 'q') {
        const prev = this.speed === 2 ? 1 : 0.5;
        this.setSpeed(prev);
        return true;
      }
      if (k === 'e') {
        const next = this.speed === 0.5 ? 1 : 2;
        this.setSpeed(next);
        return true;
      }
    }

    return false;
  }

  public update(realDt: number): void {
    const settings = this.getSettings();
    if (this.callouts) {
      this.callouts.showFloatingNumbers = settings.gameplay.floatingNumbers;
    }
    if (this.log) {
      this.log.exactRolls = settings.gameplay.exactRolls;
    }

    const overlayOpen = this.router.machine.topOverlay !== null;

    let hadEvents = false;
    if (!overlayOpen) {
      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - realDt);
        if (this.freezeTimer <= 0) {
          this.callouts?.triggerGoldFlash(false);
          hadEvents = true;
        }
      } else if (this.engine.phase === 'combat' && !this.paused) {
        this.acc += realDt * this.speed;
        while (this.acc >= this.FIXED_DT) {
          this.engine.step(this.FIXED_DT);
          this.acc -= this.FIXED_DT;
          const autoPaused = this.processSimEvents();
          hadEvents = true;
          if (autoPaused) {
            this.paused = true;
            this.acc = 0;
            break;
          }
          if (this.engine.phase !== 'combat') break;
        }
      }
    }

    if (this.postCombatTimer !== null && !overlayOpen) {
      this.postCombatTimer -= realDt;
      if (this.postCombatTimer <= 0) {
        this.postCombatTimer = null;
        this.router.goTo('POST_COMBAT');
      }
    }

    this.vfx?.syncUnits(this.engine, realDt);
    this.overheadBars?.sync(this.engine);
    this.callouts?.update(realDt, this.paused || overlayOpen);
    this.diceTray?.update(realDt);

    this.hudAcc += realDt;
    if (hadEvents || this.hudAcc >= 0.1) {
      this.hudAcc = 0;
      this.syncUI(realDt);
    }
  }

  private syncUI(_dt: number): void {
    const settings = this.getSettings();
    const showHint = !settings.gameplay.seenHints.includes('staging');
    const run = this.getRunState();

    this.topBar?.sync(this.engine, run);
    this.stagingBar?.sync(
      this.activeSubState === 'STAGING',
      this.engine.encounterId,
      showHint,
      run.mode === 'endless' ? 'run' : run.mode,
      run.act,
      run.resourceStance,
    );
    this.benchDrawer?.setVisible(this.activeSubState === 'STAGING');
    this.benchDrawer?.sync(run);
    this.combatControls?.sync(
      this.activeSubState === 'COMBAT',
      this.speed,
      this.paused,
    );
    this.stagingControls?.sync(this.engine);
  }

  public exit(): void {
    this.closeConsumablePicker();
    this.postCombatTimer = null;
    this.vfx?.clearAll();
    this.vfx = null;
    this.stagingControls?.dispose();
    this.stagingControls = null;
    this.topBar?.dispose();
    this.topBar = null;
    this.stagingBar?.dispose();
    this.stagingBar = null;
    this.benchDrawer?.dispose();
    this.benchDrawer = null;
    this.combatControls?.dispose();
    this.combatControls = null;
    this.overheadBars?.dispose();
    this.overheadBars = null;
    this.diceTray?.dispose();
    this.diceTray = null;
    this.callouts?.dispose();
    this.callouts = null;
    this.log?.dispose();
    this.log = null;
    this.dossier?.dispose();
    this.dossier = null;
    this.postCombat?.dispose();
    this.postCombat = null;
  }
}
