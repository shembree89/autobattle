import { alignmentLabel, alignmentSummary } from '../data/alignments.ts';
import { BACKGROUNDS } from '../data/backgrounds.ts';
import { BLESSINGS } from '../data/blessings.ts';
import { RACES } from '../data/races.ts';
import { SKILLS } from '../data/skills.ts';
import { SPELLS } from '../data/spells.ts';
import { TRAITS } from '../data/traits.ts';
import type { Overlay, Router } from '../app/router.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import { previewActionOdds } from '../sim/ai.ts';
import {
  CAMP_FEAT_POOL,
  CLASS_SPECS,
  CLASS_SUBCLASSES,
  computeEffectiveSheet,
  FIGHTING_STYLES,
  getClassChargeTooltip,
  getHeroClassSummary,
  getHeroSpellSource,
  getHeroSubclassLabel,
  getNextLevelXp,
  getPendingLevelUps,
  getSubclassTooltip,
  heroToCombatUnit,
  swapStarterClassAndSubclass,
  type AnyClassId,
  type HeroCharacter,
} from '../sim/characterGen.ts';
import { SeededRng } from '../sim/dice.ts';
import {
  assignConsumableToHeroBelt,
  equipFromPack,
  stripAllGear,
  swapActiveBench,
  unequipHeroBeltConsumable,
  unequipToPack,
  useConsumable,
  type RunState,
} from '../sim/economy.ts';
import { mod } from '../sim/rules5e.ts';
import type { AbilityDef } from '../sim/types.ts';
import { PAPER_SHEET_BG } from '../ui/paperTheme.ts';
import type { ToastUI } from '../ui/toast.ts';

type DrawerTab = 'roster' | 'items';

const ALL_CLASS_IDS: AnyClassId[] = Object.keys(CLASS_SPECS) as AnyClassId[];

const STAT_HELP: Record<string, string> = {
  STR: 'Strength — governs melee weapon attack rolls, melee damage, heavy armor, and Athletics checks.',
  DEX: 'Dexterity — governs AC, Initiative order, ranged & finesse weapons, Acrobatics, and DEX saving throws.',
  CON: 'Constitution — governs Max HP per level and Concentration saving throws when struck while maintaining spells.',
  INT: 'Intelligence — governs Wizard/Eldritch Knight/Arcane Trickster Spell Attack & Save DC, and Investigation/Arcana checks.',
  WIS: 'Wisdom — governs Cleric/Druid/Ranger/Monk Spell Attack & Save DC, Perception, and WIS saving throws.',
  CHA: 'Charisma — governs Bard/Paladin/Sorcerer/Warlock/Hexblade Spell Attack & Save DC, and Persuasion/Intimidation checks.',
};

const AI_BIAS_HELP: Record<string, string> = {
  aggressive: 'Aggressive AI Bias — favors high-damage strikes, AoE spells, and finishing wounded foes.',
  balanced: 'Balanced AI Bias — weighs offense, healing, crowd control, and survival evenly.',
  protective: 'Protective AI Bias — prioritizes healing wounded allies, buffs, defensive wards, and peeling threats.',
};

const PROFICIENCY_HELP: Record<string, string> = {
  simple_weapons: 'Proficient with Simple Weapons (daggers, clubs, spears, javelins, light crossbows).',
  martial_weapons: 'Proficient with Martial Weapons (longswords, greatswords, warhammers, longbows, rapiers).',
  light_armor: 'Proficient with Light Armor (Leather, Studded Leather) with full DEX bonus to AC.',
  medium_armor: 'Proficient with Medium Armor (Hide, Chain Shirt, Breastplate, Half Plate) with up to +2 DEX bonus.',
  heavy_armor: 'Proficient with Heavy Armor (Ring Mail, Chain Mail, Splint, Plate) for high flat AC without penalty.',
  shields: 'Proficient with Shields (+2 AC and special shield relics without penalty).',
};

function escAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatAbilityTooltip(ab: AbilityDef, sourceNote?: string): string {
  const parts: string[] = [];
  if (sourceNote) parts.push(`Source: ${sourceNote}`);
  parts.push(ab.economy === 'bonus' ? 'Bonus Action' : ab.economy === 'reaction' ? 'Reaction' : 'Action');
  if (ab.slotLevel > 0) parts.push(`Level ${ab.slotLevel} Spell Slot`);
  else if (ab.kind === 'spell') parts.push('Cantrip (Free)');
  if (ab.rangeFt > 0) parts.push(`Range ${ab.rangeFt} ft`);
  if (ab.aoe) parts.push(`${ab.aoe.radius} ft ${ab.aoe.shape === 'cone' ? 'Cone' : 'AoE'}`);
  if (ab.damageDice) parts.push(`${ab.damageDice}${ab.damageType ? ` ${ab.damageType}` : ''} dmg`);
  if (ab.healDice) parts.push(`Heals ${ab.healDice}${ab.healFlat ? `+${ab.healFlat}` : ''}`);
  if (ab.saveAbility) parts.push(`${ab.saveAbility.toUpperCase()} Save`);
  if (ab.concentration) parts.push('Concentration');
  if (ab.perFightLimit) parts.push(`${ab.perFightLimit}/fight`);
  return ab.description ? `${parts.join(' · ')} — ${ab.description}` : parts.join(' · ');
}

interface RosterEntry {
  hero: HeroCharacter;
  zone: 'ACTIVE' | 'BENCH';
  index: number;
}

interface BinderPage {
  id: string;
  tabLabel: string;
  subLabel: string;
  kind: 'items' | 'hero';
  entry?: RosterEntry;
}

