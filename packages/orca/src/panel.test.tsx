// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
// @author zhongzhaorui
import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

function makeState(title: string): any {
  const slot = (i: number) => ({
    slot: i,
    label: `A${i + 1}`,
    agentId: i === 0 ? 'sess-1' : null,
    title: i === 0 ? title : '未分配 agent',
    workspaceName: 'demo',
    workspaceId: i === 0 ? 'ws1' : null,
    terminalId: i === 0 ? 'term-1' : null,
    kind: i === 0 ? 'terminal' : '',
    agentName: i === 0 ? 'claude' : '',
    phase: i === 0 ? 'awaiting' : 'unassigned',
    phaseLabel: i === 0 ? '等待确认' : '未分配',
    colorHex: i === 0 ? '#FF5500' : '#1F2937',
    state: i === 0 ? 'blocked' : '',
    unread: false,
    focused: i === 0,
    pinned: false
  })
  return {
    connected: true,
    deviceKind: 'codex_micro',
    deviceProduct: 'Codex Micro',
    batteryPct: 87,
    isCharging: false,
    firmwareVersion: '1.2.3',
    focusedSlotIndex: 0,
    codexModeActive: true,
    hardwareLayer: 0,
    inputMonitoring: 'granted',
    liveKeymapSynced: true,
    layoutView: 'auto',
    effectiveLayoutView: 'made90',
    hardwareOwner: 'orca',
    isHardwareOwner: true,
    peerOnline: false,
    ambientTarget: null,
    lastKeyEvent: null,
    slots: [0, 1, 2, 3, 4, 5].map(slot),
    config: {
      layoutView: 'auto',
      brightness: 80,
      ledSaturation: 'high',
      agentKeyMode: 'recent',
      dialMode: 'input_nav',
      ambientSync: true,
      ambientSyncMode: 'smart_all',
      mirrorAmbientToA1: true,
      hiveMirrorSlot: 0,
      autoDimMinutes: 3,
      dimOnScreenLock: true,
      singlePressFocus: false,
      slashSubmitMode: 'enter',
      splitMicKey: false,
      made90PhysicalMap: {
        knob: 'dial_press',
        num_lock: 'mode_switch',
        num_div: 'stick_up',
        num_mul: 'cmd_2',
        num_minus: 'cmd_3',
        num_7: 'stick_left',
        num_8: 'stick_down',
        num_9: 'stick_right',
        num_plus: 'cmd_4',
        num_4: 'agent_3',
        num_5: 'agent_4',
        num_6: 'agent_5',
        num_1: 'agent_0',
        num_2: 'agent_1',
        num_3: 'agent_2',
        num_enter: 'cmd_agy',
        num_0: 'mic_wide',
        num_dot: 'cmd_1'
      },
      keyBindings: {
        agent_0: { action: 'agent_slot', slot: 0 },
        agent_1: { action: 'agent_slot', slot: 1 },
        agent_2: { action: 'agent_slot', slot: 2 },
        agent_3: { action: 'agent_slot', slot: 3 },
        agent_4: { action: 'agent_slot', slot: 4 },
        agent_5: { action: 'agent_slot', slot: 5 },
        cmd_1: { action: 'slash_plan', text: '/plan', submit: true },
        cmd_2: { action: 'approve' },
        cmd_3: { action: 'reject_or_stop' },
        cmd_4: { action: 'new_conversation' },
        cmd_agy: { action: 'focus_orca' },
        mic_wide: { action: 'dictation' }
      },
      rawKeyAliases: {}
    }
  }
}

test('shows interactive MADE90 keyboard, inspects A1 slot, and focuses via worker', async () => {
  let focusedIndex = -1
  const host = mockHost({
    requests: {
      'micro.getState': () => makeState('Claude 修 bug'),
      'micro.focusSlot': ({ index }: any) => {
        focusedIndex = index
        return makeState('Claude 修 bug（已聚焦）')
      },
      'micro.refresh': () => makeState('Claude 修 bug'),
      'micro.testLed': () => makeState('Claude 修 bug'),
      'micro.simulateKey': () => makeState('Claude 修 bug'),
      'micro.togglePin': () => makeState('Claude 修 bug'),
      'micro.learnRaw': () => makeState('Claude 修 bug'),
      'micro.resetLayout': () => makeState('Claude 修 bug'),
      'micro.openPrivacy': () => ({ ok: true }),
      'micro.checkUpdate': () => ({ ok: true, currentVersion: '0.2.1', latestVersion: '0.2.1', hasUpdate: false }),
      'micro.saveConfig': () => makeState('Claude 修 bug')
    }
  })
  const view = await mount(panel, { host })

  assert.ok(view.find({ text: '已连接' }))
  assert.ok(view.find({ text: /电量 87%/ }))
  assert.ok(view.find({ text: '+' }))
  assert.ok(view.find({ text: 'Enter' }))

  // Press the A1 keycap ('等待') to inspect slot 0 directly on the keyboard tab
  await view.press({ text: '等待' })
  assert.ok(view.find({ text: 'Claude 修 bug' }))

  await view.press({ text: '聚焦 A1' })
  assert.equal(focusedIndex, 0)
  assert.ok(view.find({ text: 'Claude 修 bug（已聚焦）' }))

  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('hides HIVE bind-A1 in codex_micro view and shows disabled hint when ambientSync is off', async () => {
  const host = mockHost({
    requests: {
      'micro.getState': () => {
        const s = makeState('Claude 修 bug')
        s.effectiveLayoutView = 'codex_micro'
        s.config.ambientSync = false
        return s
      }
    }
  })
  const view = await mount(panel, { host })

  await view.select({ label: 'Codex Micro' }, 'settings')
  assert.ok(view.find({ text: '已关闭大灯箱 / 氛围灯联动' }))
  assert.equal(view.findAll({ label: 'MADE90 专属 · HIVE 大灯箱镜像通道' }).length, 0)

  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})
