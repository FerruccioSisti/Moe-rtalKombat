import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 19: long hair Moe. Flying kick.
export default defineFighter({
  id: 'flying',
  name: 'Flying Moe',
  title: 'Hair Flip',
  bio: 'His hair flows in slow motion. So does he, until the flying kick.',
  stats: { ...baseStats, walkSpeed: 4.4, jumpPower: 18 },
  special: {
    kind: 'charge', name: 'Flying Moe Kick', description: 'Long-range flying kick.',
    damage: 95, cooldown: 85, startup: 8, speedX: 13, duration: 22, air: true, color: 0xffc080,
  },
  moetality: { name: 'One-Way Ticket', kind: 'moon', color: 0xffc080, line: 'Kicked into low orbit.' },
  taunt: { style: 'shrug', line: '*hair flip*' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/flying_kick' },
  art: {
    portrait: bottomPortrait(7),
    head: tileHead(bottomTile(7), 12, 0, 92, 94),
    body: {
      skin: 0xb88062, top: 0x4a3020, pants: 0x6a5a44, accent: 0x2a1a10, gloves: 0x4a3020, boots: 0x2a1c12,
      sleeves: 'none', build: 1, extras: ['bracers', 'sash'],
    },
  },
});
