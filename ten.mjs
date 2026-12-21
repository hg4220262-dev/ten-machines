// node ten.mjs [nights]
// Plays the same nights with the whole team, with each machine left out, with each pair
// left out, and with each machine alone, and counts the nights on which the small one
// reached the console. Night n is seed n, so a team's count is the same on every run.
import { ROSTER, run } from './sim.js'

const N = +(process.argv[2] || 200)
const all = ROSTER.map(r => r.key), name = Object.fromEntries(ROSTER.map(r => [r.key, r.name]))
const without = (...out) => all.filter(k => !out.includes(k))

function tally(team) {
  let won = 0
  for (let seed = 1; seed <= N; seed++) if (run(seed, team).won) won++
  return { won }
}
const pct = n => `${Math.round(100 * n / N)}%`.padStart(5)

console.log(`Nights won out of ${N}, the same ${N} nights for every team.\n`)
const full = tally(all)
console.log(`${'all ten'.padEnd(23)}${String(full.won).padStart(4)}${pct(full.won)}`)
const one = {}
for (const k of all) {
  const r = one[k] = tally(without(k))
  console.log(`${('without the ' + name[k]).padEnd(23)}${String(r.won).padStart(4)}${pct(r.won)}`)
}

console.log(`\nWithout two of them. The small one is needed every time, so it is left out of this.\n`)
const nine = all.filter(k => k !== 'hands')
console.log(' '.repeat(9) + nine.map(k => name[k].padStart(9)).join(''))
for (const [i, a] of nine.entries()) {
  let line = name[a].padEnd(9) + ' '.repeat(9 * i)
  for (const b of nine.slice(i)) line += String(a === b ? one[a].won : tally(without(a, b)).won).padStart(9)
  console.log(line)
}
console.log(`\n(On the diagonal, one left out; elsewhere, the two in that row and column.)`)

let alone = 0
for (const k of all) alone += tally([k]).won
console.log(`\nAny one of them alone: ${alone} of ${10 * N}.`)
