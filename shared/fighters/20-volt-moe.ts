import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 20: purple lightning eyes Moe. Chain lightning.
export default defineFighter({
  id: 'volt',
  name: 'Volt Moe',
  title: 'Chain Reaction',
  bio: 'His phone is always at 100%. Nobody asks how.',
  stats: { ...baseStats },
  special: {
    kind: 'projectile', name: 'Chain Lightning', description: 'Crackling bolt that hits three times.',
    damage: 90, cooldown: 90, startup: 14, shape: 'lightning', speed: 12, hits: 3, color: 0xc060ff,
  },
  moetality: { name: 'Power Outage', kind: 'zap', color: 0xc060ff, line: 'Overloaded. Blew every fuse in the temple.' },
  taunt: { style: 'flex', line: 'Fully charged.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/chain_lightning' },
  art: {
    portrait: bottomPortrait(8),
    head: tileHead(bottomTile(8), 8, 0, 98, 94),
    body: {
      skin: 0xb88062, top: 0x4a1c22, pants: 0x241418, accent: 0xb04cff, gloves: 0x3a1a2a, boots: 0x1a1014,
      armor: 0x5a3040, sleeves: 'long', build: 1, extras: ['shoulderpads', 'sash'], aura: 0xc060ff,
    },
  },
});
