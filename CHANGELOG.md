# Changelog / 更新日志

## [2.0.2] - 2026-12-30

### Added
- 新增 [SECURITY.md](SECURITY.md) 安全策略与漏洞私密报告渠道。
- 新增 `scripts/check-security.cjs` 产物安全断言脚本，并接入 CI 在打包前自动校验零外联、零命令执行及严格 `default-src 'none'` CSP。
- 在 [README.md](README.md) 顶部增加英文简介与独立项目非关联声明。

### Changed
- 将扩展显示名称调整为 **`CodeTree Reader · C/C++ 代码阅读树`**，提高与商店中其他同名扩展的区分度。

## [2.0.1] - 2026-12-30

### Added
- 新增 `NOTICE` 文件（明确 CodeTree 本体遵循 Apache-2.0，内置未修改的 `elkjs` 保持 EPL-2.0 并附源码链接）。
- 在 `README.md` 补齐系统兼容性、隐私与安全说明、免责声明与官方校验安装说明。
- 新增 GitHub Actions CI & 自动 Release 工作流（`CodeTree.vsix` + `SHA256SUMS.txt`），并按最小权限原则拆分构建与发版 job。

### Fixed
- 在 `src/main.ts` 对相对路径统一使用 `/` 分隔符，提升跨平台一致性。
- 在 `build.cjs` 优化 `THIRD_PARTY.txt` 写入策略，避免跨平台构建产生无谓 `git diff`。
- 修复 `test/vscode.cjs` 中残留的旧扩展 ID，并修复 Release 说明换行问题。

## [2.0.0] - 2026-12-30

### Added
- 新增第四种可切换视图：**✦ 星空图**（金色入口、蓝色普通节点、紫色多处共用节点、绿色路径、高亮星轨、可开关动效、支持 PNG/SVG 导出）。
- 全视图文件名旁新增括号用途说明（支持头部注释提取、常见模块角色与蛇形/驼峰命名识别、头文件说明继承及手动编辑）。
