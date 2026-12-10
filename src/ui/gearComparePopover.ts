import type { ConsumableDef, GearItemDef, ProficiencyId } from '../data/items.ts';
import type { HeroCharacter } from '../sim/characterGen.ts';
import type { GearComparisonResult } from '../sim/economy.ts';
import { applyPaperSurface } from './paperTheme.ts';

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatProficiencyLabel(prof?: ProficiencyId): string {
  if (!prof) return 'Any Class';
  switch (prof) {
    case 'simple_weapons':
      return 'Simple Weapons';
    case 'martial_weapons':
      return 'Martial Weapons';
    case 'light_armor':
      return 'Light Armor';
    case 'medium_armor':
      return 'Medium Armor';
    case 'heavy_armor':
      return 'Heavy Armor';
    case 'shields':
      return 'Shields';
    default:
      return prof;
  }
}

export function formatSlotLabel(slot: GearItemDef['slot'], attuneIdx?: number): string {
  if (slot === 'weapon') return 'Weapon';
  if (slot === 'offhand') return 'Off-Hand';
  if (slot === 'armor') return 'Armor';
  return attuneIdx !== undefined ? `Attunement ${attuneIdx + 1}` : 'Attunement';
}

export function formatGearStatLines(item: GearItemDef): string[] {
  const b = item.bonuses;
  const out: string[] = [];
  if (b.attackBonus) out.push(`${b.attackBonus > 0 ? '+' : ''}${b.attackBonus} Attack`);
  if (b.damageBonus) out.push(`${b.damageBonus > 0 ? '+' : ''}${b.damageBonus} Damage`);
  if (b.extraDamageDice) {
    out.push(`+${b.extraDamageDice}${b.extraDamageType ? ` ${b.extraDamageType}` : ''} dmg`);
  }
  if (b.convertWeaponDamageType) out.push(`Weapon → ${b.convertWeaponDamageType}`);
  if (b.baseAc !== undefined) {
    const dexCap =
      b.maxDexBonus === 0
        ? ' (No DEX)'
        : b.maxDexBonus !== undefined
          ? ` (+DEX max ${b.maxDexBonus})`
          : ' (+DEX)';
    out.push(`Base AC ${b.baseAc}${dexCap}`);
  }
  if (b.acBonus) out.push(`${b.acBonus > 0 ? '+' : ''}${b.acBonus} AC`);
  if (b.saveBonus) out.push(`+${b.saveBonus} Saves`);
  if (b.initBonus) out.push(`+${b.initBonus} Init`);
  if (b.maxHpBonus) out.push(`+${b.maxHpBonus} Max HP`);
  if (b.spellDcBonus) out.push(`+${b.spellDcBonus} Spell DC`);
  if (b.spellAttackBonus) out.push(`+${b.spellAttackBonus} Spell Atk`);
  if (b.spellDamageBonus) out.push(`+${b.spellDamageBonus} Spell Dmg`);
  if (b.healingBonus) out.push(`+${b.healingBonus} Healing`);
  if (b.statBonuses) {
    for (const [k, v] of Object.entries(b.statBonuses)) {
      if (v) out.push(`${v > 0 ? '+' : ''}${v} ${k.toUpperCase()}`);
    }
  }
  if (b.setStat) out.push(`Sets ${b.setStat.stat.toUpperCase()} ≥ ${b.setStat.value}`);
  if (item.offhandDamageDice) {
    out.push(`Off-Hand ${item.offhandDamageDice}${item.offhandDamageType ? ` ${item.offhandDamageType}` : ''}`);
  }
  if (b.critMin) out.push(`Crit ${b.critMin}–20`);
  if (b.lifestealPct) out.push(`${Math.round(b.lifestealPct * 100)}% Lifesteal`);
  if (b.regenPerCycle) out.push(`Regen ${b.regenPerCycle}/cycle`);
  if (b.startTempHp) out.push(`+${b.startTempHp} Start Temp HP`);
  if (b.resistances?.length) out.push(`Resist: ${b.resistances.join(', ')}`);
  if (b.auraAllyAc) out.push(`Party Aura +${b.auraAllyAc} AC`);
  if (b.auraAllyDamage) out.push(`Party Aura +${b.auraAllyDamage} Dmg`);
  if (b.damageTypeHitScaleBonus) {
    const s = b.damageTypeHitScaleBonus;
    out.push(`+${s.perHitDamage} ${s.damageType} dmg / party hit (cap ${s.cap ?? 25})`);
  }
  if (b.damageTypeKillGold) {
    out.push(`+${b.damageTypeKillGold.gold}G on ${b.damageTypeKillGold.damageType} kill`);
  }
  if (b.damageTypeOnHitEcho) {
    out.push(`Echo +${b.damageTypeOnHitEcho.bonusDice} ${b.damageTypeOnHitEcho.bonusType}`);
  }
  if (b.damageTypeHealOnHit) {
    out.push(`Heal +${b.damageTypeHealOnHit.healFlat} on ${b.damageTypeHealOnHit.damageType} hit`);
  }
  if (b.damageTypeTimerSurge) {
    out.push(`+${Math.round(b.damageTypeTimerSurge.surgePct * 100)}% Timer on ${b.damageTypeTimerSurge.damageType}`);
  }
  if (b.specialEffect && item.legendaryEffectName) {
    out.push(`✦ ${item.legendaryEffectName}`);
  }
  return out;
}

