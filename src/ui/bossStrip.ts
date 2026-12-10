import { ENEMY_TRAIT_META } from '../data/enemies.ts';
import type { Unit } from '../sim/types.ts';

export class BossStripUI {
  private readonly el: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly phaseEl: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly legLbl: HTMLElement;
  private readonly legTimerFill: HTMLElement;
  private readonly resistPips: HTMLElement;
  private readonly traitsLine: HTMLElement;
  private flashTimer = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'boss-strip retro-panel';
    this.el.style.display = 'none';

    const head = document.createElement('div');
    head.className = 'boss-head';
    this.nameEl = document.createElement('span');
    this.nameEl.className = 'boss-name title-font';
    this.phaseEl = document.createElement('span');
    this.phaseEl.style.fontSize = '10px';
    this.phaseEl.style.fontWeight = '700';
    this.hpText = document.createElement('span');
    this.hpText.style.fontSize = '11px';
    this.hpText.style.fontWeight = '700';
    head.append(this.nameEl, this.phaseEl, this.hpText);

    const track = document.createElement('div');
    track.className = 'boss-hp-track';
    this.hpFill = document.createElement('div');
    this.hpFill.className = 'hp-fill enemy';
    const notch = document.createElement('div');
    notch.className = 'boss-hp-notch';
    notch.title = 'Phase 2 Transformation Threshold (50% HP)';
    track.append(this.hpFill, notch);

    const sub = document.createElement('div');
    sub.className = 'boss-sub-row';

    const legWrap = document.createElement('div');
    legWrap.style.flex = '1';
    legWrap.dataset.kw = 'legendary_action';
    this.legLbl = document.createElement('span');
    this.legLbl.textContent = 'LEGENDARY ACTION';
    this.legLbl.style.fontSize = '9.5px';
    this.legLbl.style.fontWeight = '700';
    const legTrack = document.createElement('div');
    legTrack.className = 'timer-track';
    this.legTimerFill = document.createElement('div');
    this.legTimerFill.className = 'timer-fill enemy';
    legTrack.appendChild(this.legTimerFill);
    legWrap.append(this.legLbl, legTrack);

    const resWrap = document.createElement('div');
    resWrap.dataset.kw = 'legendary_resistance';
    const resLbl = document.createElement('span');
    resLbl.textContent = 'LEG RES:';
    resLbl.style.fontSize = '9.5px';
    this.resistPips = document.createElement('span');
    resWrap.append(resLbl, this.resistPips);

    sub.append(legWrap, resWrap);

    this.traitsLine = document.createElement('div');
    this.traitsLine.style.cssText = 'font-size:10px; margin-top:3px; display:flex; flex-wrap:wrap; gap:6px;';

    this.el.append(head, track, sub, this.traitsLine);
    parent.appendChild(this.el);
  }

  public flashTelegraph(): void {
    this.flashTimer = 1.2;
    this.el.classList.add('telegraph-flash');
  }

  public sync(boss: Unit | undefined, realDt: number): void {
    if (!boss) {
      this.el.style.display = 'none';
      return;
    }
    this.el.style.display = 'block';

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - realDt);
      if (this.flashTimer <= 0) {
        this.el.classList.remove('telegraph-flash');
      }
    }

    const icon = boss.bossKind === 'dreadlord' ? '☠ ' : boss.bossKind === 'archwarlord' ? '🔥 ' : '👑 ';
    this.nameEl.textContent = `${icon}${boss.name}`;
    this.phaseEl.textContent = boss.legendary?.phase2Triggered
      ? (boss.bossPhase2Name ?? 'PHASE 2: ENRAGED')
      : (boss.bossPhase1Name ?? 'PHASE 1');
    const thp = boss.tempHp && boss.tempHp > 0 ? ` (+${boss.tempHp} THP)` : '';
    this.hpText.textContent = boss.state === 'dead' ? 'SLAIN' : `${boss.hp}/${boss.maxHp} HP${thp}`;
    this.hpFill.style.width = `${Math.max(0, (boss.hp / Math.max(1, boss.maxHp)) * 100)}%`;

    this.legLbl.textContent = boss.bossLegActionName
      ? `LEGENDARY: ${boss.bossLegActionName}`
      : 'LEGENDARY ACTION';

    if (boss.legendary) {
      const pct = (boss.legendary.actionTimer / Math.max(1, boss.legendary.actionPeriod)) * 100;
      this.legTimerFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;

      this.resistPips.innerHTML = '';
      for (let i = 0; i < boss.legendary.maxResist; i++) {
        const pip = document.createElement('span');
        pip.className = `leg-pip ${i >= boss.legendary.resist ? 'spent' : ''}`;
        this.resistPips.appendChild(pip);
      }
    }

    const tags: string[] = [];
    if (boss.vulnerabilities?.length) {
      tags.push(`<strong>WEAK 2×:</strong> ${boss.vulnerabilities.map((v) => v.toUpperCase()).join(', ')}`);
    }
    if (boss.resistances?.length || boss.immunities?.length) {
      const strong = [
        ...(boss.immunities ?? []).map((x) => `${x.toUpperCase()} (IMM)`),
        ...(boss.resistances ?? []).map((x) => x.toUpperCase()),
      ];
      tags.push(`<strong>RESIST:</strong> ${strong.join(', ')}`);
    }
    if (boss.enemyTraits?.length) {
      tags.push(`<strong>TRAITS:</strong> ${boss.enemyTraits.map((t) => ENEMY_TRAIT_META[t]?.short ?? t).join(' · ')}`);
    }
    this.traitsLine.innerHTML = tags.map((t) => `<span>${t}</span>`).join('<span>|</span>');
  }

  public dispose(): void {
    this.el.remove();
  }
}
