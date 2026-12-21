// Ten machines and one base, on one night: the world, the plan and the dice.
// Nothing in this file draws. main.js draws it, and node ten.mjs runs it
// a few thousand times without a screen. The same seed gives the same night.

export const W = 1000, H = 560, DT = 0.2        // metres, metres, seconds a step
export const X = { tree: 72, field: 84, fieldEnd: 296, river: 310, riverEnd: 350,
                   mines: 380, minesEnd: 520, wall: 800 }

const SENSORS = 34, SENSOR_R = 18, SPOT = 0.6   // a heavy machine inside a ring is felt, 0.6 a second
const FORD = 0.004                               // one wading the river is heard, 0.004 a second
const MINES = 160, CRATERS = 10
const NIGHT_SIGHT = 110, ALARM_SIGHT = 260       // how far the tower sees, before and after the alarm
const TOWER_RATE = 6, TOWER_HIT = 0.35           // rounds a second, and the chance one hits up close
const PATROL = 4, PATROL_DELAY = 30
const REINFORCED = 480, DAWN = 1500              // seconds: after the alarm, and after dusk
const SPACING = 6

export const ROSTER = [
  { key: 'scout',    name: 'scout',     hp: 4,  speed: 2.4, weight: 1, job: 'finds a way between the sensors' },
  { key: 'diver',    name: 'diver',     hp: 6,  speed: 1.5, weight: 2, job: 'cuts the bars of the culvert under water' },
  { key: 'sapper',   name: 'sapper',    hp: 8,  speed: 1.2, weight: 2, job: 'lifts the mines out of one lane' },
  { key: 'shield',   name: 'shield',    hp: 90, speed: 1.2, weight: 4, job: 'walks in front and takes the fire' },
  { key: 'lurker',   name: 'lurker',    hp: 20, speed: 1.4, weight: 3, job: 'waits in a crater for the patrol' },
  { key: 'climber',  name: 'climber',   hp: 10, speed: 1.4, weight: 2, job: 'carries a launcher up the wall' },
  { key: 'gunner',   name: 'gunner',    hp: 30, speed: 1.2, weight: 4, job: 'has ninety seconds of ammunition' },
  { key: 'mechanic', name: 'mechanic',  hp: 12, speed: 1.4, weight: 2, job: 'mends the others' },
  { key: 'walker',   name: 'walker',    hp: 25, speed: 1.5, weight: 3, job: 'can climb stairs and open doors' },
  { key: 'hands',    name: 'small one', hp: 3,  speed: 1.6, weight: 1, job: 'carries nothing' },
]
const START = { scout: 66, diver: 60, sapper: 54, shield: 60, gunner: 54, walker: 48,
                hands: 42, mechanic: 36, climber: 30, lurker: 24 }

const hyp = Math.hypot
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const active = u => u.present && !u.gone && !u.down

