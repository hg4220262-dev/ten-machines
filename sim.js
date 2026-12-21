// Ten machines and one base, on one night: the ground, the plan, the fighting and the dice.
// Nothing in this file draws. main.js draws it, and node ten.mjs runs it a few thousand
// times without a screen. The same seed gives the same night.
//
// The models, written out in MATH.md:
//   aimed fire     impact ~ N(aim, sigma^2 I), sigma^2 = (theta d m)^2 + (kappa v)^2,
//                  P(hit) = 1 - exp(-r^2 / 2 sigma^2) for a target of radius r     (Rayleigh)
//   the plate      P(block) = Phi((w - o) / s) - Phi((-w - o) / s)                  (normal)
//   firing         rounds in a step ~ Poisson(rate * dt)
//   being seen     hazard lambda(d) = lambda0 exp(-(d / R)^2), P(seen in dt) = 1 - exp(-lambda dt)

export const W = 1000, H = 560, DT = 0.2        // metres, metres, seconds a step
export const X = { tree: 72, field: 84, fieldEnd: 296, river: 310, riverEnd: 350,
                   mines: 380, minesEnd: 520, wall: 800 }

const SENSORS = 34, SENSOR_R = 18, SPOT = 0.6   // a heavy machine inside a ring is felt at 0.6 a second
const FORD = 0.004                               // one wading the river is heard at 0.004 a second
const MINES = 160, CRATERS = 10
const REINFORCED = 600, DAWN = 1800              // seconds: after the alarm, and after dusk
const SPACING = 6
const LAMBDA0 = 0.5                              // how fast a watcher picks out a moving robot up close
const KAPPA = 0.4                                // metres of aiming error for each m/s the target moves
const PLATE = 1.4                                // half the width of the shield's plate, in metres
const ROBOT_SIGHT = 220                          // the robots see heat
const SPARES = 4
const APART = 6                                  // no two bodies closer than this, in metres

// theta is the spread of a gun's rounds in milliradians: at d metres it scatters by theta * d / 1000.
export const GUNS = {
  heavy:  { range: 320, rate: 8,   theta: 4 },     // the gunner
  rifle:  { range: 140, rate: 2,   theta: 4 },     // the walker
  ambush: { range: 160, rate: 2.5, theta: 2.5 },   // the lurker
  mg:     { range: 260, rate: 6,   theta: 5,  see: 60 },   // the tower
  guard:  { range: 160, rate: 1,   theta: 6,  see: 35 },
  drone:  { range: 70,  rate: 2,   theta: 8,  see: 50 },
}

// r is how big a target each one makes, in metres; armour is the chance a round glances off.
export const ROSTER = [
  { key: 'scout',    name: 'scout',     hp: 6,  speed: 2.4, weight: 1, r: 0.3,  tool: 'feelers',  job: 'finds a way through the sensors' },
  { key: 'diver',    name: 'diver',     hp: 9,  speed: 1.5, weight: 2, r: 0.4,  tool: 'cutter',   job: 'cuts the bars under water' },
  { key: 'sapper',   name: 'sapper',    hp: 12, speed: 1.2, weight: 2, r: 0.4,  tool: 'detector', job: 'lifts mines' },
  { key: 'shield',   name: 'shield',    hp: 120, speed: 1.2, weight: 4, r: 0.9,  tool: 'plate',    job: 'takes the fire' },
  { key: 'lurker',   name: 'lurker',    hp: 35, speed: 1.4, weight: 3, r: 0.45, tool: 'gun', gun: 'ambush', job: 'ambushes the patrol' },
  { key: 'climber',  name: 'climber',   hp: 14, speed: 1.4, weight: 2, r: 0.4,  tool: 'launcher', job: 'carries a launcher up the wall' },
  { key: 'gunner',   name: 'gunner',    hp: 45, speed: 1.2, weight: 4, r: 0.55, tool: 'gun', gun: 'heavy', armour: 0.2, job: '90 seconds of ammunition' },
  { key: 'mechanic', name: 'mechanic',  hp: 16, speed: 1.4, weight: 2, r: 0.4,  tool: 'kit',      job: 'swaps broken parts' },
  { key: 'walker',   name: 'walker',    hp: 40, speed: 1.5, weight: 3, r: 0.5,  tool: 'gun', gun: 'rifle', armour: 0.15, job: 'stairs and doors' },
  { key: 'hands',    name: 'small one', hp: 4,  speed: 1.6, weight: 1, r: 0.25, tool: 'hands',    job: 'no weapon' },
]
const START = { scout: 80, diver: 72, sapper: 64, shield: 56, gunner: 50, walker: 44,   // a body apart along the way in
                hands: 38, mechanic: 32, climber: 26, lurker: 20 }
const FORWARD = new Set(['shield', 'walker', 'hands', 'mechanic'])   // who goes on to the gate
const ROOMS = new Set(['hall', 'upper', 'control'])

const hyp = Math.hypot
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const active = u => u.present && !u.gone && !u.down
const alive = g => g.hp > 0

function mulberry32(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- the mathematics

// erf by Abramowitz and Stegun 7.1.26, good to 1.5e-7; Phi is the standard normal's distribution
function erf(x) {
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a)
  return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a))
}
export const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2))

// A round aimed at the middle of a disc of radius r lands with a circular normal scatter of
// standard deviation sigma; its distance from the aim point is Rayleigh, so
export const pHit = (r, sigma) => 1 - Math.exp(-r * r / (2 * sigma * sigma))

// The number of rounds a gun fires in one step, a Poisson count with mean rate * dt (Knuth's method).
export function poisson(R, mean) {
  const L = Math.exp(-mean)
  let k = 0, p = R()
  while (p > L) { k++; p *= R() }
  return k
}

// The chance that the shield's plate, of half-width w and offset o from the line of fire,
// stops a round whose sideways scatter at the plate is s.
export const pBlock = (o, s) => Phi((PLATE - o) / s) - Phi((-PLATE - o) / s)

// How fast a watcher with sight scale R picks out a robot d metres away, per second.
export const hazard = (d, R, inCover, moving) => LAMBDA0 * Math.exp(-((d / R) ** 2)) * (inCover ? 0.25 : 1) * (moving ? 1 : 0.4)

// ---------------------------------------------------------------- the ground

function world(R) {
  const y0 = 180 + R() * 200, cy = 150 + R() * 260, gy = 190 + R() * 180
  const sensors = []
  while (sensors.length < SENSORS) {
    const s = { x: X.field + 8 + R() * (X.fieldEnd - X.field - 16), y: 12 + R() * (H - 24),
                r: SENSOR_R, known: false, tripped: false }
    if (hyp(s.x - X.tree, s.y - y0) > s.r + 14 && hyp(s.x - X.river, s.y - cy) > s.r + 14) sensors.push(s)
  }
  const mines = [], cols = []
  for (let i = 0; i < MINES; i++) {
    const m = { x: X.mines + 4 + R() * (X.minesEnd - X.mines - 8), y: 8 + R() * (H - 16), state: 'live' }
    mines.push(m); (cols[m.x >> 2] ??= []).push(m)
  }
  const tower = { kind: 'tower', name: 'tower', x: X.wall + 6, y: gy - 24, alive: true, onWall: true, r: 0.5,
                  gun: GUNS.mg, acc: 0, fired: -99, shotAt: -99, pinned: false }
  const hold = { x: 650, y: clamp((cy + gy) / 2, 120, 440), r: 16 }
  const gun = { x: 606, y: clamp(hold.y + 74, 30, 530), r: 10 }
  const door = { x: X.wall - 4, y: 30 }                      // the squad and the drones come out here
  const lurk = { x: 680, y: 70, r: 9 }                        // near where they come out, well out of the tower's sight
  const craters = [hold, gun, lurk]
  for (let n = 0; craters.length < 3 + CRATERS && n < 500; n++) {
    const c = { x: 545 + R() * 220, y: 20 + R() * (H - 40), r: 5 + R() * 6 }
    if (craters.every(d => hyp(c.x - d.x, c.y - d.y) > c.r + d.r + 8)) craters.push(c)
  }
  const trees = Array.from({ length: 70 }, () => ({ x: 4 + R() * 56, y: 6 + R() * (H - 12), r: 2 + R() * 2.5 }))
  return { y0, cy, gy, sensors, mines, cols, craters, hold, gun, lurk, door, trees, bars: 4, tower,
           climb: { x: X.wall - 5, y: gy + 125 },
           house: { x: 826, y: gy + 34, w: 34, h: 18 },
           base: { x: 868, y: 180, w: 100, h: 150, door: { x: 868, y: 255 }, stairs: { x: 904, y: 300 },
                   inner: { x: 944, y: 250 }, console: { x: 956, y: 214 } } }
}

