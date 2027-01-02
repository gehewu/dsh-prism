// Read-only projections of `.prism/`. The commander board, the worker briefing
// and the five Remote views all read these shapes; nothing here writes state.
import { existsPath } from '../graph/lock.js'
import { classify } from '../graph/frontier.js'
import { EvidenceSchema, type Intent } from '../graph/types.js'
import type { PrismEngine } from '../engine/engine.js'
import type { Assignment, ExecutionRecord, Report } from '../domain/index.js'
import { oneLine } from './untrusted.js'

export interface FactView {
  id: string
  title: string
  summary: string
  evidence: string[]
  source_intent: string | null
}

export interface IntentView {
  id: string
  /** Compact one-line description kept for existing board consumers. */
  description: string
  /** Full description for hover/detail views; the compact field may be clipped. */
  detail: string
  from: string[]
  to: string | null
  confirm: boolean
  approved: boolean
  claimed_by: string | null
  backend: string
  /** Frontier state derived from structure: ready | running | blocked | done. */
  state: string
  /** Prerequisite fact ids that do not exist yet. */
  missing_from: string[]
  /** True when the intent requires confirmation that has not been granted. */
  awaiting_confirmation: boolean
  stop_condition: string | null
  created_at: string
  updated_at: string | null
}

export interface ReportDigest {
  id: string
  kind: string
  text: string
  facts: string[]
  created_at: string
}

export interface ExecutionDigest {
  id: string
  assignment_id: string
  status: string
  command: string
  exit_code: number | null
  result: string | null
  created_at: string
  updated_at: string | null
}

export interface AssignmentView {
  id: string
  intent_id: string
  /** Human-readable purpose of the assignment (the intent description). */
  intent_title: string
  mandate_id: string
  status: string
  backend: string
  attempts: number
  worker_session: string | null
  resume_of: string | null
  created_at: string
  updated_at: string | null
  report_count: number
  /** Most recent worker reports (up to five), newest last. */
  reports: ReportDigest[]
  latest_report: ReportDigest | null
  execution_count: number
}

export interface ReportView {
  id: string
  assignment_id: string
  kind: string
  text: string
  facts: string[]
  created_at?: string
}

export interface BoardView {
  /** False when no engagement exists in this working directory. */
  present: boolean
  origin: string
  goal: string
  status: string
  schema_version: number
  frontier: {
    ready: IntentView[]
    available: IntentView[]
    running: IntentView[]
    blocked: IntentView[]
    done: IntentView[]
  }
  assignments: AssignmentView[]
  facts: FactView[]
  recent_reports: ReportView[]
  pending_effects: number
  unknown_effects: number
  /** Assignments this open marked `interrupted` (restart reconciliation). */
  recovered: string[]
  /** Cheap totals so nav badges are accurate without fetching every view. */
  counts: {
    facts: number
    intents: number
    assignments: number
    /** Assignments that actually acquired a worker session (not no-op retries). */
    started_workers: number
    active: number
    reports: number
    findings: number
    executions: number
    evidence: number
  }
}

const emptyFrontier = () => ({ ready: [], available: [], running: [], blocked: [], done: [] })

/** Exit code is persisted in the human-readable result field ("exit 0"). */
function exitCodeOf(result: string | null): number | null {
  const match = /^exit\s+(-?\d+)$/.exec((result ?? '').trim())
  return match === null ? null : Number(match[1])
}

function reportDigest(report: Report): ReportDigest {
  return {
    id: report.id,
    kind: report.kind,
    text: oneLine(report.text, 4000),
    facts: report.facts,
    created_at: report.created_at
  }
}

/**
 * Turn an intent into a human-explainable frontier entry. The state is derived
 * from the same structural rules as graph/frontier.classify(); nothing is read
 * from a presentation-only status field.
 */
