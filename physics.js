// The physics under Ten Machines: rounds that fly, armour, blasts, and bodies that get pushed.
// Metres, seconds, kilograms, joules. x runs east, y south, z up. Nothing here knows about the battle.

export const DT = 1 / 60, G = 9.81
const AIR = 1.225, WATER = 1000                 // kg per cubic metre
const { hypot, max, min, abs, sqrt, exp, log, cos, sin, PI } = Math

// ---------------------------------------------------------------- dice

export function dice(a) {                       // mulberry32: the same seed gives the same battle
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
export const normal = R => sqrt(-2 * log(1 - R())) * cos(2 * PI * R())      // Box and Muller

// ---------------------------------------------------------------- rounds

// m mass, d calibre, v muzzle velocity, cd drag coefficient; he is the explosive in kg of TNT.
export const AMMO = {
  rifle:  { m: 0.008, d: 0.0076, v: 830,  cd: 0.30, he: 0 },
  heavy:  { m: 0.046, d: 0.0127, v: 880,  cd: 0.30, he: 0 },
  cannon: { m: 0.180, d: 0.025,  v: 1050, cd: 0.32, he: 0.03 },
  rocket: { m: 5.0,   d: 0.09,   v: 45,   cd: 0.35, he: 3.0, thrust: 2600, burn: 0.55 },
  mortar: { m: 4.2,   d: 0.081,  v: 0,    cd: 0,    he: 1.0 },
  grenade:{ m: 0.4,   d: 0.06,   v: 0,    cd: 0.5,  he: 0.18 },
  shard:  { m: 0.002, d: 0.008,  v: 1250, cd: 1.1,  he: 0 },
}
for (const [name, a] of Object.entries(AMMO)) {
  a.name = name
  a.k = 0.5 * AIR * a.cd * PI * a.d * a.d / 4 / a.m       // drag: dv/ds = -k v
  a.wet = a.k * WATER / AIR
}

// A round under quadratic drag loses speed as v(t) = v / (1 + k v t) and covers ln(1 + k v t) / k.
// Both are exact, so a step of any length lands where the true path does.
export const slowed = (v, k, t) => k ? v / (1 + k * v * t) : v
export const covered = (v, k, t) => k ? log(1 + k * v * t) / k : v * t
export const timeTo = (s, v, k) => k ? (exp(k * s) - 1) / (k * v) : s / v

// ---------------------------------------------------------------- armour

// De Marre's formula: the speed at which a round just gets through t mm of steel struck at an
// angle whose cosine is c. (His units: kilograms and decimetres.)
export const limit = (a, t, c) => 2400 * (a.d * 10) ** 0.75 * (t / 100) ** 0.7 / (sqrt(a.m) * max(c, 0.05))

// What a round does when it meets steel. v is its velocity and n the outward normal it meets.
// It goes through with sqrt(v^2 - limit^2) left (Recht and Ipson), glances off if it comes in
// flatter than about 55 degrees, or breaks up.
export function strike(a, v, n, t, R) {
  const s = hypot(v.x, v.y, v.z) || 1e-9, vn = v.x * n.x + v.y * n.y + v.z * n.z, c = -vn / s
  const vl = limit(a, t, c)
  if (s > vl) { const f = sqrt(1 - (vl / s) ** 2); return { how: 'through', v: { x: v.x * f, y: v.y * f, z: v.z * f } } }
  if (c < 0.574) {
    const e = 0.25 + 0.2 * R(), mu = 0.12 + 0.2 * R(), j = 0.05 * s
    return { how: 'glance', v: { x: (v.x - vn * n.x) * (1 - mu) - e * vn * n.x + j * (R() - 0.5),
                                 y: (v.y - vn * n.y) * (1 - mu) - e * vn * n.y + j * (R() - 0.5),
                                 z: (v.z - vn * n.z) * (1 - mu) - e * vn * n.z + j * (R() - 0.3) } }
  }
  return { how: 'stop', v: { x: 0, y: 0, z: 0 } }
}

// ---------------------------------------------------------------- blasts

// Peak overpressure (Pa) and impulse (Pa s) of w kg of TNT at r metres, by Sadovsky's formulas,
// which depend on distance only through r / w^(1/3) (Hopkinson's scaling).
export function blastAt(w, r) {
  const q = Math.cbrt(w), z = max(r, 0.35) / q
  return { p: 1e6 * (0.085 / z + 0.3 / (z * z) + 0.8 / (z * z * z)), i: 200 * q / z }
}

// ---------------------------------------------------------------- shapes

// A box standing on the ground: centre, half length, half width, angle, bottom and top.
export function box(x, y, hl, hw, a = 0, z0 = 0, z1 = 1) { return { x, y, hl, hw, a, z0, z1, ca: cos(a), sa: sin(a), rad: hypot(hl, hw) } }

// Where the segment p + t d (0 <= t <= 1) enters and leaves box b, and the normal of the face it
// enters by: the three-slab test, done in the box's own frame.
const HIT = { t0: 0, t1: 0, nx: 0, ny: 0, nz: 0, face: 0 }
export function cut(b, px, py, pz, dx, dy, dz) {
  const rx = px - b.x, ry = py - b.y
  const ox = rx * b.ca + ry * b.sa, oy = -rx * b.sa + ry * b.ca
  const ex = dx * b.ca + dy * b.sa, ey = -dx * b.sa + dy * b.ca
  let t0 = -1e9, t1 = 1e9, face = -1
  if (abs(ex) < 1e-12) { if (abs(ox) > b.hl) return null }
  else {
    const u = (-b.hl - ox) / ex, w = (b.hl - ox) / ex, lo = min(u, w)
    if (lo > t0) { t0 = lo; face = ex > 0 ? 2 : 0 }           // 0 front, 2 back
    t1 = min(t1, max(u, w))
  }
  if (abs(ey) < 1e-12) { if (abs(oy) > b.hw) return null }
  else {
    const u = (-b.hw - oy) / ey, w = (b.hw - oy) / ey, lo = min(u, w)
    if (lo > t0) { t0 = lo; face = ey > 0 ? 3 : 1 }           // 1 right, 3 left
    t1 = min(t1, max(u, w))
  }
  if (abs(dz) < 1e-12) { if (pz < b.z0 || pz > b.z1) return null }
  else {
    const u = (b.z0 - pz) / dz, w = (b.z1 - pz) / dz, lo = min(u, w)
    if (lo > t0) { t0 = lo; face = dz < 0 ? 4 : 5 }           // 4 top, 5 underneath
    t1 = min(t1, max(u, w))
  }
  if (t0 > t1 || t0 < 0 || t0 > 1) return null
  HIT.t0 = t0; HIT.t1 = t1; HIT.face = face; HIT.nx = HIT.ny = HIT.nz = 0
  if (face === 0 || face === 2) { const s = face ? -1 : 1; HIT.nx = s * b.ca; HIT.ny = s * b.sa }
  else if (face === 1 || face === 3) { const s = face === 1 ? 1 : -1; HIT.nx = -s * b.sa; HIT.ny = s * b.ca }
  else HIT.nz = face === 4 ? 1 : -1
  return HIT
}

// Does the line of sight from a to b pass over or beside every box in the list?
export function clear(boxes, ax, ay, az, bx, by, bz, skip) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy || 1e-9
  for (const b of boxes) {
    if (b.gone || (skip && b.name === skip)) continue
    const f = max(0, min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / L2)), ex = ax + dx * f - b.x, ey = ay + dy * f - b.y
    if (ex * ex + ey * ey > b.rad * b.rad) continue
    if (cut(b, ax, ay, az, dx, dy, dz)) return false
  }
  return true
}

