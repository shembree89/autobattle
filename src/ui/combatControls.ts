export interface CombatControlsCallbacks {
  onSpeedChange: (speed: number) => void;
  onTogglePause: () => void;
}

export class CombatControlsUI {
  private readonly el: HTMLElement;
  private readonly speedBtns = new Map<number, HTMLButtonElement>();
  private readonly pauseBtn: HTMLButtonElement;

  constructor(parent: HTMLElement, private readonly cb: CombatControlsCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'combat-controls retro-panel';

    for (const s of [0.5, 1, 2]) {
      const btn = document.createElement('button');
      btn.className = 'retro-btn';
      btn.textContent = `${s}x`;
      btn.title = `Lock battle speed to ${s}x across all fights`;
      btn.addEventListener('click', () => {
        btn.blur();
        this.cb.onSpeedChange(s);
      });
      this.speedBtns.set(s, btn);
      this.el.appendChild(btn);
    }

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.className = 'retro-btn';
    this.pauseBtn.textContent = 'RUNNING (Space)';
    this.pauseBtn.addEventListener('click', () => {
      this.pauseBtn.blur();
      this.cb.onTogglePause();
    });
    this.el.appendChild(this.pauseBtn);

    parent.appendChild(this.el);
  }

  public sync(visible: boolean, speed: number, paused: boolean): void {
    this.el.style.display = visible ? 'flex' : 'none';
    for (const [s, btn] of this.speedBtns) {
      const isActive = s === speed;
      btn.classList.toggle('active', isActive);
      btn.textContent = isActive ? `🔒 ${s}x` : `${s}x`;
    }
    this.pauseBtn.textContent = paused ? 'PAUSED (Space)' : 'RUNNING (Space)';
    this.pauseBtn.classList.toggle('active', paused);
  }

  public dispose(): void {
    this.el.remove();
  }
}
