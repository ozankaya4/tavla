import { count, relative, sign } from '../rules.js'

// Larger die first, even for the opening roll. Only the first two dice
// identify a roll, since doubles expand to four playable steps.
const rolls = {
  11: ['Hep yek', 'Hep yek! Terk etti talih de tek tek.', 'Zarları aç da gözlerini görelim!'],
  21: ['Dü yek', 'ORRRRRTAM KIZINA ZAR AT DEMİŞLER 2-1 ATMIŞ'],
  22: ['Dubara', 'DUBAAAAĞRAAA'],
  31: ['Se yek', 'Üç bir, şu beş kapısını bi’ çevir!', 'Se yek! Bu zara ne desek?'],
  32: ['Seba-i dü', 'Bu Sebahattin, bu da düdüğü!', 'Üç iki… Büyükleri evde yok mu?'],
  33: ['Dü se', 'Dü se! Bi’ de rakibin yüzü gülse!', 'Üçü bir arada dedik, dört tane geldi!'],
  41: ['Cihar-ı yek', 'Dört bir, kapıyı ört de gir!', 'Dört bir yanım açık!'],
  42: ['Cihar-ı dü', 'Dört iki, yine ne hesaplıyor bu tilki?', 'Dört iki! Ver tapuyu, aldık kapıyı.'],
  43: ['Cihar-ü se', 'Dört üç, sayması güç!', 'Yedi eder, parmakları indir.'],
  44: ['Dört cihar', 'Dört cihar! Mahallede düğün var!', 'Dört dörtlük adamsın vesselam!'],
  51: ['Penç-ü yek', 'Beş bir! Şu biri de beş bilsek?', 'Birini beğendim, öbürünü değişelim.'],
  52: ['Penç-i dü', 'Beş iki, nereye koyacağız bu ikiyi?', 'Beş iki… Kim karıştırdı bu zarları?'],
  53: ['Penç-ü se', 'Pençü se! Severler güzeli genç ise.', 'Beş üç, bu kapıdan geçmek güç!'],
  54: ['Penç-ü cihar', 'Beş dört, açığını ört!', 'Dokuz! Okey olsa biterdik.'],
  55: ['Dü beş', 'Dübeş! Çaylar beleş!', 'Yirmi yaz evladım, üstü kalsın!'],
  61: ['Şeş-ü yek', 'Şeş yek! Kapıyı al da çayı çek!', 'Biri usta, biri çırak!'],
  62: ['Şeş-i dü', 'Altı iki, bunu da mı sayacağız şimdi?', 'Altı güzel de bu iki kimin?'],
  63: ['Şeş-ü se', 'Altı üç, yetişmek güç!', 'Şeşüse! Şu üç de altıya dönüşse…'],
  64: ['Şeş cihar', 'Şeş cihar! Ne bağırıyon car car?', 'On numara zar, beş yıldız bilek!'],
  65: ['Şeş beş', 'Şeş beş, tutabilirsen peşime düş!', 'Abbas yolcu, tutmayın küçük enişteyi!'],
  66: ['Düşeş', 'Düşeş nerde kaldın gebeş!'],
}

function key([a, b]) {
  return a && b ? Math.max(a, b) * 10 + Math.min(a, b) : 0
}

function onRoll(prev, g) {
  const id = key(g.dice)
  if (!rolls[id]) return null
  const [name, ...lines] = rolls[id]
  const title = Math.floor(id / 10) + '–' + (id % 10) + ' · ' + name
  const important = id === 21 || id === 22 || id === 66
  if (important) return { title, text: lines[0], important }
  if (prev.opening && id >= 60) return { title, text: 'Altıya zar mı atılır be usta!' }
  if (prev.opening && id % 10 === 1) return { title, text: 'Ustalar yek atarmış, ben bilerek attım!' }
  const last = g.history.find((t) => t.side === g.turn && t.dice.length)
  if (last && key(last.dice) === id) return { title, text: 'Biz hep bu zarın mı parasını verdik?' }
  if (last && id % 11 === 0 && key(last.dice) % 11 === 0) {
    const doubles = g.history.filter((t) => t.side === g.turn && t.dice.length && key(t.dice) % 11 === 0)
    const lines = [
      'Zar mı tutuyorsun? Tutmadan nasıl atayım!',
      'Yine çift! Bi’ de fincanla at bakalım.',
      'Bal değil kardeşim, bilek bu bilek!',
    ]
    return { title, text: lines[(doubles.length - 1) % lines.length] }
  }
  // Both seats select the same line without sending chat or consuming game randomness.
  if (id % 11 && g.history.slice(0, 6).some((t) => key(t.dice) === id)) return null
  const seen = g.history.filter((t) => key(t.dice) === id).length
  return { title, text: lines[seen % lines.length] }
}

