import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const AUDIO_EXTS = new Set(['.wav', '.mp3', '.ogg', '.m4a', '.flac']);
const VIRTUAL_AUDIO_ID = 'virtual:audio-manifest';
const RESOLVED_VIRTUAL_AUDIO_ID = '\0' + VIRTUAL_AUDIO_ID;

interface RawAudioEntry {
  /** Canonical Vite public URL: always starts with `/assets/audio/...` (never `/public/assets/audio/...`). */
  url: string;
  relPath: string;
  filename: string;
  stem: string;
  ext: string;
  folders: string[];
}

function scanAudioDir(rootDir: string): RawAudioEntry[] {
  const entries: RawAudioEntry[] = [];
  if (!fs.existsSync(rootDir)) return entries;

  const walk = (dir: string, relParts: string[]) => {
    let dirItems: fs.Dirent[];
    try {
      dirItems = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    dirItems.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of dirItems) {
      if (item.name.startsWith('.')) continue;
      const fullPath = path.join(dir, item.name);
      if (item.isDirectory()) {
        walk(fullPath, [...relParts, item.name]);
      } else if (item.isFile()) {
        const ext = path.extname(item.name).toLowerCase();
        if (!AUDIO_EXTS.has(ext)) continue;
        const stem = path.basename(item.name, path.extname(item.name));
        const relPath = [...relParts, item.name].join('/');
        const encodedParts = ['assets', 'audio', ...relParts, item.name].map((seg) =>
          encodeURIComponent(seg),
        );
        entries.push({
          url: '/' + encodedParts.join('/'),
          relPath,
          filename: item.name,
          stem,
          ext,
          folders: [...relParts],
        });
      }
    }
  };

  walk(rootDir, []);
  return entries;
}

function audioManifestPlugin(): Plugin {
  const audioRoot = path.resolve(process.cwd(), 'public/assets/audio');
  return {
    name: 'nat1-recursive-audio-manifest',
    resolveId(id) {
      if (id === VIRTUAL_AUDIO_ID) return RESOLVED_VIRTUAL_AUDIO_ID;
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_AUDIO_ID) return null;
      const discovered = scanAudioDir(audioRoot);
      return `export const DISCOVERED_AUDIO_FILES = ${JSON.stringify(discovered, null, 2)};\n`;
    },
    configureServer(server) {
      if (fs.existsSync(audioRoot)) {
        server.watcher.add(audioRoot);
      }
      const invalidate = (filePath: string) => {
        if (!filePath.startsWith(audioRoot)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_AUDIO_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
      };
      server.watcher.on('add', invalidate);
      server.watcher.on('unlink', invalidate);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [audioManifestPlugin()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
