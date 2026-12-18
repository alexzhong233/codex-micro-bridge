// Native Orca TSX panel for Codex Micro / MelGeek MADE90 (Codex Mode).
// @author zhongzhaorui
import {
  Badge,
  Box,
  Button,
  Callout,
  Grid,
  Heading,
  Input,
  plugin,
  Row,
  Select,
  Separator,
  Slider,
  Stack,
  Switch,
  Tab,
  Tabs,
  Text,
  atom,
  read,
  set,
  type PanelContext,
  type Tone
} from 'orca'
import type { MicroConfigPatch, MicroSlot, MicroState } from './protocol'
import './protocol'

const serverState = atom<MicroState | null>(null)
const brightnessDraft = atom<number | null>(null)
const liveKeyAtom = atom<{ logicalKey: string | null; rawKey: string; at: number } | null>(null)
const selectedLogicalAtom = atom('selLogical', 'cmd_2', { persist: 'memory' })
const selectedPhysAtom = atom('selPhys', 'num_mul', { persist: 'memory' })
const updateCheckAtom = atom<{ checking: boolean; text: string; releaseUrl: string }>(
  'updateCheck',
  { checking: false, text: '', releaseUrl: '' },
  { persist: 'memory' }
)

async function checkForUpdate(): Promise<void> {
  set(updateCheckAtom, { checking: true, text: '正在检查更新…', releaseUrl: '' })
  try {
    const res: any = await plugin.request('micro.checkUpdate', {})
    if (res?.ok) {
      if (res.hasUpdate) {
        set(updateCheckAtom, {
          checking: false,
          text: `发现新版本 v${res.latestVersion}（当前 v${res.currentVersion}）`,
          releaseUrl: res.releaseUrl || ''
        })
      } else {
        set(updateCheckAtom, {
          checking: false,
          text: `已是最新版本（v${res.currentVersion}）`,
          releaseUrl: ''
        })
      }
    } else {
      set(updateCheckAtom, { checking: false, text: `检查失败：${res?.error || '网络异常'}`, releaseUrl: '' })
    }
  } catch (err: any) {
    set(updateCheckAtom, { checking: false, text: `检查失败：${err?.message || '网络异常'}`, releaseUrl: '' })
  }
}

let liveClearTimer: ReturnType<typeof setTimeout> | null = null
let brightnessDebounceTimer: ReturnType<typeof setTimeout> | null = null
let lastSeenKeyAt = 0

function applyServerState(state: MicroState): void {
  set(serverState, state)
  const ev = state.lastKeyEvent
  if (ev && ev.at && ev.at !== lastSeenKeyAt && Date.now() - ev.at < 2000) {
    lastSeenKeyAt = ev.at
    set(liveKeyAtom, ev)
    if (liveClearTimer) clearTimeout(liveClearTimer)
    liveClearTimer = setTimeout(() => {
      set(liveKeyAtom, null)
    }, 900)
  }
}

async function savePatch(patch: MicroConfigPatch): Promise<void> {
  try {
    const state = await plugin.request('micro.saveConfig', { patch })
    applyServerState(state)
    if ('brightness' in patch) set(brightnessDraft, null)
  } catch {}
}

function scheduleBrightnessSave(val: number, currentVal: number): void {
  set(brightnessDraft, val)
  if (val === currentVal) {
    if (brightnessDebounceTimer) {
      clearTimeout(brightnessDebounceTimer)
      brightnessDebounceTimer = null
    }
    return
  }
  if (brightnessDebounceTimer) clearTimeout(brightnessDebounceTimer)
  brightnessDebounceTimer = setTimeout(() => {
    brightnessDebounceTimer = null
    void savePatch({ brightness: val })
  }, 180)
}

async function focusSlot(index: number): Promise<void> {
  try {
    const state = await plugin.request('micro.focusSlot', { index })
    applyServerState(state)
  } catch {}
}

async function togglePin(index: number): Promise<void> {
  try {
    const state = await plugin.request('micro.togglePin', { index })
    applyServerState(state)
  } catch {}
}

async function learnRaw(logicalKey: string): Promise<void> {
  try {
    const state = await plugin.request('micro.learnRaw', { logicalKey })
    applyServerState(state)
  } catch {}
}

async function refresh(): Promise<void> {
  try {
    const state = await plugin.request('micro.refresh')
    applyServerState(state)
  } catch {}
}

async function testLed(): Promise<void> {
  try {
    const state = await plugin.request('micro.testLed')
    applyServerState(state)
  } catch {}
}

async function simulate(logicalKey: string): Promise<void> {
  if (!logicalKey || logicalKey === 'none' || logicalKey === 'mode_switch') return
  try {
    const state = await plugin.request('micro.simulateKey', { logicalKey })
    applyServerState(state)
  } catch {}
}

async function resetLayout(): Promise<void> {
  try {
    const state = await plugin.request('micro.resetLayout')
    applyServerState(state)
  } catch {}
}

async function openPrivacySettings(): Promise<void> {
  try {
    await plugin.request('micro.openPrivacy')
  } catch {}
}

