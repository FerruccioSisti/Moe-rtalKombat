import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 18: green glowing mask Moe. Acid spit, can turn briefly invisible.
export default defineFighter({
  id: 'toxic',
  name: 'Toxic Moe',
  title: 'Acid Reflux',
  bio: 'Spits acid, then disappears before anyone can complain.',
  stats: { ...baseStats, walkSpeed: 4.5 },
  special: {
    kind: 'projectile', name: 'Acid Spit', description: 'Arcing acid glob, then turns nearly invisible for a few seconds.',
    damage: 70, cooldown: 140, startup: 12, shape: 'acid', speed: 9, effect: 'stealth', color: 0x6cff3a,
  },
  moetality: { name: 'Acid Reflux', kind: 'melt', color: 0x6cff3a, line: 'Melted into a sad green puddle.' },
  taunt: { style: 'laugh', line: 'Hehehe... hrrk.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/acid_spit' },
  art: {
    portrait: bottomPortrait(6),
    head: tileHead(bottomTile(6), 12, 0, 92, 94),
    body: {
      skin: 0xa87458, top: 0x2c3a24, pants: 0x1e2618, accent: 0x6cff3a, gloves: 0x2a3420, boots: 0x161c12,
      sleeves: 'long', build: 1, extras: ['robe', 'sash'], aura: 0x6cff3a,
    },
  },
});
