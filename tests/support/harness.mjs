// A tiny virtual filesystem with the exact `fs` contract the plugin uses.
export function makeFs() {
  const files = new Map()
  let rev = 0
  const base = '/work'
  const normalize = (p) => {
    const abs = p.startsWith('/') ? p : base + '/' + p
    const parts = []
    for (const seg of abs.split('/')) {
      if (!seg || seg === '.') continue
      if (seg === '..') parts.pop()
      else parts.push(seg)
    }
    return '/' + parts.join('/')
  }
  const absOf = (p, cwd) => normalize(p.startsWith('/') ? p : (cwd || base) + '/' + p)
  const target = (path) => ({ targetKey: path, displayPath: path })
  const isDir = (path) => [...files.keys()].some((p) => p.startsWith(path + '/'))
  return {
    files,
    async resolve(path, opts) { return target(absOf(path, opts && opts.cwd)) },
    processPath(t) { return t.targetKey },
    contains(parent, child) {
      return child.targetKey === parent.targetKey || child.targetKey.startsWith(parent.targetKey + '/')
    },
    async stat(t) {
      const f = files.get(t.targetKey)
      if (f) return { type: 'file', version: 'v' + f.rev, size: f.content.length }
      if (isDir(t.targetKey)) return { type: 'directory', version: 'v0' }
      return undefined
    },
    async listDir(t) {
      const prefix = t.targetKey.replace(/\/+$/, '') + '/'
      const entries = new Map()
      for (const [p, f] of files) {
        if (!p.startsWith(prefix)) continue
        const rest = p.slice(prefix.length)
        if (!rest) continue
        const first = rest.split('/')[0]
        if (rest.includes('/')) {
          if (!entries.has(first)) entries.set(first, { name: first, type: 'directory', target: target(prefix + first), version: 'v0' })
        } else {
          entries.set(first, { name: first, type: 'file', target: target(p), version: 'v' + f.rev, size: f.content.length })
        }
      }
      return [...entries.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
    },
    async readText(t) {
      const f = files.get(t.targetKey)
      if (!f) throw new Error('ENOENT ' + t.targetKey)
      return f.content
    },
    async readBytes(t, _signal, maxBytes) {
      const f = files.get(t.targetKey)
      if (!f) throw new Error('ENOENT ' + t.targetKey)
      const bytes = Buffer.from(f.content, 'utf8')
      if (bytes.length > maxBytes) throw new Error('too large')
      return new Uint8Array(bytes)
    },
    async writeText(t, content) {
      const existed = files.has(t.targetKey)
      const f = { content, rev: ++rev }
      files.set(t.targetKey, f)
      return { operation: existed ? 'update' : 'create', version: 'v' + f.rev, before: null, after: content }
    },
  }
}

export function makeSubprocess(fs) {
  const calls = []
  return {
    calls,
    async resolveExecutable(command) { return '/usr/bin/' + command },
    spawn(spec) {
      calls.push(spec)
      if (spec.argv[1] === '-e' && spec.argv[2].includes('fs.rmSync(p')) {
        for (const root of spec.argv.slice(3)) {
          for (const path of fs.files.keys()) if (path === root || path.startsWith(root + '/')) fs.files.delete(path)
        }
      }
      return {
        done: Promise.resolve({ exitCode: 0, signal: null }),
        collected: {
          stdout: { readFrom: () => ({ text: '', lossy: false }) },
          stderr: { readFrom: () => ({ text: '', lossy: false }) },
        },
        terminate() {},
      }
    },
  }
}

export function makeHarness() {
  const fs = makeFs()
  const subprocess = makeSubprocess(fs)
  const routes = []
  const sections = []
  const registeredTools = new Map()
  const registeredSkills = new Map()
  const activations = []
  const parent = { id: 'session-1', session: { header: { cwd: '/work/project' } } }
  const streamed = []

  const services = {
    fs,
    subprocess,
    attachments: {
      async saveImage(input) {
        return { attachmentId: 'att-1', mediaType: input.mediaType, bytes: input.data.length, width: 1, height: 1 }
      },
    },
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'deepseek-account', model: 'deepseek-flash' }),
    },
    webServer: {
      getOrigin: () => 'http://127.0.0.1:4567',
      register(route) { routes.push(route); return () => {} },
    },
    systemPrompt: {
      section(section) { sections.push(section); return () => {} },
    },
    skills: {
      register(skill) {
        registeredSkills.set(skill.name, skill)
        return () => registeredSkills.delete(skill.name)
      },
    },
    tools: {
      get(toolName) { return registeredTools.get(toolName) },
      register(definition) { registeredTools.set(definition.name, definition); return () => registeredTools.delete(definition.name) },
    },
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
      stream(options) {
        streamed.push(options)
        return (async function* () {
          yield { type: 'text-delta', text: 'VERDICT: GOOD — warm sand, clear hierarchy.' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    },
    credentials: {
      describe: async () => ({ configured: false, writable: true }),
      resolve: async () => undefined,
      set: async () => {},
      unset: async () => {},
    },
    agents: {
      currentInitiator: () => parent,
      get: (id) => (id === parent.id ? parent : undefined),
      list: () => [parent],
    },
    subagents: {
      getProvider: (name) => (name === 'spawn' ? { name: 'spawn' } : undefined),
      async startActivation(spec) {
        activations.push(spec)
        return {
          childId: 'child-1',
          result: Promise.resolve({ output: [{ type: 'text', text: 'done' }], stopReason: 'completed' }),
          dispose: async () => {},
        }
      },
    },
  }

  const listeners = new Map()
  const disposers = []
  const ctx = {
    ...services,
    get(serviceName) { return services[serviceName] },
    effect(callback) {
      const disposer = callback()
      if (typeof disposer === 'function') disposers.push(disposer)
      return disposer
    },
    on(eventName, listener) {
      listeners.set(eventName, listener)
      return () => listeners.delete(eventName)
    },
    logger: { warn() {} },
  }
  return { ctx, services, routes, sections, registeredTools, registeredSkills, activations, parent, listeners, disposers, streamed }
}