// Fourteen guards: two sentries walking the wall, four in the guardhouse by the gate, four in the
// control building, and four more who come out of the north door once the alarm is up.
function garrison(S) {
  const w = S.w, G = []
  const add = (kind, x, y, more) => G.push({ kind, name: kind === 'sentry' ? 'sentry' : 'guard', id: G.length + 1,
    x, y, hp: 3, max: 3, r: 0.4, gun: GUNS.guard, acc: 0, state: 'idle', fired: -99, shotAt: -99, pinned: false,
    moved: false, v: 0, onWall: false, room: null, ...more })
  add('sentry', X.wall + 1, 80 + S.R() * 150, { onWall: true, dir: 1 })
  add('sentry', X.wall + 1, 330 + S.R() * 150, { onWall: true, dir: -1 })
  for (const [i, dy] of [-22, 22, -40, 40].entries()) add('yard', w.house.x + 5 + i * 8, w.house.y + 9, { state: 'house', post: w.gy + dy })
  add('room', 886, 228, { room: 'hall' }); add('room', 892, 322, { room: 'hall' })
  add('room', 952, 312, { room: 'upper' }); add('room', 958, 236, { room: 'control' })
  for (let i = 0; i < 4; i++) add('squad', X.wall + 6, w.door.y + i * (APART + 1), { state: 'waiting' })
  return G
}

// The scout's way between the sensors: the cheapest walk over a 4 m grid, where a cell inside
// a ring costs eighty times an open one, pulled tight afterwards like a string.
function findWay(sensors, a, b) {
  const C = 4, nx = Math.ceil((b.x - a.x) / C) + 1, ny = Math.ceil(H / C)
  const pos = k => ({ x: a.x + (k % nx) * C, y: C / 2 + Math.floor(k / nx) * C })
  const cell = p => clamp(Math.round((p.y - C / 2) / C), 0, ny - 1) * nx + clamp(Math.round((p.x - a.x) / C), 0, nx - 1)
  const near = (p, m) => sensors.some(s => hyp(p.x - s.x, p.y - s.y) < s.r + m)
  const cost = Float64Array.from({ length: nx * ny }, (_, k) => near(pos(k), 4) ? 80 : 1)
  const dist = new Float64Array(nx * ny).fill(Infinity), from = new Int32Array(nx * ny).fill(-1)
  const start = cell(a), goal = cell(b), heap = [[0, start]]
  dist[start] = 0
  while (heap.length) {
    const [d, k] = pop(heap)
    if (k === goal) break
    if (d > dist[k]) continue
    const i = k % nx, j = (k - i) / nx
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj
      if ((!di && !dj) || ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue
      const n = jj * nx + ii, nd = d + (di && dj ? Math.SQRT2 : 1) * (cost[k] + cost[n]) / 2
      if (nd < dist[n]) { dist[n] = nd; from[n] = k; push(heap, [nd, n]) }
    }
  }
  const cells = []
  for (let k = goal; k !== -1; k = from[k]) cells.unshift(pos(k))
  cells[0] = a; cells[cells.length - 1] = b
  const clear = (p, q) => {
    const n = Math.ceil(hyp(q.x - p.x, q.y - p.y) / 2)
    for (let t = 0; t <= n; t++) if (near({ x: p.x + (q.x - p.x) * t / n, y: p.y + (q.y - p.y) * t / n }, 2)) return false
    return true
  }
  const way = [a]
  for (let i = 0; i < cells.length - 1;) {
    let j = cells.length - 1
    while (j > i + 1 && !clear(cells[i], cells[j])) j--
    way.push(cells[j]); i = j
  }
  return way
}
function push(h, e) {
  h.push(e)
  for (let i = h.length - 1; i > 0;) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p }
}
function pop(h) {
  const top = h[0], last = h.pop()
  if (h.length) {
    h[0] = last
    for (let i = 0; ;) {
      const l = 2 * i + 1, r = l + 1
      let m = i
      if (l < h.length && h[l][0] < h[m][0]) m = l
      if (r < h.length && h[r][0] < h[m][0]) m = r
      if (m === i) break
      ;[h[m], h[i]] = [h[i], h[m]]; i = m
    }
  }
  return top
}

// ---------------------------------------------------------------- the way in, as one line

function line(pts) {
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  return { pts, L, len: L[L.length - 1] }
}
export function at(p, s) {
  s = clamp(s, 0, p.len)
  let i = 1
  while (i < p.L.length - 1 && p.L[i] < s) i++
  const a = p.pts[i - 1], b = p.pts[i], f = (s - p.L[i - 1]) / (p.L[i] - p.L[i - 1] || 1)
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}

// ---------------------------------------------------------------- one night

export function night(seed, team = ROSTER.map(r => r.key)) {
  const R = mulberry32(seed), w = world(R)
  const units = ROSTER.map((r, i) => ({
    ...r, id: i + 1, present: team.includes(r.key), max: r.hp, down: false, gone: false, gun: r.gun ? GUNS[r.gun] : null,
    x: 0, y: w.y0, s: START[r.key], order: 'column', phase: '', timer: 0, acc: 0, moved: false, v: 0, onWall: false,
    missiles: 2, ammo: 90, spares: SPARES, patient: null, parts: { legs: 4, tool: r.key === 'shield' ? 10 : 3 }, broken: { legs: false, tool: false },
    fired: -99, shotAt: -99, pinned: false, facing: 0, room: null, seenUntil: -99 }))
  const U = Object.fromEntries(units.map(u => [u.key, u]))
  for (const key of ['scout', 'diver', 'sapper']) { U[key].order = 'lead'; U[key].phase = 'go' }
  const a = { x: X.tree, y: w.y0 }, b = { x: X.river - 4, y: w.cy }
  const way = U.scout.present ? findWay(w.sensors, a, b) : [a, b]
  const pts = [{ x: 0, y: w.y0 }, ...way, { x: X.riverEnd + 4, y: w.cy }, { x: X.minesEnd + 2, y: w.cy },
               { x: w.hold.x, y: w.hold.y }, { x: X.wall - 6, y: w.gy }, { x: X.wall + 12, y: w.gy }, w.base.door]
  const p = line(pts), n = pts.length, bank = p.L[way.length]
  const k = { tree: X.tree, bank, culvert: bank + 24, mines: bank + (X.mines - b.x), minesEnd: bank + (X.minesEnd - b.x),
              hold: p.L[n - 4], gate: p.L[n - 3], gateIn: p.L[n - 2], end: p.len }
  const S = { seed, R, w, p, k, way, units, U, t: 0, log: [], fx: [], drones: [], guards: [], quiet: false,
              alarmed: false, tAlarm: null, deadline: DAWN, pathMarked: false, culvertOpen: false, laneClear: false,
              assault: false, tAssault: null, advance: false, gateOpen: false, holdS: 0, parked: 0, held: 0,
              inner: { phase: '', timer: 0, who: null }, over: false, won: false, why: '', shots: 0, hits: 0 }
  S.guards = garrison(S)
  for (const u of units) place(S, u)
  say(S, `${units.filter(u => u.present).length} at the treeline`)
  return S
}

