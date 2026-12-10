import { ENEMY_TRAIT_META } from '../data/enemies.ts';
import { effectiveAc } from '../sim/rules5e.ts';
import type { Unit } from '../sim/types.ts';

export class EnemyStripUI {
  private readonly el: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('aside');
    this.el.className = 'enemy-strip retro-panel';
    parent.appendChild(this.el);
  }

  public sync(enemies: Unit[]): void {
    this.el.innerHTML = '';
    for (const e of enemies) {
      const row = document.createElement('div');
      row.className = `enemy-row ${e.isBoss ? 'boss' : ''} ${e.state === 'dead' ? 'dead' : ''}`;

      const top = document.createElement('div');
      top.className = 'enemy-row-top';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = `${e.isBoss ? '👑 ' : ''}${e.name}`;
      const hpSpan = document.createElement('span');
      hpSpan.textContent = e.state === 'dead' ? 'SLAIN' : `${e.hp}/${e.maxHp} AC ${effectiveAc(e)}`;
      top.append(nameSpan, hpSpan);
      row.appendChild(top);

      if (e.state !== 'dead' && (e.vulnerabilities?.length || e.enemyTraits?.length)) {
        const meta = document.createElement('div');
        meta.style.cssText = 'font-size:9px; display:flex; gap:5px; flex-wrap:wrap; margin:1px 0 2px; opacity:0.9;';
        const bits: string[] = [];
        if (e.enemyTraits?.length) {
          bits.push(e.enemyTraits.map((t) => ENEMY_TRAIT_META[t]?.short ?? t).join('·'));
        }
        if (e.vulnerabilities?.length) {
          bits.push(`Weak:${e.vulnerabilities.map((v) => v.slice(0, 4).toUpperCase()).join('/')}`);
        }
        meta.textContent = bits.join(' | ');
        row.appendChild(meta);
      }

      const hpTrack = document.createElement('div');
      hpTrack.className = 'hp-track';
      const hpFill = document.createElement('div');
      hpFill.className = 'hp-fill enemy';
      hpFill.style.width = `${Math.max(0, (e.hp / Math.max(1, e.maxHp)) * 100)}%`;
      hpTrack.appendChild(hpFill);
      row.appendChild(hpTrack);

      const tTrack = document.createElement('div');
      tTrack.className = 'timer-track';
      const tFill = document.createElement('div');
      tFill.className = 'timer-fill enemy';
      tFill.style.width = `${Math.min(100, Math.max(0, e.timer * 100))}%`;
      tTrack.appendChild(tFill);
      row.appendChild(tTrack);

      this.el.appendChild(row);
    }
  }

  public dispose(): void {
    this.el.remove();
  }
}
