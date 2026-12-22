// node ten.mjs [nights]
// Plays the same nights with the whole team, with each robot left out, and with each one alone,
// and counts the nights the small one shut the base down. Night n is seed n, so a count is the
// same on every run. Then it holds the physics up against what can be worked out exactly.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { ROSTER, run } from './sim.js'
import { AMMO, DT, dice, normal, slowed, covered, inRect, box, cut, bump, limit } from './physics.js'

if (!isMainThread) {
  parentPort.postMessage(workerData.map(([team, seed]) => { const S = run(seed, team); return [team.join(), S.won, S.t] }))
} else {
  const N = +(process.argv[2] || 200), all = ROSTER.map(r => r.key), K = Math.max(1, Math.min(8, availableParallelism() >> 1))
  const teams = [['all ten', all, N], ...ROSTER.map(r => [`without the ${r.name}`, all.filter(k => k !== r.key), N]), ['walker and climber out', all.filter(k => k !== 'walker' && k !== 'climber'), N], ...ROSTER.map(r => [r.name, [r.key], 20])]
  const jobs = teams.flatMap(([, t, n]) => Array.from({ length: n }, (_, i) => [t, i + 1])), won = {}, secs = {}
  await Promise.all(Array.from({ length: K }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % K === k) })
    w.on('message', m => { for (const [t, v, s] of m) if (v) { won[t] = (won[t] || 0) + 1; (secs[t] ??= []).push(s) } }); w.on('error', no); w.on('exit', ok)
  })))
  const count = t => won[t.join()] || 0
  console.log(`Nights won out of ${N}, the same ${N} nights for every team.\n`)
  for (const [name, t] of teams.slice(0, 12)) console.log(name.padEnd(23) + String(count(t)).padStart(4) + `${Math.round(100 * count(t) / N)}%`.padStart(6))
  const s = secs[all.join()].sort((a, b) => a - b)
  console.log(`\nAny one of them alone: ${teams.slice(12).reduce((n, [, t]) => n + count(t), 0)} of 200.`)
  console.log(`A night that is won takes ${Math.round(s[s.length >> 1])} seconds, by the median.`)

  // drag: a rifle round stepped at 60 a second, against v exp(-k x)
  console.log(`\nA rifle round slowed by the air, stepped as in the battle, against v exp(-kx).\n`)
  console.log('metres'.padEnd(10) + 'stepped'.padStart(10) + 'exact'.padStart(10))
  const a = AMMO.rifle
  for (const d of [50, 100, 200, 400]) {
    let x = 0, v = a.v
    while (x + covered(v, a.k, DT) < d) { x += covered(v, a.k, DT); v = slowed(v, a.k, DT) }
    v *= Math.exp(-a.k * (d - x))
    console.log(String(d).padEnd(10) + v.toFixed(2).padStart(10) + (a.v * Math.exp(-a.k * d)).toFixed(2).padStart(10))
  }

  // scatter: rounds flown at a one-metre panel, against the normal integral over the panel
  console.log(`\nShare of 200,000 rounds from a guard's rifle that strike a panel one metre square,\nflown one by one, against the normal integral over the panel.\n`)
  console.log('metres'.padEnd(10) + 'flown'.padStart(10) + 'integral'.padStart(10))
  const R = dice(1), sc = 0.0105
  for (const d of [25, 50, 100, 200]) {
    const p = box(d, 0, 0.01, 0.5, 0, 0, 1); let hit = 0
    for (let i = 0; i < 200000; i++) { const y = normal(R) * sc, z = normal(R) * sc; if (cut(p, 0, 0, 0.5, d + 1, Math.tan(y) * (d + 1), Math.tan(z) * (d + 1))) hit++ }
    console.log(String(d).padEnd(10) + (hit / 200000).toFixed(4).padStart(10) + inRect(0.5, 0.5, d * sc).toFixed(4).padStart(10))
  }

  // collisions: what goes in comes out
  let worst = 0, gained = 0
  for (let i = 0; i < 20000; i++) {
    const body = () => { const m = 100 + 6000 * R(), hl = 0.5 + 2.5 * R(), hw = 0.4 + R(); return { m, I: m * (4 * hl * hl + 4 * hw * hw) / 12, x: R() * 3, y: R() * 3, a: 6.28 * R(), vx: 20 * (R() - 0.5), vy: 20 * (R() - 0.5), w: 4 * (R() - 0.5), R: hl + hw, circles: [{ x: -hl / 2, y: 0, r: hw }, { x: hl / 2, y: 0, r: hw }] } }
    const p = body(), q = body(), P = b => [b.m * b.vx, b.m * b.vy], E = b => (b.m * (b.vx ** 2 + b.vy ** 2) + b.I * b.w ** 2) / 2
    const [x0, y0] = [P(p)[0] + P(q)[0], P(p)[1] + P(q)[1]], e0 = E(p) + E(q), scale = Math.hypot(...P(p)) + Math.hypot(...P(q))
    bump(p, q)
    worst = Math.max(worst, Math.hypot(P(p)[0] + P(q)[0] - x0, P(p)[1] + P(q)[1] - y0) / scale); gained = Math.max(gained, (E(p) + E(q)) / e0 - 1)
  }
  console.log(`\n20,000 collisions between random bodies: momentum changed by at most ${worst.toExponential(0)} of itself,\nand ${gained > 1e-9 ? `energy rose by at most ${(100 * gained).toFixed(2)}%` : 'none of them came out with more energy than it went in with'}.`)

  // armour: the plate that stops each round, by De Marre
  console.log(`\nMillimetres of steel each round gets through at 50 m, by the angle it strikes at.\n`)
  console.log(''.padEnd(10) + ['0\u00b0', '30\u00b0', '56\u00b0'].map(t => t.padStart(8)).join(''))
  for (const n of ['rifle', 'heavy', 'cannon']) { const q = AMMO[n], v = q.v * Math.exp(-q.k * 50); console.log(n.padEnd(10) + [0, 30, 56].map(g => (100 * (v / limit(q, 100, Math.cos(g * Math.PI / 180))) ** (1 / 0.7)).toFixed(1).padStart(8)).join('')) }
}