export function setup(ctx: PanelContext): void {
  lastSeenKeyAt = 0
  ctx.subscriptions.push(
    plugin.on('micro.stateChanged', ({ state }) => {
      applyServerState(state)
    }),
    {
      dispose: () => {
        if (liveClearTimer) {
          clearTimeout(liveClearTimer)
          liveClearTimer = null
        }
        if (brightnessDebounceTimer) {
          clearTimeout(brightnessDebounceTimer)
          brightnessDebounceTimer = null
        }
      }
    }
  )
  void plugin
    .request('micro.getState')
    .then((state) => applyServerState(state))
    .catch(() => {})
}

function phaseTone(phase: string): Tone {
  if (phase === 'thinking' || phase === 'tool') return 'accent'
  if (phase === 'awaiting') return 'warning'
  if (phase === 'done') return 'success'
  if (phase === 'error') return 'danger'
  return 'neutral'
}

const ACTION_OPTIONS = [
  { value: 'focus_orca', label: '唤起 Orca' },
  { value: 'switch_host', label: '切换 Orca ↔ AGY（交接键盘）' },
  { value: 'focus_agy', label: '唤起 Antigravity（交接键盘）' },
  { value: 'focus_codex', label: '唤起 ChatGPT / Codex（让出键盘）' },
  { value: 'new_conversation', label: '新建对话 (Cmd+N)' },
  { value: 'toggle_panel', label: '切换侧栏 (Cmd+L)' },
  { value: 'approve', label: '确认 / 发送 (Enter)' },
  { value: 'reject_or_stop', label: '取消 / 中断 (Esc)' },
  { value: 'dictation', label: '语音听写 (Fn×2 / F5)' },
  { value: 'slash_plan', label: '/plan（规划模式）' },
  { value: 'slash_compact', label: '/compact（压缩上下文）' },
  { value: 'slash_review', label: '/review（代码评审）' },
  { value: 'slash_clear', label: '/clear（清空会话）' },
  { value: 'slot_prev', label: '上一智能体槽位' },
  { value: 'slot_next', label: '下一智能体槽位' },
  { value: 'scroll_up', label: '向上滚动' },
  { value: 'scroll_down', label: '向下滚动' },
  { value: 'custom_text', label: '自定义文本/指令' },
  { value: 'custom_shortcut', label: '自定义快捷键' },
  { value: 'none', label: '未绑定' }
]

const LOGICAL_META: Record<string, { label: string; badge: string }> = {
  agent_0: { label: 'A1 · 智能体 1', badge: 'A1' },
  agent_1: { label: 'A2 · 智能体 2', badge: 'A2' },
  agent_2: { label: 'A3 · 智能体 3', badge: 'A3' },
  agent_3: { label: 'A4 · 智能体 4', badge: 'A4' },
  agent_4: { label: 'A5 · 智能体 5', badge: 'A5' },
  agent_5: { label: 'A6 · 智能体 6', badge: 'A6' },
  cmd_1: { label: 'C1 · 命令键 1', badge: 'C1' },
  cmd_2: { label: 'C2 · 命令键 2', badge: 'C2' },
  cmd_3: { label: 'C3 · 命令键 3', badge: 'C3' },
  cmd_4: { label: 'C4 · 命令键 4', badge: 'C4' },
  mic_wide: { label: 'C5 · 命令键 5 / 语音', badge: 'C5' },
  mic_left: { label: 'C5 · 语音左键', badge: 'C5' },
  mic_right: { label: 'C6 · 命令键 6', badge: 'C6' },
  cmd_agy: { label: 'C7 · 命令键 7 (Orca)', badge: 'C7' },
  dial_press: { label: 'D · 旋钮按压', badge: 'D' },
  stick_up: { label: 'JU · 摇杆上', badge: 'JU' },
  stick_down: { label: 'JD · 摇杆下', badge: 'JD' },
  stick_left: { label: 'JL · 摇杆左', badge: 'JL' },
  stick_right: { label: 'JR · 摇杆右', badge: 'JR' },
  top_left: { label: '功能圆点', badge: '圆点' }
}

const LOGICAL_OPTIONS = [
  ...Object.entries(LOGICAL_META).map(([value, meta]) => ({ value, label: meta.label })),
  { value: 'mode_switch', label: '切模式 (Fn+Num Lock)' },
  { value: 'none', label: '未映射' }
]

const ACTION_SHORT: Record<string, string> = {
  focus_orca: 'Orca',
  switch_host: '切IDE',
  focus_agy: 'AGY',
  focus_codex: 'Codex',
  new_conversation: '新建',
  toggle_panel: '侧栏',
  approve: '确认',
  reject_or_stop: '中断',
  dictation: '听写',
  slash_plan: '/plan',
  slash_compact: '/cmp',
  slash_review: '/review',
  slash_clear: '/clear',
  slash_boost: '/boost',
  slash_grill_me: '/grill',
  slash_teamwork: '/team',
  slash_swarm: '/swarm',
  slash_goal: '/goal',
  slash_learn: '/learn',
  slash_browser: '/web',
  slash_schedule: '/cron',
  slot_prev: '上槽',
  slot_next: '下槽',
  scroll_up: '上滚',
  scroll_down: '下滚'
}

