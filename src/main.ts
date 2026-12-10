import './style.css';
import { GAME_TITLE } from './app/config.ts';
import { installGlobalHotkeys } from './app/hotkeys.ts';
import { Router } from './app/router.ts';
import { SaveManager, type Settings } from './app/saveManager.ts';
import { AppStateMachine } from './app/stateMachine.ts';
import { WebAudioManager } from './audio/audioManager.ts';
import { SceneManager } from './render/sceneManager.ts';
import { ActMapScreen } from './screens/actMapScreen.ts';
import { BlessingScreen } from './screens/blessingScreen.ts';
import { CampfireScreen } from './screens/campfireScreen.ts';
import { CombatScreen } from './screens/combatScreen.ts';
import { EventScreen } from './screens/eventScreen.ts';
import { MainMenuScreen } from './screens/mainMenuScreen.ts';
import { PauseModalOverlay } from './screens/pauseModal.ts';
import { PlaceholderScreen } from './screens/placeholderScreen.ts';
import { RecruitmentScreen } from './screens/recruitmentScreen.ts';
import { RosterDrawerOverlay } from './screens/rosterDrawerOverlay.ts';
import { RunSummaryScreen } from './screens/runSummaryScreen.ts';
import { SettingsModalOverlay } from './screens/settingsModal.ts';
import { TavernDraftScreen } from './screens/tavernDraftScreen.ts';
import {
  createDefaultSandboxHeroes,
  createStarterLevel3Party,
  setCustomClassNames,
} from './sim/characterGen.ts';
import type { CombatEngine } from './sim/combatEngine.ts';
import { SeededRng } from './sim/dice.ts';
import type { DifficultyId } from './sim/difficulty.ts';
import {
  createEndlessRun,
  createRunFromDraft,
  createTutorialRun,
  getEndlessWaveMeta,
  type RunState,
} from './sim/economy.ts';
import type { EncounterId } from './sim/types.ts';
import { installPaperThemeObserver } from './ui/paperTheme.ts';
import { ToastUI } from './ui/toast.ts';
import { TooltipUI } from './ui/tooltips.ts';
import { TutorialGuideUI } from './ui/tutorialGuide.ts';

document.title = GAME_TITLE;

const appEl = document.getElementById('app')!;
const worldOverlay = document.getElementById('ui-world')!;
const uiRoot = document.getElementById('ui')!;
installPaperThemeObserver(uiRoot);

const saveManager = new SaveManager();
let settings = saveManager.loadSettings();
setCustomClassNames(saveManager.loadMeta().customClassNames);

const audio = new WebAudioManager();
const sceneManager = new SceneManager(appEl);
const toast = new ToastUI(uiRoot);
new TooltipUI(uiRoot);
const tutorialGuide = new TutorialGuideUI(uiRoot);

const machine = new AppStateMachine('MAIN_MENU');
const router = new Router(machine);

let runState: RunState = createRunFromDraft(
  1337,
  createDefaultSandboxHeroes(),
  new SeededRng(1337),
  'sandbox',
  settings.gameplay.difficulty,
);
const getRunState = () => runState;
const setRunState = (next: RunState) => {
  runState = next;
};

let combatScreenRef: CombatScreen | null = null;
let mainMenuScreenRef: MainMenuScreen | null = null;
let tavernDraftScreenRef: TavernDraftScreen | null = null;
let recruitmentScreenRef: RecruitmentScreen | null = null;

