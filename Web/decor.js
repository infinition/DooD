'use strict'
// Keep catalogue indices stable for existing Pods.
const CRT=18,RUG=22,FRIDGE=23,STOVE=24,MAT=25,BAG=26
const BOOKSHELF=32,AQUARIUM=33,COFFEE=34,SYNTH=35,BEANBAG=36,JUKEBOX=37,GLOBE=38,SKATEBOARD=39
const petColors={15:0,16:4,17:6,19:9,20:5,21:6,58:5,59:2,60:1,61:9,62:0,63:9,64:6,65:0,72:6,73:0,74:4,75:2,76:0,77:5,78:9,79:5}

function companionArt(k,c,p,eye,accessory){
  const marks=p===0?'':p===1?coatSpot(k):`<path d="M66 41l4 9m9-14v13m14-10-4 9" opacity=".45" fill="none"/>`
  const face=`${marks}<g class="petEyes">${eye(58)}${eye(101)}</g><path d="M72 91q8 6 16-2" stroke-width="3" fill="none"/>`
  if(k===19)return `<g class="wag"><path d="M88 128Q149 150 148 76Q134 110 102 104Z" fill="${c}"/></g>
    ${petLegs(k,c)}<path d="M54 86Q20 136 78 129Q137 136 106 86" fill="${c}"/>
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
    ${round(31,44,98,50,'#182742',19)}${marks}<g class="petEyes">${eye(57)}${eye(103)}</g></g>${accessory}</g>`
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
  if(n===BOOKSHELF)return `${round(20,14,120,134,'#7a4c4b',8)}${round(28,22,104,36,'#3a2538',4)}${round(28,64,104,36,'#3a2538',4)}${round(28,106,104,34,'#3a2538',4)}
    ${round(34,27,16,30,'#ff7a90',3)}${round(52,25,18,32,'#ffd166',3)}${round(72,30,15,27,'#5be4d3',3)}${round(92,26,16,31,'#a78bfa',3)}
    ${round(36,70,18,29,'#63d9a1',3)}${round(56,67,16,32,'#ff9b6a',3)}${round(82,72,22,27,'#55b2ff',3)}${on?point(116,42,10,'#a1f944'):point(116,42,8,'#ffe38a')}
    ${round(38,112,34,26,'#c2789a',3)}${round(84,110,16,28,'#f7d06b',3)}${round(104,114,18,24,'#75d6f5',3)}`
  if(n===AQUARIUM)return `${round(16,120,128,26,'#4b4568',7)}${round(12,26,136,96,'#28314d',12)}${round(20,34,120,80,'#177e9e',8)}
    <path d="M22 86 Q56 76 92 88 T138 84 V112 H22 Z" fill="#135d78" stroke="none"/>
    ${round(22,102,116,10,'#e8c78b',3)}
    <g class="drift"><path d="M52 68 Q68 56 82 68 Q68 80 52 68 M52 68 L40 60 V76 Z" fill="${on?'#ff80a8':'#ffb347'}"/>${point(74,66,3,'#14132d')}
    <path d="M108 54 Q96 46 88 54 Q96 62 108 54 M108 54 L118 48 V60 Z" fill="#a1f944"/>${point(94,53,2.5,'#14132d')}
    ${point(44,48,4,'#d8ffff')}${point(112,78,5,'#d8ffff')}</g>`
  if(n===COFFEE)return `${round(26,134,108,14,'#4d4d68',6)}${round(34,22,92,114,'#d95c68',14)}${round(46,32,68,26,'#2a2844',7)}
    ${point(62,45,6,on?'#a1f944':'#ffcf56')}${point(98,45,6,'#5be4d3')}${round(56,64,48,14,'#8f94b0',4)}
    ${round(52,96,46,38,'#fff6e3',8)}<path d="M98 104 Q114 104 114 116 Q114 128 98 128" fill="none" stroke="#fff6e3" stroke-width="7"/>
    ${on?'<g class="drift"><path d="M66 90 Q60 80 68 74 M80 90 Q86 80 78 74" fill="none" stroke="#fffce8" stroke-width="4"/></g>':''}`
  if(n===SYNTH)return `<path d="M36 92 L24 146 M124 92 L136 146 M30 124 H130" stroke="#6d7294" stroke-width="8"/>
    ${round(10,56,140,42,'#343054',10)}${round(20,62,48,14,on?'#54f0d8':'#1d243b',4)}${point(92,69,5,'#ff7a98')}${point(110,69,5,'#ffd45e')}${point(128,69,5,'#a1f944')}
    ${seq(9,i=>round(18+i*14,80,12,16,'#f6f8ff',2))}${seq(6,i=>round(25+i*20,80,7,9,'#1a1a2e',1))}
    ${on?'<g class="drift"><path d="M56 38 V20 L74 16 V34" fill="none" stroke="#a1f944" stroke-width="4"/>'+point(52,40,6,'#a1f944')+point(70,36,6,'#64f9ff')+'</g>':''}`
  if(n===BEANBAG)return `<path d="M22 132 Q12 88 46 66 Q66 36 96 52 Q144 64 140 126 Q132 148 80 148 Q30 148 22 132Z" fill="${on?'#b388ff':'#ff7aa2'}"/>
    <path d="M44 96 Q78 118 118 96" fill="none" stroke="#fff" opacity=".38" stroke-width="6"/>`
  if(n===JUKEBOX)return `${round(26,56,108,92,'#a84b68',12)}<path d="M26 66 Q26 14 80 14 Q134 14 134 66Z" fill="${on?'#ffcf48':'#ff8a65'}"/>
    <path d="M40 66 Q40 28 80 28 Q120 28 120 66Z" fill="#231c42"/>
    ${seq(5,i=>round(42+i*16,78,10,48,on?['#a1f944','#64f9ff','#ff6fa5','#ffe066','#b98eff'][i]:'#e0a26c',4))}
    ${point(80,52,14,on?'#64f9ff':'#ffd46b')}${round(34,132,92,10,'#392d52',4)}`
  if(n===GLOBE)return `${round(44,132,72,14,'#5c6082',6)}${round(66,112,28,22,'#7c82a8',5)}
    <g class="drift">${point(80,68,42,on?'#24a8c8':'#2c6e91')}
    <path d="M46 66 Q66 50 86 64 Q102 74 114 58 M52 84 Q80 94 106 82" fill="none" stroke="#a1f944" stroke-width="6"/>
    <ellipse cx="80" cy="68" rx="58" ry="15" transform="rotate(-18 80 68)" fill="none" stroke="${on?'#ffe878':'#88f7ff'}" stroke-width="4"/></g>`
  if(n===SKATEBOARD)return `<g class="drift"><path d="M16 110 Q28 96 48 98 H114 Q134 96 146 110 Q132 126 112 122 H48 Q28 126 16 110Z" fill="#2b2d4a"/>
    <path d="M36 106 H124" stroke="#a1f944" stroke-width="6"/>
    ${point(44,126,11,on?'#64f9ff':'#ff7096')}${point(116,126,11,on?'#64f9ff':'#ff7096')}
    ${on?'<ellipse cx="44" cy="142" rx="14" ry="4" fill="#64f9ff" opacity=".7" stroke="none"/><ellipse cx="116" cy="142" rx="14" ry="4" fill="#64f9ff" opacity=".7" stroke="none"/>':''}</g>`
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
  const side=(bot.room||0)%2 ? 0.58:0.424
  const x = [side,0.424, 0.58, 0.505, 0.35, 0.66].find((cx) =>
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
