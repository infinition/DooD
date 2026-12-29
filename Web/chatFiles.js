'use strict'
// Files are local to the unsent draft. Only names are retained in the transcript.
const chatFiles = new Map()
let pendingFiles = null
function pickFiles() {
  if (pendingFiles || !bridge) return
  pendingFiles = draftKey()
  post('pickChatFiles',pendingFiles)
  renderFiles()
}
window.pickedFiles = (key, files, count) => {
  if (key !== pendingFiles) return
  pendingFiles = null
  const previous = chatFiles.get(key) || []
  if(files.length < count || files.length + previous.length > 3) toast(t('fileRejected'))
  if(files.length){
    if (!chatFiles.has(key) && chatFiles.size >= 8) { toast(t('draftLimit')); renderFiles(); return }
    chatFiles.set(key,[...previous,...files].slice(0,3))
  }
  renderFiles()
}
function renderFiles(){
  const target = $('#fileDraft')
  if(!target)return
  const key = draftKey()
  const items = chatFiles.get(key) || []
  target.replaceChildren()
  if(pendingFiles===key)target.textContent=t('readingFiles')
  for(const file of items){
    const button=document.createElement('button')
    button.type='button'
    if(file.jpeg){
      const image=document.createElement('img')
      image.alt=''
      image.src='data:image/jpeg;base64,'+file.jpeg
      button.append(image)
    }
    const label=document.createElement('span')
    label.textContent=file.name+(file.partial?' · '+t('partialFile'):'')
    button.append(label,' ×')
    button.title=t('removeFile')+' · '+file.name
    button.onclick=()=>{
      items.splice(items.indexOf(file),1)
      if(!items.length)chatFiles.delete(key)
      renderFiles()
    }
    target.append(button)
  }
  if(items.length){
    const note=document.createElement('small')
    note.textContent=t('fileNotice')
    target.append(note)
  }
}