const PHASE_SHORT: Record<string, string> = {
  thinking: '思考',
  tool: '工具',
  awaiting: '等待',
  done: '完成',
  error: '异常',
  idle: '空闲',
  unassigned: '待分配'
}

const MADE90_CAPS: Record<string, string> = {
  knob: 'D 旋钮',
  num_lock: 'Num',
  num_div: '÷',
  num_mul: '×',
  num_minus: '-',
  num_7: '7',
  num_8: '8',
  num_9: '9',
  num_plus: '+',
  num_4: '4',
  num_5: '5',
  num_6: '6',
  num_1: '1',
  num_2: '2',
  num_3: '3',
  num_enter: 'Enter',
  num_0: '0',
  num_dot: '.'
}

function badgeFor(logicalKey: string): string {
  if (!logicalKey || logicalKey === 'none') return '未映'
  if (logicalKey === 'mode_switch') return '切模式'
  return LOGICAL_META[logicalKey]?.badge || logicalKey
}

function actionShortFor(state: MicroState, logicalKey: string): string {
  if (logicalKey === 'mode_switch') return 'Fn+Num'
  if (!logicalKey || logicalKey === 'none') return '未映射'
  if (logicalKey.startsWith('agent_')) {
    const idx = Number(logicalKey.slice(6))
    const slot = Number.isInteger(idx) ? state.slots[idx] : undefined
    return slot?.agentId ? PHASE_SHORT[slot.phase] || slot.phaseLabel : '待分配'
  }
  const binding: any = state.config.keyBindings[logicalKey]
  if (!binding || binding.action === 'none') return '未绑定'
  if (binding.action === 'agent_slot') {
    const slot = state.slots[Number(binding.slot ?? logicalKey.slice(6) ?? 0)]
    return slot?.agentId ? PHASE_SHORT[slot.phase] || slot.phaseLabel : '待分配'
  }
  if (binding.action === 'custom_text') return String(binding.text || '').trim() || '文本'
  if (binding.action === 'custom_shortcut') return String(binding.shortcut || '').trim() || '热键'
  return ACTION_SHORT[binding.action] || binding.action
}

function KeycapTile(props: {
  cap: string
  badge?: string
  actionText: string
  selected?: boolean
  live?: boolean
  focused?: boolean
  phaseTone?: Tone
  tall?: boolean
  round?: boolean
  width?: number | `${number}%`
  disabled?: boolean
  onPress?: () => void
}) {
  const isAgentTone = props.phaseTone && props.phaseTone !== 'neutral'
  const border: boolean | Tone = props.disabled
    ? true
    : props.live
      ? 'danger'
      : props.selected
        ? 'accent'
        : isAgentTone
          ? props.phaseTone!
          : true
  const background: 'none' | 'card' | Tone = props.disabled
    ? 'none'
    : props.live
      ? 'danger'
      : props.selected
        ? 'accent'
        : props.focused && isAgentTone
          ? props.phaseTone!
          : 'card'

  const buttonTone: Tone = props.live
    ? 'danger'
    : props.selected
      ? 'accent'
      : isAgentTone
        ? props.phaseTone!
        : 'neutral'

  return (
    <Box
      border={border}
      radius={props.round ? 'lg' : 'md'}
      background={background}
      padding="xs"
      height={props.tall ? 118 : 56}
      width={props.width}
      justify="between"
      align="stretch"
    >
      <Row justify="between" align="center" gap="xs">
        <Text size="xs" weight="semibold" muted={props.disabled} truncate>
          {props.cap}
        </Text>
        {props.badge ? (
          <Text
            size="xs"
            muted={!props.live && !props.selected && !isAgentTone}
            tone={props.live ? 'danger' : props.selected ? 'accent' : isAgentTone ? props.phaseTone : 'neutral'}
          >
            {props.badge}
          </Text>
        ) : null}
      </Row>
      <Button
        size="xs"
        variant={props.selected || props.live ? 'solid' : 'ghost'}
        tone={buttonTone}
        disabled={props.disabled}
        onPress={props.onPress}
      >
        {props.actionText}
      </Button>
    </Box>
  )
}

function SlotRow({ slot }: { slot: MicroSlot }) {
  const suffix = slot.state === 'blocked' ? ' · 等待处理' : slot.state === 'waiting' ? ' · 等待输入' : ''
  return (
    <Box border={slot.focused ? 'accent' : true} padding="sm" radius="md" background={slot.focused ? 'card' : 'none'}>
      <Stack gap="xs">
        <Row justify="between">
          <Text weight="semibold">
            {slot.label}
            {slot.focused ? ' · 当前' : ''}
          </Text>
          <Badge tone={phaseTone(slot.phase)}>
            {slot.phaseLabel}
            {suffix}
          </Badge>
        </Row>
        <Text size="sm">{slot.title}</Text>
        <Text muted size="xs">
          {slot.workspaceName || '—'}
          {slot.agentName ? ` · ${slot.agentName}` : ''}
          {slot.kind ? ` · ${slot.kind === 'chat' ? 'Chat' : '终端'}` : ''}
        </Text>
        <Row gap="sm">
          <Button size="sm" variant="ghost" disabled={!slot.agentId} onPress={() => focusSlot(slot.slot)}>
            聚焦 {slot.label}
          </Button>
          <Button size="sm" variant="ghost" disabled={!slot.agentId} onPress={() => togglePin(slot.slot)}>
            {slot.pinned ? '取消固定' : '固定到此槽'}
          </Button>
          {slot.unread ? <Badge tone="success">未读</Badge> : null}
        </Row>
      </Stack>
    </Box>
  )
}