function intentView(intent: Intent, factIds: ReadonlySet<string>): IntentView {
  const missing = intent.from.filter((id) => !factIds.has(id))
  const awaiting = intent.confirm && !intent.approved
  const state =
    intent.to !== null
      ? 'done'
      : intent.claimed_by !== null
        ? 'running'
        : missing.length === 0 && !awaiting
          ? 'ready'
          : 'blocked'
  return {
    id: intent.id,
    description: oneLine(intent.description, 240),
    detail: oneLine(intent.description, 4000),
    from: intent.from,
    to: intent.to,
    confirm: intent.confirm,
    approved: intent.approved,
    claimed_by: intent.claimed_by,
    backend: intent.backend,
    state,
    missing_from: missing,
    awaiting_confirmation: awaiting,
    stop_condition: intent.stop_condition ?? null,
    created_at: intent.created_at,
    updated_at: intent.updated_at ?? null
  }
}

/** Enrich assignments with the purpose and latest activity a human needs. */
function assignmentViews(
  assignments: readonly Assignment[],
  intents: readonly Intent[],
  reports: readonly Report[],
  executions: readonly ExecutionRecord[]
): AssignmentView[] {
  const intentTitle = new Map(intents.map((intent) => [intent.id, oneLine(intent.description, 4000)]))
  const reportsByAssignment = new Map<string, Report[]>()
  for (const report of reports) {
    const list = reportsByAssignment.get(report.assignment_id) ?? []
    list.push(report)
    reportsByAssignment.set(report.assignment_id, list)
  }
  const executionCount = new Map<string, number>()
  for (const execution of executions) {
    executionCount.set(execution.assignment_id, (executionCount.get(execution.assignment_id) ?? 0) + 1)
  }
  return assignments.map((assignment) => {
    const allReports = (reportsByAssignment.get(assignment.id) ?? [])
      .slice()
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    // Five recent reports are enough for the drawer; the total stays visible.
    const digests = allReports.slice(-5).map(reportDigest)
    return {
      id: assignment.id,
      intent_id: assignment.intent_id,
      intent_title: intentTitle.get(assignment.intent_id) ?? assignment.intent_id,
      mandate_id: assignment.mandate_id,
      status: assignment.status,
      backend: assignment.backend,
      attempts: assignment.attempts,
      worker_session: assignment.worker_session,
      resume_of: assignment.resume_of,
      created_at: assignment.created_at,
      updated_at: assignment.updated_at ?? null,
      report_count: allReports.length,
      reports: digests,
      latest_report: digests.length === 0 ? null : digests[digests.length - 1] ?? null,
      execution_count: executionCount.get(assignment.id) ?? 0
    }
  })
}

