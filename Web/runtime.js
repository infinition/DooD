'use strict'
// Set a single adapter at startup. The simulator never opens a connection.
function simulationAdapter({ translate, botFor, enqueue }) {
  return {
    dispatch(request, emit) {
      if (request.kind === 'mission') {
        enqueue(request)
        emit({
          type: 'accepted',
          from: request.members[0],
          text: translate(request.due > request.created ? 'plannedMsg' : 'newMission'),
        })
        return
      }
      for (const id of request.members) {
        emit({ type: 'message', from: id, text: translate('mock' + botFor(id).mood) })
      }
    },
  }
}

// One instance per in-flight request. Session bindings are scoped to a thread and a bot.
// Encoding is deliberately limited to conversational text. Room contents stay on the Mac.
function laRucheExchange(request, from, session, emit) {
  if (request.kind !== 'conversation' || !request.members.includes(from)) return null
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
  if (session && !uuid.test(session)) return null
  let ended = false
  return {
    message: { type: 'message', text: request.text, ...(session ? { session_id: session } : {}) },
    receive(frame) {
      if (ended || !frame || typeof frame !== 'object') return
      if (session && frame.session_id && frame.session_id !== session) return
      if (frame.type === 'session') {
        if (!session && uuid.test(frame.session_id)) {
          session = frame.session_id
          emit({ type: 'session', from, session })
        }
        return
      }
      if (!session && frame.type !== 'error') return
      if (frame.type === 'token' && typeof frame.text === 'string')
        emit({ type: 'token', from, text: frame.text })
      if (frame.type === 'tool_call') emit({ type: 'activity', from })
      if (['error', 'done', 'stopped'].includes(frame.type)) {
        ended = true
        emit({ type: frame.type, from })
      }
    },
  }
}

function collectReply(thread, request, event, translate) {
  if (thread?.id !== request.session || (event.from && !request.members.includes(event.from))) return false
  if (event.type === 'session') {
    thread.sessions ??= {}
    thread.sessions[event.from] = event.session
    return true
  }
  if (event.type === 'token') {
    const existing = thread.lines.findLast((line) => line.stream === request.id && line.from === event.from)
    if (existing) {
      existing.text += event.text
      return true
    }
  } else if (!['accepted', 'message', 'error', 'stopped'].includes(event.type)) return false
  const text =
    event.type === 'error'
      ? translate('runtimeError')
      : event.type === 'stopped'
        ? translate('stopped')
        : event.text
  thread.lines.push({
    from: event.from,
    text,
    at: Date.now(),
    ...(event.type === 'token' ? { stream: request.id } : {}),
  })
  return true
}
