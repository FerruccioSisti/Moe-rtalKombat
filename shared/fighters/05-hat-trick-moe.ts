import { defineFighter, baseStats, topPortrait, topTile } from './types';

// Slot 5: straw hat Moe. Spinning hat throw.
export default defineFighter({
  id: 'hattrick',
  name: 'Hat Trick Moe',
  title: 'Brim Reaper',
  bio: 'His hat is sharper than his jokes. Which is saying something.',
  stats: { ...baseStats },
  special: {
    kind: 'projectile', name: 'Brim Reaper', description: 'Spinning hat throw that comes back like a boomerang.',
    damage: 75, cooldown: 80, startup: 12, shape: 'hat', speed: 11, boomerang: true, hits: 2, color: 0xd8c08a,
  },
  moetality: { name: "Hat's All, Folks", kind: 'split', color: 0xe8d090, line: 'One clean hat pass. Two Moes.' },
  taunt: { style: 'bow', line: 'Hats off to me.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/hat_spin' },
  art: {
    portrait: topPortrait(4),
    head: { src: 'select', x: topTile(4).x, y: 612, w: 114, h: 90 },
    body: {
      skin: 0xc08a68, top: 0xd6d0c4, pants: 0x2a2a30, accent: 0x3b5fa8, gloves: 0x6a5a48, boots: 0x2a2420,
      sleeves: 'short', build: 1, headScale: 1.15, extras: ['sash'],
    },
  },
});
