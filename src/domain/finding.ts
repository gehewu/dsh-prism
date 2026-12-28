// Finding — a structured report entry produced by the commander (a vulnerability
// for a pentest engagement, or a challenge solution for a CTF writeup). The
// five sections are deliberately plain text so they can be pasted into a
// vulnerability platform or a writeup without rewriting.
import { z } from 'zod'

export const FINDING_MODES = ['pentest', 'ctf'] as const
export type FindingMode = (typeof FINDING_MODES)[number]

export const FindingSchema = z.object({
  id: z.string().regex(/^fi\d{3,}$/, 'finding id must be fiNNN'),
  mode: z.enum(FINDING_MODES).default('pentest'),
  title: z.string().min(1),
  /** 漏洞概述 / 挑战概述 */
  overview: z.string().default(''),
  /** 漏洞位置 / 目标与入口 */
  location: z.string().default(''),
  /** 复现方法/步骤 / 解题步骤 */
  steps: z.string().default(''),
  /** 漏洞危害 / 收获与影响 */
  impact: z.string().default(''),
  /** 修复建议 / 防御建议 */
  remediation: z.string().default(''),
  evidence: z.array(z.string()).default([]),
  facts: z.array(z.string()).default([]),
  created_at: z.string().min(1)
})
export type Finding = z.infer<typeof FindingSchema>
