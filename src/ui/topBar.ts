import { BLESSINGS } from '../data/blessings.ts';
import { ENCOUNTERS } from '../data/encounters.ts';
import type { CombatEngine } from '../sim/combatEngine.ts';
import { DIFFICULTIES, formatDifficultySummary } from '../sim/difficulty.ts';
import type { RunState } from '../sim/economy.ts';
import type { ToastUI } from './toast.ts';

export interface TopBarCallbacks {
  onMenu: () => void;
  onOpenRoster?: () => void;
  onOpenMap?: () => void;
  onUseConsumable?: (beltIdx: number) => void;
}

const CONSUMABLE_BADGE: Record<string, string> = {
  heal: 'H',
  greater_heal: 'H+',
  oil_sharpness: 'O',
  resist_fire: 'R',
  speed: 'S',
  diamond: 'D',
};

export class TopBarUI {
  public readonly el: HTMLElement;
  private readonly locEl: HTMLElement;
  private readonly tierBadge: HTMLElement;
  private readonly goldBadge: HTMLElement;
  private readonly guildBadge: HTMLElement;
  private readonly pipsEl: HTMLElement;
  private readonly blessingRow: HTMLElement;
  private readonly beltSlots: HTMLButtonElement[] = [];
  private allowConsumables = false;

  constructor(
    parent: HTMLElement,
    private readonly toast: ToastUI,
    private readonly cb: TopBarCallbacks,
  ) {
    this.el = document.createElement('header');
    this.el.className = 'top-bar retro-panel';

    // Left: Location, Difficulty, Gold
    const left = document.createElement('div');
    left.className = 'top-bar-sec';
    this.locEl = document.createElement('span');
    this.locEl.className = 'top-loc title-font';
    this.tierBadge = document.createElement('span');
    this.tierBadge.className = 'badge-pill';
    this.tierBadge.textContent = 'STORY';
    this.goldBadge = document.createElement('span');
    this.goldBadge.className = 'badge-pill gold-badge';
    this.goldBadge.textContent = '25 G';
    this.goldBadge.dataset.tip = 'Party Gold — spend at Guild Outposts & Events.';
    left.append(this.locEl, this.tierBadge, this.goldBadge);

    // Center-Left: Guild Tier & Auto DM Inspiration pips
    const centerL = document.createElement('div');
    centerL.className = 'top-bar-sec';
    this.guildBadge = document.createElement('span');
    this.guildBadge.className = 'badge-pill';
    this.guildBadge.textContent = 'GUILD T1';
    this.guildBadge.dataset.tip = 'Guild Reputation Tier — governs Outpost Mercenary level & gear odds.';

    const inspLabel = document.createElement('span');
    inspLabel.className = 'top-insp-lbl';
    inspLabel.dataset.kw = 'dm_inspiration';
    inspLabel.textContent = 'Auto-Insp:';
    this.pipsEl = document.createElement('span');
    this.pipsEl.className = 'inspire-pips';
    this.pipsEl.dataset.kw = 'dm_inspiration';
    centerL.append(this.guildBadge, inspLabel, this.pipsEl);

    // Center-Right: Active Patron Blessings + 4-Slot Consumable Belt
    const centerR = document.createElement('div');
    centerR.className = 'top-bar-sec';
    this.blessingRow = document.createElement('div');
    this.blessingRow.className = 'socket-row';

    const beltRow = document.createElement('div');
    beltRow.className = 'socket-row';
    for (let i = 0; i < 4; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'empty-socket belt-slot-btn';
      btn.textContent = '·';
      btn.dataset.tip = `Consumable Belt Slot ${i + 1} (Empty)`;
      btn.addEventListener('click', () => {
        btn.blur();
        if (!this.allowConsumables) {
          this.toast.show('Consumables can only be used during Pre-Fight Staging.');
          return;
        }
        this.cb.onUseConsumable?.(i);
      });
      this.beltSlots.push(btn);
      beltRow.appendChild(btn);
    }
    centerR.append(this.blessingRow, beltRow);

    // Right: Quick Buttons [I] Party, [M] Map, [Esc] Menu
    const right = document.createElement('div');
    right.className = 'top-bar-sec';

    const mkBtn = (label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'retro-btn';
      b.textContent = label;
      b.addEventListener('click', () => {
        b.blur();
        onClick();
      });
      return b;
    };

    right.append(
      mkBtn('[I] Party', () => {
        if (this.cb.onOpenRoster) {
          this.cb.onOpenRoster();
        } else {
          this.toast.show('Roster & Pack not available on this screen.');
        }
      }),
      mkBtn('[M] Map', () => {
        if (this.cb.onOpenMap) {
          this.cb.onOpenMap();
        } else {
          this.toast.show('Viewing Act Map.');
        }
      }),
      mkBtn('[Esc] Menu', () => this.cb.onMenu()),
    );

    this.el.append(left, centerL, centerR, right);
    parent.appendChild(this.el);
  }