/** Board projection: what the commander reads at the top of every turn. */
export async function buildBoard(engine: PrismEngine, recovered: string[] = []): Promise<BoardView> {
  const present = await engine.exists()
  if (!present) {
    return {
      present: false,
      origin: '',
      goal: '',
      status: 'absent',
      schema_version: 0,
      frontier: emptyFrontier(),
      assignments: [],
      facts: [],
      recent_reports: [],
      pending_effects: 0,
      unknown_effects: 0,
      recovered,
      counts: { facts: 0, intents: 0, assignments: 0, started_workers: 0, active: 0, reports: 0, findings: 0, executions: 0, evidence: 0 }
    }
  }
  const project = await engine.store.loadProject()
  const intents = await engine.store.listIntents()
  const facts = await engine.store.listFacts()
  const frontier = classify(intents, facts)
  const factIds = new Set(facts.map((f) => f.id))
  const views = new Map(intents.map((intent) => [intent.id, intentView(intent, factIds)]))
  const toView = (list: { id: string }[]): IntentView[] =>
    list
      .map((entry) => views.get(entry.id))
      .filter((view): view is IntentView => view !== undefined)
  const [assignments, reports, effects, executions, evidence, findings] = await Promise.all([
    engine.listAssignments(),
    engine.listReports(),
    engine.listEffects(),
    engine.listExecutions(),
    engine.store.listEntities('evidence', EvidenceSchema),
    engine.listFindings()
  ])
  return {
    present: true,
    origin: project.origin,
    goal: project.goal,
    status: project.status,
    schema_version: project.schema_version ?? 0,
    frontier: {
      ready: toView(frontier.ready),
      available: toView(frontier.available),
      running: toView(frontier.running),
      blocked: toView(frontier.blocked),
      done: toView(frontier.done)
    },
    assignments: assignmentViews(assignments, intents, reports, executions),
    facts: facts
      .filter((f) => f.id !== 'goal')
      .map((f) => ({
        id: f.id,
        title: oneLine(f.title, 160),
        summary: oneLine(f.summary, 600),
        evidence: f.evidence,
        source_intent: f.source_intent
      })),
    recent_reports: reports.slice(-10).map((r) => ({
      id: r.id,
      assignment_id: r.assignment_id,
      kind: r.kind,
      text: oneLine(r.text, 600),
      facts: r.facts,
      created_at: r.created_at
    })),
    pending_effects: effects.filter((e) => e.status === 'pending').length,
    unknown_effects: effects.filter((e) => e.status === 'unknown').length,
    recovered,
    counts: {
      facts: facts.filter((f) => f.id !== 'goal').length,
      intents: intents.length,
      assignments: assignments.length,
      started_workers: assignments.filter((a) => a.worker_session !== null || a.attempts > 0).length,
      active: assignments.filter((a) => ['running', 'spawned', 'waiting'].includes(a.status)).length,
      reports: reports.length,
      findings: findings.length,
      executions: executions.length,
      evidence: evidence.length
    }
  }
}

export interface WorkersView {
  assignments: AssignmentView[]
  executions: ExecutionDigest[]
  counts: {
    total: number
    started: number
    active: number
    cancelled_unstarted: number
  }
}

/** Workers view: human-readable assignment history plus execution handles. */
export async function buildWorkers(engine: PrismEngine): Promise<WorkersView> {
  const emptyCounts = { total: 0, started: 0, active: 0, cancelled_unstarted: 0 }
  if (!(await existsPath(engine.root))) return { assignments: [], executions: [], counts: emptyCounts }
  const [assignments, executions, reports, intents] = await Promise.all([
    engine.listAssignments(),
    engine.listExecutions(),
    engine.listReports(),
    engine.store.listIntents()
  ])
  const views = assignmentViews(assignments, intents, reports, executions)
  const started = assignments.filter((a) => a.worker_session !== null || a.attempts > 0).length
  const active = assignments.filter((a) => ['running', 'spawned', 'waiting'].includes(a.status)).length
  const cancelledUnstarted = assignments.filter(
    (a) => a.status === 'cancelled' && a.worker_session === null && a.attempts === 0
  ).length
  return {
    assignments: views,
    executions: executions.map((execution) => ({
      id: execution.id,
      assignment_id: execution.assignment_id,
      status: execution.status,
      command: oneLine(execution.command, 4000),
      exit_code: exitCodeOf(execution.result),
      result: execution.result,
      created_at: execution.created_at,
      updated_at: execution.updated_at ?? null
    })),
    counts: { total: assignments.length, started, active, cancelled_unstarted: cancelledUnstarted }
  }
}

export interface EvidenceView {
  items: { id: string; title: string; summary: string; path: string; bytes: number; sha256: string | null; created_at: string }[]
}

/** Evidence view: recorded evidence nodes only (never file contents). */
export async function buildEvidence(engine: PrismEngine): Promise<EvidenceView> {
  if (!(await existsPath(engine.root))) return { items: [] }
  const items = await engine.store.listEntities('evidence', EvidenceSchema)
  return {
    items: items.map((e) => ({
      id: e.id,
      title: oneLine(e.title, 160),
      summary: oneLine(e.summary, 400),
      path: e.path,
      bytes: e.bytes,
      sha256: e.sha256 ?? null,
      created_at: e.created_at
    }))
  }
}

