import { createServer } from 'node:http'
import { randomBytes, randomInt } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocketServer } from 'ws'
import { initial, roll, advance, turns, count } from './rules.js'
import { choose } from './bot.js'

const files = new Map(readdirSync('public').map((f) => ['/' + f, readFileSync('public/' + f)]))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
const server = createServer((req, res) => {
  const path = req.url.split('?')[0] || '/'
  if (path === '/healthz') {
    res.setHeader('content-type', 'application/json')
    return res.end(JSON.stringify({ status: 'ok', revision: process.env.REVISION }))
  }
  const key = path === '/' ? '/index.html' : path
  if (!files.has(key)) {
    res.writeHead(404)
    return res.end()
  }
  res.setHeader('content-type', types[extname(key)] || 'text/plain')
  res.setHeader('cache-control', 'no-cache')
  res.end(files.get(key))
})
const wss = new WebSocketServer({
  server,
  path: '/play',
  maxPayload: 1024,
  verifyClient: ({ origin, req }) => origin === (process.env.ORIGIN || 'http://' + req.headers.host),
})
const games = new Set(),
  sessions = new Map(),
  invites = new Map(),
  queue = new Set(),
  sockets = new Map()
const bots = new WeakSet(),
  hints = new WeakSet()
const id = () => randomBytes(24).toString('base64url')
const savefile = process.env.SAVE
let dirty = false
function save() {
  if (!savefile || !dirty) return
  writeFileSync(savefile + '.tmp', JSON.stringify([...games]))
  renameSync(savefile + '.tmp', savefile)
  dirty = false
}
function register(g) {
  games.add(g)
  for (const key of g.keys) if (key) sessions.set(key, g)
  if (g.invite) invites.set(g.invite, g)
  if (g.mode === 'queue') queue.add(g)
}
if (savefile && existsSync(savefile)) {
  for (const g of JSON.parse(readFileSync(savefile))) {
    if (Date.now() - g.time < 3600000) {
      g.away = g.keys.map(() => Date.now())
      register(g)
    }
  }
}
function remove(g) {
  games.delete(g)
  invites.delete(g.invite)
  queue.delete(g)
  for (const key of g.keys) if (sessions.get(key) === g) sessions.delete(key)
  dirty = true
}
function start(g, side) {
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
  })
}
function create(key, mode, level) {
  const g = { keys: [key], mode, level, away: [0], score: [0, 0], rev: 0, time: Date.now() }
  if (mode === 'invite') g.invite = id()
  start(g, 0)
  register(g)
  return g
}
function send(ws, data) {
  if (ws?.readyState === 1 && ws.bufferedAmount < 65536) ws.send(JSON.stringify(data))
}
function legal(g) {
  if (!g.left.length || g.won !== null) return []
  const out = new Map()
  for (const {
    path: [m],
  } of turns(g.board, g.turn, g.left)) {
    if (m) out.set(m.from + '-' + m.to + '-' + m.die, m)
  }
  return [...out.values()]
}
function publish(g) {
  g.rev++
  g.time = Date.now()
  dirty = true
  const { keys, away, moves, plan, ...state } = g
  const options = legal(g)
  keys.forEach((key, me) =>
    send(sockets.get(key), {
      ...state,
      me,
      away: away[1 - me] || 0,
      options: me === g.turn ? options : [],
      moves: moves.map((x) => x.step),
    }),
  )
  if (g.mode === 'bot' && g.turn === 1 && g.won === null && !g.error && !bots.has(g) && sockets.has(keys[0]))
    runBot(g)
}
function throwDice(g) {
  g.dice = roll(randomInt(1, 7), randomInt(1, 7))
  g.left = g.dice.slice()
}
function move(g, step) {
  g.moves.push({ step, board: g.board })
  g.board = advance(g.board, g.turn, step)
  g.left.splice(g.left.indexOf(step.die), 1)
}
function win(g, side, reason = '', points = 1) {
  g.won = side
  g.points = points
  g.score[side] += points
  g.reason = reason
}
function finish(g) {
  g.history.unshift({ side: g.turn, dice: g.dice.slice(0, 2), steps: g.moves.map((x) => x.step) })
  g.history.length = Math.min(g.history.length, 200)
  if (!count(g.board, g.turn)) win(g, g.turn, '', count(g.board, 1 - g.turn) === 15 ? 2 : 1)
  else g.turn = 1 - g.turn
  g.moves = []
  g.dice = []
  g.left = []
}
async function runBot(g) {
  bots.add(g)
  const active = () => games.has(g) && g.turn === 1 && g.won === null
  try {
    await delay(500)
    if (!active()) return
    if (!g.dice.length) throwDice(g)
    publish(g)
    const [result] = await Promise.all([
      g.plan ? { path: g.plan.slice() } : choose(g.board, 1, g.left, g.level),
      delay(830),
    ])
    g.plan = result.path.slice()
    for (const step of result.path) {
      if (!active()) return
      move(g, step)
      g.plan.shift()
      publish(g)
      await delay(480)
    }
    if (!result.path.length) await delay(600)
    if (active()) {
      delete g.plan
      finish(g)
      publish(g)
    }
  } catch (e) {
    console.error(e.message)
    if (active()) {
      g.error = true
      publish(g)
    }
  } finally {
    bots.delete(g)
  }
}
function leave(key) {
  const g = sessions.get(key)
  if (!g) return
  if (g.mode !== 'online') return remove(g)
  const side = g.keys.indexOf(key)
  if (g.won === null) win(g, 1 - side, 'left')
  g.away[side] = Date.now()
  g.keys[side] = null
  sessions.delete(key)
  if (g.keys.every((k) => !k)) remove(g)
  else publish(g)
}
function join(g, key) {
  invites.delete(g.invite)
  queue.delete(g)
  delete g.invite
  g.mode = 'online'
  g.keys.push(key)
  g.away.push(0)
  start(g, randomInt(2))
  sessions.set(key, g)
  publish(g)
}
const levelOf = (n) => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : 3)
function act(ws, msg) {
  const { type, level, invite } = msg,
    key = ws.key
  const g = sessions.get(key)
  if (type === 'join') {
    const host = invites.get(invite)
    if (!host || !sockets.has(host.keys[0]) || host === g)
      return send(ws, { notice: 'Davet geçersiz veya masa dolu.' })
    leave(key)
    return join(host, key)
  }
  if (['bot', 'lobby', 'invite', 'queue'].includes(type)) {
    leave(key)
    if (type === 'queue') {
      const other = [...queue].find((room) => sockets.has(room.keys[0]))
      if (other) return join(other, key)
    }
    return publish(create(key, type, levelOf(level)))
  }
  if (!g || msg.rev !== g.rev) return
  const side = g.keys.indexOf(key)
  if (type === 'level' && g.mode === 'bot' && g.turn === 0) g.level = levelOf(level)
  else if (type === 'retry' && g.error) g.error = false
  else if (type === 'again' && g.won !== null && g.keys.every(Boolean)) {
    if (!g.again.includes(side)) g.again.push(side)
    if (g.again.length === g.keys.length) start(g, 1 - g.won)
  } else if (g.won !== null || !['bot', 'online'].includes(g.mode) || g.turn !== side) return
  else if (type === 'roll' && !g.dice.length) throwDice(g)
  else if (type === 'move') {
    const step = legal(g).find((m) => m.from === msg.from && m.to === msg.to && m.die === msg.die)
    if (!step) return
    move(g, step)
  } else if (type === 'undo' && g.moves.length) {
    const last = g.moves.pop()
    g.board = last.board
    g.left.push(last.step.die)
  } else if (type === 'finish' && g.dice.length && !legal(g).length) finish(g)
  else if (type === 'hint' && g.mode === 'bot' && legal(g).length && !hints.has(g)) {
    hints.add(g)
    const rev = g.rev
    choose(g.board, side, g.left, g.left.length === 1 || (g.dice.length === 4 && g.moves.length) ? 3 : 5)
      .then(({ path }) => {
        if (sessions.get(key) === g && g.rev === rev) send(ws, { hint: path[0] })
      })
      .catch(() => send(ws, { notice: 'İpucu şu anda alınamıyor.' }))
      .finally(() => hints.delete(g))
    return
  } else return
  publish(g)
}
wss.on('connection', (ws) => {
  ws.alive = true
  ws.on('pong', () => (ws.alive = true))
  ws.on('error', () => ws.terminate())
  let credit = 30,
    last = Date.now()
  ws.on('message', (raw) => {
    credit = Math.min(30, credit + (Date.now() - last) / 120) - 1
    last = Date.now()
    if (credit < 0) return ws.close(1008)
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!msg || typeof msg.type !== 'string') return
    if (!ws.key) {
      if (msg.type !== 'hello') return
      const known = sessions.has(msg.key) && !sockets.has(msg.key) && !!msg.key
      const key = (ws.key = known ? msg.key : id())
      sockets.set(key, ws)
      send(ws, { key })
      const g = sessions.get(key) || create(key, msg.online ? 'lobby' : 'bot', levelOf(msg.level))
      g.away[g.keys.indexOf(key)] = 0
      publish(g)
      return
    }
    act(ws, msg)
  })
  ws.on('close', () => {
    const key = ws.key
    if (!key) return
    sockets.delete(key)
    const g = sessions.get(key)
    if (!g) return
    g.away[g.keys.indexOf(key)] = Date.now()
    publish(g)
  })
})
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive || !ws.key) ws.terminate()
    else {
      ws.alive = false
      ws.ping()
    }
  }
}, 20000)
setInterval(() => {
  for (const g of games) {
    if (g.away.every(Boolean) && Date.now() - g.time > 3600000) remove(g)
    else if (g.mode === 'online' && g.won === null && g.away.includes(0)) {
      const side = g.away.findIndex((t) => t && Date.now() - t > 60000)
      if (side !== -1) {
        win(g, 1 - side, 'timeout')
        publish(g)
      }
    }
  }
  save()
}, 2000)
process.on('SIGTERM', () => {
  save()
  process.exit()
})
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
  console.log('Ready', server.address().port),
)
