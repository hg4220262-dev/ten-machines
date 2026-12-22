// Ten Machines: ten robots with one job each break into a garrisoned base.
// This is the battle; physics.js is what it obeys. Nobody rolls to hit. A gun scatters its rounds
// a little, and from there each round flies until it meets something. The same seed gives the same
// battle. main.js plays it on the page, and node ten.mjs plays thousands without a screen.
import { DT, G, AMMO, dice, normal, slowed, covered, strike, blastAt, box, cut, clear, push, drive, move, bump, bumpBox, lead, wrap } from './physics.js'
export { DT }

export const W = 230, H = 100                    // metres
export const LANE = 50, MUD = 70, CANAL = [74, 83], WALL = 150, LIMIT = 150   // seconds until the base is reinforced
const { hypot, max, min, abs, cos, sin, atan2, sqrt, PI, exp, floor } = Math
const clamp = (v, a, b) => max(a, min(b, v)), dist = (a, b) => hypot(a.x - b.x, a.y - b.y)

// ---------------------------------------------------------------- the machines

// m mass, hl and hw half length and width, h height, mm armour, hull how many kilojoules wreck it.
// Each part sits somewhere in the hull (px, py) with a radius, and breaks when rounds put pt kJ in it.
export const ROSTER = [
  { key: 'scout',    name: 'scout',     job: 'finds targets for the others',  m: 350,  hl: 1.1,  hw: 0.7,  h: 1.0, mm: 4,  hull: 70,  v: 11,  acc: 9,  tool: 'eye',      gap: 47 },
  { key: 'diver',    name: 'diver',     job: 'drops the bridge from under water', m: 900, hl: 1.7, hw: 1.0, h: 0.9, mm: 8, hull: 190, v: 6.5, acc: 6, tool: 'cutter', gap: 14 },
  { key: 'sapper',   name: 'sapper',    job: 'ploughs through the mines',     m: 3500, hl: 2.4,  hw: 1.5,  h: 1.7, mm: 16, hull: 950, v: 6.2, acc: 5,  tool: 'plough',   gap: 0 },
  { key: 'shield',   name: 'shield',    job: 'takes the fire',                m: 3200, hl: 1.9,  hw: 1.25, h: 1.6, mm: 12, hull: 650, v: 6.4, acc: 5,  tool: 'plate',    gap: 9 },
  { key: 'lurker',   name: 'lurker',    job: 'ambushes the armoured cars',    m: 1100, hl: 1.8,  hw: 1.1,  h: 0.9, mm: 7,  hull: 210, v: 8,   acc: 7,  tool: 'rockets',  gap: 36 },
  { key: 'climber',  name: 'climber',   job: 'carries a launcher up the wall', m: 500, hl: 0.9,  hw: 0.9,  h: 1.0, mm: 9,  hull: 190, v: 9.5, acc: 9,  tool: 'launcher', gap: 24 },
  { key: 'gunner',   name: 'gunner',    job: 'heavy gun, one belt',           m: 1900, hl: 2.2,  hw: 1.15, h: 1.5, mm: 15, hull: 520, v: 7,   acc: 6,  tool: 'gun',      gap: 16 },
  { key: 'mechanic', name: 'mechanic',  job: 'swaps broken parts',            m: 1200, hl: 1.6,  hw: 1.1,  h: 1.4, mm: 8,  hull: 240, v: 7.5, acc: 7,  tool: 'arms',     gap: 41 },
  { key: 'walker',   name: 'walker',    job: 'gates and doors',               m: 280,  hl: 0.5,  hw: 0.5,  h: 1.9, mm: 8,  hull: 150, v: 6.8, acc: 14, tool: 'gun',      gap: 22 },
  { key: 'hands',    name: 'small one', job: 'no weapon',                     m: 120,  hl: 0.55, hw: 0.42, h: 0.6, mm: 9,  hull: 120,  v: 7,   acc: 10, tool: 'hands',    gap: 36 },
]
const TOUGH = 1.75                                             // how much more than a bare hull the machines can take
const START = { sapper: [23, 50], shield: [14, 50], diver: [8.5, 47.2], gunner: [7.6, 52.8], climber: [5.2, 43.6], walker: [4.6, 49.8], hands: [4.2, 55.6], lurker: [4, 39.6], mechanic: [3.6, 59.4], scout: [9.5, 41.6] }
const LEGGED = new Set(['walker', 'hands', 'climber'])      // the ones a doorway lets in

// rate rounds a second, burst and rest, scatter in radians, kick what each shot adds to it,
// slew how fast the gun turns, z how high the muzzle is.
const GUNS = {
  heavy:  { ammo: AMMO.heavy,  rate: 15,  burst: 18, rest: 0.12, scatter: 0.0075, kick: 0.0005, slew: 3.6, z: 2.05, len: 2.4, range: 130 },
  rifle:  { ammo: AMMO.rifle,  rate: 12,  burst: 6,  rest: 0.22, scatter: 0.0060, kick: 0.0006, slew: 8,   z: 1.55, len: 0.8, range: 90 },
  guard:  { ammo: AMMO.rifle,  rate: 10,  burst: 6,  rest: 0.4,  scatter: 0.0105, kick: 0.0020, slew: 7,   z: 1.45, len: 0.7, range: 130 },
  tower:  { ammo: AMMO.heavy,  rate: 9,   burst: 12, rest: 0.3,  scatter: 0.0060, kick: 0.0005, slew: 2.0, z: 5.1,  len: 1.6, range: 150 },
  car:    { ammo: AMMO.cannon, rate: 3.6, burst: 4,  rest: 1.1,  scatter: 0.0034, kick: 0.0010, slew: 1.7, z: 1.95, len: 2.6, range: 120 },
}

// ---------------------------------------------------------------- the ground

function body(o) {
  const b = { a: 0, vx: 0, vy: 0, w: 0, z0: 0, ...o }
  b.I = b.m * ((2 * b.hl) ** 2 + (2 * b.hw) ** 2) / 12
  b.rad = hypot(b.hl, b.hw)
  if (!b.circles) {
    const n = max(1, Math.round(b.hl / b.hw)), r = min(b.hw * 1.08, b.hl)
    b.circles = Array.from({ length: n }, (_, i) => ({ x: n === 1 ? 0 : (b.hl - r) * (2 * i / (n - 1) - 1), y: 0, r }))
  }
  b.R = max(...b.circles.map(c => hypot(c.x, c.y) + c.r))
  return stand(b)
}
function stand(b) { b.ca = cos(b.a); b.sa = sin(b.a); b.z1 = b.z0 + b.h; return b }

function ground(R) {
  const solid = [], add = (x, y, hl, hw, a, h, kind, mm, hp, more) => { const s = Object.assign(box(x, y, hl, hw, a, 0, h), { kind, mm, hp, full: hp }, more); solid.push(s); return s }
  const N = PI / 2
  // the wall, its gate, and the foot of the tower beside it
  add(WALL, 22.2, 22.2, 0.6, N, 4, 'concrete', 120, 1e9); add(WALL, 77.8, 22.2, 0.6, N, 4, 'concrete', 120, 1e9)
  const gate = add(WALL, LANE, 5.6, 0.2, N, 3.4, 'steel', 22, 2500, { name: 'gate' })
  add(153, 41, 1.5, 1.5, 0, 4, 'concrete', 120, 1e9, { name: 'tower' })
  // the yard: containers and a guardhouse
  for (const [x, y, a] of [[166, 31, 0.05], [168, 69, -0.04], [180, 41, N], [181, 60, N + 0.06], [176, 86, 0.3], [186, 18, 0.1]]) add(x, y, 3.1, 1.25, a, 2.6, 'steel', 3, 900, { name: 'container' })
  add(161, 84, 4, 3, 0, 3, 'concrete', 60, 1e9, { name: 'guardhouse' })
  // the control building, roof off: a hall behind a door, a control room behind that
  const wall = (x, y, hl, a) => add(x, y, hl, 0.25, a, 3, 'concrete', 60, 1e9, { name: 'building' })
  wall(196, 41.2, 7.3, N); wall(196, 58.8, 7.3, N); wall(209, 34, 13.2, 0); wall(209, 66, 13.2, 0); wall(222, 50, 16.2, N)
  wall(210, 37, 3, N); wall(210, 55, 11, N)
  const door = add(196, LANE, 1.55, 0.12, N, 2.4, 'steel', 10, 260, { name: 'door' })
  add(203, 40.5, 1.3, 0.5, 0.1, 0.85, 'wood', 1, 60); add(204.5, 58, 1.3, 0.5, -0.2, 0.85, 'wood', 1, 60)
  const console_ = add(219.5, 58, 0.5, 1.6, 0, 1.1, 'steel', 4, 1e9, { name: 'console' })
  // sandbags either side of the gate
  for (const s of [-1, 1]) for (const [dx, dy, a] of [[0, 0, N], [1.4, -s * 1.7, 0.35 * s], [1.4, s * 1.7, -0.35 * s]]) add(142.5 + dx, LANE + s * 9 + dy, 1.4, 0.45, a, 1.05, 'bag', 60, 900)
  // two-tonne concrete barriers, which can be shot to pieces or shoved
  const blocks = []
  for (const [x, y] of [[101, 40], [101, 63], [111, 53], [113, 41], [112, 70], [123, 47], [123, 61], [126, 36], [133, 54], [134, 43], [136, 69], [137, 27]]) {
    const b = body({ kind: 'block', x: x + R() * 2 - 1, y: y + R() * 3 - 1.5, a: N + R() * 0.3 - 0.15, m: 2300, hl: 2.6, hw: 0.36, h: 1.0, mm: 70, hp: 520, full: 520,
                     circles: [-2.2, -1.1, 0, 1.1, 2.2].map(c => ({ x: c, y: 0, r: 0.42 })) })
    blocks.push(b)
  }
  const mines = []
  for (let i = 0; i < 44; i++) mines.push({ x: 25 + R() * 31, y: 5 + R() * 90 })
  for (let i = 0; i < 6; i++) mines.push({ x: 27 + i * 5 + R() * 3, y: LANE + (R() - 0.5) * 3 })
  const pits = [{ x: 119, y: 32, r: 3.6, d: 1.15 }]
  while (pits.length < 13) {
    const p = { x: 6 + R() * 134, y: 6 + R() * 88, r: 1.6 + R() * 2.2 }
    if ((p.x > CANAL[0] - 5 && p.x < CANAL[1] + 5) || abs(p.y - LANE) < 6 || pits.some(q => dist(p, q) < p.r + q.r + 2) || blocks.some(b => dist(b, p) < 5)) continue
    p.d = p.r * 0.3; pits.push(p)
  }
  return { solid, gate, door, console: console_, blocks, mines, pits, bridge: false, causeway: false }
}
export function floorAt(S, x, y) {
  let z = 0
  if (x > CANAL[0] && x < CANAL[1] && !(S.w.bridge && abs(y - LANE) < 3.6)) return -2.2
  for (const p of S.w.pits) { const q = ((x - p.x) ** 2 + (y - p.y) ** 2) / (p.r * p.r); if (q < 1) z = min(z, -p.d * (1 - q)) }
  return z
}

