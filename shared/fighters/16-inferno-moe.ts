import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 16: gold-mask hooded Moe. Fire burst around himself.
export default defineFighter({
  id: 'inferno',
  name: 'Inferno Moe',
  title: 'Personal Space',
  bio: 'Has strong opinions about personal space. Expresses them with fire.',
  stats: { ...baseStats, walkSpeed: 4.0, defense: 1.05 },
  special: {
    kind: 'burst', name: 'Moe-ltdown', description: 'Explodes in a ring of fire around himself. Great when cornered.',
    damage: 100, cooldown: 110, startup: 12, color: 0xff8020,
  },
  moetality: { name: 'Moe-lten Core', kind: 'burn', color: 0xff8020, line: 'Reduced to a charcoal briquette.' },
  taunt: { style: 'bow', line: 'Step back.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/fire_burst' },
  art: {
    portrait: bottomPortrait(4),
    head: tileHead(bottomTile(4), 10, 0, 94, 94),
    body: {
      skin: 0xa87458, top: 0x1b2235, pants: 0x161b28, accent: 0xc8962e, gloves: 0x2a2a30, boots: 0x121418,
      sleeves: 'long', build: 1, extras: ['robe', 'sash'], aura: 0xff8020,
    },
  },
});
