import type { SimEvent, Team } from './types.ts';

export interface UnitBattleStats {
  unitId: string;
  name: string;
  team: Team;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  mitigated: number;
  spellsCast: number;
  kills: number;
  crits: number;
}

export interface BlunderEntry {
  t: number;
  unitId: string;
  unitName: string;
  text: string;
  severity: number;
}

export class BattleStatsTracker {
  private readonly stats = new Map<string, UnitBattleStats>();
  private readonly lastDamager = new Map<string, string>();
  public readonly blunders: BlunderEntry[] = [];

  public seedUnits(units: Array<{ id: string; name: string; team: Team }>): void {
    this.stats.clear();
    this.lastDamager.clear();
    this.blunders.length = 0;
    for (const u of units) {
      this.ensure(u.id, u.name, u.team);
    }
  }

  private ensure(unitId: string, name: string, team: Team = 'hero'): UnitBattleStats {
    let row = this.stats.get(unitId);
    if (!row) {
      row = {
        unitId,
        name,
        team,
        damageDealt: 0,
        damageTaken: 0,
        healingDone: 0,
        mitigated: 0,
        spellsCast: 0,
        kills: 0,
        crits: 0,
      };
      this.stats.set(unitId, row);
    }
    return row;
  }

  public ingest(ev: SimEvent): void {
    switch (ev.type) {
      case 'DAMAGE_DEALT': {
        const src = this.stats.get(ev.sourceId);
        if (src) {
          src.damageDealt += ev.amount;
          if (ev.isCrit) src.crits += 1;
        }
        const tgt = this.stats.get(ev.targetId);
        if (tgt) {
          tgt.damageTaken += ev.amount;
        }
        this.lastDamager.set(ev.targetId, ev.sourceId);
        break;
      }
      case 'HEALED': {
        const src = this.stats.get(ev.sourceId);
        if (src) src.healingDone += ev.amount;
        break;
      }
      case 'REACTION_TRIGGERED': {
        if (ev.mitigated && ev.mitigated > 0) {
          const u = this.stats.get(ev.unitId);
          if (u) u.mitigated += ev.mitigated;
        }
        break;
      }
      case 'SPELL_CAST': {
        const u = this.stats.get(ev.unitId);
        if (u) u.spellsCast += 1;
        break;
      }
      case 'UNIT_DIED': {
        const killerId = this.lastDamager.get(ev.unitId);
        if (killerId) {
          const killer = this.stats.get(killerId);
          if (killer && killer.unitId !== ev.unitId) {
            killer.kills += 1;
          }
        }
        break;
      }
      case 'AI_BLUNDER': {
        this.blunders.push({
          t: ev.t,
          unitId: ev.unitId,
          unitName: ev.unitName,
          text: ev.text,
          severity: ev.severity,
        });
        break;
      }
    }
  }

  public rows(team?: Team): UnitBattleStats[] {
    const list = Array.from(this.stats.values());
    return team ? list.filter((r) => r.team === team) : list;
  }

  public worstBlunder(): BlunderEntry | null {
    if (this.blunders.length === 0) return null;
    let worst = this.blunders[0];
    for (const b of this.blunders) {
      if (b.severity > worst.severity || (b.severity === worst.severity && b.t >= worst.t)) {
        worst = b;
      }
    }
    return worst;
  }

  public mvp(): UnitBattleStats | null {
    const heroes = this.rows('hero');
    if (heroes.length === 0) return null;
    let best = heroes[0];
    let bestScore = best.damageDealt + best.healingDone + best.mitigated;
    for (const h of heroes) {
      const score = h.damageDealt + h.healingDone + h.mitigated;
      if (score > bestScore) {
        bestScore = score;
        best = h;
      }
    }
    return best;
  }
}
