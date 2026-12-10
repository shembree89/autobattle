import {
  buildAudioRouting,
  EXPLICIT_AUDIO_ROUTES,
  sanitizePublicAudioUrl,
  toMusicChannel,
  type DiscoveredAudioResolution,
  type LogicalAudioChannel,
  type MusicChannelId,
  type MusicTrackId,
  type PinnedMusicMap,
  type ResolvedAudioRouting,
  type SfxId,
} from './audioManifest.ts';

/**
 * Explicit manual music overrides — zero guessing.
 * Pin an exact `/assets/audio/...` file URL, a relative filename, OR a subfolder path
 * (e.g. `'/assets/audio/music/camp_town'` automatically pins any audio file placed inside
 * `public/assets/audio/music/camp_town/`). Leave `''` to use automatic filename/folder matching,
 * or silence if no matching file exists.
 */
export const PINNED_MUSIC: PinnedMusicMap = {
  title: '/assets/audio/music/title theme/first_light_particles.wav',
  map: '/assets/audio/music/map',
  combat: '/assets/audio/music/act 1/act_1_normal.ogg',
  elite: '/assets/audio/music/act 1/act_1_elite.ogg',
  boss: '/assets/audio/music/act 1/act_1_boss.mp3',
  campTown: '/assets/audio/music/camp_town',
  event: '/assets/audio/music/event',
  npc: '/assets/audio/music/npc|/assets/audio/music/event',
  victory: '/assets/audio/music/victory',
  defeat: '/assets/audio/music/defeat',
};

export { EXPLICIT_AUDIO_ROUTES };
export type {
  DiscoveredAudioResolution,
  LogicalAudioChannel,
  MusicChannelId,
  MusicTrackId,
  PinnedMusicMap,
  SfxId,
};
export type AudioChannel = 'master' | 'sfx' | 'music' | 'ambient';

export interface MusicState {
  track: MusicTrackId;
  channel: MusicChannelId | null;
  playing: boolean;
  src: string | null;
}

export interface IAudioManager {
  play(id: SfxId, opts?: { volume?: number; pitchJitter?: boolean }): void;
  setVolume(channel: AudioChannel, v: number): void;
  setMuted(muted: boolean): void;
  unlock(): void;
  startAmbient(kind: 'fire' | 'none'): void;
  playMusic(track: MusicTrackId): void;
  getMusicState(): MusicState;
}

export class NullAudioManager implements IAudioManager {
  play(): void {}
  setVolume(): void {}
  setMuted(): void {}
  unlock(): void {}
  startAmbient(): void {}
  playMusic(): void {}
  getMusicState(): MusicState {
    return { track: 'none', channel: null, playing: false, src: null };
  }
}

/** Resolve a canonical `/assets/audio/...` URL against Vite's BASE_URL (handles both root `/` and GitHub Pages `./`). */
function toRuntimeFetchUrl(publicUrl: string): string {
  const clean = sanitizePublicAudioUrl(publicUrl);
  if (!clean) return '';
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  if (base === '/') return clean;
  return base + clean.replace(/^\/+/, '');
}

/** Combat & impact cues automatically receive +/-8% pitch variation on repeated plays. */
const PITCH_VARIATION_SFX = new Set<SfxId>(['sword', 'miss', 'spell', 'boss', 'dice', 'shatter']);

