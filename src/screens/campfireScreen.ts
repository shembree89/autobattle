import { alignmentLabel } from '../data/alignments.ts';
import { BACKGROUNDS } from '../data/backgrounds.ts';
import { ITEMS_BY_ID } from '../data/items.ts';
import { SPELLS } from '../data/spells.ts';
import { TRAITS } from '../data/traits.ts';
import type { Router, Screen } from '../app/router.ts';
import type { Settings } from '../app/saveManager.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { getSpriteSet } from '../render/spriteFactory.ts';
import {
  ALL_CLASS_IDS,
  applyInteractiveLevelUp,
  autoLevelUpHero,
  autoLevelUpParty,
  CAMP_FEAT_POOL,
  computeBehaviorBar,
  computeEffectiveSheet,
  draftFeatOptionsForHero,
  draftSpellOptionsForHero,
  getHeroClassSummary,
  getHeroSubclassLabel,
  getNextLevelXp,
  getPendingLevelUps,
  getSubclassTooltip,
  isHeroCaster,
  learnDraftedSpell,
  previewNextLevelUnlocks,
  setHeroAiBias,
  setHeroOffhandFreq,
  spendAsiSplit,
  spendLevelUpFeat,
  spendLevelUpStat,
  type AnyClassId,
  type AutoLevelUpSummary,
  type HeroCharacter,
} from '../sim/characterGen.ts';
import { SeededRng } from '../sim/dice.ts';
import {
  applyEndlessPitStopHeal,
  buyGuildService,
  calculateSeveranceRefund,
  completeMapNode,
  dismissHero,
  dropSpellInTown,
  generateWaystation,
  getEndlessWaveMeta,
  getOutfitterRerollCost,
  getRerollCost,
  hireContract,
  performCampAction,
  performCampfireLongRest,
  rerollOutfitter,
  rerollWaystation,
  sellPackItem,
  swapActiveBench,
  togglePinContract,
  type CampfireRestReport,
  type RunState,
} from '../sim/economy.ts';
import { ACT_BACKDROPS } from '../sim/mapGen.ts';
import type { AbilityScore, AiBias, OffhandFreq } from '../sim/types.ts';
import type { ToastUI } from '../ui/toast.ts';
import { TopBarUI } from '../ui/topBar.ts';

type CampTownTab = 'rest' | 'tavern' | 'outfitter';

