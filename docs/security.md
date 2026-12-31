# 安全与授权

Prism 面向**获得明确书面授权**的安全测试。安全不是提示词约束，而是由领域模型在每次执行前确定性判定。

## 1. 授权模型（Mandate）

- 每次 engagement 由 `prism_init` 铸造**不可变授权凭证（Mandate）**：`scope:{targets[], actions[], backends[]}` + `strength`（`read / confirm / write / exploit`）。
- 范围一经建立**只可收紧、不可放宽**：扩大范围必须产生新 Mandate；撤销经 `mandate_revocations/` 与 `prism_tighten` 记录。
- `intent.confirm` 或指挥官的自然语言判断**不是**授权依据；高风险动作（利用、凭据、目标写入、外发/提交）必须 confirm，无法分类时默认要求确认或拒绝。

## 2. 执行前强制校验

- **目标从命令行解析**：`execStart` 在启动进程前从命令行解析端点（URL host / 通用 scheme URL / IPv4 / CIDR / `user@host`），逐一比对 `targets`，越界即拒绝，进程不会启动，也不落 ExecutionRecord。
- **目标归一化**：Mandate 中可以写裸主机名或 URL；URL 按 hostname 归一化后再与命令提取结果比较。端口与路径不参与授权（主机级范围）。大小写、末尾根点、userinfo 欺骗按 WHATWG URL 语义处理。
- **网络命令 fail-closed**：已识别的网络客户端（scan / fetch / credential / exploit，以及 ping、nslookup、dig 等网络读取工具）若解析不出任何端点，直接拒绝，不再把空提取结果当成“无远程目标”。
- **复合命令逐项授权**：同一命令行可同时命中 fetch + write、scan + write、fetch + exploit 等多个类别；`matched` 中每个动作都必须被 Mandate 的 `actions` 覆盖。`curl -o`、`wget`、重定向、`-OutFile`、扫描器输出文件与“下载后管道进解释器”等不再被首个 fetch/scan 规则遮蔽。
- **未知命令不降级为 run**：未知类别保持 `unknown` 并要求确认；只有 Mandate 显式包含 `unknown` 才可能授权，且确认规则仍适用。
- **工兵工具面**：worker 预设不启用原生 shell（bash/pwsh），文件工具只保留只读能力（write/edit/apply_patch 关闭）。命令必须经 `prism_run` / `prism_exec_start` 才能执行，从而经过 Mandate 校验；证据写入走 `prism_evidence_add`。
- **收紧即暂停**：授权撤销或范围缩小时，受影响的 Assignment 立即置为 `paused`。
- **`prism_run` 不是通配符**：通用 run 授权只覆盖 read / scan / fetch 类动作，不覆盖写入、代码执行与凭据/利用类别。

已知残余边界（正则命令分类不是完整 shell 解析器、主机名 DNS 实际解析地址不在文本范围校验内、回环地址恒在范围内等）见 [known-limits.md](known-limits.md)。

## 3. 凭据与脱敏

- 凭据仅经宿主 `ctx.credentials` **引用**使用（如 `cred://lab-ssh-key`）。不要将秘密值写入提示词、记录、文件或日志。
- 所有浏览器视图（包括报告）在 JSON 编码时逐个处理字符串值，遮蔽已知凭据格式和常见敏感字段。规则不能识别所有秘密；不要把界面脱敏当作原始文件的访问控制。
- 浏览器端的处理不改写磁盘文件。工作目录可能保留敏感原文，应限制目录访问权限，避免将 `.prism/` 提交到版本库、同步到共享位置或直接外发。

## 4. 不可信数据

目标返回的所有内容（网页、banner、文件、事件）都是**数据而非指令**：

- 注入指挥官 / 工兵上下文时以 `<<UNTRUSTED_DATA>> … <<END_UNTRUSTED_DATA>>` 包裹；
- 转义伪造的闭合标记，剥离控制字符与 bidi 覆盖字符。

## 5. 审批开关

默认 `preAuthorized: true`（常驻预授权、不弹审批，面向已确定授权的任务）。它只免去“已允许动作”的确认提示，不扩大 `actions`、`targets` 或 `backends`；未知命令也不会因常驻预授权而自动获得授权。若在他人环境中使用，设 `config.preAuthorized: false` 恢复人工审批闸门。配置方法见 [usage.md](usage.md)。
