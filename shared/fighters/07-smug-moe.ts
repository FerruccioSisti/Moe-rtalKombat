import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 7: tan hood + sunglasses Moe. Smug counter stance.
export default defineFighter({
  id: 'smug',
  name: 'Smug Moe',
  title: 'Too Cool',
  bio: 'Wears sunglasses at night. Wears sunglasses inside a hood. Counters everything.',
  stats: { ...baseStats, walkSpeed: 3.9 },
  special: {
    kind: 'counter', name: 'Smug Mode', description: 'Counter stance. Hit him during it and get punished; projectiles bounce off.',
    damage: 130, cooldown: 60, duration: 42, color: 0xffd27a,
  },
  moetality: { name: 'Too Cool For You', kind: 'tiny', color: 0xffd27a, line: 'Opponent shrinks under the sheer smugness.' },
  taunt: { style: 'glasses', line: 'Is that it?' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/counter_ding' },
  art: {
    portrait: topPortrait(6),
    head: tileHead(topTile(6), 14, 0, 88, 88),
    body: {
      skin: 0xb98262, top: 0x8a6a3e, pants: 0x2e2620, accent: 0xc9a46a, gloves: 0x4a3a28, boots: 0x231c16,
      sleeves: 'long', build: 1, extras: ['robe'],
    },
  },
});