export class RosterDrawerOverlay implements Overlay {
  private el: HTMLElement | null = null;
  /** Page 0 = Items; Page 1..N = Each Party/Bench Hero's Character Sheet */
  private activePageIdx = 0;
  /** Selected recipient hero when interacting on the Items page */
  private itemsTargetHeroId: string | null = null;
  private draggedPackIdx: number | null = null;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getRunState: () => RunState,
    private readonly onRosterChanged: () => void,
  ) {}

  private buildPages(run: RunState): { pages: BinderPage[]; allEntries: RosterEntry[] } {
    const allEntries: RosterEntry[] = [
      ...run.activeParty.map((hero, index) => ({ hero, zone: 'ACTIVE' as const, index })),
      ...run.bench.map((hero, index) => ({ hero, zone: 'BENCH' as const, index })),
    ];

    const beltUsed = run.consumableBelt.filter(Boolean).length;
    const pages: BinderPage[] = [
      {
        id: 'items',
        tabLabel: 'Items',
        subLabel: `${run.partyPack.length} Pack · ${beltUsed}/4 Pouch`,
        kind: 'items',
      },
      ...allEntries.map((entry) => {
        const pend = getPendingLevelUps(entry.hero);
        return {
          id: entry.hero.id,
          tabLabel: entry.hero.name,
          subLabel: `${entry.zone === 'ACTIVE' ? `P${entry.index + 1}` : `B${entry.index + 1}`} · L${entry.hero.level}${pend > 0 ? ' ★' : ''}`,
          kind: 'hero' as const,
          entry,
        };
      }),
    ];
    return { pages, allEntries };
  }

  public open(initialTab?: DrawerTab): void {
    const run = this.getRunState();
    const { pages, allEntries } = this.buildPages(run);

    if (initialTab === 'items') {
      this.activePageIdx = 0;
    } else if (initialTab === 'roster' && pages.length > 1) {
      this.activePageIdx = 1;
    } else if (!this.el) {
      // Default to first page: Items
      this.activePageIdx = 0;
    }

    if (!this.itemsTargetHeroId || !allEntries.some((e) => e.hero.id === this.itemsTargetHeroId)) {
      this.itemsTargetHeroId = allEntries[0]?.hero.id ?? null;
    }

    if (this.el) {
      this.render();
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'roster-backdrop-wrap';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.router.closeOverlay();
    });

    const binder = document.createElement('div');
    binder.className = 'paper-binder-stage';
    backdrop.appendChild(binder);

    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
    this.render();
  }

  private cyclePage(delta: number): void {
    const run = this.getRunState();
    const { pages } = this.buildPages(run);
    if (pages.length <= 1) return;
    this.activePageIdx = (this.activePageIdx + delta + pages.length) % pages.length;
    this.audio.play('blip');
    this.render();
  }

  private statRowHtml(label: string, val: number): string {
    const m = mod(val);
    const modStr = m >= 0 ? `+${m}` : `${m}`;
    const tip = escAttr(`${label} ${val} (${modStr}): ${STAT_HELP[label] ?? ''}`);
    return `
      <div class="paper-stat-line has-tip" data-tip-title="${label} (${modStr})" data-tip="${tip}">
        <span class="paper-field-lbl">${label}</span>
        <span class="pencil-text paper-stat-val">${val}</span>
        <span class="pencil-text paper-stat-mod">(${modStr})</span>
      </div>`;
  }

  private render(): void {
    if (!this.el) return;
    const binder = this.el.querySelector<HTMLElement>('.paper-binder-stage')!;
    const run = this.getRunState();
    const { pages, allEntries } = this.buildPages(run);
    if (pages.length === 0) return;

    this.activePageIdx = Math.max(0, Math.min(pages.length - 1, this.activePageIdx));
    const currentPage = pages[this.activePageIdx];
    const inCombat = this.router.machine.current === 'COMBAT';

    if (!this.itemsTargetHeroId || !allEntries.some((e) => e.hero.id === this.itemsTargetHeroId)) {
      this.itemsTargetHeroId = allEntries[0]?.hero.id ?? null;
    }

    binder.innerHTML = '';

    // 1. Stacked Paper Sheet Tabs along the top (each tab uses character_sheet.jpg!)
    const tabBar = document.createElement('div');
    tabBar.className = 'paper-stack-tabs';
    pages.forEach((p, idx) => {
      const isActive = idx === this.activePageIdx;
      const depth = isActive ? 0 : idx > this.activePageIdx ? idx - this.activePageIdx : pages.length - this.activePageIdx + idx;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `paper-sheet-tab ${isActive ? 'is-front' : 'is-behind'}`;
      tab.style.backgroundImage = PAPER_SHEET_BG;
      tab.style.zIndex = String(isActive ? 40 : Math.max(1, 30 - depth));
      tab.innerHTML = `
        <span class="pencil-text paper-tab-title">${p.tabLabel}</span>
        <span class="paper-field-lbl paper-tab-sub">${p.subLabel}</span>
      `;
      tab.addEventListener('click', () => {
        if (this.activePageIdx === idx) return;
        this.activePageIdx = idx;
        this.audio.play('blip');
        this.render();
      });
      tabBar.appendChild(tab);
    });
    binder.appendChild(tabBar);

    // 2. Physical Stack Frame (peeking sheets behind + active front sheet)
    const stackWrap = document.createElement('div');
    stackWrap.className = 'paper-stack-frame';

    // Render up to 4 real peeking pages stacked behind the active page (using character_sheet.jpg)
    const behindPages: Array<{ page: BinderPage; pageIdx: number; depth: number }> = [];
    for (let step = 1; step < pages.length && step <= 4; step++) {
      const pIdx = (this.activePageIdx + step) % pages.length;
      behindPages.push({ page: pages[pIdx], pageIdx: pIdx, depth: step });
    }

    // Append deepest first so closer pages layer in front of deeper pages
    for (let i = behindPages.length - 1; i >= 0; i--) {
      const bp = behindPages[i];
      const backSheet = document.createElement('div');
      backSheet.className = 'paper-back-sheet';
      backSheet.style.backgroundImage = PAPER_SHEET_BG;
      backSheet.style.transform = `translate(${bp.depth * 11}px, ${bp.depth * 8}px) rotate(${bp.depth * 0.42}deg)`;
      backSheet.style.zIndex = String(10 - bp.depth);
      backSheet.title = `Turn to page: ${bp.page.tabLabel}`;
      backSheet.innerHTML = `<span class="paper-edge-label pencil-text">${bp.page.tabLabel}</span>`;
      backSheet.addEventListener('click', () => {
        this.activePageIdx = bp.pageIdx;
        this.audio.play('blip');
        this.render();
      });
      stackWrap.appendChild(backSheet);
    }

    // 3. Foreground Active Paper Sheet (inline backgroundImage guarantees load on GitHub Pages!)
    const frontSheet = document.createElement('div');
    frontSheet.className = 'roster-book paper-character-sheet paper-front-sheet';
    frontSheet.style.backgroundImage = PAPER_SHEET_BG;

    const blessLineHtml =
      run.blessings.length > 0
        ? `<div class="paper-blessings-line">
             <span class="paper-field-lbl">PATRON BOONS:</span>
             ${run.blessings
               .map((bid) => {
                 const b = BLESSINGS[bid];
                 return `<span class="pencil-word has-tip" data-tip-title="${escAttr(b.name)}" data-tip="${escAttr(b.boonText + (b.priceText ? ` Price: ${b.priceText}` : ''))}">${b.name}</span>`;
               })
               .join('<span class="paper-sep">, </span>')}
           </div>`
        : '';

    frontSheet.innerHTML = `
      <div class="paper-top-nav">
        <div class="paper-nav-group">
          <button type="button" id="rd-prev-page" class="paper-tab-link" title="Previous Page (←)">← Prev Page</button>
          <span class="paper-field-lbl">PAGE ${this.activePageIdx + 1} OF ${pages.length} · ${currentPage.tabLabel.toUpperCase()}</span>
          <button type="button" id="rd-next-page" class="paper-tab-link" title="Next Page (→)">Next Page →</button>
        </div>
        <div class="paper-nav-group">
          <span class="paper-field-lbl">COIN:</span>
          <span class="pencil-text" style="font-size:19px;">${run.gold} gp</span>
          <span class="paper-sep">|</span>
          <button type="button" id="rd-close" class="paper-tab-link">Close [Esc / I]</button>
        </div>
      </div>
      ${blessLineHtml}
      <div id="rd-content" class="roster-scroll-body paper-sheet-body"></div>
    `;

    frontSheet.querySelector('#rd-prev-page')?.addEventListener('click', () => this.cyclePage(-1));
    frontSheet.querySelector('#rd-next-page')?.addEventListener('click', () => this.cyclePage(1));
    frontSheet.querySelector('#rd-close')?.addEventListener('click', () => this.router.closeOverlay());

    const contentHost = frontSheet.querySelector<HTMLElement>('#rd-content')!;
    if (currentPage.kind === 'items') {
      const targetEntry = allEntries.find((e) => e.hero.id === this.itemsTargetHeroId) ?? allEntries[0];
      if (targetEntry) {
        this.renderItemsPage(contentHost, run, targetEntry.hero, allEntries, inCombat);
      }
    } else if (currentPage.entry) {
      this.renderHeroSheetPage(contentHost, run, currentPage.entry, inCombat);
    }

    stackWrap.appendChild(frontSheet);
    binder.appendChild(stackWrap);
  }

  private renderHeroSheetPage(
    host: HTMLElement,
    run: RunState,
    selected: RosterEntry,
    inCombat: boolean,
  ): void {
    const h = selected.hero;
    const sheet = computeEffectiveSheet(h, run.blessings);
    const unitPreview = heroToCombatUnit(h, { x: 20, y: 0 }, 0, run.blessings);
    const odds = previewActionOdds(unitPreview, [unitPreview], [], run.resourceStance);
    const bg = BACKGROUNDS[h.background];
    const trait = TRAITS[h.trait];
    const race = RACES[h.raceId];
    const nextXp = getNextLevelXp(h.level);
    const pendLvls = getPendingLevelUps(h);

    const canSwapPreFight1 =
      !inCombat &&
      !run.firstCombatStarted &&
      !run.tymoraFreeSwapUsed &&
      run.blessings.includes('tymora_wild_reroll');

    const isPactCaster =
      CLASS_SPECS[h.classId].casterType === 'pact' ||
      (h.secondaryClassId !== undefined && CLASS_SPECS[h.secondaryClassId].casterType === 'pact');
    const slotEntries: string[] = [];
    for (const lvl of [1, 2, 3, 4, 5, 6] as const) {
      const pool = unitPreview.slots[lvl];
      if (pool && pool.max > 0) {
        const restInfo = isPactCaster
          ? 'Warlock Pact Slots recover on Short Rest or Town Long Rest.'
          : 'Spell Slots persist across battles and recover on a Town Long Rest.';
        const tip = escAttr(`Level ${lvl} Spell Slots (${pool.cur}/${pool.max} remaining). ${restInfo}`);
        slotEntries.push(
          `<span class="pencil-word has-tip" data-tip-title="Level ${lvl} Spell Slots" data-tip="${tip}">L${lvl}: ${pool.cur}/${pool.max}</span>`,
        );
      }
    }

    const chargeEntries: string[] = [];
    if (h.classCharges) {
      for (const [key, pool] of Object.entries(h.classCharges)) {
        const label = pool.label ?? key;
        const tip = escAttr(getClassChargeTooltip(key, pool));
        chargeEntries.push(
          `<span class="pencil-word has-tip" data-tip-title="${escAttr(label)}" data-tip="${tip}">${label} (${pool.cur}/${pool.max}, ${pool.restType === 'short' ? 'Short Rest' : 'Long Rest'})</span>`,
        );
      }
    }

    const styleDef = h.fightingStyle
      ? FIGHTING_STYLES.find((s) => s.id === h.fightingStyle || s.label === h.fightingStyle)
      : undefined;
    const styleHtml = h.fightingStyle
      ? `<span class="pencil-word has-tip" data-tip-title="Fighting Style: ${escAttr(h.fightingStyle)}" data-tip="${escAttr(styleDef?.summary ?? 'Specialized martial combat training.')}">${h.fightingStyle}</span>`
      : '';

    const spellEntriesHtml = h.preparedSpellIds
      .map((sid) => {
        const sp = SPELLS[sid];
        if (!sp) return '';
        const src = getHeroSpellSource(h, sid);
        const tip = escAttr(formatAbilityTooltip(sp, src));
        const lvlNote = sp.slotLevel > 0 ? ` (Lvl ${sp.slotLevel})` : ' (Cantrip)';
        return `<span class="pencil-word has-tip" data-tip-title="${escAttr(sp.name)}" data-tip="${tip}">${sp.name}${lvlNote}</span>`;
      })
      .filter(Boolean)
      .join('<span class="paper-sep">, </span>');

    const allFeatNames = [...new Set([...(h.campFeats ?? []), ...(h.bonusFeat ? [h.bonusFeat] : [])])];
    const featEntriesHtml = allFeatNames
      .map((fname) => {
        const fd = CAMP_FEAT_POOL.find((f) => f.id === fname || f.label === fname);
        const tip = escAttr(fd?.summary ?? 'Permanent heroic feat enhancing combat performance.');
        return `<span class="pencil-word has-tip" data-tip-title="Feat: ${escAttr(fname)}" data-tip="${tip}">${fname}</span>`;
      })
      .join('<span class="paper-sep">, </span>');

    const profsHtml = h.proficiencies
      .map((p) => {
        const label = p.replace(/_/g, ' ');
        const tip = escAttr(PROFICIENCY_HELP[p] ?? `Proficient with ${label}.`);
        return `<span class="pencil-word has-tip" data-tip-title="${escAttr(label.toUpperCase())}" data-tip="${tip}">${label}</span>`;
      })
      .join('<span class="paper-sep">, </span>');

    const skillsHtml = (h.skills ?? [])
      .map((sid) => {
        const sd = SKILLS[sid];
        if (!sd) return '';
        const isExp = h.expertise?.includes(sid) ?? false;
        const totalMod = mod(sheet.stats[sd.ability]) + sheet.profBonus * (isExp ? 2 : 1);
        const sign = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
        const tip = escAttr(`${sd.summary}${isExp ? ' (Expertise: 2× Proficiency Bonus!)' : ''}`);
        return `<span class="pencil-word has-tip" data-tip-title="${escAttr(`${sd.name} (${sd.ability.toUpperCase()}) ${sign}`)}" data-tip="${tip}">${isExp ? '★ ' : ''}${sd.name} ${sign}</span>`;
      })
      .filter(Boolean)
      .join('<span class="paper-sep">, </span>');

    const oddsLinesHtml = odds.action
      .slice(0, 4)
      .map((o) => {
        const ab = unitPreview.abilities.find((a) => a.name === o.abilityName);
        const tip = ab ? escAttr(formatAbilityTooltip(ab)) : 'Primary combat action chosen automatically by hero AI.';
        return `<div class="paper-tactic-line has-tip" data-tip-title="${escAttr(o.abilityName)}" data-tip="${tip}"><span class="pencil-text">${o.abilityName}</span><span class="paper-dots"></span><span class="pencil-text">${o.pct}%</span></div>`;
      })
      .join('');

    const subLabel = getHeroSubclassLabel(h);
    const subTip = escAttr(getSubclassTooltip(h));

    const sheetEl = document.createElement('div');
    sheetEl.className = 'paper-sheet-layout';
    sheetEl.innerHTML = `
      <div class="paper-header-grid">
        <div class="paper-name-block">
          <div class="pencil-text paper-hero-name">${h.name}</div>
          ${h.isLegendary && h.epithet ? `<div class="pencil-text paper-hero-epithet">${h.epithet}${h.signatureQuirk ? ` — ${h.signatureQuirk}` : ''}</div>` : ''}
          <div class="paper-field-lbl">CHARACTER NAME (${selected.zone === 'ACTIVE' ? `PARTY SLOT ${selected.index + 1}` : `BENCH ${selected.index + 1}`})</div>
        </div>
        <div class="paper-meta-grid">
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val has-tip" data-tip-title="Class & Level" data-tip="${escAttr(`${getHeroClassSummary(h)} · XP ${h.xp}/${nextXp}${pendLvls > 0 ? ' (Level-Up ready at Town!)' : ''}`)}">${getHeroClassSummary(h)}</div>
            <div class="paper-field-lbl">CLASS &amp; LEVEL</div>
          </div>
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val has-tip" data-tip-title="${escAttr(subLabel)}" data-tip="${subTip}">${subLabel}</div>
            <div class="paper-field-lbl">SUBCLASS</div>
          </div>
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val has-tip" data-tip-title="${escAttr(h.raceName)}" data-tip="${escAttr(race?.summary ?? h.raceName)}">${h.raceName}</div>
            <div class="paper-field-lbl">RACE</div>
          </div>
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val has-tip" data-tip-title="${escAttr(bg.name)}" data-tip="${escAttr(bg.summary)}">${bg.name}</div>
            <div class="paper-field-lbl">BACKGROUND</div>
          </div>
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val has-tip" data-tip-title="${escAttr(alignmentLabel(h.alignment))}" data-tip="${escAttr(alignmentSummary(h.alignment))}">${alignmentLabel(h.alignment)}</div>
            <div class="paper-field-lbl">ALIGNMENT</div>
          </div>
          <div class="paper-meta-cell">
            <div class="pencil-text paper-meta-val">${h.xp} / ${nextXp}${pendLvls > 0 ? ' (Ready!)' : ''}</div>
            <div class="paper-field-lbl">EXPERIENCE POINTS</div>
          </div>
        </div>
      </div>

      ${
        canSwapPreFight1
          ? `<div class="paper-swap-strip">
              <span class="paper-field-lbl">Tymora's Wild Re-Roll (1 Free Pre-Fight-1 Swap):</span>
              <select id="rd-swap-class" class="paper-inline-select">
                ${ALL_CLASS_IDS.map((cid) => `<option value="${cid}" ${cid === h.classId ? 'selected' : ''}>${cid.charAt(0).toUpperCase() + cid.slice(1)}</option>`).join('')}
              </select>
              <select id="rd-swap-sub" class="paper-inline-select">
                ${(CLASS_SUBCLASSES[h.classId] ?? []).map((sc) => `<option value="${sc}" ${sc === h.subclassName ? 'selected' : ''}>${sc}</option>`).join('')}
              </select>
              <button type="button" id="rd-apply-swap" class="paper-action-link">Apply 1 Free Swap</button>
            </div>`
          : ''
      }

      <div class="paper-columns">
        <div class="paper-col paper-col-stats">
          <div class="paper-section-hdr">ABILITY SCORES</div>
          ${this.statRowHtml('STR', sheet.stats.str)}
          ${this.statRowHtml('DEX', sheet.stats.dex)}
          ${this.statRowHtml('CON', sheet.stats.con)}
          ${this.statRowHtml('INT', sheet.stats.int)}
          ${this.statRowHtml('WIS', sheet.stats.wis)}
          ${this.statRowHtml('CHA', sheet.stats.cha)}

          <div class="paper-section-hdr" style="margin-top:14px;">COMBAT VITALS</div>
          <div class="paper-vital-line has-tip" data-tip-title="Hit Points" data-tip="Current / Maximum Hit Points. Drops to 0 to fall Unconscious; recovers on Short/Long Rests or healing.">
            <span class="paper-field-lbl">HIT POINTS</span>
            <span class="pencil-text">${h.currentHp} / ${sheet.maxHp}</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="Armor Class" data-tip="Enemy attack rolls must meet or exceed AC ${sheet.ac} to hit ${escAttr(h.name)}.">
            <span class="paper-field-lbl">ARMOR CLASS</span>
            <span class="pencil-text">${sheet.ac}</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="Movement Speed" data-tip="How fast ${escAttr(h.name)} traverses the battlefield (${unitPreview.speedFt} ft per cycle).">
            <span class="paper-field-lbl">SPEED</span>
            <span class="pencil-text">${unitPreview.speedFt} ft</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="Proficiency Bonus" data-tip="Added to proficient weapon attacks, spell attacks, saving throws, and Spell Save DC (+${sheet.profBonus} at Level ${h.level}).">
            <span class="paper-field-lbl">PROFICIENCY</span>
            <span class="pencil-text">+${sheet.profBonus}</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="Spell Save DC" data-tip="Enemies must roll ${sheet.spellSaveDc} or higher on saving throws to resist ${escAttr(h.name)}'s spells and maneuvers.">
            <span class="paper-field-lbl">SPELL SAVE DC</span>
            <span class="pencil-text">${sheet.spellSaveDc}</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="Trait: ${escAttr(trait.name)}" data-tip="${escAttr(trait.summary)}">
            <span class="paper-field-lbl">TRAIT</span>
            <span class="pencil-text">${trait.name}</span>
          </div>
          <div class="paper-vital-line has-tip" data-tip-title="AI Bias: ${h.aiBias.toUpperCase()}" data-tip="${escAttr(AI_BIAS_HELP[h.aiBias] ?? '')}">
            <span class="paper-field-lbl">AI BIAS</span>
            <span class="pencil-text">${h.aiBias}</span>
          </div>
          <div id="rd-bench-swap-host" style="margin-top:10px;"></div>
        </div>

        <div class="paper-col paper-col-mid">
          <div class="paper-section-hdr">FEATURES, SPELLS &amp; RESOURCES</div>
          ${
            slotEntries.length > 0
              ? `<div class="paper-ruled-block">
                   <div class="paper-field-lbl">SPELL SLOTS</div>
                   <div class="pencil-text paper-inline-list">${slotEntries.join('<span class="paper-sep"> · </span>')}</div>
                 </div>`
              : ''
          }
          ${
            chargeEntries.length > 0
              ? `<div class="paper-ruled-block">
                   <div class="paper-field-lbl">CLASS FEATURES &amp; CHARGES</div>
                   <div class="pencil-text paper-inline-list">${chargeEntries.join('<span class="paper-sep"> · </span>')}</div>
                 </div>`
              : ''
          }
          ${
            styleHtml
              ? `<div class="paper-ruled-block">
                   <div class="paper-field-lbl">FIGHTING STYLE</div>
                   <div class="pencil-text paper-inline-list">${styleHtml}</div>
                 </div>`
              : ''
          }
          ${
            featEntriesHtml
              ? `<div class="paper-ruled-block">
                   <div class="paper-field-lbl">FEATS</div>
                   <div class="pencil-text paper-inline-list">${featEntriesHtml}</div>
                 </div>`
              : ''
          }
          <div class="paper-ruled-block">
            <div class="paper-field-lbl">SPELLS &amp; CANTRIPS (HOVER FOR SOURCE &amp; RULES)</div>
            <div class="pencil-text paper-inline-list">${spellEntriesHtml || '<span class="paper-empty-note">None prepared</span>'}</div>
          </div>
          ${
            skillsHtml
              ? `<div class="paper-ruled-block">
                   <div class="paper-field-lbl">SKILLS (★ = EXPERTISE)</div>
                   <div class="pencil-text paper-inline-list">${skillsHtml}</div>
                 </div>`
              : ''
          }
          <div class="paper-ruled-block">
            <div class="paper-field-lbl">PROFICIENCIES</div>
            <div class="pencil-text paper-inline-list">${profsHtml}</div>
          </div>
          <div class="paper-ruled-block">
            <div class="paper-field-lbl">AI ACTION WEIGHTS (${run.resourceStance.toUpperCase()})</div>
            <div class="paper-tactics-list">${oddsLinesHtml || '<div class="pencil-text">Weapon Attack — 100%</div>'}</div>
          </div>
        </div>

        <div class="paper-col paper-col-gear" id="rd-gear-col"></div>
      </div>
    `;

    const swapClassSel = sheetEl.querySelector<HTMLSelectElement>('#rd-swap-class');
    const swapSubSel = sheetEl.querySelector<HTMLSelectElement>('#rd-swap-sub');
    swapClassSel?.addEventListener('change', () => {
      if (!swapSubSel) return;
      const pickedClass = swapClassSel.value as AnyClassId;
      const subs = CLASS_SUBCLASSES[pickedClass] ?? [];
      swapSubSel.innerHTML = subs.map((sc) => `<option value="${sc}">${sc}</option>`).join('');
    });

    sheetEl.querySelector('#rd-apply-swap')?.addEventListener('click', () => {
      const nextClass = (swapClassSel?.value ?? h.classId) as AnyClassId;
      const validSubs = CLASS_SUBCLASSES[nextClass] ?? [];
      const rawSub = swapSubSel?.value ?? validSubs[0] ?? null;
      const nextSub = rawSub && validSubs.includes(rawSub) ? rawSub : (validSubs[0] ?? null);
      if (swapStarterClassAndSubclass(h, nextClass, nextSub, run.blessings)) {
        run.tymoraFreeSwapUsed = true;
        this.audio.play('nat20');
        this.toast.show(`${h.name} swapped to ${nextClass.toUpperCase()} (${getHeroSubclassLabel(h)}) — Tymora's 1 Free Swap used!`);
        this.onRosterChanged();
        this.render();
      }
    });

    const benchHost = sheetEl.querySelector('#rd-bench-swap-host');
    if (benchHost && !inCombat && run.bench.length > 0) {
      if (selected.zone === 'ACTIVE') {
        run.bench.forEach((bHero, bIdx) => {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.className = 'paper-action-link';
          sb.textContent = `Swap w/ Bench: ${bHero.name}`;
          sb.addEventListener('click', () => {
            swapActiveBench(run, selected.index, bIdx);
            this.audio.play('confirm');
            this.onRosterChanged();
            this.render();
          });
          benchHost.appendChild(sb);
        });
      } else {
        run.activeParty.forEach((aHero, aIdx) => {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.className = 'paper-action-link';
          sb.textContent = `Move to Party #${aIdx + 1} (${aHero.name})`;
          sb.addEventListener('click', () => {
            swapActiveBench(run, aIdx, selected.index);
            this.audio.play('confirm');
            this.onRosterChanged();
            this.render();
          });
          benchHost.appendChild(sb);
        });
      }
    }

    const gearCol = sheetEl.querySelector<HTMLElement>('#rd-gear-col')!;
    if (sheet.proficiencyWarnings.length > 0) {
      const warn = document.createElement('div');
      warn.className = 'paper-warning-note pencil-text';
      warn.textContent = `Note: ${sheet.proficiencyWarnings.join(' | ')}`;
      gearCol.appendChild(warn);
    }

    const eqHdr = document.createElement('div');
    eqHdr.className = 'paper-section-hdr paper-hdr-row';
    eqHdr.innerHTML = `<span>EQUIPMENT (CLICK TO UNEQUIP)</span>`;
    const stripBtn = document.createElement('button');
    stripBtn.type = 'button';
    stripBtn.className = 'paper-action-link';
    stripBtn.textContent = 'Unequip All';
    stripBtn.disabled = inCombat;
    stripBtn.addEventListener('click', () => {
      const n = stripAllGear(h, run.partyPack);
      this.audio.play('equip');
      this.toast.show(`Returned ${n} item(s) to Party Pack.`);
      this.onRosterChanged();
      this.render();
    });
    eqHdr.appendChild(stripBtn);
    gearCol.appendChild(eqHdr);

    gearCol.appendChild(this.buildPaperEquipList(run, h, sheet.maxAttunementSlots, inCombat));

    if (!h.quickBelt) h.quickBelt = [null, null];
    const qbHdr = document.createElement('div');
    qbHdr.className = 'paper-section-hdr paper-hdr-row';
    qbHdr.style.marginTop = '12px';
    qbHdr.innerHTML = `<span>COMBAT QUICK-BELT (AUTO-USE)</span>`;
    const goItemsBtn = document.createElement('button');
    goItemsBtn.type = 'button';
    goItemsBtn.className = 'paper-action-link';
    goItemsBtn.textContent = `Open Items Page (${run.consumableBelt.filter(Boolean).length}/4 Pouch)`;
    goItemsBtn.addEventListener('click', () => {
      this.itemsTargetHeroId = h.id;
      this.activePageIdx = 0;
      this.audio.play('blip');
      this.render();
    });
    qbHdr.appendChild(goItemsBtn);
    gearCol.appendChild(qbHdr);

    ([0, 1] as const).forEach((sIdx) => {
      const cons = h.quickBelt[sIdx];
      const line = document.createElement('div');
      line.className = `paper-equip-line ${cons && !inCombat ? 'clickable' : ''}`;
      line.dataset.tipTitle = cons ? `Quick-Belt ${sIdx + 1}: ${cons.name}` : `Quick-Belt Slot ${sIdx + 1}`;
      line.dataset.tip = cons
        ? `${cons.summary} (Auto-triggered by hero AI in combat. Click to return to Party Pouch.)`
        : 'Empty Quick-Belt slot — load Potions, Antitoxins, Oils, or Scrolls from the Items page.';
      line.innerHTML = `
        <span class="paper-field-lbl">BELT ${sIdx + 1}</span>
        <span class="pencil-text ${cons ? '' : 'paper-empty-note'}">${cons ? cons.name : '—'}</span>
      `;
      if (cons && !inCombat) {
        line.addEventListener('click', () => {
          const res = unequipHeroBeltConsumable(run, h.id, sIdx);
          this.audio.play('blip');
          this.toast.show(res.message);
          this.onRosterChanged();
          this.render();
        });
      }
      gearCol.appendChild(line);
    });

    const packHdr = document.createElement('div');
    packHdr.className = 'paper-section-hdr';
    packHdr.style.marginTop = '12px';
    packHdr.textContent = `PARTY PACK (${run.partyPack.length}) — CLICK OR DRAG TO EQUIP`;
    gearCol.appendChild(packHdr);

    gearCol.appendChild(this.buildPaperPackList(run, h, inCombat));

    host.appendChild(sheetEl);
  }

  private renderItemsPage(
    host: HTMLElement,
    run: RunState,
    hero: HeroCharacter,
    allEntries: RosterEntry[],
    inCombat: boolean,
  ): void {
    if (!hero.quickBelt) hero.quickBelt = [null, null];
    const beltUsed = run.consumableBelt.filter(Boolean).length;
    const sheet = computeEffectiveSheet(hero, run.blessings);

    const wrap = document.createElement('div');
    wrap.className = 'paper-sheet-layout';

    // Handwritten Party Inventory header + recipient hero selector
    const hdr = document.createElement('div');
    hdr.className = 'paper-items-header';
    hdr.innerHTML = `
      <div>
        <div class="pencil-text paper-hero-name" style="font-size:28px;">Party Inventory &amp; Supplies</div>
        <div class="paper-field-lbl">EQUIP GEAR, LOAD HERO QUICK-BELTS, OR USE CONSUMABLES — FLIP PAGES ABOVE FOR EACH CHARACTER SHEET</div>
      </div>
      <div class="paper-target-strip" id="items-target-row">
        <span class="paper-field-lbl">EQUIP / USE FOR:</span>
      </div>
    `;
    const targetRow = hdr.querySelector('#items-target-row')!;
    allEntries.forEach((entry) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `paper-hero-tab ${entry.hero.id === hero.id ? 'active' : ''}`;
      btn.textContent = `${entry.hero.name} (${entry.hero.currentHp}/${entry.hero.maxHp})`;
      btn.addEventListener('click', () => {
        this.itemsTargetHeroId = entry.hero.id;
        this.audio.play('blip');
        this.render();
      });
      targetRow.appendChild(btn);
    });
    wrap.appendChild(hdr);

    const cols = document.createElement('div');
    cols.className = 'paper-columns paper-columns-2';
    const left = document.createElement('div');
    left.className = 'paper-col';
    const right = document.createElement('div');
    right.className = 'paper-col';

    // Left: Selected Hero Quick-Belt + Shared Party Consumable Pouch
    left.innerHTML = `
      <div class="paper-section-hdr">${hero.name.toUpperCase()}'S COMBAT QUICK-BELT (${hero.quickBelt.filter(Boolean).length}/2 AUTO-USE)</div>
      <div id="inv-hero-qbelt"></div>
      <div class="paper-section-hdr" style="margin-top:16px;">PARTY CONSUMABLE POUCH (${beltUsed}/4) — TARGET: ${hero.name.toUpperCase()}</div>
      <div id="inv-belt-list"></div>
    `;

    const hqbHost = left.querySelector('#inv-hero-qbelt')!;
    ([0, 1] as const).forEach((sIdx) => {
      const c = hero.quickBelt[sIdx];
      const row = document.createElement('div');
      row.className = 'paper-equip-line';
      if (c) {
        row.dataset.tipTitle = c.name;
        row.dataset.tip = `${c.summary} (Auto-used by ${hero.name}'s AI during combat.)`;
        row.innerHTML = `
          <span class="paper-field-lbl">BELT ${sIdx + 1}</span>
          <span class="pencil-text" style="flex:1;">${c.name}</span>
          <button type="button" class="paper-action-link" data-unequip ${inCombat ? 'disabled' : ''}>Return to Pouch</button>
        `;
        row.querySelector('[data-unequip]')?.addEventListener('click', () => {
          if (inCombat) return;
          const res = unequipHeroBeltConsumable(run, hero.id, sIdx);
          this.audio.play('blip');
          this.toast.show(res.message);
          this.onRosterChanged();
          this.render();
        });
      } else {
        row.innerHTML = `
          <span class="paper-field-lbl">BELT ${sIdx + 1}</span>
          <span class="pencil-text paper-empty-note">— (Load from Pouch below)</span>
        `;
      }
      hqbHost.appendChild(row);
    });

    const beltList = left.querySelector('#inv-belt-list')!;
    run.consumableBelt.forEach((cons, idx) => {
      const row = document.createElement('div');
      row.className = 'paper-equip-line';
      if (cons) {
        row.dataset.tipTitle = cons.name;
        row.dataset.tip = cons.summary;
        row.innerHTML = `
          <span class="paper-field-lbl">SLOT ${idx + 1}</span>
          <span class="pencil-text" style="flex:1;">${cons.name}</span>
          <span class="paper-inline-actions">
            <button type="button" class="paper-action-link" data-qbelt ${inCombat ? 'disabled' : ''}>To Belt</button>
            <button type="button" class="paper-action-link" data-use ${inCombat ? 'disabled' : ''}>Use</button>
            <button type="button" class="paper-action-link" data-drop ${inCombat ? 'disabled' : ''}>Drop</button>
          </span>
        `;
        row.querySelector('[data-qbelt]')?.addEventListener('click', () => {
          if (inCombat) return;
          const res = assignConsumableToHeroBelt(run, idx, hero.id);
          this.audio.play(res.ok ? 'equip' : 'blip');
          this.toast.show(res.message);
          this.onRosterChanged();
          this.render();
        });
        row.querySelector('[data-use]')?.addEventListener('click', () => {
          if (inCombat) return;
          const res = useConsumable(run, idx, hero.id, new SeededRng(Date.now()));
          this.audio.play(res.ok ? 'heal' : 'blip');
          this.toast.show(res.message);
          this.onRosterChanged();
          this.render();
        });
        row.querySelector('[data-drop]')?.addEventListener('click', () => {
          if (inCombat) return;
          const dropped = run.consumableBelt[idx];
          run.consumableBelt[idx] = null;
          this.audio.play('blip');
          this.toast.show(`Discarded ${dropped?.name ?? 'consumable'}.`);
          this.onRosterChanged();
          this.render();
        });
      } else {
        row.innerHTML = `
          <span class="paper-field-lbl">SLOT ${idx + 1}</span>
          <span class="pencil-text paper-empty-note">— (Empty)</span>
        `;
      }
      beltList.appendChild(row);
    });

    // Right: Selected Hero's Equipped Gear + Shared Party Pack
    const eqHdr = document.createElement('div');
    eqHdr.className = 'paper-section-hdr paper-hdr-row';
    eqHdr.innerHTML = `<span>${hero.name.toUpperCase()}'S EQUIPPED GEAR (CLICK TO UNEQUIP)</span>`;
    const stripBtn = document.createElement('button');
    stripBtn.type = 'button';
    stripBtn.className = 'paper-action-link';
    stripBtn.textContent = 'Unequip All';
    stripBtn.disabled = inCombat;
    stripBtn.addEventListener('click', () => {
      const n = stripAllGear(hero, run.partyPack);
      this.audio.play('equip');
      this.toast.show(`Returned ${n} item(s) to Party Pack.`);
      this.onRosterChanged();
      this.render();
    });
    eqHdr.appendChild(stripBtn);
    right.appendChild(eqHdr);

    right.appendChild(this.buildPaperEquipList(run, hero, sheet.maxAttunementSlots, inCombat));

    const pkTitle = document.createElement('div');
    pkTitle.className = 'paper-section-hdr';
    pkTitle.style.marginTop = '16px';
    pkTitle.textContent = `SHARED PARTY PACK (${run.partyPack.length}) — CLICK OR DRAG TO EQUIP ON ${hero.name.toUpperCase()}`;
    right.appendChild(pkTitle);
    right.appendChild(this.buildPaperPackList(run, hero, inCombat));

    cols.append(left, right);
    wrap.appendChild(cols);
    host.appendChild(wrap);
  }

  private clearDropHighlights(): void {
    this.el?.querySelectorAll('.equip-slot.drop-valid, .equip-slot.drag-over').forEach((el) => {
      el.classList.remove('drop-valid', 'drag-over');
    });
  }

  private tryEquipItem(
    run: RunState,
    h: HeroCharacter,
    packIdx: number,
    inCombat: boolean,
    preferredAttuneIdx?: number,
    targetSlot?: 'weapon' | 'offhand' | 'armor' | 'attunement',
  ): void {
    if (inCombat) {
      this.audio.play('blip');
      this.toast.show('Cannot swap gear during live combat!');
      return;
    }
    const item = run.partyPack[packIdx];
    if (!item) return;

    const res = equipFromPack(run, h.id, packIdx, preferredAttuneIdx, targetSlot);
    this.draggedPackIdx = null;
    this.clearDropHighlights();

    if (!res.ok) {
      this.audio.play('blip');
      this.toast.show(res.warning ?? `Could not equip ${item.name} on ${h.name}.`);
      return;
    }

    this.audio.play('equip');
    if (res.warning) {
      this.toast.show(`Equipped ${item.name} on ${h.name} (${res.warning})`);
    } else {
      this.toast.show(`Equipped ${item.name} on ${h.name}!`);
    }
    this.onRosterChanged();
    this.render();
  }

  private buildPaperEquipList(
    run: RunState,
    h: HeroCharacter,
    maxAttunementSlots: number,
    inCombat: boolean,
  ): HTMLElement {
    const list = document.createElement('div');
    list.className = 'paper-equip-list';

    const offhandFreqLabel: Record<string, string> = {
      never: 'Off',
      rare: 'Rare',
      balanced: '50%',
      often: 'Often',
      always: 'Always',
    };

    const makeEquipLine = (
      label: string,
      slotType: 'weapon' | 'offhand' | 'armor' | 'attunement',
      item: HeroCharacter['equipment']['weapon'],
      attuneIdx?: number,
    ) => {
      const row = document.createElement('div');
      row.className = `paper-equip-line equip-slot ${item && !inCombat ? 'clickable' : ''} ${item?.rarity === 'legendary' ? 'pencil-legendary' : ''}`;
      row.dataset.slotType = slotType;
      const freqTag =
        slotType === 'offhand'
          ? ` · Use: ${offhandFreqLabel[h.offhandFreq ?? 'balanced'] ?? '50%'} (set at Camp)`
          : '';
      row.dataset.tipTitle = item ? `${item.name} (${label})` : `${label} (Empty)`;
      row.dataset.tip = item
        ? `${item.rarity.toUpperCase()} ${slotType.toUpperCase()}: ${item.summary}${freqTag} — Click to unequip.`
        : slotType === 'offhand'
          ? `Drag an Off-Hand blade, buckler, focus, or Light weapon from Party Pack to equip.${freqTag}`
          : `Click or drag any ${slotType === 'attunement' ? 'ring, amulet, gem, cloak, wand, or relic' : slotType} from Party Pack to equip.`;
      row.innerHTML = `
        <span class="paper-field-lbl">${label}</span>
        <span class="pencil-text ${item ? '' : 'paper-empty-note'}">${item ? item.name : '—'}${slotType === 'offhand' && item ? ` <small style="opacity:0.75;">(${offhandFreqLabel[h.offhandFreq ?? 'balanced'] ?? '50%'})</small>` : ''}</span>
      `;
      row.addEventListener('click', () => {
        if (inCombat || !item) return;
        if (unequipToPack(run, h.id, slotType, attuneIdx)) {
          this.audio.play('equip');
          this.toast.show(`Unequipped ${item.name} to Party Pack.`);
          this.onRosterChanged();
          this.render();
        }
      });
      row.addEventListener('dragover', (e) => {
        if (inCombat) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        row.classList.add('drag-over');
      });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        row.classList.remove('drag-over');
        if (inCombat) return;
        const raw = e.dataTransfer?.getData('text/plain');
        const idx =
          this.draggedPackIdx !== null
            ? this.draggedPackIdx
            : raw !== undefined && raw !== '' && !Number.isNaN(Number(raw))
              ? Number(raw)
              : null;
        if (idx === null) return;
        const pItem = run.partyPack[idx];
        if (!pItem) return;
        const targetAttune = pItem.slot === 'attunement' && slotType === 'attunement' ? attuneIdx : undefined;
        this.tryEquipItem(run, h, idx, inCombat, targetAttune, slotType);
      });
      return row;
    };

    list.append(
      makeEquipLine('WEAPON', 'weapon', h.equipment.weapon),
      makeEquipLine('OFF-HAND', 'offhand', h.equipment.offhand),
      makeEquipLine('ARMOR', 'armor', h.equipment.armor),
      makeEquipLine('ATTUNE 1', 'attunement', h.equipment.attunement[0] ?? null, 0),
      makeEquipLine('ATTUNE 2', 'attunement', h.equipment.attunement[1] ?? null, 1),
      makeEquipLine('ATTUNE 3', 'attunement', h.equipment.attunement[2] ?? null, 2),
    );
    if (maxAttunementSlots >= 4) {
      list.append(makeEquipLine('ATTUNE 4', 'attunement', h.equipment.attunement[3] ?? null, 3));
    }

    list.addEventListener('dragover', (e) => {
      if (inCombat) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    });
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      if (inCombat) return;
      const raw = e.dataTransfer?.getData('text/plain');
      const idx =
        this.draggedPackIdx !== null
          ? this.draggedPackIdx
          : raw !== undefined && raw !== '' && !Number.isNaN(Number(raw))
            ? Number(raw)
            : null;
      if (idx === null) return;
      this.tryEquipItem(run, h, idx, inCombat);
    });

    return list;
  }

  private buildPaperPackList(run: RunState, h: HeroCharacter, inCombat: boolean): HTMLElement {
    const list = document.createElement('div');
    list.className = 'paper-pack-list';

    if (run.partyPack.length === 0) {
      list.innerHTML = `<div class="pencil-text paper-empty-note" style="padding:4px 0;">Empty — earn loot from battles or purchase gear at Town Outfitter.</div>`;
      return list;
    }

    run.partyPack.forEach((item, pIdx) => {
      const profOk = item.universalMastery || !item.proficiencyReq || h.proficiencies.includes(item.proficiencyReq);
      const slotLabel =
        item.slot === 'weapon'
          ? item.offhandCapable
            ? 'Weapon / Off'
            : 'Weapon'
          : item.slot === 'offhand'
            ? 'Off-Hand'
            : item.slot === 'armor'
              ? 'Armor'
              : 'Attunement';
      const row = document.createElement('div');
      row.className = `paper-equip-line paper-pack-item ${!inCombat ? 'clickable' : ''} ${!profOk ? 'no-prof' : ''} ${item.rarity === 'legendary' ? 'pencil-legendary' : ''}`;
      row.draggable = !inCombat;
      row.dataset.tipTitle = `${item.name} (${item.rarity.toUpperCase()} ${slotLabel})`;
      row.dataset.tip = `${item.summary}${!profOk ? ' · Not proficient (equippable with penalty)' : ' · Proficient'} — Click or drag onto ${h.name}'s equipment list to equip.`;
      row.innerHTML = `
        <span class="pencil-text" style="flex:1;">${item.name}</span>
        <span class="paper-field-lbl">${slotLabel}${!profOk ? ' · Non-Prof' : ''}</span>
      `;
      row.addEventListener('dragstart', (e) => {
        if (inCombat) {
          e.preventDefault();
          return;
        }
        this.draggedPackIdx = pIdx;
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', String(pIdx));
          e.dataTransfer.effectAllowed = 'move';
        }
        this.el?.querySelectorAll<HTMLElement>(`.equip-slot[data-slot-type="${item.slot}"]`).forEach((s) => {
          s.classList.add('drop-valid');
        });
        if (item.slot === 'weapon' && item.offhandCapable) {
          this.el?.querySelectorAll<HTMLElement>('.equip-slot[data-slot-type="offhand"]').forEach((s) => {
            s.classList.add('drop-valid');
          });
        }
      });
      row.addEventListener('dragend', () => {
        this.draggedPackIdx = null;
        this.clearDropHighlights();
      });
      row.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.tryEquipItem(run, h, pIdx, inCombat);
      });
      list.appendChild(row);
    });

    return list;
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' || e.key.toLowerCase() === 'i') {
      e.preventDefault();
      this.router.closeOverlay();
      return true;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.cyclePage(1);
      return true;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.cyclePage(-1);
      return true;
    }
    return false;
  }

  public close(): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.el?.remove();
    this.el = null;
  }
}
