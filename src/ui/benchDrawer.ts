import { getSpriteSet } from '../render/spriteFactory.ts';
import type { HeroCharacter } from '../sim/characterGen.ts';
import type { RunState } from '../sim/economy.ts';

export interface BenchDragFeedback {
  status: 'swap' | 'deploy' | 'full' | 'outside';
  label: string;
}

export interface BenchDrawerCallbacks {
  onSwapBench: (activeIdx: number, benchIdx: number) => void;
  onAutoMatchup?: () => void;
  onToggleAutoSwap?: () => void;
  onBenchDragStart?: (benchIdx: number, hero: HeroCharacter) => void;
  onBenchDragMove?: (
    benchIdx: number,
    hero: HeroCharacter,
    clientX: number,
    clientY: number,
  ) => BenchDragFeedback;
  onBenchDragEnd?: (
    benchIdx: number,
    hero: HeroCharacter,
    clientX: number,
    clientY: number,
  ) => void;
  onBenchDragCancel?: () => void;
}

export class BenchDrawerUI {
  private readonly tray: HTMLElement;
  private readonly cardsRow: HTMLElement;
  private readonly headerEl: HTMLElement;
  private dragPill: HTMLElement | null = null;
  private dragging: { benchIdx: number; hero: HeroCharacter; cardEl: HTMLElement } | null = null;
  private lastKey = '';
  private visible = false;

