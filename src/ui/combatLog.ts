import type { SimEvent } from '../sim/types.ts';

export type LogFilter = 'all' | 'rolls' | 'ai';

interface LogEntry {
  text: string;
  cls: string;
  tags: Array<'rolls' | 'ai'>;
}

export class CombatLogUI {
  private readonly dock: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly list: HTMLElement;
  private readonly tabBtns = new Map<LogFilter, HTMLButtonElement>();

  private collapsed = true;
  private filter: LogFilter = 'all';
  private entries: LogEntry[] = [];
  private readonly maxEntries = 300;
  public exactRolls = true;

  constructor(parent: HTMLElement) {
    this.dock = document.createElement('aside');
    this.dock.className = 'log-dock';

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.className = 'retro-btn';
    this.toggleBtn.textContent = 'Show Log (L)';
    this.toggleBtn.addEventListener('click', () => {
      this.toggleBtn.blur();
      this.toggle();
    });
    this.dock.appendChild(this.toggleBtn);

    this.panel = document.createElement('div');
    this.panel.className = 'combat-log-panel retro-panel collapsed';

    const hdr = document.createElement('div');
    hdr.className = 'combat-log-header';
    const title = document.createElement('span');
    title.className = 'title-font';
    title.textContent = 'Combat Log';

    const tabs = document.createElement('div');
    tabs.className = 'log-tabs';
    for (const f of ['all', 'rolls', 'ai'] as LogFilter[]) {
      const b = document.createElement('button');
      b.className = `log-tab ${f === 'all' ? 'active' : ''}`;
      b.textContent = f.toUpperCase();
      b.addEventListener('click', () => {
        b.blur();
        this.setFilter(f);
      });
      this.tabBtns.set(f, b);
      tabs.appendChild(b);
    }
    hdr.append(title, tabs);
    this.panel.appendChild(hdr);

    this.list = document.createElement('div');
    this.list.className = 'combat-log-list';
    this.panel.appendChild(this.list);

    this.dock.appendChild(this.panel);
    parent.appendChild(this.dock);
  }

  public setFilter(f: LogFilter): void {
    this.filter = f;
    for (const [key, btn] of this.tabBtns) {
      btn.classList.toggle('active', key === f);
    }
    this.rerender();
  }

  public toggle(): void {
    this.collapsed = !this.collapsed;
    this.panel.classList.toggle('collapsed', this.collapsed);
    this.toggleBtn.textContent = this.collapsed ? 'Show Log (L)' : 'Hide Log (L)';
  }

  public clear(): void {
    this.entries = [];
    this.list.innerHTML = '';
  }

  private matchesFilter(entry: LogEntry): boolean {
    if (this.filter === 'all') return true;
    return entry.tags.includes(this.filter);
  }

  private rerender(): void {
    this.list.innerHTML = '';
    for (const e of this.entries) {
      if (this.matchesFilter(e)) {
        this.appendDomLine(e);
      }
    }
    this.list.scrollTop = this.list.scrollHeight;
  }

  private appendDomLine(entry: LogEntry): void {
    const line = document.createElement('div');
    line.className = `log-line ${entry.cls}`;
    line.textContent = entry.text;
    this.list.appendChild(line);
  }

