import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 14: red headband Moe. Fireball.
export default defineFighter({
  id: 'fireball',
  name: 'Fireball Moe',
  title: 'Hot Headband',
  bio: 'The headband stops the sweat. Nothing stops the fireballs.',
  stats: { ...baseStats, walkSpeed: 4.4 },
  special: {
    kind: 'projectile', name: 'Fire Moe-ball', description: 'A good old fireball.',
    damage: 80, cooldown: 70, startup: 13, shape: 'fireball', speed: 9.5, color: 0xff6a20,
  },
  moetality: { name: 'Well Done', kind: 'burn', color: 0xff6a20, line: "Cooked to a crisp. Chef's kiss." },
  taunt: { style: 'flex', line: 'Feel the heat!' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/fireball' },
  art: {
    portrait: bottomPortrait(2),
    head: tileHead(bottomTile(2), 12, 0, 90, 94),
    body: {
      skin: 0xc08a68, top: 0xc08a68, pants: 0x1e1a1a, accent: 0xa82525, gloves: 0x6a1a1a, boots: 0x1a1414,
      sleeves: 'none', build: 1, extras: ['sash', 'bracers'],
    },
  },
});
