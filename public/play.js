import { closedOut, finishTurn, options, playStep, relative, resolveMove, turns } from '../rules.js'

// Online notation uses the shared board indices, independent of the viewer.
// In solo games keep the existing notation from the moving side's perspective.
export function notation(g, path, side = g.me) {
  const point = (p) => (g.mode === 'online' ? p : relative(p, side))
  const from = path[0].from
  const stops = path.map(({ to, hit }) => {
    if (to === relative(0, side)) return 'Dışarı'
    return point(to) + (hit ? ' ✕' : '')
  })
  return [from === relative(25, side) ? 'Kırık' : point(from), ...stops].join(' → ')
}

function active(g) {
  return (
    g &&
    (g.mode === 'bot' || g.mode === 'online') &&
    g.turn === g.me &&
    g.won === null &&
    g.offer == null &&
    !g.opening &&
    !g.error
  )
}

export function mustPass(g) {
  return active(g) && !g.moves.length && (g.closed || (g.dice.length > 0 && !g.options.length))
}

export function forcedMove(g) {
  if (!active(g) || !g.options.length) return null
  const single = g.options.filter((m) => m.die)
  // Shortcuts are alternate gestures, not extra decisions. If every full turn
  // has the same result, playing the first legal step cannot lose a choice.
  if (single.length === 1) return single[0]
  const paths = turns(g.board, g.me, g.left)
  const final = paths[0].board
  return paths.every((t) => t.board.every((n, i) => n === final[i])) ? paths[0].path[0] : null
}

// Only deterministic actions are predicted. Dice, bot moves and the opponent's
// actions always come from the server.
export function preview(g, msg, previous) {
  if (!active(g)) return null
  if (msg.type === 'undo' && previous && g.moves.length) return { ...previous, rev: g.rev + 1 }
  if (msg.type !== 'move' && msg.type !== 'finish') return null
  const next = {
    ...g,
    rev: g.rev + 1,
    completedMove: undefined,
    left: g.left.slice(),
    moves: g.moves.slice(),
  }
  if (msg.type === 'move') {
    const path = resolveMove(g.options, msg)
    if (!path) return null
    const played = path.map((step) => playStep(next, step))
    next.moves.push(...played)
    next.options = options(next.board, next.turn, next.left)
    if (!msg.autoConfirm || next.options.length) return next
    next.completedMove = played
  } else if (g.options.length || (!g.dice.length && !g.closed)) return null
  next.history = g.history.slice()
  next.score = g.score.slice()
  finishTurn(next, next.moves)
  next.canDouble = false
  next.closed = closedOut(next.board, next.turn)
  return next
}

export function confirmed(prediction, update) {
  if (!prediction || update.resync) return false
  return (
    prediction.rev === update.rev &&
    prediction.turn === update.turn &&
    prediction.mode === update.mode &&
    prediction.me === update.me &&
    prediction.won === update.won &&
    prediction.away === update.away &&
    prediction.offer === update.offer &&
    prediction.level === update.level &&
    prediction.score.join() === update.score.join() &&
    prediction.closed === update.closed &&
    prediction.canDouble === update.canDouble &&
    prediction.history.length === update.history.length &&
    prediction.moves.length === update.moves.length &&
    prediction.left.join() === update.left.join() &&
    prediction.dice.join() === update.dice.join() &&
    prediction.board.every((v, i) => v === update.board[i])
  )
}

// Two gestures to the same target are interchangeable only if they hit the
// same checkers and leave exactly the same set of legal final positions.
export function distinctRoutes(g, routes) {
  if (routes.length < 2) return routes
  const seen = new Set()
  return routes.filter((route) => {
    const state = { turn: g.me, board: g.board, left: g.left.slice() }
    for (const step of route.path ?? [route]) playStep(state, step)
    const results = new Set(turns(state.board, g.me, state.left).map((t) => t.board.join()))
    const key = state.board.join() + '|' + [...results].sort().join('|')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function automaticAction(g, settings, holdForced = false) {
  if (!g || !['online', 'bot'].includes(g.mode) || g.won !== null || g.offer != null || g.error) return null
  if (!g.opening && g.turn !== g.me) return null
  // Leave time to offer the cube even when passing a completely closed board.
  if (mustPass(g)) return settings.autoConfirm ? { type: 'finish', delay: g.canDouble ? 2400 : 460 } : null
  if (!g.dice.length) return settings.autoRoll ? { type: 'roll', delay: g.canDouble ? 1500 : 180 } : null
  if (!settings.autoForced || holdForced) return null
  const step = forcedMove(g)
  return step ? { type: 'move', data: step, delay: g.moves.length ? 400 : 580 } : null
}
