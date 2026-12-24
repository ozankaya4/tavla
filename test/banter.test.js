import assert from 'node:assert/strict'
import test from 'node:test'
import { banter } from '../public/banter.js'
import { preview } from '../public/play.js'
import { closedOut, options, roll, startHand } from '../rules.js'

function game(mode = 'bot') {
  const g = { mode, score: [0, 0], me: 0, rev: 1 }
  startHand(g, 0)
  return g
}

function position(points, dice) {
  const g = game()
  g.board = Object.assign(Array(26).fill(0), points)
  g.dice = dice
  g.left = dice.slice()
  g.options = options(g.board, g.me, g.left)
  return g
}

test('Roll lines and silent rolls are independent of dice order, seat and mode', () => {
  const titles = new Set()
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= a; b++) {
      const g = game()
      const joke = banter(g, { ...g, dice: roll(a, b) })
      if ([11, 32, 51, 62, 65].includes(10 * a + b)) assert.equal(joke, null)
      else {
        assert.ok(joke.text)
        titles.add(joke.title)
      }
      for (const me of [0, 1]) {
        const online = { ...game('online'), me, turn: 1 }
        assert.deepEqual(banter(online, { ...online, dice: roll(b, a) }), joke)
      }
    }
  assert.equal(titles.size, 16)
})

test('Signature lines survive repeats and doubles expanded to four moves', () => {
  for (const [dice, text] of [
    [[1, 2], 'ORRRRRTAM KIZINA ZAR AT DEMİŞLER 2-1 ATMIŞ'],
    [[2, 2], 'DUBAAAAĞRAAA'],
    [[6, 6], 'Düşeş nerde kaldın gebeş!'],
  ]) {
    const g = { ...game(), history: [{ side: 0, dice, steps: [] }] }
    const next = { ...g, dice: roll(...dice) }
    assert.equal(banter(g, next).text, text)
    assert.equal(banter(next, next), null)
    assert.equal(banter(null, next), null)
  }
})

test('Full home board only closes school with an opposing checker on the bar', () => {
  const g = position({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 1, 0: -1, 20: -14 }, [1])
  const msg = { type: 'move', from: 7, to: 6, die: 1 }
  const ready = preview(g, msg)
  assert.equal(banter(g, ready), null)
  assert.equal(banter(ready, preview(ready, { type: 'undo' }, g)), null)
  const next = preview(g, { ...msg, autoConfirm: true })
  assert.ok(closedOut(next.board, 1))
  assert.equal(banter(g, next).text, 'Okullar tatil!')
  assert.deepEqual(banter(ready, preview(ready, { type: 'finish' })), banter(g, next))
  assert.equal(
    banter(next, {
      ...next,
      turn: 0,
      closed: false,
      history: [{ side: 1, dice: [], steps: [] }, ...next.history],
    }),
    null,
  )
  g.board[0] = 0
  const open = preview(g, { ...msg, autoConfirm: true })
  assert.equal(open.closed, false)
  assert.equal(banter(g, open), null)
})

test('Mars depends on the win multiplier, never the cube value or a forfeit', () => {
  for (const [modern, points, expected] of [
    [false, { 20: -15 }, 'Mars'],
    [true, { 0: -1, 20: -14 }, 'Katmerli mars'],
    [true, { 20: -14 }, 'Oyun bitti'],
  ]) {
    const g = position({ 1: 1, ...points }, [1])
    g.modern = modern
    g.cube = 4
    const next = preview(g, { type: 'move', from: 1, to: 0, die: 1, autoConfirm: true })
    const joke = banter(g, next)
    assert.equal(joke.title, expected)
    if (expected !== 'Oyun bitti') assert.equal(joke.text, "Elon Musk'tan önce Mars'a gittin koçum!")
    assert.equal(banter(next, next), null)
    for (const reason of ['left', 'timeout']) assert.equal(banter(g, { ...next, reason }), null)
    assert.equal(banter(g, { ...next, reason: 'drop' }).title, 'Vido reddedildi')
  }
})

test('Bar entry hit, double hit and one closed point each trigger their own line', () => {
  const bar = position({ 25: 1, 23: -1, 6: 14 }, [2])
  assert.equal(
    banter(bar, preview(bar, { type: 'move', ...bar.options[0], autoConfirm: true })).title,
    'Kırıkla kırdı',
  )
  const two = position({ 13: 1, 7: -1, 5: -1, 6: 14 }, [6, 2])
  const path = two.options.find((m) => m.from === 13 && m.to === 5 && m.dice[0] === 6)
  assert.equal(banter(two, preview(two, { type: 'move', ...path, autoConfirm: true })).title, 'Çifte kırık')
  const stuck = position({ 25: 1, 23: -2, 6: 14 }, roll(2, 2))
  assert.match(banter(stuck, preview(stuck, { type: 'finish' })).text, /Konya/)
})

