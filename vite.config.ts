import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { voiceIndex, AUDIO_MIME } from './server/audioIndex';

const AUDIO_DIR = path.resolve('assets/audio');

/**
 * Serves assets/audio at /audio in dev and copies it into dist/audio on build,
 * plus /audio/voice-index.json listing optional voice lines (assets/audio/voice/<fighterId>/*).
 */
function audioAssets(): Plugin {
  return {
    name: 'moertal-audio',
    configureServer(server) {
      server.middlewares.use('/audio', (req, res, next) => {
        const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
        if (url === '/voice-index.json') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(voiceIndex(AUDIO_DIR)));
          return;
        }
        const file = path.join(AUDIO_DIR, url);
        if (!file.startsWith(AUDIO_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
        res.setHeader('Content-Type', AUDIO_MIME[path.extname(file)] ?? 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      const out = path.resolve('dist/audio');
      fs.cpSync(AUDIO_DIR, out, { recursive: true });
      fs.writeFileSync(path.join(out, 'voice-index.json'), JSON.stringify(voiceIndex(AUDIO_DIR)));
    },
  };
}

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [audioAssets()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true }, '/api': { target: 'http://localhost:8787' } },
  },
});