function applySettings(next: Settings): void {
  const diffChanged = runState.difficulty !== next.gameplay.difficulty;
  settings = next;
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--ui-scale', `${next.display.uiScale}`);
  rootStyle.setProperty('--ui-ink', '#000000');
  rootStyle.setProperty('--ink', '#000000');
  rootStyle.setProperty('--ink-muted', '#000000');
  rootStyle.setProperty('--charcoal', '#000000');
  rootStyle.setProperty('--charcoal-deep', '#000000');
  rootStyle.setProperty('--charcoal-soft', '#000000');
  audio.setVolume('master', next.audio.master);
  audio.setVolume('sfx', next.audio.sfx);
  audio.setVolume('music', next.audio.music);
  audio.setVolume('ambient', next.audio.ambient);
  audio.setMuted(next.audio.muted);

  if (diffChanged) {
    runState.difficulty = next.gameplay.difficulty;
    if (machine.current === 'MAIN_MENU') {
      mainMenuScreenRef?.syncDifficultySeals();
    } else if (machine.current === 'TAVERN_DRAFT') {
      tavernDraftScreenRef?.syncDifficulty(next.gameplay.difficulty);
    } else if (machine.current === 'STAGING') {
      combatScreenRef?.refreshFromRunState();
    } else if (machine.current === 'RECRUITMENT') {
      recruitmentScreenRef?.render();
    }
  }
}

function selectDifficulty(d: DifficultyId): void {
  const next: Settings = {
    ...settings,
    gameplay: {
      ...settings.gameplay,
      difficulty: d,
    },
  };
  applySettings(next);
  saveManager.saveSettings(next);
}

applySettings(settings);

// Unlock Web Audio lazily on first user gesture
const unlockOnce = () => {
  audio.unlock();
};
window.addEventListener('pointerdown', unlockOnce, { once: true });
window.addEventListener('keydown', unlockOnce, { once: true });

function startNewAdventure(): void {
  const seed = Math.floor(10000 + Math.random() * 89999);
  const rng = new SeededRng(seed);
  const starterParty = createStarterLevel3Party(rng);
  setRunState(createRunFromDraft(seed, starterParty, rng, 'run', settings.gameplay.difficulty));
  toast.show('Level 3 Starter Party assembled! Claim your Starting Godly Boon.');
  router.goTo('BLESSING_SELECT', { phase: 'start' });
}

function startTutorial(): void {
  const seed = 77701;
  const rng = new SeededRng(seed);
  const starterParty = createStarterLevel3Party(rng);
  setRunState(createTutorialRun(seed, starterParty, rng));
  toast.show('Guided Tutorial started! Follow the highlighted tips on each screen.');
  router.goTo('BLESSING_SELECT', { phase: 'start' });
}

function startFreshEndless(): void {
  const seed = Math.floor(10000 + Math.random() * 89999);
  const rng = new SeededRng(seed);
  const endlessRun = createEndlessRun(seed, rng, settings.gameplay.difficulty);
  setRunState(endlessRun);
  const meta = getEndlessWaveMeta(1, seed);
  toast.show('Fresh Level 12 Party drafted for Endless Wave Simulator!');
  router.goTo('STAGING', { encounterId: meta.encounterId, endless: true });
}

function continueRunIntoEndless(): void {
  const cur = getRunState();
  const rng = new SeededRng(cur.seed + 777);
  const endlessRun = createEndlessRun(cur.seed + 777, rng, settings.gameplay.difficulty, cur);
  setRunState(endlessRun);
  const meta = getEndlessWaveMeta(1, endlessRun.seed);
  toast.show('Your Level 12 champions enter the Endless Wave Simulator!');
  router.goTo('STAGING', { encounterId: meta.encounterId, endless: true });
}

const mainMenuScreen = new MainMenuScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  saveManager,
  () => settings,
  applySettings,
  selectDifficulty,
  startNewAdventure,
  startFreshEndless,
  startTutorial,
);
mainMenuScreenRef = mainMenuScreen;

const tavernDraftScreen = new TavernDraftScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  setRunState,
  () => settings,
  selectDifficulty,
);
tavernDraftScreenRef = tavernDraftScreen;

const blessingScreen = new BlessingScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  getRunState,
);

const actMapScreen = new ActMapScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  getRunState,
);

const eventScreen = new EventScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  getRunState,
);

const campfireScreen = new CampfireScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  getRunState,
  () => settings,
  (next) => {
    applySettings(next);
    saveManager.saveSettings(next);
  },
);

const runSummaryScreen = new RunSummaryScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  getRunState,
  saveManager,
  continueRunIntoEndless,
  startNewAdventure,
);

