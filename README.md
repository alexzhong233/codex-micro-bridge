# Codex Micro Bridge

> 作者：zhongzhaorui

将 **Work Louder Codex Micro** 与 **MelGeek MADE90（Codex 模式）** 接入 **Antigravity** 与 **Orca** 的统一硬件联动插件仓库：提供实时 6 槽位 Agent 状态灯效、可视化键位映射、自定义动作触发，以及双端 Sticky Owner 宿主协调。

## 仓库结构

```text
codex-micro-bridge/
├── native/                     # 原生桥与 Hook 源码（Antigravity 与 Orca 共用 HID 桥）
│   ├── hid/macos/              # macOS IOHID + CGEvent + NSWorkspace 原生桥 (Objective-C)
│   ├── hid/win/                # Windows hid.dll + SendInput 原生桥 (Go)
│   ├── hook/macos/             # Antigravity hook UNIX socket 客户端 (C)
│   └── hook/win/               # Antigravity hook loopback TCP 客户端 (Go)
├── packages/
│   ├── shared/                 # 双端共用核心源码（协议、Sticky Owner、配置与动作核心）
│   ├── agy/                    # Antigravity 插件 (codex-micro-agy)
│   └── orca/                   # Orca 插件 (codex-micro-orca)
├── scripts/
│   ├── build-native.sh         # 编译原生二进制（Go 构建开启 -trimpath -ldflags="-s -w"）
│   ├── sync-shared.mjs         # 将 packages/shared 同步/校验到 agy 与 orca 独立包目录
│   ├── install-agy.sh          # 同步共享模块、编译并安装 Antigravity 插件到 ~/.gemini/config/plugins/codex-micro-agy
│   └── install-orca.sh         # 同步共享模块、编译并校验 Orca 插件 packages/orca
├── tests/
│   └── shared.test.mjs         # 共享核心模块与 hook-bridge 单元测试
└── .github/workflows/release.yml
```

## 快速构建与安装

> 仓库默认通过 `.gitignore` 排除预编译二进制产物；Windows Go 交叉编译使用 `-trimpath -ldflags="-s -w"`，不携带宿主机本地路径。

### 1. 构建全部原生产物

```sh
sh scripts/build-native.sh
```

会生成：
- `packages/agy/native/`：`codex-micro-hid`、`codex-micro-hid.exe`、`codex-micro-hook`、`codex-micro-hook.exe`
- `packages/orca/native/`：`codex-micro-hid`、`codex-micro-hid.exe`

### 2. 安装到 Antigravity

```sh
sh scripts/install-agy.sh
```

### 3. 校验 / 加载 Orca 插件

```sh
# 方式 A：直接从 GitHub 远程一键安装（首次运行会自动从对应 Release 下载并 SHA-256 校验原生桥）
orca plugin install alexzhong233/codex-micro-bridge
# 按提示带 --approve <fingerprint> 确认安装

# 方式 B：本地源码构建并安装
sh scripts/install-orca.sh
orca plugin install ./packages/orca
# 或开发模式加载：
orca plugin dev load ./packages/orca --approve
```

## 测试

```sh
# 共享核心与 hook-bridge 单元测试 / 同步校验
node --test tests/shared.test.mjs
node scripts/sync-shared.mjs --check

# Go 协议与 Windows hook 单元测试
go -C native/hid/win test ./...
go -C native/hook/win test ./...

# Orca 插件单元测试与面板检查
MICRO_ORCA_NO_HARDWARE=1 orca plugin test ./packages/orca
```

## 双端共存说明

同时启用 Antigravity 端与 Orca 端插件时，两端通过 `~/.config/codex-micro/owner.json` 自动协调 Sticky Owner 归属：切换前台 IDE 窗口或触发宿主交接动作时，自动平滑交接按键事件与 6 槽位 LED 状态。
