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
let game, selected, selectedDie, drag, dispatch, markers, anim, drop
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
  const step = moves()
    .filter((m) => m.to === p)
    .sort((a, b) => Number(b.die === selectedDie) - Number(a.die === selectedDie) || b.die - a.die)[0]
  if (step) {
    dispatch('move', step)
    return
  }
  selected = selected === p && p !== rel(25) ? null : p
  paint()
}
function paint() {
  const g = game
  let html = '',
    buttons = ''
  const latest = g.moves.at(-1)
  const fromBefore = latest && rel(latest.from)
  for (let p = 0; p <= 25; p++) {
    const value = g.board[rel(p)],
      n = Math.abs(value)
    const bar = p === 0 || p === 25
    const visible = Math.min(n, bar ? 2 : 6)
    const src = g.options.some((m) => m.from === rel(p))
    for (let i = 0; i < visible; i++) {
      const last = i === visible - 1
      const marked = last && selected === rel(p)
      html += `<div class="piece ${value < 0 ? 'dark' : ''} ${marked ? 'selected' : ''}" data-point="${p}" style="left:${x(p)}%;top:${pointY(p, i, visible)}%">${last && n > visible ? '<b>' + n + '</b>' : ''}</div>`
    }
    if (bar && (!p || !src)) continue
    const dest = moves().some((m) => m.to === rel(p))
    const end = Math.min(94, 11 + n * 19)
    buttons += `<button aria-label="${bar ? 'Kırık' : p + '. kapı'}${n ? ', ' + n + ' pul' : ''}" class="spot ${bar ? 'entry' : bottom(p) ? 'bottom' : ''} ${dest ? 'target' : src && selected == null && markers ? 'available' : ''}" data-p="${rel(p)}" style="${bar ? '' : 'left:' + (x(p) - 43.6 / 12) + '%;'}--end:${bottom(p) ? 100 - end : end}%" ${src || dest ? '' : 'disabled'}>${bar ? '' : '<span>' + p + '</span>'}</button>`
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
  if (anim && latest && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const to = rel(latest.to)
    const el = [...men.querySelectorAll('[data-point="' + to + '"]')].at(-1)
    if (el && to) {
      const left = x(fromBefore),
        top = pointY(fromBefore, Math.min(5, Math.abs(g.board[latest.from])), 6)
      el.animate(
        [
          { left: left + '%', top: top + '%', scale: 1.08 },
          { left: el.style.left, top: el.style.top, scale: 1 },
        ],
        { duration: 245, easing: 'ease-out' },
      )
    }
  }
  anim = false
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
    select(+target.dataset.p)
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
  game = g
  dispatch = send
  markers = show
  selected = null
  selectedDie = null
  drag = null
  anim = moving && drop !== dragStep(g.moves.at(-1).from, g.moves.at(-1).to)
  drop = null
  if (g.options.some((m) => m.from === rel(25))) selected = rel(25)
  paint()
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
  dice.disabled = !live || g.turn !== g.me || g.won !== null || !!g.dice.length
  dice.onclick = () => send('roll')
}
