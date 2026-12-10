import { alignmentLabel } from '../data/alignments.ts';
import { TRAITS } from '../data/traits.ts';
import { getSpriteSet } from '../render/spriteFactory.ts';
import type { CombatEngine } from '../sim/combatEngine.ts';
import { effectiveAc } from '../sim/rules5e.ts';
import type { StatusKind, Unit } from '../sim/types.ts';

function statusToKeyword(kind: StatusKind): string | null {
  switch (kind) {
    case 'blessed':
      return 'blessed';
    case 'hasted':
      return 'hasted';
    case 'lethargic':
      return 'lethargy';
    case 'restrained':
      return 'restrained';
    case 'prone':
      return 'prone';
    default:
      return null;
  }
}

interface HeroCardRefs {
  card: HTMLElement;
  acEl: HTMLElement;
  hpFill: HTMLElement;
  hpText: HTMLElement;
  timerFill: HTMLElement;
  subRow: HTMLElement;
  lastSubSig: string;
}

export class HudUI {
  private readonly dock: HTMLElement;
  private readonly partyBar: HTMLElement;
  private readonly inspireBadge: HTMLElement;
  private readonly inspireLabel: HTMLSpanElement;
  private readonly inspirePips: HTMLSpanElement;

  private readonly cardMap = new Map<string, HeroCardRefs>();
  private lastEngine: CombatEngine | null = null;
  private lastInspCur = -1;
  private lastInspMax = -1;

  constructor(parent: HTMLElement) {
    this.dock = document.createElement('div');
    this.dock.className = 'hud-dock';

    this.inspireBadge = document.createElement('div');
    this.inspireBadge.className = 'retro-panel auto-insp-badge';
    this.inspireBadge.dataset.kw = 'dm_inspiration';
    this.inspireLabel = document.createElement('span');
    this.inspirePips = document.createElement('span');
    this.inspirePips.className = 'inspire-pips';
    this.inspirePips.style.marginLeft = '6px';
    this.inspireBadge.append(this.inspireLabel, this.inspirePips);

    this.partyBar = document.createElement('section');
    this.partyBar.className = 'party-hud';

    this.dock.append(this.inspireBadge, this.partyBar);
    parent.appendChild(this.dock);
  }

  private buildCards(engine: CombatEngine): void {
    this.partyBar.innerHTML = '';
    this.cardMap.clear();
    const heroes = engine.getHeroOrder();

    heroes.forEach((h, idx) => {
      const card = document.createElement('div');
      card.className = 'hero-card retro-panel';

      const head = document.createElement('div');
      head.className = 'hero-card-head';

      const portraitWrap = document.createElement('div');
      portraitWrap.className = 'hero-portrait-wrap';
      const set = getSpriteSet(h.visualKind);
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 32;
      pCanvas.height = 32;
      pCanvas.className = 'pixelated';
      pCanvas.getContext('2d')!.drawImage(set.portrait, 0, 0);

      const hk = document.createElement('span');
      hk.className = 'hero-hotkey-badge';
      hk.textContent = `${idx + 1}`;
      portraitWrap.append(pCanvas, hk);

      const titleCol = document.createElement('div');
      titleCol.className = 'hero-title-col';
      const nameEl = document.createElement('div');
      nameEl.className = 'hero-name';
      nameEl.textContent = h.name;
      const metaEl = document.createElement('div');
      metaEl.className = 'hero-meta';

      const traitSpan = document.createElement('span');
      traitSpan.dataset.kw = h.trait;
      traitSpan.textContent = TRAITS[h.trait].name;
      traitSpan.style.cursor = 'help';

      const dotSpan = document.createElement('span');
      dotSpan.textContent = ' · ';

      const alignSpan = document.createElement('span');
      alignSpan.dataset.kw = 'alignment';
      alignSpan.textContent = alignmentLabel(h.alignment);
      alignSpan.style.cursor = 'help';

      metaEl.append(traitSpan, dotSpan, alignSpan);
      titleCol.append(nameEl, metaEl);

      const acEl = document.createElement('span');
      acEl.className = 'ac-badge';
      head.append(portraitWrap, titleCol, acEl);

      const hpRow = document.createElement('div');
      hpRow.className = 'hp-row';
      const hpTrack = document.createElement('div');
      hpTrack.className = 'hp-track';
      const hpFill = document.createElement('div');
      hpFill.className = 'hp-fill';
      hpTrack.appendChild(hpFill);
      const hpText = document.createElement('span');
      hpText.className = 'hp-text';
      hpRow.append(hpTrack, hpText);

      const tTrack = document.createElement('div');
      tTrack.className = 'timer-track';
      const timerFill = document.createElement('div');
      timerFill.className = 'timer-fill';
      tTrack.appendChild(timerFill);

      const subRow = document.createElement('div');
      subRow.className = 'hero-subrow';

      card.append(head, hpRow, tTrack, subRow);
      this.partyBar.appendChild(card);

      this.cardMap.set(h.id, {
        card,
        acEl,
        hpFill,
        hpText,
        timerFill,
        subRow,
        lastSubSig: '',
      });
    });
  }

