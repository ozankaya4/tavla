const $ = (s) => document.querySelector(s)
const board = $('#board'),
  men = $('#men'),
  spots = $('#spots'),
  dice = $('#dice')
for (const field of document.querySelectorAll('.field')) {
  let triangles = ''
  for (let i = 0; i < 6; i++) {
    for (const top of [true, false]) {
      const pale = i % 2 === Number(top)
      triangles += `<g transform="translate(${i * 100},${top ? 0 : 920}) scale(1,${top ? 1 : -1})">
        <path d="M2 0H98L50 383Z" fill="${pale ? '#e3b77d' : '#101d26'}"/>
        <path d="M9 0L50 339L91 0" stroke="${pale ? '#936939' : '#ba9a64'}" opacity=".5" stroke-width="1.25"/>
      </g>`
    }
  }
  field.innerHTML = `<svg viewBox="0 0 600 920" preserveAspectRatio="none">${triangles}</svg><div class="shade"></div>`
}
$('.left').innerHTML +=
  `<svg class="star" viewBox="-60 -60 120 120">${Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${45 * i})"><path d="M0 -54L13 -31L0 -15L-13 -31Z M0 -43L6 -30L0 -22L-6 -30Z M-5 -9L0 -17L5 -9Z"/><path d="M0 -54V-43M-13 -31L-6 -30M13 -31L6 -30"/></g>`).join('')}<circle r="6"/><circle r="45" opacity=".55"/></svg>`
const x = (p) => {
  if (!p || p === 25) return 50
  const col = p <= 12 ? 12 - p : p - 13
  return 3.8 + ((col + 0.5) * 43.6) / 6 + (col > 5 ? 5.2 : 0)
}
const pipMap = ['', '5', '37', '357', '1379', '13579', '134679']
let game, selected, selectedDie, drag, dispatch, markers, drop
const rel = (p) => (game.me ? 25 - p : p)
const bottom = (p) => p === 25 || (p <= 12 && p > 0)
const moves = () => game.options.filter((m) => m.from === selected)
const pointY = (p, i, n) =>
  p === 0 || p === 25
    ? 50 + (p === 25 ? 1 : -1) * (6 + Math.min(i, 1) * 8)
    : bottom(p)
      ? 89.1 - i * Math.min(8.43, 34 / Math.max(1, n - 1))
      : 10.55 + i * Math.min(8.43, 34 / Math.max(1, n - 1))
function dragStep(from, to) {
  return from + '-' + to
}
function select(p) {
  const routes = moves().filter((m) => m.to === p)
  const suggested = selectedDie && routes.find((m) => m.die === selectedDie)
  if (suggested || routes.length === 1) {
    dispatch('move', suggested || routes[0])
    return
  }
  if (routes.length > 1) {
    dispatch('routes', routes)
    return
  }
  selectedDie = null
  selected = selected === p && p !== rel(25) ? null : p
  paint()
}
function paint() {
  const g = game
  let html = '',
    buttons = ''
  for (let p = 0; p <= 25; p++) {
    // Only the layout is mirrored. Labels and clicks use the same point on both boards.
    const point = rel(p)
    const value = g.board[point],
      n = Math.abs(value)
    const bar = p === 0 || p === 25
    const visible = Math.min(n, bar ? 2 : 6)
    const src = g.options.some((m) => m.from === point)
    for (let i = 0; i < visible; i++) {
      const last = i === visible - 1
      const marked = last && selected === point
      html += `<div class="piece ${value < 0 ? 'dark' : ''} ${marked ? 'selected' : ''}" data-point="${p}" style="left:${x(p)}%;top:${pointY(p, i, visible)}%">${last && n > visible ? '<b>' + n + '</b>' : ''}</div>`
    }
    if (bar && (!p || !src)) continue
    const dest = moves().find((m) => m.to === point)
    const distance = dest?.path ? dest.dice.reduce((a, b) => a + b, 0) : 0
    const end = Math.min(94, 11 + n * 19)
    buttons += `<button aria-label="${bar ? 'Kırık' : point + '. kapı'}${n ? ', ' + n + ' pul' : ''}" data-distance="${distance || ''}" class="spot ${bar ? 'entry' : bottom(p) ? 'bottom' : ''} ${dest ? 'target' : src && selected == null && markers ? 'available' : ''}" data-p="${point}" style="${bar ? '' : 'left:' + (x(p) - 43.6 / 12) + '%;'}--end:${bottom(p) ? 100 - end : end}%" ${src || dest ? '' : 'disabled'}>${bar ? '' : '<span>' + point + '</span>'}</button>`
  }
  if (moves().some((m) => m.to === rel(0)))
    buttons += `<button class="spot exit bottom target" data-p="${rel(0)}" style="--end:50%" aria-label="Pul topla"></button>`
  // Store borne-off checkers on the outer rail, away from the bar.
  for (const own of [true, false]) {
    const sign = (g.me ? -1 : 1) * (own ? 1 : -1)
    const off = 15 - g.board.reduce((sum, c) => sum + Math.max(0, c * sign), 0)
    if (off > 0) {
      html +=
        '<div class="tray ' +
        (own ? 'home' : 'awayTray') +
        (sign < 0 ? ' black' : '') +
        '" aria-label="Toplanan pul: ' +
        off +
        '">' +
        '<i></i>'.repeat(off) +
        '<b>' +
        off +
        '</b></div>'
    }
  }
  men.innerHTML = html
  spots.innerHTML = buttons
  syncBar()
}

// A turn can finish or the next die can be played before a captured checker
// lands. Keep the flights outside the replaceable checker layer.
const flights = new Set()
const motion = matchMedia('(prefers-reduced-motion: reduce)')
function syncBar() {
  for (const bar of [0, 25]) {
    const pieces = men.querySelectorAll('[data-point="' + bar + '"]')
    const count = Math.abs(game.board[rel(bar)])
    const pending = [...flights].filter((f) => f.bar === bar)
    const landed = count - pending.length
    pieces.forEach((el, i) => {
      el.hidden = i >= landed
      const label = el.querySelector('b')
      if (label) label.textContent = landed > 2 ? landed : ''
    })
  }
}
function cancelFlights() {
  for (const flight of flights) {
    flight.piece.remove()
    flight.ring.remove()
    flight.effect.cancel()
  }
  flights.clear()
}
function animateHit(step, index, delay, bar, dark) {
  const point = rel(step.to)
  const origin = { left: x(point) + '%', top: pointY(point, 0, 1) + '%' }
  const target = { left: '50%', top: pointY(bar, index, index + 1) + '%' }
  const piece = document.createElement('div')
  piece.className = 'piece struck' + (dark ? ' dark' : '')
  const ring = document.createElement('div')
  ring.className = 'impact'
  Object.assign(ring.style, origin)
  board.append(piece, ring)
  const flight = { bar, piece, ring }
  flights.add(flight)
  const lift = bottom(point) ? -1 : 1
  ring.animate(
    [
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.72)' },
      { opacity: 1, transform: 'translate(-50%,-50%) scale(1.04)', offset: 0.16 },
      { opacity: 0, transform: 'translate(-50%,-50%) scale(1.75)' },
    ],
    { duration: 310, delay, fill: 'both' },
  )
  flight.effect = piece.animate(
    [
      { ...origin, transform: 'translate(-50%,-50%)' },
      {
        left: x(point) + (x(point) < 50 ? 1 : -1) + '%',
        top: pointY(point, 0, 1) + lift * 3 + '%',
        transform: 'translate(-50%,-50%) scale(1.09)',
        filter: 'brightness(1.65)',
        offset: 0.13,
      },
      {
        left: (x(point) + 50) / 2 + '%',
        top: (parseFloat(origin.top) + parseFloat(target.top)) / 2 - 7 + '%',
        transform: 'translate(-50%,-50%) scale(1.18) rotateX(32deg)',
        filter: 'drop-shadow(0 1.6cqw .8cqw #0009)',
        offset: 0.48,
      },
      { ...target, transform: 'translate(-50%,-50%) scale(.94)', offset: 0.91 },
      { ...target, transform: 'translate(-50%,-50%)' },
    ],
    { duration: 410, delay, fill: 'both' },
  )
  flight.effect.onfinish = () => {
    piece.remove()
    ring.remove()
    flights.delete(flight)
    syncBar()
  }
}

function animateMove(path, dragged) {
  const last = path.at(-1)
  const stepTime = game.mode === 'bot' && last.from < last.to ? 320 : 160
  const to = rel(last.to)
  const darkVictim = last.from > last.to
  const bar = rel(darkVictim ? 0 : 25)
  let index = Math.abs(game.board[rel(bar)]) - path.filter((step) => step.hit).length
  for (const [i, step] of path.entries()) {
    if (!step.hit) continue
    const delay = dragged ? i * stepTime : (i + 1) * stepTime
    animateHit(step, index++, delay, bar, darkVictim)
  }
  syncBar()
  if (dragged || last.to === 0 || last.to === 25) return
  const mover = [...men.querySelectorAll('[data-point="' + to + '"]')].at(-1)
  if (!mover) return
  const frames = path.map(({ from }, i) => {
    const p = rel(from)
    const n = Math.abs(game.board[from])
    return {
      left: x(p) + '%',
      top: pointY(p, Math.min(5, n), Math.min(6, n + 1)) + '%',
      transform: 'translate(-50%,-50%) scale(1.06)',
      easing: 'ease-out',
    }
  })
  frames.push({ left: mover.style.left, top: mover.style.top, transform: 'translate(-50%,-50%)' })
  mover.animate(frames, { duration: path.length * stepTime })
}
spots.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-p]')
  if (!el || el.disabled) return
  const p = +el.dataset.p
  drag = { x: e.clientX, y: e.clientY, p, can: game.options.some((m) => m.from === p), moved: false }
  spots.setPointerCapture(e.pointerId)
})
spots.onpointermove = (e) => {
  if (!drag?.can) return
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
  if (!drag.moved) {
    selected = drag.p
    paint()
    drag.moved = true
    drag.el = $('.piece.selected')
    drag.el?.classList.add('dragging')
  }
  if (drag.el) {
    const box = board.getBoundingClientRect()
    drag.el.style.left = e.clientX - box.left + 'px'
    drag.el.style.top = e.clientY - box.top + 'px'
  }
}
spots.onpointerup = (e) => {
  if (!drag) return
  const d = drag
  drag = null
  if (!d.moved) {
    select(d.p)
    return
  }
  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.target')
  if (target) {
    drop = dragStep(d.p, +target.dataset.p)
    const before = game
    select(+target.dataset.p)
    if (game !== before) return
  }
  paint()
}
spots.onpointercancel = () => {
  drag = null
  paint()
}
spots.onclick = (e) => {
  const el = e.target.closest('[data-p]')
  if (el && e.detail === 0) select(+el.dataset.p)
}
export function hint(step) {
  selected = step.from
  selectedDie = step.die
  paint()
  for (const el of spots.querySelectorAll('.target'))
    if (+el.dataset.p !== step.to) el.classList.remove('target')
}
export function renderBoard(g, send, show, rolling, moving) {
  if (
    game &&
    (g.me !== game.me ||
      g.mode !== game.mode ||
      (g.moves.length < game.moves.length && g.dice.length) ||
      (!g.dice.length && !g.history.length) ||
      [...flights].some((f) => Math.abs(g.board[rel(f.bar)]) < Math.abs(game.board[rel(f.bar)])))
  )
    cancelFlights()
  game = g
  dispatch = send
  markers = show
  selected = null
  selectedDie = null
  drag = null
  const path = moving ? (g.completedMove ?? g.moves.slice(-moving)) : []
  const dragged = moving && drop === dragStep(path[0].from, path.at(-1).to)
  drop = null
  if (g.options.some((m) => m.from === rel(25))) selected = rel(25)
  paint()
  if (path.length) {
    if (!motion.matches) animateMove(path, dragged)
    else if (path.some((step) => step.hit)) {
      const bar = rel(path[0].from > path[0].to ? 0 : 25)
      const checker = [...men.querySelectorAll('[data-point="' + bar + '"]')].at(-1)
      checker?.animate([{ outline: '0.4cqw solid #ffd385' }, { outline: '0.4cqw solid transparent' }], {
        duration: 700,
      })
    }
  }
  const live = g.mode === 'bot' || g.mode === 'online'
  const faces = g.dice.length ? g.dice.slice(0, 2) : g.history[0]?.dice || [5, 3]
  const left = g.left.slice()
  dice.innerHTML = faces
    .map((n) => {
      const i = left.indexOf(n)
      if (i >= 0) left.splice(i, 1)
      return `<div class="die ${g.dice.length && i < 0 ? 'used' : ''} ${rolling ? 'rolling' : ''}">${[...pipMap[n]].map((p) => '<i style="grid-area:' + Math.ceil(p / 3) + '/' + (((p - 1) % 3) + 1) + '"></i>').join('')}</div>`
    })
    .join('')
  dice.disabled =
    !live ||
    (!g.opening && g.turn !== g.me) ||
    g.won !== null ||
    !!g.dice.length ||
    g.offer != null ||
    g.closed ||
    g.error
  dice.onclick = () => send('roll')
}
