// The page: the picture, a line saying what is happening, and a key of the ten.
// Clicking a name leaves that robot out.
import { ROSTER, DT, night, step } from './sim.js'
import { Artist } from './draw.js'

function start(root) {
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e }
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'The battle from above: ten robots crossing a minefield, a canal and open ground to a walled base.')
  const when = el('span', 'when'), what = el('span', 'what')
  const play = el('button', null, 'Play'), again = el('button', null, 'Restart'), next = el('button', null, 'Next night'), slow = el('button', null, 'Slow motion')
  const tryIt = el('button', null, 'Run 50 nights with this team'), tally = el('span', 'result')
  const key = el('ol', 'key'), rows = {}
  let seed = 2, S, art, playing = false, focus = 0, dirty = true, carry = 0, last = 0, size = 0, ticket = 0, rate = 1, ended = 0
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
    el('p', 'ctl', play, ' \u00b7 ', again, ' \u00b7 ', next, ' \u00b7 ', slow),
    key,
    el('p', 'hint', 'Click a name to leave it out.'),
    el('details', 'all', el('summary', null, 'Log'), log),
    el('p', 'tally', tryIt, ' ', tally)))

  const keys = () => ROSTER.map(r => r.key).filter(k => rows[k].on)
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
  const sentence = t => t[0].toUpperCase() + t.slice(1) + '.'

  function reset() {
    S = night(seed, keys()); S.loud = true
    art = new Artist(S); art.calm = still; near()
    carry = 0; ended = 0; playing = seen && !held && !still; dirty = true; text()
  }
  function text() {
    when.textContent = `Night ${seed}, ${mmss(S.t)}.` + (S.over ? S.won ? ' Won.' : ' Lost.' : '')
    what.textContent = sentence(S.log[S.log.length - 1].text)
    play.textContent = playing ? 'Pause' : 'Play'
    slow.textContent = rate < 1 ? 'Full speed' : 'Slow motion'
    for (const u of S.units) rows[u.key].st.textContent = status(u)
    if (log.night !== S) { log.replaceChildren(); log.night = S }
    for (const l of S.log.slice(log.children.length)) log.append(el('li', null, el('span', 't', mmss(l.t)), ' ', sentence(l.text)))
  }
  function status(u) {
    if (!u.present) return ' (left out)'
    if (u.gone) return ' (destroyed)'
    if (u.down) return ' (down)'
    const out = [u.parts.tool.broken && u.tool, u.parts.drive.broken && 'drive'].filter(Boolean)
    if (out.length) return ` (${out.join(' and ')} out)`
    return u.at ? ' (at the console)' : ''
  }

  function near() { art.near = size && size < 560 ? 0.66 : 1; if (S.t === 0 && art.near < 1) { art.cam.w = 48; art.cam.x = 25 } }
  function fit() {
    const w = canvas.clientWidth || root.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2)
    if (w === size) return
    size = w
    if (art) near()
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * 9 / 16 * dpr)
    canvas.style.height = `${w * 9 / 16}px`
    dirty = true
  }
  function tick() {
    for (const b of S.all) { b.qx = b.x; b.qy = b.y; b.qa = b.a }
    if (S.over) ended += DT; else step(S)
    art.after(S)
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now
    if (playing) {
      carry += dt * rate
      const n = S.log.length
      let k = 0
      while (carry >= DT) { tick(); carry -= DT; k++ }
      if (k && (S.log.length !== n || Math.floor(S.t) !== Math.floor(S.t - k * DT) || S.over)) text()
      if (S.over && ended > 2.5) { playing = false; text() }           // let the smoke clear
      dirty = true
    }
    if (dirty && size) { art.draw(canvas.getContext('2d'), playing ? carry / DT : 1, focus); dirty = false }
    requestAnimationFrame(frame)
  }

  play.onclick = () => { if (S.over && !playing) { held = false; reset(); playing = true } else { playing = !playing; held = !playing } text() }
  again.onclick = () => { held = false; reset() }
  next.onclick = () => { seed++; held = false; reset() }
  slow.onclick = () => { rate = rate < 1 ? 1 : 0.12; text() }
  tryIt.onclick = () => {
    const my = ++ticket, k = keys()
    let s = 1, won = 0, B = null
    tryIt.disabled = true
    const chunk = () => {
      if (my !== ticket) return
      const t0 = performance.now()
      while (s <= 50 && performance.now() - t0 < 24) {
        B ??= night(s, k)
        for (let i = 0; i < 60 && !B.over; i++) step(B)
        if (B.over) { won += B.won; B = null; s++ }
      }
      tally.textContent = s <= 50 ? `${s - 1}\u2026` : `${won} of 50 won.`
      if (s <= 50) setTimeout(chunk, 0); else tryIt.disabled = false
    }
    chunk()
  }

  new ResizeObserver(fit).observe(root)
  // it plays by itself while it is on screen, unless it was paused by hand
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting
    if (!S.over && !held && !still) { playing = seen; text() }
  }, { threshold: 0.35 }).observe(canvas)
  reset(); fit()
  // the ground's lettering is drawn once; draw it again when the italic has arrived
  document.fonts?.load?.('italic 13px "EB Garamond"').then(() => { if (S.t < 0.5) reset() }, () => {})
  requestAnimationFrame(frame)
}

const root = document.querySelector('#ten')
if (root) start(root)
