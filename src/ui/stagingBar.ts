import { ENCOUNTERS } from '../data/encounters.ts';
import { FORMATIONS, type FormationId } from '../data/formations.ts';
import type { EncounterId, ResourceStance } from '../sim/types.ts';

export interface StagingBarCallbacks {
  onEncounterChange: (id: EncounterId) => void;
  onFormation: (id: FormationId) => void;
  onReset: () => void;
  onWaystation?: () => void;
  onBackToMap?: () => void;
  onRollInitiative: () => void;
  onResourceStanceChange?: (stance: ResourceStance) => void;
}

const STANCE_OPTIONS: Array<{ id: ResourceStance; label: string; tip: string }> = [
  {
    id: 'unleash',
    label: 'Unleash All',
    tip: 'Burn high-level spell slots, class charges & Quick-Belt scrolls aggressively.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    tip: 'Use slots and class charges smartly when impactful; conserve for Elites/Bosses.',
  },
  {
    id: 'conserve',
    label: 'Cantrips & Steel',
    tip: 'Save spell slots & class charges for later battles; only emergency heals or life-saving Shield.',
  },
];

export class StagingBarUI {
  private readonly topEl: HTMLElement;
  private readonly ctaBtn: HTMLButtonElement;
  private readonly selectEl: HTMLSelectElement;
  private readonly runTitleEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly shopBtn: HTMLButtonElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly stanceBtns = new Map<ResourceStance, HTMLButtonElement>();

  constructor(parent: HTMLElement, private readonly cb: StagingBarCallbacks) {
    this.topEl = document.createElement('div');
    this.topEl.className = 'staging-top-bar retro-panel';

    this.hintEl = document.createElement('span');
    this.hintEl.className = 'staging-hint';
    this.hintEl.textContent = 'STAGING — Drag heroes on right half';

    this.runTitleEl = document.createElement('span');
    this.runTitleEl.className = 'badge-pill';

    this.selectEl = document.createElement('select');
    this.selectEl.className = 'retro-select';
    this.selectEl.setAttribute('aria-label', 'Encounter');
    for (const enc of Object.values(ENCOUNTERS)) {
      const opt = document.createElement('option');
      opt.value = enc.id;
      opt.textContent = enc.name;
      this.selectEl.appendChild(opt);
    }
    this.selectEl.addEventListener('change', () => {
      this.cb.onEncounterChange(this.selectEl.value as EncounterId);
      this.selectEl.blur();
    });

    const formWrap = document.createElement('div');
    formWrap.style.display = 'inline-flex';
    formWrap.style.gap = '4px';
    (Object.keys(FORMATIONS) as FormationId[]).forEach((fid) => {
      const def = FORMATIONS[fid];
      const b = document.createElement('button');
      b.className = 'retro-btn';
      b.textContent = def.label;
      b.dataset.tip = def.description;
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onFormation(fid);
      });
      formWrap.appendChild(b);
    });

    const stanceWrap = document.createElement('div');
    stanceWrap.className = 'stance-toggle-group';
    const stanceLbl = document.createElement('span');
    stanceLbl.className = 'stance-toggle-label';
    stanceLbl.textContent = 'AI Stance:';
    stanceWrap.appendChild(stanceLbl);
    for (const opt of STANCE_OPTIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'retro-btn stance-pill';
      b.textContent = opt.label;
      b.dataset.tip = opt.tip;
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onResourceStanceChange?.(opt.id);
      });
      this.stanceBtns.set(opt.id, b);
      stanceWrap.appendChild(b);
    }

    this.resetBtn = document.createElement('button');
    this.resetBtn.className = 'retro-btn';
    this.resetBtn.textContent = 'New Seed';
    this.resetBtn.addEventListener('click', () => {
      this.resetBtn.blur();
      this.cb.onReset();
    });

    this.shopBtn = document.createElement('button');
    this.shopBtn.className = 'retro-btn';
    this.shopBtn.textContent = 'Outpost';
    this.shopBtn.dataset.tip = 'Visit Guild Recruitment & Outpost Shop.';
    this.shopBtn.addEventListener('click', () => {
      this.shopBtn.blur();
      this.cb.onWaystation?.();
    });

    this.mapBtn = document.createElement('button');
    this.mapBtn.className = 'retro-btn';
    this.mapBtn.textContent = 'Act 1 Map';
    this.mapBtn.addEventListener('click', () => {
      this.mapBtn.blur();
      this.cb.onBackToMap?.();
    });

    this.topEl.append(
      this.hintEl,
      this.runTitleEl,
      this.selectEl,
      formWrap,
      stanceWrap,
      this.resetBtn,
      this.shopBtn,
      this.mapBtn,
    );
    parent.appendChild(this.topEl);

    this.ctaBtn = document.createElement('button');
    this.ctaBtn.className = 'retro-btn primary roll-init-cta';
    this.ctaBtn.textContent = 'ROLL INITIATIVE (Space)';
    this.ctaBtn.addEventListener('click', () => {
      this.ctaBtn.blur();
      this.cb.onRollInitiative();
    });
    parent.appendChild(this.ctaBtn);
  }

  public sync(
    visible: boolean,
    encounterId: EncounterId,
    showHint: boolean,
    mode: 'run' | 'sandbox' = 'run',
    act: 1 | 2 | 3 = 1,
    resourceStance: ResourceStance = 'balanced',
  ): void {
    this.topEl.style.display = visible ? 'flex' : 'none';
    this.ctaBtn.style.display = visible ? 'block' : 'none';
    this.selectEl.value = encounterId;
    this.selectEl.style.display = mode === 'sandbox' ? 'inline-block' : 'none';
    this.resetBtn.style.display = mode === 'sandbox' ? 'inline-block' : 'none';
    this.shopBtn.style.display = mode === 'sandbox' ? 'inline-block' : 'none';
    this.runTitleEl.style.display = mode === 'run' ? 'inline-flex' : 'none';
    this.runTitleEl.textContent = ENCOUNTERS[encounterId].name;
    this.mapBtn.style.display = mode === 'run' ? 'inline-block' : 'none';
    this.mapBtn.textContent = `Act ${act} Map`;
    this.hintEl.style.display = showHint ? 'inline' : 'none';
    for (const [id, btn] of this.stanceBtns.entries()) {
      btn.classList.toggle('active', id === resourceStance);
    }
  }

  public dispose(): void {
    this.topEl.remove();
    this.ctaBtn.remove();
  }
}
