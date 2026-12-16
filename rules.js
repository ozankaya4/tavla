// Points are 1..24 from the first player's perspective. Positive checkers
// move towards 1. Indices 25 and 0 are the two halves of the bar.
export const sign = (side) => (side ? -1 : 1)
export const relative = (p, side) => (side ? 25 - p : p)
export function initial() {
  const b = Array(26).fill(0)
  for (const [p, n] of [
    [6, 5],
    [8, 3],
    [13, 5],
    [24, 2],
  ]) {
    b[p] = n
    b[25 - p] = -n
  }
  return b
}
export function count(b, side) {
  return b.reduce((n, c) => n + Math.max(0, c * sign(side)), 0)
}
export function advance(b, side, { from, to }) {
  const next = b.slice(),
    s = sign(side)
  next[from] -= s
  if (to !== relative(0, side)) {
    if (next[to] === -s) {
      next[to] = 0
      next[relative(0, side)] -= s
    }
    next[to] += s
  }
  return next
}
function* steps(b, side, die) {
  const at = (p) => relative(p, side),
    s = sign(side)
  let far = 25
  while (far > 0 && b[at(far)] * s <= 0) far--
  for (let p = far; p > 0; p--) {
    if (b[at(p)] * s <= 0) continue
    const dest = p - die
    if (dest > 0 ? b[at(dest)] * s >= -1 : far <= 6 && (dest === 0 || p === far))
      yield { from: at(p), to: at(Math.max(dest, 0)), die }
    if (far === 25) break
  }
}
// Generate whole turns to enforce both mandatory dice and the higher die.
export function turns(b, side, dice) {
  const paths = []
  let longest = 0
  function visit(board, left, path) {
    let moved = false
    for (const die of new Set(left)) {
      const rest = left.slice()
      rest.splice(rest.indexOf(die), 1)
      for (const step of steps(board, side, die)) {
        moved = true
        visit(advance(board, side, step), rest, [...path, step])
      }
    }
    if (!moved && path.length >= longest) {
      if (path.length > longest) paths.length = 0
      longest = path.length
      paths.push({ board, path })
    }
  }
  visit(b, dice, [])
  if (longest === 1 && paths.some((t) => t.path[0].die === Math.max(...dice)))
    return paths.filter((t) => t.path[0].die === Math.max(...dice))
  return paths
}
export function roll(a, b) {
  return a === b ? [a, a, a, a] : [a, b]
}

// Only offer prefixes of compulsory full turns. A shortcut follows one checker,
// including its intermediate landings. Different hits are distinct choices.
export function options(board, side, dice) {
  if (!dice.length) return []
  const seen = new Map()
  for (const { path } of turns(board, side, dice)) {
    const hits = []
    for (let i = 0; i < path.length; i++) {
      const { to } = path[i]
      if (i && path[i - 1].to !== path[i].from) break
      if (to !== relative(0, side) && board[to] === -sign(side)) hits.push(to)
      const from = path[0].from
      const used = path.slice(0, i + 1).map((step) => step.die)
      const key = [from, to, used.slice().sort().join(','), hits.join(',')].join(':')
      if (!seen.has(key)) seen.set(key, i ? { from, to, dice: used, path: path.slice(0, i + 1) } : path[0])
    }
  }
  return [...seen.values()]
}

// Never trust a client-supplied path, even for a direct drag to a distant point.
export function resolveMove(choices, msg) {
  const option = choices.find(
    (m) =>
      m.from === msg.from &&
      m.to === msg.to &&
      (m.path
        ? Array.isArray(msg.dice) &&
          m.dice.length === msg.dice.length &&
          m.dice.every((v, i) => v === msg.dice[i])
        : m.die === msg.die && !msg.dice),
  )
  return option && (option.path ?? [option])
}

export const MATCH_TO = 5

export function startHand(g, side) {
  const crawford = g.modern && !g.crawfordPlayed && g.score.includes(MATCH_TO - 1)
  if (crawford) g.crawfordPlayed = true
  Object.assign(g, {
    board: initial(),
    dice: [],
    left: [],
    moves: [],
    history: [],
    turn: side,
    won: null,
    reason: '',
    again: [],
    error: false,
    points: 0,
    opening: !!g.modern,
    cube: 1,
    owner: null,
    offer: null,
    crawford: !!crawford,
    matchOver: false,
  })
}

export function nextHand(g) {
  if (g.matchOver) {
    g.score = [0, 0]
    g.crawfordPlayed = false
  }
  startHand(g, g.modern ? 0 : g.won)
}

export function throwDice(g, die) {
  let a = die(),
    b = die()
  if (g.opening) {
    while (a === b) {
      a = die()
      b = die()
    }
    g.turn = a > b ? 0 : 1
    g.opening = false
  }
  g.dice = roll(a, b)
  g.left = g.dice.slice()
}

export function closedOut(board, side) {
  const at = (p) => board[relative(p, side)] * sign(side)
  if (at(25) <= 0) return false
  for (let p = 19; p <= 24; p++) if (at(p) > -2) return false
  return true
}

export function canDouble(g, side) {
  return (
    !!g.modern &&
    g.won === null &&
    g.turn === side &&
    !g.opening &&
    !!g.history.length &&
    !g.crawford &&
    !g.dice.length &&
    g.offer === null &&
    (g.owner === null || g.owner === side)
  )
}

export function multiplier(board, winner, modern) {
  if (count(board, 1 - winner) < 15) return 1
  // The losing bar shares the off-board index of the winner.
  if (modern) for (let p = 0; p <= 6; p++) if (board[relative(p, winner)] * sign(winner) < 0) return 3
  return 2
}

export function win(g, side, reason = '') {
  g.offer = null
  g.won = side
  g.points = (g.cube || 1) * (reason ? 1 : multiplier(g.board, side, g.modern))
  g.score[side] += g.points
  g.reason = reason
  g.matchOver = !!g.modern && g.score[side] >= MATCH_TO
}

export function answerCube(g, side, take) {
  if (g.won !== null || g.offer !== 1 - side) return false
  if (!take) win(g, g.offer, 'drop')
  else {
    g.cube *= 2
    g.owner = side
    g.offer = null
  }
  return true
}

// Shared by the authoritative game and the immediate local board preview.
export function playStep(g, step) {
  const hit = step.to !== relative(0, g.turn) && g.board[step.to] === -sign(g.turn)
  g.board = advance(g.board, g.turn, step)
  g.left.splice(g.left.indexOf(step.die), 1)
  return hit ? { ...step, hit } : step
}

export function finishTurn(g, steps) {
  g.history.unshift({ side: g.turn, dice: g.dice.slice(0, 2), steps })
  g.history.length = Math.min(g.history.length, 200)
  if (!count(g.board, g.turn)) win(g, g.turn)
  else g.turn = 1 - g.turn
  g.moves = []
  g.dice = []
  g.left = []
}
