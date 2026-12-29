'use strict'

// A short, in-memory transcript scoped to the current room and visit.
const recap = (() => {
  let scope='', rows=[], hide, area, panel
  const lifetime=5*60*1000
  function leave(){
    clearTimeout(hide)
    clearTimeout(area?.fade)
    area?.remove()
    area=panel=null
    if(!['home','pods'].includes(page)||state.chatOnly){scope='';rows=[]}
  }
  function prune(){
    const now=Date.now()
    rows=rows.filter(r=>now-r.at<lifetime&&byID(r.id)).slice(-24)
  }
  function mount(frame){
    if(isPet||isWidget||isEdge||!['home','pods'].includes(page))return
    const key=JSON.stringify([page,page==='pods'?current().id:null,page==='pods'?current().room:state.common,currentVisit()?.key])
    if(scope!==key)rows=[]
    scope=key
    prune()
    area=document.createElement('aside')
    area.className='recap'
    area.hidden=!rows.length
    area.innerHTML=`<button type="button" class="recapHandle" aria-expanded="false" aria-label="${esc(t('sceneRecap'))}" title="${esc(t('sceneRecap'))}">${icon('chat')}</button><section hidden><div class="recapTitle"><strong>${esc(t('sceneRecap'))}</strong><button class="forgetLines" type="button" aria-label="${esc(t('sceneClear'))}" title="${esc(t('sceneClear'))}">${icon('erase')}</button><button type="button" class="hideLines" aria-label="${esc(t('close'))}">${icon('close')}</button></div><div class="recapList" tabindex="0" role="log" aria-label="${esc(t('sceneRecap'))}"></div></section>`
    frame.append(area)
    const handle=area.querySelector('.recapHandle'), sheet=area.querySelector('section')
    panel=area.querySelector('.recapList')
    function open(value){
      clearTimeout(hide)
      if(value){
        prune()
        if(!rows.length){area.hidden=true;return}
        if(!sheet.hidden)return
      }
      sheet.hidden=!value
      handle.setAttribute('aria-expanded',String(value))
      if(value)paint(true)
    }
    area.onpointerenter=e=>{if(e.pointerType==='mouse')open(true)}
    area.onpointerleave=e=>{
      if(e.pointerType!=='mouse')return
      hide=setTimeout(()=>{if(area.contains(document.activeElement))document.activeElement.blur();open(false)},210)
    }
    handle.onclick=()=>{open(true);if(!sheet.hidden)panel.focus({preventScroll:true})}
    area.onfocusout=e=>{if(!area.contains(e.relatedTarget))open(false)}
    area.querySelector('.hideLines').onclick=()=>{handle.focus();open(false)}
    area.querySelector('.forgetLines').onclick=()=>{rows=[];panel.replaceChildren();open(false);area.hidden=true}
    area.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();handle.focus();open(false)}}
    area.onwheel=e=>e.stopPropagation()
    area.onpointerdown=e=>e.stopPropagation()
  }
  function paint(bottom){
    if(!panel||panel.closest('section').hidden)return
    const previous=panel.scrollTop
    const clock=new Intl.DateTimeFormat(state.lang,{hour:'2-digit',minute:'2-digit'})
    panel.innerHTML=rows.map(({id,text,at})=>{
      const b=byID(id)
      if(!b)return ''
      return `<article><strong>${esc(b.name)}</strong><time>${esc(clock.format(at))}</time><p>${esc(text)}</p></article>`
    }).join('')
    panel.scrollTop=bottom?panel.scrollHeight:previous
  }
  function add(a,line){
    if(!area?.isConnected||!a?.bot||!line?.trim()||!visible)return
    const text=line.trim(), id=a.bot.id, at=Date.now(), last=rows.at(-1)
    if(last?.id===id&&last.text===text&&at-last.at<12000)return
    rows.push({id,text,at})
    prune()
    area.hidden=false
    area.classList.remove('hint')
    area.classList.add('hint')
    clearTimeout(area.fade)
    area.fade=setTimeout(()=>area?.classList.remove('hint'),7000)
    if(!panel.closest('section').hidden)paint(panel.scrollHeight-panel.clientHeight-panel.scrollTop<20)
  }
  return {leave,mount,add}
})()
const readTime = text => clamp(2800+Array.from(text).length*63,4500,16000)
