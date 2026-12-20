import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 4: hooded Moe. Quick teleport behind the opponent.
export default defineFighter({
  id: 'hoodie',
  name: 'Hoodie Moe',
  title: 'Now You See Him',
  bio: 'You never see him coming. Mostly because of the hood.',
  stats: { ...baseStats, walkSpeed: 4.5 },
  special: {
    kind: 'teleport', name: 'Hood Hop', description: 'Vanishes and reappears behind the opponent with a kick.',
    damage: 80, cooldown: 100, startup: 10, color: 0x9a7a55,
  },
  moetality: { name: 'Hood Riddance', kind: 'explode', color: 0xc09060, line: 'Popped like a balloon full of hoodies.' },
  taunt: { style: 'bow', line: 'Boo.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/teleport' },
  art: {
    portrait: topPortrait(3),
    head: tileHead(topTile(3), 12, 0, 92, 88),
    body: {
      skin: 0xb27a58, top: 0x4a3424, pants: 0x2c2018, accent: 0x9a7a55, gloves: 0x3a2a1e, boots: 0x221810,
      sleeves: 'long', build: 1, extras: ['robe'],
    },
  },
});
