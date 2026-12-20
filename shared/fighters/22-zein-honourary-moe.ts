import { defineFighter, baseStats } from './types';

// Slot 22 (bottom right): the HONOURARY MOE, Zein "Money Suit" Youssef.
export default defineFighter({
  id: 'zein',
  name: 'Zein "Money Suit" Youssef',
  title: 'Honourary Moe',
  gridLabel: 'HONOURARY MOE',
  honorary: true,
  bio: 'Green money-print suit, gold watch, white gaming headset, zero doubts. Not technically a Moe. Spiritually the Moe-est.',
  stats: { ...baseStats, walkSpeed: 4.1 },
  special: {
    kind: 'projectile', name: 'Make It Rain', description: 'Throws a fan of three glowing green bills.',
    damage: 75, cooldown: 85, startup: 12, shape: 'cash', speed: 11, count: 3, spread: 1.6, color: 0x5cff7a,
  },
  moetality: { name: 'Hostile Takeover', kind: 'cash', color: 0x5cff7a, line: 'Opens the briefcase. The money does the rest.' },
  taunt: { style: 'glasses', line: '*pushes glasses up*' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/make_it_rain', moetality: 'specials/briefcase_blast', taunt: 'specials/glasses_glint' },
  art: {
    // Grid tile from the select image (the bigger, gold-bordered slot).
    portrait: { src: 'select', x: 1378, y: 737, w: 146, h: 108 },
    // Head from the honorary_moe.png close-up (headset + glasses).
    head: { src: 'honorary', x: 290, y: 0, w: 450, h: 470 },
    body: {
      skin: 0xb07a5a, top: 0x3f5a35, pants: 0x3f5a35, accent: 0xd8b040, gloves: 0xb07a5a, boots: 0x141010,
      sleeves: 'long', pattern: 'money', build: 1.02, headScale: 1.05, extras: ['tie', 'watch', 'collar'],
    },
  },
});
