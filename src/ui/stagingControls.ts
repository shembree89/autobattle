import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import type { VfxManager } from '../render/vfxManager.ts';
import { predictInitialTarget } from '../sim/ai.ts';
import type { CombatEngine } from '../sim/combatEngine.ts';
import type { Unit } from '../sim/types.ts';

export class StagingControls {
  private draggingHeroId: string | null = null;
  private hoveredUnitId: string | null = null;

  constructor(
    private readonly sceneManager: SceneManager,
    private readonly vfx: VfxManager,
    private readonly audio: IAudioManager,
    private readonly getEngine: () => CombatEngine,
    private readonly onHoverUnit: (unit: Unit | null, clientX: number, clientY: number) => void,
    private readonly onFormationChanged?: () => void,
  ) {
    const dom = this.sceneManager.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  public sync(engine: CombatEngine): void {
    if (engine.phase !== 'staging') {
      if (this.draggingHeroId) {
        this.draggingHeroId = null;
        this.vfx.showStagingRings(null);
        this.sceneManager.renderer.domElement.style.cursor = 'default';
      }
      this.vfx.showIntentTether(null, null);
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    const engine = this.getEngine();
    if (engine.phase !== 'staging') return;
    const ndc = this.sceneManager.clientToNdc(e.clientX, e.clientY);
    const hitId = this.sceneManager.raycastUnits(ndc, this.vfx.unitGroups);
    if (!hitId) return;
    const hero = engine.units.find((u) => u.id === hitId && u.team === 'hero');
    if (!hero) return;

    this.draggingHeroId = hero.id;
    this.audio.play('blip');
    this.vfx.showStagingRings(hero);
    this.vfx.showIntentTether(null, null);
    this.sceneManager.renderer.domElement.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    const engine = this.getEngine();
    const ndc = this.sceneManager.clientToNdc(e.clientX, e.clientY);

    if (this.draggingHeroId && engine.phase === 'staging') {
      const floor = this.sceneManager.raycastFloor(ndc);
      if (floor) {
        engine.setHeroPosition(this.draggingHeroId, floor.x, floor.z);
        const hero = engine.units.find((u) => u.id === this.draggingHeroId) ?? null;
        this.vfx.showStagingRings(hero);
        this.onHoverUnit(null, e.clientX, e.clientY);
      }
      return;
    }

    const hitId = this.sceneManager.raycastUnits(ndc, this.vfx.unitGroups);
    const unit = hitId ? (engine.units.find((u) => u.id === hitId) ?? null) : null;
    this.hoveredUnitId = unit?.id ?? null;

    if (engine.phase === 'staging') {
      if (unit && unit.team === 'hero') {
        this.vfx.showStagingRings(unit);
        this.vfx.showIntentTether(null, null);
        this.sceneManager.renderer.domElement.style.cursor = 'grab';
      } else if (unit && unit.team === 'enemy') {
        this.vfx.showStagingRings(null);
        const tgtId = predictInitialTarget(unit, engine.units);
        const tgtHero = tgtId ? (engine.units.find((u) => u.id === tgtId) ?? null) : null;
        this.vfx.showIntentTether(unit, tgtHero);
        this.sceneManager.renderer.domElement.style.cursor = 'help';
      } else {
        this.vfx.showStagingRings(null);
        this.vfx.showIntentTether(null, null);
        this.sceneManager.renderer.domElement.style.cursor = 'default';
      }
    } else {
      this.sceneManager.renderer.domElement.style.cursor = 'default';
    }

    this.onHoverUnit(unit, e.clientX, e.clientY);
  };

  private onPointerUp = (): void => {
    if (!this.draggingHeroId) return;
    this.draggingHeroId = null;
    this.audio.play('blip');
    this.onFormationChanged?.();
    const engine = this.getEngine();
    const hovered = this.hoveredUnitId
      ? engine.units.find((u) => u.id === this.hoveredUnitId && u.team === 'hero') ?? null
      : null;
    this.vfx.showStagingRings(hovered);
    this.sceneManager.renderer.domElement.style.cursor = hovered ? 'grab' : 'default';
  };

  public dispose(): void {
    const dom = this.sceneManager.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.sceneManager.renderer.domElement.style.cursor = 'default';
  }
}