function mulberry32(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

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
  const hold = { x: 650, y: clamp((cy + gy) / 2, 120, 440), r: 16 }
  const gun = { x: 606, y: clamp(hold.y + 74, 30, 530), r: 10 }
  const door = { x: X.wall - 4, y: 30 }                     // the patrol comes out here
  const lurk = { x: 0, y: 0, r: 9 }                          // on the patrol's way, out of the tower's sight
  for (let f = 0.4; f < 0.9; f += 0.02) {
    lurk.x = door.x + f * (hold.x - door.x); lurk.y = door.y + f * (hold.y - door.y)
    if (hyp(lurk.x - X.wall - 6, lurk.y - gy + 24) > NIGHT_SIGHT + 25) break
  }
  const craters = [hold, gun, lurk]
  for (let n = 0; craters.length < 3 + CRATERS && n < 500; n++) {
    const c = { x: 545 + R() * 220, y: 20 + R() * (H - 40), r: 5 + R() * 6 }
    if (craters.every(d => hyp(c.x - d.x, c.y - d.y) > c.r + d.r + 8)) craters.push(c)
  }
  const trees = Array.from({ length: 70 }, () => ({ x: 4 + R() * 56, y: 6 + R() * (H - 12), r: 2 + R() * 2.5 }))
  return { y0, cy, gy, sensors, mines, cols, craters, hold, gun, lurk, door, trees, bars: 4,
           tower: { x: X.wall + 6, y: gy - 24, alive: true, acc: 0, suppressed: false },
           climb: { x: X.wall - 5, y: gy + 125 },
           base: { x: 868, y: 180, w: 100, h: 150, door: { x: 868, y: 255 }, stairs: { x: 904, y: 300 },
                   inner: { x: 944, y: 250 }, console: { x: 956, y: 214 } } }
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
    ...r, id: i + 1, present: team.includes(r.key), max: r.hp, down: false, gone: false,
    x: 0, y: w.y0, s: START[r.key], order: 'column', phase: '', timer: 0, acc: 0, moved: false, onWall: false,
    missiles: 2, ammo: 90, patient: null }))
  const U = Object.fromEntries(units.map(u => [u.key, u]))
  for (const key of ['scout', 'diver', 'sapper']) { U[key].order = 'lead'; U[key].phase = 'go' }
  const a = { x: X.tree, y: w.y0 }, b = { x: X.river - 4, y: w.cy }
  const way = U.scout.present ? findWay(w.sensors, a, b) : [a, b]
  const pts = [{ x: 0, y: w.y0 }, ...way, { x: X.riverEnd + 4, y: w.cy }, { x: X.minesEnd + 2, y: w.cy },
               { x: w.hold.x, y: w.hold.y }, { x: X.wall - 6, y: w.gy }, { x: X.wall + 12, y: w.gy }, w.base.door]
  const p = line(pts), n = pts.length, bank = p.L[way.length]
  const k = { tree: X.tree, bank, culvert: bank + 24, mines: bank + (X.mines - b.x), minesEnd: bank + (X.minesEnd - b.x),
              hold: p.L[n - 4], gate: p.L[n - 3], gateIn: p.L[n - 2], end: p.len }
  const S = { seed, R, w, p, k, way, units, U, t: 0, log: [], fx: [], drones: [], quiet: false,
              alarmed: false, tAlarm: null, deadline: DAWN, pathMarked: false, culvertOpen: false, laneClear: false,
              assault: false, tAssault: null, advance: false, gateOpen: false, holdS: 0, parked: 0,
              inner: { phase: '', timer: 0, who: null }, over: false, won: false, why: '' }
  for (const u of units) place(S, u)
  const n10 = units.filter(u => u.present).length
  say(S, n10 === 10 ? 'ten machines wait at the treeline' : `${words[n10]} machine${n10 === 1 ? '' : 's'} wait${n10 === 1 ? 's' : ''} at the treeline`)
  return S
}
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export function step(S) {
  if (S.over) return S
  S.t += DT
  for (const u of S.units) { u.px = u.x; u.py = u.y }
  plan(S)
  for (const u of S.units) if (active(u)) act(S, u)
  moveColumn(S)
  interior(S)
  for (const u of S.units) {
    u.moved = u.x !== u.px || u.y !== u.py
    if (active(u) && u.moved) feel(S, u)
  }
  fight(S)
  defend(S)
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

function plan(S) {
  const U = S.U, k = S.k
  if (!S.pathMarked && !active(U.scout)) S.pathMarked = true
  let front = -Infinity
  for (const u of S.units) if (u.order === 'column' && active(u)) front = Math.max(front, u.s)

  if (!S.assault && front >= k.hold - 1) {
    S.assault = true; S.tAssault = S.t
    say(S, 'the column reaches the big crater, out of the tower\u2019s sight')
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
      say(S, up ? 'the column goes for the gate with the tower still firing' : 'the column goes for the gate')
    }
  }
  if (S.advance && !S.gateOpen && front >= k.gate - 3 && !usable(S, U.climber)) {
    const Wk = U.walker
    if (active(Wk) && Wk.order === 'column') { Wk.order = 'free'; Wk.phase = 'force'; Wk.timer = 0; say(S, 'the walker goes to work on the gate') }
    else if (!usable(S, Wk)) return fail(S, 'nobody is left who can open the gate')
  }

  let hold = S.p.len
  if (!S.pathMarked) hold = active(U.scout) ? Math.max(k.tree, U.scout.s - 30) : k.tree
  else if (!S.culvertOpen && usable(S, U.diver)) hold = k.bank - 6
  const sp = U.sapper
  if (usable(S, sp) && !S.laneClear) hold = Math.min(hold, sp.phase === 'go' ? k.mines - 6 : Math.max(sp.s - 8, k.mines - 6))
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
    if (lead(S, u, Infinity, S.k.bank)) { S.pathMarked = true; say(S, 'the scout is through the sensors and has marked a way'); idle(u) }
    for (const s of S.w.sensors) if (!s.known && hyp(s.x - u.x, s.y - u.y) < 34) s.known = true
  },
  diver(S, u) {
    const sc = S.U.scout
    if (u.phase === 'go') {
      if (lead(S, u, active(sc) && !S.pathMarked ? sc.s - 10 : Infinity, S.k.culvert)) {
        u.phase = 'cut'; u.timer = 6 + 4 * S.R(); say(S, 'the diver is at the culvert, under water')
      }
    } else if (u.phase === 'cut' && (u.timer -= DT) <= 0) {
      if (--S.w.bars > 0) u.timer = 6 + 4 * S.R()
      else { S.culvertOpen = true; say(S, 'the diver cuts the last bar, and the culvert is open'); idle(u) }
    }
  },
  sapper(S, u) {
    const k = S.k, sc = S.U.scout
    if (u.phase === 'go') {
      let cap = active(sc) && !S.pathMarked ? sc.s - 16 : Infinity
      if (!S.culvertOpen && usable(S, S.U.diver)) cap = Math.min(cap, k.bank - 1)
      if (lead(S, u, cap, k.mines - 1)) { u.phase = 'sweep'; say(S, 'the sapper starts on the mines') }
    } else if (u.phase === 'lift') {
      if ((u.timer -= DT) <= 0) {
        if (S.R() < 0.02) blast(S, u.mine)
        else { u.mine.state = 'lifted'; say(S, 'the sapper lifts a mine') }
        u.phase = 'sweep'
      }
    } else if (u.phase === 'sweep') {
      const m = mineNear(S, u.x - 1, u.x + 2.5, u.y, 4)
      if (m) { u.phase = 'lift'; u.mine = m; u.timer = 4 + 3 * S.R() }
      else if (lead(S, u, Infinity, k.minesEnd)) { S.laneClear = true; say(S, 'the lane through the mines is clear'); idle(u) }
    }
  },
  gunner(S, u) {
    if (u.phase === 'to post' && go(S, u, S.w.gun.x, S.w.gun.y)) { u.phase = 'post'; say(S, 'the gunner settles into a crater facing the tower') }
  },
  lurker(S, u) {
    if (u.phase === 'to post' && go(S, u, S.w.lurk.x, S.w.lurk.y)) { u.phase = 'post'; say(S, 'the lurker settles into a crater on the north side and waits') }
  },
  climber(S, u) {
    const w = S.w, T = w.tower
    switch (u.phase) {
      case 'to wall':    // around, through a point well out of the tower's sight
        if (go(S, u, w.climb.x - 100, w.climb.y)) u.phase = 'along'
        break
      case 'along':
        if (go(S, u, w.climb.x, w.climb.y)) { u.phase = 'climb'; u.timer = 20; u.onWall = true; say(S, 'the climber starts up the wall') }
        break
      case 'climb':
        u.x = w.climb.x + 5 * (1 - u.timer / 20)
        if ((u.timer -= DT) <= 0) { u.phase = 'haul'; u.timer = 12; say(S, 'the climber is on the wall, pulling the launcher up after it') }
        break
      case 'haul': if ((u.timer -= DT) <= 0) { u.phase = T.alive ? 'aim' : 'drop'; u.timer = T.alive ? 5 : 8 } break
      case 'reload': if ((u.timer -= DT) <= 0) { u.phase = T.alive ? 'aim' : 'drop'; u.timer = T.alive ? 5 : 8 } break
      case 'aim':
        if ((u.timer -= DT) > 0) break
        u.missiles--
        alarm(S, 'the climber fires at the tower')
        if (!S.quiet) S.fx.push({ kind: 'missile', x1: u.x, y1: u.y, x2: T.x, y2: T.y, t: S.t })
        if (S.R() < 0.8) { T.alive = false; say(S, 'the tower is down') }
        else say(S, 'the missile misses the tower')
        if (T.alive && u.missiles > 0) { u.phase = 'reload'; u.timer = 12 } else { u.phase = 'drop'; u.timer = 8 }
        break
      case 'drop':
        if ((u.timer -= DT) <= 0) { u.onWall = false; u.x = X.wall + 8; u.phase = 'to gate'; say(S, 'the climber drops down inside the wall') }
        break
      case 'to gate':
        if (S.gateOpen) park(S, u)
        else if (go(S, u, X.wall + 8, w.gy + 6)) { u.phase = 'open'; u.timer = 10 }
        break
      case 'open':
        if (S.gateOpen) park(S, u)
        else if ((u.timer -= DT) <= 0) { S.gateOpen = true; say(S, 'the climber opens the gate from inside'); park(S, u) }
        break
    }
  },
  walker(S, u) {
    if (u.phase !== 'force') return
    const g = at(S.p, S.k.gate)
    if (S.gateOpen) { u.order = 'column'; u.phase = ''; u.s = S.k.gate; return }
    if (u.timer > 0 || go(S, u, g.x, g.y)) {
      if ((u.timer += DT) >= 25) { S.gateOpen = true; say(S, 'the walker forces the gate'); u.order = 'column'; u.phase = ''; u.s = S.k.gate }
    }
  },
}

