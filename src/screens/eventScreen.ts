import {
  ALL_EVENTS_BY_ID,
  DISPOSITION_META,
  EVENTS_BY_ACT,
  type DungeonEventDef,
} from '../data/events.ts';
import { SPELLS } from '../data/spells.ts';
import type { Router, Screen } from '../app/router.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import { SeededRng } from '../sim/dice.ts';
import { completeMapNode, type RunState } from '../sim/economy.ts';
import {
  applyMirrorStatSwap,
  applyPeddlerUpgradeTrade,
  applyProfaneForgeMastery,
  applyProfaneForgeMelt,
  applySpellStitcherGraft,
  findMatchingAffinityHero,
  resolveDungeonEventChoice,
  rollEventChoiceAffinity,
  type EventResolutionResult,
} from '../sim/eventResolver.ts';
import type { AbilityScore } from '../sim/types.ts';
import type { ToastUI } from '../ui/toast.ts';
import { TopBarUI } from '../ui/topBar.ts';

const STITCH_SPELLS = ['shield', 'misty_step', 'magic_missile', 'healing_word', 'shatter', 'hold_person'];
const ABILITY_KEYS: AbilityScore[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export class EventScreen implements Screen {
  private root: HTMLElement | null = null;
  private topBar: TopBarUI | null = null;
  private eventDef: DungeonEventDef = EVENTS_BY_ACT[1][0];
  private nodeId: string | null = null;
  private rng = new SeededRng(Date.now());
  private resolution: EventResolutionResult | null = null;
  private mirrorSwapsLog: string[] = [];
  private mirrorSwappedHeroIds = new Set<string>();
  private selectedHeroId = '';
  private selectedStatA: AbilityScore = 'str';
  private selectedStatB: AbilityScore = 'dex';
  private selectedPackIdx = 0;
  private selectedSpellId = STITCH_SPELLS[0];

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getRunState: () => RunState,
  ) {}

  public enter(_id: ScreenId, params?: Record<string, unknown>): void {
    const run = this.getRunState();
    if (!run.seenEventIds) run.seenEventIds = [];
    this.nodeId = typeof params?.nodeId === 'string' ? params.nodeId : run.activeNodeId;
    const requestedId = typeof params?.eventId === 'string' ? params.eventId : '';
    const actPool = EVENTS_BY_ACT[run.act] ?? EVENTS_BY_ACT[1];
    this.rng = new SeededRng(
      run.seed + run.actMap.visitedNodeIds.length * 193 + run.act * 911 + requestedId.length * 41,
    );

    let chosen = ALL_EVENTS_BY_ID[requestedId];
    if (!chosen || run.seenEventIds.includes(chosen.id)) {
      const unseen = actPool.filter((e) => !run.seenEventIds.includes(e.id));
      chosen =
        unseen.length > 0
          ? unseen[Math.floor(this.rng.chance() * unseen.length)]
          : chosen ?? actPool[0];
    }
    this.eventDef = chosen;
    if (!run.seenEventIds.includes(chosen.id)) {
      run.seenEventIds.push(chosen.id);
    }

    this.resolution = null;
    this.mirrorSwapsLog = [];
    this.mirrorSwappedHeroIds.clear();
    this.selectedHeroId = run.activeParty.find((h) => h.alive)?.id ?? run.activeParty[0]?.id ?? '';
    this.selectedStatA = 'str';
    this.selectedStatB = 'dex';
    this.selectedPackIdx = 0;
    this.selectedSpellId = STITCH_SPELLS[0];

    this.sceneManager.setDiorama('courtyard');
    this.audio.startAmbient('fire');
    this.audio.playMusic('music:event');
    this.audio.play('event');

    this.topBar = new TopBarUI(this.uiRoot, this.toast, {
      onMenu: () => this.router.openOverlay('PAUSE_MODAL'),
      onOpenRoster: () => this.router.openOverlay('ROSTER_DRAWER'),
    });

    this.root = document.createElement('div');
    this.root.className = 'fantasy-scene-screen';
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private renderInteractivePanel(host: HTMLElement, run: RunState): void {
    const kind = this.eventDef.interactiveKind;
    if (!kind) return;

    const panel = document.createElement('div');
    panel.className = 'event-interactive-panel';

    if (kind === 'mirror_swap') {
      const living = run.activeParty.filter((h) => h.alive);
      if (!living.some((h) => h.id === this.selectedHeroId) && living[0]) {
        this.selectedHeroId = living[0].id;
      }
      const hero = living.find((h) => h.id === this.selectedHeroId);
      const alreadySwapped = hero ? this.mirrorSwappedHeroIds.has(hero.id) : true;

      panel.innerHTML = `
        <div style="font-size:11px; font-weight:800; color:#4b2266; margin-bottom:5px;">
          🪞 Mirror of Inverted Fates — Select Hero &amp; Two Ability Scores to Swap Permanently
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          <select id="ev-hero-sel" class="retro-select" style="font-size:11px;">
            ${living
              .map(
                (h) =>
                  `<option value="${h.id}" ${h.id === this.selectedHeroId ? 'selected' : ''}>${h.name} (${h.classId.toUpperCase()})${this.mirrorSwappedHeroIds.has(h.id) ? ' ✓' : ''}</option>`,
              )
              .join('')}
          </select>
          <select id="ev-stat-a" class="retro-select" style="font-size:11px;">
            ${ABILITY_KEYS.map((k) => `<option value="${k}" ${k === this.selectedStatA ? 'selected' : ''}>${k.toUpperCase()} (${hero?.stats[k] ?? 10})</option>`).join('')}
          </select>
          <span style="font-weight:800;">↔</span>
          <select id="ev-stat-b" class="retro-select" style="font-size:11px;">
            ${ABILITY_KEYS.map((k) => `<option value="${k}" ${k === this.selectedStatB ? 'selected' : ''}>${k.toUpperCase()} (${hero?.stats[k] ?? 10})</option>`).join('')}
          </select>
          <button type="button" id="ev-do-swap" class="retro-btn primary" style="font-size:10.5px; padding:4px 9px;" ${alreadySwapped ? 'disabled' : ''}>
            ${alreadySwapped ? 'Swapped ✓' : 'Swap Stats'}
          </button>
        </div>
        ${
          this.mirrorSwapsLog.length > 0
            ? `<div style="margin-top:6px; font-size:10.5px; color:#1e6b38;">${this.mirrorSwapsLog.map((m) => `<div>✦ ${m}</div>`).join('')}</div>`
            : ''
        }
      `;

      panel.querySelector('#ev-hero-sel')?.addEventListener('change', (e) => {
        this.selectedHeroId = (e.target as HTMLSelectElement).value;
        this.render();
      });
      panel.querySelector('#ev-stat-a')?.addEventListener('change', (e) => {
        this.selectedStatA = (e.target as HTMLSelectElement).value as AbilityScore;
      });
      panel.querySelector('#ev-stat-b')?.addEventListener('change', (e) => {
        this.selectedStatB = (e.target as HTMLSelectElement).value as AbilityScore;
      });
      panel.querySelector('#ev-do-swap')?.addEventListener('click', () => {
        if (!hero || this.mirrorSwappedHeroIds.has(hero.id)) return;
        const res = applyMirrorStatSwap(hero, this.selectedStatA, this.selectedStatB, run);
        if (!res.ok) {
          this.toast.show(res.msg);
          return;
        }
        this.mirrorSwappedHeroIds.add(hero.id);
        this.mirrorSwapsLog.push(res.msg);
        this.audio.play('nat20');
        this.toast.show(res.msg);
        this.render();
      });
      host.appendChild(panel);
      return;
    }

    if (kind === 'profane_forge') {
      const hasPack = run.partyPack.length > 0;
      if (this.selectedPackIdx >= run.partyPack.length) this.selectedPackIdx = 0;
      panel.innerHTML = `
        <div style="font-size:11px; font-weight:800; color:#6b1f1f; margin-bottom:5px;">
          🔥 Profane Anvil — Choose a Party Pack Item to Re-Forge or Melt
        </div>
        ${
          hasPack
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                <select id="ev-pack-sel" class="retro-select" style="font-size:11px; max-width:260px;">
                  ${run.partyPack
                    .map(
                      (it, idx) =>
                        `<option value="${idx}" ${idx === this.selectedPackIdx ? 'selected' : ''}>${it.name} (${it.rarity.toUpperCase()} · ${it.costGold}G)</option>`,
                    )
                    .join('')}
                </select>
                <button type="button" id="ev-forge-mastery" class="retro-btn primary" style="font-size:10.5px; padding:4px 9px;">Forge Universal Mastery (Soulbound)</button>
                <button type="button" id="ev-forge-melt" class="retro-btn parchment-btn" style="font-size:10.5px; padding:4px 9px;">Melt for 2× Gold</button>
              </div>`
            : `<div style="font-size:10.5px; color:var(--ink-muted);">Your Party Pack is empty (unequip an item via [I] Roster to forge it here, or choose a standard option below).</div>`
        }
      `;
      panel.querySelector('#ev-pack-sel')?.addEventListener('change', (e) => {
        this.selectedPackIdx = Number((e.target as HTMLSelectElement).value) || 0;
      });
      panel.querySelector('#ev-forge-mastery')?.addEventListener('click', () => {
        const res = applyProfaneForgeMastery(run, this.selectedPackIdx);
        if (!res.ok) {
          this.toast.show(res.error ?? 'Select an item.');
          return;
        }
        this.resolution = res;
        this.audio.play('nat20');
        completeMapNode(run, this.nodeId);
        this.render();
      });
      panel.querySelector('#ev-forge-melt')?.addEventListener('click', () => {
        const res = applyProfaneForgeMelt(run, this.selectedPackIdx);
        if (!res.ok) {
          this.toast.show(res.error ?? 'Select an item.');
          return;
        }
        this.resolution = res;
        this.audio.play('loot');
        completeMapNode(run, this.nodeId);
        this.render();
      });
      host.appendChild(panel);
      return;
    }

    if (kind === 'spell_stitcher') {
      const living = run.activeParty.filter((h) => h.alive);
      if (!living.some((h) => h.id === this.selectedHeroId) && living[0]) {
        this.selectedHeroId = living[0].id;
      }
      panel.innerHTML = `
        <div style="font-size:11px; font-weight:800; color:#4b2266; margin-bottom:5px;">
          🪡 Spell-Stitcher's Graft — Permanently Sacrifice 20% Max HP to Graft a Spell
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          <select id="ev-stitch-hero" class="retro-select" style="font-size:11px;">
            ${living
              .map(
                (h) =>
                  `<option value="${h.id}" ${h.id === this.selectedHeroId ? 'selected' : ''}>${h.name} (${h.currentHp}/${h.maxHp} HP)</option>`,
              )
              .join('')}
          </select>
          <select id="ev-stitch-spell" class="retro-select" style="font-size:11px;">
            ${STITCH_SPELLS.map((sid) => {
              const sp = SPELLS[sid];
              return `<option value="${sid}" ${sid === this.selectedSpellId ? 'selected' : ''}>${sp?.name ?? sid} (L${sp?.slotLevel ?? 1})</option>`;
            }).join('')}
          </select>
          <button type="button" id="ev-do-stitch" class="retro-btn primary" style="font-size:10.5px; padding:4px 9px;">Graft Spell (-20% Max HP)</button>
        </div>
      `;
      panel.querySelector('#ev-stitch-hero')?.addEventListener('change', (e) => {
        this.selectedHeroId = (e.target as HTMLSelectElement).value;
      });
      panel.querySelector('#ev-stitch-spell')?.addEventListener('change', (e) => {
        this.selectedSpellId = (e.target as HTMLSelectElement).value;
      });
      panel.querySelector('#ev-do-stitch')?.addEventListener('click', () => {
        const target = living.find((h) => h.id === this.selectedHeroId);
        if (!target) return;
        const res = applySpellStitcherGraft(target, this.selectedSpellId, run);
        if (!res.ok) {
          this.toast.show(res.error ?? 'Cannot graft spell.');
          return;
        }
        this.resolution = res;
        this.audio.play('spell');
        completeMapNode(run, this.nodeId);
        this.render();
      });
      host.appendChild(panel);
      return;
    }

    if (kind === 'peddler_trade') {
      const hasPack = run.partyPack.length > 0;
      if (this.selectedPackIdx >= run.partyPack.length) this.selectedPackIdx = 0;
      panel.innerHTML = `
        <div style="font-size:11px; font-weight:800; color:#7a4e0b; margin-bottom:5px;">
          🧳 Peddler's Blind Relic Upgrade — Trade 1 Pack Item for a +1 Rarity Unweighted Relic
        </div>
        ${
          hasPack
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                <select id="ev-peddler-sel" class="retro-select" style="font-size:11px; max-width:260px;">
                  ${run.partyPack
                    .map(
                      (it, idx) =>
                        `<option value="${idx}" ${idx === this.selectedPackIdx ? 'selected' : ''}>${it.name} (${it.rarity.toUpperCase()})</option>`,
                    )
                    .join('')}
                </select>
                <button type="button" id="ev-do-trade" class="retro-btn primary" style="font-size:10.5px; padding:4px 9px;">Trade Up (+1 Rarity)</button>
              </div>`
            : `<div style="font-size:10.5px; color:var(--ink-muted);">No items in Party Pack to trade up (unequip gear via [I] Roster or buy/leave below).</div>`
        }
      `;
      panel.querySelector('#ev-peddler-sel')?.addEventListener('change', (e) => {
        this.selectedPackIdx = Number((e.target as HTMLSelectElement).value) || 0;
      });
      panel.querySelector('#ev-do-trade')?.addEventListener('click', () => {
        const res = applyPeddlerUpgradeTrade(run, this.selectedPackIdx, this.rng);
        if (!res.ok) {
          this.toast.show(res.error ?? 'Cannot trade item.');
          return;
        }
        this.resolution = res;
        this.audio.play('loot');
        completeMapNode(run, this.nodeId);
        this.render();
      });
      host.appendChild(panel);
    }
  }

  private render(): void {
    if (!this.root) return;
    const run = this.getRunState();
    const disp = DISPOSITION_META[this.eventDef.disposition];
    this.topBar?.syncRun(run, false, true, `Act ${run.act} Event · ${this.eventDef.title}`);

    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'event-shell fantasy-wood-frame';

    const artPanel = document.createElement('div');
    artPanel.className = 'event-art-col';
    artPanel.innerHTML = `
      <div class="event-art-frame" style="background-image: linear-gradient(180deg, rgba(10,12,24,0.08) 0%, rgba(10,12,24,0.82) 100%), url('${this.eventDef.artPath}');">
        <div class="event-art-footer">
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span class="wax-seal ${disp.tone}">${disp.label.toUpperCase()}</span>
            <span class="wax-seal gold">ACT ${this.eventDef.act}</span>
          </div>
          <div class="title-font" style="font-size:20px; color:var(--gold-bright); margin-top:4px;">${this.eventDef.title}</div>
          <div style="font-size:11px; color:#d7e0f5;">${this.eventDef.subtitle}</div>
        </div>
      </div>
    `;

    const journal = document.createElement('div');
    journal.className = 'event-journal parchment';
    journal.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:6px; margin-bottom:10px; gap:8px;">
        <div>
          <span class="ribbon-banner">Chronicle Ledger · ${disp.label}</span>
          <h2 class="title-font" style="margin:3px 0 0; font-size:24px;">${this.eventDef.title}</h2>
        </div>
        <span class="wax-seal gold">${run.gold} Gold</span>
      </div>
      <p class="event-prompt-text">${this.eventDef.prompt}</p>
      <div id="ev-body" style="display:flex; flex-direction:column; gap:8px; margin-top:10px;"></div>
    `;

    const body = journal.querySelector<HTMLElement>('#ev-body')!;

    if (!this.resolution) {
      this.renderInteractivePanel(body, run);

      for (const ch of this.eventDef.choices) {
        const hasAuto = Boolean(
          ch.autoPassBackground &&
            run.activeParty.some((h) => h.alive && h.background === ch.autoPassBackground),
        );
        const canAfford = !ch.costGold || run.gold >= ch.costGold;
        const affinity =
          ch.checkAbility && ch.dc !== undefined
            ? rollEventChoiceAffinity(this.eventDef.id, ch.id, run.seed + run.act * 911)
            : null;
        const matchedHero = affinity ? findMatchingAffinityHero(run.activeParty, affinity) : null;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'event-choice-btn';
        btn.disabled = !canAfford;

        const tagHtml = ch.checkAbility
          ? hasAuto
            ? `<span class="ev-tag auto">AUTO-PASS (${ch.autoPassBackground!.toUpperCase()})</span>`
            : `<span class="ev-tag check">DC ${ch.dc} ${ch.skillLabel ?? ch.checkAbility.toUpperCase()}</span>`
          : ch.costGold
            ? `<span class="ev-tag cost">${ch.costGold} GOLD</span>`
            : `<span class="ev-tag safe">SAFE</span>`;

        const affinityLine =
          affinity && !hasAuto
            ? matchedHero
              ? `<div style="font-size:10px; color:#1f6a3b; font-weight:700; margin-top:3px;">🎲 Wild Affinity: ${affinity.label} — Matched by ${matchedHero.name} (Adv +2!)</div>`
              : `<div style="font-size:10px; color:#7c4a1d; margin-top:3px;">🎲 Wild Affinity: ${affinity.label} — No party match (Random hero rolls)</div>`
            : '';

        btn.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong style="font-size:12.5px; color:#2b180b;">${ch.label}</strong>
            ${tagHtml}
          </div>
          <div style="font-size:10.5px; color:var(--ink-muted); margin-top:3px;">${ch.summary}</div>
          ${affinityLine}
        `;
        btn.addEventListener('click', () => {
          const res = resolveDungeonEventChoice(run, this.eventDef, ch, this.rng);
          if (!res.ok) {
            this.toast.show(res.error ?? 'Cannot pick that option.');
            return;
          }
          if (this.mirrorSwapsLog.length > 0) {
            res.effectsSummary = [...this.mirrorSwapsLog, ...res.effectsSummary];
          }
          this.resolution = res;
          this.audio.play(res.passed ? 'nat20' : 'nat1');
          if (!res.triggeredEncounterId) {
            completeMapNode(run, this.nodeId);
          }
          this.render();
        });
        body.appendChild(btn);
      }
    } else {
      const r = this.resolution;
      const rollBox = document.createElement('div');
      rollBox.className = `event-result-box ${r.passed ? 'passed' : 'failed'}`;

      let checkLine = '';
      if (r.autoPassed) {
        checkLine = `<div class="ev-roll-line"><strong>BACKGROUND AUTO-PASS</strong> — ${r.heroName} handled it effortlessly!</div>`;
      } else if (r.roll !== undefined && r.dc !== undefined) {
        const sign = (r.bonus ?? 0) >= 0 ? `+${r.bonus ?? 0}` : `${r.bonus ?? 0}`;
        const affinityNote = r.affinity
          ? r.affinityMatched
            ? ` · ✦ ${r.affinity.label} Matched (Adv +2)`
            : ` · 🎲 ${r.affinity.label} (Unmatched — Random Hero)`
          : '';
        checkLine = `<div class="ev-roll-line"><strong>${r.skillLabel ?? 'Check'} (${r.heroName}):</strong> d20${r.rolledWithAdvantage ? ' [ADV]' : ''} (${r.roll}) ${sign} = <strong>${r.total}</strong> vs DC ${r.dc} — <strong>${r.passed ? 'SUCCESS!' : 'FAILED'}</strong>${affinityNote}</div>`;
      }

      const isLegDrop = r.droppedItem?.rarity === 'legendary';
      const legHtml = isLegDrop && r.droppedItem
        ? `<div class="legendary-card-glow" style="margin-top:8px; padding:7px 10px; border-radius:4px;">
             <strong style="color:#6d4400;">✦ LEGENDARY RELIC OBTAINED: ${r.droppedItem.name}</strong>
             <div style="font-size:10.5px; color:#3d2400;">${r.droppedItem.summary}</div>
           </div>`
        : '';

      const effectsHtml =
        r.effectsSummary.length > 0
          ? `<div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:6px;">${r.effectsSummary.map((e) => `<span class="ev-effect-chip">${e}</span>`).join('')}</div>`
          : '';

      rollBox.innerHTML = `
        ${checkLine}
        <p style="margin:6px 0 0; font-size:12px; line-height:1.5;">${r.narrative}</p>
        ${legHtml}
        ${effectsHtml}
      `;
      body.appendChild(rollBox);

      const contBtn = document.createElement('button');
      contBtn.type = 'button';
      contBtn.className = 'retro-btn primary';
      contBtn.style.alignSelf = 'flex-end';
      contBtn.style.marginTop = '8px';
      if (r.triggeredEncounterId) {
        contBtn.textContent = 'Enter Ambush Battle! ▶';
        contBtn.addEventListener('click', () => {
          this.audio.play('confirm');
          this.router.goTo('STAGING', {
            encounterId: r.triggeredEncounterId,
            nodeId: this.nodeId,
          });
        });
      } else {
        contBtn.textContent = `Continue on Act ${run.act} Map ▶`;
        contBtn.addEventListener('click', () => {
          this.audio.play('confirm');
          this.router.goTo('ACT_MAP');
        });
      }
      body.appendChild(contBtn);
    }

    shell.append(artPanel, journal);
    this.root.appendChild(shell);
  }

  public onKey(): boolean {
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.topBar?.dispose();
    this.topBar = null;
    this.root?.remove();
    this.root = null;
  }
}