  public sync(
    engine: CombatEngine,
    _armed: boolean,
    highlightUnitIds: Set<string>,
  ): void {
    if (this.lastEngine !== engine) {
      this.lastEngine = engine;
      this.buildCards(engine);
      this.lastInspCur = -1;
    }

    // Read-only Auto DM Inspiration Safety Net status (100% hands-off combat)
    this.inspireBadge.style.display = engine.phase === 'combat' ? 'inline-flex' : 'none';
    this.inspireLabel.textContent =
      engine.inspiration.cur > 0
        ? 'DM INSPIRATION: AUTO SAFETY NET ACTIVE'
        : 'DM INSPIRATION: DEPLETED';

    if (this.lastInspCur !== engine.inspiration.cur || this.lastInspMax !== engine.inspiration.max) {
      this.lastInspCur = engine.inspiration.cur;
      this.lastInspMax = engine.inspiration.max;
      this.inspirePips.innerHTML = '';
      for (let i = 0; i < engine.inspiration.max; i++) {
        const pip = document.createElement('span');
        pip.className = `inspire-pip ${i < engine.inspiration.cur ? 'filled' : ''}`;
        this.inspirePips.appendChild(pip);
      }
    }

    for (const h of engine.getHeroOrder()) {
      const refs = this.cardMap.get(h.id);
      if (!refs) continue;

      refs.card.classList.toggle('downed', h.state === 'downed' || h.state === 'dead');
      refs.card.classList.toggle('casting', h.state === 'casting');
      refs.card.classList.toggle('inspire-target', highlightUnitIds.has(h.id));

      refs.acEl.textContent = `AC ${effectiveAc(h)}`;
      const frac = Math.max(0, h.hp / Math.max(1, h.maxHp));
      refs.hpFill.style.width = `${frac * 100}%`;
      refs.hpFill.classList.toggle('low', frac <= 0.25);
      refs.hpText.textContent = `${h.hp}/${h.maxHp}`;
      refs.hpText.style.color = frac <= 0.25 ? '#ff7b7b' : '#f7efd8';
      refs.timerFill.style.width = `${Math.min(100, Math.max(0, h.timer * 100))}%`;

      // Rebuild subrow only when signature changes (prevents tooltip flicker)
      const slotSig = `${h.slots[1].cur}/${h.slots[2].cur}/${h.slots[3].cur}/${h.slots[4]?.cur ?? 0}/${h.slots[5]?.cur ?? 0}/${h.slots[6]?.cur ?? 0}`;
      const concSig = h.concentration?.spellName ?? '';
      const stSig = h.statuses.map((s) => `${s.kind}:${s.stacks ?? 1}`).join(',');
      const dsSig = `${h.state}:${h.deathSaves.s}:${h.deathSaves.f}`;
      const sig = `${slotSig}|${concSig}|${stSig}|${dsSig}`;

      if (sig !== refs.lastSubSig) {
        refs.lastSubSig = sig;
        this.renderSubRow(refs.subRow, h);
      }
    }
  }

  private renderSubRow(sub: HTMLElement, h: Unit): void {
    sub.innerHTML = '';
    if (h.state === 'downed' || h.state === 'stable' || h.state === 'dead') {
      const ds = document.createElement('div');
      ds.className = 'death-saves';
      ds.dataset.kw = 'death_saves';
      if (h.state === 'dead') {
        ds.textContent = 'DEAD';
        ds.style.color = '#ff5757';
      } else if (h.state === 'stable') {
        ds.textContent = 'STABLE (0 HP)';
        ds.style.color = '#4cd97b';
      } else {
        const sLbl = document.createElement('span');
        sLbl.textContent = 'S';
        const sPips = document.createElement('span');
        sPips.className = 'ds-pips';
        for (let i = 0; i < 3; i++) {
          const p = document.createElement('span');
          p.className = `ds-pip ${i < h.deathSaves.s ? 'succ' : ''}`;
          sPips.appendChild(p);
        }
        const fLbl = document.createElement('span');
        fLbl.textContent = 'F';
        const fPips = document.createElement('span');
        fPips.className = 'ds-pips';
        for (let i = 0; i < 3; i++) {
          const p = document.createElement('span');
          p.className = `ds-pip ${i < h.deathSaves.f ? 'fail' : ''}`;
          fPips.appendChild(p);
        }
        ds.append(sLbl, sPips, fLbl, fPips);
      }
      sub.appendChild(ds);
      return;
    }

    for (const lvl of [1, 2, 3, 4, 5, 6] as const) {
      const pool = h.slots[lvl];
      if (!pool || pool.max === 0) continue;
      const sg = document.createElement('span');
      sg.className = 'slot-group';
      sg.dataset.kw = 'spell_slots';
      sg.textContent = `L${lvl}:`;
      for (let i = 0; i < pool.max; i++) {
        const pip = document.createElement('span');
        pip.className = `slot-pip ${i >= pool.cur ? 'empty' : ''}`;
        sg.appendChild(pip);
      }
      sub.appendChild(sg);
    }

    if (h.concentration) {
      const cb = document.createElement('span');
      cb.className = 'conc-badge';
      cb.dataset.kw = 'concentration';
      cb.textContent = `CONC: ${h.concentration.spellName}`;
      sub.appendChild(cb);
    }

    const seen = new Set<string>();
    for (const st of h.statuses) {
      if (seen.has(st.kind)) continue;
      seen.add(st.kind);
      const chip = document.createElement('span');
      const warn =
        st.kind === 'lethargic' ||
        st.kind === 'restrained' ||
        st.kind === 'prone' ||
        st.kind === 'grievous_wounds' ||
        st.kind === 'potion_sickness';
      chip.className = `status-chip ${warn ? 'warn' : ''}`;
      const kw = statusToKeyword(st.kind);
      if (kw) chip.dataset.kw = kw;
      const label = st.kind.replace('_', ' ').toUpperCase();
      chip.textContent = st.stacks && st.stacks > 1 ? `${label} x${st.stacks}` : label;
      sub.appendChild(chip);
    }
  }

  public dispose(): void {
    this.dock.remove();
  }
}
