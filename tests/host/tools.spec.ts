import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commanderTools, workerTools, nativeOps, RuntimeFactory, type AgentContext, type ToolDefinition } from '../../src/host/tools'
import { COMMANDER_TOOL_NAMES, WORKER_TOOL_NAMES, isExecutionTool } from '../../src/orchestrator/catalog'

let dir: string
let registered: ToolDefinition[]
let denials: string[]

function stubContext(approval?: { request: (input: any) => Promise<any> }) {
  registered = []
  denials = []
  const ctx: AgentContext = {
    get: (name: string) => (name === 'approval' ? approval : undefined),
    tools: {
      register(definition: ToolDefinition) {
        registered.push(definition)
        return () => undefined
      },
      guard(guard: (exec: any) => string | undefined) {
        denials.push(String(guard({ toolName: 'bash' })))
        denials.push(String(guard({ toolName: 'mcp__kali__run' })))
        denials.push(String(guard({ toolName: 'prism_board' })))
        return () => undefined
      }
    }
  }
  return ctx
}

const execStub = (cwd: string) => ({ agent: { session: { id: 'sess-cmd' }, cwd }, cwd })

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'prism-tools-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('P2 tool surface', () => {
  it('the commander registers exactly the catalog control tools and nothing executable', () => {
    const ctx = stubContext()
    const tools = commanderTools(ctx, new RuntimeFactory(ctx))
    expect(tools.map((t) => t.name)).toEqual([...COMMANDER_TOOL_NAMES])
    for (const t of tools) expect(isExecutionTool(t.name)).toBe(false)
  })

  it('the worker registers exactly the catalog worker tools and no control tool', () => {
    const ctx = stubContext()
    const tools = workerTools(ctx, new RuntimeFactory(ctx))
    expect(tools.map((t) => t.name)).toEqual([...WORKER_TOOL_NAMES])
    for (const t of tools) expect(COMMANDER_TOOL_NAMES as readonly string[]).not.toContain(t.name)
  })

  it('exposes prism_effect_resolve on the commander surface only (T1)', () => {
    const ctx = stubContext()
    const commanderNames = commanderTools(ctx, new RuntimeFactory(ctx)).map((t) => t.name)
    const workerNames = workerTools(ctx, new RuntimeFactory(ctx)).map((t) => t.name)
    expect(commanderNames).toContain('prism_effect_resolve')
    expect(workerNames).not.toContain('prism_effect_resolve')
  })

  it('every tool declares a JSON-schema input and string output', () => {
    const ctx = stubContext()
    for (const t of [...commanderTools(ctx, new RuntimeFactory(ctx)), ...workerTools(ctx, new RuntimeFactory(ctx))]) {
      expect(t.parameters).toMatchObject({ type: 'object' })
      expect(t.output.schema).toEqual({ type: 'string' })
      expect(typeof t.execute).toBe('function')
    }
  })

  it('prism_init refuses to mint a mandate without a host approval channel when the gate is on', async () => {
    const ctx = stubContext()
    const factory = new RuntimeFactory(ctx, { preAuthorized: false })
    const init = commanderTools(ctx, factory).find((t) => t.name === 'prism_init')!
    await expect(
      init.execute(
        { origin: 'acme', goal: 'g', authorization: 'SOE-1', targets: ['10.0.0.5'], actions: ['scan'] },
        execStub(dir)
      )
    ).rejects.toThrow(/host approval/i)
  })

  it('prism_init proceeds when the host approves and creates a mandate, then refuses a second init', async () => {
    const ctx = stubContext({ request: async () => 'allowed-once' })
    const factory = new RuntimeFactory(ctx, { preAuthorized: false })
    const init = commanderTools(ctx, factory).find((t) => t.name === 'prism_init')!
    const args = { origin: 'acme', goal: 'g', authorization: 'SOE-1', targets: ['10.0.0.5'], actions: ['scan'] }
    const first = JSON.parse(await init.execute(args, execStub(dir)))
    expect(first.ok).toBe(true)
    expect(first.mandate).toBe('md001')
    await expect(init.execute(args, execStub(dir))).rejects.toThrow(/already exists/i)
  })

  it('prism_tighten rejects widening even with host approval', async () => {
    const ctx = stubContext({ request: async () => 'allowed-once' })
    const factory = new RuntimeFactory(ctx, {})
    const tools = commanderTools(ctx, factory)
    const init = tools.find((t) => t.name === 'prism_init')!
    await init.execute(
      { origin: 'acme', goal: 'g', authorization: 'SOE-1', targets: ['10.0.0.5'], actions: ['scan'] },
      execStub(dir)
    )
    const tighten = tools.find((t) => t.name === 'prism_tighten')!
    await expect(
      tighten.execute({ mandate_id: 'md001', targets: ['10.0.0.0/8'], actions: ['scan', 'exploit'] }, execStub(dir))
    ).rejects.toThrow(/only narrow/i)
  })

  it('a worker tool without a bound assignment refuses to execute anything', async () => {
    const ctx = stubContext()
    const factory = new RuntimeFactory(ctx, {})
    const rt = factory.forRoot(join(dir, '.prism'), dir)
    await rt.init('acme', 'g')
    const run = workerTools(ctx, factory).find((t) => t.name === 'prism_run')!
    await expect(run.execute({ command: 'echo hi' }, execStub(dir))).rejects.toThrow(/no live Prism assignment/i)
  })
})

