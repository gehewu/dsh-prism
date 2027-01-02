// Prism client plugin — read-only conversation views.
//
// Plain-JS bundle in the host's documented `window.__ModuleLoader__` format, so
// it needs no bundler and no typert codegen. It reads `.prism/` through the
// host's read-only `/prism/view` route (see src/host/webrow.ts).
//
// Surface: one entry in `conversation.view` — the tab row that already holds
// 对话/轨迹. That is where the host puts a per-session view, it is scoped to one
// session, and the props carry that session's id, so nothing has to be scraped
// out of the DOM. The honest trade-off: an entry in this slot cannot hide itself
// per session (its only options are id/order/label), so a session without an
// engagement renders a short empty state instead of no tab at all. The old
// header button could hide, but it sat in the top-right corner and was easy to
// miss, which is exactly what the operator reported.
//
// Visuals: one injected sheet (`.prism-root`, `--p-*` tokens) instead of a
// hundred inline objects. Neutral colours are mixed from the host's own
// Canvas/CanvasText, so the panel follows the host theme without hardcoding a
// light or a dark palette.
window.__ModuleLoader__.load({
  id: 'dsh-prism',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const VIEW_IDS = ['overview', 'graph', 'frontier', 'workers', 'evidence', 'report', 'audit']

    const COPY = {
      zh: {
        tab: 'Prism',
        title: '实时状态',
        refresh: '刷新',
        loading: '读取 .prism/ …',
        failed: '读取失败',
        absent: '此会话没有 Prism engagement',
        absentHint: '在「Prism 渗透模式」会话里发起一次任务，图谱会自动出现在这里。',
        empty: '暂无数据',
        noSession: '未选中会话',
        live: '实时',
        readOnly: '只读',
        overview: '总览',
        audit: '审计时间线',
        project: '项目档案',
        goal: '项目目标',
        statement: '授权声明',
        onFile: '已记录', missing: '未记录', unknownDate: '时间未知',
        statementNote: '仅标明是否留有声明，不代表授权当前有效。',
        recentAudit: '最近审计记录', showAudit: '查看全部记录',
        coverage: '仅显示工作目录中留存的项目、授权和安全保护记录，按本地时间倒序排列。',
        partial: '部分审计记录无法读取或校验，以下内容可能不完整。',
        filter: '筛选审计记录', all: '全部', authorization: '授权变更', safety: '安全保护',
        noRecords: '没有符合条件的审计记录', more: '显示更多',
        created: '项目创建', issued: '授权凭证签发', revoked: '授权凭证撤销',
        review: '已请求人工复核', safeguard: '保护机制报告',
        operations: { pause: '暂停', interrupt: '中断', 'request-human': '请求人工复核', 'write-watchdog-report': '记录报告' },
        graph: '图谱',
        frontier: '前沿',
        workers: '工兵',
        evidence: '证据',
        report: '报告',
        facts: '事实',
        intentsOpen: '意图 · 开放',
        intentsDone: '意图 · 完成',
        openIntents: '待办意图',
        activeWorkers: '在跑工兵',
        blocked: '受阻',
        nodes: '节点',
        edges: '边',
        legendFact: '事实',
        legendIntent: '意图',
        legendAssignment: '派单',
        legendReport: '报告',
        legendEvidence: '证据',
        selectHint: '点击节点查看详情',
        assignments: '派单',
        executions: '执行',
        effects: '副作用',
        generatedAt: '生成于',
        intent: '意图',
        mandate: '范围',
        backend: '后端',
        attempts: '尝试',
        resume: '接班',
        recentReports: '最近回报',
        cursor: '游标',
        job: '作业',
        findings: '结构化发现',
        findingPentest: '渗透测试报告',
        findingCtf: 'CTF Writeup',
        findingOverview: '漏洞概述',
        findingLocation: '漏洞位置',
        findingSteps: '复现方法/步骤',
        findingImpact: '漏洞危害',
        findingRemediation: '修复建议',
        ctfOverview: '挑战概述',
        ctfLocation: '目标与入口',
        ctfSteps: '解题步骤',
        ctfImpact: '收获与影响',
        ctfRemediation: '防御建议',
        noFindings: '暂无结构化发现',
        sha256: 'SHA-256',
        states: {
          fact: '事实', ready: '就绪', available: '可派发', running: '运行中', spawned: '已派工',
          waiting: '等待回报', blocked: '受阻', failed: '失败', done: '已完成', interrupted: '已中断',
          paused: '已暂停', cancelled: '已取消', stopped: '已停止', unknown: '未知', progress: '进行中'
        },
        reportKinds: {
          progress: '进度回报', waiting: '等待回报', ready: '完成回报', blocked: '阻塞回报',
          failed: '失败回报', cancelled: '取消回报'
        },
        frontierGroups: { ready: '可派发', running: '运行中', blocked: '受阻', done: '已完成' },
        status: '状态', purpose: '派单目的', details: '详情',
        dependencies: '前置事实', missingFacts: '缺少前置事实', awaitingConfirm: '等待确认',
        confirmed: '已确认', noDependencies: '无前置依赖', prerequisitesReady: '前置已满足',
        resultFact: '结果事实', claimedBy: '认领派单', unassigned: '尚未认领', backendLabel: '后端',
        confirmation: '确认要求', needsConfirmation: '需要确认', confirmationNotRequired: '无需确认',
        activeAssignments: '运行中的工兵', startedAssignments: '已启动过的工兵',
        unstartedAssignments: '未启动工兵的派单', startedWorkerCount: '实际启动过工兵的派单数',
        noActiveAssignments: '当前没有运行中的工兵', latestReport: '最近回报', noReports: '尚无回报',
        noExecutions: '尚无执行记录', reportsShort: '回报', executionsShort: '执行',
        workerSession: '工兵会话', createdAt: '创建', updatedAt: '更新', reportHistory: '回报记录',
        executionHistory: '执行记录', olderReports: '条更早回报未在此展开', reportCount: '回报总数',
        expand: '展开', collapse: '收起', totalAssignments: '派单总数', startedWorkers: '实际启动',
        cancelledUnstarted: '取消且未启动'
      },
      en: {
        tab: 'Prism',
        title: 'Live state',
        refresh: 'Refresh',
        loading: 'Reading .prism/ …',
        failed: 'Read failed',
        absent: 'No Prism engagement in this session',
        absentHint: 'Start a task in a Prism session and the graph appears here.',
        empty: 'No data yet',
        noSession: 'No session selected',
        live: 'live',
        readOnly: 'read-only',
        overview: 'Overview',
        audit: 'Audit timeline',
        project: 'Project details',
        goal: 'Project goal',
        statement: 'Authorization statement',
        onFile: 'On file', missing: 'Not recorded', unknownDate: 'Unknown time',
        statementNote: 'A statement on file does not establish current authorization.',
        recentAudit: 'Recent audit records', showAudit: 'View all records',
        coverage: 'Stored project, authorization and safety records only. Newest first, in local time.',
        partial: 'Some audit records could not be read or validated. This history may be incomplete.',
        filter: 'Filter audit records', all: 'All', authorization: 'Authorization', safety: 'Safeguards',
        noRecords: 'No matching audit records', more: 'Show more',
        created: 'Project created', issued: 'Mandate issued', revoked: 'Mandate revoked',
        review: 'Human review requested', safeguard: 'Safeguard report',
        operations: { pause: 'Pause', interrupt: 'Interrupt', 'request-human': 'Request review', 'write-watchdog-report': 'Record report' },
        graph: 'Graph',
        frontier: 'Frontier',
        workers: 'Workers',
        evidence: 'Evidence',
        report: 'Report',
        facts: 'Facts',
        intentsOpen: 'Intents open',
        intentsDone: 'Intents done',
        openIntents: 'Open intents',
        activeWorkers: 'Active workers',
        blocked: 'Blocked',
        nodes: 'nodes',
        edges: 'edges',
        legendFact: 'fact',
        legendIntent: 'intent',
        legendAssignment: 'assignment',
        legendReport: 'report',
        legendEvidence: 'evidence',
        selectHint: 'Click a node for detail',
        assignments: 'Assignments',
        executions: 'Executions',
        effects: 'Effects',
        generatedAt: 'generated',
        intent: 'Intent',
        mandate: 'Mandate',
        backend: 'Backend',
        attempts: 'Tries',
        resume: 'Resume',
        recentReports: 'Recent reports',
        cursor: 'Cursor',
        job: 'Job',
        findings: 'Structured findings',
        findingPentest: 'Pentest report',
        findingCtf: 'CTF writeup',
        findingOverview: 'Overview',
        findingLocation: 'Location',
        findingSteps: 'Reproduction steps',
        findingImpact: 'Impact',
        findingRemediation: 'Remediation',
        ctfOverview: 'Challenge overview',
        ctfLocation: 'Target and entry point',
        ctfSteps: 'Solution steps',
        ctfImpact: 'Takeaways and impact',
        ctfRemediation: 'Defense advice',
        noFindings: 'No structured findings yet',
        sha256: 'SHA-256',
        states: {
          fact: 'Fact', ready: 'Ready', available: 'Dispatchable', running: 'Running', spawned: 'Spawned',
          waiting: 'Waiting', blocked: 'Blocked', failed: 'Failed', done: 'Done', interrupted: 'Interrupted',
          paused: 'Paused', cancelled: 'Cancelled', stopped: 'Stopped', unknown: 'Unknown', progress: 'In progress'
        },
        reportKinds: {
          progress: 'Progress report', waiting: 'Waiting report', ready: 'Completion report', blocked: 'Blocked report',
          failed: 'Failure report', cancelled: 'Cancellation report'
        },
        frontierGroups: { ready: 'Ready to dispatch', running: 'Running', blocked: 'Blocked', done: 'Done' },
        status: 'Status', purpose: 'Assignment purpose', details: 'Details',
        dependencies: 'Prerequisite facts', missingFacts: 'Missing prerequisites', awaitingConfirm: 'Awaiting confirmation',
        confirmed: 'Confirmed', noDependencies: 'No prerequisites', prerequisitesReady: 'Prerequisites satisfied',
        resultFact: 'Result fact', claimedBy: 'Claimed by', unassigned: 'Unclaimed', backendLabel: 'Backend',
        confirmation: 'Confirmation', needsConfirmation: 'Confirmation required', confirmationNotRequired: 'Not required',
        activeAssignments: 'Running workers', startedAssignments: 'Assignments that started a worker',
        unstartedAssignments: 'Assignments with no worker started', startedWorkerCount: 'Assignments that actually started a worker',
        noActiveAssignments: 'No worker is running', latestReport: 'Latest report', noReports: 'No reports yet',
        noExecutions: 'No executions recorded', reportsShort: 'reports', executionsShort: 'executions',
        workerSession: 'Worker session', createdAt: 'Created', updatedAt: 'Updated', reportHistory: 'Reports',
        executionHistory: 'Executions', olderReports: 'older reports not expanded here', reportCount: 'Total reports',
        expand: 'Expand', collapse: 'Collapse', totalAssignments: 'Total assignments', startedWorkers: 'Actually started',
        cancelledUnstarted: 'Cancelled before start'
      }
    }

    // Status hues are the only fixed colours. Each one is always paired with a
    // text label, so nothing is encoded by colour alone; values sit at the
    // 500/600 step to stay legible on both a white and a near-black surface.
    const STATE_COLOR = {
      fact: '#0d9488',
      ready: '#d97706',
      available: '#0891b2',
      running: '#2563eb',
      spawned: '#2563eb',
      waiting: '#7c3aed',
      blocked: '#dc2626',
      failed: '#dc2626',
      done: '#16a34a',
      interrupted: '#b45309',
      paused: '#64748b',
      cancelled: '#64748b',
      unknown: '#64748b',
      pentest: '#0d9488',
      ctf: '#7c3aed'
    }
    const KIND_COLOR = { fact: '#0d9488', intent: '#7c3aed', assignment: '#2563eb' }
    // Legend label key per node kind, so adding a kind touches one place.
    const LEGEND_KEY = { fact: 'legendFact', intent: 'legendIntent', assignment: 'legendAssignment' }

    const CSS = `
.prism-root {
  --p-fg: var(--dsw-alias-label-primary, CanvasText);
  --p-line: color-mix(in srgb, CanvasText 14%, transparent);
  --p-line-soft: var(--dsw-alias-border-l4, color-mix(in srgb, CanvasText 10%, transparent));
  --p-surface: color-mix(in srgb, CanvasText 3.5%, transparent);
  --p-surface-2: color-mix(in srgb, CanvasText 6%, transparent);
  --p-muted: var(--dsw-alias-label-secondary, color-mix(in srgb, CanvasText 72%, transparent));
  --p-faint: var(--dsw-alias-label-tertiary, color-mix(in srgb, CanvasText 60%, transparent));
  --p-accent: #0d9488;
  --p-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  container-type: inline-size;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  color: var(--p-fg);
  font: inherit;
  font-family: var(--dsw-font-family, inherit);
  font-size: 13px;
  line-height: 1.45;
}
.prism-root *, .prism-root *::before, .prism-root *::after { box-sizing: border-box; }
.prism-top { flex: 0 0 auto; padding: 14px 18px 10px; border-bottom: 1px solid var(--p-line-soft); }
.prism-head { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.prism-origin { overflow: hidden; text-overflow: ellipsis; max-width: 42%; font-size: 14px; font-weight: 650; letter-spacing: -0.01em; white-space: nowrap; }
.prism-goal {
  color: var(--p-muted); font-size: 12.5px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
}
.prism-head-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.prism-live {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; color: var(--p-muted);
  padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--p-line-soft);
}
.prism-live-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: #16a34a;
  box-shadow: 0 0 0 3px color-mix(in srgb, #16a34a 18%, transparent);
}
.prism-btn {
  appearance: none; font: inherit; font-size: 12px; color: var(--p-fg);
  background: transparent; border: 1px solid var(--p-line); border-radius: 7px;
  padding: 4px 10px; cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.prism-btn:hover { background: var(--p-surface-2); border-color: color-mix(in srgb, CanvasText 26%, transparent); }
.prism-btn:focus-visible { outline: 2px solid var(--p-accent); outline-offset: 2px; }
.prism-kpi { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
.prism-kpi-cell {
  flex: 1 1 0; min-width: 104px;
  border: 1px solid var(--p-line-soft); border-radius: 9px;
  padding: 7px 10px 8px; background: var(--p-surface);
}
.prism-kpi-num {
  font-size: 19px; font-weight: 620; letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums; line-height: 1.15;
}
.prism-kpi-label {
  margin-top: 1px; font-size: 10.5px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--p-faint);
}
.prism-tabs {
  flex: 0 0 auto; display: flex; gap: 2px; align-items: center;
  padding: 8px 18px; border-bottom: 1px solid var(--p-line-soft); overflow-x: auto;
}
.prism-tab {
  appearance: none; font: inherit; font-size: 12.5px; color: var(--p-muted);
  background: transparent; border: 0; padding: 5px 11px; border-radius: 7px;
  cursor: pointer; white-space: nowrap;
  transition: color 140ms ease, background-color 140ms ease;
}
.prism-tab:hover { color: var(--p-fg); background: var(--p-surface-2); }
.prism-tab[aria-selected="true"] {
  color: var(--p-fg); background: var(--p-surface-2);
  box-shadow: inset 0 -2px 0 0 var(--p-accent); font-weight: 600;
}
.prism-tab:focus-visible { outline: 2px solid var(--p-accent); outline-offset: 1px; }
.prism-tab-count { margin-left: 5px; font-size: 11px; color: var(--p-faint); font-variant-numeric: tabular-nums; }
.prism-body {
  flex: 1 1 auto; min-height: 0; overflow: auto;
  padding: 14px 18px 88px; scrollbar-width: thin;
}
.prism-body::-webkit-scrollbar { width: 10px; height: 10px; }
.prism-body::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, CanvasText 18%, transparent);
  border-radius: 6px; border: 3px solid transparent; background-clip: content-box;
}
.prism-card { border: 1px solid var(--p-line-soft); border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-settings-card-fill, var(--p-surface)); overflow: hidden; }
.prism-card-head {
  display: flex; align-items: center; gap: 8px; padding: 8px 12px;
  border-bottom: 1px solid var(--p-line-soft);
  font-size: 11px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--p-faint);
}
.prism-card-head .prism-count {
  margin-left: auto; letter-spacing: 0; text-transform: none; font-variant-numeric: tabular-nums;
}
.prism-row {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 8px 12px; border-top: 1px solid var(--p-line-soft);
}
.prism-row:first-child { border-top: 0; }
.prism-row:hover { background: var(--p-surface-2); }
.prism-mono { font-family: var(--p-mono); font-size: 11.5px; letter-spacing: -0.01em; }
.prism-id { color: var(--p-faint); flex: 0 0 auto; padding-top: 1px; }
.prism-digest { margin-top: 3px; font-size: 11.5px; color: var(--p-muted); overflow-wrap: anywhere; }
.prism-digest code { white-space: normal; user-select: all; }
.prism-digest code:focus-visible { outline: 2px solid var(--p-accent); outline-offset: 2px; }
.prism-row-main { min-width: 0; flex: 1 1 auto; }
.prism-row-title {
  font-size: 12.5px; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.prism-row-sub {
  margin-top: 2px; font-size: 11.5px; color: var(--p-muted); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.prism-chip {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; line-height: 16px; padding: 1px 7px; border-radius: 999px;
  border: 1px solid var(--p-line-soft); color: var(--p-muted); white-space: nowrap;
}
.prism-dot { width: 6px; height: 6px; border-radius: 50%; flex: 0 0 auto; }
.prism-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(244px, 1fr)); }
.prism-group-title {
  display: flex; align-items: center; gap: 6px; margin: 0 0 6px;
  font-size: 11px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--p-faint);
}
.prism-empty-cell {
  border: 1px dashed var(--p-line); border-radius: 9px;
  padding: 10px 12px; color: var(--p-faint); font-size: 12px;
}
.prism-graph-wrap { position: relative; }
.prism-graph-meta {
  text-align: right; font-size: 11.5px; color: var(--p-faint);
  margin-bottom: 6px; font-variant-numeric: tabular-nums;
}
.prism-graph { display: block; width: 100%; height: auto; }
.prism-node { cursor: pointer; }
.prism-node:focus { outline: none; }
.prism-node rect.prism-node-box {
  fill: color-mix(in srgb, CanvasText 4%, transparent);
  stroke: var(--p-line); stroke-width: 1;
  transition: fill 120ms ease, stroke 120ms ease;
}
.prism-node:hover rect.prism-node-box,
.prism-node:focus-visible rect.prism-node-box { fill: color-mix(in srgb, CanvasText 9%, transparent); }
.prism-node[data-selected="true"] rect.prism-node-box { stroke: var(--p-accent); stroke-width: 1.6; }
.prism-node text { fill: currentColor; }
.prism-edge { fill: none; stroke: currentColor; stroke-width: 1.1; }
.prism-detail {
  margin-top: 12px; border: 1px solid var(--p-line-soft);
  border-left: 3px solid var(--p-accent); border-radius: 9px;
  padding: 9px 12px; background: var(--p-surface);
}
.prism-detail-head { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.prism-detail-body { margin-top: 4px; font-size: 12px; color: var(--p-muted); overflow-wrap: anywhere; }
.prism-detail-title { margin-top: 6px; font-size: 13px; font-weight: 600; color: var(--p-fg); overflow-wrap: anywhere; }
.prism-detail-kv { margin: 6px 0 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 3px 12px; font-size: 12px; }
.prism-detail-kv dt { color: var(--p-faint); }
.prism-detail-kv dd { margin: 0; color: var(--p-muted); overflow-wrap: anywhere; }
.prism-detail-section { margin-top: 9px; padding-top: 7px; border-top: 1px solid var(--p-line-soft); }
.prism-detail-section-title { font-size: 10.5px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--p-faint); margin-bottom: 4px; }
.prism-detail-item { padding: 5px 0; }
.prism-detail-item + .prism-detail-item { border-top: 1px dashed var(--p-line-soft); }
.prism-detail-item-head { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.prism-detail-text { margin-top: 3px; font-size: 12px; color: var(--p-fg); opacity: 0.86; overflow-wrap: anywhere; white-space: pre-wrap; }
.prism-detail-empty { font-size: 12px; color: var(--p-faint); }
.prism-row-clickable { cursor: pointer; }
.prism-row-clickable:focus-visible { outline: 2px solid var(--p-accent); outline-offset: -2px; }
.prism-row-head { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; font-size: 12.5px; }
.prism-row-purpose { font-weight: 580; overflow-wrap: anywhere; }
.prism-row-title-full { display: block; overflow: visible; -webkit-line-clamp: unset; white-space: normal; }
.prism-row-report { margin-top: 4px; font-size: 12px; color: var(--p-fg); opacity: 0.86; overflow-wrap: anywhere; }
.prism-row-report-label { color: var(--p-faint); margin-right: 4px; }
.prism-row-note { margin-top: 3px; font-size: 11.5px; color: var(--p-faint); overflow-wrap: anywhere; }
.prism-inline-detail { margin: 2px 0 4px; border: 1px solid var(--p-line-soft); border-left: 3px solid var(--p-accent); border-radius: 8px; padding: 8px 11px; background: var(--p-surface); }
.prism-chevron { margin-left: auto; color: var(--p-faint); font-size: 11px; flex: 0 0 auto; }
.prism-collapse { margin-top: 12px; border: 1px solid var(--p-line-soft); border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-settings-card-fill, var(--p-surface)); overflow: hidden; }
.prism-collapse > summary { cursor: pointer; padding: 9px 12px; font-size: 11px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--p-faint); user-select: none; }
.prism-collapse > summary:hover { background: var(--p-surface-2); }
.prism-collapse > summary:focus-visible { outline: 2px solid var(--p-accent); outline-offset: -2px; }
.prism-collapse-count { margin-left: 6px; font-variant-numeric: tabular-nums; }
.prism-collapse-body { border-top: 1px solid var(--p-line-soft); }
.prism-stat-line { display: flex; gap: 12px; flex-wrap: wrap; margin: 0 0 8px; font-size: 11.5px; color: var(--p-faint); }
.prism-bar { height: 6px; border-radius: 999px; background: var(--p-surface-2); overflow: hidden; margin-top: 5px; }
.prism-bar-fill { height: 100%; border-radius: 999px; }
.prism-absent {
  flex: 1 1 auto; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 8px;
  padding: 48px 24px; text-align: center; color: var(--p-muted);
}
.prism-absent-title { font-size: 13.5px; color: var(--p-fg); }
.prism-absent-hint { font-size: 12px; max-width: 380px; }
.prism-foot {
  flex: 0 0 auto; display: flex; align-items: center; gap: 8px;
  padding: 7px 18px; border-top: 1px solid var(--p-line-soft);
  font-size: 11px; color: var(--p-faint);
}
.prism-foot .prism-spacer { margin-left: auto; }
.prism-audit { max-width: 880px; margin: 0 auto; display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.prism-audit h2 { margin: 0; font: inherit; font-weight: 600; font-size: 14px; }
.prism-audit p { margin: 0; color: var(--p-muted); font-size: 12px; line-height: 1.6; }
.prism-audit .prism-notice { padding: 10px 14px; border-inline-start: 3px solid currentColor; background: var(--p-surface-2); }
.prism-audit-header { display: flex; gap: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.prism-audit-header select { font: inherit; color: inherit; background: var(--dsw-alias-bg-layer-2, Canvas); padding: 5px 8px; border: 1px solid var(--p-line); border-radius: var(--dsw-radius-sm, 8px); }
.prism-summary { padding: 14px 16px; }
.prism-summary dl { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr); gap: 10px 20px; margin: 14px 0 10px; }
.prism-summary dt { color: var(--p-muted); }
.prism-summary dd { margin: 0; overflow-wrap: anywhere; }
.prism-history { list-style: none; margin: 0; padding: 0 14px; }
.prism-history li { position: relative; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; padding: 12px 0 12px 20px; }
.prism-history li::before { content: ''; position: absolute; left: 3px; top: 25px; bottom: -17px; border-left: 1px solid var(--p-line); }
.prism-history li:last-child::before { display: none; }
.prism-history li::after { content: ''; position: absolute; left: 0; top: 18px; width: 7px; height: 7px; border: 1.5px solid var(--p-muted); border-radius: 50%; }
.prism-history time { margin-left: auto; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--p-muted); }
.prism-history .prism-audit-detail { font-size: 12px; color: var(--p-muted); overflow-wrap: anywhere; }
.prism-audit .prism-empty-cell { margin: 12px; }
@container (max-width: 510px) {
  .prism-top, .prism-body, .prism-tabs, .prism-foot { padding-inline: 10px; }
  .prism-kpi { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .prism-kpi-cell { min-width: 0; padding: 5px 8px; display: flex; align-items: center; justify-content: space-between; gap: 5px; }
  .prism-kpi-num { font-size: 15px; }
  .prism-history time { width: 100%; }
  .prism-summary dl { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .prism-summary dd + dt { margin-top: 8px; }
}
@media (prefers-reduced-motion: reduce) { .prism-root * { transition: none !important; } }
`

    /** Inject the sheet once per document; headless contexts simply skip it. */
    function injectStyles() {
      try {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') return
        if (typeof document.getElementById === 'function' && document.getElementById('prism-style') !== null) return
        const el = document.createElement('style')
        el.id = 'prism-style'
        el.textContent = CSS
        const parent = document.head || document.documentElement
        if (parent !== null && parent !== undefined && typeof parent.appendChild === 'function') parent.appendChild(el)
      } catch {
        /* no DOM (tests, SSR) — inline styles still render */
      }
    }

    // ---- transport -------------------------------------------------------
    let basePath = null
    function candidatePaths() {
      if (basePath !== null) return [basePath]
      const paths = ['/prism/view']
      try {
        const absolute = new URL('prism/view', document.baseURI).toString()
        if (!paths.includes(absolute)) paths.push(absolute)
      } catch {
        /* relative only */
      }
      return paths
    }
    async function fetchView(view, sessionId) {
      const query = `view=${encodeURIComponent(view)}&session=${encodeURIComponent(sessionId)}`
      let lastError
      for (const path of candidatePaths()) {
        try {
          const response = await fetch(`${path}?${query}`, {
            headers: { accept: 'application/json' },
            credentials: 'same-origin'
          })
          if (!response.ok) {
            lastError = new Error(`HTTP ${response.status}`)
            continue
          }
          const body = await response.json()
          if (body === null || typeof body !== 'object' || body.ok !== true) {
            lastError = new Error((body && body.message) || 'malformed payload')
            continue
          }
          basePath = path
          return body.payload
        } catch (error) {
          lastError = error
        }
      }
      throw lastError instanceof Error ? lastError : new Error('view request failed')
    }

    // ---- data hook -------------------------------------------------------
    function useView(view, sessionId, intervalMs) {
      // `for` pins every payload to the session it was fetched for. The host may
      // keep one view instance alive across a session switch, so between the
      // switch and the first response the previous payload is still in state;
      // without this tag the panel shows the last session's graph under the new
      // session's header, which is worse than showing a spinner.
      const [state, setState] = React.useState({
        status: sessionId === null ? 'absent' : 'loading',
        payload: null,
        at: 0,
        for: sessionId, view
      })
      const [nonce, setNonce] = React.useState(0)
      const reload = React.useCallback(() => setNonce((n) => n + 1), [])
      React.useEffect(() => {
        if (sessionId === null || typeof sessionId !== 'string' || sessionId.length === 0) {
          setState({ status: 'absent', payload: null, at: 0, for: null })
          return
        }
        let cancelled = false
        let pending = false
        const run = async () => {
          if (pending || (typeof document !== 'undefined' && document.hidden)) return
          pending = true
          try {
            const payload = await fetchView(view, sessionId)
            if (!cancelled) setState({ status: 'ok', payload, at: Date.now(), for: sessionId, view })
          } catch (error) {
            if (!cancelled) setState({ status: 'error', payload: null, at: Date.now(), error: String(error && error.message), for: sessionId, view })
          } finally {
            pending = false
          }
        }
        void run()
        // The tab only mounts while it is selected, so this interval is the whole
        // polling story: no timers ticking behind a hidden view.
        const timer = intervalMs > 0 ? setInterval(run, intervalMs) : null
        return () => {
          cancelled = true
          if (timer !== null) clearInterval(timer)
        }
      }, [view, sessionId, intervalMs, nonce])
      return [state, reload]
    }

    // ---- primitives ------------------------------------------------------
    const ONE_LINE = (value) => String(value === undefined || value === null ? '' : value).replace(/\s+/g, ' ').trim()

    function clip(value, max) {
      const text = ONE_LINE(value)
      return text.length <= max ? text : `${text.slice(0, max - 1)}…`
    }

    /** Join non-empty row fragments with the middot separator. */
    function joinParts(parts) {
      const kept = parts.filter((part) => part !== null && part !== undefined && part !== '')
      const out = []
      kept.forEach((part, index) => {
        if (index > 0) out.push(' · ')
        out.push(part)
      })
      return out
    }

    /**
     * Clip by measured width, not by character count. A CJK glyph is roughly a
     * full em while a Latin one is about 0.55 of it, so counting characters let
     * Chinese labels run past the node border while English ones stopped short.
     */
    function fit(value, maxPx, size) {
      const text = ONE_LINE(value)
      let used = 0
      let out = ''
      for (const char of text) {
        const wide = /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/.test(char)
        const width = wide ? size : size * 0.55
        if (used + width > maxPx) return `${out}…`
        out += char
        used += width
      }
      return out
    }

    function stateColor(state) {
      return STATE_COLOR[state] ?? '#64748b'
    }

    function Dot(props) {
      return h('span', { className: 'prism-dot', style: { background: props.color ?? '#64748b' }, 'aria-hidden': 'true' })
    }

    function Chip(props) {
      return h(
        'span',
        { className: 'prism-chip' },
        props.color === undefined ? null : h(Dot, { color: props.color }),
        props.children
      )
    }

    function stateLabel(state, t) {
      return (t && t.states && t.states[state]) || String(state)
    }

    function reportKindLabel(kind, t) {
      return (t && t.reportKinds && t.reportKinds[kind]) || stateLabel(kind, t)
    }

    function StateChip(props) {
      const label = props.label ?? stateLabel(props.state, props.t)
      return h(Chip, { color: stateColor(props.state) }, label)
    }

    function formatTime(value) {
      if (value === null || value === undefined || value === '') return ''
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
    }

    function DetailRow(props) {
      return [
        h('dt', { key: 'dt' }, props.label),
        h('dd', { key: 'dd', ...(props.mono ? { className: 'prism-mono' } : {}) }, props.children)
      ]
    }

    function ReportDigestItem(props) {
      const report = props.report
      const t = props.t
      return h(
        'div',
        { className: 'prism-detail-item' },
        h(
          'div',
          { className: 'prism-detail-item-head' },
          h(StateChip, { state: report.kind, label: reportKindLabel(report.kind, t), t }),
          h('span', { className: 'prism-mono', style: { color: 'var(--p-faint)' } }, report.id),
          report.created_at ? h('span', { className: 'prism-mono', style: { color: 'var(--p-faint)' } }, formatTime(report.created_at)) : null
        ),
        h('div', { className: 'prism-detail-text' }, report.text)
      )
    }

    function ExecutionDigestItem(props) {
      const execution = props.execution
      const t = props.t
      return h(
        'div',
        { className: 'prism-detail-item' },
        h(
          'div',
          { className: 'prism-detail-item-head' },
          h(StateChip, { state: execution.status, t }),
          h('span', { className: 'prism-mono', style: { color: 'var(--p-faint)' } }, execution.id),
          props.assignmentId ? h('span', { className: 'prism-mono', style: { color: 'var(--p-muted)' } }, '· ' + props.assignmentId) : null,
          execution.exit_code === null || execution.exit_code === undefined
            ? null
            : h('span', { className: 'prism-mono', style: { color: 'var(--p-muted)' } }, `exit ${execution.exit_code}`)
        ),
        h('div', { className: 'prism-detail-text prism-mono' }, execution.command || '—')
      )
    }

    function Card(props) {
      return h(
        'section',
        { className: 'prism-card' },
        props.title === undefined
          ? null
          : h(
              'header',
              { className: 'prism-card-head' },
              props.title,
              props.count === undefined ? null : h('span', { className: 'prism-count' }, String(props.count))
            ),
        props.children
      )
    }

    function Empty(props) {
      return h('div', { className: 'prism-empty-cell' }, props.text ?? props.t.empty)
    }

    function Absent(props) {
      return h(
        'div',
        { className: 'prism-absent' },
        h(
          'svg',
          { width: 40, height: 40, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, 'aria-hidden': 'true' },
          h('circle', { cx: 6, cy: 12, r: 2.4, opacity: 0.45 }),
          h('circle', { cx: 18, cy: 6, r: 2.4, opacity: 0.45 }),
          h('circle', { cx: 18, cy: 18, r: 2.4, opacity: 0.45 }),
          h('path', { d: 'M8.3 11.2 15.7 6.8M8.3 12.8 15.7 17.2', opacity: 0.4 })
        ),
        h('div', { className: 'prism-absent-title' }, props.title ?? props.t.absent),
        props.hint === '' ? null : h('div', { className: 'prism-absent-hint' }, props.hint ?? props.t.absentHint)
      )
    }

    // ---- graph -----------------------------------------------------------
    const NODE_W = 240
    const NODE_H = 48
    const NODE_GAP = 8
    const COL_GAP = 78
    const COL_HEADER = 24

    const COLUMN_KINDS = ['fact', 'intent', 'assignment']
    const COLUMN = { fact: 0, intent: 1, assignment: 2 }

    /**
     * Three fixed columns, top-aligned.
     *
     * Top-aligning matters: with a long fact column and two intents, centring
     * each column pushed the intents and assignments to the vertical middle of a
     * 1000px-tall graph — off screen on first load, which made the graph look
     * like a list of facts. Anchoring every column at the top keeps the three
     * layers visible together no matter how lopsided the counts are.
     */
    function layoutGraph(nodes) {
      const columns = COLUMN_KINDS.map(() => [])
      for (const node of nodes) (columns[COLUMN[node.kind]] ?? columns[0]).push(node)
      const rows = Math.max(1, ...columns.map((list) => list.length))
      const height = COL_HEADER + rows * (NODE_H + NODE_GAP) - NODE_GAP
      const positions = new Map()
      columns.forEach((list, index) => {
        list.forEach((node, row) => {
          positions.set(node.id, { x: index * (NODE_W + COL_GAP), y: COL_HEADER + row * (NODE_H + NODE_GAP) })
        })
      })
      const width = COLUMN_KINDS.length * NODE_W + (COLUMN_KINDS.length - 1) * COL_GAP
      return { positions, width, height: Math.max(height, NODE_H) }
    }

    function edgePath(from, to) {
      const forward = to.x >= from.x
      const x1 = forward ? from.x + NODE_W : from.x
      const x2 = forward ? to.x : to.x + NODE_W
      const y1 = from.y + NODE_H / 2
      const y2 = to.y + NODE_H / 2
      const bend = Math.max(28, Math.abs(x2 - x1) * 0.38)
      const c1 = forward ? x1 + bend : x1 - bend
      const c2 = forward ? x2 - bend : x2 + bend
      return `M ${x1} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${x2} ${y2}`
    }

    function GraphView(props) {
      const t = props.t
      const payload = props.payload
      const [hover, setHover] = React.useState(null)
      const [selected, setSelected] = React.useState(null)
      const nodes = Array.isArray(payload && payload.nodes) ? payload.nodes : []
      const edges = Array.isArray(payload && payload.edges) ? payload.edges : []
      if (nodes.length === 0) return h(Empty, { t })

      const layout = layoutGraph(nodes)
      const byId = new Map(nodes.map((node) => [node.id, node]))
      const near = hover === null ? null : new Set([hover])
      if (near !== null) {
        for (const edge of edges) {
          if (edge.from === hover) near.add(edge.to)
          if (edge.to === hover) near.add(edge.from)
        }
      }
      const dim = (id) => (near === null || near.has(id) ? 1 : 0.32)
      const picked = selected === null ? null : byId.get(selected)
      const activity = (payload && payload.activity) || {}
      const activityText = ` · ${activity.reports ?? 0} ${t.report} · ${activity.executions ?? 0} ${t.executions} · ${activity.evidence ?? 0} ${t.evidence}`

      return h(
        'div',
        null,
        h('div', { className: 'prism-graph-meta' }, `${nodes.length} ${t.nodes} · ${edges.length} ${t.edges}${activityText}`),
        h(
          'div',
          { className: 'prism-card prism-graph-wrap', style: { padding: '14px 14px 10px' } },
          h(
            'svg',
            {
              className: 'prism-graph',
              viewBox: `-4 -4 ${layout.width + 8} ${layout.height + 8}`,
              style: { maxWidth: layout.width + 8 },
              role: 'img',
              'aria-label': `${nodes.length} ${t.nodes}, ${edges.length} ${t.edges}`
            },
            COLUMN_KINDS.map((kind, index) =>
              h(
                'g',
                { key: `h-${kind}` },
                h('circle', { cx: index * (NODE_W + COL_GAP) + 3, cy: 9, r: 3.2, fill: KIND_COLOR[kind] }),
                h(
                  'text',
                  {
                    x: index * (NODE_W + COL_GAP) + 12,
                    y: 13,
                    fontSize: 10.5,
                    letterSpacing: '0.06em',
                    className: 'prism-mono',
                    opacity: 0.62
                  },
                  t[LEGEND_KEY[kind]]
                )
              )
            ),
            edges.map((edge, index) => {
              const from = layout.positions.get(edge.from)
              const to = layout.positions.get(edge.to)
              if (from === undefined || to === undefined) return null
              const lit = hover !== null && (edge.from === hover || edge.to === hover)
              return h('path', {
                key: `e${index}`,
                className: 'prism-edge',
                d: edgePath(from, to),
                strokeOpacity: lit ? 0.6 : hover === null ? 0.22 : 0.07,
                strokeDasharray: edge.kind === 'result' ? '4 3' : undefined
              })
            }),
            nodes.map((node) => {
              const position = layout.positions.get(node.id)
              if (position === undefined) return null
              const color = node.kind === 'intent' || node.kind === 'assignment' ? stateColor(node.state) : KIND_COLOR[node.kind] ?? '#64748b'
              const headline = ONE_LINE(node.title ?? node.label)
              const stateText = node.kind === 'fact' ? '' : stateLabel(node.state, t)
              const toggle = () => setSelected((current) => (current === node.id ? null : node.id))
              return h(
                'g',
                {
                  key: node.id,
                  className: 'prism-node',
                  transform: `translate(${position.x},${position.y})`,
                  opacity: dim(node.id),
                  'data-selected': selected === node.id ? 'true' : 'false',
                  tabIndex: 0,
                  role: 'button',
                  'aria-expanded': selected === node.id ? 'true' : 'false',
                  'aria-label': `${t[LEGEND_KEY[node.kind]]} ${node.id}: ${headline}${stateText ? ' · ' + stateText : ''}`,
                  onMouseEnter: () => setHover(node.id),
                  onMouseLeave: () => setHover(null),
                  onFocus: () => setHover(node.id),
                  onBlur: () => setHover(null),
                  onClick: toggle,
                  onKeyDown: (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    toggle()
                  }
                },
                h('rect', { className: 'prism-node-box', width: NODE_W, height: NODE_H, rx: 9 }),
                h('rect', { width: 3, height: NODE_H - 12, x: 1.5, y: 6, rx: 1.5, fill: color, opacity: 0.9 }),
                h('circle', { cx: 15, cy: 15.5, r: 3.2, fill: color }),
                h('text', { x: 26, y: 18.5, fontSize: 10.5, className: 'prism-mono', opacity: 0.7 }, fit(node.id, 96, 10.5)),
                stateText === ''
                  ? null
                  : h('text', { x: NODE_W - 10, y: 18, textAnchor: 'end', fontSize: 10, style: { fill: color, fontWeight: 600 } }, fit(stateText, 104, 10)),
                h('text', { x: 26, y: 35, fontSize: 11.5 }, fit(headline, NODE_W - 38, 11.5)),
                h('title', null, `${t[LEGEND_KEY[node.kind]]} · ${stateText || stateLabel(node.state, t)}\n${node.id}\n${headline}${node.detail ? '\n' + node.detail : ''}`)
              )
            })
          )
        ),
        picked === null
          ? h('p', { style: { margin: '8px 2px 0', fontSize: 11.5, color: 'var(--p-faint)' } }, t.selectHint)
          : h(
              'div',
              { className: 'prism-detail' },
              h(
                'div',
                { className: 'prism-detail-head' },
                h(Dot, { color: picked.kind === 'intent' || picked.kind === 'assignment' ? stateColor(picked.state) : KIND_COLOR[picked.kind] }),
                h('span', { className: 'prism-mono' }, picked.id),
                h(Chip, null, t[LEGEND_KEY[picked.kind]]),
                picked.kind === 'fact' ? null : h(StateChip, { state: picked.state, t })
              ),
              h('div', { className: 'prism-detail-title' }, ONE_LINE(picked.title ?? picked.label)),
              picked.detail !== undefined && picked.detail !== '' && ONE_LINE(picked.detail) !== ONE_LINE(picked.title ?? picked.label)
                ? h('div', { className: 'prism-detail-text' }, picked.detail)
                : null,
              picked.kind !== 'assignment'
                ? null
                : h(
                    React.Fragment,
                    null,
                    h(
                      'dl',
                      { className: 'prism-detail-kv' },
                      h(DetailRow, { label: t.backendLabel }, picked.backend ?? '—'),
                      h(DetailRow, { label: t.attempts }, String(picked.attempts ?? 0)),
                      picked.worker_session === null || picked.worker_session === undefined
                        ? null
                        : h(DetailRow, { label: t.workerSession, mono: true }, picked.worker_session),
                      picked.created_at === undefined
                        ? null
                        : h(DetailRow, { label: t.createdAt }, formatTime(picked.created_at)),
                      picked.updated_at === null || picked.updated_at === undefined
                        ? null
                        : h(DetailRow, { label: t.updatedAt }, formatTime(picked.updated_at))
                    ),
                    h(
                      'div',
                      { className: 'prism-detail-section' },
                      h('div', { className: 'prism-detail-section-title' }, `${t.reportHistory} · ${Array.isArray(picked.reports) ? picked.reports.length : 0}`),
                      Array.isArray(picked.reports) && picked.reports.length > 0
                        ? picked.reports.map((report) => h(ReportDigestItem, { key: report.id, report, t }))
                        : h('div', { className: 'prism-detail-empty' }, t.noReports)
                    ),
                    h(
                      'div',
                      { className: 'prism-detail-section' },
                      h('div', { className: 'prism-detail-section-title' }, `${t.executionHistory} · ${Array.isArray(picked.executions) ? picked.executions.length : 0}`),
                      Array.isArray(picked.executions) && picked.executions.length > 0
                        ? picked.executions.map((execution) => h(ExecutionDigestItem, { key: execution.id, execution, t }))
                        : h('div', { className: 'prism-detail-empty' }, t.noExecutions)
                    )
                  )
            )
      )
    }

    // ---- frontier --------------------------------------------------------
    function intentReason(intent, state, t) {
      const missing = Array.isArray(intent.missing_from) ? intent.missing_from : []
      if (state === 'done') {
        return stateLabel(state, t) + (intent.to ? ' · ' + t.resultFact + ' ' + intent.to : '')
      }
      if (state === 'running') {
        return stateLabel(state, t) + ' · ' + t.claimedBy + ' ' + (intent.claimed_by ?? '—')
      }
      const parts = []
      if (missing.length > 0) parts.push(t.missingFacts + ': ' + missing.join(', '))
      if (intent.awaiting_confirmation || (intent.confirm && !intent.approved)) parts.push(t.awaitingConfirm)
      if (parts.length === 0) {
        parts.push(intent.from && intent.from.length > 0 ? t.prerequisitesReady + ': ' + intent.from.join(', ') : t.noDependencies)
      }
      if (intent.confirm && intent.approved) parts.push(t.confirmed)
      return (t.frontierGroups[state] || stateLabel(state, t)) + ' · ' + parts.join(' · ')
    }

    function FrontierView(props) {
      const t = props.t
      const payload = props.payload
      const [selected, setSelected] = React.useState(null)
      if (payload === null || typeof payload !== 'object') return h(Empty, { t })
      // frontier.classify() intentionally exposes every ready intent in both
      // ready and available. They are the same claimable work, not two tasks;
      // render the actionable set once and keep available out of the counters.
      const groups = ['ready', 'running', 'blocked', 'done']
      return h(
        'div',
        { style: { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' } },
        groups.map((key) => {
          const list = Array.isArray(payload[key]) ? payload[key] : []
          const basis = list.length === 0 ? '1 1 176px' : '2 1 260px'
          return h(
            'div',
            { key, style: { flex: basis, minWidth: 0 } },
            h(
              'h3',
              { className: 'prism-group-title' },
              h(Dot, { color: stateColor(key) }),
              t.frontierGroups[key] || stateLabel(key, t),
              h('span', { style: { marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' } }, String(list.length))
            ),
            list.length === 0
              ? h('div', { className: 'prism-empty-cell' }, '—')
              : h(
                  'div',
                  { className: 'prism-card' },
                  list.map((intent) => {
                    const state = intent.state || key
                    const expanded = selected === intent.id
                    const toggle = () => setSelected((current) => (current === intent.id ? null : intent.id))
                    const title = intent.detail || intent.description || ''
                    const missing = Array.isArray(intent.missing_from) ? intent.missing_from : []
                    return h(
                      React.Fragment,
                      { key: intent.id },
                      h(
                        'div',
                        {
                          className: 'prism-row prism-row-clickable',
                          role: 'button',
                          tabIndex: 0,
                          'aria-expanded': expanded ? 'true' : 'false',
                          onClick: toggle,
                          onKeyDown: (event) => {
                            if (event.key !== 'Enter' && event.key !== ' ') return
                            event.preventDefault()
                            toggle()
                          }
                        },
                        h('span', { className: 'prism-id prism-mono' }, intent.id),
                        h(
                          'div',
                          { className: 'prism-row-main' },
                          h('div', { className: 'prism-row-title prism-row-title-full' }, title),
                          h('div', { className: 'prism-row-sub', title: intentReason(intent, state, t) }, intentReason(intent, state, t))
                        ),
                        h('span', { className: 'prism-chevron', 'aria-hidden': 'true' }, expanded ? '▾' : '▸')
                      ),
                      expanded
                        ? h(
                            'div',
                            { className: 'prism-inline-detail', style: { margin: '0 12px 8px 46px' } },
                            h(StateChip, { state, label: t.frontierGroups[state] || stateLabel(state, t), t }),
                            h(
                              'dl',
                              { className: 'prism-detail-kv' },
                              h(DetailRow, { label: t.dependencies, mono: intent.from && intent.from.length > 0 }, intent.from && intent.from.length > 0 ? intent.from.join(', ') : t.noDependencies),
                              missing.length > 0 ? h(DetailRow, { label: t.missingFacts, mono: true }, missing.join(', ')) : null,
                              intent.to ? h(DetailRow, { label: t.resultFact, mono: true }, intent.to) : null,
                              h(DetailRow, { label: t.claimedBy, mono: true }, intent.claimed_by || t.unassigned),
                              h(DetailRow, { label: t.backendLabel, mono: true }, intent.backend || '—'),
                              h(DetailRow, { label: t.confirmation }, intent.awaiting_confirmation || (intent.confirm && !intent.approved) ? t.needsConfirmation : intent.confirm ? t.confirmed : t.confirmationNotRequired),
                              intent.created_at ? h(DetailRow, { label: t.createdAt }, formatTime(intent.created_at)) : null,
                              intent.updated_at ? h(DetailRow, { label: t.updatedAt }, formatTime(intent.updated_at)) : null
                            )
                          )
                        : null
                    )
                  })
                )
          )
        })
      )
    }

    // ---- workers ---------------------------------------------------------
    function WorkersView(props) {
      const t = props.t
      const payload = props.payload
      const assignments = Array.isArray(payload && payload.assignments) ? payload.assignments : []
      const executions = Array.isArray(payload && payload.executions) ? payload.executions : []
      const counts = (payload && payload.counts) || {}
      const [selected, setSelected] = React.useState(null)
      const byAssignment = new Map()
      for (const execution of executions) {
        const list = byAssignment.get(execution.assignment_id) ?? []
        list.push(execution)
        byAssignment.set(execution.assignment_id, list)
      }
      const activeStatuses = ['running', 'spawned', 'waiting']
      const isActive = (assignment) => activeStatuses.includes(assignment.status)
      const hasStarted = (assignment) => assignment.worker_session !== null && assignment.worker_session !== undefined || Number(assignment.attempts || 0) > 0
      const active = assignments.filter(isActive)
      const started = assignments.filter((assignment) => !isActive(assignment) && hasStarted(assignment)).slice().reverse()
      const unstarted = assignments.filter((assignment) => !isActive(assignment) && !hasStarted(assignment)).slice().reverse()
      const stats = {
        total: counts.total ?? assignments.length,
        started: counts.started ?? assignments.filter(hasStarted).length,
        active: counts.active ?? active.length,
        cancelledUnstarted: counts.cancelled_unstarted ?? unstarted.filter((assignment) => assignment.status === 'cancelled').length
      }

      const renderAssignment = (assignment) => {
        const list = byAssignment.get(assignment.id) ?? []
        const reports = Array.isArray(assignment.reports) ? assignment.reports : []
        const totalReports = assignment.report_count ?? reports.length
        const latest = assignment.latest_report || (reports.length > 0 ? reports[reports.length - 1] : null)
        const expanded = selected === assignment.id
        const toggle = () => setSelected((current) => (current === assignment.id ? null : assignment.id))
        const purpose = assignment.intent_title || assignment.intent_id
        const older = Math.max(0, totalReports - reports.length)
        return h(
          React.Fragment,
          { key: assignment.id },
          h(
            'div',
            {
              className: 'prism-row prism-row-clickable',
              role: 'button',
              tabIndex: 0,
              'aria-expanded': expanded ? 'true' : 'false',
              onClick: toggle,
              onKeyDown: (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                toggle()
              }
            },
            h('span', { className: 'prism-id prism-mono' }, assignment.id),
            h(
              'div',
              { className: 'prism-row-main' },
              h(
                'div',
                { className: 'prism-row-head' },
                h(StateChip, { state: assignment.status, t }),
                h('span', { className: 'prism-mono', style: { color: 'var(--p-faint)' } }, assignment.intent_id),
                h('span', { className: 'prism-row-purpose' }, purpose)
              ),
              h(
                'div',
                { className: 'prism-row-sub' },
                joinParts([
                  assignment.backend,
                  t.attempts + ' ' + String(assignment.attempts ?? 0),
                  t.reportsShort + ' ' + String(totalReports),
                  t.executionsShort + ' ' + String(list.length),
                  assignment.worker_session === null || assignment.worker_session === undefined
                    ? null
                    : clip(assignment.worker_session, 20)
                ])
              ),
              latest === null
                ? null
                : h(
                    'div',
                    { className: 'prism-row-report', title: latest.text },
                    h('span', { className: 'prism-row-report-label' }, t.latestReport + ' · ' + reportKindLabel(latest.kind, t) + ':'),
                    clip(latest.text, 360)
                  )
            ),
            h('span', { className: 'prism-chevron', 'aria-hidden': 'true' }, expanded ? '▾' : '▸')
          ),
          expanded
            ? h(
                'div',
                { className: 'prism-inline-detail', style: { margin: '0 12px 8px 46px' } },
                h('div', { className: 'prism-detail-title' }, purpose),
                h(
                  'dl',
                  { className: 'prism-detail-kv' },
                  h(DetailRow, { label: t.intent, mono: true }, assignment.intent_id),
                  h(DetailRow, { label: t.mandate, mono: true }, assignment.mandate_id),
                  h(DetailRow, { label: t.backendLabel, mono: true }, assignment.backend || '—'),
                  h(DetailRow, { label: t.attempts }, String(assignment.attempts ?? 0)),
                  assignment.worker_session === null || assignment.worker_session === undefined
                    ? null
                    : h(DetailRow, { label: t.workerSession, mono: true }, assignment.worker_session),
                  assignment.resume_of === null || assignment.resume_of === undefined
                    ? null
                    : h(DetailRow, { label: t.resume, mono: true }, assignment.resume_of),
                  assignment.created_at === undefined
                    ? null
                    : h(DetailRow, { label: t.createdAt }, formatTime(assignment.created_at)),
                  assignment.updated_at === null || assignment.updated_at === undefined
                    ? null
                    : h(DetailRow, { label: t.updatedAt }, formatTime(assignment.updated_at)),
                  h(DetailRow, { label: t.reportCount }, String(totalReports)),
                  h(DetailRow, { label: t.executionsShort }, String(list.length))
                ),
                h(
                  'div',
                  { className: 'prism-detail-section' },
                  h('div', { className: 'prism-detail-section-title' }, t.reportHistory + ' · ' + String(reports.length)),
                  reports.length === 0
                    ? h('div', { className: 'prism-detail-empty' }, t.noReports)
                    : reports.map((report) => h(ReportDigestItem, { key: report.id, report, t })),
                  older > 0 ? h('div', { className: 'prism-detail-empty' }, '+' + String(older) + ' ' + t.olderReports) : null
                ),
                h(
                  'div',
                  { className: 'prism-detail-section' },
                  h('div', { className: 'prism-detail-section-title' }, t.executionHistory + ' · ' + String(list.length)),
                  list.length === 0
                    ? h('div', { className: 'prism-detail-empty' }, t.noExecutions)
                    : list.map((execution) => h(ExecutionDigestItem, { key: execution.id, execution, t }))
                )
              )
            : null
        )
      }

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'prism-stat-line' },
          h('span', null, t.totalAssignments + ': ' + String(stats.total)),
          h('span', null, t.startedWorkers + ': ' + String(stats.started)),
          h('span', null, t.activeWorkers + ': ' + String(stats.active)),
          h('span', null, t.cancelledUnstarted + ': ' + String(stats.cancelledUnstarted))
        ),
        assignments.length === 0
          ? h(Card, { title: t.assignments, count: 0 }, h(Empty, { t }))
          : active.length === 0
            ? h('div', { className: 'prism-row-note', style: { margin: '0 2px 8px' } }, t.noActiveAssignments)
            : h(
                'div',
                { style: { marginBottom: 12 } },
                h(Card, { title: t.activeAssignments, count: active.length }, active.map(renderAssignment))
              ),
        started.length > 0
          ? h(
              'div',
              { style: { marginBottom: 12 } },
              h(Card, { title: t.startedAssignments, count: started.length }, started.map(renderAssignment))
            )
          : null,
        unstarted.length > 0
          ? h(
              'details',
              { className: 'prism-collapse' },
              h(
                'summary',
                null,
                t.unstartedAssignments,
                h('span', { className: 'prism-collapse-count' }, String(unstarted.length))
              ),
              h('div', { className: 'prism-collapse-body' }, unstarted.map(renderAssignment))
            )
          : null,
        h(
          'div',
          { style: { marginTop: 12 } },
          h(
            Card,
            { title: t.executions, count: executions.length },
            executions.length === 0
              ? h(Empty, { t })
              : executions.map((execution) => h(ExecutionDigestItem, { key: execution.id, execution, t, assignmentId: execution.assignment_id }))
          )
        )
      )
    }

    // ---- evidence --------------------------------------------------------
    function EvidenceView(props) {
      const t = props.t
      const payload = props.payload
      const items = Array.isArray(payload && payload.items) ? payload.items : []
      return h(
        Card,
        { title: t.evidence, count: items.length },
        items.length === 0
          ? h(Empty, { t })
          : items.map((item) =>
              h(
                'div',
                { className: 'prism-row', key: item.id },
                h('span', { className: 'prism-id prism-mono' }, item.id),
                h(
                  'div',
                  { className: 'prism-row-main' },
                  h('div', { className: 'prism-row-title' }, clip(item.title, 140)),
                  h('div', { className: 'prism-row-sub' }, clip(item.summary, 240)),
                  item.path === null || item.path === undefined
                    ? null
                    : h(
                        'div',
                        { className: 'prism-row-sub prism-mono', style: { color: 'var(--p-faint)' } },
                        `${clip(item.path, 96)}${
                          item.bytes === undefined || item.bytes === null ? '' : ` · ${item.bytes} B`
                        }`
                      ),
                  h('div', { className: 'prism-digest' },
                    `${t.sha256} `,
                    typeof item.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(item.sha256)
                      ? h('code', { className: 'prism-mono', tabIndex: 0 }, item.sha256)
                      : t.missing
                  )
                )
              )
            )
      )
    }

    // ---- report ----------------------------------------------------------
    function metricBar(value, total) {
      const ratio = total > 0 ? Math.min(1, value / total) : 0
      return h(
        'div',
        { className: 'prism-bar' },
        h('div', {
          className: 'prism-bar-fill',
          style: {
            width: `${Math.max(ratio * 100, value > 0 ? 3 : 0)}%`,
            background: 'color-mix(in srgb, var(--p-accent) 55%, transparent)'
          }
        })
      )
    }

    function Distribution(props) {
      const t = props.t
      const record = props.record ?? {}
      const keys = Object.keys(record).sort()
      const total = keys.reduce((sum, key) => sum + Number(record[key] || 0), 0)
      return h(
        Card,
        { title: props.title, count: total },
        keys.length === 0
          ? h(Empty, { t })
          : keys.map((key) =>
              h(
                'div',
                { className: 'prism-row', key },
                h(
                  'div',
                  { className: 'prism-row-main' },
                  h(
                    'div',
                    { className: 'prism-row-title', style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    h(StateChip, { state: key, t }),
                    h('span', { style: { marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' } }, String(record[key]))
                  ),
                  metricBar(Number(record[key] || 0), total)
                )
              )
            )
      )
    }

    function FindingSection(props) {
      const value = props.value === undefined || props.value === null ? '' : String(props.value)
      if (value.trim() === '') return null
      return h(
        'div',
        { className: 'prism-finding-section', style: { marginTop: 6 } },
        h('div', { className: 'prism-finding-label', style: { fontSize: 11, color: 'var(--p-faint)' } }, props.label),
        h(
          'div',
          { className: 'prism-finding-text', style: { fontSize: 12.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } },
          value
        )
      )
    }

    function FindingCard(props) {
      const t = props.t
      const finding = props.finding
      const ctf = finding.mode === 'ctf'
      const sections = [
        [ctf ? t.ctfOverview : t.findingOverview, finding.overview],
        [ctf ? t.ctfLocation : t.findingLocation, finding.location],
        [ctf ? t.ctfSteps : t.findingSteps, finding.steps],
        [ctf ? t.ctfImpact : t.findingImpact, finding.impact],
        [ctf ? t.ctfRemediation : t.findingRemediation, finding.remediation]
      ]
      return h(
        'div',
        { className: 'prism-row', key: finding.id },
        h('span', { className: 'prism-id prism-mono' }, finding.id),
        h(
          'div',
          { className: 'prism-row-main' },
          h(
            'div',
            { className: 'prism-row-title', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            h(StateChip, { state: finding.mode, label: ctf ? t.findingCtf : t.findingPentest }),
            h('strong', null, finding.title)
          ),
          sections.map(([label, value]) => h(FindingSection, { key: label, label, value })),
          Array.isArray(finding.evidence) && finding.evidence.length > 0
            ? h('div', { className: 'prism-row-sub prism-mono', style: { color: 'var(--p-faint)' } }, `evidence: ${finding.evidence.join(', ')}`)
            : null,
          Array.isArray(finding.facts) && finding.facts.length > 0
            ? h('div', { className: 'prism-row-sub prism-mono', style: { color: 'var(--p-faint)' } }, `facts: ${finding.facts.join(', ')}`)
            : null
        )
      )
    }

    function ReportView(props) {
      const t = props.t
      const payload = props.payload
      if (payload === null || typeof payload !== 'object') return h(Empty, { t })
      const findings = Array.isArray(payload.findings) ? payload.findings : []
      const metrics = [
        [t.facts, payload.facts ?? 0],
        [t.intentsOpen, payload.intents ? payload.intents.open : 0],
        [t.intentsDone, payload.intents ? payload.intents.done : 0],
        [t.findings, findings.length]
      ]
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'prism-kpi', style: { marginTop: 0, marginBottom: 12 } },
          metrics.map(([label, value]) =>
            h(
              'div',
              { className: 'prism-kpi-cell', key: label },
              h('div', { className: 'prism-kpi-num' }, String(value)),
              h('div', { className: 'prism-kpi-label' }, label)
            )
          )
        ),
        h(
          'div',
          { style: { marginBottom: 12 } },
          h(
            Card,
            { title: t.findings, count: findings.length },
            findings.length === 0
              ? h(Empty, { text: t.noFindings })
              : findings
                  .slice()
                  .reverse()
                  .map((finding) => h(FindingCard, { key: finding.id, finding, t }))
          )
        ),
        h(Distribution, { t, title: t.assignments, record: payload.assignments }),
        h('div', { style: { marginTop: 12 } }, h(Distribution, { t, title: t.effects, record: payload.effects })),
        h(
          'div',
          { style: { marginTop: 12 } },
          h(
            Card,
            { title: t.recentReports, count: Array.isArray(payload.reports) ? payload.reports.length : 0 },
            !Array.isArray(payload.reports) || payload.reports.length === 0
              ? h(Empty, { t })
              : payload.reports
                  .slice()
                  .reverse()
                  .map((report) =>
                    h(
                      'div',
                      { className: 'prism-row', key: report.id },
                      h('span', { className: 'prism-id prism-mono' }, report.id),
                      h(
                        'div',
                        { className: 'prism-row-main' },
                        h(
                          'div',
                          { className: 'prism-row-title', style: { display: 'flex', gap: 8, alignItems: 'center' } },
                          h(StateChip, { state: report.kind, label: reportKindLabel(report.kind, t), t }),
                          h('span', { className: 'prism-mono', style: { color: 'var(--p-muted)' } }, report.assignment_id)
                        ),
                        h('div', { className: 'prism-row-sub' }, clip(report.text, 240))
                      )
                    )
                  )
          )
        ),
        h(
          'p',
          { style: { margin: '10px 2px 0', fontSize: 11.5, color: 'var(--p-faint)' } },
          `${payload.origin || '—'} · ${t.generatedAt} ${payload.generated_at || '—'}`
        )
      )
    }

    // ---- overview & audit ------------------------------------------------
    const AUDIT_FILTERS = {
      all: null,
      authorization: ['issued', 'revoked'],
      safety: ['review', 'safeguard']
    }
    const PAGE_SIZE = 40

    function AuditTime({ at, t }) {
      if (!at) return t.unknownDate
      const date = new Date(at)
      return h('time', { dateTime: at, title: at }, date.toLocaleString(t === COPY.zh ? 'zh-CN' : 'en', {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      }))
    }

    function AuditView({ t, payload, board, overview, openAudit }) {
      const [filter, setFilter] = React.useState('all')
      const [limit, setLimit] = React.useState(PAGE_SIZE)
      const kinds = AUDIT_FILTERS[filter]
      const records = kinds ? payload.entries.filter((row) => kinds.includes(row.kind)) : payload.entries
      const visible = records.slice(0, overview ? 3 : limit)
      return h('div', { className: 'prism-audit' },
        payload.incomplete ? h('p', { role: 'status', className: 'prism-notice' }, t.partial) : null,
        overview ? h('section', { className: 'prism-card prism-summary' },
          h('h2', null, t.project),
          h('dl', null,
            h('dt', null, t.goal), h('dd', null, board?.goal || '—'),
            h('dt', null, t.created), h('dd', null, h(AuditTime, { at: payload.created_at, t })),
            h('dt', null, t.statement), h('dd', null, payload.has_statement ? t.onFile : t.missing)
          ),
          h('p', null, t.statementNote)
        ) : null,
        h('div', { className: 'prism-audit-header' },
          h('h2', null, overview ? t.recentAudit : t.audit),
          overview
            ? h('button', { type: 'button', className: 'prism-btn', onClick: openAudit }, t.showAudit)
            : h('select', {
                'aria-label': t.filter, value: filter,
                onChange: (event) => { setFilter(event.target.value); setLimit(PAGE_SIZE) }
              }, Object.keys(AUDIT_FILTERS).map((key) => h('option', { key, value: key }, t[key])))
        ),
        h(Card, null, visible.length === 0
          ? h(Empty, { text: t.noRecords })
          : h('ol', { className: 'prism-history' }, visible.map((row, index) => {
              const detail = row.mandate ?? row.actions?.map((op) => t.operations[op]).join(' · ')
              return h('li', { key: `${row.kind}:${row.at}:${index}` },
                h('span', null, t[row.kind]),
                detail ? h('span', { className: 'prism-audit-detail' }, detail) : null,
                h(AuditTime, { at: row.at, t })
              )
            }))
        ),
        !overview && records.length > limit
          ? h('button', { type: 'button', className: 'prism-btn', onClick: () => setLimit((n) => n + PAGE_SIZE) }, t.more)
          : null,
        h('p', null, t.coverage)
      )
    }

    const RENDERERS = {
      overview: AuditView,
      audit: AuditView,
      graph: GraphView,
      frontier: FrontierView,
      workers: WorkersView,
      evidence: EvidenceView,
      report: ReportView
    }

    // ---- shell -----------------------------------------------------------
    function Kpi(props) {
      return h(
        'div',
        { className: 'prism-kpi' },
        props.cells.map((cell) =>
          h(
            'div',
            { className: 'prism-kpi-cell', key: cell.label },
            h('div', { className: 'prism-kpi-num' }, String(cell.value)),
            h('div', { className: 'prism-kpi-label' }, cell.label)
          )
        )
      )
    }

    /**
     * The view prop `sessionId` is not always the session the user is looking at:
     * the host reuses a view instance across a session switch, so the prop can
     * lag by one switch while the tab already shows the new conversation. A
     * payload fetched for the wrong session is worse than a spinner, so ask the
     * host's own session hook first and keep the prop only as a fallback.
     */
    function useLiveSessionId(props) {
      const hook = props.useSession
      if (typeof hook !== 'function') return null
      try {
        const snapshot = hook((value) => value)
        if (snapshot === null || typeof snapshot !== 'object') return null
        const direct = snapshot.id ?? snapshot.sessionId
        if (typeof direct === 'string' && direct.length > 0) return direct
        const nested = snapshot.session
        if (nested !== null && typeof nested === 'object' && typeof nested.id === 'string') return nested.id
        return null
      } catch {
        return null
      }
    }

    function PrismView(props) {
      const t = props.t
      const propSession = typeof props.sessionId === 'string' && props.sessionId.length > 0 ? props.sessionId : null
      const liveSession = useLiveSessionId(props)
      const sessionId = liveSession ?? propSession
      const [selection, select] = React.useState(null)
      const tabs = React.useRef(null)
      const tab = selection?.session === sessionId ? selection.tab : 'overview'
      const setTab = (id) => {
        select({ session: sessionId, tab: id })
        tabs.current?.children[VIEW_IDS.indexOf(id)]?.focus()
      }
      const view = tab === 'overview' ? 'audit' : tab
      const [boardRaw, reloadBoard] = useView('board', sessionId, 4000)
      const [viewRaw, reloadView] = useView(view, sessionId, 4000)
      // A payload fetched for another session is not evidence about this one.
      const stale = { status: 'loading', payload: null, at: 0, for: sessionId }
      const board = boardRaw.for === sessionId ? boardRaw : stale
      const state = viewRaw.for === sessionId && viewRaw.view === view ? viewRaw : stale

      // On a session switch the host can render this view one frame before it
      // binds the session id. That is "not ready yet", not "no session", and
      // saying the wrong one makes the panel look broken for a moment.
      if (sessionId === null) {
        return h(
          'div',
          { className: 'prism-absent' },
          h('div', { className: 'prism-absent-hint' }, t.loading)
        )
      }

      const boardPayload = board.status === 'ok' ? board.payload : null
      if (board.status === 'ok' && (boardPayload === null || boardPayload.present !== true)) return h(Absent, { t })

      const refresh = () => {
        reloadBoard()
        reloadView()
      }

      const frontier = (boardPayload && boardPayload.frontier) ?? {}
      // classify() includes every available intent in ready as well.
      const openIntents = ['ready', 'running', 'blocked'].reduce(
        (sum, key) => sum + (Array.isArray(frontier[key]) ? frontier[key].length : 0),
        0
      )
      const assignments = (boardPayload && boardPayload.assignments) ?? []
      const active = assignments.filter(
        (assignment) =>
          assignment.status === 'running' || assignment.status === 'spawned' || assignment.status === 'waiting'
      ).length
      const blocked = Array.isArray(frontier.blocked) ? frontier.blocked.length : 0
      const facts = boardPayload && Array.isArray(boardPayload.facts) ? boardPayload.facts.length : 0

      const c = (boardPayload && boardPayload.counts) || {}
      const counts = {
        graph: (c.facts ?? facts) + (c.intents ?? 0) + (c.assignments ?? 0),
        frontier: openIntents,
        workers: c.started_workers ?? assignments.filter(
          (assignment) => assignment.worker_session !== null && assignment.worker_session !== undefined || Number(assignment.attempts || 0) > 0
        ).length,
        evidence: c.evidence ?? 0,
        // Prefer structured entries; older projects have only the historical list.
        report: c.findings || c.reports || 0
      }

      return h(
        'div',
        {
          className: 'prism-root',
          'data-session': sessionId,
          'data-live': liveSession ?? '',
          'data-prop-session': propSession ?? ''
        },
        h(
          'header',
          { className: 'prism-top' },
          h(
            'div',
            { className: 'prism-head' },
            h('span', { className: 'prism-origin' }, (boardPayload && boardPayload.origin) || 'Prism'),
            h('span', { className: 'prism-goal' }, (boardPayload && boardPayload.goal) || ''),
            h(
              'div',
              { className: 'prism-head-actions' },
              board.status === 'ok' && state.status === 'ok'
                ? h('span', { className: 'prism-live', title: '4s' }, h('span', { className: 'prism-live-dot' }), t.live)
                : null,
              h('button', { type: 'button', className: 'prism-btn', onClick: refresh, 'aria-label': t.refresh }, t.refresh)
            )
          ),
          board.status === 'ok'
            ? h(Kpi, {
                cells: [
                  { label: t.facts, value: facts },
                  { label: t.openIntents, value: openIntents },
                  { label: t.activeWorkers, value: active },
                  { label: t.blocked, value: blocked }
                ]
              })
            : null
        ),
        h(
          'nav',
          { ref: tabs, className: 'prism-tabs', role: 'tablist', 'aria-label': t.title },
          VIEW_IDS.map((id) =>
            h(
              'button',
              {
                key: id,
                type: 'button',
                role: 'tab',
                className: 'prism-tab',
                'aria-selected': tab === id ? 'true' : 'false',
                tabIndex: tab === id ? 0 : -1,
                onClick: () => setTab(id),
                onKeyDown: (event) => {
                  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
                  event.preventDefault()
                  const index = VIEW_IDS.indexOf(tab)
                  const next =
                    event.key === 'ArrowRight'
                      ? (index + 1) % VIEW_IDS.length
                      : (index - 1 + VIEW_IDS.length) % VIEW_IDS.length
                  setTab(VIEW_IDS[next])
                }
              },
              t[id],
              counts[id] > 0 ? h('span', {
                className: 'prism-tab-count',
                title: id === 'report'
                  ? (c.findings ? t.findings : t.recentReports)
                  : id === 'workers'
                    ? t.startedWorkerCount
                    : undefined
              }, String(counts[id])) : null
            )
          )
        ),
        h(
          'div',
          { key: `${sessionId}:${tab}`, className: 'prism-body', role: 'tabpanel', tabIndex: 0, 'aria-label': t[tab] },
          board.status === 'error' && state.status !== 'error'
            ? h('p', { role: 'status', className: 'prism-notice' }, `${t.failed}: ${board.error || ''}`)
            : null,
          state.status === 'loading' && state.payload === null
            ? h('p', { style: { fontSize: 12.5, color: 'var(--p-muted)' } }, t.loading)
            : state.status === 'error'
              ? h('p', { style: { fontSize: 12.5, color: 'var(--p-muted)' } }, `${t.failed}: ${state.error || ''}`)
              : state.payload === null || state.payload === undefined
                ? h(Empty, { t })
                : state.payload.present === false
                  ? h(Empty, { t })
                  : h(RENDERERS[tab] ?? Empty, {
                      t, payload: state.payload, board: boardPayload, overview: tab === 'overview',
                      openAudit: () => setTab('audit')
                    })
        ),
        h(
          'footer',
          { className: 'prism-foot' },
          h('span', null, `.prism/ · ${t.readOnly}`),
          h('span', { className: 'prism-spacer' }),
          state.at > 0 ? h('span', null, new Date(state.at).toLocaleTimeString()) : null
        )
      )
    }

    function languageOf(ctx) {
      try {
        const raw = ctx?.locale?.current ?? ctx?.locale?.lang ?? ctx?.locale?.locale
        if (typeof raw === 'string' && raw.toLowerCase().startsWith('en')) return 'en'
      } catch {
        /* default to zh */
      }
      return 'zh'
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        injectStyles()
        const t = COPY[languageOf(ctx)] ?? COPY.zh
        // The tab row that holds 对话/轨迹. Scoped to a single session, and the
        // props carry that session's id, so no scraping and no cross-session
        // leakage. `label` is a thunk so it follows the active locale.
        ctx.slots.inject('conversation.view', () =>
          ctx.slots.register(
            { name: 'conversation.view', id: 'prism', order: 100, label: () => t.tab },
            (props) => h(PrismView, { ...props, t })
          )
        )
      }
    }
  }
})
