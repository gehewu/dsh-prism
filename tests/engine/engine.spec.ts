import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrismEngine } from '../../src/engine/engine'

let dir: string
let engine: PrismEngine
let root: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'prism-engine-'))
  root = join(dir, '.prism')
  engine = new PrismEngine(root)
  await engine.init('acme', 'find auth bypass')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function seedIntentAndMandate(actions = ['scan', 'read']) {
  const intent = await engine.store.addIntent({ description: 'probe 10.0.0.5' })
  const mandate = await engine.createMandate({
    policy_version: 'v1',
    scope: { targets: ['10.0.0.5'], actions, backends: ['local'] },
    strength: 'read',
    source: 'user',
    basis: 'SOE'
  })
  return { intent, mandate }
}

describe('PrismEngine: domain writers + integrity', () => {
  it('creates a mandate, assignment, report and reads them back', async () => {
    const { intent, mandate } = await seedIntentAndMandate()
    const a = await engine.createAssignment({ intent_id: intent.id, mandate_id: mandate.id, backend: 'local' })
    expect(a.id).toBe('a001')
    expect(a.status).toBe('spawned')
    const r = await engine.addReport({ assignment_id: a.id, kind: 'progress', text: 'started', facts: [] })
    expect(r.id).toBe('r001')
    expect((await engine.listReports()).length).toBe(1)
  })

  it('rejects a report or assignment that references a missing entity', async () => {
    await expect(engine.addReport({ assignment_id: 'a999', kind: 'progress', text: 'x' })).rejects.toThrow(/assignment/i)
    await expect(
      engine.createAssignment({ intent_id: 'i999', mandate_id: 'md999', backend: 'local' })
    ).rejects.toThrow(/intent|mandate/i)
  })

  it('deduplicates events by dedupe_key: a repeat does not create a second record', async () => {
    const e1 = await engine.recordEvent({ source: 'subagent/end', dedupe_key: 'run:1' })
    expect(e1.duplicate).toBe(false)
    const e2 = await engine.recordEvent({ source: 'subagent/end', dedupe_key: 'run:1' })
    expect(e2.duplicate).toBe(true)
    expect(e2.record.id).toBe(e1.record.id)
    expect((await engine.listEvents()).length).toBe(1)
  })

  it('persists effects across a fresh engine instance (no blind replay)', async () => {
    const fx = await engine.enqueueEffect({ kind: 'http', payload: { url: 'x' } })
    expect(fx.status).toBe('pending')
    const done = await engine.completeEffect(fx.id)
    expect(done.status).toBe('done')
    const unknownFx = await engine.enqueueEffect({ kind: 'http', payload: { url: 'y' } })
    await engine.markEffectUnknown(unknownFx.id)
    // fresh engine = simulated restart, same root
    const reopened = new PrismEngine(root)
    const list = await reopened.listEffects()
    expect(list.find((e) => e.id === fx.id)?.status).toBe('done')
    expect(list.find((e) => e.id === unknownFx.id)?.status).toBe('unknown')
  })

  it('refuses to replay an unknown effect without verification', async () => {
    const fx = await engine.enqueueEffect({ kind: 'http', payload: {} })
    await engine.markEffectUnknown(fx.id)
    await expect(engine.replayEffect(fx.id)).rejects.toThrow(/unknown|verify|check/i)
    // a done effect is a no-op replay
    const done = await engine.enqueueEffect({ kind: 'http', payload: {} })
    await engine.completeEffect(done.id)
    expect((await engine.replayEffect(done.id)).status).toBe('done')
  })

  it('tracks execution records with an output cursor', async () => {
    const { intent, mandate } = await seedIntentAndMandate()
    const a = await engine.createAssignment({ intent_id: intent.id, mandate_id: mandate.id, backend: 'local' })
    const ex = await engine.createExecution({ assignment_id: a.id, job_ref: 'job-1', side_effect: 'read' })
    expect(ex.output_cursor).toBe(0)
    const mid = await engine.updateExecution(ex.id, { output_cursor: 50 })
    expect(mid.output_cursor).toBe(50)
    const fin = await engine.updateExecution(ex.id, { status: 'done', result: 'ok' })
    expect(fin.status).toBe('done')
    expect(fin.result).toBe('ok')
  })

  it('marks running assignments as interrupted on recovery', async () => {
    const { intent, mandate } = await seedIntentAndMandate()
    const a = await engine.createAssignment({ intent_id: intent.id, mandate_id: mandate.id, backend: 'local' })
    await engine.setAssignmentStatus(a.id, 'running')
    const reopened = new PrismEngine(root)
    const paused = await reopened.recoverAssignments()
    expect(paused).toContain(a.id)
    expect((await reopened.getAssignment(a.id)).status).toBe('interrupted')
  })

  it('keeps a ready assignment terminal across recovery and repairs an older interrupted record with a terminal report', async () => {
    const { intent, mandate } = await seedIntentAndMandate()
    const ready = await engine.createAssignment({ intent_id: intent.id, mandate_id: mandate.id, backend: 'local' })
    await engine.setAssignmentStatus(ready.id, 'running')
    await engine.addReport({ assignment_id: ready.id, kind: 'ready', text: 'finished', facts: [] })
    await engine.setAssignmentStatus(ready.id, 'ready')

    const intent2 = await engine.store.addIntent({ description: 'second worker' })
    const legacy = await engine.createAssignment({ intent_id: intent2.id, mandate_id: mandate.id, backend: 'local' })
    await engine.setAssignmentStatus(legacy.id, 'running')
    await engine.addReport({ assignment_id: legacy.id, kind: 'ready', text: 'finished before restart', facts: [] })
    // Simulate the old recovery bug: a completed assignment was already marked interrupted.
    await engine.setAssignmentStatus(legacy.id, 'interrupted')

    const reopened = new PrismEngine(root)
    const interrupted = await reopened.recoverAssignments()
    expect(interrupted).not.toContain(ready.id)
    expect(interrupted).not.toContain(legacy.id)
    expect((await reopened.getAssignment(ready.id)).status).toBe('ready')
    expect((await reopened.getAssignment(legacy.id)).status).toBe('ready')
  })

  it('saves evidence content verbatim under .prism/evidence with its sha256, unredacted', async () => {
    const content = 'api_key=AKIA-not-real-but-shaped\npassword=hunter2\n'
    const evidence = await engine.addEvidence({ title: 'leaked config', summary: 'env file', content })
    expect(evidence.path).toBe('evidence/files/e001.txt')
    expect(evidence.bytes).toBe(Buffer.byteLength(content, 'utf8'))
    expect(evidence.sha256).toMatch(/^[0-9a-f]{64}$/)
    const saved = await readFile(join(root, evidence.path), 'utf8')
    expect(saved).toBe(content)
  })

  it('rejects an evidence path that escapes the engagement root', async () => {
    await expect(
      engine.addEvidence({ title: 'escape', summary: 'x', path: '../outside.txt', content: 'x' })
    ).rejects.toThrow(/escapes/i)
  })

  it('records a structured finding with a mode and five sections', async () => {
    await engine.addEvidence({ title: 'sample', summary: 'fixture' })
    await engine.store.addFact({ title: 'observed', summary: 'fixture', creator: 'test' })
    const finding = await engine.addFinding({
      mode: 'ctf',
      title: 'Flag via SQL injection',
      overview: 'Union-based SQLi in /login',
      location: 'http://10.0.0.5/login',
      steps: "1. ' OR 1=1 --\n2. dump flag",
      impact: 'auth bypass',
      remediation: 'parameterize queries',
      evidence: ['e001'],
      facts: ['f001']
    })
    expect(finding.id).toBe('fi001')
    expect(finding.mode).toBe('ctf')
    expect(finding.steps).toContain('OR 1=1')
    const reopened = new PrismEngine(root)
    expect((await reopened.listFindings()).map((f) => f.id)).toEqual(['fi001'])
  })
})
