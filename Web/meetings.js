'use strict'

const meetings = (() => {
  let current = null
  function query(op, args = {}) {
    const id = newID()
    if (bridge)
      return new Promise((resolve) => {
        pendingTools.set(id, (result) => {
          pendingTools.delete(id)
          resolve(result)
        })
        post('meetingArchive', JSON.stringify({ id, op, ...args }))
      })
    try {
      const key = 'meet:' + args.room
      const get = (k) => JSON.parse(localStorage.getItem(k) || 'null')
      if (op === 'append') {
        const lines = get(key)?.lines || []
        lines.push(args.line)
        localStorage.setItem(key, JSON.stringify({ info: args.info, lines }))
      }
      if (op === 'delete') localStorage.removeItem(key)
      const all =
        op === 'list'
          ? Object.keys(localStorage)
              .filter((k) => k.startsWith('meet:'))
              .map((k) => get(k).info)
              .sort((a, b) => b.at - a.at)
          : op === 'read'
            ? get(key)?.lines || []
            : []
      const start = args.offset || 0
      return Promise.resolve({ ok: true, rows: all.slice(start, start + 40), more: all.length > start + 40 })
    } catch {
      return Promise.resolve({ ok: false })
    }
  }
  function begin() {
    current ??= { room: newID(), at: Date.now(), people: {}, keep: state.keepMeet !== false }
    for (const id of meetInvited) current.people[id] = byID(id)?.name
    current.topic = meetTopic.trim()
  }
  function record(entry) {
    historyLog = [...historyLog.slice(-59), entry]
    if (!current?.keep) return
    const { room, at, people, topic } = current
    const { name, mine, text, id } = entry
    query('append', {
      room,
      info: { room, at, people, topic },
      line: { name, mine, text, id, at: entry.at },
    }).then((r) => {
      if (!r.ok) toast(t('failed'))
    })
  }
  function end(clear = false) {
    if (!current) return
    if (typeof activeRuns !== 'undefined' ? activeRuns.get('__meet__')?.meeting === current : activeRun?.meeting === current) {
      stopActiveTurn('__meet__')
    }
    if (clear && current.keep)
      query('delete', { room: current.room }).then((r) => {
        if (!r.ok) toast(t('failed'))
      })
    current = null
    historyLog = []
    if (clear) begin()
  }
  let selectedRoom = null
  function hub() {
    const host = document.querySelector('.meetHub')
    if (!host) return
    const list = host.querySelector('.meetRooms')
    const transcript = host.querySelector('.meetRecord')
    const lobby = host.querySelector('.meetLobbyWrap')
    const create = host.querySelector('.newMeet')
    const fmt = new Intl.DateTimeFormat(state.lang, {dateStyle:'medium',timeStyle:'short'})
    let ticket = 0
    function activate(room) {
      selectedRoom = room
      ticket++
      lobby.hidden = !!room
      transcript.hidden = !room
      create.setAttribute('aria-pressed',String(!room))
      for(const row of list.querySelectorAll('[data-room]'))
        row.setAttribute('aria-pressed',String(row.dataset.room === room?.room))
    }
    create.onclick = () => {
      activate(null)
      host.querySelector('#meetTopicInput')?.focus()
    }
    async function rooms(offset = 0) {
      const result = await query('list',{offset})
      if(!host.isConnected) return
      if(!result.ok) { list.textContent = t('failed'); return }
      if(!offset && !result.rows.length) list.textContent = t('meetEmpty')
      list.querySelector('.moreCalls')?.remove()
      for(const row of result.rows) {
        const node = document.createElement('button')
        node.type = 'button'
        node.dataset.room = row.room
        const people = Object.keys(row.people).map(byID).filter(Boolean).slice(0,3)
        node.innerHTML = `<span class="meetFaces">${people.map(b=>creature(b)).join('') || icon('group')}</span>
          <span><strong>${esc(row.topic || Object.values(row.people).join(', ') || t('meet'))}</strong><small>${esc(fmt.format(row.at))}</small></span>`
        node.setAttribute('aria-pressed',String(selectedRoom?.room===row.room))
        node.onclick = () => read(row)
        list.append(node)
      }
      if(result.more) more(list,()=>rooms(offset+40))
    }
    function more(parent, fn) {
      const el = document.createElement('button')
      el.className = 'chipBtn moreCalls'
      el.textContent = t('meetMore')
      el.onclick = () => { el.disabled = true; fn() }
      parent.append(el)
    }
    async function read(call, offset = 0) {
      if(!offset) {
        activate(call)
        transcript.innerHTML = `<div class="meetRecordHead"><div><h3>${esc(call.topic||t('meet'))}</h3>
          <small>${esc(fmt.format(call.at))} · ${esc(Object.values(call.people).join(', '))}</small></div>
          ${!current?`<button class="reuseCall chipBtn">${icon('group')}${t('meetReuse')}</button>`:''}
          ${current?.room!==call.room?`<button class="deleteCall square" aria-label="${esc(t('delete'))}">${icon('erase')}</button>`:''}</div>
          <div class="recordLines"></div>`
        const reuse = transcript.querySelector('.reuseCall')
        if(reuse) reuse.onclick = () => {
          meetInvited = Object.keys(call.people).filter(byID)
          meetTopic = call.topic || ''
          selectedRoom = null
          render()
        }
        const del = transcript.querySelector('.deleteCall')
        if(del) del.onclick = () => {
          del.className = 'deleteCall danger chipBtn'
          del.textContent = t('meetRemove')
          del.onclick = async () => {
            del.disabled = true
            const result = await query('delete',{room:call.room})
            if(!result.ok) {del.disabled=false;toast(t('failed'));return}
            if(selectedRoom?.room===call.room)selectedRoom=null
            if(host.isConnected)render()
          }
        }
      }
      const token = ++ticket
      const result = await query('read',{room:call.room,offset})
      if(token!==ticket||!host.isConnected)return
      const lines = transcript.querySelector('.recordLines')
      if(!result.ok){lines.textContent=t('failed');return}
      lines.querySelector('.moreCalls')?.remove()
      for(const row of result.rows) {
        const who = row.id && byID(row.id)
        const el = document.createElement('article')
        el.innerHTML = `<div class="meetFaces">${who?creature(who):icon('person')}</div><div><small>${esc(row.mine?t('me'):row.name)} · ${esc(formatMessageTime(row.at))}</small><div class="mdBody">${renderMarkdown(row.text)}</div></div>`
        lines.append(el)
      }
      if(result.more) more(lines,()=>read(call,offset+40))
    }
    if(selectedRoom&&!current) read(selectedRoom)
    else activate(null)
    rooms()
  }
  function browse() {
    const dialog = openSheet(t('meetHistory'), '<div class="pastCalls"></div>')
    const list = dialog.querySelector('.pastCalls')
    const date = new Intl.DateTimeFormat(state.lang, { dateStyle: 'medium', timeStyle: 'short' })
    let ticket = 0
    async function show(call = null, offset = 0) {
      const n = ++ticket
      const result = await query(call ? 'read' : 'list', { room: call?.room, offset })
      if (!dialog.open || n !== ticket) return
      if (!result.ok) {
        list.textContent = t('failed')
        return
      }
      if (!offset) {
        list.innerHTML = call
          ? `<div class="pastHead"><button type="button" class="chipBtn">‹ ${esc(t('meetHistory'))}</button>${current?.room !== call.room ? `<button type="button" class="chipBtn danger">${t('delete')}</button>` : ''}</div><h3>${esc(call.topic || Object.values(call.people).join(', '))}</h3><small>${esc(date.format(call.at))}</small>`
          : `<p>${t(result.rows.length ? 'meetRead' : 'meetEmpty')}</p>`
        if (call) {
          list.querySelector('button').onclick = () => show()
          const remove = list.querySelector('.danger')
          if (remove)
            remove.onclick = () => {
              remove.textContent = t('meetRemove')
              remove.onclick = async () => {
                remove.disabled = true
                if ((await query('delete', { room: call.room })).ok) show()
                else {
                  remove.disabled = false
                  toast(t('failed'))
                }
              }
            }
        }
        dialog.scrollTop = 0
      }
      list.querySelector('.moreCalls')?.remove()
      for (const row of result.rows) {
        const el = document.createElement(call ? 'article' : 'button')
        if (call) {
          el.innerHTML = `<small>${esc(row.mine ? t('me') : row.name)} · ${esc(formatMessageTime(row.at))}</small><div class="mdBody">${renderMarkdown(row.text)}</div>`
        } else {
          const names = Object.values(row.people).join(', ')
          el.className = 'pastRow'
          el.innerHTML = `<strong>${esc(row.topic || names)}</strong><small>${esc(date.format(row.at))}${row.topic ? ' · ' + esc(names) : ''}</small>`
          el.onclick = () => show(row)
        }
        list.append(el)
      }
      if (result.more) {
        const more = document.createElement('button')
        more.className = 'chipBtn moreCalls'
        more.textContent = t('meetMore')
        more.onclick = () => {
          more.disabled = true
          show(call, offset + 40)
        }
        list.append(more)
      }
    }
    show()
  }
  return {
    get current() {
      return current
    },
    begin,
    record,
    browse,
    hub,
    end,
  }
})()
