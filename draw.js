// Draws a battle in ink and wash, close enough to see the machines. Nothing here decides anything:
// it takes what the simulation reports (rounds, sparks, blasts, wrecks) and puts it on paper.
import { W, H, LANE, CANAL, WALL } from './sim.js'
import { dice } from './physics.js'

const { cos, sin, PI, min, max, abs, hypot, floor, sqrt, exp } = Math
const INK = '#1d1a16', PAPER = '#f6f2e8', BONE = '#fbf8f0', GREY = '#c9c4b6', DARK = '#8d877a', RED = '#b03a22'
const MUD = '#c2b291', EARTH = '#a99672', SLAB = '#dcd8cc', WATER = '#a3b2ae', GRASS = '#b9bd98', OLIVE = '#8b8d64', MOSS = '#6c6f4b'
const SERIF = '"EB Garamond", Garamond, "Times New Roman", serif'
const GP = 10, SP = 30                          // pixels a metre, for the ground and for the machines

// ---------------------------------------------------------------- a hand that wobbles

const R = dice(77)                              // the drawing has dice of its own, so looking never changes a battle
const rnd = (a, b) => a + (b - a) * R()
function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c }
function pen(g, w = 0.07, col = INK) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round' }
function stroke(g, pts, shut, wob = 0.035) {
  g.beginPath()
  const n = pts.length, m = shut ? n : n - 1
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = hypot(b[0] - a[0], b[1] - a[1]) || 1, k = max(2, Math.ceil(L / 0.7)), bow = rnd(-1, 1) * wob * min(2, L * 0.5)
    for (let j = i ? 1 : 0; j <= k; j++) {
      const t = j / k, o = bow * sin(PI * t) + rnd(-0.5, 0.5) * wob * 0.6
      const x = a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) / L * o, y = a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) / L * o
      i || j ? g.lineTo(x, y) : g.moveTo(x, y)
    }
  }
  if (shut) g.closePath()
}
function shape(g, pts, fill, w = 0.08, col = INK) { stroke(g, pts, true); if (fill) { g.fillStyle = fill; g.fill() } if (w) { pen(g, w, col); g.stroke() } }
function rect(g, x, y, w, h, fill, lw) { shape(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, lw) }
function round(g, x, y, r, fill, lw = 0.07) {
  const n = max(10, floor(r * 14)), p = rnd(0, 6), pts = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, q = r * (1 + 0.03 * sin(2 * a + p)); return [x + cos(a) * q, y + sin(a) * q] })
  g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath()
  if (fill) { g.fillStyle = fill; g.fill() }
  if (lw) { pen(g, lw); g.stroke() }
}
function line(g, x1, y1, x2, y2, w = 0.05, col = INK) { stroke(g, [[x1, y1], [x2, y2]], false); pen(g, w, col); g.stroke() }
function hatch(g, x, y, w, h, gap = 0.16, lw = 0.03) { for (let i = gap; i < w + h; i += gap) line(g, x + max(0, i - h), y + min(i, h), x + min(i, w), y + max(0, i - w), lw) }

// ---------------------------------------------------------------- the machines, seen from above, nose to the right

function sprite(hl, hw, paint) {
  const c = sheet((hl * 2 + 1) * SP, (hw * 2 + 1) * SP), g = c.getContext('2d')
  g.setTransform(SP, 0, 0, SP, c.width / 2, c.height / 2)
  paint(g)
  return c
}
function tracks(g, hl, hw, w) {
  for (const s of [-1, 1]) {
    const y = s > 0 ? hw - w : -hw
    rect(g, -hl, y, hl * 2, w, DARK, 0.09)
    for (let x = -hl + 0.18; x < hl - 0.05; x += 0.21) line(g, x, y + 0.05, x, y + w - 0.05, 0.045)
  }
}
function wheels(g, xs, hw, l, w) { for (const x of xs) for (const s of [-1, 1]) { rect(g, x - l / 2, s * hw - w / 2, l, w, DARK, 0.08); for (let i = 1; i < 4; i++) line(g, x - l / 2 + l * i / 4, s * hw - w / 2 + 0.03, x - l / 2 + l * i / 4, s * hw + w / 2 - 0.03, 0.03) } }
function barrel(g, x, l, w, brake) { rect(g, x, -w / 2, l, w, GREY, 0.06); if (brake) rect(g, x + l - 0.3, -w * 0.85, 0.32, w * 1.7, DARK, 0.06) }

