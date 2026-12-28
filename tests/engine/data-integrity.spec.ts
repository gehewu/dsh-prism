import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateGraph } from '../../src/graph/validate'
import { PrismEngine } from '../../src/engine/engine'
import { buildBoard, buildEvidence, buildGraph } from '../../src/projection/readmodel'

let engine: PrismEngine
let root: string
const sample = { title: 'sample', summary: 'synthetic', content: 'first', path: 'evidence/sample.txt' }

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'prism-integrity-'))
  engine = new PrismEngine(root)
  await engine.init('local', 'integrity check')
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
})

describe('file ownership and metadata consistency', () => {
  it('refuses replacement and leaves an existing file and its record unchanged', async () => {
    const first = await engine.addEvidence(sample)
    await expect(engine.addEvidence({ ...sample, content: 'second' })).rejects.toMatchObject({ code: 'EEXIST' })
    expect(await readFile(join(root, first.path), 'utf8')).toBe(sample.content)
    expect((await buildEvidence(engine)).items).toEqual([first])
  })

  it('only one concurrent writer can own the same destination', async () => {
    const results = await Promise.allSettled(['A', 'B'].map((content) => engine.addEvidence({ ...sample, content })))
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const [item] = (await buildEvidence(engine)).items
    expect(await readFile(join(root, item!.path), 'utf8')).toBe(results[0]!.status === 'fulfilled' ? 'A' : 'B')
    expect((await buildEvidence(engine)).items).toHaveLength(1)
  })

  it('validates before creating files and rolls back only its own body after an index collision', async () => {
    await expect(engine.addEvidence({ ...sample, title: '' })).rejects.toThrow()
    expect(await readdir(join(root, 'evidence'))).toEqual([])
    const first = await engine.addEvidence(sample)
    await expect(engine.addEvidence({ ...sample, id: first.id, path: 'other.txt' })).rejects.toMatchObject({ code: 'EEXIST' })
    expect(await readdir(join(root, 'evidence', 'files'))).toEqual(['sample.txt'])
    expect((await buildEvidence(engine)).items).toEqual([first])
  })

  it('flags leftovers for manual review without removing or changing them', async () => {
    const item = await engine.addEvidence({ ...sample, path: 'nested/sample.txt' })
    const extra = join(root, 'evidence', 'files', 'nested', 'unregistered.txt')
    await writeFile(extra, 'existing data')
    const { ok, warnings } = await validateGraph(root)
    expect(ok).toBe(true)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('unregistered.txt')
    expect(await readFile(extra, 'utf8')).toBe('existing data')
    expect(await readFile(join(root, item.path), 'utf8')).toBe('first')
  })

  it('keeps old documents in place and only parses canonical index files', async () => {
    const original = await readFile(engine.store.projectFile, 'utf8')
    const legacy = join(root, 'evidence', 'ordinary.json')
    await writeFile(legacy, '{"message":"untouched"}')
    const item = await engine.addEvidence({ ...sample, content: '{}', path: 'project.json' })
    expect(item.path).toBe('evidence/files/project.json')
    expect((await buildBoard(engine)).counts.evidence).toBe(1)
    expect((await buildGraph(engine)).activity.evidence).toBe(1)
    expect((await buildEvidence(engine)).items).toEqual([item])
    expect((await engine.store.loadProject()).goal).toBe(JSON.parse(original).goal)
    expect(await readFile(legacy, 'utf8')).toBe('{"message":"untouched"}')
    await writeFile(join(root, 'evidence', 'e999.json'), '{}')
    await expect(buildEvidence(engine)).rejects.toThrow()
  })
})

describe('reference integrity', () => {
  it('rejects invalid, absent and unreadable references without creating a record', async () => {
    await expect(engine.addFinding({ title: 'sample', facts: ['invalid'] })).rejects.toThrow(/invalid fact/)
    await expect(engine.addFinding({ title: 'sample', facts: ['f999'], evidence: ['e999'] })).rejects.toThrow(/missing fact f999; .*missing evidence e999/)
    await writeFile(join(root, 'evidence', 'e001.json'), 'not JSON')
    await expect(engine.addFinding({ title: 'sample', evidence: ['e001'] })).rejects.toThrow(/unreadable evidence/)
    expect(await engine.listFindings()).toEqual([])
  })

  it('reports broken historical links without rewriting history', async () => {
    const original = await engine.addFinding({ title: 'sample', facts: ['goal'] })
    const old = { ...original, evidence: ['e999'] }
    await engine.importEntity('findings', old.id, old)
    const result = await engine.audit()
    expect(result.ok).toBe(false)
    expect(result.errors).toContain(`${old.id}: missing evidence e999`)
    expect(await engine.listFindings()).toEqual([old])
  })
})