function onFinish(g) {
  const { side, steps, dice } = g.history[0]
  const at = (p) => relative(p, side)
  const hits = steps.filter((step) => step.hit)
  const off = steps.filter((step) => step.to === at(0)).length
  const remaining = count(g.board, side)
  const opponent = count(g.board, 1 - side)
  if (!steps.length) {
    if (!dice.length) return null // The closed board was announced when the sixth door shut.
    if (g.board[at(25)]) {
      const closed = [19, 20, 21, 22, 23, 24].filter((p) => g.board[at(p)] * sign(side) <= -2)
      if (closed.length === 1) return { title: 'Gele', text: 'Konya Ovası’nda tek ağaca tosladın!' }
    }
    return { title: 'Gele', text: 'Bekle ki yaz gele!' }
  }
  if (g.closed) {
    const previous = g.history[1]
    if (previous && !previous.dice.length) return null
    return { title: 'Altı kapı', text: 'Okullar tatil!', important: true }
  }
  if (off && remaining === 15 - off && opponent <= 3)
    return { title: 'Mars kaçtı', text: 'İndir valizleri, uçuş iptal!' }
  if (off === 4) return { title: 'Dört pul', text: 'Pazartesi, salı, çarşamba, perşembe!' }
  if (off && remaining <= 2 && remaining + off > 2 && opponent === 15)
    return { title: 'Mars kokusu', text: 'Kaskı tak koçum, kalkışa az kaldı!' }
  if (off && remaining === 15 - off && opponent === 15)
    return { title: 'Hasat vakti', text: 'Olmuşları toplayalım!' }
  if (hits.length >= 3) return { title: 'Reçete', text: 'Bunları sabah, öğle, akşam tok karnına!' }
  if (hits.length === 2) return { title: 'Çifte kırık', text: 'Bir alana bir bedava!' }
  if (hits.some((step) => step.from === at(25)))
    return { title: 'Kırıkla kırdı', text: 'Kapıyı açan da sen, dayak yiyen de!' }
  if (hits.length) {
    const i = steps.indexOf(hits[0])
    if (i && steps[i - 1].to === hits[0].from && steps[i - 1].die + hits[0].die > 10)
      return { title: 'Uzak mesafe', text: 'Uzaydan vurdu be!' }
    const n = g.history.slice(1).filter((t) => t.steps.some((s) => s.hit)).length
    const lines = ['Bu da ellerinden öper!', 'Acıyana acımazlar!', 'Al eline, dola beline!', 'Mama geldi!']
    return { title: 'Kırık', text: lines[n % lines.length] }
  }
  if (
    !off &&
    g.history.length <= 2 &&
    key(dice) === 64 &&
    steps.every((s) => s.to === at(2)) &&
    steps.length === 2
  )
    return { title: 'Şeş cihar', text: 'Zeki Müren kapısını da aldık!' }
  if (
    steps.some((s) => relative(s.from, side) >= 19 && relative(s.to, side) < 19) &&
    !g.board.some((v, i) => relative(i, side) >= 19 && v * sign(side) > 0)
  )
    return { title: 'Firar', text: 'Ben kaçtım, bi’ şey diyor musun?' }
  if (steps.length === 4 && steps.slice(1).every((s, i) => s.from === steps[i].to))
    return { title: 'Tek pul', text: 'Dolmuş doldu, arkaya doğru ilerleyelim!' }
  if (!off && remaining === 15) {
    const moved = new Set(steps.flatMap(({ from, to }) => [from, to]))
    const exposed = [...moved].filter((i) => i !== at(25) && g.board[i] === sign(side))
    if (exposed.length === 2 && g.board.filter((n) => n === sign(side)).length === 2)
      return { title: 'İki açık', text: 'Şeytan iki açığı birden görmezmiş!' }
    if ([1, 2, 3, 4, 5, 6].every((p) => g.board[at(p)] * sign(side) === (p <= 3 ? 2 : 3)))
      return { title: 'Padişah dizilimi', text: 'Bu dizilişe padişah kızını verirmiş!' }
    if (steps.some((s) => s.to === at(5)) && g.board[at(5)] * sign(side) === 2 && g.history.length <= 2)
      return { title: 'Beş kapısı', text: 'Tapuyu aldık, kiracıyı bekliyoruz!' }
  }
  return null
}

export function banter(prev, g) {
  if (!prev || prev.mode !== g.mode || !['online', 'bot'].includes(g.mode) || prev.won !== null) return null
  if (g.won !== null) {
    if (g.reason === 'drop') return { title: 'Vido reddedildi', text: 'Kaçanın anası ağlamaz!' }
    if (g.reason) return null
    const factor = g.points / g.cube
    if (factor >= 2)
      return {
        title: factor === 3 ? 'Katmerli mars' : 'Mars',
        text: "Elon Musk'tan önce Mars'a gittin koçum!",
        important: true,
      }
    if (count(g.board, 1 - g.won) === 1)
      return { title: 'Bir pul farkla', text: 'Foto finiş! Burnuyla aldı!' }
    return { title: 'Oyun bitti', text: 'Yenilen pehlivan güreşe doymaz. Bi’ el daha?' }
  }
  if (g.offer != null && prev.offer == null) return { title: 'Vido', text: 'Var mısın iki katına?' }
  if (g.cube > prev.cube) return { title: 'Vido kabul', text: 'Restine rest, çaylar da senden!' }
  if (!prev.dice.length && g.dice.length) return onRoll(prev, g)
  // Comment on committed turns only, including an auto-confirmed final gesture.
  if (g.turn !== prev.turn && !g.dice.length && g.history[0]?.side === prev.turn) return onFinish(g)
  return null
}