const HULLS = {
  scout: g => {
    wheels(g, [-0.68, 0.68], 0.62, 0.62, 0.3)
    shape(g, [[-0.95, -0.4], [0.7, -0.34], [1.12, 0], [0.7, 0.34], [-0.95, 0.4]], BONE)
    line(g, -0.9, -0.15, 0.2, -0.12); line(g, -0.9, 0.15, 0.2, 0.12); round(g, 0.42, 0, 0.27, GREY); round(g, 0.42, 0, 0.12, RED, 0.04)
    line(g, -0.6, 0, -1.05, 0.55, 0.035)
  },
  diver: g => {
    for (const s of [-1, 1]) { rect(g, -1.65, s * 0.72 - 0.26, 1.5, 0.52, GREY); round(g, -1.35, s * 0.72, 0.2, DARK) }
    shape(g, [[-1.3, -0.5], [0.5, -0.62], [1.3, -0.4], [1.5, 0], [1.3, 0.4], [0.5, 0.62], [-1.3, 0.5]], BONE)
    round(g, 0.35, 0, 0.34, GREY); round(g, 0.35, 0, 0.2, BONE, 0.05); hatch(g, -1.1, -0.35, 0.8, 0.7)
    for (const s of [-1, 1]) { stroke(g, [[1.2, s * 0.32], [1.85, s * 0.5], [2.05, s * 0.12]], false); pen(g, 0.13); g.stroke() }
  },
  sapper: g => {
    tracks(g, 2.4, 1.5, 0.62)
    shape(g, [[-2.2, -0.9], [1.9, -0.9], [2.3, -0.5], [2.3, 0.5], [1.9, 0.9], [-2.2, 0.9]], BONE)
    rect(g, -2, -0.7, 1.1, 1.4, GREY); for (let y = -0.55; y < 0.6; y += 0.2) line(g, -1.9, y, -1, y, 0.04)
    rect(g, -0.6, -0.55, 1.3, 1.1, BONE); round(g, 0.05, 0, 0.3, GREY)
    for (const s of [-1, 1]) { rect(g, 1.2, s * 0.62 - 0.13, 2, 0.26, GREY, 0.07); round(g, -2.0, s * 0.72, 0.13, INK, 0) }
  },
  shield: g => {
    tracks(g, 1.9, 1.25, 0.5)
    shape(g, [[-1.75, -0.75], [1.4, -0.75], [1.75, -0.3], [1.75, 0.3], [1.4, 0.75], [-1.75, 0.75]], BONE)
    rect(g, -1.55, -0.55, 0.9, 1.1, GREY); hatch(g, -1.5, -0.5, 0.8, 1); round(g, 0.35, 0, 0.62, GREY); round(g, 0.35, 0, 0.36, BONE)
  },
  lurker: g => {
    tracks(g, 1.8, 1.1, 0.4)
    shape(g, [[-1.65, -0.7], [0.6, -0.7], [1.75, -0.25], [1.75, 0.25], [0.6, 0.7], [-1.65, 0.7]], BONE)
    line(g, 0.6, -0.65, 0.6, 0.65); line(g, 0.65, 0, 1.7, 0); hatch(g, -1.55, -0.6, 0.55, 1.2)
  },
  climber: g => {
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; stroke(g, [[cos(a) * 0.4, sin(a) * 0.4], [cos(a + 0.2) * 0.85, sin(a + 0.2) * 0.85], [cos(a) * 1.12, sin(a) * 1.12]], false); pen(g, 0.12); g.stroke(); round(g, cos(a) * 1.14, sin(a) * 1.14, 0.17, DARK, 0.06) }
    round(g, 0, 0, 0.52, BONE); round(g, 0, 0, 0.26, GREY)
  },
  gunner: g => {
    wheels(g, [-1.55, 0, 1.55], 1.02, 0.85, 0.38)
    shape(g, [[-2.1, -0.72], [1.6, -0.72], [2.2, -0.35], [2.2, 0.35], [1.6, 0.72], [-2.1, 0.72]], BONE)
    rect(g, -2, -0.55, 0.85, 1.1, GREY); for (let x = -1.9; x < -1.2; x += 0.16) line(g, x, -0.5, x, 0.5, 0.035); line(g, 1.55, -0.65, 1.55, 0.65)
  },
  mechanic: g => {
    tracks(g, 1.6, 1.1, 0.42)
    rect(g, -1.5, -0.7, 2.7, 1.4, BONE); rect(g, -1.4, -0.58, 0.75, 1.16, GREY); rect(g, -0.55, -0.58, 0.6, 0.52, GREY); rect(g, -0.55, 0.06, 0.6, 0.52, DARK)
    line(g, -1.02, -0.4, -1.02, 0.4, 0.1); line(g, -1.35, 0, -0.7, 0, 0.1)
  },
  walker: g => { shape(g, [[-0.3, -0.5], [0.18, -0.55], [0.3, -0.2], [0.3, 0.2], [0.18, 0.55], [-0.3, 0.5], [-0.42, 0]], BONE); round(g, 0.02, 0, 0.2, GREY); round(g, 0.12, 0, 0.07, RED, 0.03) },
  hands: g => {
    for (const s of [-1, 1]) rect(g, -0.5, s * 0.33 - 0.1, 0.95, 0.2, DARK, 0.06)
    rect(g, -0.42, -0.25, 0.75, 0.5, '#3a352e', 0.07); round(g, 0.02, 0, 0.13, BONE, 0.04)
  },
  car: g => {
    wheels(g, [-2.1, -0.75, 0.75, 2.1], 1.22, 0.95, 0.42)
    shape(g, [[-2.8, -0.95], [2, -1], [2.9, -0.55], [2.9, 0.55], [2, 1], [-2.8, 0.95]], OLIVE, 0.09)
    line(g, 1.95, -0.95, 1.95, 0.95); rect(g, -2.6, -0.7, 1.1, 1.4, MOSS); for (let y = -0.55; y < 0.6; y += 0.2) line(g, -2.5, y, -1.6, y, 0.04)
    shape(g, [[-0.3, -0.9], [0.8, -0.6], [0.2, 0.1], [-0.9, -0.2]], MOSS, 0); rect(g, 1.2, 0.25, 0.5, 0.4, MOSS, 0.05)
  },
}
const TOPS = {
  gunner: g => { barrel(g, 0.5, 2, 0.17, true); barrel(g, 0.5, 1.2, 0.3); round(g, 0, 0, 0.62, BONE); round(g, -0.12, -0.2, 0.17, GREY, 0.05); rect(g, -0.75, 0.15, 0.55, 0.42, GREY); line(g, 0.1, 0.3, 0.6, 0.12, 0.09) },
  lurker: g => { rect(g, -0.75, -0.6, 1.6, 1.2, GREY); for (const y of [-0.42, -0.14, 0.14, 0.42]) { rect(g, -0.7, y - 0.12, 1.6, 0.24, BONE, 0.05); round(g, 0.84, y, 0.09, INK, 0) } },
  climber: g => { rect(g, -0.65, -0.14, 1.75, 0.28, GREY, 0.07); round(g, 1.08, 0, 0.1, INK, 0); rect(g, -0.3, -0.24, 0.4, 0.48, BONE, 0.05) },
  walker: g => { barrel(g, 0.1, 0.95, 0.12); rect(g, -0.1, -0.12, 0.42, 0.24, DARK, 0.05) },
  car: g => { barrel(g, 0.7, 2.1, 0.2, true); shape(g, [[-0.95, -0.65], [0.55, -0.72], [0.95, -0.3], [0.95, 0.3], [0.55, 0.72], [-0.95, 0.65]], OLIVE); round(g, -0.25, 0.22, 0.26, MOSS); rect(g, -0.85, -0.5, 0.35, 0.5, MOSS, 0.05) },
  tower: g => { barrel(g, 0.4, 1.35, 0.14, true); rect(g, -0.35, -0.28, 0.9, 0.56, MOSS); for (const s of [-1, 1]) line(g, 0.55, s * 0.28, 0.35, s * 0.8, 0.12) },
}
let art = null
function atelier() {
  if (art) return art
  const D = { scout: [1.3, 0.9], diver: [2.2, 1.1], sapper: [3.3, 1.6], shield: [2, 1.4], lurker: [1.9, 1.2], climber: [1.4, 1.4], gunner: [2.4, 1.3], mechanic: [1.8, 1.2], walker: [0.6, 0.7], hands: [0.7, 0.6], car: [3.1, 1.6] }
  const T = { gunner: [2.8, 0.9], lurker: [1.1, 0.8], climber: [1.3, 0.4], walker: [1.2, 0.3], car: [3, 0.9], tower: [1.9, 1] }
  art = { hull: {}, top: {}, puffs: [], flash: [] }
  for (const k in D) art.hull[k] = sprite(...D[k], HULLS[k])
  for (const k in T) art.top[k] = sprite(...T[k], TOPS[k])
  art.wreck = {}
  for (const k in D) {                                                     // the same machine, burnt
    const c = sheet(art.hull[k].width, art.hull[k].height), g = c.getContext('2d')
    g.drawImage(art.hull[k], 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(40,33,26,.72)'; g.fillRect(0, 0, c.width, c.height)
    art.wreck[k] = c
  }
  for (const [r, gg, b] of [[120, 104, 80], [96, 92, 86], [38, 34, 30]]) for (let i = 0; i < 3; i++) {     // washes of dust, smoke and oil
    const c = sheet(128, 128), g = c.getContext('2d')
    for (let k = 0; k < 16; k++) {
      const a = rnd(0, 2 * PI), q = rnd(0, 30), x = 64 + cos(a) * q, y = 64 + sin(a) * q, s = rnd(16, 32), h = g.createRadialGradient(x, y, s * 0.2, x, y, s)
      h.addColorStop(0, `rgba(${r},${gg},${b},.22)`); h.addColorStop(0.75, `rgba(${r},${gg},${b},.13)`); h.addColorStop(1, `rgba(${r},${gg},${b},0)`)
      g.fillStyle = h; g.fillRect(0, 0, 128, 128)
    }
    art.puffs.push(c)
  }
  return art
}

// ---------------------------------------------------------------- the ground, which keeps every mark

function land(S) {
  const c = sheet(W * GP, H * GP), g = c.getContext('2d')
  g.setTransform(GP, 0, 0, GP, 0, 0)
  const wash = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h) }
  const blot = (x, y, r, col, a) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); for (let i = 0, p = rnd(0, 6); i < 30; i++) { const t = i / 30 * 2 * PI, q = r * (0.9 + 0.16 * sin(2 * t + p) + 0.1 * sin(3 * t + 2 * p) + rnd(-0.03, 0.03)); i ? g.lineTo(x + cos(t) * q, y + sin(t) * q) : g.moveTo(x + cos(t) * q, y + sin(t) * q) } g.fill(); g.globalAlpha = 1 }
  wash(0, 0, W, H, MUD)
  for (let i = 0; i < 240; i++) blot(rnd(0, WALL), rnd(0, H), rnd(1, 6), R() < 0.5 ? EARTH : '#d3c6a8', 0.16)
  for (let i = 0; i < 26; i++) blot(rnd(86, WALL), R() < 0.5 ? rnd(-2, 14) : rnd(86, 102), rnd(3, 7), GRASS, 0.5)
  for (let i = 0; i < 1500; i++) { const x = rnd(0, WALL), y = rnd(0, H); line(g, x, y, x + rnd(-0.5, 0.5), y + rnd(-0.15, 0.15), 0.035, 'rgba(60,48,30,.35)') }
  for (let i = 0; i < 260; i++) round(g, rnd(0, WALL), rnd(0, H), rnd(0.06, 0.2), R() < 0.5 ? '#d8cfb9' : DARK, 0.03)
  // the road the cars come by
  g.globalAlpha = 0.8; wash(129.5, 0, 9, H, '#cfc8b4'); g.globalAlpha = 1
  for (const x of [129.5, 138.5]) stroke(g, Array.from({ length: 26 }, (_, i) => [x + rnd(-0.35, 0.35), i * 4]), false), pen(g, 0.06, 'rgba(40,30,20,.6)'), g.stroke()
  // the canal
  wash(CANAL[0], 0, CANAL[1] - CANAL[0], H, WATER)
  for (let i = 0; i < 130; i++) { const x = rnd(CANAL[0] + 0.6, CANAL[1] - 1.6), y = rnd(0, H); stroke(g, [[x, y], [x + 0.5, y - 0.12], [x + 1, y]], false); pen(g, 0.04, 'rgba(30,45,45,.45)'); g.stroke() }
  for (const [x, s] of [[CANAL[0], -1], [CANAL[1], 1]]) {
    wash(x - (s < 0 ? 1.1 : 0), 0, 1.1, H, '#b7b1a0')
    line(g, x, 0, x, H, 0.13); line(g, x + s * 1.1, 0, x + s * 1.1, H, 0.08)
    for (let y = 1; y < H; y += 2.6) line(g, x, y, x + s * 1.1, y + rnd(-0.1, 0.1), 0.05)
  }
  // the yard, in slabs
  wash(WALL, 0, W - WALL, H, SLAB)
  for (let x = WALL; x < W; x += 6) line(g, x, 0, x, H, 0.05, 'rgba(60,55,45,.4)')
  for (let y = 2; y < H; y += 6) line(g, WALL, y, W, y, 0.05, 'rgba(60,55,45,.4)')
  for (let i = 0; i < 60; i++) blot(rnd(WALL, W), rnd(0, H), rnd(0.6, 2.4), DARK, 0.1)
  for (let i = 0; i < 40; i++) { let x = rnd(WALL, W), y = rnd(0, H); const p = [[x, y]]; for (let k = 0; k < 4; k++) p.push([x += rnd(-0.9, 0.9), y += rnd(-0.9, 0.9)]); stroke(g, p, false); pen(g, 0.03, 'rgba(40,35,28,.6)'); g.stroke() }
  // floors of the control building
  wash(196, 34, 26, 32, '#e6dcc4')
  for (let y = 34; y < 66; y += 0.9) line(g, 196, y, 210, y, 0.03, 'rgba(90,70,40,.45)')
  wash(210, 34, 12, 32, '#d6d6cd'); for (let x = 211.5; x < 222; x += 1.5) line(g, x, 34, x, 66, 0.03, 'rgba(60,60,55,.4)'); for (let y = 35.5; y < 66; y += 1.5) line(g, 210, y, 222, y, 0.03, 'rgba(60,60,55,.4)')
  for (const p of S.w.pits) pit(g, p)
  for (const m of S.w.mines) { round(g, m.x, m.y, 0.42, '#7d7358', 0.06); round(g, m.x, m.y, 0.16, INK, 0) }
  // names, as on a survey
  const word = (t, x, y, size = 2.4, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.font = `italic ${size}px ${SERIF}`; g.textAlign = 'center'; g.fillStyle = 'rgba(40,30,18,.62)'; g.fillText(t, 0, 0); g.restore() }
  word('mines', 41, 60); word('canal', 79.6, 30, 1.9, -PI / 2); word('open ground', 108, 82); word('gate', 146.4, 41.5, 1.5); word('yard', 172, 79); word('control building', 209, 69, 1.7); word('mortar', 214, 18.5, 1.5)
  round(g, 214, 13, 1.7, '#a89c80'); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; round(g, 214 + cos(a) * 1.9, 13 + sin(a) * 1.9, 0.5, '#cbbd97', 0.06) } round(g, 214, 13, 0.4, INK, 0)
  return c
}
function pit(g, p) {
  const n = max(14, floor(p.r * 9)), rim = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, q = p.r * rnd(0.92, 1.08); return [p.x + cos(a) * q, p.y + sin(a) * q] })
  if (p.new) for (let i = 0; i < 18; i++) { const a = rnd(0, 2 * PI), q = p.r * rnd(1.4, 2.8); line(g, p.x + cos(a) * p.r, p.y + sin(a) * p.r, p.x + cos(a) * q, p.y + sin(a) * q, rnd(0.05, 0.16), 'rgba(50,38,24,.55)') }
  shape(g, rim.map(([x, y]) => [p.x + (x - p.x) * 1.22, p.y + (y - p.y) * 1.22]), 'rgba(196,178,140,.85)', 0)
  shape(g, rim, '#8f7d5c', 0.09)
  shape(g, rim.map(([x, y]) => [p.x + (x - p.x) * 0.6 + p.r * 0.08, p.y + (y - p.y) * 0.6 + p.r * 0.08]), '#6e5e43', 0)
  for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, q = p.r * rnd(0.55, 0.8); line(g, p.x + cos(a) * p.r * 0.97, p.y + sin(a) * p.r * 0.97, p.x + cos(a) * q, p.y + sin(a) * q, 0.045) }
}

