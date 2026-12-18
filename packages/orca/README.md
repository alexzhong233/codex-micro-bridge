# Codex Micro for Orca

为 Orca 打造的 Codex Micro / MelGeek MADE90（Codex 模式）硬件联动插件（纯独立原生 TSX 面板，不依赖其他 IDE 或扩展）：

- **硬件层（macOS + Windows）**：macOS 使用 `native/codex-micro-hid`（IOHID + `CGEvent` + `NSWorkspace`），Windows 使用纯 Go 交叉编译的 `native/codex-micro-hid.exe`（Win32 `hid.dll`/`setupapi.dll` + `SendInput` + 前台窗口追踪）、`src/device-protocol.mjs`（6 槽位灯/大灯箱/按键编码）、`src/config.mjs`（独立配置，存在 `~/.config/codex-micro-orca/config.json`，原子写前读盘合并）。
- **状态源**：worker 通过 `workspace.list` + `agents.list` 读取全部 workspace 的 agent，映射为 6 个槽位：`working → thinking`、`blocked/waiting → awaiting`、`done → done（聚焦后清除未读）`；叠加 `agent.status.changed` 事件即时刷新与 5 秒兜底轮询。
- **单面板原生 TSX UI**（`src/panel.tsx`）：拆为「键盘」「槽位」「灯光与设置」3 个页签。键盘页直接按实机比例绘制 SuperDock 栏与 MADE90 2u `+`/`Enter`/`0` 长键（或 Codex Micro 4×4），按实机键实时脉冲高亮、显示 6 槽灯态并在选中键帽时直接聚焦/固定/改键。

## 双开协作（可选）

- **纯 Orca 零依赖**：本机未装 Antigravity 时，只读写 `~/.config/codex-micro-orca/config.json` 与 `~/.config/codex-micro/owner.json`，无任何多余依赖。
- **如果同时装了 Antigravity 端插件**：两边各自读写独立配置文件，并通过 `~/.config/codex-micro/owner.json` 自动协调 Sticky Owner 归属——切换窗口或使用「切换 Orca ↔ AGY（交接键盘）」动作时自动交接按键与 6 槽灯光；切到浏览器等第三方窗口时保留上一个宿主，不丢键盘唤醒。

## 动作语义（适配说明）

- **槽位键 / 面板「聚焦」**：`workspace.open` 打开 agent 所在的 workspace；终端 agent 再 `terminal.focus`。Chat agent 只能聚焦到 workspace 级。
- **确认 / 取消**：终端 agent 走 `terminal.sendText`（Enter / Esc）；Chat agent 聚焦后用原生桥发 Enter/Esc。
- **斜杠命令与自定义文本**：终端 agent 走 `terminal.sendText`；Chat agent 走聚焦 + 粘贴。
- **新建对话**：终端 agent 所在 workspace 里按同类型 `agent.launch` 新开一个；失败时回退到 Cmd+N。
- **唤起 Orca、切 IDE 交接键盘、侧栏切换、听写、滚动、自定义快捷键**：走原生桥的 CGEvent 与 `NSWorkspace` 通道。

## 权限

插件需要批准后才能加载（`trusted-worker`，以你的用户身份跑一个 Node worker）。实际申请的能力：

- `agent:read`：列出 agent、订阅状态事件
- `workspace:read` / `workspace:write`：列出 workspace、打开/聚焦
- `terminal:send`：向终端 agent 发文本与 Enter
- `agent:launch`：新建对话时拉起同类型 agent
- `storage:own`：保存当前槽位与已读标记

worker 还会以你的身份 spawn 插件目录里的 `native/codex-micro-hid` 并读写 `~/.config/codex-micro-orca/config.json` 与 `~/.config/codex-micro/owner.json`。

## 开发

```sh
orca plugin validate .
MICRO_ORCA_NO_HARDWARE=1 orca plugin check .
MICRO_ORCA_NO_HARDWARE=1 orca plugin test .
orca plugin dev load .          # 需要批准时按提示加 --approve <fingerprint>
orca plugin dev watch . --shot ./.orca/shots
```

重编 Windows 原生桥（在 macOS/Linux 上交叉编译）：

```sh
cd native/win && go test -v ./... && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags="-s -w" -o ../codex-micro-hid.exe .
```

`MICRO_ORCA_NO_HARDWARE=1` 时 worker 不 spawn 原生桥、不写磁盘配置，agent 状态仍走 host API（mock 或真实）。
