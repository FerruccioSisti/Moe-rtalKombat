import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 9: red visor cyborg Moe. Eye laser projectile.
export default defineFighter({
  id: 'cyber',
  name: 'Cyber Moe',
  title: 'Moe 2.0',
  bio: 'Upgraded with lasers. Downgraded on personality. Still buffering.',
  stats: { ...baseStats, walkSpeed: 3.9, defense: 1.05 },
  special: {
    kind: 'projectile', name: 'Eye-Moe Laser', description: 'Very fast eye laser beam.',
    damage: 70, cooldown: 75, startup: 10, shape: 'laser', speed: 24, color: 0xff3030,
  },
  moetality: { name: 'Laser Eye Surgery', kind: 'zap', color: 0xff3030, line: 'Lasered down to a smoking pile.' },
  taunt: { style: 'shrug', line: 'Beep boop. You lose.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/eye_laser' },
  art: {
    portrait: topPortrait(8),
    head: tileHead(topTile(8), 12, 0, 92, 88),
    body: {
      skin: 0xb07c5e, top: 0x3c4048, pants: 0x2a2c32, accent: 0xd0302a, gloves: 0x50545c, boots: 0x22242a,
      armor: 0x6a707a, sleeves: 'long', pattern: 'circuit', build: 1.05, extras: ['shoulderpads'],
    },
  },
});
