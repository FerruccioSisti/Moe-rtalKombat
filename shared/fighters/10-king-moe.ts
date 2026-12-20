import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 10: gold crown Moe. Big hammer slam, slow.
export default defineFighter({
  id: 'king',
  name: 'King Moe',
  title: 'Long Live Moe',
  bio: 'Rules a kingdom of one. Brings a hammer to every argument.',
  stats: { ...baseStats, health: 1.1, walkSpeed: 3.4, jumpPower: 15.5, power: 1.15, attackSpeed: 1.15 },
  special: {
    kind: 'slam', name: 'Royal Decree', description: 'Huge hammer slam that sends a shockwave along the ground. Jump it!',
    damage: 130, cooldown: 120, startup: 24, speed: 9, color: 0xffc040,
  },
  moetality: { name: 'Royal Flattening', kind: 'squash', color: 0xffc040, line: 'Hammered flat. Long live the king.' },
  taunt: { style: 'bow', line: 'Kneel.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/hammer_slam' },
  art: {
    portrait: topPortrait(9),
    head: tileHead(topTile(9), 12, 0, 92, 90),
    body: {
      skin: 0xb27c5c, top: 0x3a2a1a, pants: 0x2a1e14, accent: 0xc9a24a, gloves: 0x5a4020, boots: 0x22180f,
      armor: 0xc9a24a, cape: 0x5a1a1a, sleeves: 'short', build: 1.2, extras: ['shoulderpads', 'cape', 'hammer'],
    },
  },
});