// ---------------------------------------------------------------- a battle

export function night(seed, team = ROSTER.map(r => r.key)) {
  const R = dice(seed * 7919 + 13), w = ground(R)
  const S = { seed, R, w, t: 0, n: 0, over: false, won: false, why: '', log: [], ev: [], loud: false, rounds: [], charges: [],
              stats: { fired: 0, hit: 0, glance: 0, through: 0 }, fields: new Map(), version: 1, planted: 0, taken: 0 }
  S.units = ROSTER.map((r, i) => {
    const u = body({ ...r, kind: 'robot', side: 0, id: i + 1, present: team.includes(r.key), x: START[r.key][0], y: START[r.key][1], hp: r.hull * TOUGH, hull: r.hull * TOUGH,
      circles: r.key === 'shield' ? [{ x: -0.8, y: 0, r: 1.25 }, { x: 0.8, y: 0, r: 1.25 }, { x: 2.1, y: 0, r: 1.5 }] : r.key === 'sapper' ? [{ x: -1.1, y: 0, r: 1.5 }, { x: 0.6, y: 0, r: 1.5 }, { x: 2.5, y: 0, r: 1.6 }] : undefined,
      gun: r.key === 'gunner' ? gun('heavy', 900) : r.key === 'walker' ? gun('rifle', 1e9) : null,
      parts: { core: part(-0.15, 0, 0.26, 0.13), drive: part(-0.6, 0, 0.4, 0.22), tool: part(0.55, 0, 0.3, 0.20) },
      phase: '', timer: 0, down: false, gone: false, rockets: r.key === 'lurker' ? 4 : r.key === 'climber' ? 3 : 0, kits: 9, face: 0, plates: [], sees: null, look: R() * 0.2 })
    for (const p of Object.values(u.parts)) { p.x *= u.hl; p.y *= u.hw; p.r *= min(u.hl, u.hw) * 1.1; p.hp = p.full = u.hull * p.share }
    if (r.key === 'shield') u.plates = [1, -1].map(s => ({ s, hp: 1500, full: 1500, mm: 27, nose: 4.1, half: 2, box: box(0, 0, 2, 0.05) }))
    if (r.key === 'sapper') u.plates = [1, -1].map(s => ({ s, hp: 1300, full: 1300, mm: 27, nose: 4.6, half: 1.75, box: box(0, 0, 1.75, 0.05) }))
    return u
  })
  S.U = Object.fromEntries(S.units.map(u => [u.key, u]))
  // the garrison
  const slot = (b, k) => ({ b, k })
  S.guards = []
  const post = (x, y, more) => S.guards.push(body({ kind: 'guard', side: 1, name: 'guard', x, y, a: PI, m: 85, hl: 0.24, hw: 0.3, h: 1.75, mm: 0, circles: [{ x: 0, y: 0, r: 0.42 }],
    gun: gun('guard', 1e9), hp: 1, down: false, up: false, timer: R() * 1.2, shaken: 0, grenades: 1, sees: null, look: R() * 0.2, home: 'field', ...more }))
  for (const [i, k] of [[0, 1], [1, -1], [2, 1], [3, -1], [4, 0], [5, 1], [5, -1], [6, -1], [7, 0], [8, 0], [9, 0], [10, 1]]) { const p = spot(w.blocks[i], k); post(p.x, p.y, { slot: slot(i, k) }) }
  for (const s of [-1, 1]) post(144.2, LANE + s * 9, { slot: null, keep: true })
  for (const [x, y] of [[166, 28.4], [181.8, 43], [182.8, 59], [170, 71.4], [183, 39.5], [183, 62]]) post(x, y, { home: 'yard' })
  for (const [x, y] of [[204, 39.2], [206, 59.4], [207.5, 48.5]]) post(x, y, { home: 'hall' })
  post(218, 52, { home: 'control' })
  S.tower = body({ kind: 'mount', side: 1, name: 'tower gun', x: 153, y: 41, a: PI, m: 1e9, hl: 0.8, hw: 0.8, h: 1.3, z0: 4, mm: 32, hp: 330, hull: 330, down: false,
                   parts: { core: { x: 0, y: 0, r: 0.5, hp: 45, full: 45 } }, gun: gun('tower', 1e9), sees: null, look: 0 })
  S.cars = []; S.reserve = 16; S.nextUp = 0
  S.mortar = { x: 214, y: 13, next: 2.2, crew: true }
  S.bodies = () => S.all
  gather(S)
  for (const u of S.units) if (u.present) say(S, null)
  say(S, 'alarm')
  return S
}
const part = (x, y, r, share) => ({ x, y, r, share })
const gun = (type, belt) => ({ ...GUNS[type], type, belt, a: PI, left: GUNS[type].burst, next: 0, hot: 0, on: false })
const spot = (b, k) => ({ x: b.x + 1.05 * abs(sin(b.a)) - cos(b.a) * k * 1.5, y: b.y + sin(b.a) * k * 1.5 })
export const active = u => u.present !== false && !u.gone && !u.down
function gather(S) {                                                       // everything a round or a bumper can touch
  S.all = [...S.units.filter(u => u.present), ...S.guards, ...S.cars, S.tower, ...S.w.blocks.filter(b => !b.gone)]
}
function say(S, text) { if (text) S.log.push({ t: S.t, text }) }
const tell = (S, e) => { if (S.loud) S.ev.push(e) }
function finish(S, won, why) { if (!S.over) { S.over = true; S.won = won; S.why = why; say(S, why) } }

export function step(S) {
  if (S.over) return S
  S.t += DT; S.n++
  plan(S)
  for (const u of S.units) if (active(u)) act(S, u)
  for (const g of S.guards) if (!g.down) guard(S, g)
  for (const c of S.cars) if (!c.gone) car(S, c)
  mortar(S)
  for (const b of S.all) if (b.gun && !b.down && !b.gone && b.present !== false) shoot(S, b)
  bodies(S)
  charges(S)
  fly(S)
  if (S.t >= LIMIT) finish(S, false, 'base reinforced')
  return S
}
export function run(seed, team) { const S = night(seed, team); while (!S.over) step(S); return S }

// ---------------------------------------------------------------- bodies moving and colliding

