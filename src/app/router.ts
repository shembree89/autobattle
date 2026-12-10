import { AppStateMachine, type OverlayId, type ScreenId } from './stateMachine.ts';

export interface Screen {
  enter(id: ScreenId, params?: Record<string, unknown>): void;
  exit(): void;
  update(realDt: number): void;
  onKey?(e: KeyboardEvent): boolean;
  changeSubState?(id: ScreenId): void;
}

export interface Overlay {
  open(): void;
  close(): void;
  onKey?(e: KeyboardEvent): boolean;
}

export class Router {
  private readonly screens = new Map<ScreenId, Screen>();
  private readonly overlays = new Map<OverlayId, Overlay>();
  private activeScreen: Screen | null = null;
  private activeOverlays: OverlayId[] = [];

  constructor(public readonly machine: AppStateMachine) {
    this.machine.onChange(({ to, params, overlays }) => {
      const targetScreen = this.screens.get(to) ?? null;
      if (targetScreen !== this.activeScreen) {
        this.activeScreen?.exit();
        this.activeScreen = targetScreen;
        this.activeScreen?.enter(to, params);
      } else if (this.activeScreen?.changeSubState) {
        this.activeScreen.changeSubState(to);
      }

      // Sync overlays
      const removed = this.activeOverlays.filter((id) => !overlays.includes(id));
      for (const id of removed) {
        this.overlays.get(id)?.close();
      }
      const added = overlays.filter((id) => !this.activeOverlays.includes(id));
      for (const id of added) {
        this.overlays.get(id)?.open();
      }
      this.activeOverlays = [...overlays];
    });
  }

  public registerScreen(ids: ScreenId[], screen: Screen): void {
    for (const id of ids) {
      this.screens.set(id, screen);
    }
  }

  public registerOverlay(id: OverlayId, overlay: Overlay): void {
    this.overlays.set(id, overlay);
  }

  public start(): void {
    const initial = this.machine.current;
    const screen = this.screens.get(initial) ?? null;
    this.activeScreen = screen;
    this.activeScreen?.enter(initial, this.machine.params);
  }

  public goTo(id: ScreenId, params?: Record<string, unknown>): void {
    this.machine.goTo(id, params);
  }

  public back(): void {
    this.machine.back();
  }

  public openOverlay(id: OverlayId): void {
    this.machine.openOverlay(id);
  }

  public closeOverlay(): void {
    this.machine.closeOverlay();
  }

  public getActiveScreen(): Screen | null {
    return this.activeScreen;
  }

  public getTopOverlayInstance(): Overlay | null {
    const id = this.machine.topOverlay;
    return id ? (this.overlays.get(id) ?? null) : null;
  }

  public update(realDt: number): void {
    this.activeScreen?.update(realDt);
  }
}
