// The page: the plan, a clock, the ten with a box each to leave one behind, and what happened.
import { ROSTER, DT, W, H, night, step, run } from './sim.js'
import { draw } from './draw.js'

function start(root) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'A plan of the night, from the treeline on the left, across the sensors, the river and the mines, to the wall and the base on the right.')
  const clock = el('p', 'clock')
  const play = el('button', null, 'Play'), again = el('button', null, 'Start again'), next = el('button', null, 'Another night')
  const speeds = [5, 15, 45].map(v => { const b = el('button', 'speed', `\u00d7${v}`); b.dataset.v = v; return b })
  const bar = el('div', 'bar')
  const sp = el('span', 'speeds'); sp.append(...speeds)
  bar.append(play, again, next, sp)
  const team = el('ol', 'team'), rows = {}
  for (const [i, r] of ROSTER.entries()) {
    const li = el('li'), label = el('label'), box = el('input')
    box.type = 'checkbox'; box.checked = true; box.value = r.key
    label.append(box, el('span', 'n', String(i + 1)), el('span', 'nm', r.name), el('span', 'job', r.job))
    const st = el('span', 'st')
    li.append(label, st); team.append(li)
    rows[r.key] = { li, st, box }
    li.addEventListener('pointerenter', () => { focus = i + 1; dirty = true })
    li.addEventListener('pointerleave', () => { focus = 0; dirty = true })
  }
  const log = el('ol', 'log')
  const tryIt = el('button', null, 'Try this team on 200 nights'), tally = el('span', 'result')
  const foot = el('p', 'tally'); foot.append(tryIt, ' ', tally)
  root.replaceChildren(canvas, clock, bar, team, log, foot)

  let seed = 1, S, playing = false, speed = 15, focus = 0, dirty = true, carry = 0, last = 0, size = 0, ticket = 0
  const keys = () => ROSTER.map(r => r.key).filter(k => rows[k].box.checked)
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

  function reset() { S = night(seed, keys()); carry = 0; dirty = true; text() }
  function text() {
    let s = `Night ${seed}, ${mmss(S.t)}. `
    if (S.over) s += S.won ? 'The base is dark.' : `Lost: ${S.why}.`
    else if (S.alarmed) s += `Alarm at ${mmss(S.tAlarm)}; the base is reinforced at ${mmss(S.deadline)}.`
    else s += 'No alarm yet; dawn at 25:00.'
    clock.textContent = s
    play.textContent = playing && !S.over ? 'Pause' : 'Play'
    for (const b of speeds) b.setAttribute('aria-pressed', String(+b.dataset.v === speed))
    for (const u of S.units) rows[u.key].st.textContent = status(u)
    if (log.night !== S) { log.replaceChildren(); log.night = S }
    for (const l of S.log.slice(log.children.length)) { const li = el('li'); li.append(el('span', 't', mmss(l.t)), ' ', l.text); log.append(li) }
    log.scrollTop = log.scrollHeight
  }
  function status(u) {
    if (!u.present) return 'left behind'
    if (u.gone) return 'destroyed'
    if (u.down) return 'down'
    const hp = `${Math.ceil(u.hp)}/${u.max}`
    if (u.key === 'mechanic' && u.patient) return `mending the ${u.patient.name} \u00b7 ${hp}`
    if (u.order === 'carried') return S.inner.phase === 'console' ? 'at the console' : 'being carried'
    if (u.order === 'park') return `inside the wall \u00b7 ${hp}`
    if (u.order === 'lead' && u.phase === 'go') return `${GOING[u.key]} \u00b7 ${hp}`
    return (PHASE[u.phase] || (u.order === 'idle' ? 'waiting' : u.x > 800 ? 'inside the wall' : 'with the column')) + ` \u00b7 ${hp}`
  }

  function fit() {
    const w = root.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2)
    if (w === size) return
    size = w
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * H / W * dpr)
    canvas.style.height = `${w * H / W}px`
    dirty = true
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now
    if (playing && !S.over) {
      carry += dt * speed
      let n = 0
      while (carry >= DT && !S.over) { step(S); carry -= DT; n++ }
      if (n) { dirty = true; text() }
      if (S.over) { playing = false; text() }
    }
    if (dirty) { draw(canvas.getContext('2d'), S, size / W, canvas.width / size, focus); dirty = false }
    requestAnimationFrame(frame)
  }

  play.onclick = () => { if (S.over) reset(); playing = !playing; text() }
  again.onclick = () => { reset() }
  next.onclick = () => { seed++; reset() }
  for (const b of speeds) b.onclick = () => { speed = +b.dataset.v; text() }
  tryIt.onclick = () => {
    const my = ++ticket, k = keys()
    let s = 1, won = 0
    tryIt.disabled = true
    const chunk = () => {
      if (my !== ticket) return
      const t0 = performance.now()
      while (s <= 200 && performance.now() - t0 < 30) if (run(s++, k).won) won++
      tally.textContent = s <= 200 ? `${s - 1} nights\u2026` : `The small one reached the console on ${won} of the 200 nights.`
      if (s <= 200) setTimeout(chunk, 0); else tryIt.disabled = false
    }
    chunk()
  }
  team.addEventListener('change', () => { ticket++; tryIt.disabled = false; tally.textContent = ''; reset() })

  new ResizeObserver(fit).observe(root)
  reset(); fit()
  const go = () => requestAnimationFrame(frame)
  document.fonts?.load?.('11px "Courier Prime"').then(() => { dirty = true }, () => {})
  go()
}

const GOING = { scout: 'feeling for sensors', diver: 'making for the culvert', sapper: 'making for the mines' }
const PHASE = {
  way: 'feeling for sensors', cut: 'cutting a bar', sweep: 'sweeping for mines', lift: 'lifting a mine',
  'to post': 'going to its crater', post: 'in its crater', 'to wall': 'going round to the wall', along: 'going round to the wall',
  climb: 'climbing the wall', haul: 'hauling the launcher up', aim: 'aiming', reload: 'reloading', drop: 'dropping inside',
  'to gate': 'going to the gate', open: 'opening the gate', force: 'forcing the gate',
}

const root = document.querySelector('#ten')
if (root) start(root)
