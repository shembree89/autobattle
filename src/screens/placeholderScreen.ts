import type { Router, Screen } from '../app/router.ts';
import type { SaveManager } from '../app/saveManager.ts';
import { SCREEN_META, type ScreenId } from '../app/stateMachine.ts';
import { ENEMY_TEMPLATES } from '../data/enemies.ts';
import type { SceneManager } from '../render/sceneManager.ts';

const PLANNED_BULLETS: Partial<Record<ScreenId, string[]>> = {
  TAVERN_DRAFT: [
    'Live HD-2D tavern interior with 6 procedurally rolled Level 1 adventurers at tables.',
    '4d6 drop lowest stats, Alignment, Background perks, and 3-segment Offense/Support/Defense Behavior Bar.',
    'Candidate Lock toggle, 2 Tavern Rerolls, DM Challenge Tier & Module selection.',
  ],
  ACT_MAP: [
    '55° overhead tabletop parchment dungeon map with flickering candles and pixel party token.',
    '14-row branching 3-Act road map: Combat, Elite, Treasure, Outpost, Campfire, Events, Waystation, Boss.',
    'Top Boss Medallion scouting & clickable Node Legend filter.',
  ],
  RECRUITMENT: [
    'Guild Waystation corkboard with 4–5 Mercenary Contracts priced strictly by Level & Guild Tier.',
    'Pin/Lock contracts, Reroll board, Guild Tier Upgrades (Tiers 1–5), and 50% Severance Refunds.',
    'All leveling up, Ability Score Increases, and Feats happen at guaranteed Act Campfires.',
  ],
  CAMPFIRE: [
    'Crackling night campsite with Long Rest (100% HP/Slots) vs Short Rest + Camp Action.',
    'Interactive Level-Up Desk with live-updating AI Behavior Bar & exact spell cast probabilities.',
    'Level-Up Points for Subclasses (Lvl 3), Feats/ASIs (4/8/12), Prepared Spell pruning & Tactical Directives.',
  ],
  EVENT: [
    'Left 40% live HD-2D event vignette paired with 60% parchment tabletop journal.',
    'Choices showing Background auto-passes ([CRIMINAL - AUTO-SUCCESS]) or d20 Skill Check odds.',
    'Automated Corner Dice Tray check resolution with risk-reward loot and pacts.',
  ],
  RELIC_DRAFT: [
    'Illuminated post-boss stone pedestal presenting 1-of-3 party-wide Boss Relics.',
    'Act Transition Waystation, Boss Treasure Chest, and DM Inspiration refill.',
  ],
  GUILD_HUB: [
    'Meta-progression Guild Hall powered by Guild Renown (zero permanent vertical stat creep).',
    'Unlock 8 additional classes, Subclasses, Magic Items, Boss Relics, Tavern Perks & DM Ascension Tiers 1–10.',
  ],
  BESTIARY: [
    'Leather-bound Monster Manual organized by Act 1–3 & Bosses.',
    'Unseen foes appear as silhouettes; defeated foes unlock AC, Saves, Resistances & AI Archetypes.',
  ],
  RUN_SUMMARY: [
    'Victory sunrise or Wipe moonlit tavern chronicle with final party strip & Run MVP.',
    'Hall of Infamy spotlighting the run’s single worst AI blunder and Renown earned.',
  ],
};

export class PlaceholderScreen implements Screen {
  private root: HTMLElement | null = null;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly saveManager: SaveManager,
  ) {}

  public enter(id: ScreenId): void {
    this.sceneManager.setDiorama('courtyard');
    const meta = SCREEN_META[id];
    const bullets = PLANNED_BULLETS[id] ?? ['Planned feature preview.'];

    const backdrop = document.createElement('div');
    backdrop.className = 'center-modal-backdrop';

    const card = document.createElement('div');
    card.className = 'parchment-card parchment';

    let extraHtml = '';
    if (id === 'BESTIARY') {
      const profile = this.saveManager.loadMeta();
      const rows = Object.values(ENEMY_TEMPLATES)
        .map((tpl) => {
          const rec = profile.bestiary[tpl.templateId];
          if (rec?.seen) {
            return `
              <div class="bestiary-entry">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <strong class="title-font" style="font-size:14px;">${tpl.name}</strong>
                  <span class="wax-seal gold">${tpl.archetype.toUpperCase()}</span>
                </div>
                <div style="font-size:10.5px; color:var(--ink-muted); margin-top:2px;">
                  AC <strong>${tpl.ac}</strong> · Max HP <strong>${tpl.maxHp}</strong> · Slain: <strong>${rec.kills}</strong>
                </div>
              </div>`;
          }
          return `
            <div class="bestiary-entry unseen">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <em style="font-size:12px;">??? Unknown Silhouette (${tpl.displayTitle})</em>
                <span class="wax-seal">UNSEEN</span>
              </div>
              <div style="font-size:10px; color:var(--ink-muted); margin-top:2px;">Encounter in Act 1 or Combat Sandbox to inscribe stats.</div>
            </div>`;
        })
        .join('');
      extraHtml = `
        <div style="margin-top:12px; padding-top:4px;">
          <div class="folio-section-label" style="margin-bottom:6px;">Field Entries · Monster Manual</div>
          <div class="bestiary-grid">${rows}</div>
        </div>
      `;
    }

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:8px; margin-bottom:10px;">
        <div>
          <div class="ribbon-banner">${id === 'BESTIARY' ? 'Monster Manual · Folio' : `Milestone ${meta.milestone}`}</div>
          <h2 class="title-font" style="margin:3px 0 0; font-size:26px;">${meta.title}</h2>
        </div>
        <span class="wax-seal ${id === 'BESTIARY' ? 'gold' : ''}">${id === 'BESTIARY' ? 'Bestiary [B]' : `M${meta.milestone}`}</span>
      </div>
      ${id === 'BESTIARY' ? '' : `<ul style="line-height:1.6;">${bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`}
      ${extraHtml}
      <div style="display:flex; justify-content:flex-end; margin-top:12px;">
        <button type="button" id="ph-back" class="plaque-btn">Return</button>
      </div>
    `;

    card.querySelector('#ph-back')?.addEventListener('click', () => this.router.back());
    backdrop.appendChild(card);
    this.uiRoot.appendChild(backdrop);
    this.root = backdrop;
  }

  public onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.router.back();
      return true;
    }
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.root?.remove();
    this.root = null;
  }
}
