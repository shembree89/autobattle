import { KEYWORDS } from '../data/keywords.ts';

export class TooltipUI {
  private readonly el: HTMLElement;
  private activeTarget: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'kw-tooltip parchment';
    parent.appendChild(this.el);

    document.addEventListener('mouseover', this.onMouseOver);
    document.addEventListener('mouseout', this.onMouseOut);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  private onMouseOver = (e: MouseEvent): void => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-kw],[data-tip]');
    if (!target) return;
    const kwKey = target.dataset.kw;
    const rawTip = target.dataset.tip;
    const rawTitle = target.dataset.tipTitle;

    if (kwKey && KEYWORDS[kwKey]) {
      const kw = KEYWORDS[kwKey];
      this.el.innerHTML = `<div class="kw-title">${kw.title}</div><div class="kw-body">${kw.body}</div>`;
    } else if (rawTip) {
      this.el.innerHTML = rawTitle
        ? `<div class="kw-title">${rawTitle}</div><div class="kw-body">${rawTip}</div>`
        : `<div class="kw-body">${rawTip}</div>`;
    } else {
      return;
    }

    this.activeTarget = target;
    this.el.classList.add('visible');
    this.position(e.clientX, e.clientY);
  };

  private onMouseOut = (e: MouseEvent): void => {
    if (!this.activeTarget) return;
    const related = e.relatedTarget as HTMLElement | null;
    if (related && this.activeTarget.contains(related)) return;
    this.activeTarget = null;
    this.el.classList.remove('visible');
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.activeTarget) return;
    this.position(e.clientX, e.clientY);
  };

  private position(cx: number, cy: number): void {
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale') || '1') || 1;
    const x = cx / scale;
    const y = cy / scale;
    const vw = window.innerWidth / scale;
    const vh = window.innerHeight / scale;
    const w = Math.max(220, this.el.offsetWidth || 260);
    const h = Math.max(60, this.el.offsetHeight || 110);
    const left = x + 14 + w > vw - 10 ? Math.max(10, x - w - 14) : Math.max(10, x + 14);
    const top = y + 14 + h > vh - 10 ? Math.max(10, y - h - 14) : Math.max(10, y + 14);
    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
  }

  public dispose(): void {
    document.removeEventListener('mouseover', this.onMouseOver);
    document.removeEventListener('mouseout', this.onMouseOut);
    document.removeEventListener('mousemove', this.onMouseMove);
  }
}
