import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 11: winged helmet Moe. Dash attack.
export default defineFighter({
  id: 'wing',
  name: 'Wing Moe',
  title: 'Fast Lane',
  bio: 'The helmet has wings, so he assumes he does too.',
  stats: { ...baseStats, walkSpeed: 4.8, jumpPower: 18 },
  special: {
    kind: 'charge', name: 'Wing Dash', description: 'Lightning-quick dash punch across the screen.',
    damage: 85, cooldown: 80, startup: 6, speedX: 16, duration: 18, color: 0xffd060,
  },
  moetality: { name: 'Frequent Flyer', kind: 'moon', color: 0xffd060, line: 'Dashed so hard he reached the moon.' },
  taunt: { style: 'flex', line: 'Too fast for you.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/dash' },
  art: {
    portrait: topPortrait(10),
    head: tileHead(topTile(10), 10, 0, 96, 90),
    body: {
      skin: 0xb27c5c, top: 0x1d2333, pants: 0x1a1d28, accent: 0xb0812f, gloves: 0x6a5020, boots: 0x2a2014,
      armor: 0xb0812f, sleeves: 'short', build: 1, extras: ['shoulderpads', 'wings', 'bracers'],
    },
  },
});
