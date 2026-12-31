// ExecutionBackend contract. Every backend is fully asynchronous: `start`
// returns a handle immediately, `output` polls a cursor, `stop` terminates. A
// long scan must never block the commander or lose its ability to be steered
// and stopped.
import type { Backend, ExecStatus, SideEffect } from '../domain/index.js'

export interface ExecRequest {
  command: string
  cwd: string
  /** Wall-clock ceiling; the backend kills the process at the deadline. */
  timeoutMs?: number
  env?: Record<string, string>
}

export interface ExecHandle {
  ref: string
  backend: Backend
  started_at: string
}

export interface OutputChunk {
  chunk: string
  cursor: number
  status: ExecStatus
  exit_code: number | null
  /** True when the buffer dropped older output because the consumer fell behind. */
  truncated: boolean
}

export interface HealthStatus {
  backend: Backend
  ok: boolean
  /** True only after a real round trip to the backend succeeded. */
  verified: boolean
  detail: string
}

export interface ExecutionBackend {
  readonly kind: Backend
  healthCheck(): Promise<HealthStatus>
  start(request: ExecRequest): Promise<ExecHandle>
  output(ref: string, cursor: number): Promise<OutputChunk>
  stop(ref: string): Promise<void>
}

/** Action classes the policy layer understands. Unknown commands fall back to `unknown`. */
export const ACTION_CLASSES = [
  'scan',
  'read',
  'fetch',
  'write',
  'credential',
  'exploit',
  'submit',
  'unknown'
] as const
export type ActionClass = (typeof ACTION_CLASSES)[number]

const RULES: { action: ActionClass; effect: SideEffect; pattern: RegExp }[] = [
  { action: 'scan', effect: 'read', pattern: /\b(nmap|masscan|nikto|whatweb|rustscan|gobuster|ffuf|dirb|feroxbuster)\b/i },
  { action: 'credential', effect: 'write', pattern: /\b(hydra|medusa|john|hashcat|crackmapexec|secretsdump|kerberoast)\b/i },
  { action: 'exploit', effect: 'write', pattern: /\b(msfconsole|metasploit|sqlmap|nuclei|searchsploit|msfvenom|psexec)\b/i },
  // A fetched payload piped straight into an interpreter is code execution, not a read-only fetch.
  { action: 'exploit', effect: 'write', pattern: /\|\s*(?:sh|bash|zsh|dash|ksh|pwsh|powershell|cmd(?:\.exe)?|python[0-9.]*|node|perl|ruby|php|wscript|cscript|mshta)\b/i },
  { action: 'fetch', effect: 'read', pattern: /\b(curl|wget|iwr|invoke-webrequest|invoke-restmethod|http)\b/i },
  // Redirection is a write even without whitespace, and a download that runs
  // before it must not mask it by first-match classification.
  { action: 'write', effect: 'write', pattern: />>?|(?:^|[\s;|&])(?:tee|set-content|add-content|clear-content|out-file|new-item|remove-item|copy-item|move-item|rename-item|touch|chmod|chown|truncate|mkdir|rmdir|rm|del|erase|copy|move|ren|rename)(?=\s|$)/i },
  { action: 'write', effect: 'write', pattern: /\bcurl(?:\.exe)?\b[\s\S]*?\s(?:--(?:output(?:-dir|-document)?|remote-name(?:-all)?|dump-header|cookie-jar|trace(?:-ascii)?|libcurl)(?=\s|=|$)|-[A-Za-z]*[oODc][A-Za-z]*(?=\s|=|$))/i },
  { action: 'write', effect: 'write', pattern: /(?:^|\s)-outfile\b/i },
  // wget writes to disk by default; every successful download is treated as a write.
  { action: 'write', effect: 'write', pattern: /\bwget(?:\.exe)?\b/i },
  { action: 'write', effect: 'write', pattern: /\bnmap(?:\.exe)?\b[^\r\n|;&]*\s-o[A-Za-z-]/i },
  { action: 'write', effect: 'write', pattern: /\b(?:ffuf|gobuster|feroxbuster|nikto|nuclei|sqlmap|whatweb)\b[^\r\n|;&]*\s(?:-o\b|--output(?:-dir)?(?=\s|=|$))/i },
  { action: 'read', effect: 'read', pattern: /\b(type|cat|dir|ls|get-content|get-childitem|findstr|select-string|whoami|ipconfig|systeminfo|ping|echo|printf|nslookup|dig)\b/i },
  { action: 'submit', effect: 'write', pattern: /\b(git push|gh pr|npm publish|scp|rsync)\b/i }
]

/** How privileged an action is; used only to pick the audit-facing primary action. */
const ACTION_RISK: Record<ActionClass, number> = {
  read: 0,
  scan: 1,
  fetch: 2,
  write: 3,
  submit: 4,
  exploit: 5,
  credential: 6,
  unknown: 7
}

/** Read-only utilities that still send traffic and therefore need a known endpoint. */
const NETWORK_READ = /\b(ping|ping6|tracert|traceroute|pathping|nslookup|dig|host|resolvectl)\b/i
const ENDPOINT_ACTIONS = new Set<ActionClass>(['scan', 'fetch', 'credential', 'exploit'])

export interface Classification {
  /** Most privileged action found; retained for audit and existing callers. */
  action: ActionClass
  side_effect: SideEffect
  requires_confirm: boolean
  reason: string
  /** Every action class the command contains. Authorization must allow all of them. */
  matched: ActionClass[]
  /** True when the command is a network client/read tool and needs a parsed endpoint. */
  requires_endpoint: boolean
}

/**
 * Classify one command deterministically.
 *
 * All rules are considered, not just the first: a download plus redirection
 * is both fetch and write, and a scanner that writes an output file is both
 * scan and write. High-risk matches are retained together with the first
 * benign match. Anything unrecognised is unknown and requires confirmation;
 * callers must not silently rewrite unknown to a generic run grant.
 */
export function classifyCommand(command: string): Classification {
  const text = command.trim()
  if (text === '') {
    return {
      action: 'unknown', side_effect: 'unknown', requires_confirm: true,
      reason: 'empty command', matched: ['unknown'], requires_endpoint: false
    }
  }
  const hits = RULES.filter((rule) => rule.pattern.test(text))
  if (hits.length === 0) {
    return {
      action: 'unknown', side_effect: 'unknown', requires_confirm: true,
      reason: 'no policy class matched; defaulting to confirm', matched: ['unknown'], requires_endpoint: false
    }
  }
  const highRisk = hits.filter((rule) => rule.effect === 'write')
  const benign = hits.find((rule) => rule.effect !== 'write')
  const chosen = [...highRisk, ...(benign === undefined ? [] : [benign])]
  const matched = [...new Set(chosen.map((rule) => rule.action))]
  const primary = chosen.reduce((best, rule) => ACTION_RISK[rule.action] > ACTION_RISK[best.action] ? rule : best)
  const destructive = primary.effect === 'write'
  return {
    action: primary.action,
    side_effect: primary.effect,
    requires_confirm: destructive || primary.action === 'unknown',
    reason: 'matched ' + matched.join(', ') + '; primary ' + primary.action,
    matched,
    requires_endpoint: matched.some((action) => ENDPOINT_ACTIONS.has(action)) || NETWORK_READ.test(text)
  }
}