// ---------------------------------------------------------------- bodies

// An impulse (jx, jy) at a point changes a body's speed by J / m and its spin by r x J / I.
export function push(b, jx, jy, x = b.x, y = b.y) {
  if (!(b.m < 1e8)) return
  b.vx += jx / b.m; b.vy += jy / b.m
  b.w += ((x - b.x) * jy - (y - b.y) * jx) / b.I
}

// Tracks and wheels: along its heading a machine can change speed by at most `acc`, and sideways it
// only slides, losing mu g every second. What a blast or a ram gives it, friction has to take back.
export function drive(b, want, turn, acc, mu, dt) {
  const hx = cos(b.a), hy = sin(b.a)
  let f = b.vx * hx + b.vy * hy, s = -b.vx * hy + b.vy * hx
  f += max(-acc * dt, min(acc * dt, want - f))
  const g = mu * G * dt
  s = abs(s) <= g ? 0 : s - Math.sign(s) * g
  const spin = 9 * dt
  b.w += max(-spin, min(spin, turn - b.w))
  b.vx = f * hx - s * hy; b.vy = f * hy + s * hx
}
export function move(b, dt) {
  b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt
}

// Bodies are made of circles for bumping into things. Two that touch are pushed apart by their
// masses, and exchange the impulse that stops them closing, at the point where they touch.
const E = 0.15
function meet(a, b, nx, ny, deep, px, py) {
  const ia = a.m < 1e8 ? 1 / a.m : 0, ib = b && b.m < 1e8 ? 1 / b.m : 0, sum = ia + ib
  if (!sum) return 0
  a.x -= nx * deep * ia / sum; a.y -= ny * deep * ia / sum
  if (b) { b.x += nx * deep * ib / sum; b.y += ny * deep * ib / sum }
  const rax = px - a.x, ray = py - a.y, rbx = b ? px - b.x : 0, rby = b ? py - b.y : 0
  const vx = (b ? b.vx - b.w * rby : 0) - (a.vx - a.w * ray), vy = (b ? b.vy + b.w * rbx : 0) - (a.vy + a.w * rax)
  const vn = vx * nx + vy * ny
  if (vn >= 0) return 0
  const ka = rax * ny - ray * nx, kb = rbx * ny - rby * nx
  const j = -(1 + E) * vn / (sum + (ia ? ka * ka / a.I : 0) + (ib ? kb * kb / b.I : 0))
  if (ia) push(a, -j * nx, -j * ny, px, py)
  if (ib) push(b, j * nx, j * ny, px, py)
  return j
}
export function bump(a, b) {
  const far = a.R + b.R, dx0 = b.x - a.x, dy0 = b.y - a.y
  if (dx0 * dx0 + dy0 * dy0 > far * far) return 0
  let j = 0
  for (const p of a.circles) for (const q of b.circles) {
    const ca = cos(a.a), sa = sin(a.a), cb = cos(b.a), sb = sin(b.a)
    const ax = a.x + p.x * ca - p.y * sa, ay = a.y + p.x * sa + p.y * ca
    const bx = b.x + q.x * cb - q.y * sb, by = b.y + q.x * sb + q.y * cb
    let dx = bx - ax, dy = by - ay, d = hypot(dx, dy), r = p.r + q.r
    if (d >= r) continue
    if (d < 1e-6) { dx = 1; dy = 0; d = 1e-6 }
    const nx = d < 1e-5 ? 1 : dx / d, ny = d < 1e-5 ? 0 : dy / d
    j = max(j, meet(a, b, nx, ny, r - d, ax + nx * p.r, ay + ny * p.r))
  }
  return j
}
// a body against something fixed
export function bumpBox(a, b) {
  const dx0 = b.x - a.x, dy0 = b.y - a.y, far = a.R + b.rad
  if (dx0 * dx0 + dy0 * dy0 > far * far) return 0
  let j = 0
  for (const p of a.circles) {
    const ca = cos(a.a), sa = sin(a.a), x = a.x + p.x * ca - p.y * sa, y = a.y + p.x * sa + p.y * ca
    const rx = x - b.x, ry = y - b.y, u = rx * b.ca + ry * b.sa, v = -rx * b.sa + ry * b.ca
    const cu = max(-b.hl, min(b.hl, u)), cv = max(-b.hw, min(b.hw, v))
    let nu = u - cu, nv = v - cv, d = hypot(nu, nv), deep
    if (d >= p.r) continue
    if (d > 1e-9) { nu /= d; nv /= d; deep = p.r - d }
    else {                                       // the circle's middle is inside: out by the nearest face
      const eu = b.hl - abs(u), ev = b.hw - abs(v)
      if (eu < ev) { nu = u < 0 ? -1 : 1; nv = 0; deep = eu + p.r } else { nu = 0; nv = v < 0 ? -1 : 1; deep = ev + p.r }
    }
    const nx = nu * b.ca - nv * b.sa, ny = nu * b.sa + nv * b.ca
    j = max(j, meet(a, null, -nx, -ny, deep, x - nx * p.r, y - ny * p.r))
  }
  return j
}

