import type { GearItemDef, GearSlot } from '../data/items.ts';
import type { BattleStatsTracker, UnitBattleStats } from '../sim/battleStats.ts';
import type { HeroCharacter } from '../sim/characterGen.ts';
import { DIFFICULTIES, type DifficultyId } from '../sim/difficulty.ts';
import {
  evaluateGearSwapForBuild,
  getItemEquipBlockReason,
  isHeroProficientWithItem,
  type GearComparisonResult,
  type PostCombatSyncSummary,
  type RunState,
} from '../sim/economy.ts';
import {
  formatConsumableTooltipData,
  formatGearTooltipData,
  formatProficiencyLabel,
  formatSlotLabel,
  GearComparePopoverUI,
} from './gearComparePopover.ts';
import { applyPaperSurface } from './paperTheme.ts';

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PostCombatCallbacks {
  onFightAgain: () => void;
  onRetrySeed: () => void;
  onReturnMap?: () => void;
  onClaimBossBlessing?: () => void;
  onNextEndlessWave?: () => void;
  onEndlessPitStop?: () => void;
  onRunSummary?: () => void;
  onWaystation?: () => void;
  onMainMenu: () => void;
  onEquipSpoil?: (
    itemId: string,
    heroId: string,
    prevEquippedHeroId?: string,
    attuneIdx?: number,
    targetSlot?: GearSlot,
  ) => { ok: boolean; heroName?: string; replacedItemName?: string; warning?: string };
}

function buildTableHtml(title: string, rows: UnitBattleStats[]): string {
  const tr = rows
    .map(
      (r) => `
      <tr>
        <td>${escHtml(r.name)}</td>
        <td>${r.damageDealt}</td>
        <td>${r.healingDone}</td>
        <td>${r.mitigated}</td>
        <td>${r.spellsCast}</td>
        <td>${r.kills}</td>
      </tr>`,
    )
    .join('');

  return `
    <div style="font-size:10px; font-weight:700; text-transform:uppercase; margin-top:8px;">${title}</div>
    <table class="stats-table">
      <thead>
        <tr>
          <th>Unit</th>
          <th>Dmg</th>
          <th>Heal</th>
          <th>Mit</th>
          <th>Spells</th>
          <th>Kills</th>
        </tr>
      </thead>
      <tbody>${tr}</tbody>
    </table>
  `;
}

export class PostCombatModalUI {
  private readonly backdrop: HTMLElement;
  private readonly card: HTMLElement;
  private readonly comparePopover: GearComparePopoverUI;
  private openMenuEl: HTMLElement | null = null;
  private openMenuKey: string | null = null;
  private statsOpen = true;
  private equippedMap = new Map<string, { heroId: string; heroName: string }>();

  private readonly onDocClick = (e: MouseEvent): void => {
    if (!this.openMenuEl) return;
    const target = e.target as HTMLElement | null;
    if (target && (this.openMenuEl.contains(target) || target.closest('.spoil-equip-btn'))) {
      return;
    }
    this.closeEquipMenu();
  };

  constructor(parent: HTMLElement, private readonly cb: PostCombatCallbacks) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'center-modal-backdrop';
    this.backdrop.style.display = 'none';

    this.card = document.createElement('div');
    this.card.className = 'parchment-card parchment';
    this.card.addEventListener('scroll', () => this.closeEquipMenu());
    this.backdrop.appendChild(this.card);
    parent.appendChild(this.backdrop);

