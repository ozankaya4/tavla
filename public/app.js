import { renderBoard, hint } from './board.js'
import { banter } from './banter.js'
import { preview, confirmed, automaticAction, distinctRoutes, mustPass, notation } from './play.js'
const $ = (s) => document.querySelector(s)
const icon = (name) => '<svg aria-hidden="true"><use href="/icons.svg#' + name + '"/></svg>'
document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))
const levels = ['Başlangıç', 'Kolay', 'Orta', 'Zor', 'Usta']
const settings = {
  modern: false,
  autoConfirm: false,
  autoForced: false,
  autoRoll: false,
  sound: true,
  jokes: true,
  numbers: true,
  markers: true,
  level: 3,
  ...JSON.parse(localStorage.tavlaPrefs || '{}'),
}
let g,
  ws,
  toastTimer,
  context,
  invite = location.hash.slice(1),
  busy = false,
  queuedMode
function prefs() {
  localStorage.tavlaPrefs = JSON.stringify(settings)
  $('#board').classList.toggle('nonumbers', !settings.numbers)
  $('#sound').innerHTML = icon(settings.sound ? 'volume-2' : 'volume-x')
  $('#sound').title = settings.sound ? 'Sesi kapat' : 'Sesi aç'
}
prefs()
function notice(text) {
  $('#notice').hidden = false
  $('#notice').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#notice').hidden = true), 3000)
}
addEventListener('pointerdown', () => {
  if (!context && window.AudioContext) context = new AudioContext()
  context?.resume()
})
function click(roll = false) {
  if (!settings.sound || !context) return
  for (let i = 0; i < (roll ? 8 : 2); i++) {
    const t = context.currentTime + (roll ? i * 0.04 + Math.random() * 0.02 : i * 0.014)
    const o = context.createOscillator(),
      gain = context.createGain()
    o.frequency.value = roll ? 490 + Math.random() * 660 : 310 + i * 360
    o.type = 'triangle'
    o.connect(gain).connect(context.destination)
    gain.gain.setValueAtTime(0.13, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.062)
    o.start(t)
    o.stop(t + 0.063)
  }
}
const pending = new Map()
const undo = []
let actionTimer,
  holdForced = false
function scheduleAction() {
  clearTimeout(actionTimer)
  if (ws?.readyState !== 1 || dialog.open || guide.open || busy) return
  const action = automaticAction(g, settings, holdForced)
  if (!action) return
  const state = g
  actionTimer = setTimeout(() => {
    if (g !== state || dialog.open || guide.open || ws?.readyState !== 1) return
    send(action.type, action.data)
  }, action.delay)
}

function send(type, data = {}) {
  if (ws?.readyState !== 1) return notice('Bağlantı kuruluyor…')
  if (type === 'routes') return pickRoute(data)
  clearTimeout(actionTimer)
  if (type === 'move') data = { ...data, autoConfirm: settings.autoConfirm }
  const msg = { type, rev: g?.rev, modern: settings.modern, level: settings.level, ...data }
  const next = type === 'hello' ? null : preview(g, msg, undo.at(-1))
  if (next) msg.preview = true
  ws.send(JSON.stringify(msg))
  if (type === 'undo') holdForced = true
  if (type === 'move') holdForced = false
  if (!next) return
  if (type === 'move') undo.push(g)
  if (type === 'undo') undo.pop()
  if (!next.dice.length) undo.length = 0
  pending.set(next.rev, next)
  applyState(next)
}

function flash(el, label, text, duration, done) {
  el.querySelector('small').textContent = label
  el.querySelector('strong').textContent = text
  el.hidden = false
  el.getAnimations().forEach((a) => a.cancel())
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const frames = still
    ? [{ opacity: 1 }, { opacity: 1 }]
    : [
        { opacity: 0, transform: 'translate(-50%,-32%) scale(.84)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1.05)', offset: 0.16 },
        { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.28 },
        { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.73 },
        { opacity: 0, transform: 'translate(-50%,-78%) scale(.94)' },
      ]
  const effect = el.animate(frames, { duration, easing: 'ease-out' })
  effect.onfinish = () => {
    el.hidden = true
    done?.()
  }
  return effect
}

