# Antigravity ACP Mobile (`agy-mobile`)

基于 **Antigravity `agy acp`（Agent Client Protocol v1）** 协议构建的现代化移动端客户端，采用 **Thumb-First（拇指优先）单手流式工作台** 设计，让你在手机端直接通过 **Coder Workspace** 或 **原生 SSH** 远程连接开发机，随时随地与 AI 编程智能体协作、审查代码 Diff、审批工具权限、浏览下载远端文件与管理 MCP / 插件生态。

## 界面预览

| 工作台 (Hub) | 任务流 (Stream) | 面板 (Panel) | 工具与 MCP (Tools) | 设置 (Settings) |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/01-hub.jpg" width="180" alt="工作台" /> | <img src="docs/screenshots/02-stream.jpg" width="180" alt="任务流" /> | <img src="docs/screenshots/03-panel.jpg" width="180" alt="面板" /> | <img src="docs/screenshots/04-tools.jpg" width="180" alt="工具与 MCP" /> | <img src="docs/screenshots/05-settings.jpg" width="180" alt="设置" /> |

---

## 核心特性

### 1. 双模零部署直连 + 多配置管理
- **Coder Workspace 连接**：支持 Session Token 或邮箱密码登录，自动拉取 Workspace 列表、一键唤醒已停止的 Workspace，并自动扫描远端 `agy` CLI 启动 `agy acp`。
- **原生 Android SSH 直连**：内置基于 `JSch` 的原生 SSH/SFTP 模块，支持 **密码登录** 与 **OpenSSH/PEM 私钥登录**（含可选口令），无需在目标机器手动部署任何桥接脚本，连上后自动探测 `agy` 并启动协议。
- **多连接配置管理**：支持保存、编辑、删除与一键切换多个 Coder / SSH 连接，自动记住上次连接并在冷启动、切后台恢复或网络波动时自动重连与状态同步。
- **远端持久化托管（杀 App 不中断 AI）**：自动在远端部署轻量守护脚本 `~/.cache/agy-mobile/acp_host.py`（脱离终端会话常驻运行），手机杀掉 App 后远端 `agy acp` 仍继续完成任务，重新打开 App 自动无感重新挂接并同步最新结果。

### 2. 单手工作台首页（Hub）
- **每日 Token 消耗热力图**：类似 GitHub Contribution Graph 的可视化每日消耗方块图。
- **实时模型额度余量**：直连远端 `agy usage --json` 展示各模型剩余额度，并在每次 AI 输出结束后自动刷新。
- **项目与会话管理**：紧凑双列项目列表（展示项目名、Git 分支与会话数），支持浏览/新建远端项目目录；点击项目从底部弹出对话列表，支持搜索、创建新会话、分叉（Fork）、压缩（Compact）与删除对话。

### 3. 实时任务流（Stream）
- **官方风格 Markdown 渲染**：支持代码块、表格、列表及可调对话字号（紧凑 / 标准 / 偏大）。
- **可折叠思考过程与工具步骤**：
  - 思考过程折叠条单行铺满显示最新思维行，流式思考中实时滚动；
  - 工具调用横框实时展示当前正在执行的命令与步数，展开可查看完整执行输出。
- **流式彩虹呼吸边框**：发送消息后立即呈现响应卡片与流动彩虹边框，输出完成后平滑淡出。
- **富媒体输入与快捷指令**：支持图片/文件附件（发送后自动清空预览）、长按输入框语音录制、左侧 `+` 菜单快速插入 `/plan`、`/grill-me`、`/goal`、`/swarm`、`/compact` 等快捷指令。
- **模型、思考强度与 Token 监控**：底部胶囊实时切换远端 `agy` 模型族与横向进度条思考强度（Low / Medium / High / Max），输入框下方实时展示当前会话输入/输出 Token 与缓存命中率。

### 4. 工作区侧边面板（Panel）
- **Review（代码审查与 Git）**：工作区未提交 Diff 智能折叠视图、最近 Git Commit 历史查看、分支切换、自定义 Commit 提交与单文件丢弃变更。
- **Files（递归文件浏览、编辑与无上限下载）**：支持逐级浏览子目录、图片预览、代码文本预览与在线编辑保存、二进制文件识别；底部内置 **「保存到本地」** 按钮：
  - **SSH 模式**：原生 `JSch` SFTP 64 路并发管线直写手机 `Download/Antigravity/`；
  - **Coder 模式**：原生 OkHttp 单连接持久流式直写 `Download/Antigravity/`，无单文件大小上限并实时显示下载百分比。
