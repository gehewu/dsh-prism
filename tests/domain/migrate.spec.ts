import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { migrate, CURRENT_SCHEMA_VERSION } from '../../src/domain/migrate'
import { PrismEngine } from '../../src/engine/engine'
import { validateGraph } from '../../src/graph/validate'
import { buildReport } from '../../src/projection/readmodel'

let root: string

beforeEach(async () => {
  root = join(await mkdtemp(join(tmpdir(), 'prism-mig-')), '.prism')
  await mkdir(join(root, 'facts'), { recursive: true })
})
afterEach(async () => {
  await rm(join(root, '..'), { recursive: true, force: true })
})

const legacyProject = (extra: Record<string, unknown> = {}) => ({
  id: 'proj',
  origin: 'acme',
  authorization: 'SOE',
  goal: 'g',
  status: 'active',
  counters: { fact: 0, intent: 0, hint: 0, worker: 0, message: 0, evidence: 0 },
  created_at: '2026-11-01T00:00:00.000Z',
  ...extra
})

describe('schema migration', () => {
  it('adds schema_version to a legacy project.json that lacks it', async () => {
    await writeFile(join(root, 'project.json'), JSON.stringify(legacyProject()), 'utf8')
    const v = await migrate(root)
    expect(v).toBe(CURRENT_SCHEMA_VERSION)
    const saved = JSON.parse(await readFile(join(root, 'project.json'), 'utf8'))
    expect(saved.schema_version).toBe(CURRENT_SCHEMA_VERSION)
  })

  it('is idempotent: running twice yields the same version', async () => {
    await writeFile(join(root, 'project.json'), JSON.stringify(legacyProject()), 'utf8')
    const a = await migrate(root)
    const b = await migrate(root)
    expect(a).toBe(b)
    expect(b).toBe(CURRENT_SCHEMA_VERSION)
  })

  it('leaves v1 untouched on read and upgrades once on writable open', async () => {
    const engine = new PrismEngine(root)
    const original = JSON.stringify(legacyProject({ schema_version: 1, extension: 'retained' }))
    await writeFile(engine.store.projectFile, original)
    await buildReport(engine)
    expect(await readFile(engine.store.projectFile, 'utf8')).toBe(original)
    await engine.open()
    const migrated = await readFile(engine.store.projectFile, 'utf8')
    expect(JSON.parse(migrated)).toMatchObject({ counters: { finding: 0 }, extension: 'retained' })
    expect(await engine.schemaVersion()).toBe(CURRENT_SCHEMA_VERSION)
    expect((await validateGraph(root)).ok).toBe(true)
    await engine.open()
    expect(await readFile(engine.store.projectFile, 'utf8')).toBe(migrated)
    await expect(engine.addFinding({ title: 'test' })).resolves.toMatchObject({ id: 'fi001' })
  })

  it.each([[0, 8], [21, 21]])('preserves a high-water mark with prior counter %i', async (prior, expected) => {
    const project = legacyProject({ schema_version: 1, counters: { finding: prior } })
    await writeFile(join(root, 'project.json'), JSON.stringify(project))
    await mkdir(join(root, 'findings'))
    await writeFile(join(root, 'findings', 'fi008.json'), '{}')
    await migrate(root)
    const saved = JSON.parse(await readFile(join(root, 'project.json'), 'utf8'))
    expect(saved.counters.finding).toBe(expected)
    expect(await readFile(join(root, 'findings', 'fi008.json'), 'utf8')).toBe('{}')
  })

  it('does not advance the version on failure and can retry', async () => {
    const file = join(root, 'project.json')
    const original = JSON.stringify(legacyProject({ schema_version: 1 }))
    await writeFile(file, original)
    await writeFile(join(root, 'findings'), 'directory conflict')
    await expect(migrate(root)).rejects.toThrow()
    expect(await readFile(file, 'utf8')).toBe(original)
    expect(await readFile(join(root, 'findings'), 'utf8')).toBe('directory conflict')
    await rm(join(root, 'findings'))
    expect(await migrate(root)).toBe(CURRENT_SCHEMA_VERSION)
  })

  it('leaves an already-current project at the current version', async () => {
    await writeFile(
      join(root, 'project.json'),
      JSON.stringify(legacyProject({ schema_version: CURRENT_SCHEMA_VERSION })),
      'utf8'
    )
    expect(await migrate(root)).toBe(CURRENT_SCHEMA_VERSION)
  })
})