function bodies(S) {
  const A = S.all
  for (const b of A) {
    if (b.m >= 1e8) continue
    if (b.want === undefined || b.down || b.gone) { b.want = 0; b.turn = 0 }
    if (b.kind === 'guard') {                                              // on foot: straight for where it is going
      const k = b.down ? 5 * DT : min(1, 9 * DT)
      b.vx += ((b.down ? 0 : b.gx || 0) - b.vx) * k; b.vy += ((b.down ? 0 : b.gy || 0) - b.vy) * k; b.w = 0
    } else if (b.kind === 'block') { if (b.vx || b.vy || b.w) drive(b, 0, 0, 6, 0.6, DT) }
    else if (b.high) { b.vx = b.vy = b.w = 0 }
    else {
      if (b.nudge && !b.want && !b.down && S.t - b.nudge.t < 0.6) { const e = wrap(b.nudge.a - b.a), f = abs(e) > PI / 2; b.want = f ? -2.5 : 2.5; b.turn = clamp(wrap(e + (f ? PI : 0)) * 3, -2, 2) }
      drive(b, b.want, b.turn, b.down || b.gone ? 5 : b.acc, b.key === 'walker' ? 1.6 : 0.85, DT)
    }
    if (b.vx || b.vy || b.w) {
      move(b, DT)
      b.x = clamp(b.x, b.kind === 'car' ? -20 : 1, W - 1); b.y = clamp(b.y, b.kind === 'car' ? -20 : 1, b.kind === 'car' ? H + 20 : H - 1)
      b.stir = true
    }
  }
  for (let i = 0; i < A.length; i++) {
    const a = A[i]
    if (a.high || a.kind === 'mount') continue
    for (let j = i + 1; j < A.length; j++) {
      const b = A[j], dx = b.x - a.x, far = a.R + b.R
      if ((!a.stir && !b.stir) || dx > far || dx < -far || b.high || b.kind === 'mount') continue
      if ((a.down && a.kind === 'guard') || (b.down && b.kind === 'guard')) continue      // the fallen are driven over
      const hit = bump(a, b)
      if (hit > 1500) tell(S, { k: 'ram', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, j: hit })
    }
    if (a.stir) for (const s of S.w.solid) if (!s.gone) bumpBox(a, s)
  }
  for (const b of A) {
    if (!b.stir) continue
    b.stir = false
    if (!b.high) {
      const z = floorAt(S, b.x, b.y)
      b.z0 = b.key === 'diver' || z > -2 ? z : 0
    }
    stand(b)
    if (b.kind === 'block' && hypot(b.x - (b.ox ??= b.x), b.y - (b.oy ??= b.y)) > 1) { b.ox = b.x; b.oy = b.y; S.version++ }
  }
  for (const u of S.units) if (u.plates.length) {                          // two leaves of armour, swept back from a point in front
    for (const p of u.plates) {
      const a = u.face + PI - p.s * 0.59, x = u.x + cos(u.face) * p.nose, y = u.y + sin(u.face) * p.nose
      Object.assign(p.box, { x: x + cos(a) * p.half, y: y + sin(a) * p.half, a, ca: cos(a), sa: sin(a), z0: u.z0 + 0.05, z1: u.z0 + 1.75 })
    }
  }
  for (const m of S.w.mines) if (!m.gone) for (const u of S.units) {       // mines, under tracks or under the plough
    if (!u.present || u.gone || u.x < m.x - 5 || u.x > m.x + 5 || u.m < 200) continue
    const plough = u.key === 'sapper' && active(u) && !u.parts.tool.broken
    const dx = m.x - u.x, dy = m.y - u.y, f = dx * u.ca + dy * u.sa, s = -dx * u.sa + dy * u.ca
    if (plough ? f > 0 && f < 4.4 && abs(s) < 2.7 : abs(f) < u.hl && abs(s) < u.hw) {
      m.gone = true
      if (plough) boom(S, u.x + u.ca * 4.6 - u.sa * s, u.y + u.sa * 4.6 + u.ca * s, 0.1, 0.9, null)
      else { say(S, `mine under the ${u.name}`); boom(S, m.x, m.y, -0.1, 0.9, null) }
      break
    }
  }
}

// ---------------------------------------------------------------- rounds in the air

