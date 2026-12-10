import { BACKGROUND_LIST, type BackgroundId } from '../data/backgrounds.ts';
import {
  BLESSING_LIST,
  BLESSINGS,
  PATRON_PROFILES,
  getStaticActBoons,
  pickBlessingChoices,
  type BlessingDef,
} from '../data/blessings.ts';
import { RACE_LIST, RACES, type RaceId } from '../data/races.ts';
import { CLASS_SPELL_LISTS, SPELLS } from '../data/spells.ts';
import { TRAITS } from '../data/traits.ts';
import type { Router, Screen } from '../app/router.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { applyPaperSurface } from '../ui/paperTheme.ts';
import {
  ALL_CLASS_IDS,
  CAMP_FEAT_POOL,
  CLASS_FIGHTING_STYLES,
  CLASS_SPECS,
  CLASS_SUBCLASSES,
  POINT_BUY_BUDGET,
  POINT_BUY_COSTS,
  SUBCLASS_DESCRIPTIONS,
  computeEffectiveSheet,
  computePointBuySpent,
  createCustomAvatarHero,
  getClassStatPriority,
  swapStarterSubclass,
  type AnyClassId,
  type CustomAvatarSpec,
} from '../sim/characterGen.ts';
import { SeededRng } from '../sim/dice.ts';
import {
  advanceToNextAct,
  grantBlessing,
  installMortalAvatar,
  swapStartingBoon,
  type RunState,
} from '../sim/economy.ts';
import { mod } from '../sim/rules5e.ts';
import type { AbilityScore, AiBias, LawAxis, MoralAxis, TraitId } from '../sim/types.ts';
import type { ToastUI } from '../ui/toast.ts';
import { TopBarUI } from '../ui/topBar.ts';

