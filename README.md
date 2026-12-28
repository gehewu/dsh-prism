# Prism — DSH 渗透 / 红队编排插件

> ⚠️ **仅限获得明确书面授权的安全测试、红队评估、CTF 与漏洞赏金。**
> 使用者须自行确认对目标拥有书面授权，作者不对未授权使用承担责任。

面向 [DSH Desktop](https://github.com/deepseek-ai/deepseek-harness) 的渗透测试模式：**指挥官只决策、工兵只执行**，两者通过一张持久化的**事实—意图图（Fact–Intent graph）**协同，把一次授权渗透任务事件驱动地自动推进下去。全部状态落盘于工作目录的 `.prism/`，支持断点恢复、审计与只读面板观测。默认 Windows 本机执行，不依赖 Docker / Kali；远程执行为可选项，连接失败如实上报。

> 本仓库 fork 自 [uf9n1x/dsh-prism](https://github.com/uf9n1x/dsh-prism)，沿用 MIT 许可证并保留上游版权声明。

## 特性

- **角色结构性互斥**：指挥官（`prism`）与工兵（`prism-worker`）是两个工具面不相交的预设——指挥官没有任何执行工具，工兵没有任何控制工具；普通会话零加载 Prism 提示词与工具。
- **事实—意图图**：不可变事实 + 结构推导的意图 + 不可变授权凭证（Mandate），原子写、目录锁、schema 校验，`PrismEngine` 唯一写入口。
- **事件驱动推进**：无定时器、无固定轮询；事件去重、按 assignment 直投、冷却合并、`agent.followup` 唤醒。
- **硬授权**：执行前从命令行解析端点逐一比对 Mandate targets，越界即拒绝；范围只可收紧，收紧即暂停。
- **七视图只读面板**：默认打开总览，可切换至图谱 / 前沿 / 工兵 / 证据 / 报告 / 审计时间线。同源只读 `.prism/`，页签可见时每 4 秒刷新。
- **可替换执行后端**：Windows 本机异步执行（进程树管理、游标增量输出）+ 可选 Kali（系统 OpenSSH，失败不伪造）。

## 安装

### 方式一：从 Release 安装（推荐，免构建）

```powershell
dsh plugin --profile desktop add https://github.com/gehewu/dsh-prism/releases/latest/download/dsh-prism.tar.gz
```

### 方式二：从源码安装

```bash
git clone https://github.com/gehewu/dsh-prism.git
cd dsh-prism
npm install
npm run build          # 产出 lib/
```

```powershell
dsh plugin --profile desktop add "D:\path\to\dsh-prism"
```

**验证**：重启 DSH 后，新建任务的预设选择器出现 **「Prism 渗透模式」**；或
`dsh --profile desktop --dump-config | Select-String prism`（应含 `prism-host` / `prism-web` / `preset-prism`）。

**卸载**：插件面板卸载，或 `dsh plugin --profile desktop remove dsh-prism`；`.prism/` 数据不会被删除。

环境要求与安装排错见 [docs/known-limits.md](docs/known-limits.md)。

## 快速上手

1. 新建任务，预设选 **「Prism 渗透模式」**；
2. 一句话说明**目标 + 授权 + 范围**，例如：`已获授权测试 CTF 靶机 192.0.2.20，先侦察再定位可利用点。`
3. 指挥官自动初始化、写待办、派工兵；对话中可随时纠偏 / 暂停；
4. 打开会话页签 **「Prism」**，从「总览」查看项目和最近的审计记录。

> 授权级别最关键：默认 `strength: read` 仅够侦察；需要利用 / 写入请一开始明确说明。详见 [docs/security.md](docs/security.md)。

## 只读面板

会话页签 **「Prism」** 下共七个视图，全部只读 `.prism/`，页签可见时每 4 秒刷新：

| 视图 | 内容 |
|---|---|
| **总览**（默认） | 项目目标、创建时间、授权声明留存状态、最近三条审计记录 |
| 图谱 | 事实 / 意图 / 派单三列节点与关系 |
| 前沿 | 意图状态分类 |
| 工兵 | 派单与执行记录 |
| 证据 | 证据元数据列表（含落盘路径、字节数与 SHA-256） |
| 报告 | 统计、结构化发现（`prism_finding_add` 写入，区分渗透测试报告与 CTF writeup）与最近报告记录 |
| 审计时间线 | 项目创建、授权凭证签发与撤销、保护机制报告、人工复核请求 |

审计时间线只展示工作目录中现存的项目、授权和安全保护记录，按本地时间倒序排列，可筛选「授权变更」与「安全保护」。它不返回原始授权文本、撤销原因或保护报告详情；授权声明有记录不代表授权当前有效，已请求人工复核也不代表已批准。若有记录无法读取或校验，面板会提示历史可能不完整。

## 架构速览

```
graph → domain → engine → { exec, runtime, host, projection }
```

| 模块 | 职责 |
|---|---|
| `graph/` | 图引擎：一文件一节点、原子写、目录锁、frontier 结构推导 |
| `domain/` | Mandate / Assignment / Report / EventRecord / Effect / ExecutionRecord |
| `engine/` | `PrismEngine` —— 唯一领域写者 |
| `exec/` | LocalBackend（Windows 异步）+ KaliBackend（OpenSSH） |
| `host/` | 控制面 runtime、`prism_*` 工具、只读视图路由 |
| `runtime/` | 事件 fast-path、outbox、恢复、受限 watchdog |
| `projection/` | 只读投影（board/audit/graph/workers/evidence/report）+ 不可信数据净化 |
| `client/` | 纯 JS 面板（七视图会话页签） |

## 文档

| 文档 | 内容 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | 模块布局、角色工具面、事件运行时、执行后端、前沿判定、任务流程、设计取舍 |
| [docs/data-model.md](docs/data-model.md) | `.prism/` 目录结构、写保证、frontier 判定、不变量 |
| [docs/security.md](docs/security.md) | Mandate 授权模型、执行前校验、凭据脱敏、不可信数据 |
| [docs/usage.md](docs/usage.md) | 快速上手、恢复、Kali / 审批配置、卸载 |
| [docs/known-limits.md](docs/known-limits.md) | 已知边界、常见问题、环境要求 |

## 参考项目

- [nvwabase · 女娲基座](https://github.com/N1nEmAn/nvwabase) —— 事实—意图图机制的灵感来源。
- [sapper-v2](https://github.com/N1nEmAn/sapper-v2) —— 多 Agent 渗透协作的编排思路参照。
- [dsh-pentest](https://github.com/howmp/dsh-pentest) —— 同类 DSH bundle 的包结构参照。

## License

[MIT](LICENSE)