export function step(S) {
  if (S.over) return S
  S.t += DT
  for (const list of [S.units, S.guards, S.drones]) for (const e of list) { e.px = e.x; e.py = e.y }
  plan(S)
  for (const u of S.units) if (active(u)) act(S, u)
  moveColumn(S)
  interior(S)
  defenders(S)
  apart(S)
  for (const list of [S.units, S.guards, S.drones]) for (const e of list) {
    e.moved = e.x !== e.px || e.y !== e.py
    e.v = e.moved ? hyp(e.x - e.px, e.y - e.py) / DT : 0
  }
  for (const u of S.units) if (active(u) && u.moved) feel(S, u)
  watch(S)
  combat(S)
  end(S)
  if (!S.quiet) S.fx = S.fx.filter(f => S.t - f.t < (f.kind === 'shot' ? 0.3 : 2))
  return S
}

export function run(seed, team) {
  const S = night(seed, team)
  S.quiet = true
  while (!S.over) step(S)
  return S
}

// ---------------------------------------------------------------- the plan they share

function usable(S, u) { return u.present && !u.gone && (!u.down || (active(S.U.mechanic) && u !== S.U.mechanic)) }
const can = u => active(u) && !u.broken.tool

function plan(S) {
  const U = S.U, k = S.k
  if (!S.pathMarked && !active(U.scout)) S.pathMarked = true
  let front = -Infinity
  for (const u of S.units) if (u.order === 'column' && active(u)) front = Math.max(front, u.s)

  if (!S.assault && front >= k.hold - 1) {
    S.assault = true; S.tAssault = S.t
    say(S, 'column in the big crater')
    for (const [key, phase] of [['gunner', 'to post'], ['lurker', 'to post'], ['climber', 'to wall']]) {
      const u = U[key]
      if (usable(S, u) && (u.order === 'column' || u.order === 'idle')) { u.order = 'free'; u.phase = phase }
    }
  }
  if (S.assault && !S.advance) {
    const C = U.climber, up = S.w.tower.alive
    const hope = up && usable(S, C) && C.missiles > 0
    const late = S.deadline - S.t < 220
    if (!up || late || (!hope && (active(U.shield) || S.t - S.tAssault > 120))) {
      S.advance = true
      say(S, up ? 'column goes for the gate, tower still up' : 'column goes for the gate')
      for (const u of S.units) if (!FORWARD.has(u.key) && (u.order === 'column' || u.order === 'idle')) hide(S, u)
    }
  }
  if (S.advance && !S.gateOpen && front >= k.gate - 3) {
    const Wk = U.walker, C = U.climber
    if (active(Wk) && Wk.order === 'column') { Wk.order = 'free'; Wk.phase = 'force'; Wk.timer = 0; say(S, 'walker forcing the gate') }
    else if (!usable(S, Wk)) {
      if (!usable(S, C)) return fail(S, 'nobody left to open the gate')
      if (active(C) && C.order === 'park' && C.x > X.wall) { C.order = 'free'; C.phase = 'to gate' }
    }
  }

  let hold = S.p.len
  if (!S.pathMarked) hold = active(U.scout) ? Math.max(k.tree, U.scout.s - 30) : k.tree
  else if (!S.culvertOpen && usable(S, U.diver)) hold = k.bank - APART - 2
  const sp = U.sapper
  if (usable(S, sp) && !S.laneClear) hold = Math.min(hold, sp.phase === 'go' ? k.mines - APART - 2 : Math.max(sp.s - 8, k.mines - APART - 2))
  if (!S.advance) hold = Math.min(hold, k.hold + 6)
  if (!S.gateOpen) hold = Math.min(hold, k.gate - 2)
  S.holdS = hold
}

function act(S, u) {
  if (u.key === 'mechanic') return mend(S, u)
  if (u.order === 'idle') return rejoin(S, u)
  if (u.order === 'park') return go(S, u, u.tx, u.ty)
  if (u.order === 'lead' || u.order === 'free') JOBS[u.key]?.(S, u)
}

const JOBS = {
  scout(S, u) {
    if (lead(S, u, Infinity, S.k.bank)) { S.pathMarked = true; say(S, 'scout through the sensors'); idle(u) }
    for (const s of S.w.sensors) if (!s.known && hyp(s.x - u.x, s.y - u.y) < 34) s.known = true
  },
  diver(S, u) {
    const sc = S.U.scout
    if (u.phase === 'go') {
      if (lead(S, u, active(sc) && !S.pathMarked ? sc.s - 10 : Infinity, S.k.culvert)) {
        u.phase = 'cut'; u.timer = 6 + 4 * S.R(); say(S, 'diver at the culvert')
      }
    } else if (u.phase === 'cut' && !u.broken.tool && (u.timer -= DT) <= 0) {
      if (--S.w.bars > 0) u.timer = 6 + 4 * S.R()
      else { S.culvertOpen = true; say(S, 'culvert open'); idle(u) }
    }
  },
  sapper(S, u) {
    const k = S.k, sc = S.U.scout
    if (u.phase === 'go') {
      let cap = active(sc) && !S.pathMarked ? sc.s - 16 : Infinity
      if (!S.culvertOpen && usable(S, S.U.diver)) cap = Math.min(cap, k.bank - 1)
      if (lead(S, u, cap, k.mines - 1)) { u.phase = 'sweep'; say(S, 'sapper into the mines') }
    } else if (u.phase === 'lift') {
      if ((u.timer -= DT) <= 0) {
        if (S.R() < 0.02) blast(S, u.mine)
        else { u.mine.state = 'lifted'; say(S, 'mine lifted') }
        u.phase = 'sweep'
      }
    } else if (u.phase === 'sweep' && !u.broken.tool) {
      const m = mineNear(S, u.x - 1, u.x + 2.5, u.y, 4)
      if (m) { u.phase = 'lift'; u.mine = m; u.timer = 4 + 3 * S.R() }
      else if (lead(S, u, Infinity, k.minesEnd)) { S.laneClear = true; say(S, 'lane clear'); idle(u) }
    }
  },
  gunner(S, u) {
    if (u.phase === 'to post' && go(S, u, S.w.gun.x, S.w.gun.y)) { u.phase = 'post'; say(S, 'gunner in position') }
  },
  lurker(S, u) {
    if (u.phase === 'to post' && go(S, u, S.w.lurk.x, S.w.lurk.y)) { u.phase = 'post'; say(S, 'lurker in position') }
  },
  climber(S, u) {
    const w = S.w, T = w.tower
    switch (u.phase) {
      case 'to wall':     // round through a point well out of the tower's sight, then wait there
        if (go(S, u, w.climb.x - 100, w.climb.y)) u.phase = 'along'
        break
      case 'along':
        if (go(S, u, w.climb.x - 80, w.climb.y)) { u.phase = 'wait'; u.timer = 0; say(S, 'climber waiting for the sentries') }
        break
      case 'wait':        // climb when the sentries' rounds give less than a 5% chance of being seen
        u.timer += DT
        if (S.alarmed || u.timer > 300 || risk(S, u) < 0.05) u.phase = 'approach'
        break
      case 'approach':
        if (go(S, u, w.climb.x, w.climb.y)) { u.phase = 'climb'; u.timer = 20; u.onWall = true; say(S, 'climber going up the wall') }
        break
      case 'climb':
        u.x = w.climb.x + 5 * (1 - u.timer / 20)
        if ((u.timer -= DT) <= 0) { u.phase = 'haul'; u.timer = 12; say(S, 'climber on the wall') }
        break
      case 'haul': if ((u.timer -= DT) <= 0) { u.phase = T.alive ? 'aim' : 'drop'; u.timer = T.alive ? 5 : 8 } break
      case 'reload': if ((u.timer -= DT) <= 0) { u.phase = T.alive ? 'aim' : 'drop'; u.timer = T.alive ? 5 : 8 } break
      case 'aim':
        if (u.broken.tool || (u.timer -= DT) > 0) break
        u.missiles--
        alarm(S, 'missile fired')
        if (!S.quiet) S.fx.push({ kind: 'missile', x1: u.x, y1: u.y, x2: T.x, y2: T.y, t: S.t })
        // a guided missile scatters about 1 m round its aim, 2 m if the climber is under fire; the tower is 2 m across
        if (T.alive && S.R() < pHit(2, u.pinned ? 2 : 1)) { T.alive = false; say(S, 'tower down') }
        else if (T.alive) say(S, 'missile missed')
        if (T.alive && u.missiles > 0) { u.phase = 'reload'; u.timer = 12 } else { u.phase = 'drop'; u.timer = 8 }
        break
      case 'drop':
        if ((u.timer -= DT) <= 0) {
          u.onWall = false; u.x = X.wall + 8; say(S, 'climber inside the wall')
          if (!usable(S, S.U.walker) && !S.gateOpen) u.phase = 'to gate'; else hide(S, u)
        }
        break
      case 'to gate':
        if (S.gateOpen) hide(S, u)
        else if (go(S, u, X.wall + 8, w.gy + 6)) { u.phase = 'open'; u.timer = 10 }
        break
      case 'open':
        if (S.gateOpen) hide(S, u)
        else if ((u.timer -= DT) <= 0) { S.gateOpen = true; say(S, 'gate opened from inside'); hide(S, u) }
        break
    }
  },
  walker(S, u) {
    if (u.phase !== 'force') return
    const g = { x: X.wall - 4, y: S.w.gy + 10 }          // at the hinge side of the gate, out of the column's way
    const back = () => {
      let front = -Infinity
      for (const c of S.units) if (c !== u && c.order === 'column' && active(c)) front = Math.max(front, c.s)
      u.order = 'column'; u.phase = ''; u.s = Math.max(S.k.gate, front + SPACING); place(S, u)
    }
    if (S.gateOpen) return back()
    if (u.timer > 0 || hyp(g.x - u.x, g.y - u.y) < APART + 1 || go(S, u, g.x, g.y)) {
      if ((u.timer += DT) >= 25) { S.gateOpen = true; say(S, 'gate forced'); back() }
    }
  },
}

