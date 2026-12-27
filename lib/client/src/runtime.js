// Shared client runtime set by apply(); components never close over the plugin context.
export const runtime = { ctx: null, t: (key) => key }

// Resolve a fresh binding for every action. A conversation can be released
// while Studio is open, and a standalone client may have no session service.
export function studioSession(sessionId) {
  if (!sessionId) return null
  try {
    return runtime.ctx?.get?.('sessions')?.binding?.(sessionId)?.session || null
  } catch (_) {
    return null
  }
}

export async function queueStudioPrompt(sessionId, text) {
  const session = studioSession(sessionId)
  if (typeof session?.prompt !== 'function') {
    return { ok: false, error: 'Main chat is unavailable. Open this design from a conversation.' }
  }
  try {
    const result = await session.prompt([{ type: 'text', text }], 'queue')
    if (result?.ok === true) return { ok: true }
    const reason = result?.error?.message || result?.error?.code || 'unknown error'
    return { ok: false, error: 'Main chat rejected the request (' + reason + ').' }
  } catch (error) {
    return { ok: false, error: 'Could not send to main chat (' + String(error?.message || error) + ').' }
  }
}