export default function Panel() {
  const state = read(serverState)
  const draftBright = read(brightnessDraft)
  const liveEv = read(liveKeyAtom)
  const selLogical = read(selectedLogicalAtom)
  const selPhys = read(selectedPhysAtom)

  if (!state) {
    return (
      <Stack gap="md">
        <Heading>Codex Micro</Heading>
        <Text muted>加载中…</Text>
      </Stack>
    )
  }

  const cfg = state.config
  const brightness = draftBright ?? cfg.brightness
  const isMade90View = state.effectiveLayoutView === 'made90'
  const physMap: Record<string, string> = cfg.made90PhysicalMap || {}
  const inspectorLogical = isMade90View && selPhys ? physMap[selPhys] || 'none' : selLogical
  const inspectorBinding: any = cfg.keyBindings[inspectorLogical] ?? { action: 'none' }

  const isLive = (logicalKey: string) => Boolean(liveEv && logicalKey && liveEv.logicalKey === logicalKey)
  const recentKey = state.lastKeyEvent && Date.now() - state.lastKeyEvent.at < 15000 ? state.lastKeyEvent : null
  const unmappedRecent = recentKey && !recentKey.logicalKey ? recentKey : null

  const selectLogical = (k: string) => set(selectedLogicalAtom, k)
  const selectPhysical = (phys: string, logical: string) => {
    set(selectedPhysAtom, phys)
    set(selectedLogicalAtom, logical)
  }

  const slotIndexFromLogical = inspectorLogical.startsWith('agent_') ? Number(inspectorLogical.slice(6)) : -1
  const selectedSlot = slotIndexFromLogical >= 0 ? state.slots[slotIndexFromLogical] : undefined

  const renderMade90Tile = (phys: string, opts: { tall?: boolean; round?: boolean; width?: number | `${number}%` } = {}) => {
    const cap = MADE90_CAPS[phys] || phys
    if (phys === 'num_lock') {
      return <KeycapTile key={phys} cap={cap} badge="切模式" actionText="Fn+Num" disabled width={opts.width} />
    }
    const logical = physMap[phys] || 'none'
    const sIdx = logical.startsWith('agent_') ? Number(logical.slice(6)) : -1
    const slot = sIdx >= 0 ? state.slots[sIdx] : undefined
    const pTone = slot ? phaseTone(slot.phase) : undefined
    const dialLive = phys === 'knob' && (isLive('dial_cw') || isLive('dial_cc'))
    return (
      <KeycapTile
        key={phys}
        cap={cap}
        badge={badgeFor(logical)}
        actionText={actionShortFor(state, logical)}
        selected={selPhys === phys}
        live={isLive(logical) || dialLive}
        focused={Boolean(slot?.focused)}
        phaseTone={pTone}
        tall={opts.tall}
        round={opts.round}
        width={opts.width}
        onPress={() => selectPhysical(phys, logical)}
      />
    )
  }

  const batteryText =
    state.batteryPct === null
      ? null
      : `${state.batteryPct}%${state.isCharging ? ' ⚡' : ''}`

  const modeText =
    state.codexModeActive === null
      ? '模式未知'
      : state.codexModeActive
        ? 'Codex 模式'
        : '标准模式（按 Fn+Num 切换）'

  const deviceSummary = [
    state.deviceProduct || state.deviceKind || 'Codex Micro',
    state.firmwareVersion ? `v${state.firmwareVersion}` : null,
    modeText,
    state.hardwareLayer !== null && state.hardwareLayer !== undefined ? `Layer ${state.hardwareLayer}` : null
  ]
    .filter(Boolean)
    .join(' · ')

  const inspectorTitle =
    isMade90View && selPhys
      ? `MADE90 [${MADE90_CAPS[selPhys] || selPhys}] → ${LOGICAL_META[inspectorLogical]?.label || badgeFor(inspectorLogical)}`
      : LOGICAL_META[inspectorLogical]?.label || inspectorLogical

  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Row justify="between" align="center">
          <Heading>Codex Micro</Heading>
          <Row gap="xs">
            {batteryText ? <Badge tone="neutral">电量 {batteryText}</Badge> : null}
            {state.isHardwareOwner === false ? (
              <Badge tone="warning">
                待机 · 归 {state.hardwareOwner === 'codex' ? 'ChatGPT' : 'AGY'}
              </Badge>
            ) : state.peerOnline || state.codexOnline ? (
              <Badge tone="accent">归属 · Orca</Badge>
            ) : null}
            <Badge tone={state.connected ? 'success' : 'neutral'}>{state.connected ? '已连接' : '未连接'}</Badge>
          </Row>
        </Row>
        <Text muted size="xs">
          {deviceSummary}
        </Text>
        <Row justify="between" align="center" gap="xs">
          <Row gap="xs">
            <Button size="sm" variant={isMade90View ? 'solid' : 'outline'} tone={isMade90View ? 'accent' : undefined} onPress={() => savePatch({ layoutView: 'made90' })}>
              MADE90
            </Button>
            <Button size="sm" variant={!isMade90View ? 'solid' : 'outline'} tone={!isMade90View ? 'accent' : undefined} onPress={() => savePatch({ layoutView: 'codex_micro' })}>
              Codex 4×4
            </Button>
          </Row>
          <Row gap="xs">
            <Button size="sm" variant="ghost" onPress={refresh}>
              刷新
            </Button>
            <Button size="sm" variant="ghost" onPress={testLed}>
              测灯
            </Button>
          </Row>
        </Row>
      </Stack>

      <Tabs label="Codex Micro" defaultValue="keyboard">
        <Tab value="keyboard" label="键盘">
          <Stack gap="md">
            {liveEv ? (
              <Text size="xs" tone="accent">
                实时按键：{liveEv.rawKey} → {liveEv.logicalKey ? badgeFor(liveEv.logicalKey) : '未映射'}
              </Text>
            ) : null}

            {isMade90View ? (
              <Box border padding="sm" radius="lg" background="muted" gap="xs">
                <Box direction="row" gap="xs">
                  <KeycapTile cap="BTN A" badge="驱动" actionText="不可用" disabled width="25%" />
                  <KeycapTile cap="BTN B" badge="驱动" actionText="不可用" disabled width="25%" />
                  <KeycapTile cap="OPT I" badge="灯效" actionText="亮度" round disabled width="25%" />
                  {renderMade90Tile('knob', { round: true, width: '25%' })}
                </Box>

                <Box columns={4} gap="xs">
                  {renderMade90Tile('num_lock')}
                  {renderMade90Tile('num_div')}
                  {renderMade90Tile('num_mul')}
                  {renderMade90Tile('num_minus')}
                </Box>

                <Box direction="row" gap="xs" align="stretch">
                  <Box width="75%" direction="column" gap="xs">
                    <Box columns={3} gap="xs">
                      {renderMade90Tile('num_7')}
                      {renderMade90Tile('num_8')}
                      {renderMade90Tile('num_9')}
                    </Box>
                    <Box columns={3} gap="xs">
                      {renderMade90Tile('num_4')}
                      {renderMade90Tile('num_5')}
                      {renderMade90Tile('num_6')}
                    </Box>
                  </Box>
                  <Box width="25%" direction="column" align="stretch">
                    {renderMade90Tile('num_plus', { tall: true })}
                  </Box>
                </Box>

                <Box direction="row" gap="xs" align="stretch">
                  <Box width="75%" direction="column" gap="xs">
                    <Box columns={3} gap="xs">
                      {renderMade90Tile('num_1')}
                      {renderMade90Tile('num_2')}
                      {renderMade90Tile('num_3')}
                    </Box>
                    <Box direction="row" gap="xs">
                      {renderMade90Tile('num_0', { width: '67%' })}
                      {renderMade90Tile('num_dot', { width: '33%' })}
                    </Box>
                  </Box>
                  <Box width="25%" direction="column" align="stretch">
                    {renderMade90Tile('num_enter', { tall: true })}
                  </Box>
                </Box>
              </Box>
            ) : (
              <Stack gap="xs">
                <Box border padding="sm" radius="lg" background="muted" gap="xs">
                  <Box columns={4} gap="xs">
                    <KeycapTile
                      cap="D 旋钮"
                      badge="D"
                      actionText={actionShortFor(state, 'dial_press')}
                      selected={inspectorLogical === 'dial_press'}
                      live={isLive('dial_press') || isLive('dial_cw') || isLive('dial_cc')}
                      round
                      onPress={() => selectLogical('dial_press')}
                    />
                    {[0, 1].map((i) => {
                      const k = `agent_${i}`
                      const slot = state.slots[i]
                      return (
                        <KeycapTile
                          key={k}
                          cap={`A${i + 1}`}
                          badge={slot?.agentId ? slot.phaseLabel : '空'}
                          actionText={actionShortFor(state, k)}
                          selected={inspectorLogical === k}
                          live={isLive(k)}
                          focused={Boolean(slot?.focused)}
                          phaseTone={slot ? phaseTone(slot.phase) : 'neutral'}
                          onPress={() => selectLogical(k)}
                        />
                      )
                    })}
                    <KeycapTile
                      cap="摇杆 J"
                      badge="JU"
                      actionText={actionShortFor(state, 'stick_up')}
                      selected={inspectorLogical === 'stick_up'}
                      live={isLive('stick_up') || isLive('stick_down') || isLive('stick_left') || isLive('stick_right')}
                      round
                      onPress={() => selectLogical('stick_up')}
                    />
                  </Box>

                  <Box columns={4} gap="xs">
                    {[2, 3, 4, 5].map((i) => {
                      const k = `agent_${i}`
                      const slot = state.slots[i]
                      return (
                        <KeycapTile
                          key={k}
                          cap={`A${i + 1}`}
                          badge={slot?.agentId ? slot.phaseLabel : '空'}
                          actionText={actionShortFor(state, k)}
                          selected={inspectorLogical === k}
                          live={isLive(k)}
                          focused={Boolean(slot?.focused)}
                          phaseTone={slot ? phaseTone(slot.phase) : 'neutral'}
                          onPress={() => selectLogical(k)}
                        />
                      )
                    })}
                  </Box>

                  <Box columns={4} gap="xs">
                    <KeycapTile cap="C1 ⚡" actionText={actionShortFor(state, 'cmd_1')} selected={inspectorLogical === 'cmd_1'} live={isLive('cmd_1')} onPress={() => selectLogical('cmd_1')} />
                    <KeycapTile cap="C2 ✓" actionText={actionShortFor(state, 'cmd_2')} selected={inspectorLogical === 'cmd_2'} live={isLive('cmd_2')} onPress={() => selectLogical('cmd_2')} />
                    <KeycapTile cap="C3 ✕" actionText={actionShortFor(state, 'cmd_3')} selected={inspectorLogical === 'cmd_3'} live={isLive('cmd_3')} onPress={() => selectLogical('cmd_3')} />
                    <KeycapTile cap="C4 ⇄" actionText={actionShortFor(state, 'cmd_4')} selected={inspectorLogical === 'cmd_4'} live={isLive('cmd_4')} onPress={() => selectLogical('cmd_4')} />
                  </Box>

                  <Box direction="row" gap="xs">
                    <KeycapTile cap="圆点" actionText={actionShortFor(state, 'top_left')} selected={inspectorLogical === 'top_left'} live={isLive('top_left')} round width="25%" onPress={() => selectLogical('top_left')} />
                    {cfg.splitMicKey ? (
                      <>
                        <KeycapTile cap="C5 🎤" actionText={actionShortFor(state, 'mic_left')} selected={inspectorLogical === 'mic_left'} live={isLive('mic_left')} width="25%" onPress={() => selectLogical('mic_left')} />
                        <KeycapTile cap="C6 ✦" actionText={actionShortFor(state, 'mic_right')} selected={inspectorLogical === 'mic_right'} live={isLive('mic_right')} width="25%" onPress={() => selectLogical('mic_right')} />
                      </>
                    ) : (
                      <KeycapTile cap="C5 🎤" actionText={actionShortFor(state, 'mic_wide')} selected={inspectorLogical === 'mic_wide'} live={isLive('mic_wide')} width="50%" onPress={() => selectLogical('mic_wide')} />
                    )}
                    <KeycapTile cap="C7 ❖" actionText={actionShortFor(state, 'cmd_agy')} selected={inspectorLogical === 'cmd_agy'} live={isLive('cmd_agy')} width="25%" onPress={() => selectLogical('cmd_agy')} />
                  </Box>
                </Box>

                <Grid columns={4} gap="xs">
                  <KeycapTile cap="JL ←" actionText={actionShortFor(state, 'stick_left')} selected={inspectorLogical === 'stick_left'} live={isLive('stick_left')} onPress={() => selectLogical('stick_left')} />
                  <KeycapTile cap="JD ↓" actionText={actionShortFor(state, 'stick_down')} selected={inspectorLogical === 'stick_down'} live={isLive('stick_down')} onPress={() => selectLogical('stick_down')} />
                  <KeycapTile cap="JU ↑" actionText={actionShortFor(state, 'stick_up')} selected={inspectorLogical === 'stick_up'} live={isLive('stick_up')} onPress={() => selectLogical('stick_up')} />
                  <KeycapTile cap="JR →" actionText={actionShortFor(state, 'stick_right')} selected={inspectorLogical === 'stick_right'} live={isLive('stick_right')} onPress={() => selectLogical('stick_right')} />
                </Grid>
              </Stack>
            )}

            {unmappedRecent ? (
              <Callout tone="warning" title={`检测到未映射的硬件键值「${unmappedRecent.rawKey}」`}>
                <Button size="sm" onPress={() => learnRaw(inspectorLogical)}>
                  绑定到当前选中键（{badgeFor(inspectorLogical)}）
                </Button>
              </Callout>
            ) : null}

            <Box border padding="sm" radius="md">
              <Stack gap="sm">
                <Text weight="semibold">{inspectorTitle}</Text>
                {isMade90View && selPhys ? (
                  <Select
                    label="逻辑键目标（该物理键对应的 Codex 逻辑键）"
                    value={physMap[selPhys] || 'none'}
                    options={LOGICAL_OPTIONS}
                    onChange={(v) => {
                      const target = String(v)
                      set(selectedLogicalAtom, target)
                      savePatch({ made90PhysicalMap: { ...physMap, [selPhys]: target } })
                    }}
                  />
                ) : null}

                {selectedSlot ? (
                  <Stack gap="xs">
                    <Row justify="between" align="center">
                      <Text size="sm" weight="medium">
                        {selectedSlot.title}
                      </Text>
                      <Badge tone={phaseTone(selectedSlot.phase)}>{selectedSlot.phaseLabel}</Badge>
                    </Row>
                    <Text muted size="xs">
                      {selectedSlot.workspaceName || '未分配 workspace'}
                      {selectedSlot.agentName ? ` · ${selectedSlot.agentName}` : ''}
                    </Text>
                    <Row gap="xs">
                      <Button size="sm" disabled={!selectedSlot.agentId} onPress={() => focusSlot(selectedSlot.slot)}>
                        聚焦 {selectedSlot.label}
                      </Button>
                      <Button size="sm" variant="outline" disabled={!selectedSlot.agentId} onPress={() => togglePin(selectedSlot.slot)}>
                        {selectedSlot.pinned ? '取消固定' : '固定到此槽'}
                      </Button>
                    </Row>
                  </Stack>
                ) : inspectorLogical !== 'none' && inspectorLogical !== 'mode_switch' ? (
                  <Select
                    label="绑定动作"
                    value={inspectorBinding.action || 'none'}
                    options={ACTION_OPTIONS}
                    onChange={(v) => savePatch({ keyBindings: { [inspectorLogical]: { action: String(v) } } })}
                  />
                ) : null}

                {!selectedSlot && inspectorBinding.action === 'custom_text' ? (
                  <>
                    <Input
                      label="自定义文本（回车保存）"
                      defaultValue={inspectorBinding.text ?? ''}
                      onSubmit={(v) =>
                        savePatch({
                          keyBindings: { [inspectorLogical]: { action: 'custom_text', text: v, submit: Boolean(inspectorBinding.submit) } }
                        })
                      }
                    />
                    <Switch
                      label="发送后回车"
                      checked={Boolean(inspectorBinding.submit)}
                      onChange={(v) =>
                        savePatch({
                          keyBindings: {
                            [inspectorLogical]: { action: 'custom_text', text: inspectorBinding.text ?? '', submit: Boolean(v) }
                          }
                        })
                      }
                    />
                  </>
                ) : null}

                {!selectedSlot && inspectorBinding.action === 'custom_shortcut' ? (
                  <Input
                    label="快捷键，如 cmd+shift+p（回车保存）"
                    defaultValue={inspectorBinding.shortcut ?? ''}
                    onSubmit={(v) => savePatch({ keyBindings: { [inspectorLogical]: { action: 'custom_shortcut', shortcut: v } } })}
                  />
                ) : null}

                <Row justify="between" gap="xs">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={inspectorLogical === 'none' || inspectorLogical === 'mode_switch'}
                    onPress={() => simulate(inspectorLogical)}
                  >
                    模拟按下
                  </Button>
                  <Button size="sm" variant="ghost" onPress={resetLayout}>
                    重置布局
                  </Button>
                </Row>
              </Stack>
            </Box>
          </Stack>
        </Tab>

        <Tab value="slots" label="槽位">
          <Stack gap="sm">
            <Select
              label="智能体排序模式"
              value={cfg.agentKeyMode || 'recent'}
              options={[
                { value: 'recent', label: '最近活跃优先' },
                { value: 'active_first', label: '待处理/运行优先' }
              ]}
              onChange={(v) => savePatch({ agentKeyMode: String(v) })}
            />
            {state.slots.map((slot) => (
              <SlotRow key={slot.slot} slot={slot} />
            ))}
            <Text muted size="xs">
              点「固定到此槽」可把当前 agent 固定在对应 A1~A6 实体键，不随活跃度漂移；未固定槽位按上方排序模式自动填充。
            </Text>
          </Stack>
        </Tab>

        <Tab value="settings" label="灯光与设置">
          <Stack gap="sm">
            <Slider
              label={`状态灯亮度（${brightness}%）`}
              value={brightness}
              min={0}
              max={100}
              step={1}
              showValue
              onChange={(v) => scheduleBrightnessSave(Number(v), cfg.brightness)}
            />
            <Row gap="xs">
              {[25, 50, 100].map((pct) => (
                <Button
                  key={pct}
                  size="xs"
                  variant={cfg.brightness === pct ? 'solid' : 'outline'}
                  onPress={() => savePatch({ brightness: pct })}
                >
                  {pct}%
                </Button>
              ))}
            </Row>

            <Select
              label="灯光饱和度"
              value={cfg.ledSaturation}
              options={[
                { value: 'high', label: '高饱和（白键帽推荐）' },
                { value: 'soft', label: '柔和低饱和' }
              ]}
              onChange={(v) => savePatch({ ledSaturation: String(v) })}
            />

            <Select
              label="自动调暗"
              value={String(cfg.autoDimMinutes)}
              options={[
                { value: '0', label: '关闭' },
                { value: '1', label: '1 分钟' },
                { value: '3', label: '3 分钟' },
                { value: '5', label: '5 分钟' },
                { value: '10', label: '10 分钟' }
              ]}
              onChange={(v) => savePatch({ autoDimMinutes: Number(v) })}
            />

            <Switch
              label="Mac 锁定时关闭灯光"
              checked={cfg.dimOnScreenLock}
              onChange={(v) => savePatch({ dimOnScreenLock: Boolean(v) })}
            />

            <Separator />

            <Switch
              label="大灯箱 / 氛围灯状态联动"
              checked={cfg.ambientSync}
              onChange={(v) => savePatch({ ambientSync: Boolean(v) })}
            />
            <Select
              label={isMade90View ? '大灯箱联动模式（MADE90）' : '氛围灯联动模式（Codex Micro）'}
              value={cfg.ambientSyncMode}
              disabled={!cfg.ambientSync}
              options={[
                { value: 'smart_all', label: '智能联动 1~6 号（异常/待确认/运行优先）' },
                { value: 'focused', label: '跟随当前焦点（按 1~6 切谁跟谁）' },
                ...[0, 1, 2, 3, 4, 5].map((i) => ({ value: `slot_${i}`, label: `仅跟随 A${i + 1}` }))
              ]}
              onChange={(v) => savePatch({ ambientSyncMode: String(v) })}
            />
            {isMade90View ? (
              <>
                <Select
                  label="MADE90 专属 · HIVE 大灯箱镜像通道"
                  value={String(Number.isInteger(cfg.hiveMirrorSlot) ? cfg.hiveMirrorSlot : (cfg.mirrorAmbientToA1 === false ? -1 : 0))}
                  disabled={!cfg.ambientSync}
                  options={[
                    { value: '-1', label: '关闭（仅 1:1 槽位键灯）' },
                    { value: '0', label: '镜像到 A1（HIVE 绑定 1 号）' },
                    { value: '1', label: '镜像到 A2（HIVE 绑定 2 号）' },
                    { value: '2', label: '镜像到 A3（HIVE 绑定 3 号）' },
                    { value: '3', label: '镜像到 A4（HIVE 绑定 4 号）' },
                    { value: '4', label: '镜像到 A5（HIVE 绑定 5 号）' },
                    { value: '5', label: '镜像到 A6（推荐：解放 A1~A5）' }
                  ]}
                  onChange={(v) => {
                    const slot = Number(v)
                    savePatch({ hiveMirrorSlot: slot, mirrorAmbientToA1: slot >= 0 })
                  }}
                />
                <Text muted size="xs">
                  {!cfg.ambientSync
                    ? '请先开启上方状态联动'
                    : (Number.isInteger(cfg.hiveMirrorSlot) ? cfg.hiveMirrorSlot : (cfg.mirrorAmbientToA1 === false ? -1 : 0)) < 0
                      ? '已关闭镜像，1~6 号键灯严格 1:1 对应'
                      : '需与 HIVE 绑定槽位一致，推荐 A6 不占 A1~A5 键灯'}
                </Text>
              </>
            ) : null}
            {!cfg.ambientSync ? (
              <Text muted size="xs">
                已关闭大灯箱 / 氛围灯联动
              </Text>
            ) : state.ambientTarget ? (
              <Text size="xs" tone="accent">
                当前大灯箱：{state.ambientTarget.label}（{state.ambientTarget.phaseLabel}）· {state.ambientTarget.title}
                {Number.isInteger(state.ambientTarget.mirroredToSlot)
                  ? ` · 已镜像到 A${Number(state.ambientTarget.mirroredToSlot) + 1}`
                  : state.ambientTarget.mirroredToA1
                    ? ' · 已镜像到 A1'
                    : ''}
              </Text>
            ) : null}

            <Separator />

            <Select
              label="拨轮模式"
              value={cfg.dialMode}
              options={[
                { value: 'input_nav', label: '输入导航（上下方向键）' },
                { value: 'scroll', label: '滚动' },
                { value: 'slot_switch', label: '切换槽位' }
              ]}
              onChange={(v) => savePatch({ dialMode: String(v) })}
            />
            <Select
              label="斜杠命令提交方式"
              value={cfg.slashSubmitMode}
              options={[
                { value: 'enter', label: '回车发送 (/cmd + Enter)' },
                { value: 'space', label: '空格补全 (/cmd + Space)' }
              ]}
              onChange={(v) => savePatch({ slashSubmitMode: String(v) })}
            />
            <Switch
              label="轻按一次即切换到 Orca"
              checked={cfg.singlePressFocus}
              onChange={(v) => savePatch({ singlePressFocus: Boolean(v) })}
            />
            <Switch
              label="拆分底部语音键 (C5 + C6)"
              checked={Boolean(cfg.splitMicKey)}
              onChange={(v) => savePatch({ splitMicKey: Boolean(v) })}
            />

            <Separator />

            <Row justify="between" align="center">
              <Text size="sm">
                输入监控权限：{state.inputMonitoring === 'granted' ? '已授权' : '未授权 / 未知'}
              </Text>
              <Button size="sm" variant="outline" onPress={openPrivacySettings}>
                前往授权
              </Button>
            </Row>

            <Separator />

            {(() => {
              const upd = read(updateCheckAtom)
              return (
                <Stack gap="xs">
                  <Row justify="between" align="center">
                    <Text size="sm">插件版本：v{state.pluginVersion || '0.2.1'}</Text>
                    <Button size="sm" variant="outline" disabled={upd.checking} onPress={checkForUpdate}>
                      {upd.checking ? '检查中…' : '检查更新'}
                    </Button>
                  </Row>
                  {upd.text ? (
                    <Text muted size="xs">
                      {upd.text}
                      {upd.releaseUrl ? ` · ${upd.releaseUrl}` : ''}
                    </Text>
                  ) : null}
                </Stack>
              )
            })()}
          </Stack>
        </Tab>
      </Tabs>
    </Stack>
  )
}