const recruitmentScreen = new RecruitmentScreen(
  uiRoot,
  router,
  sceneManager,
  audio,
  toast,
  getRunState,
);
recruitmentScreenRef = recruitmentScreen;

const combatScreen = new CombatScreen(
  uiRoot,
  worldOverlay,
  router,
  sceneManager,
  audio,
  saveManager,
  toast,
  () => settings,
  getRunState,
  setRunState,
);
combatScreenRef = combatScreen;

const rosterDrawerOverlay = new RosterDrawerOverlay(
  uiRoot,
  router,
  audio,
  toast,
  getRunState,
  () => combatScreen.refreshFromRunState(),
);

const placeholderScreen = new PlaceholderScreen(
  uiRoot,
  router,
  sceneManager,
  saveManager,
);

const pauseOverlay = new PauseModalOverlay(uiRoot, router, {
  onRetryBattle: () => combatScreen.retry(),
  onReturnTitle: () => router.goTo('MAIN_MENU'),
});

const settingsOverlay = new SettingsModalOverlay(
  uiRoot,
  router,
  saveManager,
  audio,
  toast,
  () => settings,
  applySettings,
);

router.registerScreen(['MAIN_MENU'], mainMenuScreen);
router.registerScreen(['TAVERN_DRAFT'], tavernDraftScreen);
router.registerScreen(['BLESSING_SELECT'], blessingScreen);
router.registerScreen(['ACT_MAP'], actMapScreen);
router.registerScreen(['EVENT'], eventScreen);
router.registerScreen(['CAMPFIRE'], campfireScreen);
router.registerScreen(['RUN_SUMMARY'], runSummaryScreen);
router.registerScreen(['RECRUITMENT'], recruitmentScreen);
router.registerScreen(['STAGING', 'COMBAT', 'POST_COMBAT'], combatScreen);
router.registerScreen(['RELIC_DRAFT', 'GUILD_HUB', 'BESTIARY'], placeholderScreen);

router.registerOverlay('ROSTER_DRAWER', rosterDrawerOverlay);
router.registerOverlay('PAUSE_MODAL', pauseOverlay);
router.registerOverlay('SETTINGS_MODAL', settingsOverlay);

installGlobalHotkeys(router, toast);
router.start();

let lastTs = performance.now();
let lastTutSig = '';
function frame(ts: number): void {
  const realDt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;

  router.update(realDt);
  const tutActive = Boolean(runState.isTutorial) && machine.current !== 'MAIN_MENU';
  const tutSig = `${tutActive ? 1 : 0}|${machine.current}|${machine.topOverlay ?? ''}`;
  if (tutSig !== lastTutSig) {
    lastTutSig = tutSig;
    tutorialGuide.sync(tutActive, machine.current, machine.topOverlay);
  }
  sceneManager.update(realDt);
  sceneManager.render();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

declare global {
  interface Window {
    __game: {
      readonly router: Router;
      readonly engine: CombatEngine;
      readonly settings: Settings;
      readonly runState: RunState;
      musicState: () => ReturnType<WebAudioManager['getMusicState']>;
      start: () => void;
      reset: (seed?: number) => void;
      setEncounter: (id: EncounterId) => void;
      setDifficulty: (d: DifficultyId) => void;
      inspire: (unitId?: string) => boolean;
      setSpeed: (s: number) => void;
    };
  }
}

window.__game = {
  router,
  get engine() {
    return combatScreen.getEngine();
  },
  get settings() {
    return settings;
  },
  get runState() {
    return runState;
  },
  musicState: () => audio.getMusicState(),
  start: () => combatScreen.startCombat(),
  reset: (seed?: number) => combatScreen.reset(seed),
  setEncounter: (id: EncounterId) => combatScreen.setEncounter(id),
  setDifficulty: (d: DifficultyId) => selectDifficulty(d),
  inspire: (unitId?: string) => combatScreen.triggerInspiration(unitId),
  setSpeed: (s: number) => combatScreen.setSpeed(s),
};