// The chance the climber is seen if it sets off for the wall now: 1 - exp(-H), where H adds up
// the sentries' hazards over the walk in and the 37 s on the wall, along their known rounds.
function risk(S, u) {
  const c = S.w.climb, walk = (c.x - u.x) / (u.speed * pace(S, u)), T = walk + 37
  let Hz = 0
  for (const g of S.guards) {
    if (g.kind !== 'sentry' || !alive(g)) continue
    let gy = g.y, dir = g.dir
    for (let t = 0; t < T; t += 1) {
      gy += dir * 1.2; if (gy < 50 || gy > 510) dir = -dir     // (ignoring where they meet, which only shortens a round)
      const x = t < walk ? u.x + (c.x - u.x) * t / walk : X.wall
      Hz += hazard(hyp(X.wall + 1 - x, gy - c.y), GUNS.guard.see, false, t < walk + 20)
    }
  }
  return 1 - Math.exp(-Hz)
}

// The mechanic goes to whoever is worst off: it gets the fallen going, swaps broken parts from
// its spares, patches the rest, and otherwise walks at the back.
function mend(S, u) {
  const need = t => t.present && !t.gone && t !== u && !t.onWall && reach(S, u, t) &&
    (t.down || (t.broken.tool && matters(S, t)) || t.broken.legs || t.hp < t.max * 0.5)
  if (u.broken.tool) u.patient = null
  else {
    if (u.patient && !(need(u.patient) || (u.patient.hp < u.patient.max * 0.8 && !u.patient.down))) u.patient = null
    if (!u.patient) {
      let best = null, top = 0
      for (const t of S.units) {
        if (!need(t)) continue
        const d = hyp(t.x - u.x, t.y - u.y)
        if (d > 300) continue
        const v = (t.down ? 100 : 0) + (t.broken.tool && matters(S, t) ? 60 : 0) + (t.broken.legs ? 40 : 0)
                + (IMPORTANT[t.key] || 2) + 10 * (1 - t.hp / t.max) - d / 50
        if (v > top) { top = v; best = t }
      }
      if (best) { u.patient = best; u.timer = 0; if (u.order === 'column' || u.order === 'park') u.order = 'free' }
    }
  }
  const t = u.patient
  if (t) {
    const tx = t.onWall ? X.wall - 4 : t.x, ty = t.y
    if (hyp(tx - u.x, ty - u.y) > 3) return go(S, u, tx, ty)
    u.timer += DT
    if (t.down) {
      if (u.timer >= 25) { t.down = false; t.hp = Math.ceil(t.max * 0.3); u.timer = 0; say(S, `${t.name} repaired`) }
    } else if ((t.broken.tool || t.broken.legs) && u.spares > 0) {
      if (u.timer >= 8) {
        const which = t.broken.tool && matters(S, t) ? 'tool' : t.broken.legs ? 'legs' : 'tool'
        t.broken[which] = false; t.parts[which] = which === 'legs' ? 4 : t.key === 'shield' ? 10 : 3; u.spares--; u.timer = 0
        say(S, `${t.name}'s ${which === 'legs' ? 'legs' : t.tool} replaced`)
      }
    } else { t.hp = Math.min(t.max, t.hp + 1.5 * DT); u.timer = 0 }
    return
  }
  if (u.order !== 'free') return u.order === 'park' ? go(S, u, u.tx, u.ty) : undefined
  let tail = Infinity
  for (const c of S.units) if (c.order === 'column' && active(c)) tail = Math.min(tail, c.s)
  if (tail === Infinity) return hide(S, u)
  const q = at(S.p, tail - SPACING)
  if (go(S, u, q.x, q.y)) { u.order = 'column'; u.s = Math.max(0, tail - SPACING) }
}
const IMPORTANT = { hands: 30, walker: 15, climber: 12, shield: 10, gunner: 6 }
function matters(S, t) {
  switch (t.key) {
    case 'diver': return !S.culvertOpen
    case 'sapper': return !S.laneClear
    case 'climber': return t.missiles > 0 && S.w.tower.alive
    case 'gunner': return t.ammo > 0
    case 'scout': return !S.pathMarked
    default: return true
  }
}
const reach = (S, u, t) => !t.room && t.x < 866 && ((u.x < X.wall) === (t.x < X.wall || t.onWall) || S.gateOpen)

function idle(u) { u.order = 'idle'; u.phase = '' }
function rejoin(S, u) {
  if (S.advance && !FORWARD.has(u.key)) return hide(S, u)
  let tail = Infinity
  for (const c of S.units) if (c.order === 'column' && active(c)) tail = Math.min(tail, c.s)
  if (tail === Infinity || tail > u.s) { u.order = 'column'; if (tail !== Infinity) u.s = Math.min(u.s, tail - SPACING) }
}
// Out of the way: in the big crater if outside the wall, behind the control building if inside.
function hide(S, u) {
  u.order = 'park'; u.phase = ''
  if (u.x < X.wall && !u.onWall) {          // rings in the big crater: one in the middle, then six, then twelve
    const n = S.held++, ring = n === 0 ? 0 : n < 7 ? 1 : 2, k = ring === 0 ? 0 : ring === 1 ? n - 1 : n - 7
    const a = (ring === 1 ? k / 6 : k / 12) * 2 * Math.PI + ring * 0.3
    u.tx = S.w.hold.x + Math.cos(a) * ring * (APART + 0.5); u.ty = S.w.hold.y + Math.sin(a) * ring * (APART + 0.5)
  } else if (u.key === 'shield') { u.tx = X.wall + 14; u.ty = S.w.gy }
  else {
    const n = S.parked++, b = S.w.base
    u.tx = b.x + b.w + 8 + (n % 2) * (APART + 2); u.ty = b.y + 30 + Math.floor(n / 2) * (APART + 3)
  }
}

