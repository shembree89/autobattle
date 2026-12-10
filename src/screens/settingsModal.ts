import type { Overlay, Router } from '../app/router.ts';
import type { SaveManager, Settings } from '../app/saveManager.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  formatDifficultySummary,
} from '../sim/difficulty.ts';
import type { ToastUI } from '../ui/toast.ts';

type SettingsTab = 'audio' | 'display' | 'gameplay';

export class SettingsModalOverlay implements Overlay {
  private el: HTMLElement | null = null;
  private tab: SettingsTab = 'audio';

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly saveManager: SaveManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getSettings: () => Settings,
    private readonly applySettings: (s: Settings) => void,
  ) {}

  public open(): void {
    if (this.el) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'center-modal-backdrop';
    backdrop.style.zIndex = '45';

    const card = document.createElement('div');
    card.className = 'parchment-card parchment';
    backdrop.appendChild(card);

    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
    this.render();
  }

  private commit(s: Settings): void {
    this.applySettings(s);
    this.saveManager.saveSettings(s);
  }

  private render(): void {
    if (!this.el) return;
    const card = this.el.querySelector('.parchment-card')!;
    const s = this.getSettings();

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <h2 class="title-font" style="margin:0;">Settings</h2>
        <button type="button" id="set-close" class="retro-btn parchment-btn">Back (Esc)</button>
      </div>
      <div class="settings-tabs">
        <button type="button" data-tab="audio" class="retro-btn ${this.tab === 'audio' ? 'active' : 'parchment-btn'}">Audio</button>
        <button type="button" data-tab="display" class="retro-btn ${this.tab === 'display' ? 'active' : 'parchment-btn'}">Display</button>
        <button type="button" data-tab="gameplay" class="retro-btn ${this.tab === 'gameplay' ? 'active' : 'parchment-btn'}">Gameplay</button>
      </div>
      <div id="set-body"></div>
    `;

    card.querySelector('#set-close')?.addEventListener('click', () => this.router.closeOverlay());
    card.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab as SettingsTab;
        this.render();
      });
    });

    const body = card.querySelector<HTMLElement>('#set-body')!;

    if (this.tab === 'audio') {
      const mkSlider = (lbl: string, val: number, onChange: (v: number) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        const pct = Math.round(val * 100);
        row.innerHTML = `<span>${lbl}</span><div style="display:flex;align-items:center;gap:8px;"><input type="range" min="0" max="100" value="${pct}" /><strong style="min-width:36px;text-align:right;">${pct}%</strong></div>`;
        const input = row.querySelector('input')!;
        const out = row.querySelector('strong')!;
        input.addEventListener('input', () => {
          const n = Number(input.value) / 100;
          out.textContent = `${input.value}%`;
          onChange(n);
        });
        body.appendChild(row);
      };

      mkSlider('Master Volume', s.audio.master, (v) => {
        s.audio.master = v;
        this.commit(s);
      });
      mkSlider('SFX Volume', s.audio.sfx, (v) => {
        s.audio.sfx = v;
        this.commit(s);
      });
      mkSlider('Music Volume', s.audio.music, (v) => {
        s.audio.music = v;
        this.commit(s);
      });
      mkSlider('Ambient Volume', s.audio.ambient, (v) => {
        s.audio.ambient = v;
        this.commit(s);
      });

      const muteRow = document.createElement('div');
      muteRow.className = 'setting-row';
      muteRow.innerHTML = `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" ${s.audio.muted ? 'checked' : ''} /> Mute All Audio</label><button type="button" id="test-sfx" class="retro-btn parchment-btn">Test SFX</button>`;
      muteRow.querySelector('input')?.addEventListener('change', (e) => {
        s.audio.muted = (e.target as HTMLInputElement).checked;
        this.commit(s);
      });
      muteRow.querySelector('#test-sfx')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.play('nat20');
      });
      body.appendChild(muteRow);
    } else if (this.tab === 'display') {
      const scalePct = Math.round(s.display.uiScale * 100);
      const scaleRow = document.createElement('div');
      scaleRow.className = 'setting-row';
      scaleRow.innerHTML = `<span>UI Scale (80%–140%)</span><div style="display:flex;align-items:center;gap:8px;"><input type="range" min="80" max="140" step="5" value="${scalePct}" /><strong style="min-width:42px;text-align:right;">${scalePct}%</strong></div>`;
      const scaleInput = scaleRow.querySelector('input')!;
      const scaleOut = scaleRow.querySelector('strong')!;
      scaleInput.addEventListener('input', () => {
        scaleOut.textContent = `${scaleInput.value}%`;
        s.display.uiScale = Number(scaleInput.value) / 100;
        this.commit(s);
      });
      body.appendChild(scaleRow);

      const fsRow = document.createElement('div');
      fsRow.className = 'setting-row';
      fsRow.innerHTML = `<span>Fullscreen Mode</span><button type="button" class="retro-btn parchment-btn">${document.fullscreenElement ? 'Exit Fullscreen' : 'Enter Fullscreen'}</button>`;
      fsRow.querySelector('button')?.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.();
        } else {
          void document.exitFullscreen?.();
        }
        window.setTimeout(() => this.render(), 120);
      });
      body.appendChild(fsRow);

      const mkChk = (lbl: string, checked: boolean, onChange: (b: boolean) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" ${checked ? 'checked' : ''} /> ${lbl}</label>`;
        row.querySelector('input')?.addEventListener('change', (e) => {
          onChange((e.target as HTMLInputElement).checked);
        });
        body.appendChild(row);
      };

      mkChk('Screen Shake', s.display.screenShake, (b) => {
        s.display.screenShake = b;
        this.commit(s);
      });
      mkChk('Damage Vignette Flash', s.display.damageFlash, (b) => {
        s.display.damageFlash = b;
        this.commit(s);
      });
    } else {
      const diffBlock = document.createElement('div');
      diffBlock.className = 'setting-row';
      diffBlock.style.flexDirection = 'column';
      diffBlock.style.alignItems = 'stretch';
      diffBlock.style.gap = '6px';

      const diffTop = document.createElement('div');
      diffTop.style.display = 'flex';
      diffTop.style.alignItems = 'center';
      diffTop.style.justifyContent = 'space-between';
      diffTop.style.gap = '8px';

      const diffLbl = document.createElement('span');
      diffLbl.innerHTML = '<strong>Difficulty Mode</strong>';

      const diffGroup = document.createElement('div');
      diffGroup.className = 'diff-btn-group';
      for (const did of DIFFICULTY_ORDER) {
        const cfg = DIFFICULTIES[did];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `retro-btn diff-choice diff-${did} ${s.gameplay.difficulty === did ? 'active' : 'parchment-btn'}`;
        b.textContent = cfg.label;
        b.dataset.diff = did;
        b.addEventListener('click', () => {
          s.gameplay.difficulty = did;
          this.audio.play('blip');
          this.commit(s);
          this.toast.show(`Difficulty set to ${cfg.label} (${formatDifficultySummary(did)})`);
          this.render();
        });
        diffGroup.appendChild(b);
      }
      diffTop.append(diffLbl, diffGroup);

      const diffMeta = document.createElement('div');
      diffMeta.className = 'diff-meta-box';
      diffMeta.innerHTML = `
        <div style="font-weight:700;">${DIFFICULTIES[s.gameplay.difficulty].tagline}</div>
        <div style="color:var(--ink-muted); margin-top:2px;">${formatDifficultySummary(s.gameplay.difficulty)}</div>
      `;

      diffBlock.append(diffTop, diffMeta);
      body.appendChild(diffBlock);

      const spdRow = document.createElement('div');
      spdRow.className = 'setting-row';
      spdRow.innerHTML = `<span>Default Combat Speed</span><select class="retro-select"><option value="0.5">0.5x</option><option value="1">1x</option><option value="2">2x</option></select>`;
      const sel = spdRow.querySelector('select')!;
      sel.value = `${s.gameplay.defaultSpeed}`;
      sel.addEventListener('change', () => {
        s.gameplay.defaultSpeed = Number(sel.value);
        this.commit(s);
      });
      body.appendChild(spdRow);

      const mkChk = (lbl: string, checked: boolean, onChange: (b: boolean) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" ${checked ? 'checked' : ''} /> ${lbl}</label>`;
        row.querySelector('input')?.addEventListener('change', (e) => {
          onChange((e.target as HTMLInputElement).checked);
        });
        body.appendChild(row);
      };

      mkChk('Auto-Pause: Hero at 0 HP', s.gameplay.autoPause.heroDowned, (b) => {
        s.gameplay.autoPause.heroDowned = b;
        this.commit(s);
      });
      mkChk('Auto-Pause: Boss Phase 2', s.gameplay.autoPause.bossPhase2, (b) => {
        s.gameplay.autoPause.bossPhase2 = b;
        this.commit(s);
      });
      mkChk('Auto-Pause: Hero Nat 1 Fumble', s.gameplay.autoPause.nat1, (b) => {
        s.gameplay.autoPause.nat1 = b;
        this.commit(s);
      });
      mkChk('Auto-Pause: Hero Cast Wind-Up', s.gameplay.autoPause.heroWindup, (b) => {
        s.gameplay.autoPause.heroWindup = b;
        this.commit(s);
      });
      mkChk('Floating Combat Numbers', s.gameplay.floatingNumbers, (b) => {
        s.gameplay.floatingNumbers = b;
        this.commit(s);
      });
      mkChk('Exact d20 Roll Breakdowns in Log', s.gameplay.exactRolls, (b) => {
        s.gameplay.exactRolls = b;
        this.commit(s);
      });
      mkChk('Auto Level-Up Party on Long Rest (Optimal 5e Stats, Feats & Spells)', s.gameplay.autoLevelUp, (b) => {
        s.gameplay.autoLevelUp = b;
        this.commit(s);
      });

      const resetRow = document.createElement('div');
      resetRow.className = 'setting-row';
      resetRow.innerHTML = `<span>Staging &amp; Tutorial Hints</span><button type="button" class="retro-btn parchment-btn">Reset Tooltips</button>`;
      resetRow.querySelector('button')?.addEventListener('click', () => {
        s.gameplay.seenHints = [];
        this.commit(s);
        this.toast.show('Staging hints reset!');
      });
      body.appendChild(resetRow);
    }
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.router.closeOverlay();
      return true;
    }
    return false;
  }

  public close(): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.el?.remove();
    this.el = null;
  }
}
