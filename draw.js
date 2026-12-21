// Draws a night as a plan in pen and ink. Every line is a little off, the way a hand draws it,
// and off the same way every time, since each stroke takes its wobble from where it is.
import { W, H, X, at } from './sim.js'

const INK = '#141414', PAPER = '#fff'
const SERIF = '"EB Garamond", Garamond, "Times New Roman", serif'
let ground = new WeakMap()            // the parts of the plan that never change, drawn once a night
export const forget = () => { ground = new WeakMap() }

export function draw(ctx, S, px, dpr, focus) {
  const u = 1 / px
  let bg = ground.get(S.w)
  if (!bg || bg.width !== ctx.canvas.width) {
    bg = document.createElement('canvas')
    bg.width = ctx.canvas.width; bg.height = ctx.canvas.height
    const g = bg.getContext('2d')
    g.setTransform(px * dpr, 0, 0, px * dpr, 0, 0)
    land(g, S, pen(g, u), u)
    ground.set(S.w, bg)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(bg, 0, 0)
  ctx.setTransform(px * dpr, 0, 0, px * dpr, 0, 0)
  night(ctx, S, pen(ctx, u), u, focus)
}

// ---------------------------------------------------------------- a hand

function hash(a, b, c) {
  let h = Math.imul(Math.round(a * 10) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(b * 10) + c * 7919, 0xc2b2ae35)
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12
  return h >>> 0
}
function dice(seed) {
  let a = seed | 0
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function pen(ctx, u) {
  const P = {
    ink(a = 1, w = 1, seed = 0) {
      ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.fillStyle = INK
      ctx.lineWidth = w * u * (0.85 + 0.3 * dice(hash(seed, w, 1))()); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    },
    // a stroke from one point to another: it bows a little, and lands not quite where it was aimed
    line(x1, y1, x2, y2, wob = 1, k = 1) {
      const R = dice(hash(x1 + x2, y1 + y2, k)), L = Math.hypot(x2 - x1, y2 - y1) || 1
      const nx = -(y2 - y1) / L, ny = (x2 - x1) / L
      const amp = Math.min(3, 0.7 + L / u / 160) * u * wob
      const a1 = R() - 0.5, a2 = (R() - 0.5) * 0.6, p2 = R() * 6.28, p3 = R() * 6.28, f3 = 3 + 4 * R()
      const e = 0.9 * u * wob, sx = (R() - 0.5) * e, sy = (R() - 0.5) * e, ex = (R() - 0.5) * e, ey = (R() - 0.5) * e
      const shake = 0.28 * u * Math.min(1, wob * 2)
      const n = Math.max(2, Math.ceil(L / u / 7))
      ctx.beginPath()
      let qx, qy
      for (let i = 0; i <= n; i++) {
        const t = i / n, off = amp * (a1 * 2 * Math.sin(Math.PI * t) + a2 * Math.sin(2 * Math.PI * t + p2))
          + shake * Math.sin(f3 * Math.PI * t * Math.max(1, L / u / 40) + p3)
        const x = x1 + (x2 - x1) * t + nx * off + sx * (1 - t) + ex * t, y = y1 + (y2 - y1) * t + ny * off + sy * (1 - t) + ey * t
        if (!i) ctx.moveTo(x, y)
        else ctx.quadraticCurveTo(qx, qy, (qx + x) / 2, (qy + y) / 2)
        qx = x; qy = y
      }
      ctx.lineTo(qx, qy)
      ctx.stroke()
    },
    // a ring drawn in one go: it never quite closes, or it runs on a little past where it began
    ring(x, y, r, k = 2, moving = false) {     // a moving thing keeps its shape: it is seeded by k alone
      const R = dice(moving ? hash(0, 0, k) : hash(x, y, k)), t0 = R() * 6.28, sweep = 6.28 + (R() * 0.5 - 0.15)
      const w1 = 0.02 + R() * 0.06, p1 = R() * 6.28, drift = (R() - 0.5) * 0.08, p5 = R() * 6.28
      const n = Math.max(24, Math.ceil(r / u * 1.8))
      ctx.beginPath()
      let qx, qy
      for (let i = 0; i <= n; i++) {
        const f = i / n, t = t0 + sweep * f
        const rr = r * (1 + w1 * Math.sin(2 * t + p1) + drift * f) + 0.45 * u * Math.sin(5 * t + p5)
        const x1 = x + Math.cos(t) * rr, y1 = y + Math.sin(t) * rr
        if (!i) ctx.moveTo(x1, y1); else ctx.quadraticCurveTo(qx, qy, (qx + x1) / 2, (qy + y1) / 2)
        qx = x1; qy = y1
      }
      ctx.lineTo(qx, qy)
      ctx.stroke()
    },
    blob(x, y, r, k = 3, moving = false) {
      const R = dice(moving ? hash(0, 0, k) : hash(x * 3, y * 3, k)), n = 9, t0 = R() * 6.28
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        const t = t0 + 6.28 * i / n, rr = r * (0.86 + 0.28 * R())
        i ? ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr) : ctx.moveTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr)
      }
      ctx.closePath(); ctx.fill()
    },
    cross(x, y, s, k = 4) {
      const R = dice(hash(x, y, k)), a = R() * 0.7 - 0.35, b = a + (R() - 0.5) * 0.5
      const s1 = s * (0.75 + 0.5 * R()), s2 = s * (0.75 + 0.5 * R()), ox = (R() - 0.5) * s * 0.5, oy = (R() - 0.5) * s * 0.5
      const c = Math.cos(a) * s1, d = Math.sin(a) * s1, c2 = Math.cos(b) * s2, d2 = Math.sin(b) * s2
      P.line(x - c + d, y - d - c, x + c - d, y + d + c, 0.5, k)
      P.line(x - c2 - d2 + ox, y + c2 - d2 + oy, x + c2 + d2 + ox, y - c2 + d2 + oy, 0.5, k + 1)
    },
    // a dotted line, dot by dot
    dots(pts, gap, k = 5) {
      const R = dice(hash(pts[0].x, pts[0].y, k)), r = ctx.lineWidth * 0.5
      let carry = 0
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y)
        let s = carry
        for (; s < L; s += gap * (0.6 + 0.9 * R())) {
          const x = a.x + (b.x - a.x) * s / L + (R() - 0.5) * 1.3 * u, y = a.y + (b.y - a.y) * s / L + (R() - 0.5) * 1.3 * u
          ctx.beginPath(); ctx.arc(x, y, r * (0.65 + 0.75 * R()), 0, 6.28); ctx.fill()
        }
        carry = s - L
      }
    },
    path(pts, wob = 1, k = 6) { for (let i = 1; i < pts.length; i++) P.line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, wob, k + i) },
    arcPts(x, y, r, a0, a1, step) {
      const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / step)), out = []
      for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; out.push({ x: x + Math.cos(t) * r, y: y + Math.sin(t) * r }) }
      return out
    },
    text(t, x, y, size, { italic = true, a = 0.85, angle = 0, halo = false } = {}) {
      ctx.save()
      ctx.translate(x, y); ctx.rotate(angle)
      ctx.font = `${italic ? 'italic ' : ''}${size * u}px ${SERIF}`
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${italic ? 0.6 * u : 0}px`
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      if (halo) { ctx.globalAlpha = 1; ctx.lineWidth = 4 * u; ctx.strokeStyle = PAPER; ctx.strokeText(t, 0, 0) }
      ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.fillText(t, 0, 0)
      ctx.restore()
    },
  }
  return P
}

// ---------------------------------------------------------------- the ground, drawn once

function land(ctx, S, P, u) {
  const w = S.w
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)

  // a ruled frame
  const e = 1.5 * u
  P.ink(0.9, 1.1, 1)
  P.line(e, e, W - e, e, 0.6, 11); P.line(W - e, e, W - e, H - e, 0.6, 12)
  P.line(W - e, H - e, e, H - e, 0.6, 13); P.line(e, H - e, e, e, 0.6, 14)

  // the treeline, small loops
  for (const t of w.trees) { P.ink(0.55, 0.9, t.x); P.ring(t.x, t.y, Math.max(t.r, 2.4 * u), 21) }

  // the river, lined the way old maps line water: close to each bank, wider towards the middle.
  // Its banks wander by a couple of metres, which the simulation does not notice.
  const bank = (x0, side, y) => x0 + side * (1.6 * Math.sin(y / 47 + w.cy) + 0.7 * Math.sin(y / 13 + w.y0))
  const course = (x0, side, d) => Array.from({ length: 29 }, (_, i) => { const y = i * H / 28; return { x: bank(x0, side, y) + side * -d, y } })
  P.ink(0.9, 1.2, 2); P.path(course(X.river, 1, 0), 0.5, 31); P.path(course(X.riverEnd, 1, 0), 0.5, 32)
  P.ink(0.45, 0.8, 3)
  for (const [i, d] of [2.2, 5, 8.5, 13].entries()) {
    P.path(course(X.river, 1, -d), 0.6, 40 + 30 * i)
    P.path(course(X.riverEnd, 1, d), 0.6, 200 + 30 * i)
  }

  // the minefield's fence, a dotted line of stakes
  P.ink(0.6, 1, 4)
  P.dots([{ x: X.mines, y: 6 }, { x: X.minesEnd, y: 6 }, { x: X.minesEnd, y: H - 6 }, { x: X.mines, y: H - 6 }, { x: X.mines, y: 6 }], 7 * u, 61)

  // craters, with their slopes hachured inwards
  for (const c of w.craters) {
    P.ink(0.85, 1, c.x); P.ring(c.x, c.y, c.r, 71)
    const n = Math.max(9, Math.round(c.r * 1.4)), R = dice(hash(c.x, c.y, 72))
    P.ink(0.6, 0.8, c.y)
    for (let i = 0; i < n; i++) {
      const a = 6.28 * (i + R() * 0.4) / n, l = Math.min(3.4, c.r * 0.42) * (0.6 + 0.6 * R())
      P.line(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, c.x + Math.cos(a) * (c.r - l), c.y + Math.sin(a) * (c.r - l), 0.2, 73 + i)
    }
  }

  // the wall, gone over twice, with gaps for the gate and the patrol's door
  const gy = w.gy, dy = w.door.y
  for (const [y1, y2] of [[0, dy - 5], [dy + 5, gy - 7], [gy + 7, H]]) {
    P.ink(1, 2.2, y1); P.line(X.wall, y1, X.wall, y2, 0.8, 81)
    P.ink(1, 1.4, y2); P.line(X.wall + 1.2 * u, y1, X.wall + 1.2 * u, y2, 0.8, 82)
  }

  // the control building: double walls, a door, stairs, a second door, the console
  const b = w.base, t = 2.2
  const walls = (o, k) => P.path([{ x: b.x + o, y: b.door.y - 6 }, { x: b.x + o, y: b.y + o }, { x: b.x + b.w - o, y: b.y + o },
                                  { x: b.x + b.w - o, y: b.y + b.h - o }, { x: b.x + o, y: b.y + b.h - o }, { x: b.x + o, y: b.door.y + 6 }], 0.6, k)
  P.ink(1, 1.2, 5); walls(0, 90); walls(t, 100)
  P.ink(1, 1, 6); P.line(b.x, b.door.y - 6, b.x + 12, b.door.y - 6, 0.4, 110)
  P.ink(0.7, 0.8, 7); P.dots(P.arcPts(b.x, b.door.y - 6, 12, 0, Math.PI / 2, 3), 2.6 * u, 111)
  const sx = b.stairs.x, sy = b.stairs.y
  P.ink(1, 1, 8)
  P.path([{ x: sx - 8, y: sy - 16 }, { x: sx + 8, y: sy - 16 }, { x: sx + 8, y: sy + 16 }, { x: sx - 8, y: sy + 16 }, { x: sx - 8, y: sy - 16 }], 0.5, 120)
  P.ink(0.8, 0.8, 9)
  for (let y = sy - 12.8, i = 0; y < sy + 16; y += 3.2, i++) P.line(sx - 8, y, sx + 8, y, 0.4, 130 + i)
  P.line(sx, sy + 12, sx, sy - 12, 0.3, 129)                                      // the arrow up the stairs
  P.line(sx, sy - 12, sx - 2.5, sy - 8, 0.2, 128); P.line(sx, sy - 12, sx + 2.5, sy - 8, 0.2, 127)
  P.ink(1, 1.5, 10)
  P.line(b.inner.x - 14, b.y + t, b.inner.x - 14, b.inner.y - 7, 0.5, 140); P.line(b.inner.x - 14, b.inner.y + 7, b.inner.x - 14, b.y + 90, 0.5, 141)
  const c = b.console
  P.ink(1, 1, 11)
  P.path([{ x: c.x - 7, y: c.y - 12 }, { x: c.x + 7, y: c.y - 12 }, { x: c.x + 7, y: c.y - 7 }, { x: c.x - 7, y: c.y - 7 }, { x: c.x - 7, y: c.y - 12 }], 0.3, 150)
  P.ink(0.8, 0.7, 12)
  for (let x = c.x - 6, i = 0; x < c.x + 7; x += 2, i++) P.line(x, c.y - 7, x + 3, c.y - 12, 0.2, 160 + i)

  // the guardhouse by the gate
  const hs = w.house
  P.ink(1, 1.1, 170)
  P.path([{ x: hs.x, y: hs.y }, { x: hs.x + hs.w, y: hs.y }, { x: hs.x + hs.w, y: hs.y + hs.h }, { x: hs.x, y: hs.y + hs.h }, { x: hs.x, y: hs.y }], 0.4, 171)

  // lettering, as on a survey
  const y = H - 14 * u, big = 13, small = 11.5
  P.text('treeline', 32, y, small, { halo: true })
  P.text('sensors', 190, y, big)
  P.text('river', (X.river + X.riverEnd) / 2, H / 2 + 70, small, { angle: -Math.PI / 2, halo: true })
  P.text('mines', 450, y, big, { halo: true })
  P.text('open ground', 660, y, big)
  P.text('wall', X.wall - 12, 120, small, { angle: -Math.PI / 2 })
  P.text('control building', b.x + b.w / 2, b.y + b.h + 12, small)
  P.text('tower', w.tower.x + 16, w.tower.y - 9, small)
  P.text('stairs', sx + 18, sy + 22, 10.5)
  P.text('guardhouse', hs.x + hs.w / 2, hs.y + hs.h + 9, 10.5)
  P.text('console', c.x - 22, c.y - 9, 10.5)
}

// ---------------------------------------------------------------- the night, drawn every frame

function night(ctx, S, P, u, focus) {
  const w = S.w

  // the sensors: faint where nobody knows of them, firm where the scout has felt them
  for (const s of w.sensors) {
    if (s.tripped) { P.ink(1, 1.5, s.x); P.ring(s.x, s.y, s.r, 201); P.blob(s.x, s.y, 2.2 * u, 202) }
    else if (s.known) { P.ink(0.75, 1, s.x); P.ring(s.x, s.y, s.r, 201); P.blob(s.x, s.y, 1.5 * u, 202) }
    else { P.ink(0.35, 0.9, s.y); P.dots(P.arcPts(s.x, s.y, s.r, 0, 6.28, 4.5 * u), 4.5 * u, 203) }
  }

  // the scout's way, dotted in as it goes
  const sc = S.U.scout
  if (sc.present) {
    const reach = Math.min(sc.order === 'lead' ? sc.s : S.k.bank, S.k.bank), pts = [{ x: X.tree, y: w.y0 }]
    for (let i = 2; i < S.p.pts.length && S.p.L[i] <= reach; i++) pts.push(S.p.pts[i])
    pts.push(at(S.p, reach))
    if (reach > X.tree) { P.ink(0.9, 1.1, 7); P.dots(pts, 3.2 * u, 210) }
  }

  // the culvert and what is left of its bars
  ctx.globalAlpha = 1; ctx.fillStyle = PAPER; ctx.fillRect(X.river + 6, w.cy - 4.5, X.riverEnd - X.river - 12, 9)
  P.ink(1, 1, 3)
  P.line(X.river + 6, w.cy - 4, X.riverEnd - 6, w.cy - 4, 0.4, 220)
  P.line(X.river + 6, w.cy + 4, X.riverEnd - 6, w.cy + 4, 0.4, 221)
  for (let i = 0; i < w.bars; i++) { const x = X.river + 12 + i * 5.5; P.line(x, w.cy - 4, x, w.cy + 4, 0.3, 230 + i) }

  // the mines
  for (const m of w.mines) {
    if (m.state === 'live') { P.ink(0.5, 0.9, m.x); P.cross(m.x, m.y, 1.9 * u, 240) }
    else if (m.state === 'lifted') { P.ink(0.6, 0.8, m.y); P.ring(m.x, m.y, 1.7 * u, 241) }
    else burst(P, m.x, m.y, 5, 1)
  }

  // the sapper's lane, marked with tape on either side
  const sp = S.U.sapper
  if (sp.present && (sp.phase === 'sweep' || sp.phase === 'lift' || S.laneClear)) {
    const x2 = S.laneClear ? X.minesEnd : Math.max(X.mines, sp.x)
    if (x2 > X.mines + 1) {
      P.ink(0.9, 1, 13)
      P.dots([{ x: X.mines, y: w.cy - 4 }, { x: x2, y: w.cy - 4 }], 2.6 * u, 250)
      P.dots([{ x: X.mines, y: w.cy + 4 }, { x: x2, y: w.cy + 4 }], 2.6 * u, 251)
    }
  }

  // the gate and the door, shut or swung open
  leaf(P, X.wall, w.gy - 7, 14, S.gateOpen, u, 260)
  leaf(P, X.wall, w.door.y - 5, 10, S.drones.length > 0, u, 270)

  // the tower, and the edge of what it can see
  const T = w.tower
  if (T.alive) {
    const sight = S.alarmed ? 260 : 110
    P.ink(0.45, 0.9, sight); P.dots(P.arcPts(T.x, T.y, sight, Math.PI / 2 + 0.05, 3 * Math.PI / 2 - 0.05, 5 * u), 5.5 * u, 280)
    P.ink(1, 1, 14)
    for (let i = 0; i < 6; i++) P.line(T.x - 4, T.y - 4 + i * 1.6, T.x + 4, T.y - 4 + i * 1.6, 0.25, 290 + i)
  }
  P.ink(1, 1.2, 15)
  P.path([{ x: T.x - 4, y: T.y - 4 }, { x: T.x + 4, y: T.y - 4 }, { x: T.x + 4, y: T.y + 4 }, { x: T.x - 4, y: T.y + 4 }, { x: T.x - 4, y: T.y - 4 }], 0.3, 300)
  if (!T.alive) { P.line(T.x - 5, T.y - 5, T.x + 5, T.y + 5, 0.3, 310); P.line(T.x - 5, T.y + 5, T.x + 5, T.y - 5, 0.3, 311) }

  // shots, the missile, blasts
  for (const f of S.fx) {
    const age = S.t - f.t
    if (f.kind === 'shot') {
      ctx.globalAlpha = (f.hit ? 0.75 : 0.25) * (1 - age / 0.3); ctx.lineWidth = 0.8 * u; ctx.strokeStyle = INK
      ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke()
    } else if (f.kind === 'missile') { P.ink(1 - age / 2, 1.6, 16); P.line(f.x1, f.y1, f.x2, f.y2, 0.5, 320) }
    else if (f.kind === 'blast') burst(P, f.x1, f.y1, 5 + 8 * age, 1 - age / 2)
  }

  // the guards: small open squares, faint while still indoors, crossed out once down
  for (const g of S.guards) {
    const r = 2.6 * u, hidden = g.state === 'house' || g.state === 'waiting'
    if (g.hp <= 0) { P.ink(0.45, 0.9, g.id); P.cross(g.x, g.y, r * 0.8, 500 + g.id); continue }
    P.ink(hidden ? 0.35 : 1, 1.1, g.id)
    P.path([{ x: g.x - r, y: g.y - r }, { x: g.x + r, y: g.y - r }, { x: g.x + r, y: g.y + r }, { x: g.x - r, y: g.y + r }, { x: g.x - r, y: g.y - r }], 0, 510)
  }

  // the patrol
  for (const d of S.drones) {
    const r = 4 * u
    P.ink(d.hp > 0 ? 1 : 0.5, 1.1, 17)
    if (d.hp > 0) P.path([{ x: d.x, y: d.y - r }, { x: d.x + r * 0.9, y: d.y + r * 0.6 }, { x: d.x - r * 0.9, y: d.y + r * 0.6 }, { x: d.x, y: d.y - r }], 0, 330)
    else P.cross(d.x, d.y, r * 0.6, 340)
  }

  // the ten, numbered as in the key below the plan
  const order = S.units.filter(m => m.present).sort((a, b) => (b.id === focus) - (a.id === focus))
  for (const m of order) {
    const r = (m.key === 'hands' ? 2.6 : 3.5) * u
    if (m.gone) { P.ink(1, 1.4, m.id); P.cross(m.x, m.y, r, 350 + m.id) }
    else if (m.down) {
      ctx.globalAlpha = 1; ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, 6.28); ctx.fill()
      P.ink(1, 1.1, m.id); P.ring(m.x, m.y, r, 360 + m.id); P.line(m.x - r, m.y + r, m.x + r, m.y - r, 0.2, 370 + m.id)
    } else { P.ink(1, 1, m.id); P.blob(m.x, m.y, r, 380 + m.id, true) }
    if (m.id === focus) { P.ink(1, 1, 18); P.ring(m.x, m.y, r + 4.5 * u, 390, true) }
  }
  const boxes = [], fs = 12.5 * u
  ctx.font = `${fs}px ${SERIF}`
  for (const m of order) {
    const label = String(m.id), tw = ctx.measureText(label).width
    const x = m.x + 5 * u + tw / 2, y = m.y - 6 * u, box = [x - tw / 2 - u, y - fs / 2, x + tw / 2 + u, y + fs / 2]
    if (m.id !== focus && boxes.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue
    boxes.push(box)
    P.text(label, x, y, 12.5, { italic: false, a: 1, halo: true })
  }
  ctx.globalAlpha = 1
}

function burst(P, x, y, r, a) {
  if (a <= 0) return
  P.ink(a, 1, 19)
  for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 4 + 0.3
    P.line(x + Math.cos(t) * r * 0.35, y + Math.sin(t) * r * 0.35, x + Math.cos(t) * r, y + Math.sin(t) * r, 0.25, 400 + i)
  }
}

// A door in plan: the leaf shut across the gap, or swung open with its swing dotted in.
function leaf(P, x, y, len, open, u, k) {
  P.ink(1, 1.3, k)
  if (!open) return P.line(x, y, x, y + len, 0.3, k)
  P.line(x, y, x + len, y, 0.3, k + 1)
  P.ink(0.7, 0.8, k + 2); P.dots(P.arcPts(x, y, len, 0, Math.PI / 2, 2.5 * u), 2.6 * u, k + 3)
}
