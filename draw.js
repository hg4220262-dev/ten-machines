// Draws a night as a plan, black on white, the way a surveyor or an architect would:
// rings for the sensors, crosses for the mines, hachured craters, a door's swing drawn as an arc.
import { W, H, X, at } from './sim.js'

const INK = '#000', PAPER = '#fff'

export function draw(ctx, S, px, dpr, focus) {
  const u = 1 / px                       // one screen pixel, in metres
  ctx.setTransform(px * dpr, 0, 0, px * dpr, 0, 0)
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  const w = S.w
  const pen = (a = 1, lw = 1, dash = []) => { ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = lw * u; ctx.setLineDash(dash.map(d => d * u)) }
  const ring = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke() }
  const seg = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke() }
  const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill() }

  // the treeline
  pen(0.35)
  for (const t of w.trees) ring(t.x, t.y, Math.max(t.r, 2 * u))

  // the sensors, and the scout's way between them
  for (const s of w.sensors) {
    if (s.tripped) { pen(1, 1.4); ring(s.x, s.y, s.r); ctx.fillStyle = INK; ctx.globalAlpha = 1; dot(s.x, s.y, 2.2 * u) }
    else if (s.known) { pen(0.6); ring(s.x, s.y, s.r); ctx.fillStyle = INK; ctx.globalAlpha = 0.6; dot(s.x, s.y, 1.4 * u) }
    else { pen(0.2, 1, [2, 3]); ring(s.x, s.y, s.r) }
  }
  const sc = S.U.scout
  if (sc.present) {
    const reach = sc.order === 'lead' ? sc.s : S.k.bank
    pen(0.8, 1, [3, 3]); ctx.beginPath()
    const pts = S.p.pts
    ctx.moveTo(X.tree, w.y0)
    for (let i = 1, L = S.p.L; i < pts.length && L[i] <= reach; i++) if (L[i] >= X.tree) ctx.lineTo(pts[i].x, pts[i].y)
    const q = at(S.p, Math.min(reach, S.k.bank)); ctx.lineTo(q.x, q.y); ctx.stroke()
  }

  // the river, and the culvert under it
  pen(0.16)
  for (let x = X.river + 4; x < X.riverEnd; x += 5) seg(x, 0, x, H)
  pen(1); seg(X.river, 0, X.river, H); seg(X.riverEnd, 0, X.riverEnd, H)
  ctx.globalAlpha = 1; ctx.fillStyle = PAPER; ctx.fillRect(X.river + 6, w.cy - 4, X.riverEnd - X.river - 12, 8)
  pen(1); ctx.strokeRect(X.river + 6, w.cy - 4, X.riverEnd - X.river - 12, 8)
  for (let i = 0; i < w.bars; i++) { const x = X.river + 12 + i * 5.5; seg(x, w.cy - 4, x, w.cy + 4) }

  // the minefield, its mines, and the sapper's lane
  pen(0.35, 1, [1, 4]); ctx.strokeRect(X.mines, 4, X.minesEnd - X.mines, H - 8)
  const m2 = 2.2 * u
  for (const m of w.mines) {
    if (m.state === 'live') { pen(0.35); seg(m.x - m2, m.y - m2, m.x + m2, m.y + m2); seg(m.x - m2, m.y + m2, m.x + m2, m.y - m2) }
    else if (m.state === 'lifted') { pen(0.5); ring(m.x, m.y, 1.6 * u) }
    else burst(ctx, m.x, m.y, 5, u, 1)
  }
  const sp = S.U.sapper
  if (sp.present && (sp.phase === 'sweep' || sp.phase === 'lift' || S.laneClear)) {
    const x2 = S.laneClear ? X.minesEnd : Math.max(X.mines, sp.x)
    pen(0.8, 1, [4, 3]); seg(X.mines, w.cy - 4, x2, w.cy - 4); seg(X.mines, w.cy + 4, x2, w.cy + 4)
  }

  // craters, hachured inward
  for (const c of w.craters) {
    pen(0.7); ring(c.x, c.y, c.r)
    const n = Math.max(8, Math.round(c.r * 1.3)), l = Math.min(3, c.r * 0.35)
    pen(0.5)
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; seg(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, c.x + Math.cos(a) * (c.r - l), c.y + Math.sin(a) * (c.r - l)) }
  }

  // the wall, the gate and the patrol's door
  const gy = w.gy, dy = w.door.y
  pen(1, 3); ctx.beginPath()
  ctx.moveTo(X.wall, 0); ctx.lineTo(X.wall, dy - 5); ctx.moveTo(X.wall, dy + 5); ctx.lineTo(X.wall, gy - 7)
  ctx.moveTo(X.wall, gy + 7); ctx.lineTo(X.wall, H); ctx.stroke()
  leaf(ctx, pen, X.wall, gy - 7, 14, S.gateOpen)
  leaf(ctx, pen, X.wall, dy - 5, 10, S.drones.length > 0)

  // the tower, and how far it sees
  const T = w.tower, sight = S.alarmed ? 260 : 110
  if (T.alive) {
    pen(0.22, 1, [2, 4]); ctx.beginPath(); ctx.arc(T.x, T.y, sight, Math.PI / 2, 3 * Math.PI / 2); ctx.stroke()
    ctx.globalAlpha = 1; ctx.fillStyle = INK; ctx.fillRect(T.x - 4, T.y - 4, 8, 8)
  } else {
    pen(1); ctx.strokeRect(T.x - 4, T.y - 4, 8, 8); seg(T.x - 4, T.y - 4, T.x + 4, T.y + 4); seg(T.x - 4, T.y + 4, T.x + 4, T.y - 4)
  }

  // the control building: walls, a door, stairs, a second door, the console
  const b = w.base
  pen(1, 2); ctx.beginPath()
  ctx.moveTo(b.x, b.door.y - 6); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y); ctx.lineTo(b.x + b.w, b.y + b.h)
  ctx.lineTo(b.x, b.y + b.h); ctx.lineTo(b.x, b.door.y + 6); ctx.stroke()
  pen(1); seg(b.x, b.door.y - 6, b.x + 12, b.door.y - 6)
  pen(0.5, 1, [1, 2]); ctx.beginPath(); ctx.arc(b.x, b.door.y - 6, 12, 0, Math.PI / 2); ctx.stroke()
  pen(1); ctx.strokeRect(b.stairs.x - 8, b.stairs.y - 16, 16, 32)
  pen(0.7); for (let y = b.stairs.y - 13; y < b.stairs.y + 16; y += 3.2) seg(b.stairs.x - 8, y, b.stairs.x + 8, y)
  pen(1, 1.5); seg(b.inner.x - 14, b.y, b.inner.x - 14, b.inner.y - 7); seg(b.inner.x - 14, b.inner.y + 7, b.inner.x - 14, b.y + 90)
  ctx.globalAlpha = 1; ctx.fillStyle = INK; ctx.fillRect(b.console.x - 6, b.console.y - 12, 12, 5)

  // shots, the missile, blasts
  for (const f of S.fx) {
    const age = S.t - f.t
    if (f.kind === 'shot') { pen((f.hit ? 0.9 : 0.3) * (1 - age / 0.3), 1); seg(f.x1, f.y1, f.x2, f.y2) }
    else if (f.kind === 'missile') { pen(1 - age / 2, 1.6); seg(f.x1, f.y1, f.x2, f.y2) }
    else if (f.kind === 'blast') burst(ctx, f.x1, f.y1, 5 + 8 * age, u, 1 - age / 2)
  }

  // the patrol
  for (const d of S.drones) {
    const r = 4 * u
    if (d.hp > 0) { pen(1, 1.2); ctx.beginPath(); ctx.moveTo(d.x, d.y - r); ctx.lineTo(d.x + r * 0.9, d.y + r * 0.6); ctx.lineTo(d.x - r * 0.9, d.y + r * 0.6); ctx.closePath(); ctx.stroke() }
    else { pen(0.5); seg(d.x - r * .6, d.y - r * .6, d.x + r * .6, d.y + r * .6); seg(d.x - r * .6, d.y + r * .6, d.x + r * .6, d.y - r * .6) }
  }

  // what each stretch of ground is
  ctx.font = `${10 * u}px "Courier Prime", ui-monospace, Menlo, monospace`
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  if (px > 0.6) for (const [x, t] of [[32, 'treeline'], [190, 'sensors'], [330, 'river'], [450, 'mines'], [660, 'open ground'], [918, 'base']]) {
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineWidth = 4 * u; ctx.strokeStyle = PAPER; ctx.strokeText(t, x, H - 7 * u)
    ctx.fillStyle = INK; ctx.globalAlpha = 0.6; ctx.fillText(t, x, H - 7 * u)
  }
  ctx.textAlign = 'left'

  // the ten, numbered as in the list below the plan
  const boxes = [], fs = 10.5 * u
  ctx.font = `${fs}px "Courier Prime", ui-monospace, Menlo, monospace`
  ctx.textBaseline = 'alphabetic'
  const order = S.units.filter(m => m.present).sort((a, b) => (b.id === focus) - (a.id === focus))
  for (const m of order) {
    const r = (m.key === 'hands' ? 2.8 : 3.6) * u
    ctx.globalAlpha = 1; ctx.setLineDash([])
    if (m.gone) { pen(1, 1.4); seg(m.x - r, m.y - r, m.x + r, m.y + r); seg(m.x - r, m.y + r, m.x + r, m.y - r) }
    else if (m.down) { ctx.fillStyle = PAPER; dot(m.x, m.y, r); pen(1, 1.2); ring(m.x, m.y, r); seg(m.x - r, m.y + r, m.x + r, m.y - r) }
    else { ctx.fillStyle = INK; dot(m.x, m.y, r) }
    if (m.id === focus) { pen(1, 1); ring(m.x, m.y, r + 4 * u) }
  }
  for (const m of order) {
    const label = String(m.id), tw = ctx.measureText(label).width
    const x = m.x + 5 * u, y = m.y - 4.5 * u, box = [x - u, y - fs, x + tw + u, y + 2 * u]
    if (m.id !== focus && boxes.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue
    boxes.push(box)
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineWidth = 3 * u; ctx.strokeStyle = PAPER
    ctx.strokeText(label, x, y); ctx.fillStyle = INK; ctx.fillText(label, x, y)
  }
  ctx.globalAlpha = 1; ctx.setLineDash([])
}

function burst(ctx, x, y, r, u, a) {
  if (a <= 0) return
  ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = u; ctx.setLineDash([])
  ctx.beginPath()
  for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + 0.3; ctx.moveTo(x + Math.cos(t) * r * 0.35, y + Math.sin(t) * r * 0.35); ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r) }
  ctx.stroke()
}

// A door in plan: the leaf shut across the gap, or swung open with its arc dotted in.
function leaf(ctx, pen, x, y, len, open) {
  if (!open) { pen(1, 1.2); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + len); ctx.stroke(); return }
  pen(1, 1.2); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke()
  pen(0.5, 1, [1, 2]); ctx.beginPath(); ctx.arc(x, y, len, 0, Math.PI / 2); ctx.stroke()
}
