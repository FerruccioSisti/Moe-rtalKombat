import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 3: blue-mask ninja Moe. Ice blast that freezes briefly.
export default defineFighter({
  id: 'frosty',
  name: 'Frosty Moe',
  title: 'Brain Freeze',
  bio: 'Stays cool under pressure. Makes everyone else cool too. Forcibly.',
  stats: { ...baseStats },
  special: {
    kind: 'projectile', name: 'Brain Freeze', description: 'Ice blast that freezes the opponent briefly.',
    damage: 60, cooldown: 120, startup: 14, shape: 'ice', speed: 10, effect: 'freeze', color: 0x66c8ff,
  },
  moetality: { name: 'Moe-sicle', kind: 'shatter', color: 0x88ddff, line: 'Frozen solid, then shattered into tiny Moes.' },
  taunt: { style: 'shrug', line: 'Chill.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/ice_blast' },
  art: {
    portrait: topPortrait(2),
    head: tileHead(topTile(2), 16, 0, 84, 88),
    body: {
      skin: 0xbb8466, top: 0x1b1f2a, pants: 0x181b24, accent: 0x2a62d8, gloves: 0x22252e, boots: 0x14161c,
      sleeves: 'long', build: 1, extras: ['sash', 'bracers'], aura: 0x66c8ff,
    },
  },
});
