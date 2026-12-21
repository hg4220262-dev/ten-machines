// The page: the plan, a line saying what is happening, and a key of the ten.
// Clicking a name leaves that machine out.
import { ROSTER, DT, W, H, night, step, run } from './sim.js'
import { draw, forget } from './draw.js'

const SPEED = 20        // seconds of the night a second

function start(root) {
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e }
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'A plan of the night, from the treeline on the left, across the sensors, the river and the mines, to the wall and the base on the right.')
  const when = el('span', 'when'), what = el('span', 'what')
  const play = el('button', null, 'Play'), again = el('button', null, 'Restart'), next = el('button', null, 'Next night')
  const tryIt = el('button', null, 'Run 200 nights with this team'), tally = el('span', 'result')
  const key = el('ol', 'key'), rows = {}
  let seed = 1, S, playing = false, focus = 0, dirty = true, carry = 0, last = 0, size = 0, ticket = 0
  let seen = false, held = false     // in view; paused by hand
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches

  for (const [i, r] of ROSTER.entries()) {
    const b = el('button', null, el('span', 'n', String(i + 1)), ' ', el('span', 'nm', r.name))
    b.setAttribute('aria-pressed', 'true')
    b.title = `Leave the ${r.name} out`
    const st = el('span', 'st'), li = el('li', null, b, ' ', el('span', 'job', r.job), st)
    key.append(li)
    rows[r.key] = { st, on: true }
    b.onclick = () => {
      const row = rows[r.key]
      row.on = !row.on
      b.setAttribute('aria-pressed', String(row.on))
      b.title = row.on ? `Leave the ${r.name} out` : `Put the ${r.name} back`
      li.classList.toggle('out', !row.on)
      ticket++; tryIt.disabled = false; tally.textContent = ''
      reset()
    }
    li.addEventListener('pointerenter', () => { focus = i + 1; dirty = true })
    li.addEventListener('pointerleave', () => { focus = 0; dirty = true })
  }
  const log = el('ol', 'told')
  root.replaceChildren(canvas, el('figcaption', null,
    el('p', 'now', when, ' ', what),
    el('p', 'ctl', play, ' \u00b7 ', again, ' \u00b7 ', next),
    key,
    el('p', 'hint', 'Click a name to leave it out.'),
    el('details', 'all', el('summary', null, 'Log'), log),
    el('p', 'tally', tryIt, ' ', tally)))

  const keys = () => ROSTER.map(r => r.key).filter(k => rows[k].on)
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
  const sentence = t => t[0].toUpperCase() + t.slice(1) + '.'

  function reset() { S = night(seed, keys()); carry = 0; playing = seen && !held && !still; dirty = true; text() }
  function text() {
    let s = `Night ${seed}, ${mmss(S.t)}.`
    if (S.over) s += S.won ? ' Won.' : ' Lost.'
    else if (S.alarmed) s += ` Alarm at ${mmss(S.tAlarm)}, reinforced at ${mmss(S.deadline)}.`
    else s += ' No alarm.'
    when.textContent = s
    what.textContent = sentence(S.log[S.log.length - 1].text)
    play.textContent = playing && !S.over ? 'Pause' : 'Play'
    for (const u of S.units) rows[u.key].st.textContent = status(u)
    if (log.night !== S) { log.replaceChildren(); log.night = S }
    for (const l of S.log.slice(log.children.length)) log.append(el('li', null, el('span', 't', mmss(l.t)), ' ', sentence(l.text)))
  }
  function status(u) {
    if (!u.present) return ' (left out)'
    if (u.gone) return ' (destroyed)'
    if (u.down) return ' (down)'
    if (u.key === 'hands' && S.inner.phase === 'console') return ' (at the console)'
    const broken = [u.broken.tool && u.tool, u.broken.legs && 'legs'].filter(Boolean)
    return broken.length ? ` (${broken.join(' and ')} broken)` : ''
  }

  function fit() {
    const w = canvas.clientWidth || root.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2)
    if (w === size) return
    size = w
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * H / W * dpr)
    canvas.style.height = `${w * H / W}px`
    dirty = true
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now
    if (playing && !S.over) {
      carry += dt * SPEED
      let n = 0
      while (carry >= DT && !S.over) { step(S); carry -= DT; n++ }
      if (n) { dirty = true; text() }
      if (S.over) { playing = false; text() }
    }
    if (dirty && size) { draw(canvas.getContext('2d'), S, size / W, canvas.width / size, focus); dirty = false }
    requestAnimationFrame(frame)
  }

  play.onclick = () => { if (S.over) { held = false; reset() } else { playing = !playing; held = !playing } text() }
  again.onclick = () => reset()
  next.onclick = () => { seed++; reset() }
  tryIt.onclick = () => {
    const my = ++ticket, k = keys()
    let s = 1, won = 0
    tryIt.disabled = true
    const chunk = () => {
      if (my !== ticket) return
      const t0 = performance.now()
      while (s <= 200 && performance.now() - t0 < 30) if (run(s++, k).won) won++
      tally.textContent = s <= 200 ? `${s - 1}\u2026` : `${won} of 200 won.`
      if (s <= 200) setTimeout(chunk, 0); else tryIt.disabled = false
    }
    chunk()
  }

  new ResizeObserver(fit).observe(root)
  // the night plays by itself while the plan is on screen, unless it was paused by hand
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting
    if (!S.over && !held && !still) { playing = seen; text() }
  }, { threshold: 0.35 }).observe(canvas)
  reset(); fit()
  // the lettering on the plan is drawn once; draw it again when the italic has arrived
  document.fonts?.load?.('italic 13px "EB Garamond"').then(() => { forget(); dirty = true }, () => {})
  requestAnimationFrame(frame)
}

const root = document.querySelector('#ten')
if (root) start(root)
