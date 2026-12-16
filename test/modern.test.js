import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { startHand, nextHand, throwDice, canDouble, answerCube, win, multiplier } from '../rules.js'
import { choose, cubeAdvice } from '../bot.js'

function match() {
  const g = { modern: true, score: [0, 0] }
  startHand(g, 0)
  return g
}
test('Modern first roll rerolls ties, assigns the higher side and keeps both dice on every hand', () => {
  const g = match()
  for (const n of [0, 1]) {
    let dice = [1, 1, 6, 6, ...(n ? [2, 5] : [5, 2])]
    assert.ok(g.opening)
    assert.equal(canDouble(g, g.turn), false)
    throwDice(g, () => dice.shift())
    assert.equal(g.turn, n)
    assert.deepEqual(g.left, n ? [2, 5] : [5, 2])
    assert.equal(g.opening, false)
    assert.equal(canDouble(g, n), false)
    win(g, 0, 'drop')
    nextHand(g)
  }
})
test('Cube offers are only possible before rolling, and ownership passes exclusively to the taker', () => {
  const g = match()
  g.history.push({})
  g.opening = false
  assert.equal(canDouble(g, 1), false)
  assert.equal(canDouble(g, 0), true)
  g.dice = [2, 4]
  assert.equal(canDouble(g, 0), false)
  g.dice = []
  g.offer = 0
  assert.equal(canDouble(g, 0), false)
  assert.equal(answerCube(g, 0, true), false)
  assert.equal(answerCube(g, 1, true), true)
  assert.equal(g.cube, 2)
  assert.equal(g.turn, 0)
  assert.equal(canDouble(g, 0), false)
  g.turn = 1
  assert.equal(canDouble(g, 1), true)
  g.offer = 1
  assert.equal(answerCube(g, 0, false), true)
  assert.equal(g.won, 1)
  assert.deepEqual(g.score, [0, 2])
  nextHand(g)
  assert.equal(g.owner, null)
  assert.equal(g.cube, 1)
})
test('A closed-out player may double. Classic games cannot use the cube', () => {
  const g = match()
  g.board[25] = 1
  g.board.fill(-2, 19, 25)
  g.opening = false
  g.history.push({})
  assert.equal(canDouble(g, 0), true)
  g.modern = false
  assert.equal(canDouble(g, 0), false)
})
test('Single, gammon and backgammon are multiplied by the cube, including checkers on the bar', () => {
  for (const side of [0, 1]) {
    const g = match()
    const b = Array(26).fill(0)
    b[19] = -14
    const position = () =>
      side
        ? b
            .slice()
            .reverse()
            .map((n) => -n)
        : b
    assert.equal(multiplier(position(), side, true), 1)
    b[7] = -1
    assert.equal(multiplier(position(), side, true), 2)
    b[7] = 0
    b[0] = -1
    assert.equal(multiplier(position(), side, true), 3)
    b[0] = 0
    b[1] = -1
    assert.equal(multiplier(position(), side, false), 2)
    g.board = position()
    g.cube = 4
    win(g, side)
    assert.equal(g.points, 12)
    assert.equal(g.matchOver, true)
    nextHand(g)
    assert.deepEqual(g.score, [0, 0])
  }
})
test('Crawford is enforced once even if both players later reach four, then resets with a new match', () => {
  const g = match()
  g.score = [1, 3]
  win(g, 1, 'drop')
  nextHand(g)
  g.opening = false
  g.history.push({})
  assert.ok(g.crawford)
  assert.equal(canDouble(g, 0), false)
  win(g, 0, 'drop')
  nextHand(g)
  g.opening = false
  g.history.push({})
  assert.ok(!g.crawford)
  assert.equal(canDouble(g, 0), true)
  g.cube = 2
  win(g, 0, 'drop')
  nextHand(g)
  assert.deepEqual(g.score, [4, 4])
  assert.equal(g.crawford, false)
  win(g, 0, 'drop')
  nextHand(g)
  assert.equal(g.crawfordPlayed, false)
})
test(
  'Engine evaluates the cube and moves in Crawford and post-Crawford play',
  { skip: !existsSync('/usr/games/gnubg') },
  async () => {
    const g = match()
    g.level = 5
    g.score = [3, 4]
    assert.deepEqual(await cubeAdvice(g), { offer: true, take: false })
    for (const crawford of [false, true]) {
      g.crawford = crawford
      const move = await choose(g.board, 0, [3, 1], 5, g)
      assert.equal(move.path.length, 2)
    }
  },
)

test('Classic rematch starts with the previous winner, no match limit or cube', () => {
  const g = { score: [3, 3], modern: false }
  startHand(g, 0)
  win(g, 1)
  assert.equal(g.matchOver, false)
  nextHand(g)
  assert.equal(g.turn, 1)
  assert.equal(g.opening, false)
  assert.equal(g.crawford, false)
})
