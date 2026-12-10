import { BLESSINGS } from '../data/blessings.ts';
import type { Router, Screen } from '../app/router.ts';
import type { SaveManager } from '../app/saveManager.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { getSpriteSet } from '../render/spriteFactory.ts';
import { DIFFICULTIES } from '../sim/difficulty.ts';
import type { RunState } from '../sim/economy.ts';

export class RunSummaryScreen implements Screen {
  private root: HTMLElement | null = null;
  private victory = false;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly getRunState: () => RunState,
    private readonly saveManager?: SaveManager,
    private readonly onContinueEndless?: () => void,
    private readonly onStartNewAdventure?: () => void,
  ) {}

  public enter(_id: ScreenId, params?: Record<string, unknown>): void {
    const run = this.getRunState();
    this.victory = params?.victory === true || run.act3Cleared;

    if (this.saveManager) {
      const meta = this.saveManager.loadMeta();
      if (run.act3Cleared) meta.endlessUnlocked = true;
      if (run.mode === 'endless' && run.endless) {
        meta.highestEndlessWave = Math.max(meta.highestEndlessWave ?? 0, run.endless.wave);
      }
      this.saveManager.saveMeta(meta);
    }

    this.sceneManager.setDiorama('courtyard');
    this.audio.startAmbient('fire');
    this.audio.playMusic(this.victory ? 'music:victory' : 'music:defeat');

    this.root = document.createElement('div');
    this.root.className = 'fantasy-scene-screen';
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private render(): void {
    if (!this.root) return;
    const run = this.getRunState();
    const diff = DIFFICULTIES[run.difficulty];
    const isEndless = run.mode === 'endless';
    const artUrl = this.victory ? './assets/art/boss_banner.png' : './assets/art/ui/title_backdrop.png';
    const meta = this.saveManager?.loadMeta();
    const bestWave = meta?.highestEndlessWave ?? run.endless?.wave ?? 0;

    const blessingsHtml =
      run.blessings.length > 0
        ? run.blessings
            .map((bid) => {
              const b = BLESSINGS[bid];
              return `<span class="summary-blessing-pill"><strong>${b?.sigil ?? '✦'} ${b?.name ?? bid}</strong> — ${b?.domain ?? ''}</span>`;
            })
            .join('')
        : '<span style="color:var(--ink-muted);">None sworn</span>';

    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'summary-shell fantasy-wood-frame';
    shell.innerHTML = `
      <div class="scene-art-hero" style="min-height:170px; background-image: linear-gradient(180deg, rgba(10,12,24,0.18) 0%, rgba(10,12,24,0.92) 100%), url('${artUrl}');">
        <div class="scene-art-caption">
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span class="wax-seal ${this.victory ? 'gold' : 'crimson'}">${isEndless ? `ENDLESS WAVE ${run.endless?.wave ?? 1} REACHED` : this.victory ? 'ACTS I–III CONQUERED!' : `FALLEN IN ACT ${run.act}`}</span>
            <span class="wax-seal ${run.difficulty === 'story' ? 'emerald' : run.difficulty === 'normal' ? 'gold' : 'crimson'}">${diff.shortLabel} MODE</span>
            ${bestWave > 0 ? `<span class="wax-seal gold">HIGHEST ENDLESS WAVE: ${bestWave}</span>` : ''}
          </div>
          <h1 class="title-font" style="margin:6px 0 2px; font-size:25px; color:${this.victory ? 'var(--gold-bright)' : '#fca5a5'};">
            ${
              isEndless
                ? `Endless Chronicle — Wave ${run.endless?.wave ?? 1}`
                : this.victory
                  ? 'Level 12 Legends of the Obsidian Spire'
                  : 'The Expedition Has Fallen'
            }
          </h1>
          <p style="margin:0; font-size:12px; color:var(--ivory);">
            ${
              isEndless
                ? `Your Level 12 champions battled through ${run.encountersWon} relentless waves! Highest Wave Reached: ${bestWave}.`
                : this.victory
                  ? 'You conquered all three Acts from Level 3 to Level 12! Continue with your Level 12 heroes into the Endless Wave Simulator!'
                  : 'Your party fell in battle, yet their deeds echo across the Wayfarer’s Tavern.'
            }
          </p>
        </div>
      </div>

      <div class="parchment summary-body">
        <div class="ribbon-banner" style="margin-bottom:8px;">EXPEDITION CHRONICLE LEDGER</div>
        <div class="summary-stats-bar">
          <div><strong>Encounters Won:</strong> ${run.encountersWon}</div>
          <div><strong>${isEndless ? 'Wave Reached:' : 'Act Reached:'}</strong> ${isEndless ? `Wave ${run.endless?.wave ?? 1}` : `Act ${run.act}/3`}</div>
          <div><strong>Town Stops:</strong> ${run.campfiresUsed}</div>
          <div><strong>Treasury:</strong> ${run.gold} Gold</div>
        </div>
        <div style="margin:8px 0;">
          <div class="folio-section-label" style="margin-bottom:4px;">Sworn Godly Boons &amp; Dark Pacts</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">${blessingsHtml}</div>
        </div>
        <div class="folio-section-label" style="margin:8px 0 4px;">Expedition Roster</div>
        <div class="summary-roster-grid" id="sum-roster"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:14px; flex-wrap:wrap;">
          <button type="button" id="sum-menu" class="plaque-btn">Main Menu</button>
          ${this.victory && !isEndless ? `<button type="button" id="sum-endless" class="plaque-btn plaque-primary">Continue Into Endless Wave Simulator (Lvl 12) ▶</button>` : ''}
          <button type="button" id="sum-new" class="plaque-btn ${!this.victory || isEndless ? 'plaque-primary' : ''}">Start New Adventure</button>
        </div>
      </div>
    `;

    const rosterGrid = shell.querySelector('#sum-roster')!;
    for (const h of [...run.activeParty, ...run.bench]) {
      const card = document.createElement('div');
      card.className = 'summary-hero-card';
      card.innerHTML = `
        <div class="cand-portrait" data-port></div>
        <div style="flex:1; min-width:0;">
          <div style="font-weight:700; font-size:12px;">${h.name} · Lvl ${h.level} ${h.classId.toUpperCase()}</div>
          <div style="font-size:10px; color:var(--ink-muted);">${h.raceName} ${h.subclassName} · ${h.alive ? `${h.currentHp}/${h.maxHp} HP` : 'FALLEN'}</div>
          ${h.campFeats.length ? `<div style="font-size:9.5px; color:#5c3a14;">Feats: ${h.campFeats.join(', ')}</div>` : ''}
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
      card.querySelector('[data-port]')?.appendChild(pc);
      rosterGrid.appendChild(card);
    }

    shell.querySelector('#sum-menu')?.addEventListener('click', () => {
      this.audio.play('blip');
      this.router.goTo('MAIN_MENU');
    });
    shell.querySelector('#sum-endless')?.addEventListener('click', () => {
      this.audio.play('nat20');
      if (this.onContinueEndless) this.onContinueEndless();
    });
    shell.querySelector('#sum-new')?.addEventListener('click', () => {
      this.audio.play('confirm');
      if (this.onStartNewAdventure) this.onStartNewAdventure();
      else this.router.goTo('MAIN_MENU');
    });

    this.root.appendChild(shell);
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.router.goTo('MAIN_MENU');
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
