'use strict'
// One horizon, one vanishing point, no horizontal tiling. The camera moves only the distant layers.
const podFixtures = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 9],
  [10, 11],
  [45, 34],
  [1, 38],
  [43, 47],
  [27, 8],
  [40, 69],
  [44, 54],
  [33, 66],
  [13, 50],
  [53, 68],
  [39, 52],
  [70,27],
  [13,34],[40,7],[14,12],[44,38],[13,7],[33,70],[3,27],[38,27],[12,8],[13,5],[1,30],[37,9],
]
function frontier(n, wide, id, rand) {
  const [top, halo, low, deck, trim, light] = [
    ['#121939', '#7954a4', '#f092a4', '#493860', '#253051', '#58f3ed'],
    ['#080e28', '#2f4078', '#96cacd', '#394d74', '#182037', '#ffae55'],
    ['#463155', '#d57159', '#ffcb79', '#914c44', '#452c45', '#6ee6be'],
    ['#142e4e', '#2f8380', '#b6ec8c', '#406364', '#173646', '#ff9965'],
    ['#171c45', '#287691', '#b0e4eb', '#477297', '#213659', '#f9bf6e'],
    ['#251134', '#a43369', '#ff955f', '#8a455c', '#361c42', '#54f6ea'],
    ['#234f76', '#085a79', '#09223f', '#3a5369', '#111e3b', '#ffc472'],
    ['#0e1337', '#373065', '#bf7996', '#605779', '#211a40', '#93edf7'],
    ['#442642', '#da7062', '#ffd19b', '#83505a', '#432a43', '#ffda7c'],
    ['#18243f', '#4e6785', '#e68a5c', '#544359', '#242439', '#ff7956'],
  ][n - 6]
  const stroke = '#14182d',
    windowed = ![8, 9, 13].includes(n)
  const r = round,
    c = point,
    g = group
  const line = (d, color = stroke, w = 4, fill = 'none') =>
    `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="${fill}" stroke-linecap="round" stroke-linejoin="round"/>`
  const url = (key) => `url(#${id}${key})`
  const oval = (x, y, w, h, fill) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}"/>`
  const sky = gradient(id + 'sky', top, halo, low)
  let art = `<defs>${sky}${gradient(id + 'deck', deck, trim)}${gradient(id + 'wash', light + '55', light + '00')}</defs>${r(0, 0, 3000, 430, url('sky'), 0)}`
  let far = '',
    middle = '',
    near = ''
  far += seq(112, () => c(rand(3100) - 50, rand(300), rand(1.7) + 0.4, '#fffce7c9'))
  const hills = (y, color, h) =>
    line('M-200 420' + seq(33, (i) => `L${i * 112 - 189} ${y - rand(h)}`) + 'V420Z', 'none', 0, color)
  if ([6, 11, 14, 15].includes(n)) {
    for (let tier = 0; tier < 2; tier++)
      middle += seq(34, (i) => {
        const h = 65 + rand(tier ? 149 : 195) + (tier ? 0 : 38)
        const neon = [light, '#f893af', '#ffde87'][i % 3]
        return g(
          i * 104 - 126,
          381 - h,
          r(-30, -15, 56, 52, tier ? trim : top + '92') +
            r(-45, 0, 97, h + 22, tier ? trim : top + 'a1') +
            line('M0 -15v-24', trim, 4) +
            c(0, -39, 3, neon) +
            seq(Math.floor(h / 29), (j) =>
              r(-34, 13 + j * 27, rand(47) + 13, 5, j % 3 ? neon + '66' : neon, 1),
            ) +
            (i % 4 ? '' : r(22, 28, 21, 80, neon, 6) + seq(3, (j) => c(32, 43 + j * 23, 6, trim))),
        )
      })
    middle += g(
      1220,
      119,
      `<g class="env-ship">${r(-35, -5, 83, 19, stroke, 10)}${r(-22, -17, 41, 15, light, 9)}${r(-56, 0, 28, 4, '#ffb363')}</g>`,
    )
  } else if (n === 12) {
    far += seq(14, (i) => line(`M${i * 245} 0l-186 381h-77L${i * 245 - 39} 0`, 'none', 0, '#83fff51a'))
    middle += g(
      1475,
      151,
      `<g class="env-ray">${line('M-154 0Q-68-87 99-2L176-44L154 0L175 37L97 12Q-112 90-154 0Z', stroke, 4, '#152c50')}${c(-108, -8, 6, light)}${line('M-122 5Q-58 41 62 8', '#408292', 7)}</g>`,
    )
    middle += seq(38, (i) =>
      g(
        rand(3000),
        rand(200) + 80,
        line('M-16 0q16-14 32 0q-16 12-32 0l-11 7V-7Z', 'none', 0, i % 3 ? '#7cd6cb' : '#ffaf7b'),
        rand(0.75) + 0.32,
      ),
    )
    near += seq(45, (i) => g(i * 70, 357, sprig(['#236977', '#299585'], rand(80) + 48)))
  } else if (n === 7) {
    middle +=
      g(635, 391, c(0, 0, 242, '#5caec1') + c(0, 0, 232, '#1c516f')) +
      g(
        2120,
        127,
        `<g class="env-spin">${r(-115, -12, 230, 24, trim)}${r(-75, -30, 45, 60, light)}${r(30, -30, 45, 60, light)}${c(0, 0, 32, stroke)}${c(0, 0, 20, '#bcf9ff')}</g>`,
      )
  } else {
    middle += hills(315, halo, 125) + hills(355, trim + 'd9', 108)
    if (n === 10)
      middle +=
        hills(369, '#9bcae4', 66) +
        seq(53, (i) =>
          g(64 * i - 80, 365, line('M-19 0L0 -78 19 0Z', '#f0ffff', 4, '#29617c'), 0.55 + rand(0.6)),
        )
    if (n === 13)
      middle +=
        hills(409, '#685478', 68) + seq(32, () => oval(rand(3000), 366 + rand(23), 17 + rand(55), 8, trim))
  }
  if (n === 8 || n === 15) {
    near += seq(18, (i) =>
      g(
        i * 176,
        365,
        `<g transform="rotate(${rand(36) - 18})">${r(-60, -62, 120, 87, trim, 17)}${r(-48, -53, 96, 39, stroke, 10)}${c(-16, -32, 7, light)}${c(17, -32, 7, light)}${r(-18, 1, 39, 6, deck)}</g>`,
        rand(0.65) + 0.57,
      ),
    )
    for (const x of [295, 1160, 1820, 2705])
      near += g(
        x,
        0,
        line('M0 0V133', stroke, 13) +
          `<g class="crane">${line('M-35 206L-57 167L0 123L56 167L34 206', stroke, 23)}${line('M-35 206L-57 167L0 123L56 167L34 206', '#e58b48', 12)}${c(0, 128, 22, trim)}${c(0, 128, 11, light)}</g>`,
      )
  }
  if (n === 9) {
    near += seq(12, (i) => line(`M${i * 283} 395Q${i * 283 - 166} 83 ${i * 283} -6`, '#b3ffdf6e', 10))
    near += seq(23, (i) =>
      g(
        i * 139,
        405,
        sprig(['#193f50', '#1d6668'], 114 + rand(65)) +
          `<g class="env-swaySlow">${line('M0 0Q41-65 0-119', '#21635a', 16)}${line('M-49-151Q-10-220 39-138L-9-147L30-109Q-24-77-49-151Z', trim, 5, i % 2 ? '#ee786d' : '#fbb465')}${c(-14, -160, 11, '#fffbdd')}${c(-14, -159, 5, trim)}</g>`,
        0.55 + rand(0.82),
      ),
    )
  }
  if (windowed) {
    near += r(0, -8, 3000, 39, stroke, 0) + r(0, 343, 3000, 69, trim, 0) + r(0, 345, 3000, 11, stroke, 0)
    for (const x of [12, 511, 996, 2004, 2489, 2988]) {
      near += g(
        x,
        0,
        line('M-96 14H96L26 94V279L72 349H-71L-25 279V94Z', stroke, 7, trim) +
          r(-10, 83, 20, 197, stroke) +
          r(-5, 99, 10, 99, light) +
          c(0, 250, 6, deck),
      )
    }
    near += seq(25, (i) => r(i * 124 + 6, 378, 84, 5, i % 3 ? deck : light))
  }
  if (n === 14 || n === 15) {
    for (const x of [255, 804, 1180, 1820, 2250, 2777])
      near += g(
        x,
        0,
        line('M-40 0v135q0 50 42 50h61q34 0 34 31v155', stroke, 43) +
          line('M-40 0v135q0 50 42 50h61q34 0 34 31v155', n === 14 ? '#bf8265' : '#598194', 31) +
          r(-66, 82, 52, 21, trim) +
          r(68, 303, 56, 21, trim) +
          r(-59, 110, 37, 42, light, 9) +
          r(-81, 253, 141, 123, trim) +
          seq(3, (j) => r(-76, 260 + j * 35, 130, 31, deck) + r(-35, 267 + j * 35, 42, 10, light)),
      )
  }
  if (n === 11 || n === 6 || n === 10) {
    for (const x of [178, 746, 1150, 1850, 2254, 2822])
      near += suspended(
        x,
        0,
        line('M0 0V73', stroke, 6) +
          line('M-41 94Q0 27 41 94Z', stroke, 5, n === 10 ? '#f88851' : trim) +
          r(-40, 95, 80, 9, light) +
          line('M-38 104L-129 397H129L38 104Z', 'none', 0, url('wash')),
        'lamp', Math.round(x / 100),
      )
    if (n === 11)
      near += g(
        1500,
        81,
        r(-124, -42, 248, 84, stroke, 32) +
          line('M-100 0h44l-12-10m12 10-12 10m129-10h42', light, 6) +
          c(-12, 0, 29, '#fd7f94') +
          c(17, -3, 23, light),
      )
  }
  if (n === 13) {
    for (const x of [325, 1134, 1880, 2638])
      near += g(
        x,
        387,
        line('M-68 0L0 -121L74 0', stroke, 16) +
          line('M-68 0L0 -121L74 0', deck, 9) +
          `<g transform="rotate(${x > 1500 ? 27 : -27} 0 -151)">${line('M-103-184Q-11-47 103-184Z', trim, 7, '#b1b2d8')}${line('M0-123V-220', trim, 9)}${c(0, -222, 11, light)}</g>`,
      )
  }
  art += `<g class="orbitDepth">${far}</g>${skyLayer(wide, n === 12)}<g class="middleDepth">${middle}</g><g class="skyRain"/>${near}${r(0, 400, 3000, 161, url('deck'), 0)}`
  art +=
    seq(26, (i) => line(`M${i * 120} 400l${(i - 12.5) * 26} 161`, stroke + '66', 3)) +
    line('M0 445H3000M0 511H3000', stroke + '77', 3) +
    r(0, 399, 3000, 5, light + '99', 0)
  art += seq(23, (i) => oval(i * 137, 417 + rand(39), 15 + rand(39), rand(4) + 1, light + '20'))
  return `<svg class="scenery" aria-hidden="true" viewBox="${wide ? '0 0 3000' : '900 0 1200'} 560" preserveAspectRatio="none">${art}</svg>`
}