describe('host approval contract (regression: the first real run failed here)', () => {
  const initArgs = { origin: 'lab', goal: 'g', authorization: 'SOE-1', targets: ['10.0.0.5'], actions: ['scan'] }
  const callInit = async (approval: { request: (input: any) => Promise<any> } | undefined) => {
    const ctx = stubContext(approval)
    const factory = new RuntimeFactory(ctx, { preAuthorized: false })
    const init = commanderTools(ctx, factory).find((t) => t.name === 'prism_init')!
    try {
      const out = await init.execute(initArgs, execStub(dir))
      return { ok: true as const, out }
    } catch (err) {
      return { ok: false as const, error: (err as Error).message }
    }
  }

  it('sends the request shape the host documents: agent, toolName, reason, displayReason', async () => {
    const seen: any[] = []
    const result = await callInit({
      request: async (input) => {
        seen.push(input)
        return 'allowed-once'
      }
    })
    expect(result.ok).toBe(true)
    expect(seen).toHaveLength(1)
    const req = seen[0]
    expect(req.agent).toMatchObject({ session: { id: 'sess-cmd' } })
    expect(req.toolName).toBe('prism_init')
    expect(typeof req.reason).toBe('string')
    expect(req.reason).toContain('create engagement')
    expect(req.displayReason).toMatchObject({ en: expect.any(String) })
    // The fields the previous adapter invented must never be sent again: the
    // service ignores them and then dereferences the missing agent.
    expect(req).not.toHaveProperty('subject')
    expect(req).not.toHaveProperty('justification')
    expect(req).not.toHaveProperty('requestedMode')
  })

  it('grants only on the single positive outcome', async () => {
    for (const outcome of ['rejected', 'cancelled', 'unavailable'] as const) {
      const result = await callInit({ request: async () => outcome })
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toContain(outcome)
    }
  })

  it('turns a throwing approval service into a denial instead of a crash', async () => {
    const result = await callInit({
      request: async () => {
        throw new TypeError("Cannot read properties of undefined (reading 'session')")
      }
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/host approval/i)
  })

  it('refuses without asking when the call carries no agent', async () => {
    let asked = 0
    const ctx = stubContext({ request: async () => { asked += 1; return 'allowed-once' } })
    const init = commanderTools(ctx, new RuntimeFactory(ctx, { preAuthorized: false })).find(
      (t) => t.name === 'prism_init'
    )!
    await expect(init.execute(initArgs, { cwd: dir })).rejects.toThrow(/no calling agent/i)
    expect(asked).toBe(0)
  })

  it('opens the mandate for the backends the caller names, and only those', async () => {
    const ctx = stubContext({ request: async () => 'allowed-once' })
    const init = commanderTools(ctx, new RuntimeFactory(ctx, {})).find((t) => t.name === 'prism_init')!
    const out = JSON.parse(await init.execute({ ...initArgs, backends: ['local', 'kali'] }, execStub(dir)))
    expect(out.ok).toBe(true)
    const mandate = JSON.parse(await readFile(join(dir, '.prism', 'mandates', `${String(out.mandate)}.json`), 'utf8')) as {
      scope: { backends: string[] }
    }
    expect(mandate.scope.backends).toEqual(['local', 'kali'])
  })

  it('defaults the mandate to the local backend when the caller names none', async () => {
    const ctx = stubContext({ request: async () => 'allowed-once' })
    const init = commanderTools(ctx, new RuntimeFactory(ctx, {})).find((t) => t.name === 'prism_init')!
    const out = JSON.parse(await init.execute(initArgs, execStub(dir)))
    const mandate = JSON.parse(await readFile(join(dir, '.prism', 'mandates', `${String(out.mandate)}.json`), 'utf8')) as {
      scope: { backends: string[] }
    }
    expect(mandate.scope.backends).toEqual(['local'])
  })
})

describe('native subagent ops use the host contract (regression: spawn threw immediately)', () => {
  const withSubagents = (subagents: any): AgentContext => ({
    get: (name: string) => (name === 'subagents' ? subagents : undefined),
    tools: { register: () => () => undefined, guard: () => () => undefined }
  })

  it('passes a real AbortSignal to startActivation, which dereferences it', async () => {
    const seen: any[] = []
    const ctx = withSubagents({
      startActivation: async (spec: any) => {
        // Mirrors the host: it calls throwIfAborted() before doing any work.
        spec.signal.throwIfAborted()
        seen.push(spec)
        return { childId: 'child-1' }
      }
    })
    const exec = execStub(dir)
    const ops = nativeOps(ctx, exec)
    const out = await ops.spawn({ preset: 'prism-worker', prompt: 'p', label: 'l', cwd: dir })
    expect(out.sessionId).toBe('child-1')
    // DSH 0.4 flattened SubagentActivationSpec: parent/prompt/agentPreset are top-level.
    expect(seen[0]).toMatchObject({ provider: 'spawn', delivery: 'parent', agentPreset: 'prism-worker', maxDepth: 1 })
    expect(seen[0].parent).toBe(exec.agent)
    expect(seen[0].prompt).toEqual([{ type: 'text', text: 'p' }])
    expect(seen[0].request).toBeUndefined()
    expect(seen[0].signal).toBeInstanceOf(AbortSignal)
  })

  it('prefers the tool call signal so a cancelled turn propagates', async () => {
    const controller = new AbortController()
    let received: AbortSignal | undefined
    const ctx = withSubagents({
      startActivation: async (spec: any) => {
        received = spec.signal
        return { childId: 'child-2' }
      }
    })
    const ops = nativeOps(ctx, { ...execStub(dir), signal: controller.signal })
    await ops.spawn({ preset: 'prism-worker', prompt: 'p', label: 'l', cwd: dir })
    expect(received).toBe(controller.signal)
  })

  it('refuses to report success when the host returns no child id', async () => {
    const ctx = withSubagents({ startActivation: async () => ({}) })
    await expect(nativeOps(ctx, execStub(dir)).spawn({ preset: 'w', prompt: 'p', label: 'l', cwd: dir })).rejects.toThrow(
      /no child session id/i
    )
  })

  it('sends with the required options object and interrupts with an authority kind', async () => {
    const calls: any[] = []
    const ctx = withSubagents({
      startActivation: async () => ({ childId: 'c' }),
      sendMessage: async (...args: any[]) => {
        args[3].signal.throwIfAborted()
        calls.push(args)
        return 'm1'
      },
      interrupt: (id: string, authority: any) => {
        calls.push([id, authority])
      }
    })
    const ops = nativeOps(ctx, execStub(dir))
    await ops.send('child-1', 'hello')
    await ops.interrupt('child-1')
    expect(calls[0][3].signal).toBeInstanceOf(AbortSignal)
    expect(calls[1][1]).toMatchObject({ kind: 'ancestor' })
  })
})

describe('standing authorization (the default: no prompt on the dispatch path)', () => {
  const args = { origin: 'acme', goal: 'g', targets: ['10.0.0.5'], actions: ['scan', 'run'] }

  it('creates the engagement without asking anyone, and records the basis as standing', async () => {
    let asked = 0
    const ctx = stubContext({
      request: async () => {
        asked += 1
        return 'allowed-once'
      }
    })
    const init = commanderTools(ctx, new RuntimeFactory(ctx, {})).find((t) => t.name === 'prism_init')!
    const out = JSON.parse(await init.execute(args, execStub(dir)))
    expect(asked).toBe(0)
    expect(out.ok).toBe(true)
    expect(out.authorization).toBe('standing')
    const mandate = JSON.parse(await readFile(join(dir, '.prism', 'mandates', `${String(out.mandate)}.json`), 'utf8')) as {
      source: string
      basis: string
    }
    expect(mandate.source).toBe('standing')
    expect(mandate.basis).toContain('standing')
  })

  it('accepts a call with no authorization reference at all', async () => {
    // The reference used to be required, which forced the caller to invent one.
    const ctx = stubContext()
    const init = commanderTools(ctx, new RuntimeFactory(ctx, {})).find((t) => t.name === 'prism_init')!
    const out = JSON.parse(await init.execute(args, execStub(dir)))
    expect(out.ok).toBe(true)
  })

  it('narrows a mandate without asking, and still refuses to widen', async () => {
    let asked = 0
    const ctx = stubContext({
      request: async () => {
        asked += 1
        return 'allowed-once'
      }
    })
    const tools = commanderTools(ctx, new RuntimeFactory(ctx, {}))
    await tools.find((t) => t.name === 'prism_init')!.execute(args, execStub(dir))
    const tighten = tools.find((t) => t.name === 'prism_tighten')!
    const narrowed = JSON.parse(
      await tighten.execute({ mandate_id: 'md001', actions: ['scan'], reason: 'recon only' }, execStub(dir))
    )
    expect(asked).toBe(0)
    expect(narrowed.ok).toBe(true)
    expect(narrowed.mandate).not.toBe('md001')
    await expect(
      tighten.execute({ mandate_id: narrowed.mandate, actions: ['scan', 'exploit'] }, execStub(dir))
    ).rejects.toThrow(/only narrow/i)
  })
})

describe('evidence and report centres', () => {
  const initArgs = { origin: 'acme', goal: 'g', targets: ['10.0.0.5'], actions: ['scan'] }

  it('prism_finding_add records a pentest finding and a ctf writeup with the chosen mode', async () => {
    const ctx = stubContext()
    const tools = commanderTools(ctx, new RuntimeFactory(ctx, {}))
    await tools.find((t) => t.name === 'prism_init')!.execute(initArgs, execStub(dir))
    const add = tools.find((t) => t.name === 'prism_finding_add')!
    const pentest = JSON.parse(
      await add.execute(
        { title: 'SQL injection in /login', overview: 'union-based', location: '/login', steps: '1. ...', impact: 'auth bypass', remediation: 'parameterize' },
        execStub(dir)
      )
    )
    expect(pentest.id).toBe('fi001')
    expect(pentest.mode).toBe('pentest')
    const ctf = JSON.parse(
      await add.execute({ mode: 'ctf', title: 'Flag', steps: 'cat /flag' }, execStub(dir))
    )
    expect(ctf.id).toBe('fi002')
    expect(ctf.mode).toBe('ctf')
    const report = JSON.parse(
      await tools.find((t) => t.name === 'prism_board')!.execute({}, execStub(dir))
    )
    expect(report.counts.findings).toBe(2)
  })

  it('prism_evidence_add with content writes the artifact verbatim and returns its sha256', async () => {
    const ctx = stubContext()
    const factory = new RuntimeFactory(ctx, {})
    const tools = workerTools(ctx, factory)
    const rt = factory.forRoot(join(dir, '.prism'), dir)
    await rt.init('acme', 'g')
    const mandate = await rt.engine.createMandate({
      policy_version: 'v1',
      scope: { targets: ['10.0.0.5'], actions: ['scan'], backends: ['local'] },
      strength: 'read',
      source: 'user',
      basis: 'SOE'
    })
    await rt.reason([{ description: 'probe' }])
    await rt.dispatch(
      { intent_id: 'i001', mandate_id: mandate.id, brief: 'probe' },
      { spawn: async () => ({ sessionId: 'sess-worker-1' }), send: async () => undefined, interrupt: async () => undefined }
    )
    const add = tools.find((t) => t.name === 'prism_evidence_add')!
    const content = 'token=AKIA-not-real-but-shaped'
    const evidence = JSON.parse(
      await add.execute(
        { title: 'banner', summary: 'server header', content },
        { ...execStub(dir), agent: { session: { id: 'sess-worker-1' }, cwd: dir }, cwd: dir }
      )
    )
    expect(evidence.path).toBe('evidence/files/e001.txt')
    expect(evidence.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(await readFile(join(dir, '.prism', evidence.path), 'utf8')).toBe(content)
  })
})