test('Special openings, repeated rolls and newly opened hands stay distinct', () => {
  const g = game('online')
  assert.match(banter({ ...g, opening: true }, { ...g, dice: [3, 6], turn: 1 }).text, /Altıya/)
  assert.match(banter({ ...g, opening: true }, { ...g, dice: [5, 1] }).text, /Ustalar/)
  assert.equal(banter(g, { ...g, dice: [5] }), null)
  const last = { ...g, history: [{ side: 0, dice: [5, 4], steps: [] }] }
  assert.match(banter(last, { ...last, dice: [4, 5] }).text, /parasını/)
  assert.equal(banter(last, { ...last, dice: [4, 5], turn: 1 }), null)
  assert.equal(banter({ ...last, won: 1 }, g), null)
  assert.equal(banter(g, { ...g, mode: 'lobby' }), null)
})

test('Opening doors are mirrored for dark checkers', () => {
  for (const side of [0, 1]) {
    const g = { ...game('online'), turn: side, me: side }
    const at = (p) => (side ? 25 - p : p)
    for (const [dice, p, pattern] of [
      [[6, 4], 2, /ZEKİ MÜREN DE BİZİ GÖRECEK Mİ/],
      [[1, 3], 5, /Tapuyu/],
    ]) {
      g.dice = dice
      g.left = dice.slice()
      g.options = options(g.board, side, g.left)
      const first = preview(g, { type: 'move', from: at(p + dice[0]), to: at(p), die: dice[0] })
      const next = preview(first, {
        type: 'move',
        from: at(p + dice[1]),
        to: at(p),
        die: dice[1],
        autoConfirm: true,
      })
      assert.match(banter(first, next).text, pattern)
    }
  }
})

test('Silent rolls retain situational lines without ever producing empty banners', () => {
  const g = game()
  for (const dice of [
    [1, 1],
    [3, 2],
    [5, 1],
    [6, 2],
    [6, 5],
  ]) {
    const last = { ...g, history: [{ side: 0, dice, steps: [] }] }
    assert.match(banter(last, { ...last, dice: roll(...dice) }).text, /parasını/)
  }
  const last = { ...g, history: [{ side: 0, dice: [2, 2], steps: [] }] }
  assert.equal(banter(last, { ...last, dice: roll(1, 1) }).text, 'Zar mı tutuyorum? Tutmadan nasıl atayım.')
  assert.match(banter({ ...g, opening: true }, { ...g, dice: [6, 5] }).text, /Altıya/)
})

test('Double sixes keep their roll line and announce the first capture once for both players', () => {
  const g = position({ 24: 1, 18: -1, 12: -1, 6: 14, 20: -13 }, roll(6, 6))
  g.mode = 'online'
  assert.equal(banter(game('online'), g).text, 'Düşeş nerde kaldın gebeş!')
  const first = preview(g, { type: 'move', from: 24, to: 18, die: 6 })
  const second = preview(first, { type: 'move', from: 18, to: 12, die: 6 })
  assert.equal(banter(g, first).text, 'Düşeş, topla kırıkları gebeş!')
  assert.deepEqual(banter({ ...g, me: 1 }, { ...first, me: 1 }), banter(g, first))
  assert.equal(banter(first, second), null)
  assert.equal(banter(first, preview(first, { type: 'undo' }, g)), null)
  const combined = preview(g, { type: 'move', ...g.options.find((m) => m.from === 24 && m.to === 6) })
  assert.equal(banter(g, combined).text, 'Düşeş, topla kırıkları gebeş!')
  const last = preview(combined, { type: 'move', from: 6, to: 0, die: 6, autoConfirm: true })
  assert.equal(banter(combined, last), null)
})

test('A double-six hit on the last step is recognized with manual and automatic confirmation', () => {
  const g = position({ 25: 1, 1: -1, 5: 14, 4: -14 }, roll(6, 6))
  const path = g.options.find((m) => m.from === 25 && m.to === 1)
  const ready = preview(g, { type: 'move', ...path })
  const done = preview(ready, { type: 'finish' })
  assert.equal(banter(g, ready).text, 'Düşeş, topla kırıkları gebeş!')
  assert.equal(banter(ready, done), null)
  assert.equal(done.turn, 1)
  const auto = preview(g, { type: 'move', ...path, autoConfirm: true })
  assert.equal(auto.turn, 1)
  assert.equal(banter(g, auto).text, 'Düşeş, topla kırıkları gebeş!')
})

test('An automatic winning double-six shortcut keeps both the capture and Mars lines', () => {
  const g = position({ 24: 1, 6: -1, 4: -14 }, roll(6, 6))
  const path = g.options.find((m) => m.from === 24 && m.to === 0)
  const win = preview(g, { type: 'move', ...path, autoConfirm: true })
  const line = banter(g, win)
  assert.equal(line.text, 'Düşeş, topla kırıkları gebeş!')
  assert.equal(line.followUp.title, 'Mars')
})
