# CodeTree Reader · 代码阅读树

> **Zero-config local C/C++ call-graph & code-reading extension for VS Code** (independent project, not affiliated with other `CodeTree` extensions). Click any node or star to jump straight to source code, track reading progress, and take notes — 100% local, zero telemetry.

在 VS Code 中按建议顺序阅读 C/C++ 项目。支持四种可切换视图（有向图、文件树、函数树/函数图、✦ 星空图），自动在文件名旁以括号简要提示文件用途，并记录阅读进度与笔记。

> 安全策略与漏洞报告见 [SECURITY.md](SECURITY.md)，版本变更见 [CHANGELOG.md](CHANGELOG.md)。

## 界面预览

### ✦ 星空图（入口金色 · 普通蓝色 · 共用紫色 · 高亮星轨）

![CodeTree ✦ 星空图](https://raw.githubusercontent.com/Meteor-XX20/codetree-reader/main/docs/stars.png)

### 有向图（文件级调用顺序与括号说明）

![CodeTree 有向图](https://raw.githubusercontent.com/Meteor-XX20/codetree-reader/main/docs/directed.png)

### 函数图（函数级调用关系与所在文件括号说明）

![CodeTree 函数图](https://raw.githubusercontent.com/Meteor-XX20/codetree-reader/main/docs/functions.png)

## 安装与校验（认准官方标识）

- **唯一标识**：`meteor-xx20.codetree-reader`（Publisher：`meteor-xx20`）。请认准此 Publisher ID，避免误装同名仿冒扩展。
- **方式 1 · VS Code 插件市场（推荐）**：在 VS Code 扩展面板搜索 `meteor-xx20.codetree-reader` 安装（商店页面：https://marketplace.visualstudio.com/items?itemName=meteor-xx20.codetree-reader ）。
- **方式 2 · GitHub Releases**：从 https://github.com/Meteor-XX20/codetree-reader/releases 下载由 GitHub Actions 自动构建的 `CodeTree.vsix` 及 `SHA256SUMS.txt`，校验 SHA-256 后安装。
- **方式 3 · 从源码自行构建**：克隆本仓库，按文末“本地开发”步骤自行打包安装。

安装完成后打开 C/C++ 项目文件夹，单击活动栏中的树形图标，再点 **打开代码阅读图**。也可以按 `Ctrl+Shift+P`，搜索 `CodeTree`。

## 第一次使用

用 VS Code 打开随源码提供的 demo 文件夹。进入有向图或 **✦ 星空图**，每个文件名旁都会在括号中简要提示该文件的作用（如 `main.cpp（程序入口）`、`page.cpp（用户登录）`）。单击 main.cpp，右侧将打开源码。沿箭头单击 account/page.cpp、user.cpp、data.cpp，随后用底部的“下一个”切到 store/page.cpp。两个 page.cpp 的父目录与括号说明不同，只有一个共享的 data.cpp。reader.h 只有函数声明，默认归入无已知调用关系的文件。

| 操作 | 结果 |
| --- | --- |
| 顶栏四种视图 | 在 **有向图**、**文件树**、**函数树（函数图）** 与 **✦ 星空图** 之间随时切换 |
| 单击节点或星点 | 在另一编辑器组中打开对应文件，函数定位到定义行 |
| 单击箭头或星轨 | 单处调用直接定位，多处调用从右侧列表选择 |
| 右键节点 / 星点 | 查看函数、上下游、打开配对头文件、编辑文件说明、以该节点为根或反向追踪 |
| 点击卡片右下角的减号 | 收起该分支，仍可通过其他分支访问的节点会保留 |
| 单击源码中的行 | 在当前视图中选中对应文件或函数。也可右键选择“在图中定位当前代码” |
| 搜索 | 按相对路径、函数名或文件说明查找，单击结果直达 |
| 选择“路径” | 选择起点、终点，查看按当前方向计算的最短路径 |
| 使用底栏 | 上一项、下一项、手动标记已读、记录单行笔记 |
| 选择“导出” | PNG、SVG 保存当前画布（含星空背景）。Markdown 含笔记与文件说明。Mermaid 和 JSON 保存当前范围的关系 |

## 如何读图

- 默认由调用者指向被调用者。只建立直接边，编号是推荐阅读顺序。深度优先先读完一个分支，广度优先先看同一层。实际执行还取决于条件、事件和运行时数据。
- 文件名旁自动展示括号说明（优先提取文件头部 `@brief`/`文件说明` 或中文概述注释，其次根据入口、常见模块角色、类与核心函数自动归纳）。可在节点详情中点“编辑文件说明”自定义本工作区备注，清空即可恢复自动说明。
- **✦ 星空图** 将文件或函数绘制为星点，调用关系用带箭头的弧形星轨连接：金色标出程序入口，蓝色表示普通文件或函数，紫色表示被多处共用的节点，绿色表示最短路径。选中星点后相关星轨高亮，顶栏可切换文件/函数粒度及开关背景与星轨动效。
- 文件树和函数树仅画第一次到达的边。侧栏中的 ↗ 表示重复引用。完整关系可切回有向图、星空图或在函数树的筛选中选择“显示完整函数图”。
- 优先展示 main 等入口，再列没有已知上游的模块及独立文件。橙色表示循环。绿色路径由“路径”选择。反向模式的箭头表示向上查找调用者。
- 文件视图默认合并同目录、同主文件名的头文件和实现文件，点击打开实现文件。可在“筛选”关闭合并，或右键节点打开头文件。头文件包含和类继承是可选的文件关系。
- 文件和函数的阅读状态分别保存在 VS Code 的工作区存储中。已读的源码发生变化后显示“已更新”。更改文件路径、函数签名或工作区可能影响记录匹配。

## 分析范围与边界

分析在本机完成，不编译或运行目标项目，不调用 AI，不上传代码。使用 Tree-sitter C++ 语法解析器和名称、作用域、参数数量等规则分析已保存的 C/C++ 源码。项目文件变更后仅重新解析变化文件并重建关系索引。“刷新”强制全量重建。分析器不加载编译数据库，C 专有语法、宏、条件编译、模板、隐式调用、函数指针、多态和重载可能出现漏报或误报。

支持部分 Qt connect 成员槽、SLOT 和 lambda 写法。事件边表示注册关系或可能触发的调用。网络两端独立分析。不能确定目标的部分调用放在“待核对”，可勾选查看项目外或未知符号。点击“查定义”调用 VS Code 的语言服务，结果取决于已安装的 C/C++ 扩展和项目配置。

默认为每个工作区文件夹扫描最多 3000 个文件，跳过超过 2 MiB 的文件、常见构建目录和部分 Qt 生成文件。可在设置中修改 codetree.maxFiles 和 codetree.exclude。图形默认先绘制 180 项，可加载更多。图片只导出已绘制的画布，SVG 包含 foreignObject，推荐用浏览器查看。

## 系统要求与兼容性

- **VS Code 版本**：`>= 1.96.0`（支持 **Windows x64/ARM64**、**macOS Intel & Apple Silicon**、**Linux x64/ARM64**）
- **远程开发**：支持 **WSL** 与 **Remote - SSH**（扩展使用纯 WebAssembly 解析器 `tree-sitter.wasm`，无原生 C++ 编译依赖）
- **工作区信任**：支持 **受限模式 / 未受信任工作区（Untrusted Workspaces）**，分析过程中不会编译、执行或调用目标项目的任何脚本
- **虚拟工作区**：暂不支持 `Virtual Workspaces`（如 `vscode.dev` 浏览器版无本地文件系统场景）
- **零编译环境依赖**：不需要安装 `clang`、`gcc`、`cmake` 或生成 `compile_commands.json` 即可直接出图
- **导出说明**：PNG / SVG 导出当前已绘制的画布；SVG 内含 `<foreignObject>`，推荐使用现代浏览器（Chrome / Edge / Safari / Firefox）查看
- **性能建议**：默认每个工作区文件夹最多扫描 `3000` 个文件、跳过超过 `2 MiB` 的单个文件；星空图建议在数十个核心节点范围内查看，超大型工程推荐使用有向图、文件树或“以此为根”局部聚焦

## 隐私与安全说明

- **100% 本地运行，零数据上传**：所有语法解析、依赖建图、布局计算与笔记保存均在本机完成，**不包含任何遥测（Telemetry）、埋点、AI 调用或联网请求**。
- **不执行目标代码**：仅通过 VS Code 官方 `workspace.fs` 接口读取已保存的源码文本，不调用 `child_process` / Shell 命令，不编译、不运行目标程序。
- **严格的 Webview 安全策略**：图表视图启用 `Content-Security-Policy`（`default-src 'none'`、随机 `nonce` 脚本校验），禁用任意外部资源加载；仅向 Webview 传递结构化的符号与连线元数据（不传入全量源码文本），且仅允许跳转至当前工作区内已扫描的源码文件。
- **数据存储位置**：阅读状态（未读/阅读中/已读/有疑问/重点/已更新）、单行笔记与自定义文件说明均仅保存在当前工作区的 VS Code 本地存储（`workspaceState`）中。

## 开源协议与第三方许可

- **CodeTree 本体**：采用 **Apache License 2.0** 协议开源（见 [LICENSE](LICENSE)），详情与归属说明见 [NOTICE](NOTICE)。
- **内置第三方组件**：
  - `elkjs`（`dist/layout.js`，原样未修改）：遵循 **Eclipse Public License v2.0 (EPL-2.0)**，源码获取地址：https://github.com/kieler/elkjs
  - `tree-sitter-cpp`（https://github.com/tree-sitter/tree-sitter-cpp）、`@vscode/tree-sitter-wasm`、`react`、`react-dom`、`@xyflow/react`、`html-to-image`：均遵循 **MIT** 等宽松协议。
  - 所有依赖的完整许可证文本均随包附带在 [THIRD_PARTY.txt](THIRD_PARTY.txt) 中。

## 免责声明（Disclaimer）

- 本扩展按 **“现状”（AS IS）** 提供，不附带任何明示或暗示的担保（包括适销性、特定用途适用性及不侵权担保），详见 Apache-2.0 协议第 7、8 条。
- 静态分析基于 Tree-sitter 语法树与启发式规则实现，**不能替代编译器诊断、类型检查或安全审计**；对于宏展开、条件编译、模板元编程、重载、多态与函数指针等复杂 C/C++ 特性，可能存在漏报或误报。文件名旁的括号说明仅由头部注释与常见命名规则自动归纳，不代表对业务逻辑的权威解释。
- 作者及贡献者不对因依赖本工具输出结果、阅读顺序或导出图表而产生的任何直接或间接损失承担责任。
- 本项目为独立开源工具，与 Microsoft、Visual Studio Code 官方及其他同名项目无从属或背书关系。

## 反馈与联系

使用中遇到问题、Bug 或有功能建议，欢迎通过以下方式联系：

- **邮箱**：`1169793683@qq.com`（来信标题建议注明 `[CodeTree]`）
- **GitHub Issues**：https://github.com/Meteor-XX20/codetree-reader/issues
- **安全漏洞私密报告**：见 [SECURITY.md](SECURITY.md)

## 本地开发

使用 Node.js（推荐 `>= 20`）和 npm，在本目录运行以下命令（Windows PowerShell 使用 `npm.cmd`，macOS / Linux 使用 `npm`）：

```bash
npm ci --ignore-scripts
npm run check
npm test
npm run package
```

F5 用 demo 启动扩展开发宿主。`test/vscode.cjs` 是 VS Code 扩展宿主集成测试入口，需要用独立的配置目录和 demo 作为工作区。`node test/inspect.cjs` 运行示例分析，也可指定 C/C++ 源码目录参数。第三方许可见 [THIRD_PARTY.txt](THIRD_PARTY.txt) 与 [NOTICE](NOTICE)。