// ---------------------------------------------------------------- aiming

// Where to point a gun to hit something moving: the time of flight t solves |p + u t| = s(t), with
// s(t) the distance a round covers against drag, found by iterating; the aim is then raised by the
// g t^2 / 2 the round will fall.
export function lead(gun, target, a) {
  let t = 0, x = target.x, y = target.y
  for (let i = 0; i < 4; i++) {
    x = target.x + (target.vx || 0) * t; y = target.y + (target.vy || 0) * t
    t = timeTo(hypot(x - gun.x, y - gun.y), a.v, a.k)
  }
  const d = hypot(x - gun.x, y - gun.y)
  return { yaw: Math.atan2(y - gun.y, x - gun.x), pitch: Math.atan2(target.z - gun.z + 0.5 * G * t * t, d), d, t }
}
export const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a }

// The chance that a round scattered by sigma radians each way lands in a rectangle of half-sides
// (a, b) at range d: what ten.mjs holds the flying rounds up against.
export const inRect = (a, b, s) => erf(a / (s * Math.SQRT2)) * erf(b / (s * Math.SQRT2))
export function erf(x) {                         // Abramowitz and Stegun 7.1.26
  const s = Math.sign(x), a = abs(x), t = 1 / (1 + 0.3275911 * a)
  return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a))
}
