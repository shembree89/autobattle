export class ToastUI {
  private readonly el: HTMLElement;
  private timer: number | null = null;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'retro-toast retro-panel';
    parent.appendChild(this.el);
  }

  public show(text: string): void {
    this.el.textContent = text;
    this.el.classList.add('visible');
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    this.timer = window.setTimeout(() => {
      this.el.classList.remove('visible');
      this.timer = null;
    }, 2200);
  }
}
