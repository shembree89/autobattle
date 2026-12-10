export type ScreenId =
  | 'MAIN_MENU'
  | 'TAVERN_DRAFT'
  | 'BLESSING_SELECT'
  | 'ACT_MAP'
  | 'STAGING'
  | 'COMBAT'
  | 'POST_COMBAT'
  | 'RECRUITMENT'
  | 'CAMPFIRE'
  | 'EVENT'
  | 'RELIC_DRAFT'
  | 'GUILD_HUB'
  | 'BESTIARY'
  | 'RUN_SUMMARY';

export type OverlayId = 'ROSTER_DRAWER' | 'PAUSE_MODAL' | 'SETTINGS_MODAL';

export interface ScreenMeta {
  title: string;
  milestone: number;
  showsTopBar: boolean;
}

export const SCREEN_META: Record<ScreenId, ScreenMeta> = {
  MAIN_MENU: { title: 'Main Menu', milestone: 1.5, showsTopBar: false },
  TAVERN_DRAFT: { title: 'Tavern Draft', milestone: 2, showsTopBar: false },
  BLESSING_SELECT: { title: 'Shrine of Blessings', milestone: 3, showsTopBar: true },
  ACT_MAP: { title: 'Act 1 Map', milestone: 3, showsTopBar: true },
  STAGING: { title: 'Pre-Fight Staging', milestone: 1.5, showsTopBar: true },
  COMBAT: { title: 'Battle Arena', milestone: 1.5, showsTopBar: true },
  POST_COMBAT: { title: 'Victory & Spoils', milestone: 1.5, showsTopBar: true },
  RECRUITMENT: { title: 'Guild Outpost', milestone: 2, showsTopBar: true },
  CAMPFIRE: { title: 'Campfire Rest', milestone: 3, showsTopBar: true },
  EVENT: { title: 'Borderland Event', milestone: 3, showsTopBar: true },
  RELIC_DRAFT: { title: 'Boss Relic Pedestal', milestone: 4, showsTopBar: true },
  GUILD_HUB: { title: "Adventurer's Guild", milestone: 4, showsTopBar: false },
  BESTIARY: { title: 'Monster Manual', milestone: 4, showsTopBar: false },
  RUN_SUMMARY: { title: 'Chronicle Summary', milestone: 3, showsTopBar: false },
};

export interface StateChangeEvent {
  from: ScreenId;
  to: ScreenId;
  params?: Record<string, unknown>;
  overlays: OverlayId[];
}

export type StateChangeListener = (ev: StateChangeEvent) => void;

export class AppStateMachine {
  private _current: ScreenId;
  private _history: ScreenId[] = [];
  private _overlays: OverlayId[] = [];
  private _params: Record<string, unknown> | undefined;
  private listeners: StateChangeListener[] = [];

  constructor(initial: ScreenId = 'MAIN_MENU') {
    this._current = initial;
  }

  public get current(): ScreenId {
    return this._current;
  }

  public get history(): readonly ScreenId[] {
    return this._history;
  }

  public get overlays(): readonly OverlayId[] {
    return this._overlays;
  }

  public get topOverlay(): OverlayId | null {
    return this._overlays.length > 0 ? this._overlays[this._overlays.length - 1] : null;
  }

  public get params(): Record<string, unknown> | undefined {
    return this._params;
  }

  public onChange(fn: StateChangeListener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  public goTo(id: ScreenId, params?: Record<string, unknown>): void {
    const from = this._current;
    if (from === id && !params) return;
    if (from !== id) {
      this._history.push(from);
      if (this._history.length > 20) this._history.shift();
    }
    this._current = id;
    this._params = params;
    this._overlays = [];
    this.emit(from, id, params);
  }

  public back(): void {
    if (this._history.length === 0) {
      this.goTo('MAIN_MENU');
      return;
    }
    const prev = this._history.pop()!;
    const from = this._current;
    this._current = prev;
    this._params = undefined;
    this._overlays = [];
    this.emit(from, prev);
  }

  public openOverlay(id: OverlayId): void {
    if (this._overlays[this._overlays.length - 1] === id) return;
    this._overlays = this._overlays.filter((o) => o !== id);
    this._overlays.push(id);
    this.emit(this._current, this._current, this._params);
  }

  public closeOverlay(): void {
    if (this._overlays.length === 0) return;
    this._overlays.pop();
    this.emit(this._current, this._current, this._params);
  }

  private emit(from: ScreenId, to: ScreenId, params?: Record<string, unknown>): void {
    const overlays = [...this._overlays];
    for (const l of this.listeners) {
      l({ from, to, params, overlays });
    }
  }
}