    this.comparePopover = new GearComparePopoverUI(parent);
    document.addEventListener('click', this.onDocClick);
  }

  private closeEquipMenu(): void {
    this.openMenuEl?.remove();
    this.openMenuEl = null;
    this.openMenuKey = null;
    this.comparePopover.hide();
  }

  public show(
    result: 'victory' | 'defeat',
    duration: number,
    tracker: BattleStatsTracker,
    lootSummary?: PostCombatSyncSummary | null,
    difficulty: DifficultyId = 'story',
    ctx?: {
      mode: 'run' | 'sandbox' | 'endless';
      bossCleared: boolean;
      act?: 1 | 2 | 3;
      endlessWave?: number;
      endlessPitStop?: boolean;
      run?: RunState;
    },
  ): void {
    this.closeEquipMenu();
    this.equippedMap.clear();

    const mvp = tracker.mvp();
    const blunder = tracker.worstBlunder();
    const heroRows = tracker.rows('hero');
    const enemyRows = tracker.rows('enemy');
    const diffCfg = DIFFICULTIES[difficulty];
    const mode = ctx?.mode ?? 'sandbox';
    const actNum = ctx?.act ?? 1;
    const bossCleared = Boolean(ctx?.bossCleared && result === 'victory');
    const endlessWave = ctx?.endlessWave ?? 1;
    const endlessPitStop = Boolean(ctx?.endlessPitStop);
    const run = ctx?.run;

    const titleText =
      mode === 'endless'
        ? result === 'victory'
          ? `ENDLESS WAVE ${endlessWave} CLEARED!`
          : `FALLEN ON WAVE ${endlessWave}`
        : bossCleared
          ? `ACT ${actNum} BOSS SLAIN!`
          : result === 'victory'
            ? 'VICTORY!'
            : 'PARTY WIPED';
    const titleColor = result === 'victory' ? '#3a1f0d' : 'var(--crimson)';

    const droppedGearList: GearItemDef[] =
      lootSummary?.droppedItems && lootSummary.droppedItems.length > 0
        ? lootSummary.droppedItems
        : lootSummary?.droppedItem
          ? [lootSummary.droppedItem]
          : [];

    const isLegDrop = droppedGearList.some((it) => it.rarity === 'legendary');
    const firstLeg = droppedGearList.find((it) => it.rarity === 'legendary');

    const bountySuffix =
      (lootSummary?.combatBonusGold ?? 0) > 0
        ? ` <em>(incl. +${lootSummary!.combatBonusGold}G Boon/Combo Bounty)</em>`
        : '';
    const goldPart = lootSummary?.goldForfeitedByAvatar
      ? `${(lootSummary?.combatBonusGold ?? 0) > 0 ? `+${lootSummary!.combatBonusGold} Gold (Combo Bounty) · ` : ''}0 Base Gold <em>(Avatar Tithe${(lootSummary.goldForfeitRemaining ?? 0) > 0 ? ` — ${lootSummary.goldForfeitRemaining} fight left` : ' — fulfilled!'})</em>`
      : `+${lootSummary?.goldEarned ?? 0} Gold${bountySuffix}`;

    const benchXpNote =
      (lootSummary?.benchXpSharedCount ?? 0) > 0
        ? ` <em>(shared w/ ${lootSummary!.benchXpSharedCount} bench)</em>`
        : '';

    const bossHealStr = lootSummary?.bossFullHealed
      ? `<div style="margin-top:4px; font-size:11.5px; color:#1c5f32; font-weight:700;">✨ Boss Defeated — Party &amp; Bench Full Healed (100% HP)!</div>`
      : '';
    const silvanusStr =
      lootSummary?.silvanusForaged && !lootSummary.silvanusForaged.item
        ? `<div style="margin-top:4px; font-size:11.5px; color:#1c5f32; font-weight:700;">🌿 Silvanus's Forager Pouch: +${escHtml(lootSummary.silvanusForaged.itemName)} → ${escHtml(lootSummary.silvanusForaged.destination)}</div>`
        : '';
    const autoPotionStr =
      lootSummary?.autoEquippedPotions && lootSummary.autoEquippedPotions.length > 0
        ? `<div style="margin-top:3px; font-size:11px; color:#6b3b09;">🧪 Auto-Equipped Potions: ${escHtml(lootSummary.autoEquippedPotions.join(' · '))}</div>`
        : '';

    const hasInteractiveSpoils =
      droppedGearList.length > 0 ||
      Boolean(lootSummary?.droppedConsumable) ||
      Boolean(lootSummary?.silvanusForaged?.item);

    const fallbackDropStr =
      !hasInteractiveSpoils && lootSummary?.droppedItemName
        ? ` · Found ${escHtml(lootSummary.droppedItemName)}`
        : '';

    const lootLine = lootSummary
      ? `<strong>Spoils (${diffCfg.label}):</strong> ${goldPart} · +${lootSummary.xpEarned} Shared Party XP${benchXpNote}${fallbackDropStr}${lootSummary.strippedFallenCount > 0 ? ` · ${lootSummary.strippedFallenCount} gear item(s) recovered to Party Pack` : ''}${bossHealStr}${silvanusStr}${autoPotionStr}`
      : 'Roster synced to Party Pack.';

    const legTip = firstLeg ? formatGearTooltipData(firstLeg) : null;
    const legCalloutHtml =
      isLegDrop && firstLeg && legTip
        ? `<div class="legendary-card-glow has-tip" data-tip-title="${escHtml(legTip.title)}" data-tip="${escHtml(legTip.body)}" style="margin:6px 0 8px; padding:7px 10px; border-radius:4px; cursor:help;">
             <div style="font-size:11.5px; font-weight:800; color:#6d4400;">✦ LEGENDARY RELIC DROPPED: ${escHtml(firstLeg.name)}</div>
             <div style="font-size:10.5px; color:#3d2400;">${escHtml(firstLeg.summary)}</div>
           </div>`
        : '';

    const bossBannerHtml =
      bossCleared && mode === 'run'
        ? `<div class="post-boss-banner" style="background-image: linear-gradient(180deg, rgba(14,10,12,0.18), rgba(14,10,12,0.86)), url('./assets/art/boss_banner.png');">
             <span class="title-font" style="font-size:15px; color:var(--gold-bright);">Act ${actNum} Conquered — Claim a Static Act Boon or Pivot Your Starting Blessing!</span>
           </div>`
        : '';

    const actionsHtml =
      mode === 'endless'
        ? result === 'victory'
          ? endlessPitStop
            ? `<button type="button" id="pc-endless-pit" class="retro-btn primary">Enter Caravan Pit Stop (+35% Heal &amp; Boon) ▶</button>`
            : `<button type="button" id="pc-endless-next" class="retro-btn primary">Advance to Wave ${endlessWave + 1} ▶</button>`
          : `<button type="button" id="pc-summary" class="retro-btn primary">View Endless Chronicle</button>
             <button type="button" id="pc-main" class="retro-btn parchment-btn">Main Menu</button>`
        : mode === 'run'
          ? result === 'victory'
            ? bossCleared
              ? `<button type="button" id="pc-boss-blessing" class="retro-btn primary">Patron Ascension Visitation ▶</button>`
              : `<button type="button" id="pc-map" class="retro-btn primary">Continue on Act ${actNum} Map ▶</button>`
            : `<button type="button" id="pc-retry" class="retro-btn parchment-btn">Retry Battle</button>
               <button type="button" id="pc-summary" class="retro-btn parchment-btn">Chronicle Summary</button>
               <button type="button" id="pc-main" class="retro-btn primary">Main Menu</button>`
          : `<button type="button" id="pc-retry" class="retro-btn parchment-btn">Retry Seed</button>
             <button type="button" id="pc-waystation" class="retro-btn parchment-btn">Outpost</button>
             <button type="button" id="pc-main" class="retro-btn parchment-btn">Main Menu</button>
             <button type="button" id="pc-again" class="retro-btn primary">Fight Again</button>`;

    this.card.innerHTML = `
      ${bossBannerHtml}
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-bottom:8px; margin-bottom:8px;">
        <div>
          <div class="ribbon-banner">${mode === 'endless' ? `Endless Arena · Wave ${endlessWave}` : bossCleared ? `Act ${actNum} Conquered` : result === 'victory' ? 'Battle Ledger · Victory' : 'Battle Ledger · Defeat'}</div>
          <h2 class="title-font" style="color:${titleColor}; margin:3px 0 0; font-size:26px;">${titleText}</h2>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <span class="wax-seal ${difficulty === 'story' ? 'emerald' : difficulty === 'normal' ? 'gold' : 'crimson'}">${diffCfg.shortLabel}</span>
          <span class="wax-seal gold">${duration.toFixed(1)}s</span>
        </div>
      </div>
      <div style="font-size:12px; margin:4px 0 8px;">
        <strong>Run MVP:</strong> ${mvp ? `${escHtml(mvp.name)} (${mvp.damageDealt} Dmg · ${mvp.healingDone} Heal · ${mvp.mitigated} Mit)` : '—'}
      </div>
      <div class="ledger-tally-box">
        <div>${lootLine}</div>
        <div id="pc-spoils-tray" class="spoils-loot-tray"></div>
      </div>
      ${legCalloutHtml}
      <button type="button" id="pc-stats-toggle" class="retro-btn parchment-btn" style="margin-bottom:4px;">
        ${this.statsOpen ? 'Battle Stats ▾' : 'Battle Stats ▸'}
      </button>
      <div id="pc-stats-body" style="display:${this.statsOpen ? 'block' : 'none'};">
        ${buildTableHtml('Party Heroes', heroRows)}
        ${buildTableHtml('Defeated / Active Foes', enemyRows)}
      </div>
      <div class="blunder-box">
        <span class="wax-seal crimson">BLUNDER</span>
        <div style="font-size:11px;">
          ${
            blunder
              ? `<strong>[${blunder.t.toFixed(1)}s]</strong> ${escHtml(blunder.text)}`
              : 'Flawless tactics — no AI blunders recorded!'
          }
        </div>
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:14px; flex-wrap:wrap;">
        ${actionsHtml}
      </div>
    `;

    const tray = this.card.querySelector<HTMLElement>('#pc-spoils-tray');
    if (tray) {
      this.renderSpoilsTray(tray, droppedGearList, lootSummary ?? null, run);
    }

    this.card.querySelector('#pc-stats-toggle')?.addEventListener('click', () => {
      this.statsOpen = !this.statsOpen;
      const body = this.card.querySelector<HTMLElement>('#pc-stats-body');
      const btn = this.card.querySelector<HTMLButtonElement>('#pc-stats-toggle');
      if (body) body.style.display = this.statsOpen ? 'block' : 'none';
      if (btn) btn.textContent = this.statsOpen ? 'Battle Stats ▾' : 'Battle Stats ▸';
    });
    this.card.querySelector('#pc-again')?.addEventListener('click', () => this.cb.onFightAgain());
    this.card.querySelector('#pc-retry')?.addEventListener('click', () => this.cb.onRetrySeed());
    this.card.querySelector('#pc-map')?.addEventListener('click', () => this.cb.onReturnMap?.());
    this.card.querySelector('#pc-boss-blessing')?.addEventListener('click', () => this.cb.onClaimBossBlessing?.());
    this.card.querySelector('#pc-endless-next')?.addEventListener('click', () => this.cb.onNextEndlessWave?.());
    this.card.querySelector('#pc-endless-pit')?.addEventListener('click', () => this.cb.onEndlessPitStop?.());
    this.card.querySelector('#pc-summary')?.addEventListener('click', () => this.cb.onRunSummary?.());
    this.card.querySelector('#pc-waystation')?.addEventListener('click', () => this.cb.onWaystation?.());
    this.card.querySelector('#pc-main')?.addEventListener('click', () => this.cb.onMainMenu());

    this.backdrop.style.display = 'flex';
  }

  private renderSpoilsTray(
    tray: HTMLElement,
    droppedGearList: GearItemDef[],
    lootSummary: PostCombatSyncSummary | null,
    run?: RunState,
  ): void {
    tray.innerHTML = '';
    const hasConsumableDrop = Boolean(lootSummary?.droppedConsumable);
    const hasSilvanusItem = Boolean(lootSummary?.silvanusForaged?.item);
    if (droppedGearList.length === 0 && !hasConsumableDrop && !hasSilvanusItem) {
      tray.style.display = 'none';
      return;
    }
    tray.style.display = 'flex';

    // 1. Gear Spoil Rows (hover for full tooltip + interactive proficient-party Equip dropdown with side-by-side comparison)
    droppedGearList.forEach((item, idx) => {
      const spoilKey = `${item.id}_${idx}`;
      const row = document.createElement('div');
      row.className = 'spoil-item-row';

      const tip = formatGearTooltipData(item);
      const chip = document.createElement('span');
      chip.className = `spoil-item-chip has-tip ${item.rarity === 'legendary' ? 'legendary-loot-pill' : ''}`;
      chip.dataset.tipTitle = tip.title;
      chip.dataset.tip = tip.body;
      const slotLbl = formatSlotLabel(item.slot);
      chip.innerHTML = `
        <span class="spoil-item-name">${item.rarity === 'legendary' ? '✦ ' : '⚔ '}${escHtml(item.name)}</span>
        <span class="spoil-item-tag">${escHtml(item.rarity.toUpperCase())} · ${escHtml(slotLbl)}</span>
      `;
      row.appendChild(chip);

      if (run && this.cb.onEquipSpoil) {
        const eligibleHeroes = this.getEligibleHeroesForSpoil(run, item);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'retro-btn parchment-btn spoil-equip-btn';
        const curEquipped = this.equippedMap.get(spoilKey);

        if (eligibleHeroes.length === 0) {
          btn.disabled = true;
          btn.textContent = 'No Proficient Hero';
          btn.dataset.tipTitle = 'In Party Pack';
          btn.dataset.tip = `Requires ${formatProficiencyLabel(item.proficiencyReq)} proficiency (or blocked by active patron pact). Stored safely in Party Pack.`;
        } else {
          btn.textContent = curEquipped
            ? `✓ ${curEquipped.heroName} ▾`
            : 'Equip to Party ▾';
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.openMenuKey === spoilKey) {
              this.closeEquipMenu();
              return;
            }
            this.openEquipDropdown(btn, spoilKey, item, run, () => {
              this.renderSpoilsTray(tray, droppedGearList, lootSummary, run);
            });
          });
        }
        row.appendChild(btn);
      }

      tray.appendChild(row);
    });

    // 2. Dropped Consumable Spoil (hover for full item info)
    if (lootSummary?.droppedConsumable) {
      const { item, destination } = lootSummary.droppedConsumable;
      const tip = formatConsumableTooltipData(item, destination);
      const row = document.createElement('div');
      row.className = 'spoil-item-row';
      row.innerHTML = `
        <span class="spoil-item-chip has-tip" data-tip-title="${escHtml(tip.title)}" data-tip="${escHtml(tip.body)}">
          <span class="spoil-item-name">🧪 ${escHtml(item.name)}</span>
          <span class="spoil-item-tag">→ ${escHtml(destination)}</span>
        </span>
      `;
      tray.appendChild(row);
    }

    // 3. Silvanus Foraged Consumable (hover for full item info)
    if (lootSummary?.silvanusForaged?.item) {
      const { item, destination } = lootSummary.silvanusForaged;
      const tip = formatConsumableTooltipData(item, destination);
      const row = document.createElement('div');
      row.className = 'spoil-item-row';
      row.innerHTML = `
        <span class="spoil-item-chip has-tip" data-tip-title="${escHtml(tip.title)}" data-tip="${escHtml(tip.body)}">
          <span class="spoil-item-name">🌿 ${escHtml(item.name)}</span>
          <span class="spoil-item-tag">Silvanus → ${escHtml(destination)}</span>
        </span>
      `;
      tray.appendChild(row);
    }
  }

  private getEligibleHeroesForSpoil(
    run: RunState,
    item: GearItemDef,
  ): Array<{
    hero: HeroCharacter;
    isBench: boolean;
    comp: GearComparisonResult;
  }> {
    const all: Array<{ hero: HeroCharacter; isBench: boolean }> = [
      ...run.activeParty.map((hero) => ({ hero, isBench: false })),
      ...run.bench.map((hero) => ({ hero, isBench: true })),
    ];

    const eligible: Array<{ hero: HeroCharacter; isBench: boolean; comp: GearComparisonResult }> = [];
    for (const entry of all) {
      if (!entry.hero.alive) continue;
      if (getItemEquipBlockReason(entry.hero, item, run.blessings)) continue;
      // Filter to heroes with proficiency when item requires proficiency (non-universal, no Moradin)
      if (!isHeroProficientWithItem(entry.hero, item, run.blessings)) continue;
      const comp = evaluateGearSwapForBuild(run, entry.hero, item);
      eligible.push({ ...entry, comp });
    }

    // Sort highest build-fit upgrade first, active party slightly preferred on exact ties
    eligible.sort((a, b) => {
      if (b.comp.delta !== a.comp.delta) return b.comp.delta - a.comp.delta;
      return Number(a.isBench) - Number(b.isBench);
    });
    return eligible;
  }

  private openEquipDropdown(
    triggerBtn: HTMLButtonElement,
    spoilKey: string,
    item: GearItemDef,
    run: RunState,
    onEquipped: () => void,
  ): void {
    this.closeEquipMenu();
    const eligible = this.getEligibleHeroesForSpoil(run, item);
    if (eligible.length === 0) return;

    const menu = document.createElement('div');
    menu.className = 'spoil-equip-menu parchment';
    applyPaperSurface(menu);

    const header = document.createElement('div');
    header.className = 'spoil-equip-menu-hdr';
    const profText = item.proficiencyReq
      ? `Proficient (${formatProficiencyLabel(item.proficiencyReq)})`
      : 'All Party Members';
    header.textContent = `Hover hero to compare · ${profText}`;
    menu.appendChild(header);

    const curEquipped = this.equippedMap.get(spoilKey);

    for (const entry of eligible) {
      const { hero, isBench, comp } = entry;
      const isCurrentlyHolding = curEquipped?.heroId === hero.id;
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = `spoil-equip-option ${isCurrentlyHolding ? 'is-selected' : ''}`;

      const clsLabel = hero.classId.charAt(0).toUpperCase() + hero.classId.slice(1);
      const badgeHtml = isCurrentlyHolding
        ? `<span class="spoil-opt-badge">✓</span>`
        : comp.winner === 'candidate'
          ? `<span class="spoil-opt-badge spoil-opt-plus" title="Upgrade for party build">+</span>`
          : comp.winner === 'current'
            ? `<span class="spoil-opt-badge spoil-opt-minus" title="Downgrade for party build">−</span>`
            : `<span class="spoil-opt-badge spoil-opt-tie" title="Even">=</span>`;

      const swapSub = isCurrentlyHolding
        ? 'Currently equipped from spoils'
        : comp.currentItem
          ? `vs ${comp.currentItem.name}`
          : `Fills empty ${formatSlotLabel(comp.slot, comp.attuneIdx)}`;

      opt.innerHTML = `
        <div class="spoil-opt-main">
          <span class="spoil-opt-hero">${escHtml(hero.name)} <small>Lv.${hero.level} ${escHtml(clsLabel)}${isBench ? ' [Bench]' : ''}</small></span>
          <span class="spoil-opt-sub">${escHtml(swapSub)}</span>
        </div>
        ${badgeHtml}
      `;

      opt.addEventListener('mouseenter', () => {
        const menuRect = menu.getBoundingClientRect();
        this.comparePopover.show(hero, comp, menuRect);
      });
      opt.addEventListener('focus', () => {
        const menuRect = menu.getBoundingClientRect();
        this.comparePopover.show(hero, comp, menuRect);
      });
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = this.cb.onEquipSpoil?.(
          item.id,
          hero.id,
          curEquipped?.heroId,
          comp.attuneIdx,
          comp.slot,
        );
        if (res?.ok) {
          this.equippedMap.set(spoilKey, { heroId: hero.id, heroName: hero.name });
          this.closeEquipMenu();
          onEquipped();
        }
      });

      menu.appendChild(opt);
    }

    menu.addEventListener('mouseleave', () => {
      this.comparePopover.hide();
    });

    this.backdrop.appendChild(menu);
    this.openMenuEl = menu;
    this.openMenuKey = spoilKey;

    // Position floating menu directly below (or above) trigger button using #ui coordinate space
    const scale =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale') || '1') ||
      1;
    const rect = triggerBtn.getBoundingClientRect();
    const vw = window.innerWidth / scale;
    const vh = window.innerHeight / scale;
    const menuW = Math.max(245, menu.offsetWidth || 260);
    const menuH = Math.min(320, menu.offsetHeight || 220);

    let left = rect.left / scale;
    if (left + menuW > vw - 10) {
      left = Math.max(10, rect.right / scale - menuW);
    }
    let top = rect.bottom / scale + 4;
    if (top + menuH > vh - 10) {
      top = Math.max(10, rect.top / scale - menuH - 4);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  public hide(): void {
    this.closeEquipMenu();
    this.backdrop.style.display = 'none';
  }

  public dispose(): void {
    document.removeEventListener('click', this.onDocClick);
    this.closeEquipMenu();
    this.comparePopover.dispose();
    this.backdrop.remove();
  }
}