function launch(S, a, x, y, z, yaw, pitch, owner, more) {
  const c = cos(pitch), r = { a, m: a.m, d: a.d, k: a.k, x, y, z, vx: a.v * cos(yaw) * c, vy: a.v * sin(yaw) * c, vz: a.v * sin(pitch), t: 0, owner, skip: owner, side: owner?.side, ...more }
  S.rounds.push(r)
  return r
}
function fly(S) {
  const keep = []
  for (const r of S.rounds) if (flight(S, r)) keep.push(r)
  S.rounds = keep
}
// One round, one step: move it along its exact path under drag, and settle whatever it meets on the way.
function flight(S, r) {
  const a = r.a
  r.t += DT; r.px = r.x; r.py = r.y; r.pz = r.z; r.bent = null
  if (r.fuse !== undefined && r.t >= r.fuse) { boom(S, r.x, r.y, max(r.z, 0.1), a.he, r.owner); return false }
  if (a.thrust && r.t < a.burn) { const s = hypot(r.vx, r.vy, r.vz), g = a.thrust / r.m * DT / s; r.vx += r.vx * g; r.vy += r.vy * g; r.vz += r.vz * g }
  let left = DT
  for (let bounce = 0; bounce < 4 && left > 1e-6; bounce++) {
    const v = hypot(r.vx, r.vy, r.vz)
    if (v < 1) break
    const wet = r.z < -0.35 && r.x > CANAL[0] && r.x < CANAL[1], k = wet ? r.k * 800 : r.k
    const len = covered(v, k, left), dx = r.vx / v * len, dy = r.vy / v * len, dz = r.vz / v * len - 0.5 * G * left * left
    const h = first(S, r, dx, dy, dz)
    const u = h ? h.t : 1, used = h ? min(left, (k ? (exp(k * len * u) - 1) / (k * v) : len * u / v)) : left
    r.x += dx * u; r.y += dy * u; r.z += dz * u
    const f = slowed(v, k, used) / v
    r.vx *= f; r.vy *= f; r.vz = r.vz * f - G * used
    left -= used
    if (!h) break
    if (r.bent === null) r.bent = []
    r.bent.push(r.x, r.y)
    if (!meets(S, r, h)) return false
  }
  if (r.x < -25 || r.x > W + 25 || r.y < -25 || r.y > H + 25 || r.t > (a.he ? 8 : 1.2)) return false
  return a.he > 0.1 || hypot(r.vx, r.vy, r.vz) > (a === AMMO.shard ? 90 : 60)
}
// the first thing on the way: a plate, a machine, a guard, a wall, or the ground
const near = { t: 0, what: null, plate: null, nx: 0, ny: 0, nz: 0, t1: 0, face: 0 }
function first(S, r, dx, dy, dz) {
  let best = 2
  const L2 = dx * dx + dy * dy + 1e-12
  const test = (b, what, plate) => {
    const f = clamp(((b.x - r.x) * dx + (b.y - r.y) * dy) / L2, 0, 1), ex = r.x + dx * f - b.x, ey = r.y + dy * f - b.y
    if (ex * ex + ey * ey > b.rad * b.rad) return
    const h = cut(b, r.x, r.y, r.z, dx, dy, dz)
    if (h && h.t0 < best) { best = h.t0; near.t = h.t0; near.t1 = h.t1; near.nx = h.nx; near.ny = h.ny; near.nz = h.nz; near.face = h.face; near.what = what; near.plate = plate }
  }
  for (const b of S.all) {
    if (b === r.skip || (b.down && b.kind === 'guard')) { if (b !== r.owner || r.t > 0.05 || !b.plates?.length) continue }
    if (b.plates) for (const p of b.plates) if (p.hp > 0 && p !== r.skip && b !== r.owner) test(p.box, b, p)
    if (b !== r.skip) test(b, b, null)
  }
  for (const s of S.w.solid) if (!s.gone && s !== r.skip && !(s.name === 'tower' && r.owner === S.tower)) test(s, s, null)
  // the ground, if the path ends under it
  const end = min(best, 1), gz = floorAt(S, r.x + dx * end, r.y + dy * end)
  if (r.z + dz * end < gz && dz < 0) {
    let lo = 0, hi = end
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (r.z + dz * m < floorAt(S, r.x + dx * m, r.y + dy * m)) hi = m; else lo = m }
    near.t = lo; near.what = 'ground'; near.plate = null; near.nx = 0; near.ny = 0; near.nz = 1
    return near
  }
  return best <= 1 ? near : null
}
// Settle one meeting. Returns whether the round is still flying.
function meets(S, r, h) {
  const a = r.a, b = h.what, n = { x: h.nx, y: h.ny, z: h.nz }, v = { x: r.vx, y: r.vy, z: r.vz }, s = hypot(v.x, v.y, v.z), kj = 0.5 * r.m * s * s / 1000
  if (a === AMMO.grenade) {                                                // it bounces until its fuse runs out
    const vn = v.x * n.x + v.y * n.y + v.z * n.z
    r.vx = (v.x - vn * n.x) * 0.6 - 0.35 * vn * n.x; r.vy = (v.y - vn * n.y) * 0.6 - 0.35 * vn * n.y; r.vz = (v.z - vn * n.z) * 0.6 - 0.35 * vn * n.z
    r.x += n.x * 0.02; r.y += n.y * 0.02; r.z += n.z * 0.02
    return true
  }
  if (b === 'ground') {
    if (a.he > 0.1) { boom(S, r.x, r.y, r.z + 0.1, a.he, r.owner); return false }
    const wet = r.x > CANAL[0] && r.x < CANAL[1]
    tell(S, { k: wet ? 'splash' : 'dirt', x: r.x, y: r.y, vx: v.x / s, vy: v.y / s, e: kj })
    if (wet || a.he || -v.z / s > 0.14 || a === AMMO.shard) { if (a.he) boom(S, r.x, r.y, 0.1, a.he, r.owner); return false }
    r.vx *= 0.55; r.vy *= 0.55; r.vz = -r.vz * 0.4 + s * 0.01; r.z += 0.02         // a flat one skips
    return true
  }
  if (r.side !== undefined && b.side !== undefined && a !== AMMO.shard) S.stats.hit++
  r.x += n.x * 0.01; r.y += n.y * 0.01; r.z += n.z * 0.01
  if (a === AMMO.rocket) {                                                 // the warhead's jet goes on in, and the rest goes off outside
    if (h.plate) { hurtPlate(S, b, h.plate, 1100) } else if (b.parts) inside(S, b, r, v.x / s, v.y / s, 620, b.hl * 2)
    boom(S, r.x, r.y, r.z, a.he, r.owner); return false
  }
  if (b.kind === 'guard') { fall(S, b, r.owner); push(b, r.m * v.x * 0.5, r.m * v.y * 0.5); r.vx *= 0.6; r.vy *= 0.6; r.vz *= 0.6; r.skip = b; tell(S, { k: 'puff', x: r.x, y: r.y }); return true }
  const mm = h.plate ? h.plate.mm : b.mm * (b.kind === 'car' ? (h.face === 0 ? 1.4 : h.face >= 4 ? 0.7 : 1) : b.kind === 'robot' ? (h.face >= 4 ? 0.6 : 1) : 1)
  const o = strike(r, v, n, mm, S.R)
  if (b.kind !== 'concrete' && b.kind !== 'bag') push(b.kind === 'steel' || b.kind === 'wood' ? { m: 1e9 } : b, r.m * (v.x - o.v.x), r.m * (v.y - o.v.y), r.x, r.y)
  const soft = b.kind === 'bag' || b.kind === 'wood' || b.kind === 'concrete' || b.kind === 'block'
  tell(S, { k: soft ? 'chip' : o.how === 'glance' ? 'glance' : 'spark', x: r.x, y: r.y, z: r.z, nx: n.x, ny: n.y, vx: o.v.x, vy: o.v.y, e: kj, soft: b.kind })
  const out = 0.5 * r.m * (o.v.x ** 2 + o.v.y ** 2 + o.v.z ** 2) / 1000
  if (a.he) boom(S, r.x, r.y, r.z, a.he, r.owner)
  if (h.plate) hurtPlate(S, b, h.plate, (kj - out) * 0.5)
  else if (b.hp !== undefined && b.kind !== 'robot' && b.kind !== 'car' && b.kind !== 'mount') wear(S, b, kj - (o.how === 'through' ? out * 0.8 : out))
  else damage(S, b, (kj - out) * 0.06)
  if (o.how === 'glance' && !soft) { S.stats.glance++; if (a.he) return false; r.vx = o.v.x; r.vy = o.v.y; r.vz = o.v.z; r.skip = h.plate || b; r.bounced = true; return true }
  if (o.how !== 'through' || soft) return false
  S.stats.through++
  r.vx = o.v.x; r.vy = o.v.y; r.vz = o.v.z
  const q = hypot(r.vx, r.vy) || 1
  if (b.parts) {
    const leftOver = inside(S, b, r, r.vx / q, r.vy / q, out, b.hl * 2)
    if (a.he || leftOver < out * 0.35) return false
    const f = sqrt(leftOver / out); r.vx *= f; r.vy *= f; r.vz *= f
  } else if (a.he) return false
  r.skip = h.plate || b
  return true
}
// A round loose inside a machine: it spends its energy on whatever parts lie along its line.
function inside(S, b, r, ux, uy, kj, reach) {
  const dx = r.x - b.x, dy = r.y - b.y, ox = dx * b.ca + dy * b.sa, oy = -dx * b.sa + dy * b.ca, ex = ux * b.ca + uy * b.sa, ey = -ux * b.sa + uy * b.ca
  damage(S, b, kj * 0.3, r.owner); kj *= 0.7
  for (const [name, p] of Object.entries(b.parts)) {
    const f = (p.x - ox) * ex + (p.y - oy) * ey, off = abs((p.x - ox) * ey - (p.y - oy) * ex)
    if (f < 0 || f > reach || off > p.r) continue
    const e = kj * 0.5; kj -= e; hitPart(S, b, name, e, r.owner)
  }
  return kj
}
function hitPart(S, b, name, e, by) {
  const p = b.parts[name]
  if (!p || p.broken) return
  p.hp -= e
  if (p.hp > 0) return
  p.broken = true; p.hp = 0
  tell(S, { k: 'break', x: b.x, y: b.y })
  if (name === 'core') down(S, b, by)
  else if (b.kind === 'robot') say(S, `${b.name}'s ${name === 'drive' ? 'drive' : b.tool} out`)
}
function damage(S, b, kj, by) {
  if (b.gone || kj <= 0) return
  b.hp -= kj
  if (b.hp <= 0) wreck(S, b, by)
}
function down(S, b, by) {
  if (b.down || b.gone) return
  b.down = true
  if (b.kind === 'robot') { say(S, `${b.name} down`); S.version++ }
  else wreck(S, b, by)
}
function wreck(S, b, by) {
  if (b.gone) return
  b.gone = b.down = true; b.hp = 0; S.version++
  say(S, `${b.name} destroyed${by && by.name && by.side !== b.side ? ` (${by.name})` : ''}`)
  tell(S, { k: 'wreck', x: b.x, y: b.y, b })
  if (b.kind === 'car') boom(S, b.x - b.ca, b.y - b.sa, 1, 1.4, null)
  else if (b.m > 800 && b.m < 1e8) boom(S, b.x, b.y, 0.8, 0.35, null)
}
function hurtPlate(S, b, p, kj) {
  if (p.hp <= 0) return
  p.hp -= kj
  if (p.hp <= 0) { say(S, `${b.name} lost half its ${b.tool}`); tell(S, { k: 'leaf', x: p.box.x, y: p.box.y, a: p.box.a, vx: b.vx, vy: b.vy }) }
}
function wear(S, b, kj) {                                                  // concrete, sandbags, doors
  b.hp -= kj
  if (b.hp > 0 || b.gone) return
  b.gone = true; S.version++
  tell(S, { k: 'crumble', x: b.x, y: b.y, a: b.a, hl: b.hl, hw: b.hw, soft: b.kind })
  if (b.name === 'gate') say(S, 'gate blown'); if (b.name === 'door') say(S, 'door blown')
  gather(S)
}
function fall(S, g, by) {
  if (g.down) return
  g.down = true; g.fell = S.t
  say(S, `guard down${by && by.name && by.side === 0 ? ` (${by.name})` : ''}`)
  tell(S, { k: 'fall', x: g.x, y: g.y })
}

// ---------------------------------------------------------------- explosions

