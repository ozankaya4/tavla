import { preview, confirmed } from '../public/play.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import test from 'node:test'
import { WebSocket } from 'ws'
import { initial, startHand } from '../rules.js'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

async function launch(t, saved = []) {
  let save = ''
  if (saved.length) {
    const dir = mkdtempSync(join(tmpdir(), 'tavla-'))
    save = join(dir, 'games.json')
    writeFileSync(save, JSON.stringify(saved))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
  }
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SAVE: save, ORIGIN: '' },
  })
  t.after(() => child.kill())
  const port = Number((await once(child.stdout, 'data'))[0].toString().split(' ')[1])
  const host = '127.0.0.1:' + port
  async function client(key) {
    const ws = new WebSocket('ws://' + host + '/play', { origin: 'http://' + host })
    t.after(() => ws.terminate())
    const messages = [],
      waiters = []
    ws.on('message', (raw) => {
      const data = JSON.parse(raw)
      if (waiters.length) waiters.shift()(data)
      else messages.push(data)
    })
    const next = () =>
      messages.length ? Promise.resolve(messages.shift()) : new Promise((resolve) => waiters.push(resolve))
    const send = (type, data) => ws.send(JSON.stringify({ type, ...data }))
    await once(ws, 'open')
    send('hello', { key })
    return { ws, send, next, key: (await next()).key, g: await next() }
  }
  return client
}

test('Invite, resume, matchmaking, server turn checks and undo', { timeout: 10000 }, async (t) => {
  const client = await launch(t)
  const a = await client(),
    b = await client()
  a.send('invite')
  const { invite } = await a.next()
  assert.ok(invite)
  b.send('join', { invite })
  let g = await a.next()
  assert.equal(g.mode, 'online')
  assert.equal((await b.next()).me, 1)
  const [p, q] = g.turn ? [b, a] : [a, b]
  q.send('roll', { rev: g.rev })
  p.send('move', { rev: g.rev, from: 5, to: 3, die: 2 })
  p.send('roll', { rev: g.rev })
  g = await p.next()
  assert.deepEqual(g.board, initial())
  assert.ok(g.options.length)
  assert.deepEqual((await q.next()).options, [])
  p.send('move', { rev: g.rev, ...g.options[0] })
  g = await p.next()
  assert.deepEqual((await q.next()).board, g.board)
  p.send('undo', { rev: g.rev })
  assert.deepEqual((await p.next()).board, initial())
  await q.next()
  q.ws.close()
  assert.ok((await p.next()).away)
  const resumed = await client(q.key)
  assert.equal(resumed.g.mode, 'online')
  assert.equal((await p.next()).away, 0)
  resumed.send('queue')
  assert.equal((await resumed.next()).mode, 'queue')
  assert.equal((await p.next()).reason, 'left')
  p.send('queue')
  assert.equal((await p.next()).mode, 'online')
  assert.equal((await resumed.next()).mode, 'online')
})

test(
  'Online modern game validates combined moves, undo, offer, take and redouble at the server',
  { timeout: 10000 },
  async (t) => {
    const client = await launch(t)
    const a = await client(),
      b = await client()
    a.send('invite', { modern: true })
    b.send('join', { invite: (await a.next()).invite })
    let states = await Promise.all([a.next(), b.next()])
    assert.ok(states.every((s) => s.opening && s.modern))
    async function action(actor, type, extra = {}) {
      actor.send(type, { rev: states[0].rev, ...extra })
      states = await Promise.all([a.next(), b.next()])
      assert.deepEqual(states[0].board, states[1].board)
      return states[states[0].turn]
    }
    let current = await action(b, 'roll')
    assert.equal(current.me, Number(current.dice[1] > current.dice[0]))
    assert.notEqual(current.dice[0], current.dice[1])
    const [player, other] = current.me ? [b, a] : [a, b]
    const shortcut = current.options.find((m) => m.path)
    assert.ok(shortcut)
    const opening = current.dice
    player.send('move', { ...shortcut, dice: [8, 9], rev: current.rev })
    player.send('finish', { rev: current.rev })
    current = await action(player, 'move', { ...shortcut, path: [{ from: 13, to: 0, die: 9 }] })
    assert.deepEqual(current.left, [])
    assert.equal(current.moves.length, 2)
    current = await action(player, 'undo')
    assert.deepEqual(current.board, initial())
    assert.deepEqual(current.left, opening)
    await action(player, 'move', shortcut)
    current = await action(player, 'finish')
    assert.equal(current.history[0].steps.length, 2)
    assert.equal(current.canDouble, true)
    current = await action(other, 'double')
    other.send('roll', { rev: current.rev })
    other.send('take', { rev: current.rev })
    current = await action(player, 'take')
    assert.equal(current.cube, 2)
    assert.equal(current.owner, 1 - current.turn)
    assert.equal(current.canDouble, false)
    current = await action(other, 'roll')
    while (current.options.length) current = await action(other, 'move', current.options[0])
    current = await action(other, 'finish')
    assert.equal(current.canDouble, true)
    await action(player, 'double')
    current = await action(other, 'drop')
    assert.equal(current.won, current.me)
    assert.equal(current.score[current.me], 2)
    // Both clients may have clicked before either saw the other player's vote.
    const resultRevision = current.rev
    await action(player, 'again')
    current = await action(other, 'again', { rev: resultRevision })
    assert.ok(current.opening)
    assert.equal(current.cube, 1)
  },
)