const banner = $('#banter')
let currentLine, nextLine
function clearBanter() {
  currentLine?.effect.cancel()
  currentLine = nextLine = null
  banner.hidden = true
}

function showBanter(line) {
  // Protect the signature lines during auto-play. Never build a backlog
  // of comments about old rolls or delay the game to finish a message.
  if (currentLine?.important || (!line.important && currentLine?.effect.currentTime < 900)) {
    if (line.important && nextLine?.important) {
      const waiting = nextLine
      clearBanter()
      showBanter(waiting)
    }
    if (line.important || (!nextLine?.important && (g.won !== null || !g.dice.length))) nextLine = line
    return
  }
  nextLine = null
  const duration = 1300 + line.text.length * 37
  const effect = flash(banner, line.title, line.text, duration, () => {
    const queued = nextLine
    currentLine = nextLine = null
    if (queued) showBanter(queued)
  })
  currentLine = { effect, important: line.important }
}

function applyState(data, reset = false) {
  if (reset || data.mode !== g?.mode || (!data.history.length && !data.dice.length)) clearBanter()
  const line = settings.jokes && !reset && banter(g, data)
  const rolling = !reset && !!data.dice.length && !!g && !g.dice.length
  const moving =
    !reset && (data.completedMove?.length || (g && Math.max(0, data.moves.length - g.moves.length)))
  const pass =
    !reset &&
    g &&
    g.turn !== data.turn &&
    data.history[0]?.side === g.turn &&
    data.history[0].steps.length === 0
  if (dialog.open && dialog.querySelector('.route')) dialog.close()
  if (rolling || moving) click(rolling)
  if (rolling || data.turn !== g?.turn || !data.dice.length) holdForced = false
  g = data
  busy = false
  if (g.mode === 'bot' && settings.level !== g.level) {
    settings.level = g.level
    prefs()
  }
  render(rolling, moving)
  if (line) showBanter(line)
  if (line?.followUp) showBanter(line.followUp)
  if (pass) {
    const who = g.turn !== g.me ? 'Sen' : g.mode === 'bot' ? 'Atlas' : 'Rakip'
    flash($('#pass'), who, 'Pas', 850)
  } else if (!data.history.length) $('#pass').hidden = true
  scheduleAction()
}
function openInvite() {
  const code = invite
  invite = ''
  history.replaceState(null, '', location.pathname)
  if (g.invite !== code) change('join', { invite: code })
}
addEventListener('hashchange', () => {
  invite = location.hash.slice(1)
  if (invite && g) openInvite()
})
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play')
  ws.onopen = () => send('hello', { key: sessionStorage.tavlaKey, online: !!invite })
  let firstState = true
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.key) {
      sessionStorage.tavlaKey = data.key
      $('#notice').hidden = true
      return
    }
    busy = false
    if (data.notice) {
      notice(data.notice)
      render()
      return scheduleAction()
    }
    if (data.hint) {
      render()
      hint(data.hint)
      scheduleAction()
      return notice('Öneri · ' + notation(g, [data.hint]))
    }
    // WebSocket updates arrive in order. Keep a later local gesture on
    // screen when an earlier one is acknowledged, without replaying its effects.
    if (confirmed(pending.get(data.rev), data)) {
      pending.delete(data.rev)
      return
    }
    const reset = firstState || data.resync || pending.size > 0
    pending.clear()
    undo.length = 0
    applyState(data, reset)
    firstState = false
    if (invite) openInvite()
    else if (queuedMode) {
      const mode = queuedMode
      queuedMode = null
      if ((mode === 'bot') !== (g.mode === 'bot')) change(mode)
    }
  }
  ws.onclose = () => {
    clearTimeout(actionTimer)
    pending.clear()
    undo.length = 0
    notice('Yeniden bağlanılıyor…')
    setTimeout(connect, 1300)
  }
}
function pickRoute(routes) {
  routes = distinctRoutes(g, routes)
  if (routes.length === 1) return send('move', routes[0])
  const buttons = routes.map((option, i) => {
    const path = (option.path || [option]).map((step) => ({
      ...step,
      hit: g.board[step.to] === (g.me ? 1 : -1),
    }))
    return (
      '<button class="secondary route" data-route="' +
      i +
      '"><b>' +
      notation(g, path) +
      '</b><span>Zar ' +
      path.map((m) => m.die).join(' + ') +
      '</span></button>'
    )
  })
  modal(
    'Hamleni seç',
    '<p>Aynı hedefe farklı yollar var. ✕ işareti kıracağın pulu gösterir.</p>' + buttons.join(''),
  )
  for (const button of dialog.querySelectorAll('.route'))
    button.onclick = () => {
      dialog.close()
      send('move', routes[button.dataset.route])
    }
}
const action = (type, name, label, disabled = false, cls = 'primary') =>
  `<button data-action="${type}" class="${cls}" ${disabled ? 'disabled' : ''}>${icon(name)}${label}</button>`