// The mechanic goes to whoever is worst off, gets the fallen back up, and otherwise walks at the back.
function mend(S, u) {
  const wants = t => t.present && !t.gone && (t.down || t.hp < t.max * 0.8) && reach(S, u, t)
  if (u.patient && !wants(u.patient)) u.patient = null
  if (!u.patient) {
    let best = null, top = 0
    for (const t of S.units) {
      if (t === u || !t.present || t.gone || !(t.down || t.hp < t.max * 0.5) || !reach(S, u, t)) continue
      const d = hyp(t.x - u.x, t.y - u.y)
      if (d > 300) continue
      const v = (t.down ? 100 : 0) + (IMPORTANT[t.key] || 2) + 10 * (1 - t.hp / t.max) - d / 50
      if (v > top) { top = v; best = t }
    }
    if (best) { u.patient = best; u.timer = 0; if (u.order === 'column' || u.order === 'park') u.order = 'free' }
  }
  const t = u.patient
  if (t) {
    const tx = t.onWall ? X.wall - 4 : t.x, ty = t.y
    if (hyp(tx - u.x, ty - u.y) > 2.5) return go(S, u, tx, ty)
    if (!t.down) return void (t.hp = Math.min(t.max, t.hp + 1.5 * DT))
    if ((u.timer += DT) >= 25) { t.down = false; t.hp = Math.ceil(t.max * 0.3); u.timer = 0; say(S, `the mechanic gets the ${t.name} going again`) }
    return
  }
  if (u.order !== 'free') return u.order === 'park' ? go(S, u, u.tx, u.ty) : undefined
  let tail = Infinity
  for (const c of S.units) if (c.order === 'column' && active(c)) tail = Math.min(tail, c.s)
  if (tail === Infinity) return park(S, u)
  const q = at(S.p, tail - SPACING)
  if (go(S, u, q.x, q.y)) { u.order = 'column'; u.s = Math.max(0, tail - SPACING) }
}
const IMPORTANT = { hands: 30, walker: 15, climber: 12, shield: 10, gunner: 6 }
const reach = (S, u, t) => t.x < 866 && ((u.x < X.wall) === (t.x < X.wall || t.onWall) || S.gateOpen)

