import { alignmentLabel } from '../data/alignments.ts';
import { BACKGROUNDS } from '../data/backgrounds.ts';
import { TRAITS } from '../data/traits.ts';
import type { Router, Screen } from '../app/router.ts';
import type { Settings } from '../app/saveManager.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { getSpriteSet } from '../render/spriteFactory.ts';
import { previewActionOdds } from '../sim/ai.ts';
import {
  computeBehaviorBar,
  generateHero,
  heroToCombatUnit,
  type CoreClassId,
  type HeroCharacter,
} from '../sim/characterGen.ts';
import { SeededRng } from '../sim/dice.ts';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  formatDifficultySummary,
  type DifficultyId,
} from '../sim/difficulty.ts';
import { createRunFromDraft, getPartyBackgroundFlags, type RunState } from '../sim/economy.ts';
import type { ToastUI } from '../ui/toast.ts';

interface CandidateEntry {
  hero: HeroCharacter;
  locked: boolean;
}

export class TavernDraftScreen implements Screen {
  private root: HTMLElement | null = null;
  private candidates: CandidateEntry[] = [];
  private draftedIds: string[] = [];
  private rerollsLeft = 2;
  private rng = new SeededRng(Date.now());
  private seed = 1000;
  private inspectHero: HeroCharacter | null = null;
  private selectedDifficulty: DifficultyId = DEFAULT_DIFFICULTY;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly setRunState: (run: RunState) => void,
    private readonly getSettings: () => Settings,
    private readonly onSelectDifficulty: (d: DifficultyId) => void,
  ) {}

  public syncDifficulty(d: DifficultyId): void {
    this.selectedDifficulty = d;
    if (this.root) this.render();
  }

  public enter(_id: ScreenId): void {
    this.seed = Math.floor(10000 + Math.random() * 89999);
    this.rng = new SeededRng(this.seed);
    this.rerollsLeft = 2;
    this.draftedIds = [];
    this.candidates = [];
    this.inspectHero = null;
    this.selectedDifficulty = this.getSettings().gameplay.difficulty ?? DEFAULT_DIFFICULTY;

    this.sceneManager.setDiorama('tavern');
    this.audio.startAmbient('fire');
    this.audio.playMusic('music:camp_town');

    this.rollCandidates(true);

    this.root = document.createElement('div');
    this.root.className = 'tavern-screen';
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private rollCandidates(initial = false): void {
    // Guarantee all 4 core classes appear in the initial 6 so player can always build a balanced or wild comp
    const forcedClasses: Array<CoreClassId | undefined> = initial
      ? ['fighter', 'cleric', 'rogue', 'wizard', undefined, undefined]
      : [undefined, undefined, undefined, undefined, undefined, undefined];

    const next: CandidateEntry[] = [];
    for (let i = 0; i < 6; i++) {
      const prev = this.candidates[i];
      if (prev && (prev.locked || this.draftedIds.includes(prev.hero.id))) {
        next.push(prev);
      } else {
        next.push({
          hero: generateHero(this.rng, {
            level: 1,
            classId: forcedClasses[i],
            idPrefix: 'tav',
          }),
          locked: false,
        });
      }
    }
    this.candidates = next;
    this.sceneManager.getTavernDiorama()?.setCandidates(this.candidates.map((c) => c.hero));
  }

  private toggleDraft(heroId: string): void {
    const idx = this.draftedIds.indexOf(heroId);
    if (idx >= 0) {
      this.draftedIds.splice(idx, 1);
      this.audio.play('blip');
    } else if (this.draftedIds.length < 4) {
      this.draftedIds.push(heroId);
      this.audio.play('confirm');
    } else {
      this.toast.show('Party is full (4/4). Remove a hero first.');
      return;
    }
    this.render();
  }

  private embark(): void {
    if (this.draftedIds.length < 4) return;
    const drafted = this.draftedIds
      .map((id) => this.candidates.find((c) => c.hero.id === id)?.hero)
      .filter((h): h is HeroCharacter => Boolean(h));
    if (drafted.length < 4) return;

    const run = createRunFromDraft(this.seed, drafted, this.rng, 'run', this.selectedDifficulty);
    this.setRunState(run);
    this.audio.play('confirm');
    this.router.goTo('BLESSING_SELECT', { phase: 'start' });
  }

  private statBadge(label: string, val: number): string {
    const cls = val >= 16 ? 'stat-high' : val <= 8 ? 'stat-low' : '';
    return `<span class="${cls}">${label}: ${val}</span>`;
  }

  private render(): void {
    if (!this.root) return;
    const draftedHeroes = this.draftedIds
      .map((id) => this.candidates.find((c) => c.hero.id === id)?.hero)
      .filter((h): h is HeroCharacter => Boolean(h));
    const flags = getPartyBackgroundFlags(draftedHeroes);
    const activePerks = Array.from(
      new Set(draftedHeroes.map((h) => `${BACKGROUNDS[h.background].name}: ${BACKGROUNDS[h.background].perkLabel}`)),
    );

    this.root.innerHTML = '';

    // Top Strip with Integrated Difficulty Selector
    const top = document.createElement('div');
    top.className = 'tavern-top-bar retro-panel';
    const diffBtnsHtml = DIFFICULTY_ORDER.map((did) => {
      const cfg = DIFFICULTIES[did];
      const active = this.selectedDifficulty === did;
      return `<button type="button" class="retro-btn diff-choice diff-${did} ${active ? 'active' : ''}" data-diff="${did}" data-tip="${cfg.tagline} (${formatDifficultySummary(did)})">${cfg.label}</button>`;
    }).join('');
    top.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span class="title-font" style="font-size:15px; color:var(--gold-bright);">Wayfarer's Tavern — Draft</span>
        <span class="badge-pill">Act 1 · Wave 1</span>
      </div>
      <div class="tavern-diff-bar">
        <span style="font-size:10px; color:var(--gold-bright); font-weight:700; text-transform:uppercase;">Difficulty:</span>
        <div class="diff-btn-group">${diffBtnsHtml}</div>
        <span class="tavern-diff-summary" title="${formatDifficultySummary(this.selectedDifficulty)}">${formatDifficultySummary(this.selectedDifficulty)}</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px;">
        <span class="badge-pill">Rerolls: ${this.rerollsLeft}/2</span>
        <button type="button" id="tav-settings" class="retro-btn" title="Open Settings">Settings</button>
        <button type="button" id="tav-back" class="retro-btn">Menu</button>
      </div>
    `;
    top.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.diff as DifficultyId;
        this.selectedDifficulty = next;
        this.audio.play('blip');
        this.onSelectDifficulty(next);
        this.render();
      });
    });
    top.querySelector('#tav-settings')?.addEventListener('click', () => {
      this.router.openOverlay('SETTINGS_MODAL');
    });
    top.querySelector('#tav-back')?.addEventListener('click', () => this.router.goTo('MAIN_MENU'));
    this.root.appendChild(top);

    // Center 6 Candidate Parchment Cards
    const grid = document.createElement('div');
    grid.className = 'tavern-cards-grid';

    this.candidates.forEach((entry, idx) => {
      const h = entry.hero;
      const isDrafted = this.draftedIds.includes(h.id);
      const beh = computeBehaviorBar(h);
      const bg = BACKGROUNDS[h.background];
      const trait = TRAITS[h.trait];

      const card = document.createElement('div');
      card.className = `candidate-card parchment ${isDrafted ? 'drafted' : ''}`;

      card.addEventListener('mouseenter', () => {
        this.sceneManager.getTavernDiorama()?.highlightCandidate(idx);
      });
      card.addEventListener('mouseleave', () => {
        this.sceneManager.getTavernDiorama()?.highlightCandidate(null);
      });

      const spellsText =
        h.preparedSpellIds.length > 0
          ? h.preparedSpellIds.map((s) => s.replace('_', ' ')).join(', ')
          : h.classId === 'fighter'
            ? 'Longsword, Second Wind'
            : 'Shortsword, Daggers';

      card.innerHTML = `
        <div class="cand-head">
          <div class="cand-portrait"></div>
          <div style="flex:1; min-width:0;">
            <div class="title-font" style="font-size:13px; color:#3a1f0d;">${h.name} · Lvl ${h.level} ${h.classId.toUpperCase()}</div>
            <div style="font-size:10px; color:var(--ink-muted);">${h.raceName} · ${alignmentLabel(h.alignment)}</div>
          </div>
          <button type="button" class="retro-btn parchment-btn" data-inspect style="padding:2px 6px;" title="Inspect AI Odds">?</button>
        </div>
        <div style="font-size:10px;">
          <strong>HP:</strong> ${h.maxHp} · <strong>AC:</strong> ${h.baseAc} · <strong>Trait:</strong> <span data-kw="${h.trait}" style="text-decoration:underline dotted;cursor:help;">${trait.name}</span>
        </div>
        <div style="font-size:10px;">
          <strong>Bg:</strong> ${bg.name} <span style="color:var(--ink-muted);">(${bg.perkLabel})</span>
        </div>
        <div class="stat-grid-6">
          ${this.statBadge('STR', h.stats.str)}
          ${this.statBadge('DEX', h.stats.dex)}
          ${this.statBadge('CON', h.stats.con)}
          ${this.statBadge('INT', h.stats.int)}
          ${this.statBadge('WIS', h.stats.wis)}
          ${this.statBadge('CHA', h.stats.cha)}
        </div>
        <div style="font-size:9.5px; color:var(--ink-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
          Kit: ${spellsText}
        </div>
        <div>
          <div class="behavior-bar" title="AI Behavior Tendency (Offense / Support / Defense)">
            <div class="seg-offense" style="width:${beh.offensePct}%"></div>
            <div class="seg-support" style="width:${beh.supportPct}%"></div>
            <div class="seg-defense" style="width:${beh.defensePct}%"></div>
          </div>
          <div class="behavior-legend">
            <span>OFF ${beh.offensePct}%</span>
            <span>SUP ${beh.supportPct}%</span>
            <span>DEF ${beh.defensePct}%</span>
          </div>
        </div>
        <div style="display:flex; gap:6px; margin-top:2px;">
          <button type="button" class="retro-btn ${entry.locked ? 'active' : 'parchment-btn'}" data-lock style="flex:1;">
            ${entry.locked ? 'Locked' : 'Lock'}
          </button>
          <button type="button" class="retro-btn ${isDrafted ? 'active' : 'primary'}" data-draft style="flex:2;">
            ${isDrafted ? 'Remove' : 'Draft Hero'}
          </button>
        </div>
      `;

      const pHost = card.querySelector('.cand-portrait')!;
      const set = getSpriteSet(h.visualKind);
      const pc = document.createElement('canvas');
      pc.width = 32;
      pc.height = 32;
      pc.className = 'pixelated';
      pc.style.width = '100%';
      pc.style.height = '100%';
      pc.getContext('2d')!.drawImage(set.portrait, 0, 0);
      pHost.appendChild(pc);

      card.querySelector('[data-lock]')?.addEventListener('click', () => {
        entry.locked = !entry.locked;
        this.audio.play('blip');
        this.render();
      });
      card.querySelector('[data-draft]')?.addEventListener('click', () => this.toggleDraft(h.id));
      card.querySelector('[data-inspect]')?.addEventListener('click', () => {
        this.inspectHero = h;
        this.render();
      });

      grid.appendChild(card);
    });
    this.root.appendChild(grid);

    // Bottom Dock: 4 Party Slots + Background Perks + Reroll + Embark
    const bottom = document.createElement('div');
    bottom.className = 'tavern-bottom-dock retro-panel';

    const slotsRow = document.createElement('div');
    slotsRow.className = 'draft-slots-row';
    for (let i = 0; i < 4; i++) {
      const h = draftedHeroes[i];
      const slot = document.createElement('div');
      slot.className = `draft-slot-pill ${h ? 'filled' : ''}`;
      if (h) {
        slot.innerHTML = `<span><strong>${h.name}</strong> (${h.classId.toUpperCase()})</span><button type="button" class="retro-btn" style="padding:1px 5px;font-size:9px;">✕</button>`;
        slot.querySelector('button')?.addEventListener('click', () => this.toggleDraft(h.id));
      } else {
        slot.textContent = `Party Slot ${i + 1}`;
      }
      slotsRow.appendChild(slot);
    }

    const metaCol = document.createElement('div');
    metaCol.style.fontSize = '10px';
    metaCol.style.maxWidth = '240px';
    metaCol.innerHTML = `
      <div><strong>Init Bonus:</strong> +${flags.partyInitBonus} · <strong>Roles:</strong> ${new Set(draftedHeroes.map((h) => h.archetype)).size}/4</div>
      <div style="color:var(--gold); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${activePerks.join(' | ')}">
        ${activePerks.length > 0 ? activePerks[0] : 'Draft 4 heroes to begin.'}
      </div>
    `;

    const btnCol = document.createElement('div');
    btnCol.style.display = 'flex';
    btnCol.style.gap = '8px';

    const rerollBtn = document.createElement('button');
    rerollBtn.className = 'retro-btn';
    rerollBtn.textContent = `Reroll Tavern (${this.rerollsLeft})`;
    rerollBtn.disabled = this.rerollsLeft <= 0;
    rerollBtn.addEventListener('click', () => {
      if (this.rerollsLeft <= 0) return;
      this.rerollsLeft--;
      this.audio.play('dice');
      this.rollCandidates(false);
      this.render();
    });

    const embarkBtn = document.createElement('button');
    embarkBtn.className = 'retro-btn primary';
    embarkBtn.textContent = `Embark (${draftedHeroes.length}/4)`;
    embarkBtn.disabled = draftedHeroes.length < 4;
    embarkBtn.addEventListener('click', () => this.embark());

    btnCol.append(rerollBtn, embarkBtn);
    bottom.append(slotsRow, metaCol, btnCol);
    this.root.appendChild(bottom);

    // Optional AI Inspect Modal
    if (this.inspectHero) {
      const h = this.inspectHero;
      const unit = heroToCombatUnit(h, { x: 20, y: 0 }, 0);
      const odds = previewActionOdds(unit, [unit], []);
      const backdrop = document.createElement('div');
      backdrop.className = 'center-modal-backdrop';
      const card = document.createElement('div');
      card.className = 'parchment-card parchment';
      card.style.maxWidth = '420px';
      card.innerHTML = `
        <h2 class="title-font">${h.name} — Candidate Dossier</h2>
        <div>${h.raceName} ${h.classId.toUpperCase()} · ${alignmentLabel(h.alignment)}</div>
        <div style="margin:6px 0; font-size:11px;"><strong>Proficiencies:</strong> ${h.proficiencies.map((p) => p.replace('_', ' ')).join(', ')}</div>
        <div style="font-size:11px; font-weight:700;">Baseline AI Weights (Action)</div>
        <div>${odds.action.map((o) => `${o.abilityName}: <strong>${o.pct}%</strong>`).join(' | ') || 'Weapon Attacks 100%'}</div>
        <div style="display:flex; justify-content:flex-end; margin-top:12px;">
          <button type="button" id="td-close-insp" class="retro-btn parchment-btn">Close</button>
        </div>
      `;
      card.querySelector('#td-close-insp')?.addEventListener('click', () => {
        this.inspectHero = null;
        this.render();
      });
      backdrop.appendChild(card);
      this.root.appendChild(backdrop);
    }
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.inspectHero) {
        this.inspectHero = null;
        this.render();
      } else {
        this.router.goTo('MAIN_MENU');
      }
      return true;
    }
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.root?.remove();
    this.root = null;
  }
}