const waiting = (name, text) =>
  '<h2>' + icon('loader-circle').replace('<svg', '<svg class="spin"') + name + '</h2><p>' + text + '</p>'
function render(rolling = false, moving = false) {
  if (!g) return
  const solo = g.mode === 'bot',
    live = solo || g.mode === 'online',
    my = g.turn === g.me
  const other = solo ? 'Atlas' : 'Rakip',
    end = g.won !== null
  $('#solo').classList.toggle('active', solo)
  $('#online').classList.toggle('active', !solo)
  $('#me').classList.toggle('current', live && !g.opening && (end ? g.won === g.me : my))
  $('#opponent').classList.toggle('current', live && !g.opening && (end ? g.won !== g.me : !my))
  $('#opponent strong').textContent = other
  $('#opponent .avatar').className = 'avatar ' + (solo ? 'bot' : live ? 'guest' : 'unknown')
  $('#opponent .avatar').innerHTML = (solo ? '' : icon('user-round')) + '<div class="piece"></div>'
  $('#me .piece').classList.toggle('dark', !!g.me)
  $('#opponent .piece').classList.toggle('dark', !g.me)
  $('#us').textContent = g.score[g.me]
  $('#them').textContent = g.score[1 - g.me]
  $('#ruleset').hidden = !g.modern
  const owner = g.owner == null ? 'ortada' : g.owner === g.me ? 'sende' : solo ? 'Atlas’ta' : 'rakipte'
  $('#ruleset').textContent =
    'Modern · 5 puan · ' + (g.crawford ? 'Crawford eli' : 'Vido ×' + g.cube + ' ' + owner)
  $('#levels').hidden = !solo
  $('#difficulty').textContent = levels[g.level - 1]
  $('.levelOptions').innerHTML = levels
    .map(
      (name, i) =>
        `<button title="${name}" aria-label="${i + 1}. seviye · ${name}" aria-pressed="${g.level === i + 1}" class="${g.level === i + 1 ? 'active' : ''}" data-level="${i + 1}" ${my && g.offer == null ? '' : 'disabled'}>${i + 1}</button>`,
    )
    .join('')
  $('.footer').hidden = !live
  $('#new').innerHTML = solo ? icon('rotate-ccw') + 'Yeni oyun' : icon('log-out') + 'Masadan ayrıl'
  const secondary = (type, name, label) => action(type, name, label, false, 'secondary')
  let html = ''
  if (g.mode === 'lobby') {
    html =
      '<h2>Online oyna</h2><p>Bir rakiple eşleş veya arkadaşını davet et.</p>' +
      action('queue', 'users', 'Eşleş') +
      secondary('invite', 'link-2', 'Davet linki oluştur')
  } else if (g.mode === 'queue') {
    html = waiting('Rakip aranıyor', 'Sıradaki oyuncuyla eşleşeceksin.') + secondary('lobby', 'x', 'İptal et')
  } else if (g.mode === 'invite') {
    html =
      waiting('Masa hazır', 'Bağlantıyı arkadaşınla paylaş.') +
      '<input type="text" id="link" readonly value="' +
      location.origin +
      '/#' +
      g.invite +
      '">' +
      action('copy', 'copy', 'Linki kopyala') +
      secondary('lobby', 'x', 'İptal et')
  } else if (end) {
    const result =
      g.won === g.me
        ? g.matchOver
          ? 'Maçı kazandın!'
          : 'Kazandın!'
        : other + (g.matchOver ? ' maçı kazandı' : ' kazandı')
    const factor = g.points / (g.cube || 1)
    const reason =
      g.reason === 'left'
        ? 'Rakip masadan ayrıldı.'
        : g.reason === 'timeout'
          ? 'Bağlantı süresi doldu.'
          : (g.reason === 'drop'
              ? 'Vido reddedildi. '
              : factor === 3
                ? 'Katmerli mars! '
                : factor === 2
                  ? 'Mars! '
                  : '') +
            g.points +
            ' puan.'
    html = '<h2>' + icon('trophy') + result + '</h2><p>' + reason + '</p>'
    if (['left', 'timeout'].includes(g.reason) || (g.away && g.mode === 'online'))
      html += action('lobby', 'globe', 'Online oyunlar')
    else if (g.again.includes(g.me))
      html += waiting('Yanıt bekleniyor', 'Rakibin devam etmesini bekliyorsun.')
    else
      html += action(
        'again',
        'rotate-ccw',
        g.modern && !g.matchOver ? 'Sonraki el' : g.again.length ? 'Rövanşı kabul et' : 'Tekrar oyna',
      )
  } else if (g.error) {
    html =
      '<h2>Hamle hesaplanamadı</h2><p>Oyun kaldığı yerden devam edebilir.</p>' +
      action('retry', 'rotate-ccw', 'Tekrar dene')
  } else if (g.offer != null) {
    html =
      g.offer === g.me
        ? waiting('Vido teklifi', 'Rakibin ×' + 2 * g.cube + ' teklifini değerlendiriyor.')
        : '<h2>' +
          other +
          ' vido çekti</h2><p>Kabul edersen küp sana geçer. Reddedersen ' +
          g.cube +
          ' puan kaybedersin.</p>' +
          action('take', 'check', 'Kabul et · ×' + 2 * g.cube) +
          secondary('drop', 'x', 'Reddet')
  } else if (g.opening) {
    html =
      '<h2>Açılış zarı</h2><p>İkiniz için birer zar atılır. Yüksek atan bu iki zarla başlar.</p>' +
      action('roll', 'dices', 'Zar at')
  } else {
    const rolled = !!g.dice.length,
      done = rolled && !g.options.length
    const title = my ? 'Sıra sende' : solo ? 'Atlas düşünüyor' : 'Sıra rakipte'
    const bar = g.board[g.me ? 0 : 25]
    const exit = g.options.some((m) => m.to === (g.me ? 25 : 0))
    const autoPass = mustPass(g) && settings.autoConfirm
    const autoRoll = my && !rolled && settings.autoRoll && !g.closed
    const tip =
      g.canDouble && (autoPass || autoRoll)
        ? autoPass
          ? 'Vido çekmezsen pas geçilecek.'
          : 'Vido çekmezsen zarlar atılacak.'
        : autoPass
          ? 'Hamle yok. Otomatik pas.'
          : autoRoll
            ? 'Zarların atılıyor…'
            : g.closed
              ? 'Altı kapı da kapalı.'
              : !my
                ? rolled
                  ? 'Zarlar · ' + g.dice.join('  –  ')
                  : 'Zar atılması bekleniyor.'
                : !rolled
                  ? g.history.length
                    ? 'Devam etmek için zar at.'
                    : 'Başlamak için zar at.'
                  : done
                    ? g.moves.length
                      ? 'Hamleni onayla veya geri al.'
                      : 'Oynayabileceğin hamle yok.'
                    : (bar ? 'Önce kırık pulu gir.' : exit ? 'Sağ kenara topla' : 'Kalan zarlar') +
                      ' · ' +
                      g.left.join('  –  ')
    html =
      '<h2><span class="dot ' +
      (my ? '' : 'wait') +
      '"></span>' +
      title +
      '</h2><p>' +
      (g.away ? 'Rakibin bağlantısı kesildi.' : tip) +
      '</p>'
    if (g.modern && rolled && !g.history.length && !g.moves.length) {
      html = html.replace('<p>', '<p>Sen ' + g.dice[g.me] + ' · ' + other + ' ' + g.dice[1 - g.me] + '<br>')
    }
    html += !my
      ? action('wait', 'loader-circle', 'Bekleniyor', true)
      : g.closed
        ? action('finish', 'check', 'Pas geç')
        : !rolled
          ? action('roll', 'dices', 'Zar at')
          : action('finish', 'check', !g.moves.length && done ? 'Pas geç' : 'Hamleyi onayla', !done)
    html +=
      '<div class="pair">' +
      (g.canDouble
        ? action('double', 'dices', 'Vido çek · ×' + 2 * g.cube, false, '')
        : action('undo', 'undo-2', 'Geri al', !my || !g.moves.length, '')) +
      (solo && !g.canDouble
        ? action('hint', 'lightbulb', busy ? 'Bekle…' : 'İpucu', busy || !g.options.length, '')
        : '') +
      '</div>'
    if (g.away) html += '<p class="away">60 saniye içinde dönmezse kazanırsın.</p>'
  }
  $('.controls').classList.toggle('playing', live && !end && !g.error && g.offer == null && !g.opening)
  $('.controls').innerHTML = html
  renderBoard(g, send, settings.markers, rolling, moving)
}
const dialog = $('#game-dialog')
function modal(title, body) {
  $('#content').onchange = null
  $('#content').innerHTML = '<h2>' + title + '</h2>' + body
  dialog.showModal()
}
function change(mode, data) {
  if (g?.won === null && (g.mode === 'online' || (g.mode === 'bot' && (g.history.length || g.dice.length)))) {
    modal(
      g.mode === 'online' ? 'Masadan ayrıl?' : 'Oyunu bitir?',
      '<p>' +
        (g.mode === 'online' ? 'Bu eli rakibin kazanacak.' : 'Mevcut oyun ve skor sıfırlanacak.') +
        '</p>' +
        action('confirm', 'check', 'Devam et'),
    )
    $('[data-action=confirm]').onclick = () => {
      dialog.close()
      send(mode, data)
    }
  } else send(mode, data)
}
dialog.querySelector('.close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
$('#solo').onclick = () => {
  if (!g) queuedMode = 'bot'
  else if (g.mode !== 'bot') change('bot')
}
$('#online').onclick = () => {
  if (!g) queuedMode = 'lobby'
  else if (g.mode === 'bot') change('lobby')
}
$('#new').onclick = () => g && change(g.mode === 'bot' ? 'bot' : 'lobby')
$('.levelOptions').onclick = (e) => {
  if (e.target.dataset.level) send('level', { level: +e.target.dataset.level })
}
$('#sound').onclick = () => {
  settings.sound = !settings.sound
  prefs()
  click()
}
$('#settings').onclick = () => {
  modal(
    'Ayarlar',
    '<label class="modernSetting"><span>Modern tavla<small>5 puanlık maç, açılış zarı, vido, katmerli mars ve Crawford eli.' +
      (['online', 'queue', 'invite'].includes(g?.mode) ? ' Seçim bir sonraki masanda geçerli.' : '') +
      '</small></span><input type="checkbox" name="modern" ' +
      (settings.modern ? 'checked' : '') +
      '></label>' +
      '<label class="modernSetting"><span>Otomatik hamle onayı<small>Son hamleden sonra sıra rakibe geçer. Hamlen yoksa otomatik pas geçersin.</small></span><input type="checkbox" name="autoConfirm" ' +
      (settings.autoConfirm ? 'checked' : '') +
      '></label>' +
      '<label class="modernSetting"><span>Zorunlu hamleleri otomatik oyna<small>Yalnızca tek seçenek varsa veya tüm yollar aynı konuma çıkıyorsa oynar.</small></span><input type="checkbox" name="autoForced" ' +
      (settings.autoForced ? 'checked' : '') +
      '></label>' +
      '<label class="modernSetting"><span>Otomatik zar<small>Sıra sana geldiğinde zar atılır. Vido hakkın varsa kısa bir süre bekler.</small></span><input type="checkbox" name="autoRoll" ' +
      (settings.autoRoll ? 'checked' : '') +
      '></label>' +
      [
        ['numbers', 'Kapı numaraları'],
        ['markers', 'Oynanabilir pulları göster'],
        ['jokes', 'Tavla geyikleri'],
        ['sound', 'Oyun sesleri'],
      ]
        .map(
          ([key, label]) =>
            '<label>' +
            label +
            '<input type="checkbox" name="' +
            key +
            '" ' +
            (settings[key] ? 'checked' : '') +
            '></label>',
        )
        .join(''),
  )
  $('#content').onchange = (e) => {
    if (e.target.name === 'modern') {
      const value = e.target.checked
      const apply = () => {
        settings.modern = value
        prefs()
        if (['bot', 'lobby'].includes(g?.mode)) send(g.mode)
      }
      if (g?.mode === 'bot' && (g.dice.length || g.history.length || g.score.some(Boolean))) {
        modal(
          'Yeni oyun başlat?',
          '<p>Kural değişince mevcut oyun ve skor sıfırlanacak.</p>' +
            action('confirm', 'check', 'Yeni oyun başlat'),
        )
        dialog.querySelector('[data-action=confirm]').onclick = () => {
          dialog.close()
          apply()
        }
      } else apply()
      return
    }
    if (e.target.name === 'autoForced') holdForced = false
    settings[e.target.name] = e.target.checked
    if (!settings.jokes) clearBanter()
    prefs()
    render()
  }
}
const guide = $('#guide')
for (const panel of [guide, dialog]) panel.addEventListener('close', scheduleAction)
const ruleTabs = [...guide.querySelectorAll('[role="tab"]')]
for (const container of guide.querySelectorAll('.movement')) {
  container.append($('#movement-rules').content.cloneNode(true))
}
function selectRules(tab) {
  for (const button of ruleTabs) {
    const current = button === tab
    button.setAttribute('aria-selected', String(current))
    button.tabIndex = current ? 0 : -1
    const panel = document.getElementById(button.getAttribute('aria-controls'))
    panel.hidden = !current
    if (current) panel.scrollTop = 0
  }
  tab.focus({ preventScroll: true })
}
for (const tab of ruleTabs) {
  tab.onclick = () => selectRules(tab)
  tab.onkeydown = (event) => {
    const keys = {
      Home: 0,
      End: 1,
      ArrowLeft: 1 - ruleTabs.indexOf(tab),
      ArrowRight: 1 - ruleTabs.indexOf(tab),
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    selectRules(ruleTabs[keys[event.key]])
  }
}
$('#rules').onclick = () => {
  guide.showModal()
  selectRules((g?.modern ?? settings.modern) ? $('#modern-tab') : $('#classic-tab'))
}
guide.querySelector('.close').onclick = () => guide.close()
guide.onclick = (event) => {
  if (event.target !== guide) return
  const { left, right, top, bottom } = guide.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
    guide.close()
}
$('#history').onclick = () =>
  g &&
  modal(
    'Hamleler',
    g.history.length
      ? g.history
          .map(
            (t) =>
              '<div class="record"><b>' +
              (t.side === g.me ? 'Sen' : g.mode === 'bot' ? 'Atlas' : 'Rakip') +
              '</b><span>' +
              t.dice.join(' · ') +
              '</span><span>' +
              (t.steps.map((step) => notation(g, [step], t.side)).join('<br>') || 'Pas') +
              '</span></div>',
          )
          .join('')
      : '<p>Henüz tamamlanan bir hamle yok.</p>',
  )
$('.controls').onclick = async (e) => {
  const type = e.target.closest('button')?.dataset.action
  if (!type) return
  if (type === 'copy') {
    const link = $('#link')
    link.select()
    try {
      await navigator.clipboard.writeText(link.value)
      notice('Davet linki kopyalandı.')
    } catch {
      notice('Seçili bağlantıyı kopyala.')
    }
    return
  }
  if (type === 'hint') {
    busy = true
    render()
  }
  send(type)
}
connect()
