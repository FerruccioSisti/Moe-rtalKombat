import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 13: bald sunglasses Moe. Grapples and ground pound.
export default defineFighter({
  id: 'bald',
  name: 'Bald Moe',
  title: 'Shiny Slammer',
  bio: 'Hugs are free. The ground pound afterwards is not.',
  stats: { ...baseStats, health: 1.1, walkSpeed: 3.6, power: 1.1, attackSpeed: 1.1 },
  special: {
    kind: 'grab', name: 'Bald Slam',
    description: 'Command grab: lifts the opponent and pounds them into the ground. Unblockable, short range.',
    damage: 140, cooldown: 90, startup: 6, color: 0xffeeaa,
  },
  moetality: { name: 'Bald Slam Jam', kind: 'squash', color: 0xffeeaa, line: 'Pounded into the floor like a tent peg.' },
  taunt: { style: 'flex', line: 'Free hugs.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/ground_pound' },
  art: {
    portrait: bottomPortrait(1),
    head: tileHead(bottomTile(1), 14, 0, 88, 94),
    body: {
      skin: 0xb88062, top: 0x5a2b20, pants: 0x2a1c18, accent: 0xa8742e, gloves: 0x3a2418, boots: 0x1e1410,
      sleeves: 'none', build: 1.25, extras: ['robe', 'bracers'],
    },
  },
});
