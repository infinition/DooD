'use strict'
// Keep catalogue indices stable for existing Pods.
const CRT=18,RUG=22,FRIDGE=23,STOVE=24,MAT=25,BAG=26
const petColors={15:0,16:4,17:6,19:9,20:5,21:6}

function companionArt(k,c,p,eye,accessory){
  const marks=p===0?'':p===1?point(57,68,22,'#17143635'):`<path d="M66 41l4 9m9-14v13m14-10-4 9" opacity=".45" fill="none"/>`
  const face=`${marks}${eye(58)}${eye(101)}<path d="M72 91q8 6 16-2" stroke-width="3" fill="none"/>`
  if(k===19)return `<g class="wag"><path d="M88 128Q149 150 148 76Q134 110 102 104Z" fill="${c}"/></g>
    <path d="M60 86l-12 37-21 18h38l10-17h11l9 17h36l-19-20-10-35" fill="${c}"/>
    <g class="petHead"><path d="M41 54L26 27l28 9 5-23 23 19 23-19 2 28 24-5-15 24" fill="${p?'#ffd56b':c}"/>
    <path d="M28 66Q30 29 81 33Q131 35 132 66L122 85Q104 112 56 103Q21 99 28 66Z" fill="${c}"/>
    ${face}<path class="flick" d="M78 94q-10 19-33 10l-6-4m6 4-9 5" stroke-width="4" fill="none" stroke="#fd7b9b"/></g>${accessory}`
  if(k===20)return `<g class="floatBell">
    ${seq(5,i=>`<path class="tendril" d="M${40+i*20} 95q-12 16 1 27t-6 ${13+i%2*8}" fill="none" stroke="${c}" stroke-width="10"/>`)}
    <g class="petHead"><path d="M18 88Q15 23 80 20Q143 23 143 88Q129 119 111 99Q86 116 71 101Q44 117 38 98Q20 110 18 88Z" fill="${c}" fill-opacity=".92"/>
    <path d="M39 52q9-17 26-18" fill="none" stroke="white" opacity=".65" stroke-width="7"/>${face}</g>${accessory}</g>`
  return `<g class="floatBell"><path d="M82 42V14"/>${point(82,12,8,c)}
    ${round(53,92,55,41,c,15)}${round(62,127,37,8,'#575370')}
    <path class="jet" d="M70 136l11 15 11-15" fill="#6ffffa" stroke="none"/>
    <g class="petHead">${round(10,52,140,31,c,10)}${round(20,30,120,75,c,23)}
    ${round(31,44,98,50,'#182742',19)}${marks}${eye(57)}${eye(103)}</g>${accessory}</g>`
}

function furnitureArt(n,on){
  if(n===CRT)return `<path d="M49 142L57 125H103L111 142Z" fill="#625979"/>${round(24,138,111,10,'#897995',4)}
    ${round(3,14,154,116,'#84799a',18)}${round(4,10,149,112,'#d7c6ae',16)}
    ${round(10,17,114,97,'#78687a',14)}${round(15,21,105,89,'#09242a',14)}
    <path d="M23 51Q21 30 33 30L71 28" stroke="#64ffd5" opacity=".22" fill="none"/>
    ${point(138,36,9,'#80687e')}${point(138,60,8,'#80687e')}
    <path d="M135 39l6-6m-5 24 4 6" stroke="#f8e6ab" stroke-width="2.5"/>
    ${seq(4,i=>round(131,76+i*5,14,2,'#483b5c',1))}${point(138,106,5,'#85ffb0')}`
  if(n===RUG||n===MAT)return `<g transform="translate(0 103) scale(1 .3)">${round(2,7,156,139,n===MAT?'#6fdba4':on?'#8185da':'#de7089',19)}
    <path d="M12 25H148V128H12Z" stroke="#ffe0a2" fill="none" stroke-width="5"/>
    ${n===MAT?'<path d="M28 80H55L65 50L83 105L95 76H133" fill="none" stroke="#16767b" stroke-width="7"/>':'<path d="M34 75L80 34L126 75L80 116Z" fill="#ffe0a2"/>'+point(80,75,17,'#84557e')}</g>`
  if(n===FRIDGE)return `${round(36,8,90,140,'#73cdc1',13)}${round(42,14,78,40,'#b3eedc',10)}
    ${round(44,59,74,81,on?'#fae49e':'#b3eedc',7)}${round(52,29,6,17,'#76698e')}
    ${on?`${round(48,100,66,5,'#b9d1c9')}${round(53,71,16,26,'#f58580')}${point(89,86,11,'#99c455')}${round(95,109,14,23,'#c69df7')}<path d="M115 57l36 6v82l-36-5Z" fill="#74cfc3"/>`:round(52,68,6,25,'#76698e')}
    <path d="M85 20l22 4-4 20-21-3Z" fill="#fff49c" stroke-width="2"/>${point(96,24,4,'#ff577b')}`
  if(n===STOVE)return `${round(13,64,134,83,'#fa9b67',9)}${round(23,92,114,45,'#4e425c',8)}${round(44,105,72,17,on?'#ffcd66':'#251d44')}
    ${seq(4,i=>point(41+i*26,78,6,'#ffe8b6'))}${round(9,53,142,12,'#8e899b')}
    <path d="M26 30H111Q106 69 44 53Z" fill="#5c6791"/>${round(110,28,40,9,'#ac8a7e')}
    ${on?'<g class="drift"><ellipse cx="70" cy="21" rx="33" ry="12" fill="#fffce1"/>'+point(65,18,10,'#ffd44c')+'</g>':''}`
  if(n===BAG)return `${round(16,137,123,12,'#414665')}${round(111,11,14,131,'#8e93a7')}${round(50,9,83,10,'#bfc9e1')}
    <g class="punchBag"><path d="M57 16L35 48H77Z" fill="none"/>${round(25,41,62,88,'#dc555a',24)}
    ${round(25,62,62,23,'#ffbb6e',4)}<path d="M49 66L60 66L54 74H64L50 83L54 76H45Z" fill="#792e52" stroke="none"/></g>`
  return ''
}

const lastCueByKind = new Map()
function tubeDisplay(bot) {
  return `<span class="tube" data-screen="${esc(bot.id)}">${screenHTML(bot)}</span>`
}
function podInventory(bot) {
  if (!bot) return []
  const items = Array.isArray(bot.items) ? bot.items : []
  if (bot.noScreen || items.length >= 48 || items.some((i) => i.kind === CRT)) return items
  const x = [0.424, 0.58, 0.505, 0.35, 0.66].find((cx) =>
    items.every((o) => Math.abs(o.x - cx) > 0.072 || Math.abs(o.y - 0.58) > 0.22),
  )
  return x ? [...items, { kind: CRT, x, y: 0.58, on: true, virtual: true }] : items
}
function objectCue(kind) {
  const keys = ['use' + kind, 'quip' + kind + '_1', 'quip' + kind + '_2'].filter(
    (k) => locales?.[state?.lang]?.[k],
  )
  const pool = keys.length ? keys : ['use' + kind]
  const prev = lastCueByKind.get(kind)
  const fresh = pool.length > 1 ? pool.filter((k) => k !== prev) : pool
  const chosen = fresh[Math.floor(Math.random() * fresh.length)] || 'use' + kind
  lastCueByKind.set(kind, chosen)
  return t(chosen)
}
