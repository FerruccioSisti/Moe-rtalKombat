import fs from 'node:fs';
import path from 'node:path';

export const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.json': 'application/json',
};

/** { fighterId: [file, ...] } for every assets/audio/voice/<fighterId>/ folder that has audio files. */
export function voiceIndex(audioDir: string): Record<string, string[]> {
  const dir = path.join(audioDir, 'voice');
  const out: Record<string, string[]> = {};
  if (!fs.existsSync(dir)) return out;
  for (const id of fs.readdirSync(dir)) {
    const sub = path.join(dir, id);
    if (!fs.statSync(sub).isDirectory()) continue;
    const files = fs.readdirSync(sub).filter((f) => /\.(mp3|ogg|wav|m4a)$/i.test(f));
    if (files.length) out[id] = files;
  }
  return out;
}
