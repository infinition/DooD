'use strict'
// Fit the actual drawing, including hand-made parts outside the original viewBox.
function fitPortrait(svg) {
 if(!svg)return
 const bounds=svg.getBBox()
 const width=Math.max(192,bounds.width+18,bounds.height+18)
 const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2
 if(Number.isFinite(width)&&bounds.width)svg.setAttribute('viewBox',`${cx-width/2} ${cy-width/2} ${width} ${width}`)
}
// Measure the eyes in the original drawing before turning the portrait sideways.
// The bottom of the viewBox then coincides with the physical edge on either side.
function fitEyePeek(svg) {
  const eyes = svg.querySelector('[data-rig="eyes"] .eyes')
  svg.classList.add('measuring')
  try {
    const bounds = svg.getBBox()
    let bottom = 125
    if (eyes) {
      const box = eyes.getBBox()
      const root = svg.getCTM()
      const pose = eyes.getCTM()
      if (root && pose && box.width && box.height) {
        const matrix = root.inverse().multiply(pose)
        const corners = [box.x, box.x + box.width].flatMap((x) =>
          [box.y, box.y + box.height].map((y) => new DOMPoint(x, y).matrixTransform(matrix).y),
        )
        bottom = Math.max(...corners)
      }
    }
    const cut = bottom + 6
    const top = Math.min(bounds.y - 6, cut - 102)
    svg.setAttribute('viewBox', `${bounds.x - 6} ${top} ${bounds.width + 12} ${cut - top}`)
    svg.setAttribute('preserveAspectRatio', 'xMidYMax meet')
  } finally {
    svg.classList.remove('measuring')
  }
}
function wireEdge(heads,firstX,firstY){
 const list=$('.heads')
 const pull=$('.pull')
 const entries=Array.from(heads,(head,i)=>{
  const face=head.querySelector('.peeker'),svg=face.querySelector('.toon')
  fitPortrait(svg)
  const bot=(head.dataset.botId&&byID(head.dataset.botId))||state.bots[i]
  return {head,face,svg,eyes:svg.querySelectorAll('.pupil'),bot}
 })
 let focus,frame=0,cursor,until=0
 function updateFade(){
  if(!list)return
  const maxScroll=list.scrollHeight-list.clientHeight
  list.classList.toggle('fadeTop',maxScroll>4&&list.scrollTop>4)
  list.classList.toggle('fadeBottom',maxScroll>4&&list.scrollTop<maxScroll-4)
 }
 function greet(entry){
  if(focus===entry)return
  if(focus){
   focus.head.classList.remove('engaged')
   focus.animation?.cancel()
   focus.pet?.remove()
   focus.pet=null
   focus.neighbor?.cancel()
   focus.grip?.cancel()
   focus.face.style.removeProperty('--lean')
   focus.face.style.removeProperty('--lift')
   for(const p of focus.eyes)p.style.transform=''
  }
  focus=entry
  if(!entry)return
  const {head,face,bot,svg}=entry
  head.classList.add('engaged')
  if(state.reduce)return
  const direction=state.leftEdge?-1:1
  const [angle,lift,duration]=bot.sleep?[3,2,520]:[[9,6,420],[-7,3,510],[12,8,355],[-9,5,590]][bot.mood]
  entry.animation=svg.animate([
   {transform:'scale(1)'},
   {transform:'translateY(3%) scale(1.05,.91)',offset:.15},
   {transform:`translateY(-${lift}%) scale(.98,1.04) rotate(${direction*angle}deg)`,offset:.49},
   {transform:'translateY(1%) scale(1.02,.98)',offset:.82},
   {transform:'none'}],{duration,easing:'ease-out'})
  if(bot.sleep){
    svg.querySelector('.eyes')?.animate([{scale:'1 .04'},{scale:'1 .95'},{scale:'1 .69'}],{duration:420})
  }else{
   const partner=entries[entries.indexOf(entry)+(entries.indexOf(entry)===entries.length-1?-1:1)]
   if(partner&&!partner.bot.sleep && !lowPowerMode){
     const dir=entries.indexOf(partner)>entries.indexOf(entry)?-1:1
     entry.neighbor=partner.face.animate([{translate:'0px'},{translate:`${-9*direction}px ${dir*7}px`},{translate:'0px'}],{duration:720,delay:260,easing:'ease-in-out'})
   }
   const companion=bot.items?.find(o=>isAnimal(o.kind))
   if(companion&&!lowPowerMode&&Math.random()<.31){
     const pet=entry.pet=document.createElement('span')
     pet.className='edgeCompanion'
     pet.setAttribute('aria-hidden','true')
     pet.innerHTML=prop(companion.kind,false,companion)
     head.prepend(pet)
     const show=pet.animate([{translate:direction*36+'px',opacity:0},{translate:'0px',opacity:1,offset:.22},{translate:'0px',opacity:1,offset:.77},{translate:direction*36+'px',opacity:0}],{duration:2000,delay:300,fill:'backwards',easing:'ease-in-out'})
     show.onfinish=()=>pet.remove()
   }
   svg.querySelector('.eyes')?.animate([{transform:'scaleY(1)'},{transform:'scaleY(.08)',offset:.21},{transform:'scaleY(1.16)',offset:.56},{transform:'scaleY(1)'}],{duration:285})
   svg.querySelector('.arm')?.animate([{transform:'rotate(0)'},{transform:'rotate(39deg)'}],{duration:140,direction:'alternate',iterations:4})
  }
  until=performance.now()+duration
 }
 function paint(){
  frame=0
  if(!entries[0]?.head.isConnected||!cursor||!list)return
  const {x,y,fast}=cursor
  const distance=state.leftEdge?x:innerWidth-x
  const slot=list.getBoundingClientRect()
  const inStrip=distance>=0&&distance<=112&&y>=slot.top&&y<=slot.bottom
  let hit
  for(const entry of entries){
   const box=entry.head.getBoundingClientRect()
   if(inStrip&&y>=box.top&&y<=box.bottom){hit=entry;break}
  }
  greet(hit)
  if(hit&&!state.reduce&&fast&&!hit.bot.sleep&&performance.now()>(hit.catchAt||0)){
    cursor.fast=false
    hit.catchAt=performance.now()+620
    const hand=hit.svg.querySelector(state.leftEdge?'[data-rig="rightArm"] .arm':'[data-rig="leftArm"] .arm')
    hit.grip=hand?.animate([{transform:'none'},{transform:'rotate(-14deg)',offset:.18},{transform:'rotate(62deg) translateX(-8px) scale(1.3)',offset:.41},{transform:'rotate(26deg)',offset:.73},{transform:'none'}],{duration:545,easing:'ease-out'})
  }
  if(pull){
   const pbox=pull.getBoundingClientRect()
   const onPull=distance>=0&&distance<=112&&y>=pbox.top&&y<=pbox.bottom
   pull.classList.toggle('engaged',onPull)
  }
  if(state.reduce)return
  for(const entry of entries){
   if(entry.bot.sleep&&entry!==focus)continue
   const box=entry.head.getBoundingClientRect()
   if(box.bottom<slot.top-40||box.top>slot.bottom+40)continue
   const active=entry===focus
   const center=box.top+box.height/2
   entry.face.style.setProperty('--lift',clamp((y-center)*.062,-3,3)+'px')
   entry.face.style.setProperty('--lean',active?clamp((y-center)*.1,-5,5)+'deg':'0deg')
   aim(entry.eyes,x,y,active?11:5,active?27:62)
  }
  if(performance.now()<until)frame=requestAnimationFrame(paint)
 }
 const look=(x,y)=>{
  const at=performance.now()
  cursor={x,y,at,fast:cursor&&at-cursor.at<100&&Math.hypot(x-cursor.x,y-cursor.y)>Math.max(14,(at-cursor.at)*.88)}
  if(!frame)frame=requestAnimationFrame(paint)
 }
 window.edgeLook=look
 list.onpointermove=e=>look(e.clientX,e.clientY)
 if(pull)pull.onpointermove=e=>look(e.clientX,e.clientY)
 app.onpointerleave=()=>{cursor=null;greet(null);pull?.classList.remove('engaged')}
 list.onscroll=()=>{updateFade();if(cursor&&!frame)frame=requestAnimationFrame(paint)}
 updateFade()
 if(Number.isFinite(firstX))look(firstX,firstY)
 else {
  const hovered=entries.find(e=>e.head.matches(':hover'))
  if(hovered){const box=hovered.head.getBoundingClientRect();look(box.left+box.width/2,box.top+box.height/2)}
 }
}