function idle(u) { u.order = 'idle'; u.phase = '' }
function rejoin(S, u) {
  let tail = Infinity
  for (const c of S.units) if (c.order === 'column' && active(c)) tail = Math.min(tail, c.s)
  if (tail === Infinity || tail > u.s) u.order = 'column'
}
function park(S, u) {
  const n = S.parked++
  u.order = 'park'; u.phase = ''
  u.tx = 822 + (n % 3) * 9; u.ty = S.w.gy + 16 + Math.floor(n / 3) * 9
}

// ---------------------------------------------------------------- moving

function pace(S, u) {
  if (u.x > X.river && u.x < X.riverEnd) return u.key === 'diver' ? 1 : S.culvertOpen ? 0.6 : 0.35
  if (u.key === 'scout' && u.order === 'lead' && u.x > X.field && u.x < X.fieldEnd) return 0.6
  if (u.key === 'sapper' && u.phase === 'sweep') return 0.6
  return 1
}
function place(S, u) { const q = at(S.p, u.s); u.x = q.x; u.y = q.y }

function lead(S, u, cap, target) {
  const ns = Math.min(u.s + u.speed * pace(S, u) * DT, cap, target)
  if (ns > u.s) { u.s = ns; place(S, u) }
  return u.s >= target - 1e-9
}

