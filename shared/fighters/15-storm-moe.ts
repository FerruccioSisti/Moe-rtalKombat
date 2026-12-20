import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 15: blue lightning eyes Moe. Lightning dive.
export default defineFighter({
  id: 'storm',
  name: 'Storm Moe',
  title: 'High Voltage',
  bio: 'His eyes crackle. So does his knee. He dives anyway.',
  stats: { ...baseStats, walkSpeed: 4.4, jumpPower: 17.5 },
  special: {
    kind: 'dive', name: 'Thunder Dive', description: 'Hops up and dives down at an angle in a bolt of lightning.',
    damage: 95, cooldown: 85, startup: 4, color: 0x4aa8ff,
  },
  moetality: { name: 'Thunderstruck', kind: 'zap', color: 0x4aa8ff, line: 'Struck by lightning. Twice. On purpose.' },
  taunt: { style: 'flex', line: 'Shocking, right?' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/lightning_dive' },
  art: {
    portrait: bottomPortrait(3),
    head: tileHead(bottomTile(3), 8, 0, 98, 94),
    body: {
      skin: 0xb88062, top: 0x1d2230, pants: 0x181c28, accent: 0x4aa8ff, gloves: 0x252a38, boots: 0x14161e,
      sleeves: 'long', build: 1, extras: ['sash', 'bracers'], aura: 0x4aa8ff,
    },
  },
});