  public sync(engine: CombatEngine, run?: RunState): void {
    const enc = ENCOUNTERS[engine.encounterId];
    const modeLabel = run?.mode === 'run' ? `Act ${run.act}` : 'Sandbox';
    this.locEl.textContent = `${modeLabel} · ${enc.name}`;

    if (run) {
      this.syncRun(run, engine.phase === 'staging', false);
    }

    this.renderPips(engine.inspiration.cur, engine.inspiration.max);
  }

  public syncRun(
    run: RunState,
    allowConsumables: boolean,
    updateLoc = true,
    customLocText?: string,
  ): void {
    this.allowConsumables = allowConsumables;
    if (updateLoc) {
      this.locEl.textContent = customLocText ?? `Act ${run.act} · Shattered Borderlands`;
    }
    const diffCfg = DIFFICULTIES[run.difficulty];
    this.tierBadge.textContent =
      run.mode === 'sandbox' ? `${diffCfg.shortLabel} · Sandbox` : diffCfg.shortLabel;
    this.tierBadge.className = `badge-pill diff-pill diff-${run.difficulty}`;
    this.tierBadge.dataset.tip = `${diffCfg.label} Mode: ${formatDifficultySummary(run.difficulty)}`;
    this.goldBadge.textContent = `${run.gold} G`;
    this.guildBadge.textContent = `Guild T${run.guildTier}`;

    this.renderPips(run.inspiration.cur, run.inspiration.max);
    this.renderBlessings(run);

    for (let i = 0; i < 4; i++) {
      const item = run.consumableBelt[i];
      const btn = this.beltSlots[i];
      if (!btn) continue;
      if (item) {
        btn.classList.add('filled');
        btn.textContent = CONSUMABLE_BADGE[item.effect] ?? 'P';
        btn.style.cursor = allowConsumables ? 'pointer' : 'default';
        btn.dataset.tip = `${item.name}: ${item.summary}${allowConsumables ? ' (Click to apply)' : ''}`;
      } else {
        btn.classList.remove('filled');
        btn.textContent = '·';
        btn.style.cursor = 'default';
        btn.dataset.tip = `Consumable Belt Slot ${i + 1} (Empty)`;
      }
    }
  }

  private renderBlessings(run: RunState): void {
    this.blessingRow.innerHTML = '';
    if (run.blessings.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'empty-socket';
      empty.textContent = '✦';
      empty.dataset.tip = 'Patron Blessings — select your Starting Blessing after Tavern Draft.';
      this.blessingRow.appendChild(empty);
      return;
    }
    for (const bid of run.blessings) {
      const b = BLESSINGS[bid];
      const chip = document.createElement('span');
      chip.className = 'blessing-hud-pill';
      chip.textContent = `${b.sigil} ${b.domain}`;
      chip.dataset.tip = `${b.name}: ${b.summary}`;
      this.blessingRow.appendChild(chip);
    }
  }

  private renderPips(cur: number, max: number): void {
    this.pipsEl.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const p = document.createElement('span');
      p.className = `inspire-pip ${i < cur ? 'filled' : ''}`;
      this.pipsEl.appendChild(p);
    }
  }

  public setVisible(visible: boolean): void {
    this.el.style.display = visible ? 'flex' : 'none';
  }

  public dispose(): void {
    this.el.remove();
  }
}
