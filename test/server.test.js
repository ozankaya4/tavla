import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import test from 'node:test'
import { WebSocket } from 'ws'
import { initial } from '../rules.js'

test('Invite, resume, matchmaking, server turn checks and undo', { timeout: 10000 }, async (t) => {
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SAVE: '', ORIGIN: '' },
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