export function formatGearTooltipData(item: GearItemDef): { title: string; body: string } {
  const slotLbl = formatSlotLabel(item.slot);
  const profLbl = item.proficiencyReq
    ? item.universalMastery
      ? 'Universal Mastery'
      : `Proficiency: ${formatProficiencyLabel(item.proficiencyReq)}`
    : 'No Proficiency Required';
  const stats = formatGearStatLines(item);
  const statStr = stats.length > 0 ? ` [${stats.join(' · ')}]` : '';
  return {
    title: `${item.name} (${item.rarity.toUpperCase()} ${slotLbl})`,
    body: `${item.summary}${statStr} · ${profLbl} · Value: ${item.costGold}G`,
  };
}

export function formatConsumableTooltipData(
  item: ConsumableDef,
  destination?: string,
): { title: string; body: string } {
  const destStr = destination ? ` · Stored in: ${destination}` : '';
  return {
    title: `${item.name} (CONSUMABLE)`,
    body: `${item.summary}${destStr} · Value: ${item.costGold}G`,
  };
}

export class GearComparePopoverUI {
  private readonly el: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'gear-compare-popover parchment';
    this.el.style.display = 'none';
    applyPaperSurface(this.el);
    parent.appendChild(this.el);
  }

  public show(hero: HeroCharacter, comp: GearComparisonResult, anchorRect: DOMRect): void {
    const slotLbl = formatSlotLabel(comp.slot, comp.attuneIdx);
    const curState: 'better' | 'worse' | 'tie' =
      comp.winner === 'current' ? 'better' : comp.winner === 'candidate' ? 'worse' : 'tie';
    const candState: 'better' | 'worse' | 'tie' =
      comp.winner === 'candidate' ? 'better' : comp.winner === 'current' ? 'worse' : 'tie';

    const renderBadge = (state: 'better' | 'worse' | 'tie'): string => {
      if (state === 'better') {
        return `<span class="gear-cmp-badge gear-cmp-badge-better" title="Better for your party build">+</span>`;
      }
      if (state === 'worse') {
        return `<span class="gear-cmp-badge gear-cmp-badge-worse" title="Worse for your party build">−</span>`;
      }
      return `<span class="gear-cmp-badge gear-cmp-badge-tie" title="Roughly equal">=</span>`;
    };

    const renderItemCard = (
      heading: string,
      item: GearItemDef | null,
      state: 'better' | 'worse' | 'tie',
    ): string => {
      const stateCls =
        state === 'better' ? 'is-better' : state === 'worse' ? 'is-worse' : '';
      if (!item) {
        return `
          <div class="gear-cmp-card ${stateCls}">
            <div class="gear-cmp-card-head">
              <span class="gear-cmp-card-kicker">${heading}</span>
              ${renderBadge(state)}
            </div>
            <div class="gear-cmp-item-name">Empty ${escHtml(slotLbl)} Slot</div>
            <div class="gear-cmp-item-meta">No item currently equipped</div>
            <div class="gear-cmp-item-summary">Equipping fills this open slot with zero gear displaced.</div>
          </div>
        `;
      }

      const statLines = formatGearStatLines(item);
      const statHtml =
        statLines.length > 0
          ? `<div class="gear-cmp-stat-list">${statLines
              .slice(0, 6)
              .map((s) => `<span class="gear-cmp-stat-pill">${escHtml(s)}</span>`)
              .join('')}</div>`
          : '';
      const profStr = item.proficiencyReq
        ? formatProficiencyLabel(item.proficiencyReq)
        : 'Any Class';

      return `
        <div class="gear-cmp-card ${stateCls} ${item.rarity === 'legendary' ? 'legendary-card-glow' : ''}">
          <div class="gear-cmp-card-head">
            <span class="gear-cmp-card-kicker">${heading}</span>
            ${renderBadge(state)}
          </div>
          <div class="gear-cmp-item-name">${item.rarity === 'legendary' ? '✦ ' : ''}${escHtml(item.name)}</div>
          <div class="gear-cmp-item-meta">${escHtml(item.rarity.toUpperCase())} · ${escHtml(formatSlotLabel(item.slot))} · ${escHtml(profStr)}</div>
          ${statHtml}
          <div class="gear-cmp-item-summary">${escHtml(item.summary)}</div>
        </div>
      `;
    };

    const verdictCls =
      comp.winner === 'candidate'
        ? 'gear-cmp-delta-pos'
        : comp.winner === 'current'
          ? 'gear-cmp-delta-neg'
          : '';
    const verdictPrefix =
      comp.winner === 'candidate'
        ? '+ Upgrade for party build: '
        : comp.winner === 'current'
          ? '− Downgrade for party build: '
          : '= Sidegrade: ';

    const classLabel = hero.classId.charAt(0).toUpperCase() + hero.classId.slice(1);
    this.el.innerHTML = `
      <div class="gear-cmp-header">
        <strong>Swap Preview · ${escHtml(hero.name)}</strong>
        <span>Lv.${hero.level} ${escHtml(classLabel)} · ${escHtml(slotLbl)}</span>
      </div>
      <div class="gear-cmp-grid">
        ${renderItemCard('Currently Equipped', comp.currentItem, curState)}
        ${renderItemCard('Considering to Equip', comp.candidateItem, candState)}
      </div>
      <div class="gear-cmp-footer ${verdictCls}">
        ${escHtml(verdictPrefix + comp.summaryLines.join(' · '))}
      </div>
    `;

    this.el.style.display = 'block';
    this.positionNear(anchorRect);
  }

  private positionNear(anchorRect: DOMRect): void {
    const scale =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale') || '1') ||
      1;
    const vw = window.innerWidth / scale;
    const vh = window.innerHeight / scale;
    const popW = Math.max(430, this.el.offsetWidth || 460);
    const popH = Math.max(180, this.el.offsetHeight || 220);

    const aRight = anchorRect.right / scale;
    const aLeft = anchorRect.left / scale;
    const aTop = anchorRect.top / scale;

    // Prefer right side of dropdown menu; flip to left if it would overflow viewport right edge
    let left = aRight + 10;
    if (left + popW > vw - 10) {
      left = Math.max(10, aLeft - popW - 10);
    }
    // If still tight on narrow viewports, center horizontally
    if (left + popW > vw - 10) {
      left = Math.max(10, Math.floor((vw - popW) / 2));
    }
    const top = Math.max(10, Math.min(vh - popH - 10, aTop - 16));

    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
  }

  public hide(): void {
    this.el.style.display = 'none';
  }

  public dispose(): void {
    this.el.remove();
  }
}
