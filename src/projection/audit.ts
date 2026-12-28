import { readdir } from 'node:fs/promises'
import { z } from 'zod'
import { MandateSchema } from '../domain/mandate.js'
import type { PrismEngine } from '../engine/engine.js'
import { ENTITY_DIRS } from '../graph/types.js'
import { WATCHDOG_OPS } from '../runtime/watchdog.js'

const timestamp = z.iso.datetime({ offset: true })
const revocation = z.object({ mandate_id: MandateSchema.shape.id, revoked_at: timestamp })
const safeguard = z.union([
  z.object({ kind: z.literal('request-human'), wrote_at: timestamp }),
  z.object({ wrote_at: timestamp, actions: z.array(z.object({ op: z.enum(WATCHDOG_OPS) })) })
])

type AuditEntry =
  | { kind: 'created' | 'review'; at: string }
  | { kind: 'issued' | 'revoked'; at: string; mandate: string }
  | { kind: 'safeguard'; at: string; actions: string[] }

// One item per stored record, not per operation. A review request can also be
// mentioned in a watchdog report; neither is evidence of a human decision.
export async function buildAudit(engine: PrismEngine) {
  const project = await engine.store.loadProject()
  const created = timestamp.safeParse(project.created_at)
  const entries: AuditEntry[] = []
  let incomplete = !created.success
  if (created.success) entries.push({ kind: 'created', at: created.data })

  // Don't turn unreadable directories into empty histories, and don't send raw
  // records, validation errors, or file paths to the browser.
  async function collect<T>(dir: string, schema: z.ZodType<T>, projectEntry: (row: T) => AuditEntry) {
    try {
      const files = await readdir(engine.store.entityDir(dir), { withFileTypes: true })
      for (const file of files) {
        if (!file.name.endsWith('.json')) continue
        if (!file.isFile()) { incomplete = true; continue }
        try {
          const id = file.name.slice(0, -5)
          const entry = projectEntry(await engine.store.readEntity(dir, id, schema))
          if ('mandate' in entry && entry.mandate !== id) { incomplete = true; continue }
          entries.push(entry)
        } catch {
          incomplete = true
        }
      }
    } catch (error) {
      // The watchdog directory is created only on the first safety notice.
      if (dir !== 'watchdog' || (error as NodeJS.ErrnoException).code !== 'ENOENT') incomplete = true
    }
  }

  await Promise.all([
    collect(ENTITY_DIRS.mandates, MandateSchema, (m) => ({
      kind: 'issued', at: timestamp.parse(m.created_at), mandate: m.id
    })),
    collect(ENTITY_DIRS.revocations, revocation, (r) => ({
      kind: 'revoked', at: r.revoked_at, mandate: r.mandate_id
    })),
    collect('watchdog', safeguard, (r) => 'kind' in r
      ? { kind: 'review', at: r.wrote_at }
      : { kind: 'safeguard', at: r.wrote_at, actions: [...new Set(r.actions.map((a) => a.op))] })
  ])
  entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.kind.localeCompare(a.kind))
  return {
    created_at: created.data ?? null,
    has_statement: project.authorization.trim().length > 0,
    incomplete,
    entries
  }
}