let skyTimer
function setSky() { nimboSky.update() }
function roomAnchors(room, bot) {
  const used = bot.items.filter(o=>!isAnimal(o.kind)&&![22,25].includes(o.kind)).map(o=>o.x)
  const types = podFixtures[room] || podFixtures[0]
  const fixtures = types.map((k, i) => {
    const offset=((room*7+i*3)%11-5)*.008
    const spots = i ? [.645+offset,.731,.828,.936] : [.355+offset,.269,.172,.064]
    const x = spots.find((x) => used.every((u) => Math.abs(u - x) > 0.037)) ?? spots[0]
    return { kind: k, x, y: 0.795 }
  })
  return fixtures.filter((f) => !bot.removedFixtures?.[room]?.includes(f.kind) && !bot.items.some((o) => o.kind === f.kind))
}

// Continuous 3000-unit world space. The sky and tide are updated by the shared clock.
function wildHorizon(n, wide, id, rand) {
  const [zenith, horizon, distance, ground, shade, sparkle] = [
    ['#456bb2','#ffddb1','#8da6d7','#87b7b0','#3d666f','#e3ffff'],
    ['#7a8aba','#fbdece','#b3bcde','#eaf7ff','#92afdc','#ffffff'],
    ['#2aaee4','#ffe4ac','#5ba8a3','#ffe8a6','#ecaa68','#fff7d5'],
    ['#3d9bd0','#c8ffff','#7ab2df','#b2f3ff','#3e94c6','#efffff'],
    ['#0f345c','#73bad1','#5893c4','#d0f9ff','#6295bd','#ffffff'],
    ['#32828a','#ffdf81','#489484','#a6bb59','#405c36','#fffeb3'],
    ['#2787b4','#b1ffe2','#54ad99','#70b868','#195852','#caffa0'],
    ['#23a5c5','#f9ea9a','#59a280','#b2bd66','#35684e','#f6ea95'],
    ['#ed7772','#ffdf99','#e08469','#ffcf80','#bd6850','#fff2c7'],
    ['#885eac','#ffc886','#df9762','#f7be69','#b26d4b','#ffe3aa'],
    ['#5789c4','#ffdad9','#9caff1','#a2cde1','#5d7297','#ffffff'],
    ['#251d53','#df548d','#643e94','#524175','#1f2648','#6bfffa'],
  ][n-17]
  const ink='#192445', path=(d,c,stroke='none',w=1)=>`<path d="${d}" fill="${c}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
  const paint=k=>'url(#'+id+k+')'
  const r=round,g=group,p=point
  const layer=(cls,art)=>`<g class="${cls}">${art}</g>`
  const peak=(x,y,w,c,snow)=>g(x,y,path(`M-${w} 430L-${w*.48} 104L0 0L${w*.7} 190L${w} 430Z`,c)+path(`M0 0L${w*.7} 190L${w} 430H${w*.36}L-13 104Z`,'#24326a3d')+(snow?path(`M-${w*.48} 104L0 0L${w*.41} 111L${w*.18} 83L7 117L-19 63Z`,'#ebfbff'):''))
  const pine=(frost)=>r(-9,-70,18,70,'#493747')+seq(3,i=>g(0,-i*43,path('M-54-39L0-133L54-39Q0-25-54-39Z',frost?'#346383':'#176357')+(frost?path('M-44-55L0-133L43-57L14-68L-4-50L-15-64Z','#edf8ff'):''),1-i*.17))
  const palm=()=>path('M-15 0Q-6-88 38-172Q16-51 8 0Z','#996343',ink,4)+g(36,-166,layer('frondSway',seq(7,k=>`<path d="M0 0Q26-63 116-17Q62-19 52-6L42-19L42-5Z" fill="${k%2?'#21865b':'#51bd71'}" stroke="#154859" stroke-width="3" transform="rotate(${k*47} 0 0)"/>`)+p(0,0,13,'#78412b')))
  const mask=(color)=>r(-45,-59,90,61,color,14)+[-20,20].map(x=>p(x,-33,17,'#342b43')+p(x,-33,12,'#ffc450')+p(x,-33,5,'#402840')).join('')+path('M-10-12Q0-4 10-12','none',ink,5)
  let far='',mid='',front='',accent=''
  let art=`<defs>${gradient(id+'sky',zenith,horizon)}${gradient(id+'land',ground,shade)}${gradient(id+'light','#00ffff00','#42ffe7ae','#b6fa9b','#ac8bff00')}${gradient(id+'ocean','#2177ab','#2fe2d7')}</defs>`+r(0,0,3000,560,paint('sky'),0)+skyLayer(wide)
  if(n===21)art+=`<g class="polarCurtain" opacity="0">${layer('polarWind',seq(3,i=>g(-200,i*34,path(`M0 76${seq(10,()=> 'q85-82 170 0t170 0')}v73${seq(10,()=> 'q-85 75-170 0t-170 0')}Z`,paint('light')))))}</g>`
  far+=seq(17,i=>peak(i*215-170,140+rand(125),230+rand(170),distance,n<22&&n!==19))
  if([17,18,20,21].includes(n)){
    mid+=seq(11,i=>peak(i*310-44,(n===17?64:183)+rand(99),n===20?122:216,n===20?'#44afc6':'#597fa2',true))
    if(n===17){
      mid+=path('M-140 30L3140 164','none',ink,5)+layer('skyLift',seq(7,i=>g(550*i-174,29+i*22.5,path('M0 0V21','none',ink,6)+r(-46,20,92,55,'#eb533c',17)+r(-39,26,78,25,'#173459',9)+r(-7,23,10,47,'#ffd582'))))
    }
    if(n===18) mid+=seq(7,i=>g(i*490+54,408,layer('frostSmoke',p(41,-138,15,'#ffffff90')+p(47,-166,21,'#ffffff77'))+r(-77,-100,154,100,'#b85443')+r(29,-147,24,80,'#934b52')+path('M-97-84L0-159L97-84Z','#525577','#edfcff',12)+r(-13,-49,30,50,'#643452')+[-49,49].map(x=>r(x-14,-65,30,31,'#ffde81')).join('')))
    if(n<=18)front+=seq(16,i=>g(i*216-50,407,pine(n===18),.48+rand(.72)))
    else {
      mid+=r(-180,297,3360,123,paint('ocean'),0)+layer('bayTide',seq(15,i=>g(i*230-58,350+rand(44),path('M-77 0L-47-46L-20-32L13-71L63-14L67 0Z','#9ae7f0','#c2fbff',4)+path('M13-71L25-17L60-14Z','#72b2de'))))
      if(n===21)front+=seq(4,i=>g(i*800+334,406,path('M-78 0a78 78 0 0 1 156 0Z','#d4eaff','#5793bf',5)+path('M-60-42H60M-73-20H73M0-78V-43','none','#a2c5e0',4)+r(-19,-34,38,34,'#315888',14)))
    }
  }
  if(n===19){
    mid+=layer('bayTide',r(-170,230,3360,200,paint('ocean'),0)+layer('bayRipple',seq(45,i=>r(-120+rand(3340),255+rand(121),12+rand(64),3,'#e1fffba0')))+path('M-120 367'+seq(24,()=>'q37 13 74 0t74 0')+'v75H-120Z',ground,'#f9ffff',7))
    mid+=g(1440,284,layer('bayRipple',path('M-42 0H43L30 15H-30Z','#af4445')+path('M0-72V-5H-36Z','#fffbe7')+path('M9-53V-5H37Z','#ff845f')))
    front+=seq(8,i=>g(i*450-62,411,palm(),.9+rand(.55)))
  }
  if(n>=22&&n<=24){
    mid+=seq(28,i=>g(i*135-110,400,pine(false),.7+rand(.94)))
    if(n===22)mid+=seq(13,i=>g(i*274-94,401,r(-34,-458,68,470,'#6a3a39',21)+r(-23,-453,11,410,'#bb694e')+path('M0-180Q87-198 105-305','none','#603940',23)+p(108,-288,72,'#3b884a')+p(-34,-340,97,'#64aa5a')+r(-7,-145,24,39,'#3c292f',12)))
    if(n===23)mid+=seq(4,i=>g(i*885-60,406,path('M-198 0L-143-193Q0-231 139-202L188 0Z','#30655b')+r(-60,-206,113,199,'#6bdeed')+layer('waterRush',seq(6,k=>r(-50+k*17,-197+rand(44),6,86+rand(54),'#fff9')))+p(0,-17,64,'#acfff7')))
    if(n===24)mid+=seq(4,i=>g(i*920-356,405,seq(9,k=>r(-212+k*19,-22*(k+1),424-k*38,24,k%2?'#b39c5d':'#dac482',4))+maskAt()+path('M-38 0L-21-185H21L38 0Z','#736547')+seq(13,j=>r(-35+j,-j*14,70-j*2,5,'#e4d391'))))
    front+=seq(15,i=>g(i*230-82,407,n===22?pine(false):palm(),.38+rand(.62)))
    accent=layer('frostSmoke',seq(31,()=>p(rand(3000),180+rand(184),2+rand(3),'#fff795')))
  }
  function maskAt(){return g(0,-197,mask('#dfa954'),1.55)}

  if(n===25||n===26) {
    mid+=seq(10,i=>g(i*360-140,422,path('M-279 0Q-48-165 277 0Z',i%2?'#eea756':'#efa063')))
    if(n===25) {
      mid+=seq(7,k=>g(k*520,389,path('M-136 0L-95-71L-80-161H14L64-150L83-50L160 0Z','#ad534a')+path('M-84-125H66M-89-84H75','none','#f18b60',13)))
      front+=seq(14,k=>g(240*k-10,408,path('M0 0V-115M0-51Q-47-51-47-84M0-73Q34-73 34-103','none','#267364',24)+p(0,-129,9,'#ff577a'),.63+rand(.9)))
      accent=layer('tumbleAcross',seq(4,k=>g(k*890-90,402,layer('tumbleSpin',seq(5,j=>`<ellipse rx="23" ry="9" stroke="#92532f" stroke-width="3" fill="none" transform="rotate(${j*36})"/>`)))))
    } else {
      mid+=seq(5,i=>g(i*705+110,410,path('M-238 0L0-286L236 0Z','#edb555')+path('M0-286L236 0H44Z','#985446')+path('M-32-248L0-286L32-248Z','#fff2ab')+seq(6,k=>r(-34-k*26,-240+40*k,59+k*28,5,'#c28244'))+g(-32,-5,mask('#dc9844'),1.58)))
      front+=seq(7,k=>g(k*503+156,410,r(-14,-126,28,125,'#bb773b')+path('M-16-126L0-156L16-126Z','#ffe17b')))
    }
  }
  if(n>=27){
    const dark=n===28
    const light=dark?'#39fff1':'#fff79d'
    mid+=seq(29,k=>{
      const h=100+rand(235),w=69+rand(63),tone=dark?['#25294b','#422d63','#333960']:['#97cde0','#69a4cf','#7e8fc9']
      return g(k*119-132,406-h,r(0,0,w,h,tone[k%3],k%2?25:4)+r(10,-11,w-20,14,light)+r(w*.63,6,w*.23,h,'#15134333')+
        seq(6,j=>r(8,19+j*h*.14,w-20,6,dark?(j%3?'#af82ee':'#75dfff'):'#d9ffff'))+
        (k%3?'':r(32,-55,6,47,tone[1])+p(35,-55,7,'#ff668d')))
    })
    mid+=layer('cityGlow',seq(20,i=>g(i*163,308-rand(170),r(-14,0,45,91,'#302f52')+seq(3,k=>path(`M-3 ${17+k*26}h19l-13 12h16`,'none',k%2?light:'#ff62bc',4)))))
    const cab=r(-41,-12,82,24,dark?'#ff487c':'#fdf7e4',13)+r(-23,-24,42,18,'#174169',8)+r(-85,-4,45,6,light)
    mid+=layer('tumbleAcross',seq(5,k=>g(k*735-218,108+46*(k%3),cab)))
    front+=path('M0 335Q820 263 1758 338T3000 334','none',ink,12)+path('M0 335Q820 263 1758 338T3000 334','none',light,4)+seq(19,k=>r(k*171,357,9,47,ink))
  }
  art+=layer('orbitDepth',far)+layer('middleDepth',mid)+front+r(0,400,3000,164,paint('land'),0)
  art+=seq(76,i=>r(rand(2990),402+rand(150),4+rand(48),1+rand(3),i%3?sparkle+'52':shade+'70'))
  art+=accent+'<g class="skyRain"/>'
  return `<svg class="scenery" aria-hidden="true" viewBox="${wide?'0 0 3000':'900 0 1200'} 560" preserveAspectRatio="none">${art}</svg>`
}
