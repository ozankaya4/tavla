import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { initial, turns, advance, count, roll } from '../rules.js'
import { position, matchMove, choose } from '../bot.js'

const board = (state) => Object.assign(Array(26).fill(0), state)
test('Opening board and GNU position format', () => {
  for (const s of [0, 1]) {
    assert.equal(position(initial(), s), '4HPwATDgc/ABMA')
    assert.equal(count(initial(), s), 15)
  }
})
test('Must enter from bar, hit blots and respect closed points', () => {
  const b = board({ 25: 1, 24: -2, 22: -1, 12: 3 })
  const results = turns(b, 0, [1, 3])
  assert.ok(results.length)
  for (const t of results) {
    assert.deepEqual(t.path[0], { from: 25, to: 22, die: 3 })
    assert.equal(t.board[0], -1)
  }
  b[22] = -2
  assert.deepEqual(turns(b, 0, [1, 3])[0].path, [])
})
test('Higher die when only one can be played', () => {
  const choices = turns(board({ 8: 1, 1: -2 }), 0, [2, 5])
  assert.deepEqual(
    choices.map((t) => t.path),
    [[{ from: 8, to: 3, die: 5 }]],
  )
})
test('Both dice mandatory even when one order blocks the other', () => {
  const choices = turns(board({ 7: 1, 6: -2 }), 0, [1, 3])
  assert.deepEqual(
    choices[0].path.map((m) => m.die),
    [3, 1],
  )
  assert.equal(choices.length, 1)
})
test('Overshoot only from furthest point, mirrored bearing off, doubles', () => {
  assert.deepEqual(turns(board({ 3: 2, 5: 1 }), 0, [6])[0].path, [{ from: 5, to: 0, die: 6 }])
  const t = turns(board({ 24: -4, 25: 1 }), 1, roll(1, 1))[0]
  assert.equal(t.path.length, 4)
  assert.equal(t.board[25], 1)
  assert.equal(count(t.board, 1), 0)
})
test('Move notation tracks repeated moves and intermediate hits', () => {
  const b = board({ 8: 2, 5: -1 })
  const t = matchMove(b, 0, turns(b, 0, roll(3, 3)), '8/5*/2 8/2')
  assert.equal(t.board[2], 2)
  assert.equal(t.board[0], -1)
})
test('All rolls mirror legally, count checkers and replay consistently', () => {
  for (let a = 1; a <= 6; a++)
    for (let d = a; d <= 6; d++) {
      const dice = roll(a, d)
      const options = turns(initial(), 0, dice)
      assert.equal(turns(initial(), 1, dice).length, options.length)
      for (const t of options) {
        assert.equal(t.path.length, dice.length)
        assert.deepEqual(
          t.path.reduce((b, m) => advance(b, 0, m), initial()),
          t.board,
        )
        assert.equal(count(t.board, 0), 15)
        assert.equal(count(t.board, 1), 15)
      }
    }
})
test(
  'Engine plays a standard 3-1 opening on both sides',
  { skip: !existsSync('/usr/games/gnubg') },
  async () => {
    for (const side of [0, 1]) {
      const t = await choose(initial(), side, [3, 1], 5)
      assert.equal(t.board[side ? 20 : 5], side ? -2 : 2)
    }
  },
)