export class WebAudioManager implements IAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private volumes: Record<AudioChannel, number> = {
    master: 0.8,
    sfx: 0.8,
    music: 0.5,
    ambient: 0.5,
  };
  private muted = false;
  private lastPlayed = new Map<SfxId, number>();
  private sfxRoundRobin = new Map<SfxId, number>();
  private lastChannelUrl = new Map<MusicChannelId, string>();
  private decodedBuffers = new Map<string, AudioBuffer | null>();
  private loadingBuffers = new Set<string>();
  private activeNodes = new Set<AudioScheduledSourceNode>();

  private ambientEl: HTMLAudioElement | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private routing: ResolvedAudioRouting;
  private musicTrack: MusicTrackId = 'none';
  private activeChannel: MusicChannelId | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private fadingOutEl: HTMLAudioElement | null = null;
  private preloadedMusicEls = new Map<string, HTMLAudioElement>();
  private musicBlobUrls = new Map<string, string>();
  private currentMusicUrl: string | null = null;
  private pendingMusicPlay = false;
  private fadeTimer: number | null = null;
  private transitionSeq = 0;

  constructor(
    customOverrides?: Record<string, LogicalAudioChannel>,
    pinnedMusic: Partial<PinnedMusicMap> = PINNED_MUSIC,
  ) {
    this.routing = buildAudioRouting(
      undefined,
      customOverrides ?? EXPLICIT_AUDIO_ROUTES,
      pinnedMusic,
    );
    this.logDiscoveredRouting();
    this.preloadAllMusicTracks();
  }

  /**
   * Preload every discovered music track into pooled HTMLAudioElements and warm-fetch
   * them sequentially into in-memory blob URLs in player-journey priority order so
   * every music transition starts with 0ms buffering delay.
   */
  private preloadAllMusicTracks(): void {
    if (typeof Audio === 'undefined') return;

    // Order tracks by when the player encounters them + smallest combat/event files first
    const channelPriority: MusicChannelId[] = [
      'music:camp_town',
      'music:combat',
      'music:boss',
      'music:event',
      'music:defeat',
      'music:elite',
      'music:map',
      'music:victory',
      'music:npc',
      'music:title',
    ];

    const orderedUrls: string[] = [];
    const seen = new Set<string>();
    for (const ch of channelPriority) {
      for (const pubUrl of this.routing.music[ch] ?? []) {
        if (!pubUrl || seen.has(pubUrl)) continue;
        seen.add(pubUrl);
        orderedUrls.push(pubUrl);
      }
    }
    for (const urls of Object.values(this.routing.music)) {
      for (const pubUrl of urls) {
        if (!pubUrl || seen.has(pubUrl)) continue;
        seen.add(pubUrl);
        orderedUrls.push(pubUrl);
      }
    }

    for (const pubUrl of orderedUrls) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.src = toRuntimeFetchUrl(pubUrl);
      this.preloadedMusicEls.set(pubUrl, el);
    }

    if (typeof fetch !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return;
    }

    const inferAudioMime = (url: string, rawType: string): string => {
      if (rawType && rawType !== 'application/octet-stream') return rawType;
      const lower = url.toLowerCase();
      if (lower.endsWith('.ogg')) return 'audio/ogg';
      if (lower.endsWith('.mp3')) return 'audio/mpeg';
      if (lower.endsWith('.wav')) return 'audio/wav';
      if (lower.endsWith('.m4a')) return 'audio/mp4';
      if (lower.endsWith('.flac')) return 'audio/flac';
      return rawType || 'audio/mpeg';
    };

    // Sequentially warm-fetch each track into RAM so it never competes with active playback
    // or hits Chrome's idle <audio> preload throttling.
    void (async () => {
      for (const pubUrl of orderedUrls) {
        if (this.musicBlobUrls.has(pubUrl)) continue;
        try {
          const res = await fetch(toRuntimeFetchUrl(pubUrl));
          if (!res.ok) continue;
          const rawBlob = await res.blob();
          const mime = inferAudioMime(pubUrl, rawBlob.type);
          const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
          const blobUrl = URL.createObjectURL(typedBlob);
          this.musicBlobUrls.set(pubUrl, blobUrl);

          const pooled = this.preloadedMusicEls.get(pubUrl);
          if (pooled && pooled !== this.musicEl && pooled !== this.fadingOutEl) {
            pooled.src = blobUrl;
            pooled.load();
          }
        } catch {
          // Non-fatal: element still has its direct runtime fetch URL as fallback
        }
      }
    })();
  }

  /** Print ONE single clear console log listing every audio file discovered under public/assets/audio/ and its exact /assets/audio/... URL. */
  private logDiscoveredRouting(): void {
    const fileLines =
      this.routing.resolutions.length > 0
        ? this.routing.resolutions.map(
            (r) => `  • ${r.relPath}  =>  ${r.url}  [${r.channel} · ${r.reason}]`,
          )
        : ['  (no audio files found under public/assets/audio/)'];

    const channelLines = (Object.keys(this.routing.music) as MusicChannelId[]).map((ch) => {
      const tracks = this.routing.music[ch];
      const summary =
        tracks.length === 0
          ? '(silent — no file matched)'
          : tracks.length === 1
            ? tracks[0]
            : `${tracks.length} tracks (random pick): ${tracks.join(', ')}`;
      return `  • ${ch}: ${summary}`;
    });

    console.info(
      `[AudioManager] Discovered ${this.routing.totalFiles} audio file(s) under public/assets/audio/:\n` +
        fileLines.join('\n') +
        `\n[AudioManager] Resolved music channels:\n` +
        channelLines.join('\n'),
    );
  }

  public getRoutingSummary(): ResolvedAudioRouting {
    return this.routing;
  }

  /** Pick a track for the given channel (randomly among all tracks when a folder like `act 1` has multiple files, avoiding back-to-back repeats). */
  private resolveMusicPublicUrl(channel: MusicChannelId | null): string | null {
    if (!channel) return null;
    const list = this.routing.music[channel];
    if (!list || list.length === 0) return null;
    if (list.length === 1) return list[0];

    const prev = this.lastChannelUrl.get(channel);
    const pool = prev ? list.filter((u) => u !== prev) : list;
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? list[0];
    this.lastChannelUrl.set(channel, chosen);
    return chosen;
  }

  private targetMusicVolume(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.volumes.master * this.volumes.music));
  }

  private targetAmbientElVolume(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.volumes.master * this.volumes.ambient * 0.65));
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyGains();
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.preloadDiscoveredSfx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.pendingMusicPlay && this.musicEl && this.currentMusicUrl) {
      this.pendingMusicPlay = false;
      this.tryPlayMusicElement(this.musicEl, this.currentMusicUrl);
    }
  }

  private preloadDiscoveredSfx(): void {
    for (const urls of Object.values(this.routing.sfx)) {
      for (const url of urls) {
        void this.ensureBufferLoaded(url);
      }
    }
  }

  private async ensureBufferLoaded(publicUrl: string): Promise<AudioBuffer | null> {
    if (this.decodedBuffers.has(publicUrl)) {
      return this.decodedBuffers.get(publicUrl) ?? null;
    }
    if (!this.ctx || this.loadingBuffers.has(publicUrl)) return null;
    this.loadingBuffers.add(publicUrl);
    try {
      const res = await fetch(toRuntimeFetchUrl(publicUrl));
      if (!res.ok) {
        this.decodedBuffers.set(publicUrl, null);
        return null;
      }
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.decodedBuffers.set(publicUrl, buf);
      return buf;
    } catch {
      this.decodedBuffers.set(publicUrl, null);
      return null;
    } finally {
      this.loadingBuffers.delete(publicUrl);
    }
  }

  public setVolume(channel: AudioChannel, v: number): void {
    this.volumes[channel] = Math.max(0, Math.min(1, v));
    this.applyGains();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  private applyGains(): void {
    if (this.musicEl && this.fadeTimer === null) {
      this.musicEl.volume = this.targetMusicVolume();
    }
    if (this.muted && this.fadingOutEl) {
      this.fadingOutEl.volume = 0;
    }
    if (this.ambientEl) {
      this.ambientEl.volume = this.targetAmbientElVolume();
    }
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.volumes.music, now, 0.02);
    this.ambientGain.gain.setTargetAtTime(this.volumes.ambient, now, 0.02);
  }

  private clearFade(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  /** Pause and reset an audio element while keeping preloaded buffers warm in memory! */
  private quietAudioEl(el: HTMLAudioElement | null): void {
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    el.volume = 0;
  }

  /** Stop and disconnect every running Web Audio oscillator / BufferSource node cleanly. */
  private stopAllScheduledNodes(): void {
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes.clear();
  }

  public playMusic(track: MusicTrackId): void {
    const channel = toMusicChannel(track);

    // If this exact music channel is already active (playing OR mid-crossfade), never kill/restart it!
    if (channel && this.activeChannel === channel && this.currentMusicUrl && this.musicEl) {
      this.musicTrack = track;
      if (this.fadeTimer === null) {
        this.musicEl.volume = this.targetMusicVolume();
      }
      if (this.musicEl.paused) {
        this.tryPlayMusicElement(this.musicEl, this.currentMusicUrl);
      }
      return;
    }

    const nextPublicUrl = this.resolveMusicPublicUrl(channel);

    // If this exact file URL is already active (playing OR mid-crossfade), keep playing seamlessly!
    if (nextPublicUrl && this.currentMusicUrl === nextPublicUrl && this.musicEl) {
      this.musicTrack = track;
      this.activeChannel = channel;
      if (this.fadeTimer === null) {
        this.musicEl.volume = this.targetMusicVolume();
      }
      if (this.musicEl.paused) {
        this.tryPlayMusicElement(this.musicEl, nextPublicUrl);
      }
      return;
    }

    const seq = ++this.transitionSeq;
    this.musicTrack = track;
    this.activeChannel = channel;
    this.clearFade();

    // Clean up any stale fading-out track before moving current musicEl into the fade-out slot
    if (this.fadingOutEl) {
      this.quietAudioEl(this.fadingOutEl);
      this.fadingOutEl = null;
    }

    const prevEl = this.musicEl && !this.musicEl.paused && this.musicEl.volume > 0.005 ? this.musicEl : null;
    const prevStartVol = prevEl ? prevEl.volume : 0;
    if (prevEl) {
      this.fadingOutEl = prevEl;
      this.musicEl = null;
    } else if (this.musicEl) {
      this.quietAudioEl(this.musicEl);
      this.musicEl = null;
    }

    // Also clean up stray Web Audio oscillators on major track changes
    this.stopAllScheduledNodes();

    // No matched file for this channel -> smoothly fade out old track to clean silence
    if (!nextPublicUrl) {
      this.pendingMusicPlay = false;
      this.currentMusicUrl = null;
      if (this.fadingOutEl) {
        let step = 0;
        const steps = 16;
        this.fadeTimer = window.setInterval(() => {
          if (seq !== this.transitionSeq || !this.fadingOutEl) {
            this.clearFade();
            return;
          }
          step++;
          const t = Math.min(1, step / steps);
          this.fadingOutEl.volume = Math.max(0, prevStartVol * (1 - t));
          if (step >= steps) {
            this.clearFade();
            this.quietAudioEl(this.fadingOutEl);
            this.fadingOutEl = null;
          }
        }, 30);
      }
      return;
    }

    // Grab the preloaded HTMLAudioElement for instant 0ms playback (or create fresh if same element is fading out)
    const directUrl = toRuntimeFetchUrl(nextPublicUrl);
    const preferredSrc = this.musicBlobUrls.get(nextPublicUrl) ?? directUrl;
    let nextEl = this.preloadedMusicEls.get(nextPublicUrl) ?? null;
    if (!nextEl || nextEl === this.fadingOutEl) {
      nextEl = new Audio();
      nextEl.loop = true;
      nextEl.preload = 'auto';
      nextEl.src = preferredSrc;
      if (!this.preloadedMusicEls.has(nextPublicUrl)) {
        this.preloadedMusicEls.set(nextPublicUrl, nextEl);
      }
    } else if (this.musicBlobUrls.has(nextPublicUrl) && nextEl.src !== preferredSrc) {
      nextEl.src = preferredSrc;
      nextEl.load();
    }
    nextEl.loop = true;
    nextEl.setAttribute('data-track', channel ?? 'none');
    try {
      nextEl.currentTime = 0;
    } catch {
      // Ignore if metadata hasn't finished loading yet
    }
    nextEl.volume = 0;

    this.musicEl = nextEl;
    this.currentMusicUrl = nextPublicUrl;
    this.tryPlayMusicElement(nextEl, nextPublicUrl);

    // Begin the 540ms equal-power crossfade the instant nextEl has audio frames ready
    // so the outgoing track never fades to silence while the incoming track is still buffering.
    let crossfadeStarted = false;
    const beginCrossfade = () => {
      if (crossfadeStarted || seq !== this.transitionSeq) return;
      crossfadeStarted = true;
      let step = 0;
      const steps = 18;
      this.fadeTimer = window.setInterval(() => {
        if (seq !== this.transitionSeq) {
          this.clearFade();
          return;
        }
        step++;
        const t = Math.min(1, step / steps);
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        const fadeOut = Math.cos(t * Math.PI * 0.5);

        if (this.musicEl === nextEl) {
          nextEl.volume = this.targetMusicVolume() * fadeIn;
        }
        if (this.fadingOutEl) {
          this.fadingOutEl.volume = this.muted ? 0 : Math.max(0, prevStartVol * fadeOut);
        }

        if (step >= steps) {
          this.clearFade();
          if (this.musicEl === nextEl) {
            nextEl.volume = this.targetMusicVolume();
          }
          if (this.fadingOutEl) {
            this.quietAudioEl(this.fadingOutEl);
            this.fadingOutEl = null;
          }
        }
      }, 30);
    };

    if (nextEl.readyState >= 2 || !this.fadingOutEl) {
      beginCrossfade();
    } else {
      const onReady = () => {
        nextEl.removeEventListener('playing', onReady);
        nextEl.removeEventListener('canplay', onReady);
        beginCrossfade();
      };
      nextEl.addEventListener('playing', onReady, { once: true });
      nextEl.addEventListener('canplay', onReady, { once: true });
      window.setTimeout(() => {
        nextEl.removeEventListener('playing', onReady);
        nextEl.removeEventListener('canplay', onReady);
        beginCrossfade();
      }, 1400);
    }
  }

  private armGestureResume(): void {
    if (typeof window === 'undefined') return;
    const resume = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', resume, { once: true });
    window.addEventListener('keydown', resume, { once: true });
  }

  private tryPlayMusicElement(el: HTMLAudioElement, publicUrl?: string): void {
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err: unknown) => {
        if (this.musicEl !== el) return;
        const name = (err as { name?: string } | null)?.name ?? '';
        // Ignore AbortError from a newer transition pausing this element
        if (name === 'AbortError') return;

        // If blob: URL failed to decode, fall back once to direct asset URL
        if (publicUrl && el.src.startsWith('blob:')) {
          const direct = toRuntimeFetchUrl(publicUrl);
          if (direct) {
            this.musicBlobUrls.delete(publicUrl);
            el.src = direct;
            el.load();
            const retry = el.play();
            if (retry && typeof retry.catch === 'function') {
              retry.catch((err2: unknown) => {
                if (this.musicEl !== el) return;
                const n2 = (err2 as { name?: string } | null)?.name ?? '';
                if (n2 === 'NotAllowedError') {
                  this.pendingMusicPlay = true;
                  this.armGestureResume();
                } else {
                  this.tryFallbackPlayableCombatTrack(el, publicUrl, n2);
                }
              });
            }
            return;
          }
        }

        if (name === 'NotAllowedError') {
          this.pendingMusicPlay = true;
          this.armGestureResume();
          return;
        }

        if (publicUrl) {
          this.tryFallbackPlayableCombatTrack(el, publicUrl, name);
        }
      });
    }
  }

  /**
   * If the user's browser (e.g. Safari/WebKit) cannot natively decode .ogg Vorbis files,
   * automatically fall back to a playable MP3 combat track without modifying any audio files.
   */
  private tryFallbackPlayableCombatTrack(el: HTMLAudioElement, failedPublicUrl: string, errName: string): void {
    if (this.musicEl !== el) return;
    console.warn(`[AudioManager] Track failed to play (${errName || 'error'}): ${failedPublicUrl}`);
    if (!failedPublicUrl.toLowerCase().endsWith('.ogg')) return;

    const fallbackUrl =
      this.routing.music['music:boss']?.find((u) => !u.toLowerCase().endsWith('.ogg')) ??
      this.routing.music['music:combat']?.find((u) => !u.toLowerCase().endsWith('.ogg')) ??
      null;
    if (!fallbackUrl || fallbackUrl === failedPublicUrl) return;

    const direct = this.musicBlobUrls.get(fallbackUrl) ?? toRuntimeFetchUrl(fallbackUrl);
    el.src = direct;
    el.load();
    el.volume = this.targetMusicVolume();
    this.currentMusicUrl = fallbackUrl;
    const retry = el.play();
    if (retry && typeof retry.catch === 'function') {
      retry.catch(() => {
        this.pendingMusicPlay = true;
        this.armGestureResume();
      });
    }
  }

  public getMusicState(): MusicState {
    const playing = Boolean(this.musicEl && !this.musicEl.paused && this.currentMusicUrl);
    return {
      track: this.musicTrack,
      channel: this.activeChannel,
      playing,
      src: this.currentMusicUrl,
    };
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  /**
   * Ambient loops ONLY play if a real ambient audio file was discovered under public/assets/audio/.
   * Never plays weird procedural white-noise/crackle background loops.
   */
  public startAmbient(kind: 'fire' | 'none'): void {
    this.stopAmbientElement();
    if (kind === 'fire' && this.routing.ambientFire.length > 0) {
      if (!this.ambientEl) {
        this.ambientEl = new Audio();
        this.ambientEl.loop = true;
        this.ambientEl.preload = 'auto';
      }
      this.ambientEl.src = toRuntimeFetchUrl(this.routing.ambientFire[0]);
      this.ambientEl.volume = this.targetAmbientElVolume();
      const p = this.ambientEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // ignore autoplay block silently
        });
      }
    }
  }

  private stopAmbientElement(): void {
    if (this.ambientEl) {
      this.ambientEl.pause();
      this.ambientEl.currentTime = 0;
      this.ambientEl.removeAttribute('src');
      this.ambientEl.load();
    }
  }

  private trackNode<T extends AudioScheduledSourceNode>(node: T): T {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
    return node;
  }

  private pitchFactor(id: SfxId, explicit?: boolean): number {
    const jitter = explicit ?? PITCH_VARIATION_SFX.has(id);
    if (!jitter) return 1;
    // +/- 8% pitch variation (0.92 .. 1.08)
    return 0.92 + Math.random() * 0.16;
  }

  public play(id: SfxId, opts?: { volume?: number; pitchJitter?: boolean }): void {
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(id) ?? 0;
    if (nowMs - prev < 55) return;
    this.lastPlayed.set(id, nowMs);

    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const vol = opts?.volume ?? 1;
    const pitch = this.pitchFactor(id, opts?.pitchJitter);

    // 1. Try discovered SFX audio file(s) first
    const urls = this.routing.sfx[id];
    if (urls && urls.length > 0) {
      const idx = (this.sfxRoundRobin.get(id) ?? 0) % urls.length;
      this.sfxRoundRobin.set(id, idx + 1);
      const url = urls[idx];
      const buf = this.decodedBuffers.get(url);
      if (buf) {
        const src = this.trackNode(this.ctx.createBufferSource());
        src.buffer = buf;
        src.playbackRate.value = pitch;
        const g = this.ctx.createGain();
        g.gain.value = Math.max(0, Math.min(1.5, vol));
        src.connect(g);
        g.connect(this.sfxGain);
        src.start();
        return;
      }
      void this.ensureBufferLoaded(url);
    }

    // 2. Short one-shot procedural SFX fallback for UI/combat impacts only
    const t = this.ctx.currentTime;
    switch (id) {
      case 'blip':
        this.playTone(t, 880 * pitch, 880 * pitch, 0.05, 'square', 0.07 * vol);
        break;
      case 'confirm':
        this.playTone(t, 660, 660, 0.06, 'square', 0.08 * vol);
        this.playTone(t + 0.06, 990, 990, 0.09, 'square', 0.08 * vol);
        break;
      case 'dice': {
        for (let i = 0; i < 6; i++) {
          this.playNoiseTick(t + i * 0.058, 0.03, (950 + i * 160) * pitch, 0.14 * vol, this.sfxGain);
        }
        break;
      }
      case 'sword':
        this.playNoiseTick(t, 0.08, 1200 * pitch, 0.2 * vol, this.sfxGain);
        this.playTone(t, 120 * pitch, 65 * pitch, 0.11, 'square', 0.16 * vol);
        break;
      case 'miss':
        this.playNoiseTick(t, 0.12, 600 * pitch, 0.12 * vol, this.sfxGain);
        break;
      case 'spell': {
        const notes = [440, 554, 659, 880];
        notes.forEach((f, i) =>
          this.playTone(t + i * 0.045, f * pitch, f * 1.03 * pitch, 0.1, 'triangle', 0.12 * vol),
        );
        break;
      }
      case 'nat20': {
        this.playTone(t, 110, 85, 0.25, 'sine', 0.25 * vol);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.playTone(t + i * 0.03, f, f, 0.35, 'triangle', 0.14 * vol);
        });
        break;
      }
      case 'nat1':
        this.playTone(t, 320, 150, 0.22, 'square', 0.14 * vol);
        this.playTone(t + 0.16, 130, 80, 0.2, 'sawtooth', 0.14 * vol);
        break;
      case 'heal':
        this.playTone(t, 523, 880, 0.28, 'sine', 0.14 * vol);
        this.playTone(t + 0.06, 659, 1046, 0.25, 'triangle', 0.1 * vol);
        break;
      case 'shatter': {
        for (let i = 0; i < 5; i++) {
          this.playNoiseTick(t + i * 0.035, 0.045, (3200 - i * 480) * pitch, 0.18 * vol, this.sfxGain);
        }
        break;
      }
      case 'boss':
        this.playTone(t, 140 * pitch, 55 * pitch, 0.42, 'sawtooth', 0.22 * vol);
        this.playNoiseTick(t, 0.25, 420 * pitch, 0.22 * vol, this.sfxGain);
        break;
      case 'equip':
        this.playNoiseTick(t, 0.06, 1400 * pitch, 0.14 * vol, this.sfxGain);
        this.playTone(t + 0.02, 420, 560, 0.09, 'triangle', 0.09 * vol);
        break;
      case 'loot':
        this.playTone(t, 987.77, 1318.5, 0.08, 'triangle', 0.11 * vol);
        this.playTone(t + 0.07, 1318.5, 1760, 0.14, 'triangle', 0.12 * vol);
        break;
      case 'event':
      case 'npc':
      case 'campfire':
        // No procedural synth music/chimes for screen ambience cues; only play if a real file is present
        break;
    }
  }

  private playTone(
    start: number,
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.trackNode(this.ctx.createOscillator());
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    }
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peakGain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playNoiseTick(
    start: number,
    dur: number,
    freq: number,
    peakGain: number,
    dest: AudioNode,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.trackNode(this.ctx.createBufferSource());
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}