// w kg of TNT at a point: overpressure and a shove on everything near it that is not behind cover,
// a crater if it is on soil, and fragments that then fly as rounds of their own.
export function boom(S, x, y, z, w, by) {
  tell(S, { k: 'boom', x, y, z, w })
  const reach = 9 * Math.cbrt(w)
  for (const b of S.all) {
    if (b.gone && b.kind !== 'robot' && b.kind !== 'car') continue
    const dx = b.x - x, dy = b.y - y, mid = (b.z0 + b.z1) / 2, r = max(0.3, hypot(dx, dy) - b.rad * 0.7, abs(mid - z) - b.h / 2)
    if (r > reach) continue
    const q = blastAt(w, r), d = hypot(dx, dy) || 1
    const open = clear(S.w.solid, x, y, z + 0.3, b.x, b.y, max(mid, z + 0.3)) && (b.kind === 'block' || !S.w.blocks.some(c => !c.gone && c.z1 > z + 0.3 && cut(c, x, y, z + 0.3, dx, dy, mid - z)))
    const gain = open ? 1 : 0.2, area = min(5, 2 * b.rad * b.h)
    push(b, dx / d * q.i * area * gain, dy / d * q.i * area * gain, b.x - b.sa * b.hw * 0.35 * Math.sign(-dx * b.sa + dy * b.ca || 1) * -1, b.y)
    if (b.vx || b.vy) b.stir = true
    const kj = w * 4184 / (4 * PI * r * r) * area * gain
    if (b.kind === 'guard') { if (!b.down && q.p * gain > 95e3) fall(S, b, by); else b.shaken = max(b.shaken, 1.2) }
    else if (b.kind === 'block') wear(S, b, kj * 0.35)
    else {
      damage(S, b, kj * 0.012, by)
      if (b.plates) for (const p of b.plates) if (r < 5) hurtPlate(S, b, p, kj * 0.03)
      if (kj * 0.012 > 14 && !b.gone && b.parts.drive) hitPart(S, b, 'drive', kj * 0.005, by)
    }
  }
  for (const s of S.w.solid) if (!s.gone && s.hp < 1e8) {
    const c = clamp((x - s.x) * s.ca + (y - s.y) * s.sa, -s.hl, s.hl), r = max(0.35, hypot(x - s.x - c * s.ca, y - s.y - c * s.sa))
    if (r < reach) wear(S, s, w * 4184 / (4 * PI * r * r) * min(5, 2 * s.hl * s.z1) * 0.4)
  }
  if (z < 0.6 && w > 0.5 && x < WALL - 1 && !(x > CANAL[0] - 1 && x < CANAL[1] + 1)) {
    const r = 1.35 * Math.cbrt(w)
    if (S.w.pits.length < 60) S.w.pits.push({ x, y, r, d: r * 0.28, new: true })
  }
  const n = w >= 1 ? 26 : w > 0.1 ? 14 : 3
  for (let i = 0; i < n; i++) {                                            // fragment masses fall off exponentially (Mott); the light ones slow soonest
    const m = 0.0004 + 0.0018 * -Math.log(1 - S.R()), th = 2 * PI * S.R(), up = (S.R() - 0.25) * 0.7
    const f = launch(S, AMMO.shard, x, y, max(z, 0.15), th, up, by, { m, d: 0.008 * Math.cbrt(m / 0.002), k: AMMO.shard.k * Math.cbrt(0.002 / m), skip: null, side: undefined })
    const g = 0.75 + 0.4 * S.R(); f.vx *= g; f.vy *= g; f.vz *= g
  }
}
function charges(S) {
  for (const c of S.charges) if (!c.gone && S.t >= c.at) { c.gone = true; boom(S, c.x, c.y, 1, c.w, S.U.walker) }
}

// ---------------------------------------------------------------- guns

function shoot(S, b) {
  const g = b.gun, z = g.z + (b.kind === 'mount' ? 0 : b.z0) - (b.kind === 'guard' && !b.up ? 0.75 : 0)
  g.hot = max(0, g.hot - 0.012 * DT * 3); g.next -= DT; g.on = false
  if (b.kind === 'robot' && b.parts.tool.broken) return
  if ((b.look -= DT) <= 0) { b.look = 0.15 + 0.1 * S.R(); b.sees = choose(S, b, g, z) }
  const t = b.sees
  if (!t || t.down || t.gone) { b.sees = null; return }
  const aim = lead({ x: b.x, y: b.y, z }, { x: t.x, y: t.y, z: aimAt(t), vx: t.vx, vy: t.vy }, g.ammo)
  const err = wrap(aim.yaw - g.a), turn = g.slew * DT
  g.a = wrap(g.a + clamp(err, -turn, turn))
  if (g.next > 0 || g.belt <= 0 || abs(err) > 0.02 + 0.4 * t.rad / aim.d || (b.kind === 'guard' && !b.up)) return
  if (blocked(S, b, aim, z)) { g.next = 0.08; return }
  const s = g.scatter + g.hot
  const c = cos(g.a), n = sin(g.a), x = b.x + c * g.len, y = b.y + n * g.len
  launch(S, g.ammo, x, y, z, g.a + normal(S.R) * s, aim.pitch + normal(S.R) * s, b)
  S.stats.fired++; g.belt--; g.hot = min(0.02, g.hot + g.kick); g.on = true
  if (b.m < 1e8) push(b, -g.ammo.m * g.ammo.v * c, -g.ammo.m * g.ammo.v * n, x, y)
  tell(S, { k: 'muzzle', x, y, a: g.a, big: g.type === 'car' ? 2 : g.type === 'guard' || g.type === 'rifle' ? 0.6 : 1.2, b })
  if (--g.left <= 0) { g.left = g.burst; g.next = g.rest * (0.7 + 0.6 * S.R()) } else g.next = 1 / g.rate
  if (g.belt === 0) say(S, 'gunner out of ammunition')
}
const aimAt = t => t.kind === 'guard' ? t.z1 - 0.28 : t.z0 + t.h * (t.key === 'shield' ? 0.6 : 0.62)
// it is night: the scout picks targets out for everyone at 92 m, and without it they see 24
const sight = S => active(S.U.scout) && !S.U.scout.parts.tool.broken ? 92 : 24
function choose(S, b, g, z) {
  let best = null, top = 1e9
  const foes = b.side ? S.units : [...S.guards, ...S.cars, S.tower]
  const eyes = b.side ? 1e9 : sight(S)
  for (const f of foes) {
    if (f.present === false || f.down || f.gone || (f.key === 'diver' && f.z0 < -1)) continue
    const d = dist(b, f)
    if (d > g.range || d > eyes) continue
    let s = d + (b.sees === f ? -8 : 0)
    if (g.type === 'heavy') s -= f.kind === 'mount' ? -60 : f.kind === 'car' ? -10 : 0       // the tower's armour is too thick for it
    if (b.side) s += f.key === 'hands' ? 45 : f.gun ? -12 : 0                // they shoot at what shoots at them; nobody minds the small one
    if (s >= top) continue
    const tz = aimAt(f)
    if (!clear(S.w.solid, b.x, b.y, z, f.x, f.y, tz, b === S.tower || f === S.tower ? 'tower' : null)) continue
    if (!clear(S.w.blocks, b.x, b.y, z, f.x, f.y, tz)) continue
    top = s; best = f
  }
  return best
}
// is one of its own side standing in the line of fire?
function blocked(S, b, aim, z) {
  const c = cos(b.gun.a), n = sin(b.gun.a)
  for (const f of b.side ? S.guards.concat(S.cars) : S.units) {
    if (f === b || f.present === false || f.gone || (f.down && f.kind === 'guard')) continue
    const dx = f.x - b.x, dy = f.y - b.y, l = dx * c + dy * n
    if (l < 0.5 || l > aim.d || abs(dx * n - dy * c) > f.rad * 0.9 + 0.2) continue
    const at = z + Math.tan(aim.pitch) * l
    if (at < f.z1 + 0.12) return true
  }
  return false
}
function rocket(S, u, t) {
  const d0 = dist(u, t), tof = d => (-45 + sqrt(2025 + 1040 * d)) / 520
  let q = tof(d0), x = t.x + t.vx * q, y = t.y + t.vy * q
  q = tof(hypot(x - u.x, y - u.y)); x = t.x + t.vx * q; y = t.y + t.vy * q
  const z = u.z0 + u.h + 0.3, yaw = atan2(y - u.y, x - u.x), d = hypot(x - u.x, y - u.y), tz = (t.z0 + t.z1) / 2
  u.rockets--; u.fired = S.t
  launch(S, AMMO.rocket, u.x + cos(yaw) * (u.hl + 0.5), u.y + sin(yaw) * (u.hl + 0.5), z, yaw + normal(S.R) * 0.012, atan2(tz - z + 0.5 * G * q * q, d) + normal(S.R) * 0.008, u)
  tell(S, { k: 'back', x: u.x, y: u.y, a: yaw })
  return yaw
}

// ---------------------------------------------------------------- the garrison

