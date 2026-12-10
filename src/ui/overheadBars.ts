import type { SceneManager } from '../render/sceneManager.ts';
import type { VfxManager } from '../render/vfxManager.ts';
import type { CombatEngine } from '../sim/combatEngine.ts';
import type { SpellSlotLevel, Unit } from '../sim/types.ts';

interface OverheadRefs {
  root: HTMLElement;
  nameEl: HTMLElement;
  hpFill: HTMLElement;
  tempFill: HTMLElement;
  hpText: HTMLElement;
  spellRow: HTMLElement;
  spellFill: HTMLElement;
  spellText: HTMLElement;
  lastHpSig: string;
  lastSpellSig: string;
  lastNameSig: string;
}

const SLOT_LEVELS: SpellSlotLevel[] = [1, 2, 3, 4, 5, 6];

function calcTotalSpellSlots(u: Unit): { cur: number; max: number } {
  let cur = 0;
  let max = 0;
  for (const lvl of SLOT_LEVELS) {
    const pool = u.slots[lvl];
    if (!pool) continue;
    cur += Math.max(0, pool.cur);
    max += Math.max(0, pool.max);
  }
  return { cur, max };
}

export class OverheadBarsUI {
  private readonly layer: HTMLElement;
  private readonly plates = new Map<string, OverheadRefs>();

  constructor(
    worldOverlay: HTMLElement,
    private readonly sceneManager: SceneManager,
    private readonly vfx: VfxManager,
  ) {
    this.layer = document.createElement('div');
    this.layer.className = 'overhead-bars-layer';
    worldOverlay.appendChild(this.layer);
  }

  private createPlate(u: Unit): OverheadRefs {
    const root = document.createElement('div');
    root.className = `overhead-unit-hud ${u.team === 'hero' ? 'team-hero' : 'team-enemy'} ${u.isBoss ? 'is-boss' : ''}`;

    const nameEl = document.createElement('div');
    nameEl.className = 'oh-name-row';

    const hpBar = document.createElement('div');
    hpBar.className = 'oh-bar oh-hp';
    const hpFill = document.createElement('div');
    hpFill.className = 'oh-fill-hp';
    const tempFill = document.createElement('div');
    tempFill.className = 'oh-fill-temp';
    const hpText = document.createElement('span');
    hpText.className = 'oh-bar-val';
    hpBar.append(hpFill, tempFill, hpText);

    const spellRow = document.createElement('div');
    spellRow.className = 'oh-bar oh-spell';
    const spellFill = document.createElement('div');
    spellFill.className = 'oh-fill-spell';
    const spellText = document.createElement('span');
    spellText.className = 'oh-bar-val';
    spellRow.append(spellFill, spellText);

    root.append(nameEl, hpBar, spellRow);
    this.layer.appendChild(root);

    const refs: OverheadRefs = {
      root,
      nameEl,
      hpFill,
      tempFill,
      hpText,
      spellRow,
      spellFill,
      spellText,
      lastHpSig: '',
      lastSpellSig: '',
      lastNameSig: '',
    };
    this.plates.set(u.id, refs);
    return refs;
  }

  public sync(engine: CombatEngine): void {
    const activeIds = new Set<string>();

    for (const u of engine.units) {
      if (u.state === 'dead') continue;
      activeIds.add(u.id);

      const refs = this.plates.get(u.id) ?? this.createPlate(u);
      const anchor = this.vfx.getUnitScreenAnchor(u.id);
      if (!anchor) {
        refs.root.style.display = 'none';
        continue;
      }
      const pos = this.sceneManager.worldToScreen(anchor);
      if (!pos.visible) {
        refs.root.style.display = 'none';
        continue;
      }

      refs.root.style.display = 'flex';
      refs.root.style.left = `${pos.x}px`;
      refs.root.style.top = `${pos.y - 2}px`;

      const downed = u.state === 'downed' || u.state === 'stable';
      refs.root.classList.toggle('is-downed', downed);

      const concMark = u.concentration ? ' ✦' : '';
      const bossCrown = u.isBoss ? '👑 ' : '';
      const phaseTag = u.legendary?.phase2Triggered ? ' · ENRAGED' : '';
      const shortName = u.name.length > 16 ? `${u.name.slice(0, 15)}…` : u.name;
      const nameSig = `${bossCrown}${shortName}${phaseTag}${concMark}`;
      if (nameSig !== refs.lastNameSig) {
        refs.lastNameSig = nameSig;
        refs.nameEl.textContent = nameSig;
      }

      const maxHp = Math.max(1, u.maxHp);
      const curHp = Math.max(0, Math.round(u.hp));
      const tmp = Math.max(0, Math.round(u.tempHp ?? 0));
      const hpSig = `${curHp}/${maxHp}/${tmp}/${downed ? 1 : 0}`;
      if (hpSig !== refs.lastHpSig) {
        refs.lastHpSig = hpSig;
        const hpPct = Math.min(100, Math.max(0, (curHp / maxHp) * 100));
        const tmpPct = tmp > 0 ? Math.min(100 - hpPct, (tmp / maxHp) * 100) : 0;
        refs.hpFill.style.width = `${hpPct}%`;
        refs.tempFill.style.left = `${hpPct}%`;
        refs.tempFill.style.width = `${tmpPct}%`;
        refs.hpText.textContent = downed
          ? 'DOWN'
          : tmp > 0
            ? `${curHp}+${tmp}/${maxHp}`
            : `${curHp}/${maxHp}`;
      }

      const slots = calcTotalSpellSlots(u);
      const spellSig = `${slots.cur}/${slots.max}`;
      if (spellSig !== refs.lastSpellSig) {
        refs.lastSpellSig = spellSig;
        if (slots.max > 0) {
          refs.spellRow.style.display = 'flex';
          const spPct = Math.min(100, Math.max(0, (slots.cur / slots.max) * 100));
          refs.spellFill.style.width = `${spPct}%`;
          refs.spellText.textContent = `${slots.cur}/${slots.max}`;
        } else {
          refs.spellRow.style.display = 'none';
        }
      }
    }

    for (const [id, refs] of this.plates) {
      if (!activeIds.has(id)) {
        refs.root.remove();
        this.plates.delete(id);
      }
    }
  }

  public clear(): void {
    for (const refs of this.plates.values()) {
      refs.root.remove();
    }
    this.plates.clear();
  }

  public dispose(): void {
    this.clear();
    this.layer.remove();
  }
}
