/// <reference types="vite/client" />

declare module 'virtual:audio-manifest' {
  export interface DiscoveredAudioFile {
    url: string;
    relPath: string;
    filename: string;
    stem: string;
    ext: string;
    folders: string[];
  }
  export const DISCOVERED_AUDIO_FILES: DiscoveredAudioFile[];
}