- **Terminal（实时终端）**：在当前工作区直接执行 Shell 命令并查看 stdout/stderr 输出，适配软键盘高度。
- **Tasks / Artifacts / Swarm**：查看并终止远端运行中的后台任务与定时计划（Schedules）、浏览会话生成的 Artifacts 产物、查看多智能体 Swarm 面板。

### 5. 权限审批、MCP 与插件生态（Tools & Settings）
- **4 级权限执行模式**：支持 `严格审批 (Strict)`、`自动编辑 (Accept Edits)`、`Auto 自动`、`Bypass 跳过`，与远端 `settings.json` 同步；严格模式下触发高危工具调用时全局弹出支持**左滑拒绝 / 右滑放行**的 Force-Ask 审批卡片。
- **MCP & 插件管理**：实时拉取远端 MCP Server 列表（支持新增、开关、删除），支持 `agy` 插件列表、启用/停用、安装与卸载，以及 Agents / Skills / Rules / Hooks 查看。
- **启动参数与远端运维**：支持配置 `--sandbox`、`--agent`、`--add-dir` 等 ACP 启动参数，支持一键执行 `agy update`、`remote-control` 启停与 JSON-RPC 协议帧日志诊断。

---

## 技术栈

| 层级 | 技术选型 |
| --- | --- |
| 跨平台框架 | Expo SDK 58 / React Native 0.88.2 / TypeScript |
| 动画与手势 | `react-native-reanimated` + `react-native-gesture-handler` + `@gorhom/bottom-sheet` |
| 安全存储与多媒体 | `expo-secure-store`、`expo-audio`、`expo-image-picker`、`expo-document-picker` |
| 图标与视觉 | `lucide-react-native`、`expo-linear-gradient`、`react-native-svg`（Pro Dark Mode） |
| 通信与传输 | JSON-RPC 2.0 (`agy acp --stdio`)、Coder v2 PTY WebSocket、Android 原生 `JSch` SSH/SFTP |

---

## 目录结构

```text
src/
├── components/       # 顶部状态栏、底部导航、Markdown 渲染、Diff 视图、审批弹窗、模型/Coder/Swarm 抽屉
├── screens/          # HubScreen / StreamScreen / WorkspacePanelScreen / ToolsScreen / SettingsScreen
├── services/         # acpClient.ts / coderClient.ts / sshClient.ts / acpHostScript.ts / presets.ts
├── store/            # AcpContext.tsx（全局连接、会话、状态同步与持久化状态管理）
├── theme/            # tokens.ts（深色极客风设计令牌）
└── types/            # acp.ts（协议与业务类型定义）
```

---

## 本地开发与构建

### 1. 安装依赖

```bash
npm install
```

### 2. 类型检查与启动开发服务

```bash
npx tsc --noEmit
npx expo start
```

### 3. 构建 Android Release APK

> 说明：仓库 `.gitignore` 默认遵循 Expo CNG 规则忽略 `/android` 与 `*.apk`。如需编译包含原生 SSH/SFTP 模块（`SshNativeModule.kt` + `com.github.mwiede:jsch` + ProGuard 保留规则）的 Android 安装包，请确保已生成 `android/` 并配置相应原生模块后执行：

```bash
cd android
./gradlew assembleRelease --no-daemon
```

产物位于 `android/app/build/outputs/apk/release/app-release.apk`。

---

## 快速上手

1. 在手机安装 APK 后，进入 **设置 → 连接配置**，点击右上角 **`+ 新增连接`**。
2. 选择连接方式：
   - **Coder Workspace**：输入 Coder 服务器地址与 Session Token（或使用邮箱密码登录），保存后即可自动发现并连接 Workspace；
   - **SSH 直连机器**：输入目标主机 IP/域名、端口（默认 `22`）、用户名及密码或私钥，保存并连接。
3. 连接成功后，App 会自动检测目标机器上的 `agy` CLI、部署持久化托管守护并建立 ACP 协议会话，返回 **工作台** 即可开始使用。
