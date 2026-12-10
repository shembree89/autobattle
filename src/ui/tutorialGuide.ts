import type { OverlayId, ScreenId } from '../app/stateMachine.ts';
import { PAPER_SHEET_BG } from './paperTheme.ts';

interface TutorialStep {
  title: string;
  body: string;
  highlightSelector?: string;
}

const TUTORIAL_STEPS: Partial<Record<ScreenId | OverlayId, TutorialStep[]>> = {
  BLESSING_SELECT: [
    {
      title: '1. Patron Visitation & Boons',
      body: 'Choose 1 Starting Boon to bind your expedition to a Patron Deity. Standard Boons grant pure perks; Sacrificial Dark-God Pacts offer massive power for a steep price. Your chosen Patron returns after each Act Boss with exclusive Ascensions.',
      highlightSelector: '.tarot-boon-card',
    },
  ],
  ACT_MAP: [
    {
      title: '2. Expedition Map — 1 of Every Node Type',
      body: 'Follow the black ink trail from left to right. This tutorial features 1 of every node type: (1) Standard Skirmish, (2) "?" Narrative Event, (3) Town Hub (Rest, Level-Up, Multiclass, Tavern & Shop), (4) Elite Battle, and (5) Act Boss.',
      highlightSelector: '.map-node.reachable',
    },
    {
      title: 'Inspect Your Paper Character Sheet [I]',
      body: 'Press [I] or click "[I] Roster & Items" at any time to open your party’s handwritten paper Character Sheets. Hover over ANY written word (stats, subclass, skills, spells, or gear) to read its exact 5e rules!',
      highlightSelector: '#map-roster-btn',
    },
  ],
  STAGING: [
    {
      title: '3. Pre-Fight Staging & Positioning',
      body: 'Drag your 4 active heroes anywhere on the right side of the 3D battlefield to set your frontline and backline. Your formation automatically saves for future skirmishes!',
      highlightSelector: '.roll-init-cta',
    },
    {
      title: 'Reserve Bench Drag-and-Drop',
      body: 'You start this tutorial with a Reserve Bard at the bottom tray. Drag their card onto the battlefield: hovering empty ground turns them RED (4/4 full); hovering any active hero turns them GREEN to swap positions!',
      highlightSelector: '.bench-bottom-tray',
    },
    {
      title: 'AI Resource Stance & Roll Initiative',
      body: 'Choose how aggressively your party spends Spell Slots & Charges (Unleash All / Balanced / Cantrips & Steel). Spell slots persist between fights until Town Long Rest. Click ROLL INITIATIVE (or Space) to begin!',
      highlightSelector: '.stance-toggle-group',
    },
  ],
  COMBAT: [
    {
      title: '4. 100% Hands-Off Combat & Overhead Bars',
      body: 'Active combat is 100% hands-off — your party fights using 5e rules and AI weights. Watch the Red HP bar and Blue Spell Slot bar above every hero and enemy’s head (✦ indicates Concentration).',
      highlightSelector: '.combat-controls-bar',
    },
    {
      title: 'Automatic DM Inspiration & Speed Controls',
      body: 'If a hero is about to make a catastrophic blunder (like blasting allies with Fireball), an Auto-Inspiration pip fires automatically to veto and reroll their action. Use Space to Pause, Q/E for speed, and L for the full 5e Combat Log.',
      highlightSelector: '.top-bar',
    },
  ],
  POST_COMBAT: [
    {
      title: '5. Victory Spoils & Loot',
      body: 'After each fight you earn Gold, Roster-Wide XP, and gear drops (using progressive rarity pity). Click Return to Map to advance along the ink trail!',
      highlightSelector: '.post-combat-actions',
    },
  ],
  EVENT: [
    {
      title: '6. "?" Narrative Events & Skill Checks',
      body: 'Events test your party’s best d20 Ability Checks (STR/DEX/CON/INT/WIS/CHA). If any hero has the matching Background (like Criminal, Sage, or Acolyte), they can Auto-Pass without rolling!',
      highlightSelector: '.event-choice-btn',
    },
  ],
  CAMPFIRE: [
    {
      title: '7. Town Hub — Long Rest, Level-Up & Multiclassing',
      body: 'Click "Take Long Rest" to restore 100% HP, Spell Slots, and Class Charges while granting +1 Level! Open any hero’s Level-Up Folio to advance their main class OR Multiclass into a second D&D 5e class!',
      highlightSelector: '#cf-rest-btn',
    },
    {
      title: 'Tavern Rerolls & Outfitter Equip Dropdown',
      body: 'Visit the Town Tavern tab to hire mercenaries (Rerolls start at 3G and increase ×1.75 each roll) and the Outfitter tab to buy gear — use the Equip Dropdown on any item to equip it directly onto a party member!',
      highlightSelector: '.town-tab-bar',
    },
  ],
  ROSTER_DRAWER: [
    {
      title: 'Stacked Paper Sheets — Items & Character Sheets',
      body: 'Page 1 is your Party Items sheet, with each Hero’s handwritten pencil Character Sheet stacked behind it! Click any top sheet tab, click a peeking page edge, or press ← / → to flip pages. Hover over ANY written word to read full 5e rules.',
      highlightSelector: '.paper-stack-tabs',
    },
  ],
};

