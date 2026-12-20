import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 8: purple ninja Moe. Fast, low damage, long combos.
export default defineFighter({
  id: 'combo',
  name: 'Combo Moe',
  title: 'Hundred Hands',
  bio: 'Hits you 47 times for the damage of 6. Statistically still wins.',
  stats: { ...baseStats, health: 0.9, walkSpeed: 5.2, jumpPower: 18, power: 0.75, attackSpeed: 0.8, comboLength: 6 },
  special: {
    kind: 'flurry', name: 'Hundred Hand Moe', description: 'Rapid six-hit rush that pushes forward.',
    damage: 96, cooldown: 80, startup: 6, color: 0xb070ff,
  },
  moetality: { name: 'Infinite Combo', kind: 'explode', color: 0xb070ff, line: '9,999 hits. The last one popped him.' },
  taunt: { style: 'point', line: 'Count with me.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/quick_slashes' },
  art: {
    portrait: topPortrait(7),
    head: tileHead(topTile(7), 14, 0, 86, 88),
    body: {
      skin: 0xb07c5e, top: 0x4a2470, pants: 0x241632, accent: 0x9a5ae0, gloves: 0x2a1a3a, boots: 0x1a1024,
      sleeves: 'long', build: 0.92, extras: ['sash', 'bracers'],
    },
  },
});