// ---------------------------------------------------------------- the artist: camera, marks, sparks and smoke

export class Artist {
  constructor(S) {
    atelier()
    this.S = S; this.ground = land(S); this.g = this.ground.getContext('2d')
    this.bits = []; this.puffs = []; this.flash = []; this.fires = []; this.props = new Map()
    this.pits = S.w.pits.length; this.cam = { x: 36, y: LANE, w: 72, shake: 0 }; this.calm = false; this.tick = 0; this.leaves = []; this.fallen = 0; this.near = 1
  }
  // once per step: read what happened, and move everything loose
  after(S) {
    this.tick++
    for (const e of S.ev) this.take(e)
    S.ev.length = 0
    while (this.pits < S.w.pits.length) pit(this.g, S.w.pits[this.pits++])
    const dt = 1 / 60
    for (const p of this.bits) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 9.8 * dt; p.vx *= p.drag; p.vy *= p.drag
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.5; p.vy *= 0.5; if (p.keep && p.t > 0.25) { this.stamp(p); p.t = 99 } }
    }
    this.bits = this.bits.filter(p => p.t < p.life)
    for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.r += p.grow * dt; p.grow *= 0.97 }
    this.puffs = this.puffs.filter(p => p.t < p.life)
    for (const f of this.flash) f.t += dt
    this.flash = this.flash.filter(f => f.t < f.life)
    for (const l of this.leaves) if (l.t < 1) { l.t += dt; l.x += l.vx * dt; l.y += l.vy * dt; l.a += l.w * dt; l.vx *= 0.93; l.vy *= 0.93; l.w *= 0.93 }
    for (const b of S.all) {
      if (b.kind !== 'robot' && b.kind !== 'car') continue
      const v = hypot(b.vx, b.vy)
      if (v > 0.6 && !b.high && b.m > 300 && (b.mx === undefined || hypot(b.x - b.mx, b.y - b.my) > 0.42)) this.rut(b)
      if ((b.gone || b.down) && R() < (b.gone ? 0.3 : 0.12)) this.puff(b.x + rnd(-0.5, 0.5), b.y + rnd(-0.5, 0.5), b.gone ? 6 : 3, rnd(0.4, 0.9), rnd(0.8, 1.6), rnd(1.2, 2.4), rnd(0.6, 1.6), -rnd(0.4, 1.4), b.gone ? 0.85 : 0.5)
      if (v > 2.5 && b.x < WALL && R() < 0.12) this.puff(b.x - b.ca * b.hl, b.y - b.sa * b.hl, 0, 0.4, 0.9, 0.7, 0, 0, 0.45)
    }
    for (const r of S.rounds) if (r.a.thrust) { this.puff(r.x, r.y, 3, 0.3, 1.2, 1.3, rnd(-0.6, 0.6), rnd(-0.6, 0.6), 0.75); this.puff((r.x + r.px) / 2, (r.y + r.py) / 2, 3, 0.25, 1, 1.1, 0, 0, 0.6) }
    if (S.w.bridge) this.fallen = min(1, this.fallen + 0.035)
    this.cam.shake *= 0.9
    this.look(S)
  }
  take(e) {
    const spray = (n, x, y, a, wide, v0, v1, o) => { for (let i = 0; i < n; i++) { const t = a + rnd(-wide, wide), v = rnd(v0, v1); this.bits.push({ x, y, z: 0.5, vx: cos(t) * v, vy: sin(t) * v, vz: rnd(0, 5), t: 0, life: rnd(0.12, 0.35), drag: 0.93, size: 0.05, kind: 'spark', ...o }) } }
    if (this.bits.length > 1400) this.bits.splice(0, 300)
    switch (e.k) {
      case 'muzzle': {
        this.flash.push({ kind: 'muzzle', x: e.x, y: e.y, a: e.a, r: 0.8 * e.big, t: 0, life: 0.045 })
        if (e.big > 1) this.puff(e.x + cos(e.a) * 0.6, e.y + sin(e.a) * 0.6, 3, 0.25, 0.8, 0.5, cos(e.a) * 3, sin(e.a) * 3, 0.35)
        const s = e.a + PI / 2, b = e.b
        this.bits.push({ x: b.x, y: b.y, z: 1.4, vx: cos(s) * rnd(2, 4), vy: sin(s) * rnd(2, 4), vz: rnd(1, 3), t: 0, life: 3, drag: 0.99, size: e.big > 1 ? 0.1 : 0.05, kind: 'brass', keep: true })
        break }
      case 'glance': { const a = Math.atan2(e.vy, e.vx); spray(min(16, 5 + e.e * 0.4), e.x, e.y, a, 0.35, 12, 45); this.flash.push({ kind: 'hit', x: e.x, y: e.y, r: min(0.9, 0.3 + e.e * 0.02), t: 0, life: 0.06 }); break }
      case 'spark': { const a = Math.atan2(e.ny, e.nx); spray(min(12, 3 + e.e * 0.25), e.x, e.y, a, 1.1, 5, 22); this.flash.push({ kind: 'hit', x: e.x, y: e.y, r: min(0.7, 0.2 + e.e * 0.015), t: 0, life: 0.05 }); break }
      case 'chip': {
        const a = Math.atan2(e.ny, e.nx), n = min(9, 2 + e.e * 0.25)
        spray(n, e.x, e.y, a, 0.9, 3, 14, { kind: 'chunk', life: 1.2, keep: true, size: rnd(0.05, 0.14), col: e.soft === 'wood' ? '#b48d55' : e.soft === 'bag' ? '#cbb688' : '#a8a498' })
        this.puff(e.x, e.y, e.soft === 'bag' ? 0 : 3, 0.2, 1.1, 0.5, cos(a) * 1.5, sin(a) * 1.5, 0.5); break }
      case 'dirt': { const a = Math.atan2(e.vy, e.vx); spray(min(7, 2 + e.e * 0.2), e.x, e.y, a, 0.8, 2, 8, { kind: 'chunk', life: 0.8, keep: R() < 0.4, size: rnd(0.04, 0.1), col: '#75634a', vz: 4 }); this.puff(e.x, e.y, 0, 0.15, 1.1, 0.5, 0, 0, 0.55); break }
      case 'splash': for (let i = 0; i < min(26, 4 + e.e * 0.3); i++) { const a = rnd(0, 2 * PI), v = rnd(1, 5); this.bits.push({ x: e.x, y: e.y, z: 0, vx: cos(a) * v, vy: sin(a) * v, vz: rnd(3, 8), t: 0, life: rnd(0.4, 0.9), drag: 0.98, size: 0.08, kind: 'drop' }) } break
      case 'boom': this.blast(e); break
      case 'crumble': for (let i = 0; i < 26; i++) { const u = rnd(-e.hl, e.hl), v = rnd(-e.hw, e.hw); this.bits.push({ x: e.x + cos(e.a) * u - sin(e.a) * v, y: e.y + sin(e.a) * u + cos(e.a) * v, z: 0.6, vx: rnd(-4, 4), vy: rnd(-4, 4), vz: rnd(1, 5), t: 0, life: 2, drag: 0.97, size: rnd(0.12, 0.42), kind: 'chunk', keep: true, col: e.soft === 'steel' ? '#8a8578' : e.soft === 'wood' ? '#a9834f' : e.soft === 'bag' ? '#cbb688' : '#b9b4a6' }) }
        this.puff(e.x, e.y, 3, 1, 2.5, 1.4, 0, 0, 0.7); break
      case 'leaf': this.leaves.push({ x: e.x, y: e.y, a: e.a, vx: e.vx + rnd(-3, 3), vy: e.vy + rnd(-3, 3), w: rnd(-4, 4), t: 0 }); break
      case 'wreck': if (e.b.m > 250) this.fires.push({ b: e.b, t: 0, s: min(1.2, 0.4 + e.b.m / 6000) }); break
      case 'back': for (let i = 0; i < 7; i++) this.puff(e.x - cos(e.a) * 1.5, e.y - sin(e.a) * 1.5, 3, 0.4, 2, 1.2, -cos(e.a) * rnd(3, 9) + rnd(-2, 2), -sin(e.a) * rnd(3, 9) + rnd(-2, 2), 0.7); break
      case 'fall': break
    }
  }
  blast(e) {
    const q = Math.cbrt(e.w), k = this.cam, soil = e.x < WALL && !(e.x > CANAL[0] && e.x < CANAL[1]) && e.z < 0.8
    this.flash.push({ kind: 'blast', x: e.x, y: e.y, r: 2.6 * q, t: 0, life: 0.09 + 0.06 * q, a: rnd(0, 6) })
    this.flash.push({ kind: 'ring', x: e.x, y: e.y, r: 7 * q, t: 0, life: 0.16 + 0.05 * q })
    k.shake = min(1.1, k.shake + 0.75 * q * exp(-hypot(e.x - k.x, e.y - k.y) / 34))
    const n = floor(10 + 26 * q)
    for (let i = 0; i < n; i++) { const a = rnd(0, 2 * PI), v = rnd(3, 17) * q ** 0.6; this.bits.push({ x: e.x, y: e.y, z: 0.3, vx: cos(a) * v, vy: sin(a) * v, vz: rnd(2, 10), t: 0, life: 2.5, drag: 0.975, size: rnd(0.04, 0.12) * q ** 0.5 + rnd(0, 0.24) ** 2 * 2.4, kind: 'chunk', keep: R() < 0.55, col: soil ? (R() < 0.7 ? '#6b5a40' : '#8f7c5b') : '#85806f' }) }
    for (let i = 0; i < 14 * q + 4; i++) { const a = rnd(0, 2 * PI), v = rnd(15, 48); this.bits.push({ x: e.x, y: e.y, z: 0.6, vx: cos(a) * v, vy: sin(a) * v, vz: rnd(0, 6), t: 0, life: rnd(0.15, 0.4), drag: 0.92, size: 0.07, kind: 'spark' }) }
    if (e.w > 0.05) for (let i = 0; i < 5 + 9 * q; i++) { const a = rnd(0, 2 * PI), v = rnd(0.5, 7) * q; this.puff(e.x + cos(a) * 0.4, e.y + sin(a) * 0.4, soil ? (R() < 0.6 ? 0 : 6) : 3, 0.8 * q, 3 * q, rnd(0.8, 2), cos(a) * v, sin(a) * v, 0.85) }
  }
  puff(x, y, tone, r, grow, life, vx, vy, a) { if (this.puffs.length < 420) this.puffs.push({ x, y, i: tone + floor(R() * 3), r, grow, life, vx, vy, a, t: 0, turn: rnd(0, 6) }) }
  stamp(p) {                                                               // what lands stays
    const g = this.g
    if (p.x > CANAL[0] && p.x < CANAL[1]) return
    if (p.kind === 'brass') { g.save(); g.translate(p.x, p.y); g.rotate(rnd(0, 6)); g.fillStyle = '#a8792c'; g.fillRect(-p.size, -p.size * 0.3, p.size * 2, p.size * 0.6); g.restore(); return }
    const s = p.size, n = 5 + floor(rnd(0, 3)), t = rnd(0, 6), sq = rnd(0.55, 1)
    shape(g, Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, q = s * rnd(0.65, 1.1), x = cos(a) * q, y = sin(a) * q * sq; return [p.x + x * cos(t) - y * sin(t), p.y + x * sin(t) + y * cos(t)] }), p.col, s > 0.13 ? 0.035 : 0)
  }
  rut(b) {
    const g = this.g, w = b.hw * 0.72
    b.mx = b.x; b.my = b.y
    if (b.x > CANAL[0] - 1 && b.x < CANAL[1] + 1) return
    g.strokeStyle = b.x < WALL ? 'rgba(66,50,30,.34)' : 'rgba(50,45,38,.15)'; g.lineWidth = b.m > 900 ? 0.17 : 0.1; g.lineCap = 'butt'
    const l = b.m > 900 ? 0.24 : 0.08
    for (const s of [-1, 1]) { const x = b.x - b.sa * s * w, y = b.y + b.ca * s * w; g.beginPath(); g.moveTo(x + b.sa * l, y - b.ca * l); g.lineTo(x - b.sa * l, y + b.ca * l); g.stroke() }
  }
  // follow the fighting: whoever leads, and whoever is close behind
  look(S) {
    const k = this.cam, A = S.units.filter(u => u.present && !u.gone && !u.down)
    let x = 0, y = 0, n = 0, lo = 1e9, hi = -1e9
    const Hd = S.U.hands, late = S.w.door.gone && Hd.present, nose = S.lead ? S.lead.x : k.x
    for (const u of A) {
      let q = u === S.lead ? 4 : exp(-abs(u.x - nose) / 22)
      if (late) q = u.key === 'walker' || u.key === 'hands' ? 4 : 0.05
      if (u.phase === 'up' || u.phase === 'top') q = 2.5
      x += u.x * q; y += u.y * q; n += q
      if (q > 0.5) { lo = min(lo, u.x); hi = max(hi, u.x) }
    }
    if (!n) return
    x = x / n + (late ? 0 : 9); y /= n
    const w = max(late ? 46 : 66, min(100, (hi - lo) * 1.5 + 34)) * this.near, e = 0.03
    k.w += (w - k.w) * e * 0.6
    const h = k.w * 0.5625
    k.x += (max(k.w / 2, min(W - k.w / 2, x)) - k.x) * e; k.y += (max(h / 2, min(H - h / 2, y)) - k.y) * e
  }

  // ---------------------------------------------------------------- one frame; f is how far between two steps it falls

  draw(ctx, f, focus) {
    const S = this.S, cv = ctx.canvas, k = this.cam, z = cv.width / k.w, sh = this.calm ? 0 : k.shake * 0.45
    const cx = k.x + sh * sin(this.tick * 2.3), cy = k.y + sh * cos(this.tick * 3.1), vh = cv.height / z
    const x0 = cx - k.w / 2, y0 = cy - vh / 2
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = MUD; ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.setTransform(z, 0, 0, z, -x0 * z, -y0 * z)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.ground, 0, 0, W, H)
    const seen = (o, m = 6) => o.x > x0 - m && o.x < x0 + k.w + m && o.y > y0 - m && o.y < y0 + vh + m
    const P = b => ({ x: b.qx === undefined ? b.x : b.qx + (b.x - b.qx) * f, y: b.qy === undefined ? b.y : b.qy + (b.y - b.qy) * f, a: b.qa === undefined ? b.a : b.qa + (b.a - b.qa) * f })
    const put = (img, x, y, a, s = 1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s / SP, s / SP); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore() }
    const shade = (b, p, d) => { ctx.save(); ctx.translate(p.x + d, p.y + d); ctx.rotate(p.a); ctx.fillStyle = 'rgba(38,30,20,.26)'; ctx.fillRect(-b.hl, -b.hw, b.hl * 2, b.hw * 2); ctx.restore() }

    this.bridge(ctx)
    for (const m of S.w.mines) if (m.gone && !m.off) { m.off = true }
    // the fallen, then low cover
    for (const g of S.guards) if (g.down && seen(g)) this.man(ctx, g, P(g))
    for (const l of this.leaves) this.plate(ctx, l.x, l.y, l.a, 2, 0.6)
    for (const b of S.w.solid) if (!b.gone && b.z1 < 1.3 && seen(b)) this.prop(ctx, b)
    for (const b of S.w.blocks) if (!b.gone && seen(b)) { const p = P(b); shade(b, p, 0.28); this.prop(ctx, b, p) }
    // machines and men
    for (const c of S.cars) if (seen(c)) { const p = P(c); shade(c, p, 0.5); put(c.gone ? art.wreck.car : art.hull.car, p.x, p.y, p.a); put(art.top.car, p.x - (c.gone ? 0.5 : 0), p.y, c.gone ? c.gun.a + 0.6 : c.gun.a) }
    for (const g of S.guards) if (!g.down && seen(g)) this.man(ctx, g, P(g))
    for (const u of S.units) if (u.present && !u.high && seen(u)) this.robot(ctx, u, P(u), put, shade, z, focus)
    // walls and everything tall
    for (const b of S.w.solid) if (!b.gone && b.z1 >= 1.3 && seen(b, 26)) this.prop(ctx, b)
    const T = S.tower
    if (seen(T)) { round(ctx, T.x, T.y, 1.15, T.down ? '#6d6656' : '#bdb59c', 0.08); if (!T.down) { put(art.top.tower, T.x, T.y, T.gun.a); this.head(ctx, T.x - cos(T.gun.a) * 0.55, T.y - sin(T.gun.a) * 0.55) } }
    for (const u of S.units) if (u.present && u.high && seen(u)) this.robot(ctx, u, P(u), put, shade, z, focus)
    this.fire(ctx, seen)
    this.loose(ctx, seen, f)
    this.air(ctx, f, z)
    this.smoke(ctx, seen)
    this.light(ctx, seen)
    // a ruled edge round the picture
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.strokeStyle = INK; ctx.lineWidth = max(1.5, cv.width / 700); ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, cv.width - ctx.lineWidth, cv.height - ctx.lineWidth)
  }
  robot(ctx, u, p, put, shade, z, focus) {
    const S = this.S, wet = u.key === 'diver' && u.z0 < -1
    if (wet) { ctx.globalAlpha = 0.35 } else shade(u, p, 0.3 + (u.high ? u.z0 * 0.35 : 0))
    if (u.key === 'walker' && !u.down) {                                   // two feet, stepping
      const w = sin(u.x * 2.2 + u.y * 2.2) * 0.42 * min(1, hypot(u.vx, u.vy) / 2)
      for (const s of [-1, 1]) { const x = p.x + cos(p.a) * w * s - sin(p.a) * 0.33 * s, y = p.y + sin(p.a) * w * s + cos(p.a) * 0.33 * s; ctx.save(); ctx.translate(x, y); ctx.rotate(p.a); ctx.fillStyle = DARK; ctx.strokeStyle = INK; ctx.lineWidth = 0.06; ctx.fillRect(-0.28, -0.13, 0.56, 0.26); ctx.strokeRect(-0.28, -0.13, 0.56, 0.26); ctx.restore() }
    }
    if (u.plates.length) for (const q of u.plates) if (q.hp > 0) {         // the struts that hold the plate out
      ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.beginPath(); ctx.moveTo(p.x + cos(u.face) * 0.5, p.y + sin(u.face) * 0.5); ctx.lineTo(q.box.x + p.x - u.x, q.box.y + p.y - u.y); ctx.stroke(); ctx.strokeStyle = GREY; ctx.lineWidth = 0.09; ctx.stroke()
    }
    put(u.gone ? art.wreck[u.key] : art.hull[u.key], p.x, p.y, p.a)
    if (art.top[u.key] && !u.gone) { const a = u.gun ? u.gun.a : u.key === 'climber' && !u.high ? p.a : u.face || p.a; put(art.top[u.key], p.x, p.y, u.gun && u.down ? a + 0.4 : a) }
    if (u.key === 'mechanic' || u.key === 'hands') this.arms(ctx, u, p)
    if (u.plates.length) for (const q of u.plates) if (q.hp > 0) this.plate(ctx, q.box.x + p.x - u.x, q.box.y + p.y - u.y, q.box.a, q.half, q.hp / q.full)
    ctx.globalAlpha = 1
    if (!u.gone) {
      const s = max(1.1, 12 * (devicePixelRatio || 1) / z), up = u.high ? 1.6 : u.hw + 0.55 + s * 0.35
      ctx.font = `${s}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = s * 0.28; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round'
      ctx.strokeText(u.id, p.x, p.y - up); ctx.fillStyle = u.down ? RED : INK; ctx.fillText(u.id, p.x, p.y - up)
    }
    if (u.id === focus) { ctx.strokeStyle = RED; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.arc(p.x, p.y, u.R + 0.9, 0, 2 * PI); ctx.stroke() }
  }
  arms(ctx, u, p) {
    const small = u.key === 'hands', t = u.busy && u.patient ? u.patient : null, l = small ? 0.5 : 1.3, w = small ? 0.07 : 0.15
    const a = t ? Math.atan2(t.y - u.y, t.x - u.x) : p.a, wag = (t || u.at) ? sin(this.tick * 0.35) * 0.35 : 0
    for (const s of [-1, 1]) {
      const x = p.x + cos(p.a) * u.hl * 0.6 - sin(p.a) * s * u.hw * 0.6, y = p.y + sin(p.a) * u.hl * 0.6 + cos(p.a) * s * u.hw * 0.6, b = a + s * 0.5 + wag * s, c = b - s * 0.9
      const ex = x + cos(b) * l * 0.6, ey = y + sin(b) * l * 0.6, hx = ex + cos(c) * l * 0.6, hy = ey + sin(c) * l * 0.6
      ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke()
      ctx.lineWidth = w * 0.6; for (const o of [-0.5, 0.5]) { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + cos(c + o) * l * 0.22, hy + sin(c + o) * l * 0.22); ctx.stroke() }
    }
    if (t && this.tick % 5 === 0) for (let i = 0; i < 4; i++) { const b = rnd(0, 6.3); this.bits.push({ x: t.x + rnd(-0.4, 0.4), y: t.y + rnd(-0.4, 0.4), z: 1, vx: cos(b) * rnd(1, 7), vy: sin(b) * rnd(1, 7), vz: 2, t: 0, life: 0.25, drag: 0.94, size: 0.05, kind: 'spark' }) }
  }
  plate(ctx, x, y, a, half, health) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a)
    ctx.fillStyle = BONE; ctx.strokeStyle = INK; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.rect(-half, -0.17, half * 2, 0.34); ctx.fill(); ctx.stroke()
    ctx.lineWidth = 0.05; ctx.beginPath(); for (let i = 1; i < 4; i++) { const u = -half + half * 2 * i / 4; ctx.moveTo(u, -0.17); ctx.lineTo(u, 0.17) } ctx.stroke()
    ctx.fillStyle = 'rgba(40,32,24,.8)'; for (let i = 0; i < (1 - health) * 16; i++) { const u = ((i * 0.618) % 1 - 0.5) * half * 1.9; ctx.beginPath(); ctx.arc(u, ((i * 0.37) % 1 - 0.5) * 0.22, 0.05 + 0.04 * (i % 3), 0, 7); ctx.fill() }
    ctx.restore()
  }
  head(ctx, x, y) { ctx.fillStyle = MOSS; ctx.strokeStyle = INK; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(x, y, 0.19, 0, 7); ctx.fill(); ctx.stroke() }
  man(ctx, g, p) {
    const a = g.down ? g.lie ??= rnd(0, 6.3) : g.gun.a, v = hypot(g.vx, g.vy)
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.strokeStyle = INK; ctx.lineCap = 'round'
    const limb = (x1, y1, x2, y2, w, c) => { ctx.strokeStyle = INK; ctx.lineWidth = w + 0.07; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke() }
    if (g.down) {
      limb(-0.3, -0.12, -0.95, -0.34, 0.15, OLIVE); limb(-0.3, 0.12, -1, 0.16, 0.15, OLIVE); limb(0.15, -0.2, 0.5, -0.6, 0.12, OLIVE); limb(0.15, 0.2, -0.15, 0.62, 0.12, OLIVE); limb(-0.3, 0, 0.2, 0, 0.36, OLIVE)
      this.head(ctx, 0.48, 0.05); ctx.strokeStyle = INK; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(0.1, 0.85); ctx.lineTo(0.95, 0.6); ctx.stroke(); ctx.restore(); return
    }
    ctx.fillStyle = 'rgba(38,30,20,.25)'; ctx.beginPath(); ctx.ellipse(0.12, 0.12, 0.42, 0.42, 0, 0, 7); ctx.fill()
    const s = v > 0.5 ? sin(this.tick * 0.42 + g.x) * 0.42 : 0, d = g.up ? 0 : -0.12
    limb(d - 0.05, -0.12, d - 0.1 + s, -0.16, 0.15, MOSS); limb(d - 0.05, 0.12, d - 0.1 - s, 0.16, 0.15, MOSS)
    ctx.strokeStyle = INK; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.moveTo(0.1, 0.12); ctx.lineTo(0.95, 0.06); ctx.stroke()
    limb(0, -0.26, 0.42, 0.02, 0.11, OLIVE); limb(0, 0.26, 0.28, 0.12, 0.11, OLIVE); limb(d, -0.2, d, 0.2, 0.26, OLIVE); this.head(ctx, d + 0.06, 0)
    ctx.restore()
  }
  prop(ctx, b, p) {
    let c = this.props.get(b)
    const worn = b.kind === 'block' ? floor(3 * (1 - b.hp / b.full)) : 0
    if (!c || c.worn !== worn) { c = sprite(b.hl + 0.4, b.hw + 0.4, g => this.paint(g, b, worn)); c.worn = worn; this.props.set(b, c) }
    const x = p ? p.x : b.x, y = p ? p.y : b.y, a = p ? p.a : b.a
    if (!p && b.z1 > 1.3 && b.name !== 'building') { ctx.save(); ctx.translate(x + 0.55, y + 0.55); ctx.rotate(a); ctx.fillStyle = 'rgba(38,30,20,.24)'; ctx.fillRect(-b.hl, -b.hw, b.hl * 2, b.hw * 2); ctx.restore() }
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1 / SP, 1 / SP); ctx.drawImage(c, -c.width / 2, -c.height / 2); ctx.restore()
  }
  paint(g, b, worn) {
    const L = b.hl, D = b.hw
    if (b.kind === 'block') {
      const e = () => D * (1 - rnd(0, 0.28) * worn), n = 9, top = [], low = []
      for (let i = 0; i <= n; i++) { const x = -L + 2 * L * i / n; top.push([x, -e()]); low.unshift([x, e()]) }
      shape(g, [...top, ...low], '#cfcabd', 0.08); line(g, -L + 0.15, 0, L - 0.15, 0, 0.05); for (const x of [-L / 2, 0, L / 2]) line(g, x, -D * 0.7, x, D * 0.7, 0.05)
      for (let i = 0; i < worn * 6; i++) round(g, rnd(-L, L), rnd(-D, D), rnd(0.04, 0.12), DARK, 0.03)
    } else if (b.kind === 'bag') { for (const y of [-D * 0.5, D * 0.5]) for (let x = -L + 0.35; x < L; x += 0.66) shape(g, [[x - 0.3, y - 0.18], [x + 0.28, y - 0.2], [x + 0.33, y + 0.16], [x - 0.28, y + 0.2]], '#cbbb92', 0.06) }
    else if (b.name === 'container') { rect(g, -L, -D, 2 * L, 2 * D, b.x % 2 > 1 ? '#a8a27c' : '#b5a58a', 0.1); for (let x = -L + 0.3; x < L; x += 0.32) line(g, x, -D + 0.08, x, D - 0.08, 0.04) }
    else if (b.name === 'tower') { rect(g, -L, -D, 2 * L, 2 * D, '#b7ae96', 0.12); for (let i = -L + 0.35; i < L; i += 0.6) for (const [x, y] of [[i, -D + 0.18], [i, D - 0.18], [-L + 0.18, i], [L - 0.18, i]]) round(g, x, y, 0.24, '#cbbb92', 0.05) }
    else if (b.name === 'console') { rect(g, -L, -D, 2 * L, 2 * D, '#4b463d', 0.08); for (let y = -D + 0.3; y < D - 0.1; y += 0.42) rect(g, -L + 0.12, y, 0.4, 0.26, R() < 0.35 ? RED : '#cfd6c6', 0.04) }
    else if (b.name === 'gate' || b.name === 'door') { rect(g, -L, -D, 2 * L, 2 * D, '#8a8371', 0.09); for (let x = -L + 0.4; x < L; x += 0.55) line(g, x, -D, x, D, 0.05) }
    else if (b.name === 'guardhouse') { rect(g, -L, -D, 2 * L, 2 * D, '#c4bda9', 0.12); line(g, -L, 0, L, 0, 0.09); for (let x = -L + 0.4; x < L; x += 0.5) line(g, x, -D + 0.1, x, D - 0.1, 0.03) }
    else if (b.kind === 'wood') { rect(g, -L, -D, 2 * L, 2 * D, '#b9955f', 0.07); for (let y = -D + 0.2; y < D; y += 0.22) line(g, -L + 0.1, y, L - 0.1, y, 0.025); rect(g, -0.4, -0.2, 0.4, 0.3, PAPER, 0.03) }
    else { rect(g, -L, -D, 2 * L, 2 * D, '#a39b87', 0.1); hatch(g, -L, -D, 2 * L, 2 * D, 0.42, 0.035) }
  }
  bridge(ctx) {
    const S = this.S, x = CANAL[0] - 0.6, w = CANAL[1] - CANAL[0] + 1.2
    this.span ??= sprite(w / 2, 3.7, g => { rect(g, -w / 2, -3.5, w, 7, '#b99f70', 0.1); for (let i = -w / 2 + 0.45; i < w / 2; i += 0.45) line(g, i, -3.45, i, 3.45, 0.045); for (const s of [-1, 1]) rect(g, -w / 2, s * 3.4 - 0.13, w, 0.26, GREY, 0.07) })
    ctx.save()
    if (S.w.causeway) { ctx.fillStyle = EARTH; ctx.fillRect(x, LANE - 3.6, w, 7.2); ctx.strokeStyle = INK; ctx.lineWidth = 0.08; ctx.strokeRect(x, LANE - 3.6, w, 7.2); ctx.restore(); return }
    // raised, it stands on end on the far bank; it comes down across the water
    const k = 0.09 + 0.91 * this.fallen ** 2
    ctx.translate(x + w, LANE); ctx.scale(k / SP, 1 / SP); ctx.drawImage(this.span, -this.span.width / 2 - w / 2 * SP, -this.span.height / 2); ctx.restore()
    if (this.fallen === 1 && !this.thud) { this.thud = true; this.cam.shake += 0.3; for (let i = 0; i < 12; i++) this.puff(CANAL[0] - 0.5, LANE + rnd(-3.5, 3.5), 0, 0.4, 1.6, 0.9, rnd(-3, 0), rnd(-1, 1), 0.6) }
  }
  fire(ctx, seen) {
    for (const f of this.fires) {
      if (!seen(f.b)) continue
      for (let i = 0; i < 4; i++) {
        const t = this.tick * 0.16 + i * 1.7, h = f.s * (1.1 + 0.45 * sin(t * 2.1 + i)), x = f.b.x + cos(i * 2.4) * f.b.hl * 0.45, y = f.b.y + sin(i * 2.4) * f.b.hw * 0.5, s = 0.3 * f.s
        for (const [c, q] of [['#d9541e', 1], ['#f6a02c', 0.66], ['#fff0b4', 0.34]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - s * q, y); ctx.quadraticCurveTo(x - s * q * 1.2, y - h * 0.5 * q, x + sin(t) * 0.25 + 0.25 * q, y - h * 1.25 * q); ctx.quadraticCurveTo(x + s * q * 1.5, y - h * 0.3 * q, x + s * q, y); ctx.closePath(); ctx.fill(); if (q === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 0.04; ctx.stroke() } }
      }
    }
  }
  loose(ctx, seen, f) {
    ctx.lineCap = 'round'
    for (const p of this.bits) {
      if (!seen(p, 1)) continue
      const dt = f / 60, x = p.x + p.vx * dt, y = p.y + p.vy * dt - p.z * 0.35
      if (p.kind === 'spark') { const q = 1 - p.t / p.life; ctx.strokeStyle = q > 0.5 ? '#fff3c4' : '#f08a24'; ctx.lineWidth = p.size * (0.6 + q); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 0.022, y - p.vy * 0.022); ctx.stroke() }
      else if (p.kind === 'drop') { ctx.fillStyle = 'rgba(240,248,246,.9)'; ctx.beginPath(); ctx.arc(x, y, p.size, 0, 7); ctx.fill() }
      else if (p.kind === 'brass') { ctx.fillStyle = '#c08a2e'; ctx.fillRect(x - p.size, y - p.size * 0.4, p.size * 2, p.size * 0.8) }
      else { const s = p.size; ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(x - s, y - s * 0.6); ctx.lineTo(x + s * 0.7, y - s); ctx.lineTo(x + s, y + s * 0.6); ctx.lineTo(x - s * 0.5, y + s); ctx.closePath(); ctx.fill(); if (s > 0.1) { ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke() } }
    }
  }
  // rounds in flight: each is drawn as the stretch of air it crossed since the last frame, bends and all
  air(ctx, f, z) {
    const px = (devicePixelRatio || 1) / z
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    for (const r of this.S.rounds) {
      const n = r.a.name
      if (n === 'mortar') {                                                // a shadow that tightens as the shell comes down
        const q = max(0, min(1, r.z / 28)); ctx.fillStyle = `rgba(30,22,14,${0.5 - 0.35 * q})`; ctx.beginPath(); ctx.ellipse(r.x, r.y, 0.25 + q * 1.3, 0.16 + q * 0.8, 0, 0, 7); ctx.fill()
        if (r.z < 14) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(r.x, r.y - r.z * 0.6, 0.17, 0, 7); ctx.fill() }
        continue
      }
      if (n === 'grenade') { ctx.fillStyle = MOSS; ctx.strokeStyle = INK; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(r.x, r.y - r.z * 0.4, 0.14, 0, 7); ctx.fill(); ctx.stroke(); continue }
      if (r.px === undefined) continue
      const pts = [r.px, r.py, ...(r.bent || []), r.x, r.y]
      if (n === 'rocket') { const a = Math.atan2(r.vy, r.vx), x = r.px + (r.x - r.px) * f, y = r.py + (r.y - r.py) * f; ctx.strokeStyle = '#f6a02c'; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - cos(a) * 1.6, y - sin(a) * 1.6); ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.beginPath(); ctx.moveTo(x + cos(a) * 0.55, y + sin(a) * 0.55); ctx.lineTo(x - cos(a) * 0.45, y - sin(a) * 0.45); ctx.stroke(); continue }
      // where along this step's path the round is now, and a streak behind it
      let L = 0; const seg = []
      for (let i = 2; i < pts.length; i += 2) { const l = hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); seg.push(l); L += l }
      const tail = n === 'shard' ? 1.6 : n === 'rifle' ? 4.5 : 7, a = max(0, L * f - tail), b = max(L * f, 0.3)
      ctx.beginPath()
      let s = 0, on = false
      for (let i = 0; i < seg.length; i++) {
        const l = seg[i] || 1e-6, lo = max(a, s), hi = min(b, s + l)
        if (lo < hi) { const at = q => [pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * (q - s) / l, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * (q - s) / l]; if (!on) { ctx.moveTo(...at(lo)); on = true } ctx.lineTo(...at(hi)) }
        s += l
      }
      if (n === 'shard') { ctx.strokeStyle = 'rgba(50,38,26,.55)'; ctx.lineWidth = max(0.03, px * 0.8); ctx.stroke(); continue }
      const w = n === 'rifle' ? 0.08 : n === 'heavy' ? 0.14 : 0.22
      ctx.strokeStyle = r.side ? 'rgba(196,52,20,.85)' : 'rgba(226,116,18,.9)'; ctx.lineWidth = max(w, px * 2); ctx.stroke()
      ctx.strokeStyle = '#fffbe2'; ctx.lineWidth = max(w * 0.42, px * 0.8); ctx.stroke()
    }
  }
  smoke(ctx, seen) {
    for (const p of this.puffs) {
      if (!seen(p, p.r)) continue
      const q = p.t / p.life; ctx.globalAlpha = p.a * min(1, q * 8) * (1 - q) ** 0.8
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.turn + q * 0.5); ctx.drawImage(art.puffs[p.i], -p.r, -p.r, p.r * 2, p.r * 2); ctx.restore()
    }
    ctx.globalAlpha = 1
  }
  light(ctx, seen) {
    const star = (x, y, r, n, a, wild) => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const t = a + i / n * PI, q = i % 2 ? r * 0.45 : r * (1 - wild * ((i * 0.618) % 1)); i ? ctx.lineTo(x + cos(t) * q, y + sin(t) * q) : ctx.moveTo(x + cos(t) * q, y + sin(t) * q) } ctx.closePath() }
    for (const e of this.flash) {
      if (!seen(e, 8)) continue
      const q = e.t / e.life
      if (e.kind === 'muzzle') { const c = cos(e.a), s = sin(e.a), r = e.r; for (const [col, k] of [['#f08a1e', 1], ['#fff4c2', 0.55]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + c * r * 0.7 * k - s * r * 0.42 * k, e.y + s * r * 0.7 * k + c * r * 0.42 * k); ctx.lineTo(e.x + c * r * 1.9 * k, e.y + s * r * 1.9 * k); ctx.lineTo(e.x + c * r * 0.7 * k + s * r * 0.42 * k, e.y + s * r * 0.7 * k - c * r * 0.42 * k); ctx.closePath(); ctx.fill() } }
      else if (e.kind === 'hit') { ctx.fillStyle = '#fff6cf'; star(e.x, e.y, e.r * (1 + q), 5, e.x * 9, 0.4); ctx.fill() }
      else if (e.kind === 'ring') { ctx.strokeStyle = `rgba(255,252,238,${0.75 * (1 - q)})`; ctx.lineWidth = 0.5 * (1 - q) + 0.05; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * sqrt(q), 0, 7); ctx.stroke() }
      else { const r = e.r * (0.55 + 0.6 * sqrt(q)); for (const [col, k] of [['#d4481a', 1], ['#f7a22b', 0.74], ['#fff5c8', 0.45]]) { if (k < 0.5 && q > 0.7) continue; ctx.fillStyle = col; star(e.x, e.y, r * k, 11, e.a, 0.35); ctx.fill(); if (k === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 0.07; ctx.stroke() } } }
    }
  }
}
