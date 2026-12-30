# Security Policy / 安全策略

## Supported Versions / 支持的版本

| Version | Supported |
| ------- | --------- |
| `2.0.x` | Yes |
| `< 2.0` | No |

## Security Design / 安全设计承诺

- **Zero network & zero telemetry**：扩展不发起外部网络请求、不包含遥测/埋点或 AI 调用；所有解析与建图均在本机完成。
- **No command execution**：不调用 `child_process` / `spawn` / `exec`，不编译或运行目标项目的任何代码。
- **Strict Webview CSP**：启用 `default-src 'none'` 与随机 `nonce` 脚本校验，仅向 Webview 传递结构化的符号与连线元数据。
- **Untrusted Workspaces**：支持受限模式（`untrustedWorkspaces.supported: true`），只读扫描当前工作区内的 C/C++ 源码（默认上限 3000 文件/目录、跳过 > 2 MiB 文件）。
- **Automated Dist Check**：CI 流水线在每次构建打包前运行 `scripts/check-security.cjs`，断言核心产物不含危险执行/外联 API 且保留严格 CSP。

## Reporting a Vulnerability / 报告安全漏洞

如果你发现安全问题，请**不要**直接在公开 Issue 中披露可利用细节，请通过以下方式私下联系：

- **GitHub Private Vulnerability Reporting**（如仓库已开启）：在本仓库 **Security** → **Report a vulnerability** 提交。
- **邮箱**：`1169793683@qq.com`（邮件标题注明 `[CodeTree Security]`）。

收到报告后将尽快复现、修复并在新版本中发布说明。
