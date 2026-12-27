// Studio's Node helpers and device adapters operate on the harness machine.
// A path on another execution host must never be interpreted on this one.
function candidates(sessionId) {
  if (!sessionId) return [];
  const id = String(sessionId);
  return id.startsWith("session-") ? [id] : [id, "session-" + id];
}

export function createSessionProject(ctx) {
  function liveSession(sessionId, caller) {
    if (caller?.session) return { agent: caller, session: caller.session };
    for (const id of candidates(sessionId)) {
      const agent = ctx.get("agents")?.get?.(id);
      const session = agent?.session ?? ctx.get("sessions")?.get?.(id);
      if (session) return { agent, session };
    }
    return null;
  }

  function localWorkingDirectory({ agent, session }) {
    const service = agent?.ctx?.get?.("workingDirectory") ?? ctx.get("workingDirectory");
    if (service?.host?.(session)) {
      throw new Error("Design Studio requires a local execution host. Switch this conversation to the local host.");
    }
    return service;
  }

  function assertLocal(sessionId, agent) {
    const owner = liveSession(sessionId, agent);
    if (owner) localWorkingDirectory(owner);
  }

  function sessionCwd(sessionId, agent) {
    // The header stays at the original directory after workspace-root/change.
    // The projection has the committed directory, including worktree moves.
    const owner = liveSession(sessionId, agent);
    if (owner) {
      const cwd = localWorkingDirectory(owner)?.get?.(owner.session) ?? owner.session.header?.cwd;
      if (cwd) return cwd;
    }

    // A registered conversation may be saved but have no live Agent.
    for (const id of candidates(sessionId)) {
      const registry = ctx.get("workspaceRegistry");
      const workspace = registry?.resolveBySession?.(id);
      if (workspace?.defaultEnvironmentId) {
        return registry.environments.mainDirectory(workspace.defaultEnvironmentId);
      }
    }
    return null;
  }

  function findParentAgent(sessionId) {
    const agents = ctx.get("agents");
    if (!agents) return null;
    let parent;
    if (sessionId) {
      // An ambient initiator can belong to a different conversation. Never
      // redirect a stale explicit request to the only other open chat.
      const ids = candidates(sessionId);
      for (const id of ids) {
        parent = agents.get?.(id);
        if (parent) break;
      }
      if (!parent) parent = agents.list?.().find(a => ids.includes(a?.id));
    } else {
      parent = agents.currentInitiator?.();
      if (!parent) {
        const roots = (agents.list?.() ?? []).filter(a => a?.session && a.session.header?.origin !== "subagent");
        if (roots.length === 1) parent = roots[0];
      }
    }
    if (!parent) return null;
    assertLocal(parent.id, parent);
    return parent;
  }

  return { assertLocal, sessionCwd, findParentAgent };
}