// ---------------------------------------------------------------- moving

function pace(S, u) {
  let f = u.broken?.legs ? 0.3 : 1
  if (u.x > X.river && u.x < X.riverEnd) f *= u.key === 'diver' ? 1 : S.culvertOpen ? 0.6 : 0.35
  if (u.key === 'scout' && u.order === 'lead' && u.x > X.field && u.x < X.fieldEnd) f *= 0.6
  if (u.key === 'sapper' && u.phase === 'sweep') f *= 0.6
  return f
}
// A robot on the way in stands on the line of the path, except that it steps sideways round any
// fallen body: far enough off the line that it keeps APART from it, on the side away from it.
function place(S, u) { const q = spot(S, u, u.s); u.x = q.x; u.y = q.y }
function spot(S, u, s) {
  const q = at(S.p, s), q2 = at(S.p, s + 1), tl = hyp(q2.x - q.x, q2.y - q.y) || 1
  const tx = (q2.x - q.x) / tl, ty = (q2.y - q.y) / tl, nx = -ty, ny = tx
  let o = 0
  for (const b of S.units) {
    if (b === u || !b.present || !(b.down || b.gone) || b.room) continue
    const dx = b.x - q.x, dy = b.y - q.y, along = dx * tx + dy * ty, perp = dx * nx + dy * ny
    if (Math.abs(along) >= APART) continue
    const need = Math.sqrt(APART * APART - along * along)
    if (Math.abs(o - perp) < need) o = perp >= 0 ? Math.min(o, perp - need) : Math.max(o, perp + need)
  }
  return { x: q.x + nx * o, y: q.y + ny * o }
}

function lead(S, u, cap, target) {
  const ns = Math.min(u.s + u.speed * pace(S, u) * DT, cap, target)
  if (ns > u.s && room(S, u, ns)) { u.s = ns; place(S, u) }
  return u.s >= target - 1e-9
}
// Where the path bends hard, two robots far apart along it can be close in a straight line, so
// a robot on the path only steps forward if that leaves it APART from everyone ahead of it on the path.
function room(S, u, ns) {
  const q = spot(S, u, ns), was = hyp(q.x - u.x, q.y - u.y) < 1e-9 ? null : u
  for (const o of S.units) {
    if (o === u || !o.present || o.room) continue
    const fallen = o.down || o.gone, ahead = active(o) && (o.order === 'column' || o.order === 'lead') && o.s > u.s
    if (!fallen && !ahead) continue
    const d = hyp(o.x - q.x, o.y - q.y)
    if (d < APART - 1e-6 && !(fallen && was && d >= hyp(o.x - u.x, o.y - u.y))) return false   // never closer to a body than it was
  }
  return true
}

function moveColumn(S) {
  const col = S.units.filter(u => u.order === 'column' && active(u)).sort((a, b) => b.s - a.s)
  let ahead = Infinity
  for (const u of col) {
    const ns = Math.min(u.s + u.speed * pace(S, u) * DT, S.holdS, ahead - SPACING)
    if (ns > u.s && room(S, u, ns)) { u.s = ns; place(S, u) }
    ahead = u.s
    if (S.gateOpen && u.s >= S.k.gateIn + 2 && u.key !== 'walker' && u.key !== 'hands') hide(S, u)
  }
}

