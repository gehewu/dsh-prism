// Schema v2: additions are made only on writable open, never in a UI projection.
import { lstat, mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { atomicWriteJson, withLock } from '../graph/lock.js'
import { COUNTER_KINDS, ENTITY_DIRS, ProjectSchema } from '../graph/types.js'

export const CURRENT_SCHEMA_VERSION = 2

async function readProject(file: string) {
  const raw = JSON.parse(await readFile(file, 'utf8'))
  const project = ProjectSchema.parse(raw)
  const version = project.schema_version ?? 0
  if (version > CURRENT_SCHEMA_VERSION) throw new Error(`Unsupported project schema version: ${version}`)
  return { raw, project, version }
}

export async function migrate(root: string): Promise<number> {
  const file = join(root, 'project.json')
  try {
    if ((await readProject(file)).version === CURRENT_SCHEMA_VERSION) return CURRENT_SCHEMA_VERSION
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return CURRENT_SCHEMA_VERSION
    throw error
  }

  return withLock(join(root, '.lock'), async () => {
    // Another opener may have migrated or changed counters while we waited.
    const { raw, project, version } = await readProject(file)
    if (version === CURRENT_SCHEMA_VERSION) return version
    const dir = join(root, ENTITY_DIRS.findings)
    await mkdir(dir, { recursive: true })
    if (!(await lstat(dir)).isDirectory()) throw new Error('Invalid findings directory')
    const counters = { ...project.counters }
    for (const key of COUNTER_KINDS) counters[key] ??= 0
    for (const name of await readdir(dir)) {
      const match = /^fi(\d{3,})\.json$/.exec(name)
      if (match) counters.finding = Math.max(counters.finding!, Number(match[1]))
    }
    const updated = { ...raw, counters, schema_version: CURRENT_SCHEMA_VERSION }
    ProjectSchema.parse(updated)
    await atomicWriteJson(file, updated)
    return CURRENT_SCHEMA_VERSION
  })
}
