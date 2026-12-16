import test from 'node:test'
import assert from 'node:assert/strict'
import { startHand, options, closedOut } from '../rules.js'
import { automaticAction, forcedMove, distinctRoutes, preview, confirmed, notation } from '../public/play.js'

function position(points, dice, side = 0) {
  const g = { mode: 'online', me: side, score: [0, 0], rev: 10, canDouble: false }
  startHand(g, side)
  const board = Object.assign(Array(26).fill(0), points)
  g.board = side ? board.reverse().map((n) => -n) : board
  g.closed = closedOut(g.board, side)
  g.dice = dice
  g.left = dice.slice()
  g.options = options(g.board, side, g.left)
  return g
}
const move = (g, step, autoConfirm = false) => preview(g, { type: 'move', ...step, autoConfirm })

test('6-4 bearing off from 4 and 3 never asks for an equivalent die on either side', () => {
  for (const side of [0, 1]) {
    for (const dice of [
      [6, 4],
      [4, 6],
    ]) {
      const g = position({ 4: 1, 3: 1, 20: -15 }, dice, side)
      const routes = g.options.filter((m) => m.from === (side ? 21 : 4) && m.to === (side ? 25 : 0))
      assert.equal(routes.length, 2)
      assert.equal(distinctRoutes(g, routes).length, 1)
      assert.equal(automaticAction(g, {}), null)
      const first = automaticAction(g, { autoForced: true })
      const next = move(g, first.data)
      const step = forcedMove(next)
      const ready = move(next, step)
      assert.equal(ready.won, null)
      assert.equal(automaticAction(ready, { autoForced: true }), null)
      assert.equal(move(next, step, true).won, side)
      assert.equal(preview(ready, { type: 'finish' }).won, side)
    }
  }
})

test('Keep the choice when the remaining die can change the final position', () => {
  const g = position({ 6: 1, 2: 1, 20: -15 }, [6, 4])
  const routes = g.options.filter((m) => m.from === 6 && m.to === 0)
  assert.equal(distinctRoutes(g, routes).length, 2)
  assert.equal(forcedMove(g), null)
})

test('Different intermediate captures are different choices, even on the same target', () => {
  const g = position({ 13: 1, 6: 14, 7: -1, 5: -1, 22: -13 }, [6, 2])
  const routes = g.options.filter((m) => m.from === 13 && m.to === 5)
  assert.equal(distinctRoutes(g, routes).length, 2)
  assert.deepEqual(routes.map((m) => move(g, m).board[0]).sort(), [-1, -2])
  assert.equal(forcedMove(g), null)
})

test('Auto play enters from the bar, stops at a choice, and respects undo', () => {
  const g = position({ 25: 1, 8: 14, 19: -2, 18: -13 }, [6, 3])
  const settings = { autoForced: true }
  assert.equal(automaticAction(g, settings, true), null)
  const first = automaticAction(g, settings)
  assert.deepEqual(first.data, { from: 25, to: 22, die: 3 })
  const next = move(g, first.data)
  assert.equal(next.options.length, 2)
  assert.equal(automaticAction(next, settings), null)
  const back = preview(next, { type: 'undo' }, g)
  assert.deepEqual(back, { ...g, rev: g.rev + 2 })
})

test('Pass depends only on auto-confirm, both after rolling and on a closed board', () => {
  for (const g of [
    position({ 25: 1, 6: 14, 19: -2, 22: -13 }, [6, 3]),
    position({ 25: 1, 6: 14, 19: -2, 20: -2, 21: -2, 22: -2, 23: -2, 24: -5 }, []),
  ]) {
    assert.equal(automaticAction(g, { autoRoll: true, autoForced: true }), null)
    const pass = automaticAction(g, { autoConfirm: true })
    assert.deepEqual(pass, { type: 'finish', delay: 460 })
    if (g.closed) assert.equal(automaticAction({ ...g, canDouble: true }, { autoConfirm: true }).delay, 2400)
    const next = preview(g, pass)
    assert.equal(next.turn, 1)
    assert.deepEqual(next.history[0].steps, [])
    assert.equal(automaticAction(next, { autoRoll: true }), null)
  }
})

test('Auto-roll waits for the player’s turn and leaves time to offer the cube', () => {
  const g = position({ 4: 1, 3: 1, 20: -15 }, [])
  const settings = { autoRoll: true }
  assert.equal(automaticAction(g, {}), null)
  assert.deepEqual(automaticAction(g, settings), { type: 'roll', delay: 180 })
  assert.deepEqual(automaticAction({ ...g, canDouble: true }, settings), { type: 'roll', delay: 1500 })
  for (const change of [
    { mode: 'lobby' },
    { turn: 1 },
    { offer: 1 },
    { offer: 0 },
    { won: 0 },
    { error: true },
    { dice: [2, 1] },
  ])
    assert.equal(automaticAction({ ...g, ...change }, settings), null)
  assert.equal(automaticAction({ ...g, opening: true, turn: 1 }, settings).type, 'roll')
})

test('A combined hit is predicted without changing the original board and can be undone atomically', () => {
  const g = position({ 13: 1, 6: 14, 7: -1, 11: -2, 5: -1, 22: -11 }, [6, 2])
  const next = move(
    g,
    g.options.find((m) => m.from === 13 && m.to === 5),
  )
  assert.ok(next.moves.every((s) => s.hit))
  assert.equal(next.board[0], -2)
  assert.equal(g.board[0], 0)
  assert.deepEqual(g.left, [6, 2])
  assert.deepEqual(preview(next, { type: 'undo' }, g).board, g.board)
  assert.ok(confirmed(next, structuredClone(next)))
  assert.ok(!confirmed(next, { ...next, resync: true }))
  assert.ok(!confirmed(next, { ...next, board: g.board }))
  assert.equal(move(g, { from: 13, to: 11, die: 2 }), null)
})

test('Online moves, entries and bear-offs use the same numbers for both viewers', () => {
  for (const me of [0, 1]) {
    const g = { mode: 'online', me }
    assert.equal(notation(g, [{ from: 13, to: 8 }], 0), '13 → 8')
    assert.equal(notation(g, [{ from: 12, to: 17, hit: true }], 1), '12 → 17 ✕')
    assert.equal(notation(g, [{ from: 25, to: 22 }], 0), 'Kırık → 22')
    assert.equal(notation(g, [{ from: 0, to: 3 }], 1), 'Kırık → 3')
    assert.equal(notation(g, [{ from: 6, to: 0 }], 0), '6 → Dışarı')
    assert.equal(notation(g, [{ from: 19, to: 25 }], 1), '19 → Dışarı')
  }
})

test('Dark route choices show shared intermediate points and keep the solo convention for Atlas', () => {
  const path = [
    { from: 12, to: 17, hit: true },
    { from: 17, to: 20 },
  ]
  assert.equal(notation({ mode: 'online', me: 1 }, path), '12 → 17 ✕ → 20')
  assert.equal(notation({ mode: 'bot', me: 0 }, path, 1), '13 → 8 ✕ → 5')
})