export interface FindingView {
  id: string
  mode: string
  title: string
  overview: string
  location: string
  steps: string
  impact: string
  remediation: string
  evidence: string[]
  facts: string[]
  created_at: string
}

export interface ReportView2 {
  generated_at: string
  origin: string
  goal: string
  facts: number
  intents: { open: number; done: number }
  assignments: Record<string, number>
  reports: ReportView[]
  effects: Record<string, number>
  findings: FindingView[]
  finding_modes: Record<string, number>
}/** Engagement report: the numbers a human reads at the end of a run. */
export async function buildReport(engine: PrismEngine): Promise<ReportView2> {
  if (!(await existsPath(engine.root))) {
    return {
      generated_at: new Date().toISOString(),
      origin: '',
      goal: '',
      facts: 0,
      intents: { open: 0, done: 0 },
      assignments: {},
      reports: [],
      effects: {},
      findings: [],
      finding_modes: {}
    }
  }
  const project = await engine.store.loadProject()
  const [intents, facts, assignments, reports, effects, findings] = await Promise.all([
    engine.store.listIntents(),
    engine.store.listFacts(),
    engine.listAssignments(),
    engine.listReports(),
    engine.listEffects(),
    engine.listFindings()
  ])
  const tally = (values: string[]) =>
    values.reduce<Record<string, number>>((acc, v) => {
      acc[v] = (acc[v] ?? 0) + 1
      return acc
    }, {})
  return {
    generated_at: new Date().toISOString(),
    origin: project.origin,
    goal: project.goal,
    facts: facts.filter((f) => f.id !== 'goal').length,
    intents: { open: intents.filter((i) => i.to === null).length, done: intents.filter((i) => i.to !== null).length },
    assignments: tally(assignments.map((a) => a.status)),
    reports: reports.map((r) => ({
      id: r.id,
      assignment_id: r.assignment_id,
      kind: r.kind,
      text: oneLine(r.text, 400),
      facts: r.facts
    })),
    effects: tally(effects.map((e) => e.status)),
    findings: findings.map((f) => ({
      id: f.id,
      mode: f.mode,
      title: oneLine(f.title, 200),
      overview: f.overview,
      location: f.location,
      steps: f.steps,
      impact: f.impact,
      remediation: f.remediation,
      evidence: f.evidence,
      facts: f.facts,
      created_at: f.created_at
    })),
    finding_modes: tally(findings.map((f) => f.mode))
  }
}

export type GraphNodeKind = 'fact' | 'intent' | 'assignment'

export interface GraphNode {
  id: string
  kind: GraphNodeKind
  /** Compact label for the node box; assignment nodes keep their own aNNN id. */
  label: string
  /** Derived frontier state for intents, assignment status otherwise. */
  state: string
  /** Unabridged human-facing heading for hover and the selected-node drawer. */
  title?: string
  /** Supporting text (fact summary or intent details). */
  detail?: string
  // Assignment-only metadata: enough to explain what the dispatch was for.
  intent_id?: string
  backend?: string
  attempts?: number
  worker_session?: string | null
  resume_of?: string | null
  created_at?: string
  updated_at?: string | null
  reports?: ReportDigest[]
  executions?: ExecutionDigest[]
}

export interface GraphEdge {
  from: string
  to: string
  kind: 'from' | 'result' | 'claim'
}

export interface GraphView {
  present: boolean
  nodes: GraphNode[]
  edges: GraphEdge[]
  counts: { fact: number; intent: number; assignment: number }
  /** Live activity totals, shown alongside the DAG instead of as clutter nodes. */
  activity: { reports: number; executions: number; evidence: number }
}

/**
 * Graph view: the fact-intent reasoning DAG plus the assignments that claim its
 * intents. Live activity (reports, executions, evidence) is surfaced as counts,
 * not as one node per report: dumping 25 progress reports into the graph turned
 * it into a useless tall column (BUG-004).
 */