test('Matchmaking keeps classic and modern tables separate', { timeout: 10000 }, async (t) => {
  const client = await launch(t)
  const a = await client(),
    b = await client(),
    c = await client()
  a.send('queue')
  assert.equal((await a.next()).mode, 'queue')
  b.send('queue', { modern: true })
  assert.equal((await b.next()).mode, 'queue')
  c.send('queue', { modern: true })
  assert.equal((await c.next()).mode, 'online')
  assert.ok((await b.next()).modern)
})

test(
  'Auto-confirm waits for the final legal move and does not change the opponent’s preference',
  { timeout: 10000 },
  async (t) => {
    const client = await launch(t)
    const a = await client(),
      b = await client()
    a.send('invite', { modern: true })
    b.send('join', { invite: (await a.next()).invite })
    const start = await a.next()
    await b.next()
    a.send('roll', { rev: start.rev })
    const states = await Promise.all([a.next(), b.next()])
    const current = states[states[0].turn]
    const [p, q] = current.me ? [b, a] : [a, b]
    p.send('move', { rev: current.rev, autoConfirm: true, ...current.options.find((m) => m.die) })
    const halfway = await p.next()
    await q.next()
    assert.equal(halfway.turn, current.turn)
    assert.equal(halfway.left.length, 1)
    p.send('move', { rev: halfway.rev, autoConfirm: true, ...halfway.options[0] })
    const finished = await p.next()
    assert.equal(finished.turn, 1 - current.turn)
    assert.equal(finished.history[0].steps.length, 2)
    assert.deepEqual(finished.completedMove, [finished.history[0].steps[1]])
    assert.deepEqual((await q.next()).completedMove, finished.completedMove)
    q.send('roll', { rev: finished.rev })
    let manual = await q.next()
    while (manual.options.length) {
      q.send('move', { rev: manual.rev, ...manual.options[0] })
      manual = await q.next()
    }
    assert.equal(manual.turn, manual.me)
    assert.equal(manual.history.length, 1)
    assert.ok(manual.moves.length)
  },
)
test(
  'Auto-confirm handles blocked remainders, combined hits and winning moves',
  { timeout: 10000 },
  async (t) => {
    const cases = [
      ['blocked', { 9: 1, 7: 3, 6: 5, 5: 3, 4: 3, 1: -2, 2: -2 }, [5, 6], 9, 3],
      ['hits', { 13: 1, 6: 14, 7: -1, 5: -1, 22: -13 }, [6, 2], 13, 5],
      ['win', { 2: 1, 23: -15 }, [2, 6], 2, 0],
    ]
    const games = cases.map(([key, points, dice]) => {
      const g = { keys: [key], mode: 'bot', time: Date.now(), rev: 0, score: [0, 0], away: [0], level: 1 }
      startHand(g, 0)
      g.board = Object.assign(Array(26).fill(0), points)
      g.dice = g.left = dice
      return g
    })
    const client = await launch(t, games)
    for (const [key, , , from, to] of cases) {
      const player = await client(key)
      const m = player.g.options.find((m) => m.from === from && m.to === to)
      player.send('move', { rev: player.g.rev, ...m, autoConfirm: true })
      const g = await player.next()
      assert.equal(g.history.length, 1)
      assert.equal(g.moves.length, 0)
      if (key === 'win') assert.equal(g.won, 0)
      else assert.equal(g.turn, 1)
      if (key === 'hits') {
        assert.deepEqual(
          g.completedMove.map((s) => s.hit),
          [true, true],
        )
        assert.equal(g.board[0], -2)
      }
    }
  },
)

test(
  'Consecutive predicted moves and undo match the server before the first reply',
  { timeout: 5000 },
  async (t) => {
    const client = await launch(t)
    const a = await client()
    a.send('roll', { rev: a.g.rev })
    const start = await a.next()
    function submit(g, type, data = {}, previous) {
      const msg = { type, ...data, rev: g.rev, preview: true }
      const result = preview(g, msg, previous)
      assert.ok(result)
      a.send(type, msg)
      return result
    }
    const one = submit(start, 'move', start.options[0])
    const two = submit(one, 'move', one.options[0])
    const back = submit(two, 'undo', {}, one)
    for (const expected of [one, two, back]) {
      const state = await a.next()
      assert.ok(confirmed(expected, state))
      assert.deepEqual(state.options, expected.options)
    }
    // A stale gesture cannot change the position. The server sends a fresh snapshot.
    a.send('move', { ...start.options[0], rev: start.rev, preview: true })
    const corrected = await a.next()
    assert.equal(corrected.resync, true)
    assert.equal(corrected.rev, back.rev)
    assert.deepEqual(corrected.board, back.board)
    let g = corrected
    while (g.options.length) {
      const expected = submit(g, 'move', { ...g.options[0], autoConfirm: true })
      g = await a.next()
      assert.ok(confirmed(expected, g))
    }
    assert.equal(g.turn, 1)
    assert.ok(g.completedMove.length)
  },
)
