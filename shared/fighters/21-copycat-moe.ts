import { defineFighter, baseStats, bottomPortrait, bottomTile, tileHead } from './types';

// Slot 21: purple hood, glowing eyes Moe. Steals the opponent's special for one use.
export default defineFighter({
  id: 'copycat',
  name: 'Copycat Moe',
  title: 'Identity Thief',
  bio: 'What is yours is his. For one use. Then he gives it back. Probably.',
  stats: { ...baseStats, walkSpeed: 4.3 },
  special: {
    kind: 'steal', name: 'Identity Theft',
    description: "Short beam. On hit, he borrows the opponent's special for one use (and they can't use it until he does).",
    damage: 45, cooldown: 70, startup: 10, shape: 'beam', speed: 14, effect: 'steal', range: 24, color: 0xa05cff,
  },
  moetality: { name: 'Shrink Wrap', kind: 'tiny', color: 0xa05cff, line: 'Stole his size. Opponent is now pocket-sized.' },
  taunt: { style: 'bow', line: 'Mine now.' },
  // Sound ids from assets/audio/audio-manifest.json.
  sounds: { special: 'specials/steal_swirl' },
  art: {
    portrait: bottomPortrait(9),
    head: tileHead(bottomTile(9), 10, 0, 94, 94),
    body: {
      skin: 0xb07a5c, top: 0x4a1f6b, pants: 0x221030, accent: 0xa05cff, gloves: 0x2a1438, boots: 0x160a20,
      sleeves: 'long', build: 1, extras: ['robe'], aura: 0xa05cff,
    },
  },
});
