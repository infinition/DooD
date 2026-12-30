'use strict'
// Artwork uses the same 160-unit grid and floor line as the original furniture.
function inventionArt(k, on) {
  const gold = '#ffd576',
    red = '#f6656b',
    aqua = '#6bedda',
    ink = '#24213f',
    caseColor = '#746798',
    paper = '#fff0c8'
  const lamp = on ? aqua : gold
  const path = (d, c = 'none', stroke = ink, w = 4) =>
    `<path d="${d}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`
  const ring = (x, y, r, c) => point(x, y, r, ink) + point(x, y, r - 5, c)
  const legs = round(26, 121, 13, 28, ink) + round(121, 121, 13, 28, ink)
  const top = round(12, 123, 136, 18, caseColor) + point(128, 132, 5, lamp)
  const shine = path('M42 57q3-24 24-25', 'none', '#ffffffa8', 7)
  const sheet =
    round(45, on ? 19 : 45, 70, 69, paper, 4) +
    seq(3, (i) => round(54, (on ? 36 : 62) + i * 10, 48 - i * 5, 2, ink))
  const dial =
    ring(80, 77, 51, caseColor) +
    ring(80, 77, 41, paper) +
    seq(12, (i) =>
      point(80 + Math.sin((i * Math.PI) / 6) * 31, 77 + Math.cos((i * Math.PI) / 6) * 31, 1, ink),
    ) +
    `<g class="${on ? 'gearTurn' : ''}">${path('M63 63l17 14 11-27', 'none', ink, 5)}${point(80, 77, 5, red)}</g>`
  switch (k) {
    case 40:
      return (
        legs +
        round(5, 59, 19, 83, caseColor) +
        round(8, 102, 144, 36, caseColor) +
        round(13, 86, 138, 33, paper, 15) +
        round(19, 72, 48, 20, '#b4e6f4', 12) +
        path('M64 82Q137 72 146 91V129H53Z', on ? '#63cbc1' : '#ed747d') +
        path('M65 93l78 1', 'none', paper, 5) +
        point(100, 111, 8, gold)
      )
    case 41:
      return (
        round(24, 7, 112, 139, '#68bdc066', 27) +
        path('M44 120V42q0-24 30-24V34', 'none', caseColor, 7) +
        round(54, 34, 41, 11, ink) +
        seq(on ? 9 : 2, (i) => point(47 + ((i * 29) % 66), 58 + ((i * 47) % 65), 5 + (i % 4), '#b1fdff')) +
        round(12, 124, 136, 24, '#7eb4e6', 14) +
        path('M113 22v89', 'none', '#fff7', 6)
      )
    case 42:
      return (
        round(23, 16, 115, 131, '#90c8c0', 13) +
        round(31, 24, 96, 23, paper) +
        point(111, 36, 7, red) +
        round(41, 32, 31, 6, ink) +
        ring(80, 95, 43, '#e1eaff') +
        ring(80, 95, 32, '#2d456c') +
        `<g class="${on ? 'spinWash' : ''}">${path('M56 93q21 13 40-7l10 13q-25 34-50-6', aqua)}${point(78, 79, 8, paper)}</g>`
      )
    case 43:
      return (
        round(15, 102, 130, 42, ink, 23) +
        round(12, 90, 136, 43, red, 23) +
        round(44, 110, 72, 16, ink, 8) +
        point(65, 118, 4, lamp) +
        point(95, 118, 4, lamp) +
        round(53, 78, 54, 18, gold, 9) +
        path('M18 127l-12 9m133-8 12 9')
      )
    case 44:
      return (
        legs +
        round(29, 6, 102, 132, gold, 44) +
        round(38, 15, 84, 114, '#a4d8ed', 40) +
        shine +
        path('M46 96l62-59M65 105l27-26', 'none', '#fff9', 8) +
        (on ? point(63, 66, 5, ink) + point(96, 66, 5, ink) + path('M63 89q17 14 34 0') : '')
      )
    case 45:
      return (
        path('M82 15q70-11 60 124M81 15v20', 'none', caseColor, 9) +
        round(47, 136, 103, 12, caseColor) +
        path('M81 30Q-12 75 37 119Q80 147 121 116Q151 68 81 30', gold) +
        round(38, 87, 76, 34, on ? aqua : red, 19) +
        point(80, 99, 6, paper)
      )
    case 46:
    case 51:
      return (
        (k === 46
          ? path('M22 132V60a58 58 0 0 1 116 0v72H119V61a39 39 0 0 0-78 0v71Z', caseColor)
          : round(24, 14, 112, 16, caseColor)) +
        (on
          ? `<g class="beamLight">${seq(6, (i) => round(47 + i * 12, 43 + ((i * 17) % 40), 6, 70 - (i % 3) * 8, aqua))}</g>`
          : point(80, 21, 6, gold)) +
        top +
        round(38, 116, 84, 12, lamp)
      )
    case 47:
    case 48:
    case 67: {
      const inner =
        k === 47
          ? path('M53 68l27-15 27 15v32l-27 14-27-14Z', lamp) + path('M53 68l27 17 27-17M80 85v29')
          : k === 48
            ? seq(on ? 2 : 1, (i) => point(61 + i * 38, 86, 17, '#ade776') + point(62 + i * 38, 83, 7, paper))
            : path(
                'M79 105C66 118 36 99 53 82Q41 58 70 60Q86 41 98 62Q122 62 111 86Q114 111 79 105',
                '#ff96af',
              ) + path('M81 68v24m17-13-7 7M65 73l5 8')
      return (
        round(28, 19, 104, 121, '#2c5069', 24) +
        round(37, 34, 86, 91, '#35848a', 22) +
        round(25, 13, 110, 26, k === 48 ? red : caseColor, 9) +
        inner +
        shine +
        top +
        round(48, 127, 51, 9, ink)
      )
    }
    case 49:
      return (
        path('M65 26h30v39l40 56q15 26-21 26H47q-37 0-21-26l39-56Z', '#b7edff') +
        path('M52 94q15-9 31 0t26 1l19 31q3 13-16 13H46q-19 0-12-15Z', on ? aqua : '#a67afa') +
        round(58, 14, 44, 21, '#d58c59') +
        point(76, 110, 7, paper) +
        point(89, 80, 5, paper)
      )
    case 50:
    case 69:
      return (
        legs +
        dial +
        (k === 50
          ? top + path('M24 33l-13 12 10 5-12 19M140 33l10 11-8 5 10 19', 'none', lamp, 6)
          : round(25, 12, 41, 20, red) + round(94, 12, 41, 20, red))
      )
    case 52:
    case 57:
      return (
        legs +
        round(8, 30, 144, 99, caseColor) +
        round(15, 36, 130, 85, paper) +
        (k === 52
          ? path('M42 60q32 50 71 15M64 96l18-14') +
            round(24, 50, 37, 23, red) +
            round(93, 56, 39, 23, aqua) +
            round(48, 92, 32, 21, gold)
          : round(15, 33, 130, 20, red) +
            seq(15, (i) =>
              round(
                24 + (i % 5) * 24,
                61 + Math.floor(i / 5) * 19,
                16,
                13,
                i === (on ? 12 : 6) ? red : '#dccaa9',
                3,
              ),
            ))
      )
    case 53:
    case 56:
      return (
        legs +
        sheet +
        round(21, 72, 118, 67, k === 53 ? '#52c3b9' : '#afb0c9', 11) +
        round(34, 83, 92, 13, ink) +
        (k === 53
          ? seq(14, (i) => point(35 + (i % 7) * 15, 109 + Math.floor(i / 7) * 15, 5, gold))
          : round(44, 90, 72, on ? 53 : 21, paper) + point(126, 110, 6, lamp))
      )
    case 54:
      return (
        round(72, 73, 16, 73, caseColor) +
        round(34, 138, 94, 10, ink) +
        round(14, 32, 128, 73, '#5489d0', 22) +
        round(23, 41, 83, 57, '#70c1e1', 17) +
        round(34, 55, 61, 13, ink) +
        path('M120 73V12h29v19h-28', red) +
        (on ? round(41, 63, 45, 29, paper) + path('M43 69l19 13 22-13') : '')
      )
    case 55:
      return (
        path('M16 138l18-68h92l19 68Z', red) +
        ring(80, 104, 27, paper) +
        seq(9, (i) => point(80 + Math.cos(i * 0.69) * 16, 104 + Math.sin(i * 0.69) * 16, 3, ink)) +
        group(
          0,
          on ? -22 : 0,
          path('M17 56Q12 30 80 30T143 61Q139 79 111 70L107 55H53L49 70Q17 79 17 56', red),
        )
      )
    case 66:
      return (
        path('M82 52c64 0 58 86-5 86', 'none', caseColor, 17) +
        round(27, 133, 106, 14, caseColor) +
        round(22, 102, 79, 10, ink) +
        point(60, 95, 6, lamp) +
        `<g transform="rotate(32 80 50)">${round(63, 11, 34, 75, '#68b6cd')}${round(55, 8, 50, 14, ink)}</g>` +
        ring(100, 66, 16, gold)
      )
    case 68:
      return (
        round(25, 14, 110, 132, caseColor) +
        seq(3, (i) =>
          group(
            on && i === 1 ? -13 : 0,
            26 + i * 38,
            round(34, 0, 92, 33, i === 1 ? '#e58764' : '#c88369') + round(63, 10, 32, 11, paper),
          ),
        )
      )
    default:
      return ''
  }
}
function visitorArt(k, c, p, eye, accessory) {
  const gold = '#ffd373',
    white = '#ffefda',
    dark = '#232239'
  const path = (d, col) => `<path d="${d}" fill="${col}"/>`
  const feet = [61,63,65].includes(k) ? petLegs(k,c) : ''
  const head = round(32, 34, 96, 79, c, 38)
  const wings = `<g class="wingL">${path('M45 67Q10 26 3 53L3 99Q11 86 23 107L52 89', c)}</g>
    <g class="wingR">${path('M115 67Q150 26 157 53V99Q149 86 137 107L108 89', c)}</g>`
  let body = '',
    face = head
  switch (k) {
    case 58:
      body = seq(
        8,
        (i) =>
          `<path class="tendril" d="M${52 + i * 8} 93q${(i - 3.5) * 8} 14 ${(i - 3.5) * 10} ${44 - i%2*6}" stroke="${c}" stroke-width="14" fill="none"/>`,
      )
      break
    case 59:
      body = `<g class="wings">${wings}</g>`
      face =
        path('M36 58L26 8 71 41M92 41L136 8 122 67', c) +
        head +
        point(80, 41, 12, white) +
        point(80, 42, 5, dark)
      break
    case 60:
      body = seq(11, (i) => point(80 + Math.sin(i * 0.57) * 46, 78 + Math.cos(i * 0.57) * 37, 22, c))
      face = point(80, 72, 50, c)
      break
    case 61:
      body = feet + path('M48 95Q25 148 109 131Q144 129 152 98L115 110L103 62Z', c)
      face =
        path('M51 40L68 16 76 34 96 10 101 33 130 27 119 56', gold) +
        head +
        path('M45 101l8 14 6-10m47-1 6 11 5-16', white)
      break
    case 62:
      body =
        `<g class="glideFoot">${round(12, 114, 139, 29, c, 17)}</g>` +
        round(91, 67, 61, 61, '#8480c8') +
        round(99, 80, 18, 19, gold) +
        round(127, 80, 18, 19, gold)
      face = path('M54 51L35 11M94 51l14-42', 'none') + head
      break
    case 63:
      body = feet + path('M36 88H124L110 132H50Z', '#d17457')
      face = `<g class="earTips">${path('M80 40Q28 43 23 6Q65 1 80 40Q110 3 140 10Q126 46 80 40', c)}</g>` + head
      break
    case 64:
      body = point(80, 78, 72, '#afefff45') + `<g class="fin">${path('M107 74l37-22v49Z', gold)}</g>` + point(40, 40, 9, white)
      break
    case 65:
      body = feet
      face = `<g class="toast">${round(48, 24, 64, 63, gold, 17)}</g>` + round(22, 49, 116, 73, c, 17) + round(132, 70, 13, 40, dark)
      break
  }
  const marks =
    p === 1 ? coatSpot(k) : p === 2 ? path('M68 45l3 9m9-12v10m9-8-2 9', 'none') : ''
  const art =
    body +
    `<g class="petHead">${face}${marks}<g class="petEyes">${eye(58)}${eye(101)}</g>${path('M71 88q9 11 18 0', 'none')}</g>` +
    accessory
  return [59, 60, 64].includes(k) ? `<g class="floatBell">${art}</g>` : art
}
