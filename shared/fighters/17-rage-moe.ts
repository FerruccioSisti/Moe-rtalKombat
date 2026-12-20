import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 17: war paint Moe. Rage mode that boosts damage at low health.
export default defineFighter({
  id: 'rage',
  name: 'Rage Moe',
  title: 'Rage Quit',
  bio: 'Lost a game of Uno in 2019. Still angry. Gets stronger the more he loses.',
  stats: { ...baseStats, health: 1.05, power: 1.05 },
  special: {
    kind: 'rage', name: 'Rage Mode', description: 'War cry: +30% damage for 6s, +70% when below 30% health.',
    damage: 0, cooldown: 600, startup: 10, buffMult: 1.3, lowHpMult: 1.7, buffFrames: 360, color: 0xff2020,
  },
  moetality: { name: 'Rage Quit', kind: 'explode', color: 0xff2020, line: 'Got so mad the other guy exploded.' },
  taunt: { style: 'laugh', line: 'RAAAAH!' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/rage_mode' },
  art: {
    portrait: bottomPortrait(5),
    head: tileHead(bottomTile(5), 12, 0, 90, 94),
    body: {
      skin: 0xb07a5c, top: 0x1b1b1b, pants: 0x3d4030, accent: 0xa02020, gloves: 0x2a2a2a, boots: 0x1a1a14,
      sleeves: 'none', build: 1.1, extras: ['warpaint', 'bracers'],
    },
  },
});
