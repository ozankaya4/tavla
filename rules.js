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
