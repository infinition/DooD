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
 const entries=Array.from(heads,(head,i)=>{
  const face=head.querySelector('.peeker'),svg=face.querySelector('.toon')
  fitPortrait(svg)
  return {head,face,svg,eyes:svg.querySelectorAll('.pupil'),bot:state.bots[i]}
 })
 let focus,frame=0,cursor,until=0
 function greet(entry){
  if(focus===entry)return
  if(focus){
   focus.head.classList.remove('engaged')
   focus.animation?.cancel()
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
  if(!bot.sleep){
   svg.querySelector('.eyes')?.animate([{transform:'scaleY(1)'},{transform:'scaleY(.08)',offset:.21},{transform:'scaleY(1.16)',offset:.56},{transform:'scaleY(1)'}],{duration:285})
   svg.querySelector('.arm')?.animate([{transform:'rotate(0)'},{transform:'rotate(39deg)'}],{duration:140,direction:'alternate',iterations:4})
  }
  until=performance.now()+duration
 }
 function paint(){
  frame=0
  if(!entries[0]?.head.isConnected||!cursor)return
  const {x,y}=cursor
  const distance=state.leftEdge?x:innerWidth-x
  const slot=$('.heads').getBoundingClientRect()
  const i=Math.floor((y-slot.top)*entries.length/slot.height)
  greet(distance>=0&&distance<=112?entries[i]:undefined)
  if(state.reduce)return
  for(const entry of entries){
   if(entry.bot.sleep)continue
   const active=entry===focus
   const center=slot.top+(entries.indexOf(entry)+.5)*slot.height/entries.length
   entry.face.style.setProperty('--lift',clamp((y-center)*.062,-3,3)+'px')
   entry.face.style.setProperty('--lean',active?clamp((y-center)*.1,-5,5)+'deg':'0deg')
   aim(entry.eyes,x,y,active?11:5,active?27:62)
  }
  if(performance.now()<until)frame=requestAnimationFrame(paint)
 }
 const look=(x,y)=>{
  cursor={x,y}
  if(!frame)frame=requestAnimationFrame(paint)
 }
 window.edgeLook=look
 $('.heads').onpointermove=e=>look(e.clientX,e.clientY)
 $('.heads').onpointerleave=()=>{cursor=null;greet(null)}
 if(Number.isFinite(firstX))look(firstX,firstY)
 else {
  const hovered=entries.find(e=>e.head.matches(':hover'))
  if(hovered){const box=hovered.head.getBoundingClientRect();look(box.left+box.width/2,box.top+box.height/2)}
 }
}
