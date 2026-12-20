// Starts the game server: `npm start` (production) or via `npm run dev`.
import fs from 'node:fs';
import path from 'node:path';
import { createGameServer } from './index';

const dist = path.resolve('dist');
const hasBuild = fs.existsSync(path.join(dist, 'index.html'));
const port = Number(process.env.PORT) || 8787;

void createGameServer({
  port,
  dataDir: path.resolve(process.env.DATA_DIR || 'data'),
  staticDir: hasBuild && process.env.NODE_ENV !== 'development' ? dist : null,
}).then((s) => {
  console.log(`MOERTAL KOMBAT server listening on http://localhost:${s.port}`);
  if (!hasBuild || process.env.NODE_ENV === 'development') console.log('(API + WebSocket only. In dev, open http://localhost:5173)');
});
