// Headless simulation test: CPU vs CPU across the whole roster.
// Checks every match ends, nothing goes NaN, every special gets used, and Moetalities trigger.
import { createMatch, stepMatch } from '../shared/sim/match';
import { createCpu, cpuInput } from '../shared/sim/cpu';
import { ROSTER } from '../shared/fighters';
import { WALL_L, WALL_R, FLOOR_Y } from '../shared/constants';

let failures = 0;
const fail = (msg: string) => { failures++; console.error('FAIL:', msg); };

const specialsUsed = new Set<string>();
const eventKinds = new Map<string, number>();
let moetalities = 0;
let matches = 0;
let totalTicks = 0;

for (let i = 0; i < ROSTER.length; i++) {
  for (const j of [(i + 1) % ROSTER.length, (i + 7) % ROSTER.length, i]) {
    const s = createMatch(i, j);
    const c0 = createCpu(2, 1000 + i * 31 + j);
    const c1 = createCpu(1, 7000 + j * 17 + i);
    let ticks = 0;
    while (!s.over && ticks < 60 * 60 * 8) {
      stepMatch(s, [cpuInput(s, 0, c0), cpuInput(s, 1, c1)]);
      ticks++;
      for (const e of s.events) {
        eventKinds.set(e.k, (eventKinds.get(e.k) ?? 0) + 1);
        if (e.k === 'special') specialsUsed.add(ROSTER[e.fid].special.kind + ':' + ROSTER[e.fid].id);
        if (e.k === 'moetality') moetalities++;
      }
      for (const f of s.fighters) {
        for (const k of ['x', 'y', 'vx', 'vy', 'hp'] as const) {
          if (!Number.isFinite(f[k])) { fail(`${ROSTER[f.fid].id} ${k} not finite`); break; }
        }
        if (f.x < WALL_L - 0.01 || f.x > WALL_R + 0.01) fail(`${ROSTER[f.fid].id} out of bounds x=${f.x}`);
        if (f.y > FLOOR_Y + 0.01) fail(`${ROSTER[f.fid].id} below floor`);
        if (f.hp < 0 || f.hp > f.maxHp) fail(`${ROSTER[f.fid].id} bad hp ${f.hp}`);
      }
      if (failures > 10) process.exit(1);
    }
    matches++;
    totalTicks += ticks;
    if (!s.over) fail(`match ${ROSTER[i].id} vs ${ROSTER[j].id} never ended (phase ${s.phase}, round ${s.round})`);
    if (s.matchWinner < 0) fail(`match ${ROSTER[i].id} vs ${ROSTER[j].id} has no winner`);
  }
}

// Every fighter's special should have been used at least once.
for (const f of ROSTER) {
  if (![...specialsUsed].some((k) => k.endsWith(':' + f.id))) fail(`special never used: ${f.id} (${f.special.kind})`);
}

// Forced Moetality check: P1 holds down + presses special during the finish window.
{
  const s = createMatch(21, 0);
  s.fighters[1].hp = 1;
  s.fighters[0].wins = 1;
  let saw = false;
  let t = 0;
  while (!s.over && t++ < 5000) {
    let p1 = 0;
    if (s.phase === 'fight') {
      // walk in and jab until the KO
      const f = s.fighters[0];
      p1 = (s.fighters[1].x - f.x > 70 ? 2 : 0) | ((t % 12 === 0 ? 16 : 0) << 9);
    }
    if (s.phase === 'finish' && s.phaseT > 60) p1 = 8 | (s.phaseT === 70 ? 128 << 9 : 0);
    stepMatch(s, [p1, 0]);
    if (s.events.some((e) => e.k === 'moetality')) saw = true;
  }
  if (!saw) fail('forced Moetality did not trigger');
  if (!s.over || s.matchWinner !== 0) fail('forced Moetality match did not end with P1 win');
}

console.log(`matches: ${matches}, avg length: ${(totalTicks / matches / 60).toFixed(1)}s, CPU moetalities: ${moetalities}`);
console.log('events:', Object.fromEntries([...eventKinds.entries()].sort()));
console.log(`specials used by ${new Set([...specialsUsed].map((k) => k.split(':')[1])).size}/${ROSTER.length} fighters`);
if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
console.log('SIM TEST PASSED');