// Straight to a point, except that the only way through the wall is the gate, and the way round
// the control building is round its south side.
function go(S, u, tx, ty) {
  const gy = S.w.gy, b = S.w.base, inside = u.x > X.wall, there = tx > X.wall
  let fx = tx, fy = ty, final = true
  if (inside !== there && !u.onWall) {
    if (!S.gateOpen) return false
    const nx = inside ? X.wall + 8 : X.wall - 6
    if (Math.abs(u.y - gy) > 0.5 || Math.abs(u.x - nx) > 0.5) { fx = nx; fy = gy }
    else { fx = inside ? X.wall - 6 : X.wall + 8; fy = gy }
    final = false
  } else if (inside && crosses(b, u, { x: tx, y: ty })) { fx = b.x - 6; fy = b.y + b.h + 8; if (hyp(fx - u.x, fy - u.y) < 1) fx = b.x + b.w + 6; final = false }
  const d = hyp(fx - u.x, fy - u.y), v = u.speed * pace(S, u) * DT
  if (d <= v) { u.x = fx; u.y = fy; return final }
  u.x += (fx - u.x) / d * v; u.y += (fy - u.y) / d * v
  return false
}
// does the segment from a to b pass through rectangle r (Liang and Barsky)
function crosses(r, a, b) {
  let t0 = 0, t1 = 1
  const dx = b.x - a.x, dy = b.y - a.y
  for (const [p, q] of [[-dx, a.x - r.x], [dx, r.x + r.w - a.x], [-dy, a.y - r.y], [dy, r.y + r.h - a.y]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const t = q / p
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return t0 < t1
}

// Nobody stands inside anybody else. Any two bodies on the same side of the wall that are closer
// than APART are pushed apart along the line between them, the whole way if only one of them can
// give and half each if both can. Robots in the column or on a scripted task, anyone on the wall,
// guards at their posts in the building, and the fallen, do not give. Drones keep apart from drones.
function apart(S) {
  const bodies = [], movers = []
  for (const e of S.units) if (e.present) bodies.push(e)
  for (const e of S.guards) if (e.state !== 'house' && e.state !== 'waiting') bodies.push(e)
  for (const e of bodies) {
    e._z = zone(S, e)
    e._g = e.key ? active(e) && (e.order === 'free' || e.order === 'park' || e.order === 'idle') && !e.onWall
                 : alive(e) && !e.onWall && e.kind !== 'room'
    if (e._g) movers.push(e)
  }
  const flying = S.drones.filter(alive)
  for (const d of S.drones) { d._z = 'air'; d._g = alive(d) }
  if (!movers.length && !flying.length) return
  for (let pass = 0; pass < 4; pass++) {      // four rounds of pushing settle a crowd
    sep(movers, bodies)
    sep(flying, S.drones)
  }
  // one caught between two that will not give is pushed out sideways, across the line joining them
  for (const m of movers) {
    let a = null, b = null
    for (const o of bodies) {
      if (o === m || o._g || o._z !== m._z || Math.abs(o.x - m.x) >= APART || Math.abs(o.y - m.y) >= APART) continue
      if (hyp(o.x - m.x, o.y - m.y) >= APART || touching(m, o)) continue
      if (!a) a = o; else { b = o; break }
    }
    if (!b) continue
    const lx = b.x - a.x, ly = b.y - a.y, L = hyp(lx, ly) || 1
    let nx = -ly / L, ny = lx / L
    if ((m.x - a.x) * nx + (m.y - a.y) * ny < 0) { nx = -nx; ny = -ny }
    const off = (m.x - a.x) * nx + (m.y - a.y) * ny
    m.x += nx * (APART - off); m.y += ny * (APART - off)
  }
  sep(movers, bodies)                          // and once more, in case that pushed it into someone else
}
// every body that can give, against every other body
function sep(movers, bodies) {
  for (const a of movers) for (const b of bodies) {
    if (a === b) continue
    let dx = b.x - a.x, dy = b.y - a.y
    if (dx >= APART || dx <= -APART || dy >= APART || dy <= -APART) continue
    let d = hyp(dx, dy)
    if (d >= APART || a._z !== b._z || touching(a, b)) continue
    if (d < 1e-6) { dx = 1; dy = 0.5; d = hyp(dx, dy) }
    const push = APART - d, ux = dx / d, uy = dy / d, f = b._g ? 0.5 : 1
    a.x -= ux * push * f; a.y -= uy * push * f
    if (b._g) { b.x += ux * push * f; b.y += uy * push * f }
  }
}
// the mechanic at work and the one it is working on, and the small one being carried, are allowed to touch
const touching = (a, b) => (a.patient === b || b.patient === a) || (a.key === 'hands' && a.order === 'carried') || (b.key === 'hands' && b.order === 'carried')

// ---------------------------------------------------------------- what the ground does to them

function feel(S, u) {
  if (u.weight < 2) return
  if (!S.alarmed && u.x > X.field - SENSOR_R && u.x < X.fieldEnd + SENSOR_R) {
    for (const s of S.w.sensors) if (hyp(u.x - s.x, u.y - s.y) < s.r && S.R() < 1 - Math.exp(-SPOT * DT)) {
      s.tripped = s.known = true
      return alarm(S, `sensor tripped by the ${u.name}`)
    }
  }
  if (!S.alarmed && !S.culvertOpen && u.key !== 'diver' && u.x > X.river && u.x < X.riverEnd && S.R() < 1 - Math.exp(-FORD * DT)) {
    alarm(S, `${u.name} heard in the river`)
  }
  if (u.x > X.mines - 3 && u.x < X.minesEnd + 3) {
    const m = mineNear(S, u.x - 2.2, u.x + 2.2, u.y, 2.2, u)
    if (m) blast(S, m)
  }
}
function mineNear(S, x0, x1, y, dy, u) {
  for (let c = Math.floor(x0) >> 2; c <= Math.floor(x1) >> 2; c++) {
    for (const m of S.w.cols[c] || []) {
      if (m.state !== 'live' || m.x < x0 || m.x > x1 || Math.abs(m.y - y) > dy) continue
      if (!u || hyp(m.x - u.x, m.y - u.y) < dy) return m
    }
  }
  return null
}
function blast(S, m) {
  m.state = 'blown'
  if (!S.quiet) S.fx.push({ kind: 'blast', x1: m.x, y1: m.y, t: S.t })
  const near = S.units.filter(u => u.present && !u.gone && hyp(u.x - m.x, u.y - m.y) < 9)
  near.sort((a, b) => hyp(a.x - m.x, a.y - m.y) - hyp(b.x - m.x, b.y - m.y))
  alarm(S, near.length ? `mine under the ${near[0].name}` : 'mine went off')
  for (const u of near) {
    if (hyp(u.x - m.x, u.y - m.y) < 3) { u.gone = true; u.hp = 0; say(S, `${u.name} destroyed`) }
    else for (let i = 0; i < 8; i++) wound(S, u)
  }
}
function alarm(S, why) {
  if (S.alarmed) return say(S, why)
  S.alarmed = true; S.tAlarm = S.t; S.deadline = Math.min(DAWN, S.t + REINFORCED)
  say(S, `${why}, alarm`)
}
function hurt(S, u, n) {
  if (!active(u)) return
  u.hp -= n
  if (u.hp <= 0) { u.hp = 0; u.down = true; say(S, `${u.name} down`) }
}
// A hit lands on the body, the legs or the tool, about 62, 23 and 15 times in a hundred.
function wound(S, u) {
  if (!active(u)) return
  const r = S.R()
  if (r < 0.62) return hurt(S, u, 1)
  const which = r < 0.85 ? 'legs' : 'tool'
  if (u.broken[which]) return hurt(S, u, 1)
  if (--u.parts[which] <= 0) { u.broken[which] = true; say(S, `${u.name}'s ${which === 'legs' ? 'legs' : u.tool} broken`) }
}

// ---------------------------------------------------------------- who can see whom

function zone(S, e) {
  if (e.onWall) return 'wall'
  if (e.room) return e.room
  return e.x < X.wall ? 'out' : 'yard'
}
// Rounds and eyes go through nothing solid: not the wall except at the open gate, not the
// control building, and inside the building only within one room.
export function los(S, a, b) {
  const za = zone(S, a), zb = zone(S, b)
  if (ROOMS.has(za) || ROOMS.has(zb)) return za === zb
  if (za !== 'out' && zb !== 'out') return !crosses(S.w.base, a, b)
  if (za === 'out' && zb === 'out') return true
  if (za === 'wall' || zb === 'wall') return true
  if (!S.gateOpen) return false
  const t = (X.wall - a.x) / (b.x - a.x), y = a.y + (b.y - a.y) * t
  return Math.abs(y - S.w.gy) < 7 && !crosses(S.w.base, a, b)
}
function inCrater(S, e) { return !e.moved && S.w.craters.some(c => hyp(e.x - c.x, e.y - c.y) < c.r + 3) }
// how much of a target shows: all of it standing, a quarter down in a crater, a third behind the parapet
function exposed(S, e) {
  if (e.onWall && e.kind) return 0.35
  if (inCrater(S, e)) return 0.25
  if (e.kind && e.pinned) return 0.6
  return 1
}

// Before the alarm the robots are only seen by chance. Each watcher picks a robot out at the
// hazard rate lambda(d), so over a step it is seen with probability 1 - exp(-lambda dt).
function watch(S) {
  if (S.alarmed) return lit(S)
  const eyes = S.guards.filter(g => alive(g) && (g.kind === 'sentry' || g.kind === 'room'))
  if (S.w.tower.alive) eyes.push(S.w.tower)
  for (const e of eyes) {
    const R = e.gun.see
    for (const u of S.units) {
      if (!active(u)) continue
      const d = hyp(u.x - e.x, u.y - e.y)
      if (d > 3.5 * R || !los(S, e, u)) continue
      if (e.kind === 'room' || S.R() < 1 - Math.exp(-hazard(d, R, inCrater(S, u), u.moved) * DT)) {
        u.seenUntil = S.t + 8
        return alarm(S, `${e.name} sees the ${u.name}`)
      }
    }
  }
}

// After the alarm the base fires flares, and every watcher's sight scale R grows to 0.4 of its gun's
// range. A robot is picked out by the same hazard, and once one watcher has it the others are told,
// for 8 seconds; a robot that fires gives itself away for 3.
function lit(S) {
  const eyes = S.guards.filter(g => alive(g) && g.state !== 'house' && g.state !== 'waiting')
  if (S.w.tower.alive) eyes.push(S.w.tower)
  eyes.push(...S.drones.filter(alive))
  for (const u of S.units) {
    if (!active(u) || u.seenUntil > S.t + 4) continue
    const still = inCrater(S, u)
    for (const e of eyes) {
      const R = 0.4 * e.gun.range, d = hyp(u.x - e.x, u.y - e.y)
      if (d > 3.5 * R || !los(S, e, u)) continue
      if (S.R() < 1 - Math.exp(-hazard(d, R, still, u.moved) * DT)) { u.seenUntil = S.t + 8; break }
    }
  }
}

// ---------------------------------------------------------------- the defence moving

function defenders(S) {
  const w = S.w
  for (const g of S.guards) {
    if (!alive(g)) continue
    if (g.kind === 'sentry' && !S.alarmed) {      // they walk the wall, and turn back at its ends or where they meet
      const other = S.guards.find(h => h !== g && h.kind === 'sentry' && alive(h))
      if (other && Math.abs(other.y - g.y) < APART + 1 && Math.sign(other.y - g.y) === g.dir) g.dir = -g.dir
      g.y += g.dir * 1.2 * DT; if (g.y < 50 || g.y > 510) g.dir = -g.dir
    }
    else if (g.kind === 'yard') {
      if (g.state === 'house' && S.alarmed && S.t > S.tAlarm + 5) g.state = 'going'
      if (g.state === 'going' && step2(g, X.wall + 6, g.post, 2)) {
        // up onto the wall, at the first spot along it that nobody else is standing on
        const taken = y => S.guards.some(h => h !== g && h.onWall && Math.abs(h.y - y) < APART)
        for (let k = 1; taken(g.post) && k < 20; k++) g.post += (k % 2 ? 1 : -1) * k * APART
        g.state = 'post'; g.onWall = true; g.x = X.wall + 1; g.y = g.post
      }
    } else if (g.kind === 'room' && g.room === 'control' && S.alarmed && !S.inner.phase) { g.room = 'hall'; g.x = 898; g.y = 262 }
    else if (g.kind === 'squad') {
      if (g.state === 'waiting' && S.alarmed && S.t > S.tAlarm + 45) {
        g.state = 'out'; g.x = X.wall - 6
        if (g.id === S.guards.find(h => h.kind === 'squad').id) say(S, 'four guards out of the north door')
      }
      if (g.state === 'out') squad(S, g)
    }
  }
  if (S.alarmed && !S.drones.length && S.t >= S.tAlarm + 30) {
    for (let i = 0; i < 4; i++) S.drones.push({ kind: 'drone', name: 'drone', x: w.door.x - 2 - (i % 2) * 7, y: w.door.y + i * 7, hp: 6, max: 6,
      r: 0.3, gun: GUNS.drone, acc: 0, fired: -99, shotAt: -99, pinned: false, moved: false, v: 0 })
    say(S, 'four drones out')
  }
  for (const d of S.drones) {
    if (!alive(d)) continue
    const t = nearestRobot(S, d, false)
    if (t && t.d > 45) { d.x += (t.u.x - d.x) / t.d * 2.2 * DT; d.y += (t.u.y - d.y) / t.d * 2.2 * DT }
  }
}
function step2(g, x, y, v) {
  const d = hyp(x - g.x, y - g.y)
  if (d <= v * DT) { g.x = x; g.y = y; return true }
  g.x += (x - g.x) / d * v * DT; g.y += (y - g.y) / d * v * DT
  return false
}
// The squad goes for the nearest robot it knows of, and gets into a crater when it is fired on.
function squad(S, g) {
  if (g.pinned && !inCrater(S, g)) {
    let c = null, cd = 30
    for (const k of S.w.craters) { const d = hyp(k.x - g.x, k.y - g.y) - k.r; if (d < cd) { cd = d; c = k } }
    if (c) { const a = g.id * 1.7; return void step2(g, c.x + Math.cos(a) * c.r * 0.6, c.y + Math.sin(a) * c.r * 0.6, 1.8) }
  }
  const t = nearestRobot(S, g, false)
  if (t && (t.d > 110 || !los(S, g, t.u))) step2(g, t.u.x, t.u.y, 1.5)
}
function nearestRobot(S, e, sight) {
  let best = null, bd = Infinity
  for (const u of S.units) {
    if (!active(u) || zone(S, u) !== 'out') continue
    const d = hyp(u.x - e.x, u.y - e.y)
    if (d < bd && (!sight || los(S, e, u))) { bd = d; best = u }
  }
  return best && { u: best, d: bd }
}

// ---------------------------------------------------------------- the fighting

function combat(S) {
  const T = S.w.tower, robots = S.units.filter(active)
  const foes = [...S.guards.filter(g => alive(g) && g.state !== 'house' && g.state !== 'waiting'), ...S.drones.filter(alive)]
  for (const e of [...robots, ...foes, T]) if (S.t - e.shotAt > 1.5) e.pinned = false
  const sh = S.U.shield
  if (active(sh)) {   // the shield turns its plate to the nearest gun it can see
    let best = T.alive ? T : null, bd = T.alive ? hyp(T.x - sh.x, T.y - sh.y) : Infinity
    for (const f of foes) { const d = hyp(f.x - sh.x, f.y - sh.y); if (d < bd && los(S, sh, f)) { bd = d; best = f } }
    if (best) sh.facing = Math.atan2(best.y - sh.y, best.x - sh.x)
  }
  if (!S.alarmed) return
  for (const u of robots) if (u.gun && !u.broken.tool) robotFire(S, u, foes)
  if (T.alive) fireAtNearest(S, T, robots, u => zone(S, u) === 'out' || u.onWall)
  for (const g of foes) fireAtNearest(S, g, robots, g.kind === 'drone' ? u => zone(S, u) === 'out' : () => true)
}
function fireAtNearest(S, a, robots, ok) {
  let t = null, td = a.gun.range
  for (const u of robots) {
    if (!ok(u) || !(u.seenUntil > S.t)) continue
    const d = hyp(u.x - a.x, u.y - a.y)
    if (d < td && los(S, a, u)) { td = d; t = u }
  }
  if (!t) return
  for (let n = poisson(S.R, a.gun.rate * DT); n > 0; n--) shot(S, a, t, 1)
}
function robotFire(S, u, foes) {
  const gun = u.gun, T = S.w.tower
  if (u.key === 'gunner' && u.ammo <= 0) return
  let t = null, top = -Infinity
  for (const f of foes) {
    if (u.key === 'lurker' && f.kind !== 'squad' && f.kind !== 'drone') continue
    const d = hyp(f.x - u.x, f.y - u.y)
    if (d > gun.range || (d > ROBOT_SIGHT && S.t - f.fired > 2) || !los(S, u, f)) continue
    const v = (S.t - f.fired < 2 ? 100 : 0) - d
    if (v > top) { top = v; t = f }
  }
  // the gunner keeps the tower's head down while it stands, unless something is shooting at it up close
  if (u.key === 'gunner' && u.phase === 'post' && T.alive && hyp(u.x - T.x, u.y - T.y) < gun.range && !(t && hyp(t.x - u.x, t.y - u.y) < 60)) {
    if (!u.firing) { u.firing = true; say(S, 'gunner firing on the tower') }
    u.ammo -= DT; u.fired = S.t; u.seenUntil = Math.max(u.seenUntil, S.t + 3); T.pinned = true; T.shotAt = S.t
    if (!S.quiet) S.fx.push({ kind: 'shot', x1: u.x, y1: u.y, x2: T.x, y2: T.y, hit: false, t: S.t })
    // now and then a round goes in through the tower's 3 cm slit
    const n = poisson(S.R, gun.rate * DT), p = pHit(0.03, gun.theta / 1000 * hyp(u.x - T.x, u.y - T.y))
    for (let i = 0; i < n; i++) if (S.R() < p) { T.alive = false; say(S, 'tower down (gunner)'); break }
    if (u.ammo <= 0) say(S, 'gunner out of ammunition')
    return
  }
  if (!t) return
  if (u.key === 'gunner') { u.ammo -= DT; if (u.ammo <= 0) say(S, 'gunner out of ammunition') }
  const ambush = u.key === 'lurker' && u.phase === 'post' && S.t - (u.first ??= S.t) < 6
  for (let n = poisson(S.R, gun.rate * DT); n > 0; n--) shot(S, u, t, ambush ? 0.6 : 1)
}

// One round from a at t. Its scatter at range d is theta * d (doubled if a is pinned down), and
// the target's own movement adds kappa * v; the shield's plate may be in the way first.
function shot(S, a, t, spread) {
  a.fired = S.t; S.shots++
  if (a.key) a.seenUntil = Math.max(a.seenUntil, S.t + 3)
  const m = (a.pinned ? 2 : 1) * spread, th = a.gun.theta / 1000 * m
  const sh = S.U.shield
  if (t.key && t !== sh && active(sh) && los(S, a, sh)) {
    const dx = t.x - a.x, dy = t.y - a.y, L = hyp(dx, dy), along = ((sh.x - a.x) * dx + (sh.y - a.y) * dy) / L
    if (along > 1 && along < L - 1.5) {
      const off = ((sh.x - a.x) * dy - (sh.y - a.y) * dx) / L
      if (S.R() < pBlock(off, Math.max(0.05, th * along))) return strike(S, a, sh, true)
    }
  }
  const d = hyp(t.x - a.x, t.y - a.y), sigma = hyp(th * d, KAPPA * (t.v || 0))
  const hit = S.R() < pHit(t.r * Math.sqrt(exposed(S, t)), sigma)
  t.shotAt = S.t; t.pinned = true
  if (!S.quiet) S.fx.push({ kind: 'shot', x1: a.x, y1: a.y, x2: t.x, y2: t.y, hit, t: S.t })
  if (hit) strike(S, a, t, false)
}
function strike(S, a, t, plate) {
  S.hits++
  t.shotAt = S.t; t.pinned = true
  if (plate && !S.quiet) S.fx.push({ kind: 'shot', x1: a.x, y1: a.y, x2: t.x, y2: t.y, hit: true, t: S.t })
  if (!t.key) {
    if (--t.hp === 0) say(S, `${t.name} down (${a.name})`)
    return
  }
  // the shield's plate turns four rounds in five that strike it within 75 degrees of square on
  if (t.key === 'shield' && !t.broken.tool) {
    const ang = Math.atan2(a.y - t.y, a.x - t.x), off = Math.abs(((ang - t.facing) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI)
    if (off < 1.31 && S.R() < 0.8) return
  }
  if (t.armour && S.R() < t.armour) return
  wound(S, t)
}

// ---------------------------------------------------------------- inside: doors, rooms, stairs, a console

function interior(S) {
  if (S.over) return
  const I = S.inner, U = S.U, Hd = U.hands, Wk = U.walker, C = U.climber, b = S.w.base, end = S.p.len
  const clear = room => !S.guards.some(g => alive(g) && g.room === room)
  if (!I.phase) {
    let front = -1
    for (const u of S.units) if (u.order === 'column' && active(u)) front = Math.max(front, u.s)
    const near = end - 2 * SPACING - 3                       // close enough to the door, the two of them one behind the other
    if (!S.gateOpen || front < end - 6) return
    if (!Hd.present) return fail(S, 'nobody to work the console')
    if (!active(Hd) || Hd.order !== 'column' || Hd.s < near) return
    if (active(Wk) && Wk.order === 'column' && Wk.s >= near) {
      Object.assign(I, { phase: 'door', timer: 8, who: Wk }); Wk.order = 'task'; Hd.order = 'carried'
      say(S, 'walker at the door')
    } else if (!usable(S, Wk)) {
      if (!usable(S, C)) return fail(S, 'nobody left to carry the small one')
      if (active(C) && C.x > X.wall && !C.onWall) {
        Object.assign(I, { phase: 'fetch', timer: 0, who: C }); C.order = 'task'; Hd.order = 'carried'
        say(S, 'no walker, climber carrying the small one up the outside')
      }
    }
    return
  }
  const who = I.who
  if (!active(who) || !active(Hd)) {
    if (who.room || Hd.room) return fail(S, `${!active(Hd) ? 'small one' : who.name} down inside the building`)
    return
  }
  const put = (x, y, room) => { who.x = x; who.y = y; who.room = room; Hd.x = x - 5; Hd.y = y + 4; Hd.room = room }
  const via = (pts, f) => at(line(pts), f * line(pts).len)
  switch (I.phase) {
    case 'door':
      put(b.door.x - 2, b.door.y, null)
      if (!who.broken.legs && (I.timer -= DT) <= 0) { I.phase = 'hall'; put(b.door.x + 8, b.door.y, 'hall'); say(S, 'walker in the hall') }
      break
    case 'hall':
      if (clear('hall')) { I.phase = 'stairs'; I.timer = 15; say(S, 'hall clear, up the stairs') }
      break
    case 'stairs': {
      const q = via([{ x: b.door.x + 8, y: b.door.y }, b.stairs, { x: 936, y: 300 }], 1 - I.timer / 15)
      put(q.x, q.y, I.timer > 7 ? 'hall' : 'upper')
      if ((I.timer -= DT) <= 0) { I.phase = 'upper'; put(936, 300, 'upper') }
      break
    }
    case 'upper':
      if (clear('upper')) { I.phase = 'door2'; I.timer = 8 }
      break
    case 'door2':
      if ((I.timer -= DT) <= 0) { I.phase = 'control'; put(b.inner.x, b.inner.y - 6, 'control'); say(S, 'walker in the control room') }
      break
    case 'fetch':
      if (go(S, who, b.door.x - 3, b.door.y)) { I.phase = 'outside'; I.timer = 45 }
      break
    case 'outside': {
      const q = via([b.door, { x: b.x + 2, y: b.y - 4 }, { x: b.console.x, y: b.y - 4 }], 1 - I.timer / 45)
      put(q.x, q.y, null)
      if ((I.timer -= DT) <= 0) { I.phase = 'control'; put(b.console.x - 4, b.console.y + 8, 'control'); say(S, 'small one in through a window') }
      break
    }
    case 'control':
      if (clear('control')) { I.phase = 'console'; I.timer = 30; say(S, 'small one at the console') }
      break
    case 'console':
      Hd.x = b.console.x; Hd.y = b.console.y
      if (Hd.broken.tool) return fail(S, 'small one\u2019s hands broken')
      if ((I.timer -= DT) <= 0) { S.over = S.won = true; say(S, 'base shut down') }
      break
  }
}

// ---------------------------------------------------------------- how a night ends

function end(S) {
  if (S.over) return
  const U = S.U, Hd = U.hands
  if (Hd.present && Hd.gone) return fail(S, 'small one destroyed')
  if (Hd.present && Hd.down && !active(U.mechanic)) return fail(S, 'small one down, nobody to repair it')
  if (S.t >= S.deadline) return fail(S, S.alarmed ? 'base reinforced' : 'dawn')
  if (!S.units.some(active)) return fail(S, 'nothing left')
}
function fail(S, why) { if (!S.over) { S.over = true; S.won = false; S.why = why; say(S, why) } }
function say(S, text) { S.log.push({ t: S.t, text }) }

// ---------------------------------------------------------------- a firefight on its own

// a against b, d metres apart on open ground, everyone standing and firing at once at a live
// enemy picked at random, with the same pHit and the same Poisson rounds as the night. This is
// what Lanchester's square law assumes, so ten.mjs can set the two side by side. A side is
// { n, hp, r, gun }: how many, hits each can take, how big a target, which gun.
export function firefight(seed, A, B, d) {
  const R = mulberry32(seed)
  const hp = [Array(A.n).fill(A.hp), Array(B.n).fill(B.hp)], side = [A, B]
  let t = 0
  const live = k => hp[k].reduce((n, h) => n + (h > 0), 0)
  while (live(0) && live(1) && t < 3600) {
    t += DT
    const hits = [[], []]
    for (const k of [0, 1]) {
      const o = side[k], e = side[1 - k], p = pHit(e.r, o.gun.theta / 1000 * d)
      const targets = hp[1 - k].map((h, i) => h > 0 ? i : -1).filter(i => i >= 0)
      for (const h of hp[k]) if (h > 0) for (let n = poisson(R, o.gun.rate * DT); n > 0; n--) {
        if (R() < p) hits[1 - k].push(targets[Math.floor(R() * targets.length)])
      }
    }
    for (const k of [0, 1]) for (const i of hits[k]) hp[k][i]--
  }
  const strength = k => hp[k].reduce((n, h) => n + Math.max(0, h), 0) / side[k].hp
  return { a: live(0), b: live(1), sa: strength(0), sb: strength(1), t }
}

// What Lanchester's square law predicts for the same fight: with alpha = rate * p / hp the rate
// one of a's kills b, and beta the same for b, the side with the larger alpha A^2 or beta B^2
// wins, with sqrt(A^2 - (beta / alpha) B^2) left, after artanh(...) / sqrt(alpha beta) seconds.
export function lanchester(A, B, d) {
  const al = A.gun.rate * pHit(B.r, A.gun.theta / 1000 * d) / B.hp
  const be = B.gun.rate * pHit(A.r, B.gun.theta / 1000 * d) / A.hp
  const g = Math.sqrt(al * be), fa = al * A.n * A.n, fb = be * B.n * B.n
  if (fa >= fb) return { a: Math.sqrt(A.n * A.n - be / al * B.n * B.n), b: 0, t: Math.atanh(B.n * Math.sqrt(be / al) / A.n) / g, alpha: al, beta: be }
  return { a: 0, b: Math.sqrt(B.n * B.n - al / be * A.n * A.n), t: Math.atanh(A.n * Math.sqrt(al / be) / B.n) / g, alpha: al, beta: be }
}