export class CampfireScreen implements Screen {
  private root: HTMLElement | null = null;
  private topBar: TopBarUI | null = null;
  private nodeId: string | null = null;
  private endlessPit = false;
  private tab: CampTownTab = 'rest';
  private rested = false;
  private campActionDone = false;
  private campActionLog = '';
  private restReports: CampfireRestReport[] = [];
  private autoLevelSummaries: AutoLevelUpSummary[] = [];
  private selectedHeroId: string | null = null;
  private levelFolioHeroId: string | null = null;
  private lastLevelSummary: { hpGained: number; newLevel: number; autoUnlocks: string[] } | null = null;
  private splitStatA: AbilityScore | null = null;
  private pendingContractIdForDismiss: string | null = null;
  private rng = new SeededRng(Date.now());

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getRunState: () => RunState,
    private readonly getSettings?: () => Settings,
    private readonly commitSettings?: (s: Settings) => void,
  ) {}

  public enter(_id: ScreenId, params?: Record<string, unknown>): void {
    const run = this.getRunState();
    this.endlessPit = params?.endlessPit === true || (run.mode === 'endless' && Boolean(run.endless?.pitStopReady));
    this.nodeId = typeof params?.nodeId === 'string' ? params.nodeId : run.activeNodeId;
    this.tab = this.endlessPit ? 'outfitter' : 'rest';
    this.rested = this.endlessPit;
    this.campActionDone = false;
    this.campActionLog = '';
    this.restReports = [];
    this.autoLevelSummaries = [];
    this.levelFolioHeroId = null;
    this.lastLevelSummary = null;
    this.splitStatA = null;
    this.pendingContractIdForDismiss = null;
    this.selectedHeroId = run.activeParty[0]?.id ?? null;
    this.rng = new SeededRng(run.seed + run.campfiresUsed * 557 + (run.endless?.wave ?? 0) * 83 + 91);

    if (this.endlessPit) {
      applyEndlessPitStopHeal(run);
      run.waystation = null;
      generateWaystation(run, this.rng);
    } else if (!run.waystation) {
      generateWaystation(run, this.rng);
      this.restReports = performCampfireLongRest(run);
      this.rested = true;
      if (this.getSettings?.().gameplay.autoLevelUp) {
        const living = [...run.activeParty, ...run.bench].filter((h) => h.alive);
        this.autoLevelSummaries = autoLevelUpParty(living, run.blessings, this.rng);
      }
    } else {
      this.rested = true;
    }

    this.sceneManager.setDiorama('courtyard');
    this.audio.startAmbient('fire');
    this.audio.playMusic('music:camp_town');
    this.audio.play('campfire');

    this.topBar = new TopBarUI(this.uiRoot, this.toast, {
      onMenu: () => this.router.openOverlay('PAUSE_MODAL'),
      onOpenRoster: () => this.router.openOverlay('ROSTER_DRAWER'),
    });

    this.root = document.createElement('div');
    this.root.className = 'fantasy-scene-screen';
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private statBadge(label: string, val: number): string {
    const cls = val >= 16 ? 'stat-high' : val <= 8 ? 'stat-low' : '';
    return `<span class="${cls}">${label}:${val}</span>`;
  }

  private attemptHire(contractId: string, dismissId?: string): void {
    const run = this.getRunState();
    const res = hireContract(run, contractId, this.rng, dismissId);
    if (!res.ok) {
      if (res.needsDismiss) {
        this.pendingContractIdForDismiss = contractId;
        this.render();
        return;
      }
      this.toast.show(res.error ?? 'Cannot hire mercenary.');
      return;
    }
    this.pendingContractIdForDismiss = null;
    this.audio.play('loot');
    if (res.hiredHero) {
      this.toast.show(`Recruited ${res.hiredHero.name} (Lvl ${res.hiredHero.level} ${res.hiredHero.classId.toUpperCase()})!`);
    }
    this.render();
  }

  private render(): void {
    if (!this.root) return;
    const run = this.getRunState();
    this.topBar?.syncRun(
      run,
      false,
      true,
      this.endlessPit ? `Endless Pit Stop · Wave ${run.endless?.wave ?? 1}` : `Act ${run.act} Town Waystation`,
    );

    const livingRoster = [...run.activeParty, ...run.bench].filter((h) => h.alive);
    const hero = livingRoster.find((h) => h.id === this.selectedHeroId) ?? livingRoster[0];
    if (hero) this.selectedHeroId = hero.id;

    const totalPendingLvls = livingRoster.reduce((sum, h) => sum + getPendingLevelUps(h), 0);
    const totalPendingChoices = livingRoster.reduce(
      (sum, h) => sum + h.levelUpPoints + h.pendingSpellDrafts,
      0,
    );

    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'campfire-shell fantasy-wood-frame';

    const heroBanner = document.createElement('div');
    heroBanner.className = 'scene-art-hero campfire-art';
    const actArt = ACT_BACKDROPS[run.act] ?? './assets/art/ui/camp_town_bg.png';
    heroBanner.style.backgroundImage = `linear-gradient(180deg, rgba(10,12,24,0.14) 0%, rgba(12,10,16,0.92) 100%), url('${run.act === 1 ? './assets/art/ui/camp_town_bg.png' : actArt}'), url('./assets/art/campfire_scene.png')`;

    const actionBtnHtml = this.endlessPit
      ? `<button type="button" id="cf-endless-boon" class="plaque-btn">✦ Draft Endless Boon</button>
         <button type="button" id="cf-endless-next" class="plaque-btn plaque-primary">Enter Wave ${(run.endless?.wave ?? 1)} ▶</button>`
      : `<button type="button" id="cf-leave-btn" class="plaque-btn plaque-primary">Depart Town &amp; Return to Map ▶</button>`;

    heroBanner.innerHTML = `
      <div class="scene-art-caption" style="display:flex; justify-content:space-between; align-items:flex-end; gap:12px; width:100%; flex-wrap:wrap;">
        <div>
          <span class="wax-seal gold">${this.endlessPit ? `ENDLESS PIT STOP · +35% HP HEALED` : `UNIFIED TOWN WAYSTATION · ACT ${run.act}/3 · FULL REST COMPLETE`}</span>
          <h1 class="title-font" style="margin:4px 0 2px; font-size:22px; color:var(--gold-bright);">
            ${this.endlessPit ? 'Traveling Caravan Pit Stop' : run.act === 3 ? 'Abyssal Bastion Camp & Town' : run.act === 2 ? 'Ashen Marches Town Waystation' : 'Borderland Camp & Town Waystation'}
          </h1>
          <div style="font-size:11px; color:var(--ivory);">
            ${
              this.endlessPit
                ? 'Party recovered 35% HP! Browse the Traveling Merchant, claim an Endless Boon, and launch the next wave.'
                : 'Party rested to Full HP, Spell Slots & Class Charges! Click the glowing ★ LEVEL UP! seal on any hero with enough XP.'
            }
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">${actionBtnHtml}</div>
      </div>
    `;

    heroBanner.querySelector('#cf-leave-btn')?.addEventListener('click', () => {
      run.waystation = null;
      completeMapNode(run, this.nodeId);
      this.audio.play('confirm');
      this.router.goTo('ACT_MAP');
    });
    heroBanner.querySelector('#cf-endless-boon')?.addEventListener('click', () => {
      this.audio.play('confirm');
      this.router.goTo('BLESSING_SELECT', { phase: 'endless_pit' });
    });
    heroBanner.querySelector('#cf-endless-next')?.addEventListener('click', () => {
      if (run.endless) run.endless.pitStopReady = false;
      const meta = getEndlessWaveMeta(run.endless?.wave ?? 1, run.seed);
      this.audio.play('confirm');
      this.router.goTo('STAGING', { encounterId: meta.encounterId, endless: true });
    });

    const tabBar = document.createElement('div');
    tabBar.className = 'camp-town-tabs parchment';
    const wsCount = run.waystation?.contracts.length ?? 0;
    const svcCount = run.waystation?.services.filter((s) => !s.purchased).length ?? 0;
    tabBar.innerHTML = `
      <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
        <button type="button" data-ctab="rest" class="plaque-btn ${this.tab === 'rest' ? 'selected' : ''}">
          🔥 Long Rest &amp; Level-Up Folio ${totalPendingLvls + totalPendingChoices > 0 ? `<span class="wax-seal gold" style="margin-left:4px;">${totalPendingLvls + totalPendingChoices} READY</span>` : ''}
        </button>
        <button type="button" data-ctab="tavern" class="plaque-btn ${this.tab === 'tavern' ? 'selected' : ''}">
          🍺 Town Tavern (${wsCount} Recruits)
        </button>
        <button type="button" data-ctab="outfitter" class="plaque-btn ${this.tab === 'outfitter' ? 'selected' : ''}">
          ⚔ Town Outfitter &amp; Armory (${svcCount})
        </button>
        <button type="button" id="ct-roster" class="plaque-btn">
          🎒 Roster &amp; Items [I]
        </button>
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        <span class="wax-seal gold">${run.gold} GOLD</span>
      </div>
    `;
    tabBar.querySelectorAll<HTMLButtonElement>('[data-ctab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.tab = b.dataset.ctab as CampTownTab;
        this.audio.play('blip');
        this.render();
      });
    });
    tabBar.querySelector('#ct-roster')?.addEventListener('click', () => {
      this.audio.play('blip');
      this.router.openOverlay('ROSTER_DRAWER');
    });

    const bodyHost = document.createElement('div');
    if (this.tab === 'rest') {
      this.renderRestTab(bodyHost, run, livingRoster, hero);
    } else if (this.tab === 'tavern') {
      this.renderTavernTab(bodyHost, run);
    } else {
      this.renderOutfitterTab(bodyHost, run);
    }

    shell.append(heroBanner, tabBar, bodyHost);

    // Interactive Tabletop Parchment Level-Up Folio Modal
    const folioHero = livingRoster.find((h) => h.id === this.levelFolioHeroId);
    if (folioHero) {
      this.renderLevelUpFolioModal(folioHero, run);
    }

    if (this.pendingContractIdForDismiss) {
      const backdrop = document.createElement('div');
      backdrop.className = 'center-modal-backdrop';
      const card = document.createElement('div');
      card.className = 'parchment-card parchment';
      card.innerHTML = `
        <h2 class="title-font" style="margin:0 0 6px;">Roster Full (4 Active + 2 Bench)</h2>
        <p style="font-size:11px; margin:0 0 8px;">Dismiss a hero to make space (50% Gold refund &amp; all gear returns safely to Party Pack):</p>
        <div id="cf-dis-list" style="display:flex; flex-direction:column; gap:6px;"></div>
        <div style="display:flex; justify-content:flex-end; margin-top:10px;">
          <button type="button" id="cf-dis-cancel" class="retro-btn parchment-btn">Cancel</button>
        </div>
      `;
      const list = card.querySelector('#cf-dis-list')!;
      [...run.activeParty, ...run.bench].forEach((rh) => {
        const refund = calculateSeveranceRefund(rh);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'retro-btn parchment-btn';
        btn.textContent = `Dismiss ${rh.name} (Lvl ${rh.level} ${rh.classId.toUpperCase()}) · +${refund}G & Return Gear`;
        btn.addEventListener('click', () => this.attemptHire(this.pendingContractIdForDismiss!, rh.id));
        list.appendChild(btn);
      });
      card.querySelector('#cf-dis-cancel')?.addEventListener('click', () => {
        this.pendingContractIdForDismiss = null;
        this.render();
      });
      backdrop.appendChild(card);
      this.root.appendChild(backdrop);
    }

    this.root.appendChild(shell);
  }

  private renderSubclassPill(h: HeroCharacter): string {
    const tip = getSubclassTooltip(h).replace(/"/g, '&quot;');
    if (!h.subclassName || h.subclassOrigin === 'unbound') {
      return `<span class="sub-badge sub-badge-none" data-tip-title="No Subclass" data-tip="${tip}">No Subclass</span>`;
    }
    return `<span class="sub-badge sub-badge-clean" data-tip-title="${h.subclassName.replace(/"/g, '&quot;')}" data-tip="${tip}">${h.subclassName}</span>`;
  }

  private renderRestTab(
    host: HTMLElement,
    run: RunState,
    livingRoster: HeroCharacter[],
    _hero: HeroCharacter | undefined,
  ): void {
    const main = document.createElement('div');
    main.className = 'campfire-main-split';

    const anyPendingAuto = livingRoster.some(
      (h) => getPendingLevelUps(h) > 0 || h.levelUpPoints > 0 || h.pendingSpellDrafts > 0,
    );
    const autoEnabled = Boolean(this.getSettings?.().gameplay.autoLevelUp);

    const desk = document.createElement('div');
    desk.className = 'campfire-desk parchment';
    desk.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; padding-bottom:8px; margin-bottom:10px; border-bottom:1.5px solid #000000;">
        <div>
          <div class="title-font" style="font-size:22px;">Party Chronicle &amp; Level-Up Desk</div>
          <div style="font-size:13.5px; color:#000000;">Heroes level up strictly by earning <strong>XP</strong> from battles &amp; events. Click the glowing <strong>★ LEVEL UP!</strong> seal on any ready hero card!</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <label style="display:flex; align-items:center; gap:5px; font-size:12.5px; cursor:pointer; padding:4px 8px; border:1.5px solid #000000; border-radius:4px; background:rgba(255,252,246,0.8);">
            <input type="checkbox" id="cf-auto-lvl-toggle" ${autoEnabled ? 'checked' : ''} />
            <span>Auto-Level on Arrival</span>
          </label>
          ${
            anyPendingAuto
              ? `<button type="button" id="cf-auto-lvl-all" class="plaque-btn plaque-primary" style="padding:5px 11px; font-size:12.5px;">⚡ Auto Level-Up Ready</button>`
              : ''
          }
        </div>
      </div>
      <div class="camp-hero-cards-grid" id="cf-hero-cards"></div>
    `;

    desk.querySelector('#cf-auto-lvl-toggle')?.addEventListener('change', (e) => {
      const s = this.getSettings?.();
      if (s && this.commitSettings) {
        s.gameplay.autoLevelUp = (e.target as HTMLInputElement).checked;
        this.commitSettings(s);
        this.audio.play('blip');
        this.toast.show(
          s.gameplay.autoLevelUp
            ? 'Auto Level-Up enabled (automatically spends earned XP levels on arrival).'
            : 'Auto Level-Up disabled (manual folio mode).',
        );
      }
    });

    desk.querySelector('#cf-auto-lvl-all')?.addEventListener('click', () => {
      const summaries = autoLevelUpParty(livingRoster, run.blessings, this.rng);
      if (summaries.length > 0) {
        this.autoLevelSummaries = [...this.autoLevelSummaries, ...summaries];
        this.audio.play('nat20');
        const msg = summaries
          .map((s) => `${s.heroName}: ${s.picks.length > 0 ? s.picks.join(', ') : `Lv.${s.newLevel}`}`)
          .join(' · ');
        this.toast.show(`Auto Level-Up applied! ${msg}`);
        this.render();
      }
    });

    const grid = desk.querySelector('#cf-hero-cards')!;
    for (const h of livingRoster) {
      const sheet = computeEffectiveSheet(h, run.blessings);
      const beh = computeBehaviorBar(h);
      const pendLvls = getPendingLevelUps(h);
      const nextXp = getNextLevelXp(h.level);
      const xpLabel = h.level >= 12 ? 'MAX LVL' : `${h.xp}/${nextXp} XP`;
      const hasDrafts = h.levelUpPoints > 0 || h.pendingSpellDrafts > 0;
      const card = document.createElement('div');
      card.className = `candidate-card parchment ${h.isLegendary ? 'legendary-hero-card' : ''}`;
      card.innerHTML = `
        <div class="cand-head">
          <div class="cand-portrait" data-p></div>
          <div style="flex:1; min-width:0;">
            <div class="title-font" style="font-size:13.5px; word-break:break-word;">${h.isLegendary ? '👑 ' : ''}${h.name} · ${getHeroClassSummary(h)}</div>
            <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center; margin-top:2px;">
              <span style="font-size:10.5px;">${h.raceName}</span>
              ${this.renderSubclassPill(h)}
            </div>
          </div>
          ${
            pendLvls > 0
              ? `<button type="button" class="wax-seal gold level-up-glow-btn" data-lvlup>★ LEVEL UP!</button>`
              : hasDrafts
                ? `<button type="button" class="wax-seal emerald level-up-glow-btn" data-folio>OPEN FOLIO</button>`
                : `<button type="button" class="retro-btn parchment-btn" data-folio>Folio / AI</button>`
          }
        </div>
        ${h.isLegendary && h.epithet ? `<div style="font-size:10px; font-weight:700;">${h.epithet}${h.bonusFeat ? ` · ★ ${h.bonusFeat}` : ''}</div>` : ''}
        <div style="font-size:11px;">
          <strong>HP:</strong> ${h.currentHp}/${sheet.maxHp} · <strong>AC:</strong> ${sheet.ac} · <strong>XP:</strong> ${xpLabel}
        </div>
        <div class="stat-grid-6">
          ${this.statBadge('STR', sheet.stats.str)}
          ${this.statBadge('DEX', sheet.stats.dex)}
          ${this.statBadge('CON', sheet.stats.con)}
          ${this.statBadge('INT', sheet.stats.int)}
          ${this.statBadge('WIS', sheet.stats.wis)}
          ${this.statBadge('CHA', sheet.stats.cha)}
        </div>
        <div class="ai-bias-row">
          <span class="ai-bias-lbl">AI Bias:</span>
          <div class="ai-bias-group">
            ${(['aggressive', 'balanced', 'protective'] as AiBias[])
              .map(
                (b) =>
                  `<button type="button" data-bias="${b}" class="bias-pill ${h.aiBias === b ? 'active' : ''}">${b.charAt(0).toUpperCase() + b.slice(1)}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="ai-bias-row" style="margin-top:3px; flex-wrap:wrap;" title="Control how frequently this hero uses their Off-Hand weapon in combat">
          <span class="ai-bias-lbl" style="white-space:nowrap;">🗡 Off-Hand${h.equipment.offhand ? ` (${h.equipment.offhand.name.slice(0, 14)})` : ''}:</span>
          <div class="ai-bias-group">
            ${(
              [
                ['never', 'Off'],
                ['rare', 'Rare'],
                ['balanced', '50%'],
                ['often', 'Often'],
                ['always', 'Always'],
              ] as Array<[OffhandFreq, string]>
            )
              .map(
                ([freq, lbl]) =>
                  `<button type="button" data-offhand="${freq}" class="bias-pill ${(h.offhandFreq ?? 'balanced') === freq ? 'active' : ''}">${lbl}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="behavior-bar" style="margin-top:3px;">
          <div class="seg-offense" style="width:${beh.offensePct}%"></div>
          <div class="seg-support" style="width:${beh.supportPct}%"></div>
          <div class="seg-defense" style="width:${beh.defensePct}%"></div>
        </div>
      `;

      const set = getSpriteSet(h.visualKind);
      const pc = document.createElement('canvas');
      pc.width = 32;
      pc.height = 32;
      pc.className = 'pixelated';
      pc.style.width = '100%';
      pc.style.height = '100%';
      pc.getContext('2d')!.drawImage(set.portrait, 0, 0);
      card.querySelector('[data-p]')?.appendChild(pc);

      card.querySelector('[data-lvlup]')?.addEventListener('click', () => {
        this.lastLevelSummary = null;
        this.levelFolioHeroId = h.id;
        this.splitStatA = null;
        this.audio.play('blip');
        this.render();
      });
      card.querySelector('[data-folio]')?.addEventListener('click', () => {
        if (h.levelUpPoints > 0 && h.draftedFeatIds.length === 0) {
          h.draftedFeatIds = draftFeatOptionsForHero(h, this.rng);
        }
        if (h.pendingSpellDrafts > 0 && h.draftedSpellIds.length === 0) {
          h.draftedSpellIds = draftSpellOptionsForHero(h, this.rng);
        }
        this.lastLevelSummary = null;
        this.levelFolioHeroId = h.id;
        this.splitStatA = null;
        this.audio.play('blip');
        this.render();
      });
      card.querySelectorAll<HTMLButtonElement>('[data-bias]').forEach((bb) => {
        bb.addEventListener('click', () => {
          setHeroAiBias(h, bb.dataset.bias as AiBias);
          this.audio.play('blip');
          this.render();
        });
      });
      card.querySelectorAll<HTMLButtonElement>('[data-offhand]').forEach((ob) => {
        ob.addEventListener('click', () => {
          const freq = ob.dataset.offhand as OffhandFreq;
          setHeroOffhandFreq(h, freq);
          this.audio.play('blip');
          this.toast.show(`${h.name} off-hand usage set to ${ob.textContent}.`);
          this.render();
        });
      });

      grid.appendChild(card);
    }

    const rightCol = document.createElement('div');
    rightCol.className = 'campfire-side parchment';
    const restSummaryHtml = this.rested
      ? this.restReports
          .map(
            (r) =>
              `<div style="font-size:14px; padding:4px 0;">
                <strong>${r.heroName}</strong>: Full HP, Spell Slots &amp; Charges restored${r.earnedInteractiveLevel ? ' · <span style="color:#6d3b00; font-weight:700;">★ LEVEL UP READY!</span>' : ''}
              </div>`,
          )
          .join('')
      : `<div style="font-size:14px; color:var(--ink-muted);">Click <strong>Take Long Rest</strong> above to restore 100% HP, refresh all Spell Slots &amp; Class Charges, and prepare your heroes!</div>`;

    const autoSummaryHtml =
      this.autoLevelSummaries.length > 0
        ? `<div style="margin-top:8px; padding-top:6px; border-top:1.5px solid #000000;">
            <div style="font-size:13px; font-weight:700; margin-bottom:4px;">⚡ Auto Level-Up Picks</div>
            ${this.autoLevelSummaries
              .map(
                (s) =>
                  `<div style="font-size:13px; padding:2px 0;">
                    <strong>${s.heroName}</strong> (Lv.${s.newLevel}${s.hpGained > 0 ? `, +${s.hpGained} HP` : ''}): ${s.picks.length > 0 ? s.picks.join(' · ') : 'Class features unlocked'}
                  </div>`,
              )
              .join('')}
          </div>`
        : '';

    rightCol.innerHTML = `
      <h3 class="title-font" style="margin:0 0 6px; font-size:20px;">Long Rest Chronicle</h3>
      <div style="margin-bottom:14px;">${restSummaryHtml}${autoSummaryHtml}</div>
      <h3 class="title-font" style="margin:10px 0 6px; font-size:20px; padding-top:4px;">Camp Action (1 / Sanctuary)</h3>
      <div id="cf-actions" style="display:flex; flex-direction:column; gap:6px;"></div>
    `;

    const actBox = rightCol.querySelector('#cf-actions')!;
    if (this.campActionDone) {
      actBox.innerHTML = `<div class="event-result-box passed" style="font-size:14px;"><strong>Complete:</strong> ${this.campActionLog}</div>`;
    } else {
      const actions: Array<{ id: 'sharpen' | 'briefing' | 'forage'; label: string; desc: string }> = [
        { id: 'sharpen', label: 'Sharpen Blades', desc: 'Oil of Sharpness (+2 Atk/Dmg) on all active heroes next fight.' },
        { id: 'briefing', label: 'Tactical Briefing', desc: `Refill DM Inspiration Auto-Safety Net to ${run.inspiration.max}/${run.inspiration.max}.` },
        { id: 'forage', label: 'Forage & Brew', desc: 'Brew +1 Potion of Healing into Pouch and gather +10 Gold.' },
      ];
      for (const a of actions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'event-choice-btn';
        b.innerHTML = `<strong style="font-size:16px;">${a.label}</strong><div style="font-size:13.5px; color:var(--ink-muted);">${a.desc}</div>`;
        b.addEventListener('click', () => {
          this.campActionLog = performCampAction(run, a.id, this.rng);
          this.campActionDone = true;
          this.audio.play('confirm');
          this.toast.show(this.campActionLog);
          this.render();
        });
        actBox.appendChild(b);
      }
    }

    main.append(desk, rightCol);
    host.appendChild(main);
  }

  private renderLevelUpFolioModal(h: HeroCharacter, run: RunState): void {
    if (!this.root) return;
    const sheet = computeEffectiveSheet(h, run.blessings);
    const spellDropsUsed = run.waystation?.spellDropsUsed ?? 0;
    const canDropSpell = spellDropsUsed < 1 && h.preparedSpellIds.length > 1;
    const backdrop = document.createElement('div');
    backdrop.className = 'center-modal-backdrop';

    const card = document.createElement('div');
    card.className = 'parchment-card parchment level-folio-modal';
    card.style.maxWidth = '780px';
    card.style.width = '94vw';
    card.style.maxHeight = '88vh';
    card.style.overflowY = 'auto';

    const unlockHtml =
      this.lastLevelSummary && this.lastLevelSummary.newLevel === h.level
        ? `<div class="event-result-box passed" style="margin-bottom:10px; font-size:14.5px;">
            <strong>Level ${h.level} Reached!</strong> Automatic HP Gain: <strong>+${this.lastLevelSummary.hpGained} Max HP</strong> (now ${sheet.maxHp})
            ${this.lastLevelSummary.autoUnlocks.length > 0 ? `<br/><strong>Unlocks:</strong> ${this.lastLevelSummary.autoUnlocks.join(' · ')}` : ''}
          </div>`
        : '';

    const featChoices = (h.draftedFeatIds.length > 0 ? h.draftedFeatIds : draftFeatOptionsForHero(h, this.rng))
      .map((fid) => CAMP_FEAT_POOL.find((f) => f.id === fid))
      .filter(Boolean);

    const spellChoices = (h.draftedSpellIds.length > 0 ? h.draftedSpellIds : draftSpellOptionsForHero(h, this.rng))
      .map((sid) => SPELLS[sid])
      .filter(Boolean);

    const pendLvls = getPendingLevelUps(h);
    const mcOptions: AnyClassId[] = h.secondaryClassId
      ? [h.secondaryClassId]
      : ALL_CLASS_IDS.filter((cid) => cid !== h.classId);

    const primaryPreview = pendLvls > 0 ? previewNextLevelUnlocks(h) : null;
    const primaryAsiNote = primaryPreview
      ? primaryPreview.grantsAsi
        ? '<strong>5e ASI / Feat Level!</strong>'
        : primaryPreview.nextAsiClassLevel
          ? `No ASI this level (next ${h.classId.toUpperCase()} ASI at Class Lv.${primaryPreview.nextAsiClassLevel})`
          : 'No further ASI levels'
      : '';
    const primaryPreviewText = primaryPreview
      ? `+${primaryPreview.hpGain} Max HP${primaryPreview.unlocks.length > 0 ? ` · ${primaryPreview.unlocks.join(' · ')}` : ''} · ${primaryAsiNote}`
      : '';

    const pendingLevelHtml =
      pendLvls > 0
        ? `
      <div class="folio-panel-box" style="background:rgba(160,108,24,0.1);">
        <div class="folio-section-label">Pending Level-Up (${pendLvls} Available) — Advance Primary Class or Multiclass</div>
        <div style="font-size:13.5px; color:var(--ink-muted); margin-bottom:6px;">
          <strong>Next ${h.classId.toUpperCase()} Level (Class Lv.${primaryPreview?.nextClassLevel ?? h.level + 1}):</strong> ${primaryPreviewText}
        </div>
        <div style="font-size:13px; color:var(--ink-muted); margin-bottom:8px;">
          D&amp;D 5e Rules: Ability Score Improvements / Feats unlock strictly at <strong>Class Levels 4, 8, 12</strong> (<strong>Fighter 6</strong>, <strong>Rogue 10</strong>) — multiclassing follows individual class level.
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <button type="button" id="lf-adv-primary" class="retro-btn primary">
            Advance ${h.classId.toUpperCase()} (+1 Lvl)
          </button>
          <span style="font-size:14px; font-weight:700; color:var(--ink-muted);">— or —</span>
          <select id="lf-mc-select" class="retro-select">
            ${mcOptions
              .map(
                (cid) =>
                  `<option value="${cid}">${cid.charAt(0).toUpperCase() + cid.slice(1)}${h.secondaryClassId === cid ? ` (Lvl ${(h.secondaryClassLevel ?? 0) + 1})` : ' (Lvl 1 Dip)'}</option>`,
              )
              .join('')}
          </select>
          <button type="button" id="lf-adv-mc" class="retro-btn parchment-btn" style="font-weight:700;">
            ${h.secondaryClassId ? 'Advance Multiclass' : 'Multiclass (+1 Lvl)'}
          </button>
        </div>
      </div>`
        : '';

    const canAutoHero = pendLvls > 0 || h.levelUpPoints > 0 || h.pendingSpellDrafts > 0;
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-bottom:8px; margin-bottom:10px;">
        <div>
          <span class="ribbon-banner">Tabletop Level-Up Folio</span>
          <h2 class="title-font" style="margin:3px 0 0; font-size:26px;">${h.isLegendary ? '👑 ' : ''}${h.name} — ${getHeroClassSummary(h)} (${getHeroSubclassLabel(h)})</h2>
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          ${canAutoHero ? `<button type="button" id="lf-auto-pick" class="retro-btn parchment-btn" style="font-weight:700;">⚡ Auto-Pick Optimal</button>` : ''}
          <button type="button" id="lf-close" class="retro-btn primary">Done &amp; Seal Folio</button>
        </div>
      </div>
      ${unlockHtml}
      ${pendingLevelHtml}

      <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:12px; font-size:15px;">
        <span><strong>Max HP:</strong> ${sheet.maxHp}</span>
        <span><strong>AC:</strong> ${sheet.ac}</span>
        <span><strong>Proficiency:</strong> +${sheet.profBonus}</span>
        <span><strong>Spell DC:</strong> ${sheet.spellSaveDc}</span>
        ${h.levelUpPoints > 0 ? `<span><strong>ASI / Feat Drafts:</strong> ${h.levelUpPoints}</span>` : ''}
        ${isHeroCaster(h) ? `<span><strong>Spell Scrolls:</strong> ${h.pendingSpellDrafts}</span>` : ''}
      </div>

      ${
        h.levelUpPoints > 0
          ? `
        <div class="folio-panel-box">
          <div class="folio-section-label">Ability Score Improvement / Feat (5e Class Levels 4, 8, 12 · Fighter 6 · Rogue 10) — ${h.levelUpPoints} Remaining</div>
          <div style="font-size:14px; color:var(--ink-muted); margin-bottom:6px;">
            Choose <strong>+2 to one stat</strong>, <strong>+1 / +1 to two stats</strong>${this.splitStatA ? ` (picked +1 ${this.splitStatA.toUpperCase()} — pick 2nd stat!)` : ''}, or draft <strong>1 of 3 D&amp;D Feats</strong>:
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;" id="lf-plus2"></div>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;" id="lf-split"></div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:8px;" id="lf-feats"></div>
        </div>`
          : ''
      }

      ${
        isHeroCaster(h)
          ? `
        <div class="folio-panel-box">
          <div class="folio-section-label">Spellbook &amp; Prepared Scroll Draft (${h.pendingSpellDrafts} Pick${h.pendingSpellDrafts === 1 ? '' : 's'} Left)</div>
          ${
            h.pendingSpellDrafts > 0 && spellChoices.length > 0
              ? `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:8px; margin:6px 0 8px;" id="lf-spell-draft"></div>`
              : `<div style="font-size:14px; color:var(--ink-muted); margin:4px 0 6px;">All new spells drafted for this level.</div>`
          }
          <div style="font-size:14px; font-weight:700; margin-top:8px;">
            Prepared Spells — ${
              spellDropsUsed >= 1
                ? `<span class="pencil-accent-red">1/1 spell dropped this Town visit (limit reached)</span>`
                : `Click × to drop 1 spell this Town visit (${spellDropsUsed}/1 used)`
            }:
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;" id="lf-prepared"></div>
        </div>`
          : ''
      }

      <div class="folio-panel-box">
        <div class="folio-section-label">AI Tactical Bias</div>
        <div style="display:flex; gap:8px; margin-top:6px;" id="lf-bias">
          ${(['aggressive', 'balanced', 'protective'] as AiBias[])
            .map(
              (b) =>
                `<button type="button" data-lbias="${b}" class="plaque-btn ${h.aiBias === b ? 'selected' : ''}" style="flex:1; justify-content:center;">${b.charAt(0).toUpperCase() + b.slice(1)}</button>`,
            )
            .join('')}
        </div>
      </div>
    `;

    card.querySelector('#lf-auto-pick')?.addEventListener('click', () => {
      const summary = autoLevelUpHero(h, run.blessings, this.rng);
      this.autoLevelSummaries.push(summary);
      this.splitStatA = null;
      this.audio.play('nat20');
      this.toast.show(
        `${h.name} auto-leveled to Lv.${summary.newLevel}: ${summary.picks.length > 0 ? summary.picks.join(', ') : 'Class features unlocked'}!`,
      );
      this.render();
    });

    card.querySelector('#lf-close')?.addEventListener('click', () => {
      this.levelFolioHeroId = null;
      this.splitStatA = null;
      this.render();
    });

    card.querySelector('#lf-adv-primary')?.addEventListener('click', () => {
      const res = applyInteractiveLevelUp(h, run.blessings, this.rng);
      if (res.leveled) {
        this.lastLevelSummary = {
          hpGained: res.hpGained,
          newLevel: res.newLevel,
          autoUnlocks: res.autoUnlocks,
        };
        this.splitStatA = null;
        this.audio.play('nat20');
        this.toast.show(`${h.name} reached ${getHeroClassSummary(h)}! (+${res.hpGained} Max HP)`);
        this.render();
      }
    });

    card.querySelector('#lf-adv-mc')?.addEventListener('click', () => {
      const targetClass = card.querySelector<HTMLSelectElement>('#lf-mc-select')?.value as AnyClassId | undefined;
      if (!targetClass) return;
      const res = applyInteractiveLevelUp(h, run.blessings, this.rng, targetClass);
      if (res.leveled) {
        this.lastLevelSummary = {
          hpGained: res.hpGained,
          newLevel: res.newLevel,
          autoUnlocks: res.autoUnlocks,
        };
        this.splitStatA = null;
        this.audio.play('nat20');
        this.toast.show(`${h.name} multiclassed: ${getHeroClassSummary(h)}! (+${res.hpGained} Max HP)`);
        this.render();
      }
    });

    if (h.levelUpPoints > 0) {
      const p2Host = card.querySelector('#lf-plus2')!;
      const spHost = card.querySelector('#lf-split')!;
      const statKeys: AbilityScore[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
      for (const sk of statKeys) {
        const b2 = document.createElement('button');
        b2.type = 'button';
        b2.className = 'retro-btn primary';
        b2.disabled = h.stats[sk] >= 20;
        b2.textContent = `+2 ${sk.toUpperCase()} (${h.stats[sk]})`;
        b2.addEventListener('click', () => {
          if (spendLevelUpStat(h, sk, run.blessings)) {
            this.splitStatA = null;
            this.audio.play('confirm');
            this.toast.show(`${h.name}: +2 ${sk.toUpperCase()}!`);
            this.render();
          }
        });
        p2Host.appendChild(b2);

        const bs = document.createElement('button');
        bs.type = 'button';
        bs.className = `retro-btn ${this.splitStatA === sk ? 'active' : 'parchment-btn'}`;
        bs.disabled = h.stats[sk] >= 20;
        bs.textContent = `+1 ${sk.toUpperCase()}`;
        bs.addEventListener('click', () => {
          if (!this.splitStatA) {
            this.splitStatA = sk;
            this.audio.play('blip');
            this.render();
          } else if (this.splitStatA === sk) {
            this.splitStatA = null;
            this.render();
          } else if (spendAsiSplit(h, this.splitStatA, sk, run.blessings)) {
            const first = this.splitStatA;
            this.splitStatA = null;
            this.audio.play('confirm');
            this.toast.show(`${h.name}: +1 ${first.toUpperCase()} / +1 ${sk.toUpperCase()}!`);
            this.render();
          }
        });
        spHost.appendChild(bs);
      }

      const fHost = card.querySelector('#lf-feats')!;
      for (const f of featChoices) {
        if (!f) continue;
        const fc = document.createElement('button');
        fc.type = 'button';
        fc.className = 'event-choice-btn';
        fc.innerHTML = `<strong style="font-size:11.5px; color:#5a2810;">★ ${f.label}</strong><div style="font-size:10px; color:var(--ink-muted); margin-top:2px;">${f.summary}</div>`;
        fc.addEventListener('click', () => {
          if (spendLevelUpFeat(h, f.id, run.blessings)) {
            this.audio.play('nat20');
            this.toast.show(`${h.name} mastered Feat: ${f.label}!`);
            this.render();
          }
        });
        fHost.appendChild(fc);
      }
    }

    if (isHeroCaster(h)) {
      const sdHost = card.querySelector('#lf-spell-draft');
      if (sdHost && h.pendingSpellDrafts > 0) {
        for (const sp of spellChoices) {
          if (!sp) continue;
          const sc = document.createElement('button');
          sc.type = 'button';
          sc.className = 'event-choice-btn';
          sc.innerHTML = `<strong style="font-size:11.5px;">📜 ${sp.name} (L${sp.slotLevel})</strong><div style="font-size:10px; color:var(--ink-muted); margin-top:2px;">${sp.description}</div>`;
          sc.addEventListener('click', () => {
            if (learnDraftedSpell(h, sp.id)) {
              this.audio.play('confirm');
              this.toast.show(`${h.name} inscribed ${sp.name}!`);
              this.render();
            }
          });
          sdHost.appendChild(sc);
        }
      }
      const prepHost = card.querySelector('#lf-prepared');
      if (prepHost) {
        for (const sid of h.preparedSpellIds) {
          const sp = SPELLS[sid];
          if (!sp) continue;
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'retro-btn parchment-btn';
          pill.textContent = canDropSpell ? `${sp.name} (L${sp.slotLevel}) ×` : `${sp.name} (L${sp.slotLevel})`;
          pill.disabled = !canDropSpell;
          if (spellDropsUsed >= 1) {
            pill.dataset.tip = 'You can only drop 1 spell from your spellbook per Town visit.';
          }
          pill.addEventListener('click', () => {
            const res = dropSpellInTown(run, h, sid);
            if (res.ok) {
              this.audio.play('blip');
              this.toast.show(`Dropped ${sp.name} from ${h.name}'s spellbook (1/1 drop used this Town visit).`);
              this.render();
            } else {
              this.toast.show(res.error ?? 'You can only drop 1 spell per Town visit.');
            }
          });
          prepHost.appendChild(pill);
        }
      }
    }

    card.querySelectorAll<HTMLButtonElement>('[data-lbias]').forEach((b) => {
      b.addEventListener('click', () => {
        setHeroAiBias(h, b.dataset.lbias as AiBias);
        this.audio.play('blip');
        this.render();
      });
    });

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }

  private renderTavernTab(host: HTMLElement, run: RunState): void {
    const ws = run.waystation;
    if (!ws) return;

    const wrap = document.createElement('div');
    wrap.className = 'parchment';
    wrap.style.padding = '12px 14px';

    const rerollCost = getRerollCost(run);

    wrap.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-bottom:8px; margin-bottom:10px;">
        <div>
          <div class="title-font" style="font-size:22px;">Town Tavern — 12-Class Mercenary Board</div>
          <div style="font-size:14px; color:var(--ink-muted);">Recruits roll across all 12 classes with authentic class subclasses—plus rare named <strong>Legendary Recruits</strong> carrying a Bonus Feat!</div>
        </div>
        <button type="button" id="ct-reroll" class="retro-btn parchment-btn" ${run.gold < rerollCost ? 'disabled' : ''}>
          Reroll Tavern (${rerollCost === 0 ? '1 Free' : `${rerollCost}G`})
        </button>
      </div>
      <div class="camp-tavern-grid" id="ct-contracts"></div>
      <div style="margin-top:14px; padding-top:6px;">
        <div style="font-size:15px; font-weight:700; margin-bottom:5px;">Active Party (${run.activeParty.length}/4) &amp; Bench (${run.bench.length}/2)</div>
        <div class="camp-roster-row" id="ct-roster-row"></div>
      </div>
    `;

    wrap.querySelector('#ct-reroll')?.addEventListener('click', () => {
      if (rerollWaystation(run, this.rng)) {
        this.audio.play('dice');
        this.render();
      }
    });

    const cGrid = wrap.querySelector('#ct-contracts')!;
    ws.contracts.forEach((c) => {
      const h = c.hero;
      const beh = computeBehaviorBar(h);
      const bg = BACKGROUNDS[h.background];
      const trait = TRAITS[h.trait];
      const card = document.createElement('div');
      card.className = `candidate-card parchment ${h.isLegendary ? 'legendary-hero-card' : ''}`;
      card.innerHTML = `
        ${
          h.isLegendary
            ? `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:3px;">
                 <span class="wax-seal gold">👑 LEGENDARY RECRUIT</span>
                 ${h.bonusFeat ? `<span style="font-size:9.5px; font-weight:800; color:#6d4400;">★ +1 Bonus Feat: ${h.bonusFeat}</span>` : ''}
               </div>`
            : ''
        }
        <div class="cand-head">
          <div class="cand-portrait"></div>
          <div style="flex:1; min-width:0;">
            <div class="title-font" style="font-size:12.5px;">${h.name} · Lvl ${h.level} ${h.classId.toUpperCase()}</div>
            ${h.isLegendary && h.epithet ? `<div style="font-size:9.5px; font-style:italic; color:#6d4400; font-weight:700;">${h.epithet}</div>` : ''}
            <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center; margin-top:2px;">
              <span style="font-size:9.5px; color:var(--ink-muted);">${h.raceName}</span>
              ${this.renderSubclassPill(h)}
            </div>
          </div>
          <span class="wax-seal gold">${c.costGold}G</span>
        </div>
        ${h.isLegendary && h.signatureQuirk ? `<div style="font-size:9.5px; color:#5a3300; background:rgba(245,196,67,0.16); padding:3px 6px; border-radius:4px;"><em>Quirk:</em> ${h.signatureQuirk}</div>` : ''}
        <div style="font-size:10px;"><strong>HP:</strong> ${h.maxHp} · <strong>AC:</strong> ${h.baseAc} · <strong>Trait:</strong> <span data-kw="${h.trait}">${trait.name}</span> · ${alignmentLabel(h.alignment)}</div>
        <div style="font-size:9.5px;"><strong>Bg:</strong> ${bg.name} (${bg.perkLabel})</div>
        <div class="stat-grid-6">
          ${this.statBadge('STR', h.stats.str)}
          ${this.statBadge('DEX', h.stats.dex)}
          ${this.statBadge('CON', h.stats.con)}
          ${this.statBadge('INT', h.stats.int)}
          ${this.statBadge('WIS', h.stats.wis)}
          ${this.statBadge('CHA', h.stats.cha)}
        </div>
        <div class="behavior-bar">
          <div class="seg-offense" style="width:${beh.offensePct}%"></div>
          <div class="seg-support" style="width:${beh.supportPct}%"></div>
          <div class="seg-defense" style="width:${beh.defensePct}%"></div>
        </div>
        <div style="display:flex; gap:5px; margin-top:4px;">
          <button type="button" class="retro-btn ${c.pinned ? 'active' : 'parchment-btn'}" data-pin style="flex:1;">${c.pinned ? 'Pinned' : 'Pin'}</button>
          <button type="button" class="retro-btn primary" data-hire style="flex:2;" ${run.gold < c.costGold ? 'disabled' : ''}>Hire (${c.costGold}G)</button>
        </div>
      `;
      const set = getSpriteSet(h.visualKind);
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 32;
      pCanvas.height = 32;
      pCanvas.className = 'pixelated';
      pCanvas.style.width = '100%';
      pCanvas.style.height = '100%';
      pCanvas.getContext('2d')!.drawImage(set.portrait, 0, 0);
      card.querySelector('.cand-portrait')?.appendChild(pCanvas);

      card.querySelector('[data-pin]')?.addEventListener('click', () => {
        togglePinContract(run, c.id);
        this.audio.play('blip');
        this.render();
      });
      card.querySelector('[data-hire]')?.addEventListener('click', () => this.attemptHire(c.id));
      cGrid.appendChild(card);
    });

    const rRow = wrap.querySelector('#ct-roster-row')!;
    const allRoster: Array<{ hero: HeroCharacter; zone: 'ACTIVE' | 'BENCH'; idx: number }> = [
      ...run.activeParty.map((hero, idx) => ({ hero, zone: 'ACTIVE' as const, idx })),
      ...run.bench.map((hero, idx) => ({ hero, zone: 'BENCH' as const, idx })),
    ];
    for (const item of allRoster) {
      const rh = item.hero;
      const refund = calculateSeveranceRefund(rh);
      const chip = document.createElement('div');
      chip.className = 'camp-roster-chip';
      chip.innerHTML = `
        <div><strong>[${item.zone === 'ACTIVE' ? `A${item.idx + 1}` : `B${item.idx + 1}`}] ${rh.isLegendary ? '👑 ' : ''}${rh.name}</strong> · L${rh.level} ${rh.classId.toUpperCase()} (${rh.currentHp}/${rh.maxHp})</div>
        <div style="display:flex; gap:4px;">
          ${item.zone === 'BENCH' && run.activeParty.length > 0 ? `<button type="button" class="retro-btn parchment-btn" data-swap style="font-size:9px; padding:2px 6px;">Swap Active</button>` : ''}
          ${allRoster.length > 1 ? `<button type="button" class="retro-btn parchment-btn" data-dis style="font-size:9px; padding:2px 6px;">Dismiss (+${refund}G)</button>` : ''}
        </div>
      `;
      chip.querySelector('[data-swap]')?.addEventListener('click', () => {
        swapActiveBench(run, run.activeParty.length - 1, item.idx);
        this.audio.play('equip');
        this.toast.show(`${rh.name} moved to Active Party!`);
        this.render();
      });
      chip.querySelector('[data-dis]')?.addEventListener('click', () => {
        const res = dismissHero(run, rh.id);
        if (res.ok) {
          this.audio.play('loot');
          this.toast.show(`Dismissed ${rh.name} (+${res.refund}G, ${res.strippedCount} gear returned to Pack).`);
          this.render();
        }
      });
      rRow.appendChild(chip);
    }

    host.appendChild(wrap);
  }

  private renderOutfitterTab(host: HTMLElement, run: RunState): void {
    const ws = run.waystation;
    if (!ws) return;

    const beltUsed = run.consumableBelt.filter(Boolean).length;
    const outfitterRerollCost = getOutfitterRerollCost(run);
    const wrap = document.createElement('div');
    wrap.className = 'parchment';
    wrap.style.padding = '12px 14px';
    wrap.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-bottom:8px; margin-bottom:10px;">
        <div>
          <div class="title-font" style="font-size:22px;">Town Outfitter &amp; Armory</div>
          <div style="font-size:14px; color:var(--ink-muted);">Guaranteed Stock: <strong>1 Weapon · 1 Off-Hand · 1 Armor · 3 Attunements</strong> + <strong>Act ${run.mode === 'endless' ? 'III+' : run.act} Static Healing Potion</strong> &amp; Scrolls (Pouch: <strong>${beltUsed}/4</strong>).</div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" id="ct-outfitter-reroll" class="retro-btn parchment-btn" ${run.gold < outfitterRerollCost ? 'disabled' : ''}>
            Reroll Outfitter (${outfitterRerollCost === 0 ? '1 Free' : `${outfitterRerollCost}G`})
          </button>
          <button type="button" id="ct-open-items" class="retro-btn parchment-btn">Equip Gear &amp; Quick-Belts [I]</button>
        </div>
      </div>
      <div class="camp-outfitter-grid" id="ct-services"></div>
      <div style="margin-top:14px; padding-top:6px;">
        <div style="font-size:15px; font-weight:700; margin-bottom:5px;">Sell Spare Gear from Party Pack (${run.blessings.includes('waukeen_gilded_tide') ? '100% Waukeen Value' : '+50% Gold'})</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;" id="ct-sell-row"></div>
      </div>
    `;
    wrap.querySelector('#ct-outfitter-reroll')?.addEventListener('click', () => {
      if (rerollOutfitter(run, this.rng)) {
        this.audio.play('dice');
        this.toast.show('Outfitter shelves restocked! (1 Weapon · 1 Off-Hand · 1 Armor · 3 Attunements)');
        this.render();
      }
    });
    wrap.querySelector('#ct-open-items')?.addEventListener('click', () => {
      this.audio.play('blip');
      this.router.openOverlay('ROSTER_DRAWER');
    });

    const sHost = wrap.querySelector('#ct-services')!;
    for (const svc of ws.services) {
      const itemDef = svc.itemId ? ITEMS_BY_ID[svc.itemId] : null;
      const isLeg = itemDef?.rarity === 'legendary';
      let profTagHtml = '';
      if (itemDef?.proficiencyReq && !itemDef.universalMastery) {
        const profHeroes = run.activeParty.filter((h) => h.proficiencies.includes(itemDef.proficiencyReq!));
        profTagHtml =
          profHeroes.length > 0
            ? `<span class="prof-badge-ok">✓ Proficient: ${profHeroes.map((h) => h.name).join(', ')}</span>`
            : `<span class="prof-badge-warn">⚠ Non-Proficient for Current Party (${itemDef.proficiencyReq.replace('_', ' ')})</span>`;
      }

      const slotLabel = svc.isStaticActPotion
        ? `ACT ${run.mode === 'endless' ? 'III+' : run.act} STATIC POTION`
        : itemDef
          ? itemDef.slot === 'offhand'
            ? 'OFF-HAND'
            : itemDef.slot.toUpperCase()
          : svc.kind === 'consumable'
            ? 'CONSUMABLE'
            : 'TEMPLE';

      const allHeroes = [...run.activeParty, ...run.bench];
      const equipDropdownHtml =
        svc.kind === 'gear_crate' && itemDef && !svc.purchased
          ? `<select class="retro-select outfitter-equip-select" style="font-size:10px; max-width:175px;">
               <option value="">Send to Party Pack</option>
               ${allHeroes
                 .map((hero) => {
                   const isProf =
                     !itemDef.proficiencyReq ||
                     itemDef.universalMastery ||
                     hero.proficiencies.includes(itemDef.proficiencyReq);
                   return `<option value="${hero.id}">Equip → ${hero.name} (${isProf ? '✓' : '⚠'})</option>`;
                 })
                 .join('')}
             </select>`
          : '';

      const row = document.createElement('div');
      row.className = `event-choice-btn ${isLeg ? 'legendary-card-glow' : ''}`;
      row.style.cursor = 'default';
      row.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="badge-pill" style="font-size:9px; padding:1px 6px;">${slotLabel}</span>
            <strong style="font-size:12px; ${isLeg ? 'color:#6d4400;' : ''}">${isLeg ? '✦ ' : ''}${svc.name}</strong>
          </div>
          <span class="wax-seal gold">${svc.costGold}G</span>
        </div>
        ${isLeg ? `<div style="font-size:9.5px; font-weight:800; color:#8a5200; margin-top:2px;">LEGENDARY RELIC · BUILD-DEFINING ABILITY</div>` : ''}
        <div style="font-size:10.5px; color:var(--ink-muted); margin:4px 0 4px;">${svc.description}</div>
        ${profTagHtml ? `<div style="margin-bottom:6px;">${profTagHtml}</div>` : ''}
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          ${equipDropdownHtml}
          <button type="button" class="retro-btn ${svc.purchased ? 'parchment-btn' : 'primary'}" ${svc.purchased || run.gold < svc.costGold ? 'disabled' : ''}>
            ${svc.purchased ? 'Purchased ✓' : `Buy (${svc.costGold}G)`}
          </button>
        </div>
      `;
      row.querySelector('button')?.addEventListener('click', () => {
        const selHeroId = row.querySelector<HTMLSelectElement>('.outfitter-equip-select')?.value || null;
        const res = buyGuildService(run, svc.id, selHeroId);
        this.audio.play(res.ok ? 'loot' : 'blip');
        this.toast.show(res.msg);
        this.render();
      });
      sHost.appendChild(row);
    }

    const sellRow = wrap.querySelector('#ct-sell-row')!;
    if (run.partyPack.length === 0) {
      sellRow.innerHTML = `<span style="font-size:10.5px; color:var(--ink-muted);">Party Pack has no spare gear to sell.</span>`;
    } else {
      run.partyPack.forEach((it, idx) => {
        const val = Math.max(4, Math.floor(it.costGold * 0.5));
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = `retro-btn parchment-btn ${it.rarity === 'legendary' ? 'legendary-card-glow' : ''}`;
        sb.style.fontSize = '10px';
        sb.disabled = Boolean(it.soulbound);
        sb.textContent = it.soulbound
          ? `${it.name} (Soulbound)`
          : `Sell ${it.name} (+${val}G)`;
        sb.addEventListener('click', () => {
          const res = sellPackItem(run, idx);
          this.audio.play(res.ok ? 'loot' : 'blip');
          this.toast.show(
            res.ok ? `Sold ${res.name ?? it.name} for +${res.gold}G!` : 'Cannot sell this item.',
          );
          this.render();
        });
        sellRow.appendChild(sb);
      });
    }

    host.appendChild(wrap);
  }

  public onKey(): boolean {
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.topBar?.dispose();
    this.topBar = null;
    this.root?.remove();
    this.root = null;
  }
}