export async function buildGraph(engine: PrismEngine): Promise<GraphView> {
  const empty: GraphView = {
    present: false,
    nodes: [],
    edges: [],
    counts: { fact: 0, intent: 0, assignment: 0 },
    activity: { reports: 0, executions: 0, evidence: 0 }
  }
  if (!(await engine.exists())) return empty
  const [intents, facts, assignments, reports, executions, evidence] = await Promise.all([
    engine.store.listIntents(),
    engine.store.listFacts(),
    engine.listAssignments(),
    engine.listReports(),
    engine.listExecutions(),
    engine.store.listEntities('evidence', EvidenceSchema)
  ])
  const frontier = classify(intents, facts)
  const stateOf = new Map<string, string>()
  for (const [state, list] of Object.entries(frontier)) {
    for (const entry of list as { id: string }[]) stateOf.set(entry.id, state)
  }

  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []
  const intentById = new Map(intents.map((intent) => [intent.id, intent]))
  const reportsByAssignment = new Map<string, ReportDigest[]>()
  for (const report of reports) {
    const list = reportsByAssignment.get(report.assignment_id) ?? []
    list.push(reportDigest(report))
    reportsByAssignment.set(report.assignment_id, list)
  }
  const executionsByAssignment = new Map<string, ExecutionDigest[]>()
  for (const execution of executions) {
    const list = executionsByAssignment.get(execution.assignment_id) ?? []
    list.push({
      id: execution.id,
      assignment_id: execution.assignment_id,
      status: execution.status,
      command: oneLine(execution.command, 4000),
      exit_code: exitCodeOf(execution.result),
      result: execution.result,
      created_at: execution.created_at,
      updated_at: execution.updated_at ?? null
    })
    executionsByAssignment.set(execution.assignment_id, list)
  }
  for (const fact of facts) {
    nodes.push({
      id: fact.id,
      kind: 'fact',
      label: oneLine(fact.title, 120),
      state: 'fact',
      title: fact.title,
      detail: oneLine(fact.summary, 4000)
    })
  }
  for (const intent of intents) {
    nodes.push({
      id: intent.id,
      kind: 'intent',
      label: oneLine(intent.description, 120),
      state: stateOf.get(intent.id) ?? 'unknown',
      title: oneLine(intent.description, 4000)
    })
    for (const from of intent.from) edges.push({ from, to: intent.id, kind: 'from' })
    if (intent.to !== null) edges.push({ from: intent.id, to: intent.to, kind: 'result' })
  }
  for (const assignment of assignments) {
    // Keep label as the assignment's own id (a001…): four dispatches of one
    // intent must remain distinct nodes (BUG-004). The human purpose lives in
    // title/metadata so the graph no longer looks like an unexplained id list.
    const intent = intentById.get(assignment.intent_id)
    const assignmentReports = (reportsByAssignment.get(assignment.id) ?? []).slice(-5)
    const assignmentExecutions = (executionsByAssignment.get(assignment.id) ?? []).slice(-5)
    nodes.push({
      id: assignment.id,
      kind: 'assignment',
      label: assignment.id,
      state: assignment.status,
      title: oneLine(intent?.description ?? assignment.intent_id, 4000),
      intent_id: assignment.intent_id,
      backend: assignment.backend,
      attempts: assignment.attempts,
      worker_session: assignment.worker_session,
      resume_of: assignment.resume_of,
      created_at: assignment.created_at,
      updated_at: assignment.updated_at ?? null,
      reports: assignmentReports,
      executions: assignmentExecutions
    })
    edges.push({ from: assignment.intent_id, to: assignment.id, kind: 'claim' })
  }

  return {
    present: true,
    nodes,
    edges,
    counts: {
      fact: nodes.filter((n) => n.kind === 'fact').length,
      intent: nodes.filter((n) => n.kind === 'intent').length,
      assignment: nodes.filter((n) => n.kind === 'assignment').length
    },
    activity: { reports: reports.length, executions: executions.length, evidence: evidence.length }
  }
}
