import type { Overlay, Router } from '../app/router.ts';

export interface PauseModalCallbacks {
  onRetryBattle: () => void;
  onReturnTitle: () => void;
}

export class PauseModalOverlay implements Overlay {
  private el: HTMLElement | null = null;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly cb: PauseModalCallbacks,
  ) {}

  public open(): void {
    if (this.el) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'center-modal-backdrop';

    const panel = document.createElement('div');
    panel.className = 'pause-panel parchment';

    const ribbon = document.createElement('div');
    ribbon.className = 'ribbon-banner';
    ribbon.style.alignSelf = 'center';
    ribbon.textContent = 'EXPEDITION PAUSED';

    const title = document.createElement('h2');
    title.className = 'title-font';
    title.style.margin = '2px 0 8px';
    title.style.fontSize = '21px';
    title.textContent = 'Chronicle Ledger';

    const mkBtn = (label: string, onClick: () => void, opts?: { disabled?: boolean; tip?: string; primary?: boolean }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `plaque-btn ${opts?.primary ? 'plaque-primary' : ''}`;
      b.style.justifyContent = 'center';
      b.textContent = label;
      if (opts?.disabled) b.disabled = true;
      if (opts?.tip) b.dataset.tip = opts.tip;
      b.addEventListener('click', () => {
        b.blur();
        onClick();
      });
      return b;
    };

    const resumeBtn = mkBtn('Resume Adventure', () => this.router.closeOverlay(), { primary: true });

    const retryBtn = mkBtn('Retry Battle', () => {
      this.router.closeOverlay();
      this.cb.onRetryBattle();
    });

    const settingsBtn = mkBtn('Settings', () => {
      this.router.openOverlay('SETTINGS_MODAL');
    });

    const titleBtn = mkBtn('Return to Title Screen', () => {
      this.router.closeOverlay();
      this.cb.onReturnTitle();
    });

    panel.append(ribbon, title, resumeBtn, retryBtn, settingsBtn, titleBtn);
    backdrop.appendChild(panel);
    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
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
