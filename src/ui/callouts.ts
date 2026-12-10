import type { SceneManager } from '../render/sceneManager.ts';
import type { VfxManager } from '../render/vfxManager.ts';
import type { CalloutStyle, SimEvent, Team } from '../sim/types.ts';

interface BubbleItem {
  el: HTMLElement;
  unitId: string;
  age: number;
  duration: number;
  isWindup: boolean;
}

interface FloaterItem {
  el: HTMLElement;
  unitId: string;
  age: number;
  duration: number;
  offsetX: number;
}

export class CalloutsUI {
  private readonly legendBanner: HTMLElement;
  private readonly goldFlash: HTMLElement;
  private readonly damageFlash: HTMLElement;
  private bannerTimer = 0;
  private dmgFlashTimer = 0;
  private bubbles: BubbleItem[] = [];
  private floaters: FloaterItem[] = [];
  public showFloatingNumbers = true;

  constructor(
    private readonly worldOverlay: HTMLElement,
    private readonly sceneManager: SceneManager,
    private readonly vfx: VfxManager,
  ) {
    this.goldFlash = document.createElement('div');
    this.goldFlash.className = 'gold-flash';

    this.damageFlash = document.createElement('div');
    this.damageFlash.className = 'damage-flash';

    this.legendBanner = document.createElement('div');
    this.legendBanner.className = 'legendary-banner';

    this.worldOverlay.append(this.goldFlash, this.damageFlash, this.legendBanner);
  }

  public triggerGoldFlash(active: boolean): void {
    this.goldFlash.classList.toggle('active', active);
  }

  public triggerDamageFlash(): void {
    this.damageFlash.classList.add('active');
    this.dmgFlashTimer = 0.28;
  }

  public setInspireTargets(unitIds: Set<string>): void {
    for (const b of this.bubbles) {
      b.el.classList.toggle('inspire-target', b.isWindup && unitIds.has(b.unitId));
    }
  }

  public handleEvent(ev: SimEvent): void {
    if (ev.type === 'CALLOUT') {
      if (ev.isBanner) {
        this.showBanner(ev.text);
        return;
      }
      if (ev.unitId) {
        if (ev.isWindup || ev.style === 'gold' || ev.style === 'crit' || ev.style === 'danger') {
          this.spawnBubble(ev.unitId, ev.team, ev.text, ev.style, Boolean(ev.isWindup));
        } else if (this.showFloatingNumbers) {
          this.spawnFloater(ev.unitId, ev.text, '#cfe3ff');
        }
      }
    } else if (ev.type === 'CAST_WINDUP_CANCELLED') {
      this.removeWindupBubble(ev.unitId);
    } else if (ev.type === 'ATTACK_ROLLED' && this.showFloatingNumbers) {
      if (ev.result === 'miss' || ev.result === 'nat1') {
        this.spawnFloater(ev.targetId, ev.result === 'nat1' ? 'NAT 1! MISS' : 'MISS', '#b0bfd9');
      }
    } else if (ev.type === 'DAMAGE_DEALT' && this.showFloatingNumbers) {
      const label = ev.isCrit ? `CRIT! -${ev.amount}` : `-${ev.amount}`;
      const color = ev.isCrit ? '#ffe47a' : '#ff6b6b';
      this.spawnFloater(ev.targetId, label, color);
    } else if (ev.type === 'HEALED' && this.showFloatingNumbers) {
      this.spawnFloater(ev.targetId, `+${ev.amount}`, '#4cd97b');
    }
  }

  public showBanner(text: string): void {
    this.legendBanner.textContent = text;
    this.legendBanner.classList.add('visible');
    this.bannerTimer = 2.6;
  }

  private spawnBubble(
    unitId: string,
    team: Team | undefined,
    text: string,
    style: CalloutStyle,
    isWindup: boolean,
  ): void {
    if (isWindup) {
      this.removeWindupBubble(unitId);
    }
    const el = document.createElement('div');
    el.className = 'callout-bubble';
    if (team === 'enemy') el.classList.add('enemy');
    if (style === 'gold') el.classList.add('gold');
    if (style === 'crit') el.classList.add('crit');
    if (isWindup && team === 'hero') {
      el.classList.add('hero-windup');
    }
    el.textContent = text;
    this.worldOverlay.appendChild(el);
    this.bubbles.push({
      el,
      unitId,
      age: 0,
      duration: isWindup ? 1.15 : 1.35,
      isWindup,
    });
  }

  private removeWindupBubble(unitId: string): void {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      if (this.bubbles[i].unitId === unitId && this.bubbles[i].isWindup) {
        this.bubbles[i].el.remove();
        this.bubbles.splice(i, 1);
      }
    }
  }

  private spawnFloater(unitId: string, text: string, color: string): void {
    const el = document.createElement('div');
    el.className = 'floater-text';
    el.style.color = color;
    el.textContent = text;
    this.worldOverlay.appendChild(el);
    this.floaters.push({
      el,
      unitId,
      age: 0,
      duration: 1.15,
      offsetX: (Math.random() - 0.5) * 16,
    });
  }

  public update(realDt: number, paused = false): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) {
        this.legendBanner.classList.remove('visible');
      }
    }
    if (this.dmgFlashTimer > 0) {
      this.dmgFlashTimer -= realDt;
      if (this.dmgFlashTimer <= 0) {
        this.damageFlash.classList.remove('active');
      }
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (!(paused && b.isWindup)) {
        b.age += realDt;
      }
      if (b.age >= b.duration) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      const anchor = this.vfx.getUnitScreenAnchor(b.unitId);
      if (!anchor) {
        b.el.style.display = 'none';
        continue;
      }
      const pos = this.sceneManager.worldToScreen(anchor);
      if (!pos.visible) {
        b.el.style.display = 'none';
        continue;
      }
      b.el.style.display = 'block';
      b.el.style.left = `${pos.x}px`;
      b.el.style.top = `${pos.y - 42}px`;
      b.el.style.opacity =
        paused && b.isWindup
          ? '1'
          : b.age > b.duration - 0.25
            ? `${(b.duration - b.age) / 0.25}`
            : '1';
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += realDt;
      if (f.age >= f.duration) {
        f.el.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      const anchor = this.vfx.getUnitScreenAnchor(f.unitId);
      if (!anchor) {
        f.el.style.display = 'none';
        continue;
      }
      const pos = this.sceneManager.worldToScreen(anchor);
      if (!pos.visible) {
        f.el.style.display = 'none';
        continue;
      }
      const rise = (f.age / f.duration) * 32;
      f.el.style.display = 'block';
      f.el.style.left = `${pos.x + f.offsetX}px`;
      f.el.style.top = `${pos.y - 46 - rise}px`;
      f.el.style.opacity = f.age > f.duration - 0.35 ? `${(f.duration - f.age) / 0.35}` : '1';
    }
  }

  public clearAll(): void {
    this.bannerTimer = 0;
    this.dmgFlashTimer = 0;
    this.legendBanner.classList.remove('visible');
    this.goldFlash.classList.remove('active');
    this.damageFlash.classList.remove('active');
    for (const b of this.bubbles) b.el.remove();
    for (const f of this.floaters) f.el.remove();
    this.bubbles = [];
    this.floaters = [];
  }

  public dispose(): void {
    this.clearAll();
    this.goldFlash.remove();
    this.damageFlash.remove();
    this.legendBanner.remove();
  }
}