  public addEntry(text: string, cls: string, tags: Array<'rolls' | 'ai'> = []): void {
    const entry: LogEntry = { text, cls, tags };
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
      if (this.list.children.length >= this.maxEntries) {
        this.list.firstElementChild?.remove();
      }
    }
    if (this.matchesFilter(entry)) {
      this.appendDomLine(entry);
      this.list.scrollTop = this.list.scrollHeight;
    }
  }

  public handleEvent(ev: SimEvent): void {
    const ts = `[${ev.t.toFixed(1)}s] `;
    switch (ev.type) {
      case 'INITIATIVE_ROLLED':
        this.addEntry(
          this.exactRolls
            ? `${ts}INIT ${ev.unitName}: d20(${ev.roll})+${ev.bonus} = ${ev.total} (Timer ${Math.round(ev.startTimer * 100)}%)`
            : `${ts}INIT ${ev.unitName}: ${ev.total}`,
          'ai',
          ['rolls'],
        );
        break;
      case 'AI_DECISION': {
        const opts = ev.topOptions.map((o) => `${o.abilityName} ${o.pct}%`).join(' | ');
        this.addEntry(`${ts}AI ${ev.unitName}: ${opts}`, 'ai', ['ai']);
        break;
      }
      case 'AI_BLUNDER':
        this.addEntry(`${ts}BLUNDER: ${ev.text}`, 'blunder', ['ai']);
        break;
      case 'ATTACK_ROLLED': {
        const resLabel =
          ev.result === 'crit'
            ? 'CRIT!'
            : ev.result === 'nat1'
              ? 'NAT 1 MISS'
              : ev.result === 'hit'
                ? 'HIT'
                : 'MISS';
        if (this.exactRolls) {
          const rollStr =
            ev.rolls.length > 1 ? `d20(${ev.rolls.join(',')})→${ev.kept}` : `d20(${ev.kept})`;
          const blessStr = ev.blessBonus > 0 ? `+1d4(${ev.blessBonus})` : '';
          const advTag = ev.advState !== 'normal' ? ` [${ev.advState.toUpperCase()}]` : '';
          this.addEntry(
            `${ts}${ev.attackerName} → ${ev.targetName} (${ev.weaponName})${advTag}: ${rollStr}+${ev.bonus}${blessStr} = ${ev.total} vs AC ${ev.ac} — ${resLabel}`,
            ev.result === 'crit' ? 'crit' : 'attack',
            ['rolls'],
          );
        } else {
          this.addEntry(
            `${ts}${ev.attackerName} ${resLabel.toLowerCase()} ${ev.targetName} (${ev.weaponName})`,
            ev.result === 'crit' ? 'crit' : 'attack',
            ['rolls'],
          );
        }
        break;
      }
      case 'SAVE_ROLLED': {
        if (this.exactRolls) {
          const blessStr = ev.blessBonus > 0 ? `+1d4(${ev.blessBonus})` : '';
          this.addEntry(
            `${ts}${ev.unitName} ${ev.ability.toUpperCase()} save (${ev.sourceName}): ${ev.roll}+${ev.bonus}${blessStr} = ${ev.total} vs DC ${ev.dc} — ${ev.success ? 'SUCCESS' : 'FAIL'}`,
            ev.success ? 'attack' : 'danger',
            ['rolls'],
          );
        } else {
          this.addEntry(
            `${ts}${ev.unitName} ${ev.success ? 'saves' : 'fails'} vs ${ev.sourceName}`,
            ev.success ? 'attack' : 'danger',
            ['rolls'],
          );
        }
        break;
      }
      case 'DAMAGE_DEALT': {
        const note = ev.extraNote ? ` [${ev.extraNote}]` : '';
        this.addEntry(
          `${ts}  ↳ ${ev.targetName} takes ${ev.amount} ${ev.damageType} damage${note}`,
          ev.isCrit ? 'crit' : 'danger',
        );
        break;
      }
      case 'HEALED':
        this.addEntry(
          `${ts}${ev.sourceName} heals ${ev.targetName} (${ev.spellName}) for +${ev.amount} HP`,
          'heal',
        );
        break;
      case 'CONCENTRATION_STARTED':
        this.addEntry(`${ts}${ev.unitName} begins Concentrating on ${ev.spellName}`, 'ai', ['ai']);
        break;
      case 'CONCENTRATION_BROKEN':
        this.addEntry(
          `${ts}CONCENTRATION BROKEN: ${ev.unitName} lost ${ev.spellName} (${ev.reason})`,
          'danger',
          ['ai'],
        );
        break;
      case 'REACTION_TRIGGERED':
        this.addEntry(
          `${ts}REACTION: ${ev.unitName} uses ${ev.reactionName} (${ev.triggerDesc})`,
          'inspire',
        );
        break;
      case 'INSPIRATION_REROLL':
        this.addEntry(
          `${ts}DM INSPIRATION! (d20=${ev.roll}) ${ev.unitName} vetoed ${ev.vetoedName} → rerolled ${ev.newName} (${ev.chargesLeft} left)`,
          'inspire',
          ['ai', 'rolls'],
        );
        break;
      case 'SUDDEN_DEATH':
        this.addEntry(
          `${ts}SUDDEN DEATH FATIGUE x${ev.stacks}! (Damage ${Math.round(ev.damageMult * 100)}%, Healing ${Math.round(ev.healMult * 100)}%)`,
          'boss',
        );
        break;
      case 'LEGENDARY_ACTION':
        this.addEntry(
          `${ts}LEGENDARY ACTION — ${ev.unitName}: ${ev.actionName} (${ev.detail})`,
          'boss',
        );
        break;
      case 'LEGENDARY_RESISTANCE':
        this.addEntry(
          `${ts}LEGENDARY RESISTANCE — ${ev.unitName} resists ${ev.sourceName} (${ev.remaining} left)`,
          'boss',
        );
        break;
      case 'PHASE_CHANGE':
        this.addEntry(`${ts}BOSS PHASE: ${ev.unitName} enters ${ev.phaseName}!`, 'boss');
        break;
      case 'DEATH_SAVE_ROLLED':
        this.addEntry(
          `${ts}DEATH SAVE ${ev.unitName}: d20(${ev.roll}) → ${ev.outcome.toUpperCase()} (${ev.successes}S / ${ev.failures}F)`,
          ev.outcome === 'nat20' ? 'heal' : 'danger',
          ['rolls'],
        );
        break;
      case 'UNIT_DOWNED':
        this.addEntry(`${ts}${ev.unitName} falls unconscious (0 HP)!`, 'danger');
        break;
      case 'UNIT_REVIVED':
        this.addEntry(
          `${ts}${ev.unitName} rises at ${ev.hp} HP!`,
          'heal',
        );
        break;
      case 'UNIT_DIED':
        this.addEntry(`${ts}${ev.unitName} has been slain!`, 'danger');
        break;
      case 'COMBAT_END':
        this.addEntry(
          `${ts}=== COMBAT ENDED: ${ev.result.toUpperCase()} in ${ev.duration.toFixed(1)}s ===`,
          ev.result === 'victory' ? 'inspire' : 'danger',
        );
        break;
    }
  }

  public dispose(): void {
    this.dock.remove();
  }
}
