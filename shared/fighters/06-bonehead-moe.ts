import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 6: skull mask Moe. Slow, heavy, armored.
export default defineFighter({
  id: 'bonehead',
  name: 'Bonehead Moe',
  title: 'Big Boned',
  bio: 'Not fat. Big boned. Very, very big boned.',
  stats: {
    ...baseStats, health: 1.2, walkSpeed: 3.2, jumpPower: 15, power: 1.2, defense: 1.15,
    attackSpeed: 1.2, comboLength: 2, armor: true,
  },
  special: {
    kind: 'charge', name: 'Bone Bulldozer', description: 'Armored shoulder charge that plows through attacks.',
    damage: 120, cooldown: 110, startup: 14, speedX: 9, duration: 26, armor: true, color: 0xe8dcc0,
  },
  moetality: { name: 'Bone Appetit', kind: 'squash', color: 0xd8cfb8, line: 'Sat on. Flattened. Served.' },
  taunt: { style: 'laugh', line: 'Heh heh heh.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/heavy_stomp' },
  art: {
    portrait: topPortrait(5),
    head: tileHead(topTile(5), 14, 0, 88, 90),
    body: {
      skin: 0xa87a5c, top: 0x1c1a1a, pants: 0x232020, accent: 0xd8cfb8, gloves: 0x2a2624, boots: 0x161414,
      armor: 0x6a5a40, sleeves: 'none', build: 1.3, height: 1.05, extras: ['shoulderpads', 'skullbelt', 'chains'],
    },
  },
});
