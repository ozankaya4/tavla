import { readFileSync, writeFileSync } from 'node:fs'
const names =
  'bot globe volume-2 volume-x circle-help settings dices undo-2 lightbulb history rotate-ccw check x copy users link-2 loader-circle flag arrow-right trophy user-round chevron-down log-out move-up-right circle-check play list-restart'.split(
    ' ',
  )
const icons = names.map((name) => {
  const svg = readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8')
  return (
    '<symbol id="' +
    name +
    '" viewBox="0 0 24 24">' +
    svg.split('>\n').slice(2).join('>\n').replace('</svg>', '') +
    '</symbol>'
  )
})
writeFileSync('public/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + icons.join('') + '</svg>')