function moveColumn(S) {
  const col = S.units.filter(u => u.order === 'column' && active(u)).sort((a, b) => b.s - a.s)
  let ahead = Infinity
  for (const u of col) {
    const ns = Math.min(u.s + u.speed * pace(S, u) * DT, S.holdS, ahead - SPACING)
    if (ns > u.s) { u.s = ns; place(S, u) }
    ahead = u.s
    if (S.gateOpen && u.s >= S.k.gateIn + 2 && u.key !== 'walker' && u.key !== 'hands') park(S, u)
  }
}

// Straight to a point, except that the only way through the wall is the gate.
function go(S, u, tx, ty) {
  const gy = S.w.gy, inside = u.x > X.wall, there = tx > X.wall
  let fx = tx, fy = ty, final = true
  if (inside !== there && !u.onWall) {
    if (!S.gateOpen) return false
    const nx = inside ? X.wall + 8 : X.wall - 6
    if (Math.abs(u.y - gy) > 0.5 || Math.abs(u.x - nx) > 0.5) { fx = nx; fy = gy }
    else { fx = inside ? X.wall - 6 : X.wall + 8; fy = gy }
    final = false
  }
  const d = hyp(fx - u.x, fy - u.y), v = u.speed * pace(S, u) * DT
  if (d <= v) { u.x = fx; u.y = fy; return final }
  u.x += (fx - u.x) / d * v; u.y += (fy - u.y) / d * v
  return false
}

// ---------------------------------------------------------------- what the ground does to them

