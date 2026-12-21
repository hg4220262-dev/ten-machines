// node ten.mjs [nights]
// Plays the same nights with the whole team, with each machine left out, with each pair left
// out, and with each machine alone, and counts the nights on which the small one reached the
// console. Night n is seed n, so a team's count is the same on every run. Then it sets the
// simulation's firefights beside Lanchester's square law.
import { ROSTER, GUNS, run, firefight, lanchester } from './sim.js'

const N = +(process.argv[2] || 200)
const all = ROSTER.map(r => r.key), name = Object.fromEntries(ROSTER.map(r => [r.key, r.name]))
const without = (...out) => all.filter(k => !out.includes(k))
const tally = team => { let won = 0; for (let seed = 1; seed <= N; seed++) if (run(seed, team).won) won++; return won }
const pct = n => `${Math.round(100 * n / N)}%`.padStart(5)

console.log(`Nights won out of ${N}, the same ${N} nights for every team.\n`)
const full = tally(all)
console.log(`${'all ten'.padEnd(23)}${String(full).padStart(4)}${pct(full)}`)
const one = {}
for (const k of all) {
  const r = one[k] = tally(without(k))
  console.log(`${('without the ' + name[k]).padEnd(23)}${String(r).padStart(4)}${pct(r)}`)
}

console.log(`\nWithout two of them. The small one is needed every time, so it is left out of this.\n`)
const nine = all.filter(k => k !== 'hands')
console.log(' '.repeat(9) + nine.map(k => name[k].padStart(9)).join(''))
for (const [i, a] of nine.entries()) {
  let line = name[a].padEnd(9) + ' '.repeat(9 * i)
  for (const b of nine.slice(i)) line += String(a === b ? one[a] : tally(without(a, b))).padStart(9)
  console.log(line)
}
console.log(`\n(On the diagonal, one left out; elsewhere, the two in that row and column.)`)
let alone = 0
for (const k of all) alone += tally([k])
console.log(`\nAny one of them alone: ${alone} of ${10 * N}.`)

// Lanchester's square law against the same shots: one hit kills, both sides fire at once,
// each round at a live enemy picked at random. 400 fights each.
console.log(`\nFirefights on open ground, one hit kills, against Lanchester's square law.`)
console.log(`Survivors on each side, and how long it took; P is how often the first side won.\n`)
console.log('fight'.padEnd(30) + 'simulated'.padStart(17) + 'Lanchester'.padStart(19) + '    P')
const side = (n, gun, r) => ({ n, hp: 1, r, gun: GUNS[gun], label: `${n} ${gun === 'guard' ? 'guards' : gun === 'rifle' ? 'rifles' : 'ambushers'}` })
for (const [A, B, d] of [[side(60, 'guard', 0.4), side(40, 'guard', 0.4), 100], [side(50, 'guard', 0.4), side(45, 'guard', 0.4), 100],
                          [side(30, 'rifle', 0.5), side(50, 'guard', 0.4), 100], [side(20, 'rifle', 0.5), side(50, 'guard', 0.4), 100],
                          [side(15, 'ambush', 0.45), side(40, 'guard', 0.4), 150]]) {
  let sa = 0, sb = 0, st = 0, wa = 0
  for (let s = 1; s <= 400; s++) { const f = firefight(s, A, B, d); sa += f.a; sb += f.b; st += f.t; wa += f.a > 0 }
  const L = lanchester(A, B, d), f1 = x => x.toFixed(1).padStart(5)
  console.log(`${A.label} v ${B.label}, ${d} m`.padEnd(30) + `${f1(sa / 400)}${f1(sb / 400)}${f1(st / 400)} s` +
              `   ${f1(L.a)}${f1(L.b)}${f1(L.t)} s` + `${(wa / 400).toFixed(2).padStart(7)}`)
}