export class TutorialGuideUI {
  private el: HTMLElement | null = null;
  private currentKey: string | null = null;
  private stepIdx = 0;
  private minimized = false;
  private highlightedEls: HTMLElement[] = [];

  constructor(private readonly uiRoot: HTMLElement) {}

  public sync(active: boolean, screenId: ScreenId, overlayId: OverlayId | null): void {
    if (!active) {
      this.hide();
      return;
    }
    const key: ScreenId | OverlayId = overlayId && TUTORIAL_STEPS[overlayId] ? overlayId : screenId;
    const steps = TUTORIAL_STEPS[key];
    if (!steps || steps.length === 0) {
      this.hide();
      return;
    }

    if (this.currentKey !== key) {
      this.currentKey = key;
      this.stepIdx = 0;
      this.minimized = false;
    }
    this.render(steps);
  }

  private clearHighlights(): void {
    for (const el of this.highlightedEls) {
      el.classList.remove('tut-pulse');
    }
    this.highlightedEls = [];
  }

  private applyHighlight(selector?: string): void {
    this.clearHighlights();
    if (!selector || this.minimized) return;
    // Slight defer so newly rendered screen DOM is in place
    window.setTimeout(() => {
      this.clearHighlights();
      if (!this.el || this.minimized) return;
      const nodes = document.querySelectorAll<HTMLElement>(selector);
      nodes.forEach((n) => {
        n.classList.add('tut-pulse');
        this.highlightedEls.push(n);
      });
    }, 60);
  }

  private render(steps: TutorialStep[]): void {
    if (!this.el) {
      this.el = document.createElement('aside');
      this.el.className = 'tutorial-guide-card';
      this.uiRoot.appendChild(this.el);
    }

    const safeIdx = Math.max(0, Math.min(steps.length - 1, this.stepIdx));
    const step = steps[safeIdx];

    if (this.minimized) {
      this.clearHighlights();
      this.el.classList.add('is-minimized');
      this.el.style.backgroundImage = 'none';
      this.el.innerHTML = `
        <button type="button" class="tut-mini-btn" id="tut-expand">
          Tutorial Guide (${safeIdx + 1}/${steps.length}) · Show Tip
        </button>
      `;
      this.el.querySelector('#tut-expand')?.addEventListener('click', () => {
        this.minimized = false;
        this.render(steps);
      });
      return;
    }

    this.el.classList.remove('is-minimized');
    this.el.style.backgroundImage = PAPER_SHEET_BG;
    this.el.innerHTML = `
      <div class="tut-head">
        <span class="tut-tag">TUTORIAL GUIDE · ${safeIdx + 1}/${steps.length}</span>
        <button type="button" class="tut-close-btn" id="tut-min" title="Minimize">Hide</button>
      </div>
      <div class="tut-title">${step.title}</div>
      <div class="tut-body">${step.body}</div>
      <div class="tut-foot">
        ${safeIdx > 0 ? `<button type="button" class="tut-nav-btn" id="tut-prev">← Prev</button>` : '<span></span>'}
        ${
          safeIdx < steps.length - 1
            ? `<button type="button" class="tut-nav-btn primary" id="tut-next">Next Tip →</button>`
            : `<button type="button" class="tut-nav-btn primary" id="tut-done">Got It ✓</button>`
        }
      </div>
    `;

    this.el.querySelector('#tut-min')?.addEventListener('click', () => {
      this.minimized = true;
      this.render(steps);
    });
    this.el.querySelector('#tut-prev')?.addEventListener('click', () => {
      this.stepIdx = Math.max(0, this.stepIdx - 1);
      this.render(steps);
    });
    this.el.querySelector('#tut-next')?.addEventListener('click', () => {
      this.stepIdx = Math.min(steps.length - 1, this.stepIdx + 1);
      this.render(steps);
    });
    this.el.querySelector('#tut-done')?.addEventListener('click', () => {
      this.minimized = true;
      this.render(steps);
    });

    this.applyHighlight(step.highlightSelector);
  }

  public hide(): void {
    this.clearHighlights();
    this.currentKey = null;
    this.el?.remove();
    this.el = null;
  }

  public dispose(): void {
    this.hide();
  }
}
