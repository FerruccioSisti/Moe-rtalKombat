import { defineFighter, baseStats, topPortrait, topTile, tileHead } from './types';

// Slot 2: yellow-mask ninja Moe. Spear pull special.
export default defineFighter({
  id: 'hook',
  name: 'Hook Moe',
  title: 'The Reeler',
  bio: 'Throws a chain hook and reels you in like a fish. Says "C\'MERE" a lot.',
  stats: { ...baseStats, walkSpeed: 4.4 },
  special: {
    kind: 'projectile', name: 'Moe Hook', description: 'Chain hook that pulls the opponent in, stunned.',
    damage: 70, cooldown: 90, startup: 12, shape: 'hook', speed: 15, effect: 'pull', range: 34, color: 0xe0b030,
  },
  moetality: { name: 'Reel Talk', kind: 'moon', color: 0xe0b030, line: 'Hooked, spun and flung into orbit.' },
  taunt: { style: 'point', line: "C'mere, Moe!" },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/spear_chain' },
  art: {
    portrait: topPortrait(1),
    head: tileHead(topTile(1), 16, 0, 82, 88),
    body: {
      skin: 0xb98060, top: 0x1f1d20, pants: 0x1a191b, accent: 0xd9a521, gloves: 0x2a2620, boots: 0x161514,
      sleeves: 'long', build: 1, extras: ['sash', 'bracers'],
    },
  },
});
