import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, options, turns, advance, resolveMove, roll, closedOut, count } from '../rules.js'

const board = (state) => Object.assign(Array(26).fill(0), state)
const mirror = (b) =>
  b
    .slice()
    .reverse()
    .map((n) => (n ? -n : 0))
const find = (b, d, from, to) => options(b, 0, d).filter((m) => m.from === from && m.to === to)
const play = (b, path) => path.reduce((state, step) => advance(state, 0, step), b)
test('A single die is indivisible and may only move forward', () => {
  const b = board({ 13: 1, 10: -2, 9: -1, 7: 14 })
  assert.deepEqual(
    options(b, 0, [3]).map((m) => [m.from, m.to]),
    [[7, 4]],
  )
  assert.equal(find(b, [4], 13, 9).length, 1)
  assert.equal(find(b, [6], 13, 7).length, 1)
  assert.equal(play(b, find(b, [6], 13, 7))[7], 15)
})
test('5-4 cannot cross two blocked intermediates, but 6-3 can reach the same point', () => {
  const b = board({ 24: 1, 13: 6, 8: 3, 6: 5, 19: -3, 20: -2, 22: -2, 17: -1, 12: -5, 1: -2 })
  assert.equal(find(b, [5, 4], 24, 15).length, 0)
  const route = find(b, [6, 3], 24, 15)[0]
  assert.deepEqual(
    route.path.map((s) => s.to),
    [18, 15],
  )
  assert.equal(resolveMove(options(b, 0, [5, 4]), { from: 24, to: 15, dice: [5, 4] }), undefined)
  b[21] = -2
  assert.deepEqual(
    find(b, [3, 6], 24, 15)[0].path.map((s) => s.to),
    [18, 15],
  )
  b[15] = -2
  assert.equal(find(b, [3, 6], 24, 15).length, 0)
})
test('Same target with alternate hits preserves the choice, even when the destination is a hit', () => {
  const b = board({ 13: 1, 11: -1, 7: -1, 5: -1 })
  const routes = find(b, [6, 2], 13, 5)
  assert.equal(routes.length, 2)
  for (const m of routes) {
    const result = play(b, resolveMove(routes, { ...m, path: [{ from: 13, to: 5, die: 8 }] }))
    assert.equal(result[0], -2)
    assert.equal(result[5], 1)
    assert.equal(result[m.path[0].to], 0)
    assert.equal(result[7] + result[11], -1)
  }
  b[11] = 0
  assert.equal(find(b, [6, 2], 13, 5).length, 2)
  b[7] = 0
  assert.equal(find(b, [6, 2], 13, 5).length, 1)
})
test('Double shortcuts stop at a closed point and allow up to four consecutive steps', () => {
  const b = board({ 24: 1, 15: -1 })
  assert.deepEqual(
    options(b, 0, roll(3, 3)).map((m) => m.to),
    [21, 18, 15, 12],
  )
  assert.equal(play(b, find(b, roll(3, 3), 24, 12)[0].path)[0], -1)
  b[15] = -2
  assert.deepEqual(
    options(b, 0, roll(3, 3)).map((m) => m.to),
    [21, 18],
  )
  assert.equal(turns(b, 0, roll(3, 3))[0].path.length, 2)
})
test('No 6-6 move and 6-4 forced to slide 13/9/3 instead of playing 5/1', () => {
  const stuck = board({ 24: 1, 13: 3, 8: 3, 6: 4, 5: 2, 4: 2, 19: -3, 18: -2, 17: -3, 12: -3, 7: -2, 2: -2 })
  assert.deepEqual(options(stuck, 0, roll(6, 6)), [])
  const forced = board({
    13: 2,
    6: 3,
    5: 3,
    4: 2,
    3: 2,
    2: 2,
    1: 1,
    7: -2,
    12: -2,
    18: -2,
    19: -3,
    20: -2,
    21: -2,
    23: -2,
  })
  assert.deepEqual(
    turns(forced, 0, [6, 4]).map((t) => t.path.map((m) => m.to)),
    [[9, 3]],
  )
})
test('4-3 cannot start with 6/3 when the remaining 4 would be blocked', () => {
  const b = board({ 6: 1, 5: 2, 3: 2, 2: 5, 1: -3, 19: -3, 20: -3, 21: -2, 22: -2, 24: -2 })
  assert.equal(find(b, [4, 3], 6, 3).length, 0)
  assert.equal(find(b, [4, 3], 6, 2).length, 1)
})
test('Only the higher die is legal for 6-5 in a blocked race, or the smaller one when forced', () => {
  const b = board({ 9: 1, 7: 3, 6: 5, 5: 3, 4: 3, 1: -2, 2: -2 })
  assert.deepEqual(options(b, 0, [5, 6]), [{ from: 9, to: 3, die: 6 }])
  b[3] = -2
  assert.deepEqual(options(b, 0, [5, 6]), [{ from: 9, to: 4, die: 5 }])
})
test('Bar priority applies to every checker. A shortcut may hit on entry, but never skip entry', () => {
  const b = board({ 25: 2, 6: 5, 22: -2, 24: -1 })
  assert.deepEqual(options(b, 0, [3, 1]), [{ from: 25, to: 24, die: 1 }])
  b[25] = 1
  const m = find(b, [3, 1], 25, 21)[0]
  assert.equal(play(b, m.path)[0], -1)
  b[24] = -2
  assert.deepEqual(options(b, 0, [3, 1]), [])
  assert.equal(closedOut(b, 0), false)
  for (let i = 19; i <= 24; i++) b[i] = -2
  assert.equal(closedOut(b, 0), true)
  assert.equal(closedOut(mirror(b), 1), true)
  b[25] = 0
  assert.equal(closedOut(b, 0), false)
})
test('Bearing off is blocked outside home, resumes after return, and permits exact and oversized dice', () => {
  const b = board({ 7: 1, 5: 1, 4: 1, 3: 1 })
  assert.equal(find(b, [6], 5, 0).length, 0)
  assert.equal(find(b, [6, 1], 7, 0).length, 1)
  b[7] = 0
  b[25] = 1
  assert.equal(find(b, [4], 4, 0).length, 0)
  b[25] = 0
  assert.equal(find(b, [6], 4, 0).length, 0)
  assert.equal(find(b, [6], 5, 0).length, 1)
  assert.equal(find(b, [3], 3, 0).length, 1)
  assert.equal(find(b, [3], 5, 2).length, 1)
  assert.equal(find(b, [6, 3], 5, 0).length, 1)
  assert.deepEqual(options(board({ 2: 1 }), 0, [2, 6]), [{ from: 2, to: 0, die: 6 }])
})
test('All exposed shortcuts replay legal whole-turn prefixes in both directions', () => {
  let combinations = 0
  for (const b of [
    initial(),
    board({ 25: 1, 22: -1, 19: -2, 8: 2, 3: 2 }),
    board({ 6: 3, 5: 2, 4: 1, 1: -1, 2: -2 }),
  ]) {
    for (let a = 1; a <= 6; a++)
      for (let d = a; d <= 6; d++) {
        const dice = roll(a, d)
        const choices = options(b, 0, dice)
        const mirrored = options(mirror(b), 1, dice)
        const paths = turns(b, 0, dice).map((t) => t.path)
        combinations++
        assert.equal(mirrored.length, choices.length)
        for (const path of paths)
          if (path.length)
            assert.ok(
              choices.some((m) => m.from === path[0].from && m.to === path[0].to && m.die === path[0].die),
            )
        for (const m of choices) {
          const steps = resolveMove(choices, m)
          const reverse = resolveMove(mirrored, { ...m, from: 25 - m.from, to: 25 - m.to })
          assert.ok(
            paths.some((path) =>
              steps.every((s, i) => s.from === path[i].from && s.to === path[i].to && s.die === path[i].die),
            ),
          )
          const result = play(b, steps)
          assert.deepEqual(
            mirror(result),
            reverse.reduce((state, s) => advance(state, 1, s), mirror(b)),
          )
          assert.equal(count(result, 1), count(b, 1))
        }
      }
  }
  assert.equal(combinations, 3 * 21)
})
