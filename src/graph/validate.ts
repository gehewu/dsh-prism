// Read-only integrity audit: schema, references, dependencies and result links.
import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { COUNTER_KINDS, EvidenceSchema, FactSchema, IntentSchema, ProjectSchema, type Fact, type Intent } from './types.js'

export interface ValidationReport {
  ok: boolean
  errors: string[]
  warnings: string[]
}

async function readNodes<T>(
  dir: string,
  schema: z.ZodType<T>,
  kind: string,
  errors: string[]
): Promise<T[]> {
  let files: string[]
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.json'))
  } catch {
    return []
  }
  const seen = new Set<string>()
  const out: T[] = []
  for (const f of files) {
    try {
      const parsed = schema.parse(JSON.parse(await readFile(join(dir, f), 'utf8')))
      const id = (parsed as unknown as { id?: string }).id
      if (id && f !== `${id}.json`) {
        errors.push(`${kind} file ${f} declares id '${id}' (filename mismatch)`)
      }
      if (id && seen.has(id)) {
        errors.push(`${kind} duplicate id '${id}'`)
        continue
      }
      if (id) seen.add(id)
      out.push(parsed)
    } catch (err) {
      errors.push(`${kind} file ${f} is invalid: ${(err as Error).message}`)
    }
  }
  return out
}

/** Read-only recovery check. Do not follow links, open bodies, or delete ambiguous files. */
async function checkFileIndex(root: string, errors: string[], warnings: string[]) {
  const index = join(root, 'evidence')
  const recorded = new Set<string>()
  let hasFiles = false
  try {
    if (!(await lstat(index)).isDirectory()) throw new Error('Not a local directory')
    for (const entry of await readdir(index, { withFileTypes: true })) {
      if (entry.name === 'files') {
        hasFiles = entry.isDirectory()
        if (!hasFiles) warnings.push('Unexpected file or link at evidence/files')
      }
      if (!entry.name.endsWith('.json')) continue
      if (!/^e\d{3,}\.json$/.test(entry.name)) {
        warnings.push('Unclassified JSON in evidence index; review legacy files manually')
        continue
      }
      try {
        if (!entry.isFile()) throw new Error('Not a regular file')
        const record = EvidenceSchema.parse(JSON.parse(await readFile(join(index, entry.name), 'utf8')))
        if (entry.name !== `${record.id}.json`) throw new Error('ID mismatch')
        recorded.add(record.path.replaceAll('\\', '/'))
      } catch {
        errors.push(`Invalid evidence index record ${entry.name}`)
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') errors.push('Cannot read evidence index')
    return
  }
  async function checkFolder(relative: string) {
    for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
      const path = `${relative}/${entry.name}`
      if (entry.isDirectory()) await checkFolder(path)
      else if (!entry.isFile() || !recorded.has(path)) warnings.push(`Unregistered file; review manually: ${path}`)
    }
  }
  try {
    if (hasFiles) await checkFolder('evidence/files')
  } catch {
    warnings.push('File index check incomplete')
  }
}

export async function validateGraph(root: string): Promise<ValidationReport> {
  const errors: string[] = []
  const warnings: string[] = []

  let project
  try {
    project = ProjectSchema.parse(JSON.parse(await readFile(join(root, 'project.json'), 'utf8')))
  } catch (err) {
    errors.push(`project.json invalid: ${(err as Error).message}`)
    return { ok: false, errors, warnings }
  }

  await checkFileIndex(root, errors, warnings)
  for (const k of COUNTER_KINDS) {
    if (typeof project.counters[k] !== 'number') errors.push(`project counters missing '${k}'`)
  }

  const facts = await readNodes<Fact>(join(root, 'facts'), FactSchema, 'fact', errors)
  const intents = await readNodes<Intent>(join(root, 'intents'), IntentSchema, 'intent', errors)
  const factIds = new Set(facts.map((f) => f.id))

  for (const i of intents) {
    for (const from of i.from) {
      if (!factIds.has(from)) errors.push(`intent ${i.id} from-fact ${from} does not exist`)
    }
    if (i.to !== null && i.to !== 'goal' && !factIds.has(i.to)) {
      errors.push(`intent ${i.id} result ${i.to} does not exist`)
    }
    if (i.from.length > 0 && !i.from.every((f) => f !== i.id)) {
      // no-op guard; intents reference facts, not intents
    }
  }

  if (project.status === 'done' && !intents.some((i) => i.to === 'goal')) {
    warnings.push("project marked 'done' but no intent targets the goal")
  }

  return { ok: errors.length === 0, errors, warnings }
}
