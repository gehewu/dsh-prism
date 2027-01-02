import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')
const clientPath = join(root, 'client', 'prism-client.js')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

/**
 * Minimal React stand-in. The real module table supplies React in the browser;
 * here we only need createElement plus inert hooks so a component function can
 * be invoked and its element tree inspected.
 */
function fakeReact(renders: string[]) {
  const createElement = (type: unknown, props: any, ...children: unknown[]) => {
    const name = typeof type === 'function' ? (type as { name?: string }).name ?? 'anonymous' : String(type)
    renders.push(name)
    return { type, props: { ...(props ?? {}), children } }
  }
  return {
    createElement,
    Fragment: 'Fragment',
    useState: (initial: unknown) => [typeof initial === 'function' ? (initial as () => unknown)() : initial, () => undefined],
    useEffect: () => undefined,
    useRef: (current: unknown) => ({ current }),
    useCallback: (fn: unknown) => fn
  }
}

interface Loaded {
  id: string
  plugin: { inject: string[]; apply(ctx: any): void }
  renders: string[]
}

/** Load the bundle the way the host's module table does: through __ModuleLoader__.load. */
type ClientOptions = { locale?: string; fetch?: unknown; useState?: (initial: any) => unknown[] }

function loadClient(options: ClientOptions = {}): Loaded {
  const renders: string[] = []
  const react = fakeReact(renders)
  if (options.useState) react.useState = options.useState
  let captured: { id: string; plugin: any } | null = null
  const sandbox: Record<string, unknown> = {
    window: {
      __ModuleLoader__: {
        load(spec: { id: string; factory: (require: (name: string) => unknown) => unknown }) {
          const plugin = spec.factory((name: string) => {
            if (name === 'react') return react
            throw new Error(`unexpected require(${name})`)
          })
          captured = { id: spec.id, plugin }
        }
      }
    },
    document: { baseURI: 'http://127.0.0.1:3080/', hidden: false },
    fetch: options.fetch ?? (async () => ({ ok: false, status: 404, json: async () => ({}) })),
    setInterval: () => 0,
    clearInterval: () => undefined,
    console
  }
  const context = createContext(sandbox)
  runInContext(readFileSync(clientPath, 'utf8'), context)
  if (captured === null) throw new Error('the client bundle registered no factory')
  return { id: (captured as { id: string }).id, plugin: (captured as { plugin: any }).plugin, renders }
}

interface Registration {
  name: string
  id: string
  order?: number
  label?: string | (() => string)
}

function applyAndCollect(options: ClientOptions = {}): { registered: Registration[]; injected: string[]; components: Map<string, any> } {
  const loaded = loadClient(options)
  const registered: Registration[] = []
  const injected: string[] = []
  const components = new Map<string, any>()
  const ctx = {
    locale: { current: options.locale },
    slots: {
      inject(owner: string, install: () => unknown) {
        injected.push(owner)
        install()
      },
      register(options: Registration, component: any) {
        registered.push(options)
        components.set(`${options.name}#${options.id}`, component)
        return () => undefined
      }
    }
  }
  loaded.plugin.apply(ctx)
  return { registered, injected, components }
}

/** Any key resolves to its own name, so a missing copy key never crashes a render. */
const anyCopy = new Proxy({}, { get: (_target, key) => String(key) }) as Record<string, string>

