import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 12 (bottom row): sunglasses Moe. Show-off movie star, split punch. Default P2 pick.
export default defineFighter({
  id: 'moviestar',
  name: 'Movie Star Moe',
  title: 'Does His Own Stunts',
  bio: 'Famous for one movie nobody saw. Signature move: the box office split.',
  stats: { ...baseStats, walkSpeed: 4.3 },
  special: {
    kind: 'lowblow', name: 'Box Office Split',
    description: 'Drops into the splits and punches low. Slow, but unblockable and stuns for ages.',
    damage: 90, cooldown: 110, startup: 16, color: 0xffe080,
  },
  moetality: { name: "Director's Cut", kind: 'credits', color: 0xffe080, line: 'Paparazzi, explosions, roll credits.' },
  taunt: { style: 'glasses', line: 'No autographs.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/split_punch' },
  art: {
    portrait: bottomPortrait(0),
    head: tileHead(bottomTile(0), 12, 0, 90, 94),
    body: {
      skin: 0xc28c6a, top: 0x8a1d1d, pants: 0x2b3a55, accent: 0x1a1a1a, gloves: 0xc28c6a, boots: 0x1a1414,
      sleeves: 'long', build: 1, extras: ['jacket', 'collar'],
    },
  },
});