function guard(S, g) {
  g.shaken = max(0, g.shaken - DT); g.timer -= DT
  // rounds cracking past make it keep its head down
  if (S.n % 4 === 0) for (const r of S.rounds) if (r.side === 0 && abs(r.x - g.x) < 14) {
    const v = hypot(r.vx, r.vy) || 1, dx = g.x - r.x, dy = g.y - r.y, l = (dx * r.vx + dy * r.vy) / v
    if (l > -1 && l < 14 && abs(dx * r.vy - dy * r.vx) / v < 1.3) g.shaken = min(1.6, g.shaken + 0.35)
  }
  if (g.timer <= 0) { g.up = !g.up && g.shaken < 0.6; g.timer = g.up ? 1 + 1.4 * S.R() : 0.35 + 0.5 * S.R() }
  if (g.shaken > 1) g.up = false
  let foe = null, fd = 1e9
  if (S.n % 6 === 0 || g.foe === undefined) { for (const u of S.units) if (active(u)) { const d = dist(u, g); if (d < fd) { fd = d; foe = u } } g.foe = foe }
  foe = g.foe
  g.gx = g.gy = 0
  if (foe) {
    const d = dist(foe, g)
    // overrun, or its cover gone: back to the next barrier, or to the gate
    if (g.home === 'field' && !g.keep && !g.run && (d < 9 || S.w.blocks[g.slot.b].gone)) {
      const free = S.w.blocks.map((b, i) => i).filter(i => !S.w.blocks[i].gone && S.w.blocks[i].x > g.x + 5 && !S.guards.some(o => o !== g && !o.down && o.slot?.b === i))
      if (free.length) { g.slot = { b: free[floor(S.R() * free.length)], k: S.R() < 0.5 ? 1 : -1 }; g.run = 4 } else g.run = 0
    }
    if (g.grenades && d > 9 && d < 24 && g.up && S.R() < 0.35 * DT) toss(S, g, foe)
    if (g.home === 'yard' && !S.w.gate.gone) g.up = false
  }
  if (g.slot && !g.keep) {
    const p = spot(S.w.blocks[g.slot.b], g.slot.k), dx = p.x - g.x, dy = p.y - g.y, d = hypot(dx, dy)
    if (d > 0.25) {
      const v = min(5.6, d * 5), slow = hypot(g.vx, g.vy) < 0.8 && g.run ? 1.1 : 0
      const a = atan2(dy, dx) + slow * (g.y > LANE ? 1 : -1)
      g.gx = cos(a) * v; g.gy = sin(a) * v
      if (d > 2) g.up = true
    } else g.run = 0
  }
  g.a = g.gun.a; g.h = g.up ? 1.75 : 0.82
  if (!g.stir) stand(g)
}
function toss(S, g, u) {
  g.grenades--
  const q = 1.3, x = u.x + u.vx * q + normal(S.R) * 1.4, y = u.y + u.vy * q + normal(S.R) * 1.4
  const r = launch(S, AMMO.grenade, g.x, g.y, 1.7, 0, 0, g, { fuse: 2.1 })
  r.vx = (x - g.x) / q; r.vy = (y - g.y) / q; r.vz = 0.5 * G * q - 1.6 / q; r.k = 0
}
function mortar(S) {
  const m = S.mortar
  if (S.t < m.next) return
  m.next = S.t + 3 + 2 * S.R()
  const T = S.units.filter(u => active(u) && u.x < WALL - 6 && !u.high)
  if (!T.length) return
  // the crew corrects its fire: the longer a machine sits still, the closer the shells fall
  const u = T[floor(S.R() * T.length)], q = 3.1, off = clamp(8.5 - 0.42 * u.still, 1.8, 8.5), x = u.x + u.vx * q * 0.8 + normal(S.R) * off, y = u.y + u.vy * q * 0.8 + normal(S.R) * off
  const r = launch(S, AMMO.mortar, x + (m.x - x) * 0.4, y + (m.y - y) * 0.4, 28, 0, 0, null, {})
  r.vx = (x - r.x) / 1.5; r.vy = (y - r.y) / 1.5; r.vz = (-28 + 0.5 * G * 2.25) / 1.5
  tell(S, { k: 'falling', x, y, t: 1.5 })
}
function car(S, c) {
  if (c.down) return
  if (S.n % 30 === 0) { let d = 1e9; for (const u of S.units) if (active(u) && dist(u, c) < d) { d = dist(u, c); c.foe = u } }
  const stop = c.from > 0 ? 66 : 32
  const y = c.phase ? c.y : stop, go = c.foe && active(c.foe)
  if (abs(c.y - stop) < 3) c.phase = 'fight'
  if (!c.phase) steer(c, { x: 134, y }, 11)
  else {                                                                   // then it shifts back and forth, keeping its thick front to the enemy
    c.timer -= DT
    if (c.timer <= 0) { c.timer = 1.4 + 2 * S.R(); c.jink = (S.R() - 0.45) * 9 }
    const want = go ? atan2(c.foe.y - c.y, c.foe.x - c.x) : c.a
    c.turn = clamp(wrap(want - c.a) * 2.2, -1.1, 1.1); c.want = c.jink
    if ((c.x > 145 && cos(c.a) * c.want > 0) || (c.x < 118 && cos(c.a) * c.want < 0) || (c.y < 8 && sin(c.a) * c.want < 0) || (c.y > 92 && sin(c.a) * c.want > 0)) c.want = 0
  }
}

// ---------------------------------------------------------------- finding the way

// Distances to a goal over a one-metre grid, round everything solid, by Dial's bucket version of
// Dijkstra. Kept until something is built, blown up or shoved.
const NX = W, NY = H
function grid(S, thin) {
  const key = thin ? 'gridT' : 'gridW'
  if (S[key]?.v === S.version) return S[key].c
  const c = new Uint8Array(NX * NY).fill(1), pad = thin ? 0.55 : 1.75
  const mark = (b, extra, val) => {
    const r = b.rad + pad + extra
    for (let y = max(0, floor(b.y - r)); y <= min(NY - 1, floor(b.y + r)); y++) for (let x = max(0, floor(b.x - r)); x <= min(NX - 1, floor(b.x + r)); x++) {
      const dx = x + 0.5 - b.x, dy = y + 0.5 - b.y, u = abs(dx * b.ca + dy * b.sa) - b.hl, v = abs(-dx * b.sa + dy * b.ca) - b.hw
      if (hypot(max(u, 0), max(v, 0)) < pad + extra && (val === 0 || c[y * NX + x])) c[y * NX + x] = val
    }
  }
  for (const s of S.w.solid) if (!s.gone && s.name !== 'gate' && s.name !== 'door') mark(s, 0, 0)
  for (const b of S.w.blocks) if (!b.gone) mark(b, 0, 7)                   // a barrier can be shoved, at a price
  for (const b of S.all) if ((b.gone || b.down) && b.kind !== 'guard' && b.kind !== 'block' && b.m < 1e8) mark(b, 0, 7)
  for (let y = 0; y < NY; y++) {
    for (let x = CANAL[0] - 1; x <= CANAL[1]; x++) if (abs(y + 0.5 - LANE) > 3.5 - (thin ? 0.5 : 1.4)) c[y * NX + x] = 0
    for (let x = 23; x < 58; x++) if (abs(y + 0.5 - LANE) > 2) c[y * NX + x] = 0        // the lane through the mines
  }
  S[key] = { v: S.version, c }
  return c
}
function field(S, gx, gy, thin) {
  const key = `${gx},${gy},${thin}`, had = S.fields.get(key)
  if (had && (had.v === S.version || S.t - had.t < 0.7)) return had.d
  const c = grid(S, thin), d = had?.d || new Int32Array(NX * NY), B = Array.from({ length: 64 }, () => [])
  d.fill(1e8)
  const s = floor(gy) * NX + floor(gx)
  d[s] = 0; B[0].push(s)
  let count = 1
  for (let k = 0; count > 0; k++) {
    const q = B[k & 63]
    while (q.length) {
      const i = q.pop(); count--
      if (d[i] !== k) continue
      const x = i % NX, y = (i - x) / NX
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * NX + X
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= NX || Y >= NY || !c[j]) continue
        const n = k + (dx && dy ? 7 : 5) * c[j]
        if (n < d[j]) { d[j] = n; B[n & 63].push(j); count++ }
      }
    }
  }
  S.fields.set(key, { v: S.version, t: S.t, d })
  if (S.fields.size > 24) S.fields.delete(S.fields.keys().next().value)
  return d
}
function away(S, u, gx, gy, thin) {                                        // metres still to go, or infinity
  const v = field(S, gx, gy, thin)[clamp(floor(u.y), 0, NY - 1) * NX + clamp(floor(u.x), 0, NX - 1)]
  return v > 1e7 ? 1e9 : v / 5
}
// Roll downhill on the field and steer for a point a few metres along it.
function toward(S, u, gx, gy, v, thin = LEGGED.has(u.key) || u.key === 'scout') {
  if (hypot(gx - u.x, gy - u.y) < 5) return steer(u, { x: gx, y: gy }, v, 1)
  const d = field(S, gx, gy, thin)
  const c = grid(S, thin)
  let x = clamp(floor(u.x), 0, NX - 1), y = clamp(floor(u.y), 0, NY - 1), ax = u.x, ay = u.y
  for (let i = 0; i < 6; i++) {
    let b = d[y * NX + x], bx = x, by = y
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy
      if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue
      if (d[Y * NX + X] < b) { b = d[Y * NX + X]; bx = X; by = Y }
    }
    if (bx === x && by === y) break
    x = bx; y = by
    // only as far along as it can go in a straight line without cutting a corner
    let open = true
    for (let k = 1; k < 8 && open; k++) open = c[floor(u.y + (y + 0.5 - u.y) * k / 8) * NX + floor(u.x + (x + 0.5 - u.x) * k / 8)] > 0
    if (!open && i > 0) break
    ax = x + 0.5; ay = y + 0.5
  }
  steer(u, { x: ax, y: ay }, v)
}
function steer(u, p, v, stop = 0) {
  const dx = p.x - u.x, dy = p.y - u.y, d = hypot(dx, dy)
  if (stop && d < 0.7) { u.want = 0; u.turn = 0; return true }
  const e = wrap(atan2(dy, dx) - u.a)
  u.turn = clamp(e * 4, -2.8, 2.8)
  u.want = v * max(0, cos(e)) ** 2 * (stop ? min(1, d / 3) : 1)
  return false
}

