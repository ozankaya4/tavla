import { execFile } from 'node:child_process'
import { relative, sign, turns, count, MATCH_TO } from './rules.js'

export function position(b, side) {
  const key = Buffer.alloc(10)
  let bit = 0
  for (const player of [1 - side, side]) {
    for (let p = 1; p <= 25; p++) {
      const n = b[relative(p, player)] * sign(player)
      for (let i = 0; i < n; i++, bit++) key[bit >> 3] |= 1 << (bit % 8)
      bit++
    }
  }
  return key.toString('base64').slice(0, 14)
}

// Match GNU's abbreviated notation (including repeated moves and intermediate
// hits) to a legal resulting board, independent of die order.
export function matchMove(b, side, choices, notation) {
  const target = b.slice(),
    s = sign(side)
  for (const token of notation.trim().split(/\s+/)) {
    const times = Number(token.match(/\((\d+)\)$/)?.[1] || 1)
    const points = token.replace(/\(\d+\)$/, '').split('/')
    const point = (t) => relative(Number(t.replace('*', '').replace('bar', '25').replace('off', '0')), side)
    target[point(points[0])] -= times * s
    for (const t of points.slice(1)) {
      if (t.includes('*')) {
        target[point(t)] = 0
        target[relative(0, side)] -= s
      }
    }
    if (points.at(-1) !== 'off') target[point(points.at(-1))] += times * s
  }
  return choices.find((t) => t.board.every((v, i) => v === target[i]))
}

let pending = 0,
  tail = Promise.resolve()
function context(g, side) {
  if (!g?.modern) return 'set cube use off\nnew game'
  const commands = [`new match ${MATCH_TO}`, `set score ${g.score[1 - side]} ${g.score[side]}`]
  if (g.score.includes(MATCH_TO - 1)) commands.push('set crawford ' + (g.crawford ? 'on' : 'off'))
  if (g.cube > 1) commands.push('set cube value ' + g.cube, 'set cube owner ' + Number(g.owner === side))
  return commands.join('\n')
}

function analyze(id, dice, ply, setup) {
  if (pending >= 10) throw Error('Engine busy')
  pending++
  const task = tail
    .then(
      () =>
        new Promise((resolve, reject) => {
          const proc = execFile(
            process.env.GNUBG || '/usr/games/gnubg',
            ['-t', '-q', '-r'],
            {
              timeout: 12000,
              env: { ...process.env, HOME: '/tmp', LANG: 'C' },
            },
            (error, output) => {
              if (error) return reject(error)
              if (!dice) {
                const action = output.match(/Proper cube action: (.*)/i)?.[1]
                if (!action) return reject(Error('No cube result: ' + output.slice(-300)))
                return resolve({
                  offer: /^(optional )?(re)?double/i.test(action),
                  take: !/, pass/i.test(action),
                })
              }
              const result = output.match(/^\s*1\.\s+.*?\s+((?:[\dbar]+\/[^\n]+?))\s+(?:Eq\.|MWC)/m)
              if (!result) return reject(Error('No engine result: ' + output.slice(-450)))
              resolve(result[1])
            },
          )
          proc.stdin.on('error', () => {})
          proc.stdin.end(`set player both human
${setup}
set turn 1
set board ${id}
${dice ? 'set dice ' + dice[0] + ' ' + dice[1] : ''}
set evaluation cubedecision evaluation plies ${ply}
set evaluation cubedecision evaluation noise 0
set evaluation chequerplay evaluation plies ${ply}
set evaluation chequerplay evaluation noise 0
hint 10
quit
y
`)
        }),
    )
    .finally(() => pending--)
  tail = task.catch(() => {})
  return task
}
function strength(b, side) {
  let score = (15 - count(b, side)) * 12
  for (let p = 1; p <= 25; p++) {
    const n = b[relative(p, side)] * sign(side)
    if (n <= 0) continue
    score -= p * n
    if (p === 25) score -= 15 * n
    else if (n === 1) score -= 5
    else score += (p <= 7 ? 7 : 4) - Math.max(0, n - 3) * 2
  }
  return score
}
export async function cubeAdvice(g) {
  // When the current cube already wins the match, a further offer cannot help.
  if (g.score[g.turn] + g.cube >= MATCH_TO) return { offer: false, take: true }
  return analyze(position(g.board, g.turn), null, g.level === 5 ? 2 : 0, context(g, g.turn))
}

export async function choose(b, side, dice, level, game) {
  const choices = [...new Map(turns(b, side, dice).map((t) => [t.board.join(), t])).values()]
  const win = choices.find((t) => !count(t.board, side))
  if (win || choices.length === 1) return win || choices[0]
  if (level >= 4) {
    const notation = await analyze(position(b, side), dice, level === 5 ? 2 : 0, context(game, side))
    const move = matchMove(b, side, choices, notation)
    if (!move) throw Error('Unmatched move: ' + notation + ' ' + position(b, side) + ' ' + dice)
    return move
  }
  if (level === 1) return choices[Math.floor(Math.random() * choices.length)]
  const noise = level === 2 ? 42 : 6
  return choices
    .map((t) => ({ t, score: strength(t.board, side) - strength(t.board, 1 - side) + Math.random() * noise }))
    .sort((a, b) => b.score - a.score)[0].t
}