describe('P8 client bundle contract', () => {
  it('registers a lazy factory whose id equals the package name', () => {
    expect(loadClient().id).toBe(pkg.name)
  })

  it('is a plain module-loader bundle, not an ESM module', () => {
    const source = readFileSync(clientPath, 'utf8')
    expect(/^window\.__ModuleLoader__\.load\(\{/m.test(source)).toBe(true)
    expect(source).not.toMatch(/^\s*import\s/m)
    expect(source).not.toMatch(/^\s*export\s/m)
  })

  it('declares the manifest fields the host scans', () => {
    expect(pkg.dsh.client.platform).toBe('web')
    expect(pkg.dsh.client.immediately).toBe(true)
    expect(pkg.dsh.client.inject).toEqual(['@deepseek-ai/dsh-client-ui-conversation'])
    expect(pkg.exports['./client']).toBe('./client/prism-client.js')
    expect(existsSync(clientPath)).toBe(true)
  })

  it('registers exactly one entry: the conversation view beside 对话/轨迹', () => {
    const { registered, injected } = applyAndCollect()
    expect(injected).toEqual(['conversation.view'])
    expect(registered.map((entry) => `${entry.name}#${entry.id}`)).toEqual(['conversation.view#prism'])
    expect(registered[0]!.order).toBe(100)
  })

  it('labels the tab by thunk so it follows the active locale', () => {
    const { registered } = applyAndCollect()
    const label = registered[0]!.label
    expect(typeof label).toBe('function')
    expect((label as () => string)()).toBe('Prism')
  })

  it('no longer registers a header utility or a shell overlay', () => {
    const { registered, injected } = applyAndCollect()
    const names = registered.map((entry) => entry.name)
    // The old surface lived in the top-right corner and was easy to miss; the
    // tab row is the host's own place for a per-session view.
    expect(names).not.toContain('conversation.session.header.utilities')
    expect(names).not.toContain('shell.overlay')
    expect(injected).not.toContain('shell.overlay')
  })

  it('says it is still loading, not "no session", before the host binds a session id', () => {
    const { components } = applyAndCollect()
    const component = components.get('conversation.view#prism')!
    const wrapper = component({ sessionId: undefined, t: anyCopy })
    // The slot registers a thin wrapper that closes over the locale copy; the
    // view itself is its child.
    const element = wrapper.type(wrapper.props)
    expect(element).not.toBeNull()
    expect(element.props.className).toBe('prism-absent')
    const hint = element.props.children[0]
    expect(hint.props.className).toBe('prism-absent-hint')
    // No engagement is claimed and no "no session selected" is asserted: on a
    // switch this state lasts a frame and the honest word is "loading".
    // The copy comes from the plugin's own table (the wrapper closes over it),
    // so assert the meaning rather than a literal: it must talk about reading.
    expect(String(hint.props.children[0])).toContain('.prism')
  })

  it('renders the shell for a session before the first payload arrives', () => {
    const { components } = applyAndCollect()
    const component = components.get('conversation.view#prism')!
    const wrapper = component({ sessionId: 'session-1', t: anyCopy })
    const element = wrapper.type(wrapper.props)
    expect(element.props.className).toBe('prism-root')
    // Nothing is claimed about the engagement until the board answers.
    expect(element.props.children[0].props.className).toBe('prism-top')
    const tabs = element.props.children[1].props.children[0]
    expect(tabs.map((tab: any) => tab.props.children[0])).toEqual([
      '总览', '图谱', '前沿', '工兵', '证据', '报告', '审计时间线'
    ])
    expect(tabs.map((tab: any) => tab.props.tabIndex)).toEqual([0, -1, -1, -1, -1, -1, -1])
    expect(element.props.children[2].props['aria-label']).toBe('总览')
  })

  it('previews three records, filters the timeline and discards stale responses', () => {
    const at = '2026-01-01T12:00:00Z'
    const entries = [
      { at, kind: 'review' }, { at, kind: 'safeguard', actions: ['pause'] },
      { at, kind: 'issued', mandate: 'md001' }, { at, kind: 'created' }
    ]
    const board = { present: true, goal: 'First project', frontier: { ready: [1], available: [1], blocked: [2] } }
    const audit = { entries, incomplete: true, created_at: at, has_statement: true }
    // Model already loaded responses without running a polling timer.
    let selection: unknown = null
    let filter = 'all'
    const { components } = applyAndCollect({
      locale: 'en',
      useState(initial) {
        if (initial === null) return [selection, (next: unknown) => { selection = next }]
        if (initial === 'all') return [filter, (next: string) => { filter = next }]
        if (initial?.view) return [{
          status: 'ok', for: 'first', view: initial.view === 'board' ? 'board' : 'audit',
          payload: initial.view === 'board' ? board : audit
        }, () => undefined]
        return [initial, () => undefined]
      }
    })
    const component = components.get('conversation.view#prism')!
    const render = (sessionId = 'first') => {
      const wrapper = component({ sessionId })
      return wrapper.type(wrapper.props).props.children
    }
    const content = (panel: any) => {
      const child = panel.props.children.at(-1)
      return child.type(child.props).props.children
    }
    const rows = (card: any) => card.props.children[0].props.children[0]
    const [header, , panel] = render()
    expect(header.props.children[1].props.cells[1].value).toBe(2)
    const [notice, summary, bar, preview] = content(panel)
    expect(notice.props.role).toBe('status')
    expect(JSON.stringify(summary)).toContain('First project')
    expect(rows(preview)).toHaveLength(3)
    bar.props.children[1].props.onClick()
    const [, tabs, timeline] = render()
    expect(timeline.props['aria-label']).toBe('Audit timeline')
    const [, , controls, history] = content(timeline)
    expect(rows(history)).toHaveLength(4)
    controls.props.children[1].props.onChange({ target: { value: 'safety' } })
    const filtered = rows(content(render()[2])[3])
    expect(filtered).toHaveLength(2)
    expect(JSON.stringify(filtered)).toContain('Human review requested')
    expect(JSON.stringify(filtered)).not.toContain('md001')
    tabs.props.children[0][1].props.onClick()
    expect(render()[2].props.children.at(-1).type).toBe('p') // waiting for graph, not rendering audit as graph
    const switched = render('second')
    expect(switched[2].props['aria-label']).toBe('Overview')
    expect(JSON.stringify(switched)).not.toContain('First project')
    expect(JSON.stringify(switched)).not.toContain('md001')
  })

  it('draws the graph as SVG rather than a table', () => {
    const source = readFileSync(clientPath, 'utf8')
    expect(source).toMatch(/h\(\s*'svg'/)
    expect(source).toContain('viewBox')
    expect(source).toContain('className: \'prism-node\'')
    // Fact → intent use solid edges, intent → result use dashed ones.
    expect(source).toContain('strokeDasharray')
    expect(source).toContain('layoutGraph')
  })

  it('pairs every status colour with a text label', () => {
    const source = readFileSync(clientPath, 'utf8')
    // STATE_COLOR is a lookup, and the chip that consumes it always renders a
    // localized text label next to the dot — colour is never the only signal.
    expect(source).toContain('function StateChip')
    expect(source).toContain('function stateLabel')
    expect(source).toMatch(/props\.label \?\? stateLabel\(props\.state, props\.t\)/)
  })

  it('builds relative view requests so no host origin is hard-coded', () => {
    const source = readFileSync(clientPath, 'utf8')
    expect(source).toContain("'/prism/view'")
    expect(source).not.toMatch(/https?:\/\/(?!127\.0\.0\.1)[a-z]/)
  })

  it('never touches document.body or another plugin DOM', () => {
    const source = readFileSync(clientPath, 'utf8')
    expect(source).not.toContain('document.body')
    expect(source).not.toContain('querySelector')
    expect(source).not.toContain('innerHTML')
  })

  it('injects one stylesheet instead of hardcoding a light or dark palette', () => {
    const source = readFileSync(clientPath, 'utf8')
    expect(source).toContain("id = 'prism-style'")
    expect(source).toContain('CanvasText')
    expect(source).toContain('prefers-reduced-motion')
    // No hardcoded page background: the panel must sit on any host theme.
    expect(source).not.toMatch(/background:\s*['"]#fff/i)
    expect(source).not.toMatch(/background:\s*['"]#000/i)
  })
})

describe('report and evidence centres in the client bundle', () => {
  function render(tab: string, payload: unknown, counts = {}, selectedNode: string | null = null) {
    let nullCalls = 0
    const { components } = applyAndCollect({
      locale: 'en',
      useState(initial) {
        if (initial === null) {
          nullCalls += 1
          if (nullCalls === 1) return [{ session: 's', tab }, () => undefined]
          // GraphView uses null twice: hover first, selected id second.
          if (selectedNode !== null) {
            if (tab === 'graph' && nullCalls === 2) return [null, () => undefined]
            return [selectedNode, () => undefined]
          }
          return [null, () => undefined]
        }
        if (initial?.view) return [{
          ...initial, status: 'ok', payload: initial.view === 'board' ? { present: true, counts } : payload
        }, () => undefined]
        return [initial, () => undefined]
      }
    })
    const wrapper = components.get('conversation.view#prism')({ sessionId: 's' })
    const nodes: any[] = []
    function visit(node: any): string {
      if (node == null || typeof node === 'boolean') return ''
      if (Array.isArray(node)) return node.map(visit).join('')
      if (typeof node !== 'object') return String(node)
      if (typeof node.type === 'function') return visit(node.type(node.props))
      const text = visit(node.props.children)
      nodes.push({ type: node.type, ...node.props, text })
      return text
    }
    visit(wrapper)
    return nodes
  }

  it('renders a complete, focusable file digest and a fallback for older records', () => {
    const digest = '0123456789abcdef'.repeat(4)
    const nodes = render('evidence', { items: [{ id: 'e001', sha256: digest }, { id: 'e002' }] })
    expect(nodes.filter((n) => n.type === 'code')).toMatchObject([{ tabIndex: 0, text: digest }])
    expect(nodes.filter((n) => n.className === 'prism-digest').map((n) => n.text))
      .toEqual([`SHA-256 ${digest}`, 'SHA-256 Not recorded'])
  })

  it.each([
    [{ reports: 7 }, '7', 'Recent reports'],
    [{ findings: 0, reports: 7 }, '7', 'Recent reports'],
    [{ findings: 2, reports: 0 }, '2', 'Structured findings'],
    [{ findings: 2, reports: 7 }, '2', 'Structured findings'],
    [{ findings: 0, reports: 0 }, undefined, undefined]
  ])('labels report counts without double counting: %o', (counts, value, title) => {
    const nodes = render('report', { reports: [] }, counts)
    const badge = nodes.find((n) => n.className === 'prism-tab-count')
    expect(badge?.text).toBe(value)
    expect(badge?.title).toBe(title)
    expect(nodes.find((n) => n.role === 'tabpanel').text).toContain('No structured findings yet')
  })

  it('renders each record with its own localized labels, omitting blank sections', () => {
    const nodes = render('report', { findings: [
      { id: 'fi001', mode: 'pentest', overview: 'A', title: 'Example A' },
      { id: 'fi002', mode: 'ctf', overview: 'B', title: 'Example B' }
    ] })
    const labels = nodes.filter((n) => n.className === 'prism-finding-label').map((n) => n.text)
    expect(labels).toHaveLength(2)
    expect(labels.every(Boolean)).toBe(true)
    expect(labels[0]).not.toBe(labels[1])
    expect(nodes.filter((n) => n.className === 'prism-finding-text').map((n) => n.text)).toEqual(['B', 'A'])
  })

  it('shows each claimable intent once and explains blocked frontier entries', () => {
    const ready = {
      id: 'i003', description: '只读侦察 robots.txt', detail: '只读侦察 robots.txt 与根路径，完整描述不应再被截断',
      from: ['f001'], to: null, confirm: false, approved: false, claimed_by: null, backend: 'local',
      state: 'ready', missing_from: [], awaiting_confirmation: false
    }
    const blocked = {
      id: 'i001', description: '旧任务等待前置事实', detail: '旧任务等待前置事实',
      from: ['f404'], to: null, confirm: true, approved: false, claimed_by: null, backend: 'local',
      state: 'blocked', missing_from: ['f404'], awaiting_confirmation: true
    }
    const nodes = render('frontier', { ready: [ready], available: [ready], running: [], blocked: [blocked], done: [] })
    const panel = nodes.find((n) => n.role === 'tabpanel')!.text
    expect(panel.split('i003').length - 1).toBe(1)
    expect(panel).toContain('Ready to dispatch')
    expect(panel).not.toContain('AVAILABLE')
    expect(panel).toContain('只读侦察 robots.txt 与根路径，完整描述不应再被截断')
    expect(panel).toContain('Prerequisites satisfied: f001')
    expect(panel).toContain('Missing prerequisites: f404')
    expect(panel).toContain('Awaiting confirmation')
  })

  it('opens an assignment graph node into its purpose, reports and executions', () => {
    const purpose = '派发链路自检：确认 worker 可正常回报'
    const payload = {
      nodes: [
        { id: 'f001', kind: 'fact', label: '自检通过', state: 'fact', title: '自检通过', detail: '重启后 worker 成功回报' },
        { id: 'i002', kind: 'intent', label: purpose, state: 'done', title: purpose },
        {
          id: 'a007', kind: 'assignment', label: 'a007', state: 'ready', title: purpose,
          backend: 'local', attempts: 1, worker_session: 'sess-worker-007',
          reports: [{ id: 'r009', kind: 'ready', text: '自检完成', facts: ['f001'], created_at: '2026-01-01T00:00:00Z' }],
          executions: [{ id: 'x008', status: 'done', command: 'curl --version', exit_code: 0, result: 'exit 0', created_at: '2026-01-01T00:00:00Z' }]
        }
      ],
      edges: [], activity: { reports: 1, executions: 1, evidence: 0 }
    }
    const nodes = render('graph', payload, {}, 'a007')
    const panel = nodes.find((n) => n.role === 'tabpanel')!.text
    expect(panel).toContain('a007')
    expect(panel).toContain(purpose)
    expect(panel).toContain('Completion report')
    expect(panel).toContain('自检完成')
    expect(panel).toContain('Reports · 1')
    expect(panel).toContain('curl --version')
    expect(panel).toContain('exit 0')
  })

  it('explains worker assignments and separates no-op cancellations from started workers', () => {
    const purpose = '只读侦察 robots.txt'
    const payload = {
      assignments: [
        {
          id: 'a008', intent_id: 'i003', intent_title: purpose, mandate_id: 'md001', status: 'cancelled',
          backend: 'local', attempts: 1, worker_session: 'sess-worker-008', report_count: 2,
          reports: [
            { id: 'r010', kind: 'blocked', text: '授权范围拒绝，未发出请求', created_at: '2026-01-01T00:00:00Z' },
            { id: 'r011', kind: 'cancelled', text: '等待修复后重试', created_at: '2026-01-01T00:05:00Z' }
          ],
          latest_report: { id: 'r011', kind: 'cancelled', text: '等待修复后重试' },
          execution_count: 1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:05:00Z'
        },
        {
          id: 'a001', intent_id: 'i001', intent_title: '向靶场根路径发起只读 HTTP 请求', mandate_id: 'md001', status: 'cancelled',
          backend: 'local', attempts: 0, worker_session: null, report_count: 1,
          reports: [{ id: 'r001', kind: 'cancelled', text: '工兵宿主启动异常，释放意图', created_at: '2026-01-01T00:00:00Z' }],
          latest_report: { id: 'r001', kind: 'cancelled', text: '工兵宿主启动异常，释放意图' },
          execution_count: 0, created_at: '2026-01-01T00:00:00Z'
        }
      ],
      executions: [{ id: 'x001', assignment_id: 'a008', status: 'failed', command: 'curl old-command', exit_code: 3, result: 'exit 3' }],
      counts: { total: 2, started: 1, active: 0, cancelled_unstarted: 1 }
    }
    const nodes = render('workers', payload, {}, 'a008')
    const panel = nodes.find((n) => n.role === 'tabpanel')!.text
    expect(panel).toContain('Total assignments: 2')
    expect(panel).toContain('Actually started: 1')
    expect(panel).toContain('Assignments that started a worker')
    expect(panel).toContain('Assignments with no worker started')
    expect(panel).toContain(purpose)
    expect(panel).toContain('Latest report · Cancellation report:等待修复后重试')
    expect(panel).toContain('授权范围拒绝，未发出请求')
    expect(panel).toContain('curl old-command')
    expect(panel).toContain('exit 3')
    expect(panel.indexOf('a008')).toBeLessThan(panel.indexOf('a001'))
  })
})