// ---------------------------------------------------------------- the ten

const GOAL = [193, LANE]
function plan(S) {
  const U = S.U, w = S.w
  // the cars come round the end of the wall once the bridge is down
  if (w.bridge && S.tBridge === undefined) S.tBridge = S.t
  for (const [i, after] of [[0, 3], [1, 17]]) if (S.cars.length === i && S.tBridge !== undefined && S.t > S.tBridge + after) {
    const from = i ? 1 : -1
    S.cars.push(body({ kind: 'car', side: 1, name: 'armoured car', from, x: 134, y: i ? H + 12 : -12, a: i ? -PI / 2 : PI / 2, m: 6500, hl: 2.9, hw: 1.35, h: 2.1, mm: 17, hull: 900, hp: 900, acc: 6,
      gun: gun('car', 1e9), down: false, gone: false, phase: '', timer: 0, jink: 0, sees: null, look: 0,
      parts: { core: { x: 0.3, y: 0, r: 0.75, hp: 130, full: 130 }, drive: { x: -1.8, y: 0, r: 0.8, hp: 170, full: 170 } } }))
    gather(S); say(S, 'armoured car')
  }
  // and reserves run out of a side door in the wall, two at a time, to whatever cover is left
  if (S.tBridge !== undefined && !w.gate.gone && S.reserve > 0 && S.t > max(S.nextUp, S.tBridge + 5) && S.guards.filter(g => g.home === 'field' && !g.down).length < 9) {
    S.nextUp = S.t + 4.5
    for (const k of [1, -1]) {
      const free = w.blocks.map((b, i) => i).filter(i => !w.blocks[i].gone && w.blocks[i].x > (S.lead?.x || 0) + 9 && !S.guards.some(o => !o.down && o.slot?.b === i && o.slot.k === k))
      if (!free.length) break
      S.reserve--
      S.guards.push(body({ kind: 'guard', side: 1, name: 'guard', x: 148.4 - (k + 1) * 0.6, y: 73 + k, a: PI, m: 85, hl: 0.24, hw: 0.3, h: 1.75, mm: 0, circles: [{ x: 0, y: 0, r: 0.42 }], gun: gun('guard', 1e9), hp: 1, down: false, up: true,
        timer: S.R(), shaken: 0, grenades: 1, sees: null, look: 0, home: 'field', slot: { b: free[floor(S.R() * free.length)], k }, run: 4 }))
    }
    gather(S)
  }
  // who leads: the sapper over the mines, the shield after that, and whoever is next if they fall
  const order = S.past ? ['shield', 'sapper', 'gunner', 'walker', 'hands', 'mechanic'] : ['sapper', 'shield', 'diver', 'gunner', 'walker', 'hands']
  S.lead = order.map(k => U[k]).find(active) || S.units.find(active)
  if (!S.past && S.lead && S.lead.x > 59) S.past = true
  S.front = S.lead ? away(S, S.lead, ...GOAL, false) : 0
  const Hd = U.hands, fix = active(U.mechanic) && !U.mechanic.parts.tool.broken && U.mechanic.kits > 0
  S.wait = fix && ['shield', 'hands'].some(k => U[k].present && U[k].down && !U[k].gone)
  if (Hd.present && Hd.gone) return finish(S, false, 'small one destroyed')
  if (Hd.present && Hd.down && !fix) return finish(S, false, 'small one down, nobody to repair it')
  if (!S.units.some(active)) return finish(S, false, 'nothing left')
  if (!Hd.present && w.door.gone && S.guards.every(g => g.home !== 'hall' || g.down)) return finish(S, false, 'nobody to work the console')
}
const BANK = { shield: [69.5, 50], sapper: [68, 58], gunner: [63.5, 55], walker: [64, 50.5], hands: [60.5, 51], mechanic: [60, 56], climber: [60.5, 46], lurker: [63, 41], scout: [58, 48.5] }
// and before the gate, and in the yard, spread out so that nobody is in anybody's way
const FRONT = { shield: [137, 54], sapper: [135, 62], gunner: [121, 43], hands: [103, 57], mechanic: [114, 49], diver: [98, 52], scout: [118, 58] }
const YARD = { shield: [187, 49], sapper: [176, 53], gunner: [173, 48], mechanic: [168, 53], diver: [158, 50], lurker: [160, 56], scout: [175, 45] }
const speed = u => u.v * (u.parts.drive.broken ? 0.28 : 1)
// Hold a place in the column: so many metres behind the leader, measured along the way in.
function column(S, u, line) {
  const thin = false, mine = away(S, u, ...GOAL, thin), gap = u === S.lead ? 0 : S.past && u.key === 'sapper' ? 7 : u.gap - (S.past ? 9 : 0)
  let v = u === S.lead ? speed(u) * 0.8 : clamp((mine - S.front - gap) * 0.9, 0, speed(u))
  if (S.wait && u.x > 60 && u.key !== 'sapper') v = 0
  if (u === S.lead) for (const k of ['shield', 'gunner', 'hands']) { const o = S.U[k]; if (o !== u && active(o) && away(S, o, ...GOAL, thin) - mine > o.gap + 14) v *= 0.45 }
  if (!S.w.bridge && S.past && u.x > 55 && BANK[u.key]) return toward(S, u, ...BANK[u.key], speed(u), thin)
  if (S.w.bridge && u.x > 88 && !S.w.gate.gone && FRONT[u.key]) return toward(S, u, ...FRONT[u.key], v, thin)
  if (S.w.gate.gone && u.x > 152 && YARD[u.key]) return toward(S, u, ...YARD[u.key], v, thin)
  v = min(v, max(0, (line - u.x) * 1.5))
  if (mine > 1e8) return steer(u, { x: u.x + 5, y: LANE }, v)
  toward(S, u, ...GOAL, v, thin)
}
function stopLine(S) { return !S.w.bridge ? 69 : !S.w.gate.gone ? 139 : 1e9 }