function fmtMod(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

const STAT_KEYS: AbilityScore[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const STAT_LABELS: Record<AbilityScore, string> = {
  str: 'STR',
  dex: 'DEX',
  con: 'CON',
  int: 'INT',
  wis: 'WIS',
  cha: 'CHA',
};

const TRAIT_LIST = Object.values(TRAITS);
const AI_BIASES: Array<{ id: AiBias; label: string }> = [
  { id: 'balanced', label: 'Balanced Tactics' },
  { id: 'aggressive', label: 'Aggressive Focus' },
  { id: 'protective', label: 'Protective & Support' },
];
const LAW_AXES: LawAxis[] = ['lawful', 'neutral', 'chaotic'];
const MORAL_AXES: MoralAxis[] = ['good', 'neutral', 'evil'];

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export class BlessingScreen implements Screen {
  private root: HTMLElement | null = null;
  private topBar: TopBarUI | null = null;
  private phase: 'start' | 'post_act' | 'endless_pit' = 'start';
  private choices: BlessingDef[] = [];
  private rerollChoices: BlessingDef[] = [];
  private rerollMode = false;
  private modalEl: HTMLElement | null = null;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getRunState: () => RunState,
  ) {}

  public enter(_id: ScreenId, params?: Record<string, unknown>): void {
    const run = this.getRunState();
    this.phase =
      params?.phase === 'endless_pit'
        ? 'endless_pit'
        : params?.phase === 'post_act'
          ? 'post_act'
          : 'start';
    this.rerollMode = false;
    this.rollChoices(run);

    this.sceneManager.setDiorama('courtyard');
    this.audio.startAmbient('fire');
    this.audio.playMusic(this.phase === 'start' ? 'music:camp_town' : 'music:npc');

    this.topBar = new TopBarUI(this.uiRoot, this.toast, {
      onMenu: () => this.router.openOverlay('PAUSE_MODAL'),
      onOpenRoster: () => this.router.openOverlay('ROSTER_DRAWER'),
    });

    this.root = document.createElement('div');
    this.root.className = 'fantasy-scene-screen altar-backdrop-screen';
    this.root.style.background = 'radial-gradient(ellipse at 50% 40%, rgba(28, 22, 18, 0.55) 0%, rgba(12, 9, 7, 0.88) 100%)';
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private rollChoices(run: RunState): void {
    const baseSeed =
      run.seed +
      (this.phase === 'post_act'
        ? 9187 * run.act
        : this.phase === 'endless_pit'
          ? (run.endless?.wave ?? 1) * 613
          : 313);
    const rng = new SeededRng(baseSeed);
    if (this.phase === 'post_act') {
      const targetAct: 2 | 3 = run.act === 1 ? 2 : 3;
      this.choices = getStaticActBoons(targetAct);
      this.rerollChoices = pickBlessingChoices(new SeededRng(baseSeed + 777), run.blessings, 3);
    } else {
      this.choices = pickBlessingChoices(rng, run.blessings, 3);
      this.rerollChoices = [];
    }
  }

  private getCurrentStartingBoon(run: RunState): BlessingDef | null {
    const id = run.blessings.find((bid) => !BLESSINGS[bid]?.isAscension);
    return id ? BLESSINGS[id] ?? null : null;
  }

  private finishAfterBlessing(run: RunState, b: BlessingDef, customToast?: string): void {
    this.audio.play('nat20');
    this.toast.show(
      customToast ??
        `${b.sacrificial ? 'Dark Pact sealed:' : this.phase === 'post_act' ? 'Act Boon claimed:' : 'Blessed by'} ${b.name}!`,
    );
    if (this.phase === 'endless_pit') {
      this.router.goTo('CAMPFIRE', { endlessPit: true });
    } else if (this.phase === 'post_act') {
      if (run.act < 3) {
        advanceToNextAct(run);
        this.toast.show(`Entered Act ${run.act}! Prepare for tougher foes & higher levels.`);
        this.router.goTo('ACT_MAP');
      } else {
        this.router.goTo('RUN_SUMMARY', { victory: true });
      }
    } else {
      this.router.goTo('ACT_MAP');
    }
  }

  private render(): void {
    if (!this.root) return;
    const run = this.getRunState();
    const isPost = this.phase === 'post_act';
    const isEndless = this.phase === 'endless_pit';
    const targetActLabel = run.act === 1 ? 'Act II' : 'Act III';
    const currentStarter = this.getCurrentStartingBoon(run);
    const patronProfile = run.selectedPatronId ? PATRON_PROFILES[run.selectedPatronId] : null;
    this.topBar?.syncRun(
      run,
      false,
      true,
      isEndless
        ? `Endless Wave ${run.endless?.wave ?? 1} · Astral Boon`
        : isPost && this.rerollMode
          ? `${targetActLabel} · Pivot Starting Boon (Pick 1 of 3)`
          : isPost
            ? `Act ${run.act} Conquered · ${targetActLabel} Boons (4 Options)`
            : 'God / Patron Visitation · Starting Boon',
    );

    const heading = isEndless
      ? `Endless Pit Stop — Claim an Astral Boon`
      : isPost && this.rerollMode
        ? `Pivot Starting Boon — Choose 1 of 3 New Build-Defining Blessings`
        : isPost
          ? `Act ${run.act} Conquered — Choose a Static ${targetActLabel} Boon or Pivot Patron`
          : 'God & Dark-God Visitation — Swear Your Starting Boon';
    const subtext = isEndless
      ? 'Choose one rule-bending Godly Boon or Sacrificial Dark-God Pact to fuel your escalating Endless run.'
      : isPost && this.rerollMode
        ? `Select a replacement build-defining blessing to replace <strong>${currentStarter?.name ?? 'your starting boon'}</strong> before advancing into ${targetActLabel}.`
        : isPost
          ? run.act < 3
            ? `Choose one of the <strong>3 static ${targetActLabel} Boons</strong> (always available regardless of your starting God), or choose the <strong>4th option</strong> to pivot off <strong>${currentStarter?.name ?? patronProfile?.name ?? 'your starting boon'}</strong> into a fresh choice of 3 starting blessings.`
            : `The Obsidian Arch-Warlord has fallen! Claim one of the <strong>3 static Act III Boons</strong> or pivot your starting boon before sealing your Level 12 Chronicle.`
          : `Your Level 3 Starter Party stands before the shrine of ${BLESSING_LIST.length} deities (including 13 Damage-Type Synergy Engines). Choose 1 of 3 unique build-defining blessings to anchor your Act I run (you can pivot later at Act II or Act III).`;

    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'blessing-shell altar-shell';
    shell.innerHTML = `
      <div class="altar-banner parchment">
        <div style="display:flex; flex-direction:column; align-items:center; text-align:center; gap:5px;">
          <div class="ribbon-banner">${isEndless ? 'ENDLESS BOON DRAFT' : isPost && this.rerollMode ? `STARTING BOON PIVOT · CHOOSE 1 OF 3` : isPost ? `${targetActLabel.toUpperCase()} SANCTUM · 3 STATIC BOONS + PIVOT` : `GOD / PATRON VISITATION · ${BLESSING_LIST.length} DEITIES`}</div>
          <h1 class="title-font" style="margin:2px 0; font-size:22px;">${heading}</h1>
          <p style="margin:0; font-size:12px; max-width:820px;">${subtext}</p>
          ${isPost && this.rerollMode ? `<button type="button" id="btn-back-act-boons" class="retro-btn parchment-btn" style="margin-top:4px; font-size:11px;">← Back to ${targetActLabel} Static Boons</button>` : ''}
        </div>
      </div>
      <div class="blessing-cards-row" id="bless-cards" style="${isPost && !this.rerollMode ? 'display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px; width:100%; max-width:1180px;' : ''}"></div>
    `;

    shell.querySelector('#btn-back-act-boons')?.addEventListener('click', () => {
      this.audio.play('blip');
      this.rerollMode = false;
      this.render();
    });

    const row = shell.querySelector('#bless-cards')!;
    const activeChoices = isPost && this.rerollMode ? this.rerollChoices : this.choices;
    for (const b of activeChoices) {
      const card = document.createElement('div');
      card.className = `tarot-boon-card parchment ${b.sacrificial ? 'sacrificial-pact-card' : ''}`;
      card.style.setProperty('--boon-accent', b.accent);

      const sealClass = b.sacrificial ? 'wax-seal crimson cracked-seal' : 'wax-seal gold';
      const standardHeader =
        isPost && !this.rerollMode
          ? 'STATIC ACT BLESSING'
          : b.synergyEngine && b.damageType
            ? `${b.damageType.toUpperCase()} SYNERGY ENGINE`
            : 'GODLY BOON';
      const bodyHtml = b.sacrificial
        ? `
          <div class="pact-boon-block">
            <div class="pact-label-gold">✦ ${isPost && !this.rerollMode ? 'ACT BOON' : 'BOON'}</div>
            <div>${b.boonText}</div>
          </div>
          <div class="pact-price-block">
            <div class="pact-label-crimson">🩸 PRICE</div>
            <div>${b.priceText ?? ''}</div>
          </div>
        `
        : `
          <div class="tarot-stat-callout">
            <div class="pact-label-gold" style="margin-bottom:3px;">✦ ${standardHeader}</div>
            ${b.boonText}
          </div>
        `;

      const btnLabel =
        b.id === 'ao_mortal_avatar'
          ? '✦ Forge Mortal Avatar Sheet'
          : this.rerollMode
            ? `Pivot to ${b.domain}`
            : b.sacrificial
              ? `Seal Dark Pact (${b.domain})`
              : isPost
                ? `Claim ${targetActLabel} Boon`
                : `Swear ${b.domain} Oath`;

      card.innerHTML = `
        <div class="tarot-top-trim">
          <span class="${sealClass}">${b.sacrificial ? 'CRACKED SEAL · ' : ''}${b.domain}</span>
        </div>
        <div class="tarot-sigil-medallion">
          <span>${b.sigil}</span>
        </div>
        <div class="tarot-patron-label">${b.patron}</div>
        <h3 class="title-font tarot-boon-name">${b.name}</h3>
        ${bodyHtml}
        <div class="blessing-lore">“${b.lore}”</div>
        <button type="button" class="plaque-btn ${b.sacrificial ? 'plaque-crimson' : 'plaque-primary'}" style="width:100%; margin-top:auto; justify-content:center;">
          ${btnLabel}
        </button>
      `;

      card.querySelector('button')?.addEventListener('click', () => {
        const isSwap = isPost && this.rerollMode;
        if (b.id === 'ao_mortal_avatar') {
          this.audio.play('blip');
          this.openAvatarCreatorModal(run, b, isSwap);
          return;
        }
        if (b.id === 'corellon_blade_dance') {
          this.audio.play('blip');
          this.openCorellonSubclassModal(run, b, isSwap);
          return;
        }
        const rng = new SeededRng(run.seed + run.blessings.length * 101 + 7);
        if (isSwap) {
          const swapped = swapStartingBoon(run, b.id, rng);
          this.finishAfterBlessing(
            run,
            b,
            `Pivoted starting boon: ${swapped.removedName ?? 'Old Boon'} → ${swapped.grantedName}!`,
          );
        } else {
          grantBlessing(run, b.id, rng);
          this.finishAfterBlessing(run, b);
        }
      });
      row.appendChild(card);
    }

    // 4th option for Act II and Act III transitions: Pivot / Reroll Starting Boon (Choice of 3)
    if (isPost && !this.rerollMode) {
      const pivotCard = document.createElement('div');
      pivotCard.className = 'tarot-boon-card parchment';
      pivotCard.style.setProperty('--boon-accent', '#a855f7');
      pivotCard.innerHTML = `
        <div class="tarot-top-trim">
          <span class="wax-seal gold">PIVOT · REROLL BOON</span>
        </div>
        <div class="tarot-sigil-medallion">
          <span>⟳</span>
        </div>
        <div class="tarot-patron-label">Altar of Fate · 4th Option</div>
        <h3 class="title-font tarot-boon-name">Reroll Starting Boon</h3>
        <div class="tarot-stat-callout">
          <div class="pact-label-gold" style="margin-bottom:3px;">✦ BUILD PIVOT (CHOICE OF 3)</div>
          Swap out <strong>${currentStarter?.name ?? 'your starting blessing'}</strong> and draft a brand-new build-defining starting boon from <strong>3 fresh options</strong>!
        </div>
        <div class="blessing-lore">“When the dungeon shifts, wise warbands reforge their vows rather than cling to old omens.”</div>
        <button type="button" class="plaque-btn plaque-primary" style="width:100%; margin-top:auto; justify-content:center;">
          ⟳ Reveal 3 New Starting Boons
        </button>
      `;
      pivotCard.querySelector('button')?.addEventListener('click', () => {
        this.audio.play('blip');
        this.rerollMode = true;
        this.render();
      });
      row.appendChild(pivotCard);
    }

    this.root.appendChild(shell);
  }

  private openCorellonSubclassModal(run: RunState, blessing: BlessingDef, isSwap = false): void {
    this.closeModal();
    const modal = document.createElement('div');
    modal.className = 'center-modal-backdrop';
    modal.style.zIndex = '120';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });

    const card = document.createElement('div');
    card.className = 'parchment-card parchment paper-surface';
    card.style.maxWidth = '680px';
    card.style.width = '94vw';
    card.style.maxHeight = '86vh';
    card.style.overflowY = 'auto';
    applyPaperSurface(card);

    const picks = new Map<string, string>();
    for (const h of run.activeParty) {
      const subs = CLASS_SUBCLASSES[h.classId] ?? [];
      picks.set(h.id, h.subclassName && subs.includes(h.subclassName) ? h.subclassName : (subs[0] ?? ''));
    }

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <h2 class="title-font" style="margin:0; font-size:24px;">✶ Corellon's Subclass Mastery</h2>
        <button type="button" class="retro-btn parchment-btn" id="cor-cancel">Back</button>
      </div>
      <div style="font-size:13px; margin-bottom:10px;">
        Choose a natural 5e Subclass for every member of your party!
      </div>
      <div id="cor-list" style="display:flex; flex-direction:column; gap:10px; margin-bottom:12px;"></div>
      <div style="display:flex; justify-content:flex-end; gap:8px; border-top:1.5px solid #000000; padding-top:10px;">
        <button type="button" class="plaque-btn plaque-primary" id="cor-confirm">Confirm Party Subclasses ▶</button>
      </div>
    `;

    const list = card.querySelector('#cor-list')!;
    for (const h of run.activeParty) {
      const subs = CLASS_SUBCLASSES[h.classId] ?? [];
      const curSub = picks.get(h.id) ?? subs[0] ?? '';
      const row = document.createElement('div');
      row.style.cssText =
        'padding:8px 10px; border:1.5px solid #000000; border-radius:4px; background:rgba(255,252,246,0.82); display:flex; flex-direction:column; gap:5px;';
      row.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <strong style="font-size:15px;">${h.name} · ${h.raceName} ${h.classId.toUpperCase()}</strong>
          <select class="retro-select" data-hero="${h.id}" style="min-width:220px; padding:4px 8px; border:1.5px solid #000000; background:#fffdf8; color:#000000;">
            ${subs.map((s) => `<option value="${s}" ${s === curSub ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div data-desc style="font-size:12.5px; line-height:1.35;">${SUBCLASS_DESCRIPTIONS[curSub] ?? ''}</div>
      `;
      const sel = row.querySelector<HTMLSelectElement>('select')!;
      const desc = row.querySelector<HTMLElement>('[data-desc]')!;
      sel.addEventListener('change', () => {
        picks.set(h.id, sel.value);
        desc.textContent = SUBCLASS_DESCRIPTIONS[sel.value] ?? '';
        this.audio.play('blip');
      });
      list.appendChild(row);
    }

    card.querySelector('#cor-cancel')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#cor-confirm')?.addEventListener('click', () => {
      const rng = new SeededRng(run.seed + run.blessings.length * 101 + 7);
      if (isSwap) {
        swapStartingBoon(run, blessing.id, rng);
      } else {
        grantBlessing(run, blessing.id, rng);
      }
      for (const h of run.activeParty) {
        const chosen = picks.get(h.id);
        if (chosen) {
          swapStarterSubclass(h, chosen, run.blessings);
        }
      }
      this.closeModal();
      this.finishAfterBlessing(run, blessing);
    });

    modal.appendChild(card);
    this.uiRoot.appendChild(modal);
    this.modalEl = modal;
  }

  private openAvatarCreatorModal(run: RunState, blessing: BlessingDef, isSwap = false): void {
    this.closeModal();

    const partyLevel = Math.max(3, run.activeParty[0]?.level ?? 3);
    let dismissHeroId = run.activeParty[run.activeParty.length - 1]?.id ?? run.activeParty[0]?.id ?? '';
    let statMode: 'point_buy' | 'rolled' = 'point_buy';

    const state: {
      name: string;
      raceId: RaceId;
      classId: AnyClassId;
      subclassName: string;
      background: BackgroundId;
      law: LawAxis;
      moral: MoralAxis;
      trait: TraitId;
      aiBias: AiBias;
      fightingStyle: string;
      bonusFeat: string;
      baseStats: Record<AbilityScore, number>;
      preparedSpellIds: string[];
    } = {
      name: 'Ao Incarnate',
      raceId: 'human',
      classId: 'paladin',
      subclassName: CLASS_SUBCLASSES.paladin[0],
      background: 'acolyte',
      law: 'lawful',
      moral: 'good',
      trait: 'stalwart',
      aiBias: 'balanced',
      fightingStyle: CLASS_FIGHTING_STYLES.paladin?.[0] ?? '',
      bonusFeat: 'Tough',
      baseStats: { str: 15, dex: 10, con: 14, int: 8, wis: 10, cha: 14 },
      preparedSpellIds: [],
    };

    const getEligibleSpells = (): string[] => {
      const raw = CLASS_SPELL_LISTS[state.classId] ?? [];
      const isCasterSub =
        state.subclassName === 'Eldritch Knight' || state.subclassName === 'Arcane Trickster';
      if ((state.classId === 'fighter' || state.classId === 'rogue') && !isCasterSub) {
        return [];
      }
      const maxSlot =
        state.classId === 'paladin' || state.classId === 'ranger' || isCasterSub ? 1 : 2;
      return raw.filter((sid) => {
        const sp = SPELLS[sid];
        return sp && sp.slotLevel <= maxSlot;
      });
    };

    const resetDefaultSpells = (): void => {
      const eligible = getEligibleSpells();
      state.preparedSpellIds = eligible.slice(0, Math.min(5, eligible.length));
    };

    const applyStandardArray = (): void => {
      statMode = 'point_buy';
      const prio = getClassStatPriority({
        classId: state.classId,
        subclassName: state.subclassName,
        fightingStyle: state.fightingStyle,
        stats: state.baseStats,
      });
      const arr = [15, 14, 13, 12, 10, 8];
      prio.forEach((k, idx) => {
        state.baseStats[k] = arr[idx] ?? 10;
      });
    };

    const roll4d6DropLowest = (): void => {
      statMode = 'rolled';
      const rng = new SeededRng(Date.now() ^ (run.seed * 31));
      const rolls: number[] = [];
      for (let i = 0; i < 6; i++) {
        const d = [rng.d(6), rng.d(6), rng.d(6), rng.d(6)].sort((a, b) => a - b);
        rolls.push(d[1] + d[2] + d[3]);
      }
      rolls.sort((a, b) => b - a);
      const prio = getClassStatPriority({
        classId: state.classId,
        subclassName: state.subclassName,
        fightingStyle: state.fightingStyle,
        stats: state.baseStats,
      });
      prio.forEach((k, idx) => {
        state.baseStats[k] = rolls[idx] ?? 10;
      });
    };

    resetDefaultSpells();

    const backdrop = document.createElement('div');
    backdrop.style.cssText =
      'position:fixed; inset:0; z-index:1600; background:rgba(12,10,8,0.82); display:flex; align-items:center; justify-content:center; padding:18px;';

    const modal = document.createElement('div');
    modal.className = 'parchment avatar-builder-modal';
    backdrop.appendChild(modal);
    this.uiRoot.appendChild(backdrop);
    this.modalEl = backdrop;

    const buildPreviewSpec = (): CustomAvatarSpec => ({
      name: state.name,
      raceId: state.raceId,
      classId: state.classId,
      subclassName: state.subclassName,
      background: state.background,
      alignment: { law: state.law, moral: state.moral },
      trait: state.trait,
      aiBias: state.aiBias,
      baseStats: { ...state.baseStats },
      fightingStyle: state.fightingStyle || undefined,
      bonusFeat: state.bonusFeat,
      preparedSpellIds: state.preparedSpellIds.length > 0 ? [...state.preparedSpellIds] : undefined,
      level: partyLevel,
    });

    const renderModal = (): void => {
      const race = RACES[state.raceId];
      const clsSpec = CLASS_SPECS[state.classId];
      const subclasses = CLASS_SUBCLASSES[state.classId] ?? [];
      const styles = CLASS_FIGHTING_STYLES[state.classId] ?? [];
      const eligibleSpells = getEligibleSpells();
      const spent = computePointBuySpent(state.baseStats);
      const remaining = POINT_BUY_BUDGET - spent;
      const overBudget = statMode === 'point_buy' && remaining < 0;

      const previewHero = createCustomAvatarHero(buildPreviewSpec(), [...run.blessings, 'ao_mortal_avatar']);
      const previewSheet = computeEffectiveSheet(previewHero, [...run.blessings, 'ao_mortal_avatar']);

      const dismissOptions = run.activeParty
        .map(
          (h) =>
            `<option value="${h.id}" ${h.id === dismissHeroId ? 'selected' : ''}>${h.name} — Lv.${h.level} ${h.raceName} ${titleCase(h.classId)}${h.subclassName ? ` (${h.subclassName})` : ''}</option>`,
        )
        .join('');

      const raceOptions = RACE_LIST.map(
        (r) => `<option value="${r.id}" ${r.id === state.raceId ? 'selected' : ''}>${r.name} — ${r.summary}</option>`,
      ).join('');

      const classOptions = ALL_CLASS_IDS.map(
        (c) =>
          `<option value="${c}" ${c === state.classId ? 'selected' : ''}>${titleCase(c)} (d${CLASS_SPECS[c].hitDie} · ${CLASS_SPECS[c].archetype})</option>`,
      ).join('');

      const subOptions = subclasses
        .map((s) => `<option value="${s}" ${s === state.subclassName ? 'selected' : ''}>${s}</option>`)
        .join('');

      const bgOptions = BACKGROUND_LIST.map(
        (bg) => `<option value="${bg.id}" ${bg.id === state.background ? 'selected' : ''}>${bg.name}</option>`,
      ).join('');

      const traitOptions = TRAIT_LIST.map(
        (t) => `<option value="${t.id}" ${t.id === state.trait ? 'selected' : ''}>${t.name} — ${t.summary}</option>`,
      ).join('');

      const biasOptions = AI_BIASES.map(
        (b) => `<option value="${b.id}" ${b.id === state.aiBias ? 'selected' : ''}>${b.label}</option>`,
      ).join('');

      const featOptions = CAMP_FEAT_POOL.map(
        (f) => `<option value="${f.id}" ${f.id === state.bonusFeat ? 'selected' : ''}>${f.label} — ${f.summary}</option>`,
      ).join('');

      const styleBlock =
        clsSpec.hasFightingStyle && styles.length > 0
          ? `
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>Fighting Style</strong>
              <select id="av-style" class="filter-select">
                ${styles.map((s) => `<option value="${s}" ${s === state.fightingStyle ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </label>
          `
          : '';

      const statRowsHtml = STAT_KEYS.map((k) => {
        const base = state.baseStats[k];
        const racial = (race.statBonuses[k] ?? 0) + (state.bonusFeat === 'Resilient' && k === 'con' ? 1 : 0);
        const total = Math.min(20, base + racial);
        const m = fmtMod(mod(total));
        const nextCost = POINT_BUY_COSTS[base + 1];
        const curCost = POINT_BUY_COSTS[base] ?? 0;
        const stepCost = nextCost !== undefined ? nextCost - curCost : 99;
        const canMinus = statMode === 'point_buy' ? base > 8 : false;
        const canPlus = statMode === 'point_buy' ? base < 15 && remaining >= stepCost : false;
        return `
          <div class="avatar-stat-row">
            <strong>${STAT_LABELS[k]}</strong>
            <div style="display:flex; align-items:center; gap:6px;">
              <button type="button" class="plaque-btn" data-stat-dec="${k}" ${!canMinus ? 'disabled' : ''} style="padding:2px 8px; min-width:28px;">−</button>
              <span style="min-width:26px; text-align:center; font-size:14px;">${base}</span>
              <button type="button" class="plaque-btn" data-stat-inc="${k}" ${!canPlus ? 'disabled' : ''} style="padding:2px 8px; min-width:28px;">+</button>
            </div>
            <span style="font-size:11px;">${racial > 0 ? `+${racial} race` : '—'}</span>
            <strong style="font-size:14px;">${total} (${m})</strong>
          </div>
        `;
      }).join('');

      const spellPickerHtml =
        eligibleSpells.length > 0
          ? `
            <div style="margin-top:10px; border-top:1.5px solid #000000; padding-top:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <strong style="font-size:12.5px;">Prepared Spells (Pick up to 5)</strong>
                <span style="font-size:11.5px;">${state.preparedSpellIds.length} / 5 selected</span>
              </div>
              <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:5px;">
                ${eligibleSpells
                  .map((sid) => {
                    const sp = SPELLS[sid];
                    const checked = state.preparedSpellIds.includes(sid);
                    return `
                      <label style="display:flex; align-items:center; gap:6px; font-size:12px; padding:4px 7px; border:1.5px solid #000000; border-radius:4px; background:${checked ? 'rgba(138,94,30,0.16)' : 'rgba(255,252,246,0.8)'}; cursor:pointer;">
                        <input type="checkbox" data-av-spell="${sid}" ${checked ? 'checked' : ''} />
                        <span>${sp.name} <small>(${sp.slotLevel === 0 ? 'Cantrip' : `L${sp.slotLevel}`})</small></span>
                      </label>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
          : '';

      modal.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:2px solid #000000; padding-bottom:10px; margin-bottom:12px;">
          <div>
            <div class="ribbon-banner" style="display:inline-block; margin-bottom:4px;">👁 AO, THE INCARNATE OVERGOD · MORTAL AVATAR</div>
            <h2 class="title-font" style="margin:2px 0; font-size:21px;">Forge Your Custom D&amp;D 5e Avatar Sheet (Level ${partyLevel})</h2>
            <p style="margin:0; font-size:12px;">
              Dismiss 1 party member (their gear returns to the Party Pack) and craft a god-forged Mortal Avatar from scratch.
              <strong>Price: Your party forfeits all Gold rewards from the next 2 battles.</strong>
            </p>
          </div>
          <button type="button" class="plaque-btn" id="av-close" style="padding:5px 10px;">✕ Back</button>
        </div>

        <div style="background:rgba(138,94,30,0.12); border:1.5px solid #000000; border-radius:6px; padding:8px 10px; margin-bottom:12px; display:flex; flex-wrap:wrap; gap:14px; align-items:center; justify-content:space-between;">
          <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:13px;">
            <span><strong>HP:</strong> ${previewSheet.maxHp}</span>
            <span><strong>AC:</strong> ${previewSheet.ac}</span>
            <span><strong>Prof:</strong> +${previewSheet.profBonus}</span>
            <span><strong>Speed:</strong> ${previewHero.speedFt} ft</span>
            <span><strong>Init:</strong> ${fmtMod(previewSheet.initBonus)}</span>
            ${previewSheet.spellSaveDc ? `<span><strong>Spell DC:</strong> ${previewSheet.spellSaveDc}</span>` : ''}
          </div>
          <div style="font-size:12px;"><strong>Bonus Feat:</strong> ${state.bonusFeat}</div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(310px, 1fr)); gap:14px;">
          <div style="display:flex; flex-direction:column; gap:8px;">
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>1. Party Member to Dismiss (Replaced by Avatar)</strong>
              <select id="av-dismiss" class="filter-select">${dismissOptions}</select>
            </label>
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>2. Avatar Name</strong>
              <input id="av-name" type="text" maxlength="28" value="${state.name.replace(/"/g, '&quot;')}" style="padding:6px 8px; border:1.5px solid #000000; border-radius:4px; background:rgba(255,255,255,0.88); font-size:13px;" />
            </label>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>3. Class</strong>
                <select id="av-class" class="filter-select">${classOptions}</select>
              </label>
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>4. Subclass</strong>
                <select id="av-subclass" class="filter-select">${subOptions}</select>
              </label>
            </div>
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>5. Race</strong>
              <select id="av-race" class="filter-select">${raceOptions}</select>
            </label>
            ${styleBlock}
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>6. Bonus Divine Feat</strong>
              <select id="av-feat" class="filter-select">${featOptions}</select>
            </label>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>Background</strong>
                <select id="av-bg" class="filter-select">${bgOptions}</select>
              </label>
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>AI Stance</strong>
                <select id="av-bias" class="filter-select">${biasOptions}</select>
              </label>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>Alignment (Order)</strong>
                <select id="av-law" class="filter-select">
                  ${LAW_AXES.map((l) => `<option value="${l}" ${l === state.law ? 'selected' : ''}>${titleCase(l)}</option>`).join('')}
                </select>
              </label>
              <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
                <strong>Alignment (Morality)</strong>
                <select id="av-moral" class="filter-select">
                  ${MORAL_AXES.map((m) => `<option value="${m}" ${m === state.moral ? 'selected' : ''}>${titleCase(m)}</option>`).join('')}
                </select>
              </label>
            </div>
            <label style="display:flex; flex-direction:column; gap:3px; font-size:12px;">
              <strong>Combat Personality Trait</strong>
              <select id="av-trait" class="filter-select">${traitOptions}</select>
            </label>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <strong style="font-size:13px;">Ability Scores (${statMode === 'point_buy' ? `27-Point Buy: ${remaining} left` : '4d6 Drop Lowest Rolled'})</strong>
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" class="plaque-btn" id="av-std-array" style="padding:3px 8px; font-size:11.5px;">Standard Array</button>
                <button type="button" class="plaque-btn" id="av-roll-4d6" style="padding:3px 8px; font-size:11.5px;">🎲 Roll 4d6</button>
                <button type="button" class="plaque-btn" id="av-reset-pb" style="padding:3px 8px; font-size:11.5px;">Reset 8s</button>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${statRowsHtml}
            </div>
            <div style="font-size:11.5px;">
              Recommended class priority: <strong>${getClassStatPriority({ classId: state.classId, subclassName: state.subclassName, fightingStyle: state.fightingStyle, stats: state.baseStats }).slice(0, 3).map((s) => STAT_LABELS[s]).join(' > ')}</strong>
            </div>
            ${spellPickerHtml}
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-top:2px solid #000000; padding-top:12px; margin-top:14px;">
          <div style="font-size:12px; color:#7a1818;">
            <strong>Tithe Reminder:</strong> You will earn <strong>0 Gold</strong> from your first 2 battles after descending.
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="plaque-btn" id="av-cancel">Cancel</button>
            <button type="button" class="plaque-btn plaque-crimson" id="av-confirm" ${overBudget ? 'disabled' : ''}>
              ✦ Descend as Mortal Avatar (Forfeit 2 Fights' Gold)
            </button>
          </div>
        </div>
      `;

      modal.querySelector('#av-close')?.addEventListener('click', () => this.closeModal());
      modal.querySelector('#av-cancel')?.addEventListener('click', () => this.closeModal());

      modal.querySelector('#av-dismiss')?.addEventListener('change', (e) => {
        dismissHeroId = (e.target as HTMLSelectElement).value;
      });
      modal.querySelector('#av-name')?.addEventListener('input', (e) => {
        state.name = (e.target as HTMLInputElement).value;
      });
      modal.querySelector('#av-class')?.addEventListener('change', (e) => {
        state.classId = (e.target as HTMLSelectElement).value as AnyClassId;
        state.subclassName = CLASS_SUBCLASSES[state.classId][0] ?? '';
        state.fightingStyle = CLASS_FIGHTING_STYLES[state.classId]?.[0] ?? '';
        applyStandardArray();
        resetDefaultSpells();
        renderModal();
      });
      modal.querySelector('#av-subclass')?.addEventListener('change', (e) => {
        state.subclassName = (e.target as HTMLSelectElement).value;
        resetDefaultSpells();
        renderModal();
      });
      modal.querySelector('#av-race')?.addEventListener('change', (e) => {
        state.raceId = (e.target as HTMLSelectElement).value as RaceId;
        renderModal();
      });
      modal.querySelector('#av-style')?.addEventListener('change', (e) => {
        state.fightingStyle = (e.target as HTMLSelectElement).value;
        renderModal();
      });
      modal.querySelector('#av-feat')?.addEventListener('change', (e) => {
        state.bonusFeat = (e.target as HTMLSelectElement).value;
        renderModal();
      });
      modal.querySelector('#av-bg')?.addEventListener('change', (e) => {
        state.background = (e.target as HTMLSelectElement).value as BackgroundId;
      });
      modal.querySelector('#av-bias')?.addEventListener('change', (e) => {
        state.aiBias = (e.target as HTMLSelectElement).value as AiBias;
      });
      modal.querySelector('#av-law')?.addEventListener('change', (e) => {
        state.law = (e.target as HTMLSelectElement).value as LawAxis;
      });
      modal.querySelector('#av-moral')?.addEventListener('change', (e) => {
        state.moral = (e.target as HTMLSelectElement).value as MoralAxis;
      });
      modal.querySelector('#av-trait')?.addEventListener('change', (e) => {
        state.trait = (e.target as HTMLSelectElement).value as TraitId;
      });

      modal.querySelector('#av-std-array')?.addEventListener('click', () => {
        applyStandardArray();
        this.audio.play('blip');
        renderModal();
      });
      modal.querySelector('#av-roll-4d6')?.addEventListener('click', () => {
        roll4d6DropLowest();
        this.audio.play('blip');
        renderModal();
      });
      modal.querySelector('#av-reset-pb')?.addEventListener('click', () => {
        statMode = 'point_buy';
        for (const k of STAT_KEYS) state.baseStats[k] = 8;
        this.audio.play('blip');
        renderModal();
      });

      modal.querySelectorAll<HTMLButtonElement>('[data-stat-inc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.statInc as AbilityScore;
          if (statMode === 'point_buy' && state.baseStats[k] < 15) {
            state.baseStats[k] += 1;
            renderModal();
          }
        });
      });
      modal.querySelectorAll<HTMLButtonElement>('[data-stat-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.statDec as AbilityScore;
          if (statMode === 'point_buy' && state.baseStats[k] > 8) {
            state.baseStats[k] -= 1;
            renderModal();
          }
        });
      });

      modal.querySelectorAll<HTMLInputElement>('[data-av-spell]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const sid = cb.dataset.avSpell!;
          if (cb.checked) {
            if (state.preparedSpellIds.length >= 5) {
              cb.checked = false;
              this.toast.show('Maximum of 5 prepared spells for your Level 3 Avatar.');
              return;
            }
            if (!state.preparedSpellIds.includes(sid)) state.preparedSpellIds.push(sid);
          } else {
            state.preparedSpellIds = state.preparedSpellIds.filter((x) => x !== sid);
          }
          renderModal();
        });
      });

      modal.querySelector('#av-confirm')?.addEventListener('click', () => {
        if (statMode === 'point_buy' && computePointBuySpent(state.baseStats) > POINT_BUY_BUDGET) {
          this.toast.show('Ability scores exceed the 27-point-buy budget!');
          return;
        }
        const rng = new SeededRng(run.seed + run.blessings.length * 101 + 7);
        if (isSwap) {
          swapStartingBoon(run, 'ao_mortal_avatar', rng);
        } else {
          grantBlessing(run, 'ao_mortal_avatar', rng);
        }
        const avatarHero = createCustomAvatarHero(buildPreviewSpec(), run.blessings);
        const { dismissedName } = installMortalAvatar(run, dismissHeroId, avatarHero);
        this.closeModal();
        this.finishAfterBlessing(
          run,
          blessing,
          `${avatarHero.name} descended as Ao's Mortal Avatar${dismissedName ? ` (${dismissedName} departed)` : ''}! First 2 fights yield 0 Gold.`,
        );
      });
    };

    renderModal();
  }

  private closeModal(): void {
    this.modalEl?.remove();
    this.modalEl = null;
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' && this.modalEl) {
      this.closeModal();
      return true;
    }
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.closeModal();
    this.topBar?.dispose();
    this.topBar = null;
    this.root?.remove();
    this.root = null;
  }
}