  constructor(
    private readonly parent: HTMLElement,
    private readonly cb?: BenchDrawerCallbacks,
  ) {
    this.tray = document.createElement('section');
    this.tray.className = 'bench-bottom-tray retro-panel';

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'bench-tray-header';

    this.cardsRow = document.createElement('div');
    this.cardsRow.className = 'bench-tray-cards';

    this.tray.append(this.headerEl, this.cardsRow);
    parent.appendChild(this.tray);

    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.cancelDrag);
    window.addEventListener('blur', this.cancelDrag);
  }

  public sync(run: RunState): void {
    const key = [
      run.bench
        .map((b) => `${b.id}:${b.level}:${b.currentHp}/${b.maxHp}:${b.alive}:${b.classId}:${b.visualKind}`)
        .join(','),
      run.activeParty.length,
      run.autoSwapBench ? '1' : '0',
    ].join('|');

    if (key === this.lastKey) return;
    this.lastKey = key;

    const benchCount = run.bench.length;
    this.tray.classList.toggle('empty-bench', benchCount === 0);

    if (benchCount === 0) {
      this.headerEl.innerHTML = `<span class="bench-tray-title">RESERVE BENCH (0/2)</span><span class="bench-tray-hint">Hire extra heroes at Town — drag their cards here onto the battlefield to deploy or swap</span>`;
      this.cardsRow.innerHTML = '';
      return;
    }

    const fullNote =
      run.activeParty.length >= 4
        ? '4/4 Active — drag a bench card onto a battlefield hero (GREEN) to swap'
        : `${run.activeParty.length}/4 Active — drag a bench card onto the battlefield to deploy`;
    const autoOn = Boolean(run.autoSwapBench);
    this.headerEl.innerHTML = `
      <span class="bench-tray-title">RESERVE BENCH (${benchCount}/2)</span>
      <span class="bench-tray-hint">${fullNote}</span>
      <span style="display:inline-flex; gap:5px; align-items:center; margin-left:auto;">
        <button type="button" class="retro-btn parchment-btn" data-auto-matchup style="font-size:10px; padding:2px 7px;" data-tip="Prioritizes current HP first (resting injured heroes), then swaps in Reserve Bench heroes with favorable damage/trait matchups against this fight's enemies.">⚡ Auto-Matchup</button>
        <button type="button" class="retro-btn ${autoOn ? 'active' : 'parchment-btn'}" data-toggle-autoswap style="font-size:10px; padding:2px 7px;" data-tip="When ON, automatically swaps Reserve Bench heroes before every fight — prioritizing current HP first, then favorable enemy matchups.">Auto-Swap: ${autoOn ? 'ON' : 'OFF'}</button>
      </span>
    `;
    this.headerEl.querySelector('[data-auto-matchup]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb?.onAutoMatchup?.();
    });
    this.headerEl.querySelector('[data-toggle-autoswap]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb?.onToggleAutoSwap?.();
    });

    this.cardsRow.innerHTML = '';
    for (let bIdx = 0; bIdx < 2; bIdx++) {
      const hero: HeroCharacter | undefined = run.bench[bIdx];
      if (!hero) {
        const empty = document.createElement('div');
        empty.className = 'bench-card-empty';
        empty.textContent = `Bench Slot ${bIdx + 1} — Empty`;
        this.cardsRow.appendChild(empty);
        continue;
      }

      const card = document.createElement('div');
      card.className = `bench-hero-card ${hero.alive ? 'draggable' : 'fallen'} ${hero.isLegendary ? 'legendary-bench-card' : ''}`;
      card.dataset.benchIdx = `${bIdx}`;
      card.dataset.tip = hero.alive
        ? `Drag ${hero.name} onto the battlefield to ${run.activeParty.length >= 4 ? 'swap with an active hero' : 'deploy into an open slot'}.`
        : `${hero.name} is fallen and must be revived at a Town Temple before entering combat.`;

      const portraitWrap = document.createElement('div');
      portraitWrap.className = 'hero-portrait-wrap bench-portrait';
      const set = getSpriteSet(hero.visualKind);
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 32;
      pCanvas.height = 32;
      pCanvas.className = 'pixelated';
      pCanvas.getContext('2d')!.drawImage(set.portrait, 0, 0);
      portraitWrap.appendChild(pCanvas);

      const info = document.createElement('div');
      info.className = 'bench-card-info';
      const clsLabel = hero.classId.charAt(0).toUpperCase() + hero.classId.slice(1);
      info.innerHTML = `
        <div class="bench-card-name">${hero.isLegendary ? '👑 ' : ''}${hero.name}</div>
        <div class="bench-card-meta">L${hero.level} ${clsLabel} · ${hero.alive ? `HP ${hero.currentHp}/${hero.maxHp}` : 'FALLEN'}</div>
      `;

      const grip = document.createElement('span');
      grip.className = 'bench-drag-tag';
      grip.textContent = hero.alive ? '✥ DRAG' : '✝';

      card.append(portraitWrap, info, grip);

      if (hero.alive) {
        card.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || !this.visible) return;
          e.preventDefault();
          e.stopPropagation();
          this.startDrag(bIdx, hero, card, e.clientX, e.clientY);
        });
      }

      this.cardsRow.appendChild(card);
    }
  }

  private startDrag(
    benchIdx: number,
    hero: HeroCharacter,
    cardEl: HTMLElement,
    clientX: number,
    clientY: number,
  ): void {
    this.cancelDrag();
    this.dragging = { benchIdx, hero, cardEl };
    cardEl.classList.add('is-dragging');
    document.body.classList.add('bench-dragging');

    const pill = document.createElement('div');
    pill.className = 'bench-drag-pill outside';
    pill.textContent = `${hero.name} — Drag onto battlefield`;
    pill.style.left = `${clientX}px`;
    pill.style.top = `${clientY - 26}px`;
    this.parent.appendChild(pill);
    this.dragPill = pill;

    this.cb?.onBenchDragStart?.(benchIdx, hero);
    this.updateDragAt(clientX, clientY);
  }

  private updateDragAt(clientX: number, clientY: number): void {
    if (!this.dragging) return;
    const fb = this.cb?.onBenchDragMove?.(
      this.dragging.benchIdx,
      this.dragging.hero,
      clientX,
      clientY,
    ) ?? { status: 'outside', label: `${this.dragging.hero.name} — Drag onto battlefield` };

    if (this.dragPill) {
      this.dragPill.style.left = `${clientX}px`;
      this.dragPill.style.top = `${clientY - 28}px`;
      this.dragPill.className = `bench-drag-pill ${fb.status}`;
      this.dragPill.textContent = fb.label;
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    e.preventDefault();
    this.updateDragAt(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const { benchIdx, hero, cardEl } = this.dragging;
    this.dragging = null;
    cardEl.classList.remove('is-dragging');
    document.body.classList.remove('bench-dragging');
    if (this.dragPill) {
      this.dragPill.remove();
      this.dragPill = null;
    }
    this.cb?.onBenchDragEnd?.(benchIdx, hero, e.clientX, e.clientY);
  };

  private cancelDrag = (): void => {
    if (!this.dragging) return;
    this.dragging.cardEl.classList.remove('is-dragging');
    this.dragging = null;
    document.body.classList.remove('bench-dragging');
    if (this.dragPill) {
      this.dragPill.remove();
      this.dragPill = null;
    }
    this.cb?.onBenchDragCancel?.();
  };

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.tray.style.display = visible ? 'flex' : 'none';
    if (!visible) {
      this.cancelDrag();
    }
  }

  public dispose(): void {
    this.cancelDrag();
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.cancelDrag);
    window.removeEventListener('blur', this.cancelDrag);
    this.tray.remove();
  }
}
