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
    end,
  }
})()