function act(S, u) {
  u.want = 0; u.turn = 0; u.timer -= DT; u.still = hypot(u.vx, u.vy) < 1.2 ? (u.still || 0) + DT : 0
  if (u.key === 'sapper') u.face = u.a
  else if (u.plates.length) {                                              // the shield turns its plate to whatever is firing at it
    const t = [S.tower, ...S.cars, ...S.guards].filter(f => !f.down && dist(f, u) < 120)
    let x = 0, y = 0
    for (const f of t) { const d = dist(f, u), k = (f.kind === 'guard' ? 1 : 9) / (d * d); x += (f.x - u.x) / d * k; y += (f.y - u.y) / d * k }
    if (x || y) u.face = wrap(u.face + clamp(wrap(atan2(y, x) - u.face), -1.6 * DT, 1.6 * DT))
  }
  ;(JOBS[u.key] || column)(S, u, stopLine(S))
  if (!u.want || u.high) return
  for (const o of S.units) {                                                // ease round whoever is in the way
    if (o === u || !o.present || o.high) continue
    const dx = o.x - u.x, dy = o.y - u.y, d = hypot(dx, dy), l = dx * u.ca + dy * u.sa, sd = -dx * u.sa + dy * u.ca
    if (l < 0 || d > o.R + u.R + 2.5 || abs(sd) > o.R + u.R) continue
    u.turn += (sd > 0 ? -1 : 1) * 1.8; if (l > abs(sd)) u.want *= 0.6
    if (o.kind === 'robot' && !o.want && active(o) && o.m < u.m * 3) o.nudge = { a: atan2(dy, dx) + (sd > 0 ? 0.9 : -0.9), t: S.t }
  }
}
const JOBS = {
  scout(S, u, line) {
    if (!S.w.bridge || u.x < 86) return column(S, u, line)
    const l = S.lead, x = min((l ? l.x : u.x) + 16, S.w.gate.gone ? 188 : 138)               // ahead and to the side, never still
    if (u.timer <= 0 || !u.to) { u.timer = 1.1 + S.R(); u.side = -(u.side || 1); u.to = { x: clamp(x, 90, 186), y: LANE + u.side * (6 + 11 * S.R()) } }
    if (clear(S.w.solid, u.x, u.y, 0.5, u.to.x, u.to.y, 0.5)) steer(u, u.to, speed(u), 1)
    else toward(S, u, 193, LANE, speed(u))
  },
  diver(S, u, line) {
    if (S.w.bridge && u.z0 < -1 && S.t < S.tBridge + 14) return            // it stays under until the fight has moved on
    if (S.w.bridge || u.parts.tool.broken) { if (u.z0 < -1) { steer(u, { x: 87, y: 43.5 }, 3); return } return u.x > CANAL[0] && u.x < 86 ? steer(u, { x: 88, y: 44 }, 3) : column(S, u, line) }
    if (u.x < 58) return column(S, u, 1e9)
    if (u.x < 71 && abs(u.y - 43) > 2) return toward(S, u, 70, 43, speed(u), false)
    if (hypot(u.x - 78, u.y - 43) > 1.2) { steer(u, { x: 78, y: 43 }, 6); u.timer = 3.2; if (u.z0 < -1 && !u.wet) { u.wet = true; say(S, 'diver under water'); tell(S, { k: 'splash', x: u.x, y: u.y, vx: 1, vy: 0, e: 400 }) } return }
    if (u.timer <= 0) { S.w.bridge = true; S.version++; say(S, 'bridge down'); tell(S, { k: 'bridge' }) }
  },
  sapper(S, u, line) {
    // with nobody to drop the bridge, it fills the canal in
    if (!S.w.bridge && u.x > 66 && u.y > 55 && !(active(S.U.diver) && !S.U.diver.parts.tool.broken)) {
      if ((u.fill = (u.fill || 0) + DT) > 38) { S.w.bridge = S.w.causeway = true; S.version++; say(S, 'canal filled in'); tell(S, { k: 'bridge' }) }
      u.want = sin(S.t * 2.2) * 2.5
      return
    }
    column(S, u, line)
  },
  lurker(S, u, line) {
    if (!S.w.bridge || u.x < 86 || u.parts.tool.broken) return column(S, u, line)
    const hole = S.w.pits[0]
    if (u.rockets && !u.done) {
      if (!u.phase) { toward(S, u, hole.x, hole.y, speed(u)); if (dist(u, hole) < 1) { u.phase = 'dug in'; say(S, 'lurker dug in') } }
      const c = S.cars.filter(c => !c.gone && c.y > 2 && c.y < H - 2).sort((a, b) => dist(a, u) - dist(b, u))[0]
      if (c && dist(c, u) < min(62, sight(S)) && S.t > (u.fired || 0) + 0.9 && (u.phase || dist(c, u) < 30)) { const y = rocket(S, u, c); u.face = y }
      if (S.cars.length === 2 && S.cars.every(c => c.gone)) u.done = true
      return
    }
    column(S, u, line)
  },
  climber(S, u, line) {
    const w = S.w, T = S.tower
    if (u.phase === 'up') {
      u.high = true; u.z0 = min(4, u.z0 + 2.2 * DT); u.x += (WALL - u.x) * 2 * DT; stand(u)
      if (u.z0 >= 4) { u.phase = 'top'; u.timer = 0.6; say(S, 'climber on the wall') }
      return
    }
    if (u.phase === 'top') {
      if (T.down || !u.rockets || u.parts.tool.broken) { u.phase = 'over'; u.z0 = 0; u.high = false; u.x = WALL + 2.4; stand(u); u.stir = true; return }
      if (u.timer <= 0) { u.face = rocket(S, u, T); u.timer = 1.5 }
      return
    }
    if (u.phase === 'over') return inside_(S, u)
    if (!w.bridge || u.x < 86) return column(S, u, line)
    if (toward(S, u, 147.6, 27, speed(u)) || dist(u, { x: 147.6, y: 27 }) < 1) { u.phase = 'up'; u.high = true; say(S, 'climber going up') }
  },
  gunner(S, u, line) { column(S, u, line - 2) },
  mechanic(S, u, line) {
    if (!u.parts.tool.broken && u.kits > 0) {
      let p = u.patient
      const hurt = q => q !== u && q.present && !q.gone && !q.high && (q.z0 > -2) && Object.values(q.parts).some(k => k.broken) && (q.x < WALL - 1 || S.w.gate.gone) && q.x < 194
      if (p && !hurt(p)) p = null
      if (!p) { let best = 48; for (const q of S.units) if (hurt(q)) { const d = dist(q, u) - (q.key === 'hands' ? 30 : q.key === 'scout' ? -26 : q.down ? 12 : 0); if (d < best) { best = d; p = q } } u.work = 0 }
      u.patient = p
      if (p) {
        if (dist(p, u) > p.R + u.R + 1) { dist(p, u) < 7 ? steer(u, p, speed(u) * 0.6) : toward(S, u, clamp(Math.round(p.x / 4) * 4, 2, W - 2), clamp(Math.round(p.y / 4) * 4, 2, H - 2), speed(u)); return }
        u.busy = true
        if ((u.work += DT) > (p.down ? 2.4 : 1.7)) {
          const [name, k] = Object.entries(p.parts).filter(([, k]) => k.broken).sort((a, b) => (b[0] === 'core') - (a[0] === 'core'))[0]
          k.broken = false; k.hp = k.full * 0.8; u.kits--; u.work = 0
          if (name === 'core') { p.down = false; S.version++; say(S, `${p.name} running again`) } else say(S, `${p.name}'s ${name === 'drive' ? 'drive' : p.tool} swapped`)
        }
        return
      }
    }
    u.busy = false
    column(S, u, line - 4)
  },
  walker(S, u, line) {
    const w = S.w
    if (!w.gate.gone) {
      const lead = S.lead
      if (u.phase !== 'gate' && u.x > 102 && lead && lead.x > 125) { u.phase = 'gate'; say(S, 'walker running for the gate') }
      if (u.phase !== 'gate') return column(S, u, line)
      const c = S.charges[0]
      if (c && !c.gone) return steer(u, { x: 141, y: 45 }, speed(u))
      if (toward(S, u, 148.6, LANE, speed(u)) || dist(u, { x: 148.6, y: LANE }) < 1.2) {
        if ((u.set = (u.set || 0) + DT) > 1.1) { S.charges.push({ x: 149.4, y: LANE, w: 3.5, at: S.t + 1.6 }); u.set = 0; say(S, 'charge on the gate') }
      }
      return
    }
    inside_(S, u)
  },
  hands(S, u, line) {
    const w = S.w
    if (!w.gate.gone) return column(S, u, line - 4)
    const W_ = S.U.walker, C = S.U.climber
    if (!active(W_) && w.door && !w.door.gone && active(C) && C.phase === 'over') {      // no walker: the climber takes it over the roof
      if (dist(u, { x: 193.4, y: 44 }) > 1.5) return toward(S, u, 193.4, 44, speed(u))
      if (dist(C, u) < 4 && (u.lift = (u.lift || 0) + DT) > 24) { u.x = 214; u.y = 55; C.x = 216; C.y = 49; u.stir = C.stir = true; w.door.gone = true; S.version++; say(S, 'over the roof') }
      return
    }
    if (!w.door.gone) return u.x > 186 ? toward(S, u, 190, 54, speed(u)) : column(S, u, 1e9)
    if (u.x < 194 && S.guards.some(g => g.home === 'hall' && !g.down)) return toward(S, u, 192.5, 55, speed(u))
    if (u.x > 194 && u.x < 209 && S.guards.some(g => g.home === 'control' && !g.down)) return toward(S, u, 200, 50, speed(u))
    toward(S, u, 218.2, 57.6, speed(u))
    if (dist(u, { x: 218.2, y: 57.6 }) < 1.3 && !u.parts.tool.broken) {
      if (!u.at) { u.at = true; say(S, 'small one at the console') }
      if ((S.taken += DT) > 4) finish(S, true, 'base shut down')
    }
  },
}
// past the gate, the walker and the climber clear the way to the console
function inside_(S, u) {
  const w = S.w, alive = h => S.guards.some(g => g.home === h && !g.down)
  if (u.key === 'climber' && !w.gate.gone) {
    if (active(S.U.walker) && dist(S.U.walker, { x: 148, y: LANE }) < 30) return toward(S, u, 157, 24, speed(u))
    if (toward(S, u, 152, 46, speed(u)) || dist(u, { x: 152, y: 46 }) < 1.5) if ((u.open = (u.open || 0) + DT) > 24) { w.gate.gone = true; S.version++; gather(S); say(S, 'gate opened from inside'); tell(S, { k: 'bridge' }) }
    return
  }
  if (!w.door.gone) {
    if (u.key === 'climber') return toward(S, u, 193.2, 42, speed(u))
    if (S.charges.some(c => c.door && !c.gone)) return steer(u, { x: 189, y: 46 }, speed(u))
    if (toward(S, u, 194.6, LANE, speed(u)) || dist(u, { x: 194.6, y: LANE }) < 1) if ((u.set = (u.set || 0) + DT) > 0.6) { S.charges.push({ x: 195.5, y: LANE, w: 0.45, at: S.t + 1, door: true }); u.set = 0; say(S, 'charge on the door') }
    return
  }
  if (u.key === 'climber') return toward(S, u, 192, 44, speed(u))
  if (alive('hall')) return toward(S, u, 199, 49, speed(u) * 0.8)
  if (alive('control')) return toward(S, u, 211.5, 42, speed(u) * 0.8)
  toward(S, u, 214, 47, speed(u))
}
