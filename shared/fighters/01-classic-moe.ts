import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 1 (top row). Default P1 pick.
export default defineFighter({
  id: 'classic',
  name: 'Classic Moe',
  title: 'The Original',
  bio: 'Curly hair, red cape, zero weaknesses (he says). The all-rounder.',
  stats: { ...baseStats },
  special: {
    kind: 'uppercut', name: 'Cape Comet', description: 'Rising uppercut, invincible on startup. Launches.',
    damage: 110, cooldown: 70, startup: 4, color: 0xff5533,
  },
  moetality: { name: 'Cape-ital Punishment', kind: 'moon', color: 0xff4422, line: 'Uppercut straight into the moon.' },
  taunt: { style: 'flex', line: 'Accept no imitations.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/energy_punch' },
  art: {
    portrait: topPortrait(0),
    head: tileHead(topTile(0), 14, 0, 84, 90),
    body: {
      skin: 0xc98e6b, top: 0x3b2a26, pants: 0x2b211f, accent: 0xb8893a, gloves: 0x3a2618, boots: 0x2a1a12,
      cape: 0x9a1c1c, armor: 0x5c4a40, sleeves: 'short', build: 1.05, extras: ['cape', 'shoulderpads', 'bracers'],
    },
  },
});