function feel(S, u) {
  if (u.weight < 2) return
  if (!S.alarmed && u.x > X.field - SENSOR_R && u.x < X.fieldEnd + SENSOR_R) {
    for (const s of S.w.sensors) if (hyp(u.x - s.x, u.y - s.y) < s.r && S.R() < SPOT * DT) {
      s.tripped = s.known = true
      return alarm(S, `the ${u.name} sets off a sensor`)
    }
  }
  if (!S.alarmed && !S.culvertOpen && u.key !== 'diver' && u.x > X.river && u.x < X.riverEnd && S.R() < FORD * DT) {
    alarm(S, `something on the bank hears the ${u.name} wading the river`)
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
  alarm(S, near.length ? `a mine goes off under the ${near.sort((a, b) => hyp(a.x - m.x, a.y - m.y) - hyp(b.x - m.x, b.y - m.y))[0].name}` : 'a mine goes off')
  for (const u of near) {
    if (hyp(u.x - m.x, u.y - m.y) < 3) { u.gone = true; u.hp = 0; say(S, `the ${u.name} is destroyed`) }
    else hurt(S, u, 8)
  }
}
function alarm(S, why) {
  if (S.alarmed) return say(S, why)
  S.alarmed = true; S.tAlarm = S.t; S.deadline = Math.min(DAWN, S.t + REINFORCED)
  say(S, `${why}, and the alarm goes up`)
}
function hurt(S, u, n) {
  if (!active(u)) return
  u.hp -= n
  if (u.hp <= 0) { u.hp = 0; u.down = true; say(S, `the ${u.name} is down`) }
}
const cover = (S, u) => !u.moved && S.w.craters.some(c => hyp(u.x - c.x, u.y - c.y) < c.r + 3)
const outside = u => active(u) && (u.x < X.wall - 1 || u.onWall)

// ---------------------------------------------------------------- the defence

function defend(S) {
  const T = S.w.tower
  if (T.alive) {
    const sight = S.alarmed ? ALARM_SIGHT : NIGHT_SIGHT
    let best = null, bd = sight
    for (const u of S.units) if (outside(u)) { const d = hyp(u.x - T.x, u.y - T.y); if (d < bd) { bd = d; best = u } }
    if (best && !S.alarmed) alarm(S, `the tower sees the ${best.name}`)
    if (best) {
      for (T.acc += TOWER_RATE * DT; T.acc >= 1; T.acc--) towerShot(S, T, best, bd)
    } else T.acc = 0
  }
  if (S.alarmed && !S.drones.length && S.t >= S.tAlarm + PATROL_DELAY) {
    for (let i = 0; i < PATROL; i++) S.drones.push({ x: S.w.door.x - 2, y: S.w.door.y + i * 5, hp: 6, acc: 0 })
    say(S, 'a patrol of four drones comes out of the north door')
  }
  for (const d of S.drones) if (d.hp > 0) drone(S, d)
}
function towerShot(S, T, u, d) {
  const sh = S.U.shield
  if (sh !== u && active(sh) && between(T, sh, u) && S.R() < 0.85) return shot(S, T, sh, true)
  const p = TOWER_HIT * Math.max(0.15, 1 - d / 420) * (T.suppressed ? 0.3 : 1) * (cover(S, u) ? 0.25 : 1)
  shot(S, T, u, S.R() < p)
}
function between(T, s, u) {   // is s standing in the line of fire from T to u?
  const dx = u.x - T.x, dy = u.y - T.y, L = hyp(dx, dy), f = ((s.x - T.x) * dx + (s.y - T.y) * dy) / (L * L)
  return f > 0 && f * L < L - 2 && hyp(T.x + f * dx - s.x, T.y + f * dy - s.y) < 5
}
function shot(S, from, u, hit) {
  if (!S.quiet) S.fx.push({ kind: 'shot', x1: from.x, y1: from.y, x2: u.x, y2: u.y, hit, t: S.t })
  if (hit) hurt(S, u, 1)
}
function drone(S, d) {
  let best = null, bd = Infinity
  for (const u of S.units) if (outside(u) && !u.onWall) { const dd = hyp(u.x - d.x, u.y - d.y); if (dd < bd) { bd = dd; best = u } }
  if (!best) return
  if (bd > 45) { d.x += (best.x - d.x) / bd * 2.2 * DT; d.y += (best.y - d.y) / bd * 2.2 * DT }
  if (bd < 70) for (d.acc += 2 * DT; d.acc >= 1; d.acc--) shot(S, d, best, S.R() < 0.3 * (cover(S, best) ? 0.25 : 1))
}

// ---------------------------------------------------------------- the team's own guns

function fight(S) {
  const T = S.w.tower, U = S.U, live = S.drones.filter(d => d.hp > 0)
  T.suppressed = false
  const L = U.lurker, G = U.gunner, Wk = U.walker
  if (active(L) && L.x < X.wall) {
    const d = nearest(L, live, 100)
    if (d) {
      L.first ??= S.t
      const p = L.phase === 'post' && S.t - L.first < 6 ? 0.6 : 0.35
      for (L.acc += 3 * DT; L.acc >= 1; L.acc--) hitDrone(S, L, d, p)
    }
  }
  if (active(G) && G.ammo > 0 && G.x < X.wall) {
    const d = nearest(G, live, 110)
    if (d) {
      G.ammo -= DT
      for (G.acc += 4 * DT; G.acc >= 1; G.acc--) hitDrone(S, G, d, 0.3)
    } else if (G.phase === 'post' && T.alive && S.alarmed && hyp(G.x - T.x, G.y - T.y) < 320) {
      if (!G.firing) { G.firing = true; say(S, 'the gunner opens up on the tower') }
      G.ammo -= DT
      T.suppressed = true
      if (!S.quiet) S.fx.push({ kind: 'shot', x1: G.x, y1: G.y, x2: T.x, y2: T.y, hit: false, t: S.t })
      if (S.R() < 0.006 * DT) { T.alive = false; say(S, 'the gunner knocks out the tower') }
    }
    if (G.ammo <= 0) say(S, 'the gunner is out of ammunition')
  }
  if (active(Wk) && Wk.x < X.wall) {
    const d = nearest(Wk, live, 60)
    if (d) for (Wk.acc += 1.5 * DT; Wk.acc >= 1; Wk.acc--) hitDrone(S, Wk, d, 0.3)
  }
}
function nearest(u, list, range) {
  let best = null, bd = range
  for (const d of list) { const dd = hyp(d.x - u.x, d.y - u.y); if (dd < bd) { bd = dd; best = d } }
  return best
}
function hitDrone(S, u, d, p) {
  const hit = S.R() < p
  if (!S.quiet) S.fx.push({ kind: 'shot', x1: u.x, y1: u.y, x2: d.x, y2: d.y, hit, t: S.t })
  if (hit && --d.hp === 0) say(S, `the ${u.name} brings down a drone`)
}

// ---------------------------------------------------------------- inside: stairs, doors, a console

function interior(S) {
  if (S.over) return
  const I = S.inner, U = S.U, Hd = U.hands, Wk = U.walker, C = U.climber, b = S.w.base, end = S.p.len
  if (!I.phase) {
    let front = -1
    for (const u of S.units) if (u.order === 'column' && active(u)) front = Math.max(front, u.s)
    if (!S.gateOpen || front < end - 6) return
    if (!Hd.present) return fail(S, 'nobody here has the hands to work the console')
    if (!active(Hd) || Hd.order !== 'column' || Hd.s < end - 6) return
    if (active(Wk) && Wk.order === 'column' && Wk.s >= end - 9) {
      Object.assign(I, { phase: 'door', timer: 8, who: Wk }); Wk.order = 'task'; Hd.order = 'carried'
      say(S, 'the walker opens the door of the control building')
    } else if (!usable(S, Wk)) {
      if (!usable(S, C)) return fail(S, 'nobody is left who can carry the small one up the stairs')
      if (active(C) && C.x > X.wall && !C.onWall) {
        Object.assign(I, { phase: 'fetch', timer: 0, who: C }); C.order = 'task'; Hd.order = 'carried'
        say(S, 'with no walker, the climber takes the small one up the outside of the building')
      }
    }
    return
  }
  const who = I.who, ride = () => { Hd.x = who.x + 3; Hd.y = who.y + 2 }
  const via = (pts, f) => { const q = at(line(pts), f * line(pts).len); who.x = q.x; who.y = q.y }
  switch (I.phase) {
    case 'door': who.x = b.door.x; who.y = b.door.y; ride(); if ((I.timer -= DT) <= 0) { I.phase = 'stairs'; I.timer = 15; say(S, 'the walker carries the small one up the stairs') } break
    case 'stairs': via([b.door, b.stairs, b.inner], 1 - I.timer / 15); ride(); if ((I.timer -= DT) <= 0) { I.phase = 'door2'; I.timer = 8 } break
    case 'door2': if ((I.timer -= DT) <= 0) { I.phase = 'console'; I.timer = 30; say(S, 'the small one is at the console') } break
    case 'fetch': if (go(S, who, b.door.x - 3, b.door.y)) { I.phase = 'outside'; I.timer = 45 } break
    case 'outside': via([b.door, { x: b.x + 2, y: b.y - 4 }, { x: b.console.x, y: b.y - 4 }], 1 - I.timer / 45); ride(); if ((I.timer -= DT) <= 0) { I.phase = 'console'; I.timer = 30; say(S, 'the small one goes in through a window and finds the console') } break
    case 'console':
      Hd.x = b.console.x; Hd.y = b.console.y
      if ((I.timer -= DT) <= 0) { S.over = S.won = true; say(S, 'the small one has its hands on the console, and the base goes dark') }
      break
  }
}

// ---------------------------------------------------------------- how a night ends

function end(S) {
  if (S.over) return
  const U = S.U, Hd = U.hands
  if (Hd.present && Hd.gone) return fail(S, 'the small one is lost')
  if (Hd.present && Hd.down && !active(U.mechanic)) return fail(S, 'the small one is down, and nobody is left to mend it')
  if (S.t >= S.deadline) return fail(S, S.alarmed ? 'the base is reinforced' : 'it is dawn')
  if (!S.units.some(active)) return fail(S, 'nothing is left standing')
}
function fail(S, why) { if (!S.over) { S.over = true; S.won = false; S.why = why; say(S, why) } }
function say(S, text) { S.log.push({ t: S.t, text }) }
