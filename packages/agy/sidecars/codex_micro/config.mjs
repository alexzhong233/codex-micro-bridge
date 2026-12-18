import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export const DATA_DIR = join(homedir(), '.gemini', 'config', 'plugin_data', 'codex-micro-agy');
export const CONFIG_PATH = join(DATA_DIR, 'config.json');
export const HOOK_STATE_PATH = join(DATA_DIR, 'hook-state.json');
export const RUNTIME_PATH = join(DATA_DIR, 'runtime.json');
export const NODE_PATH_FILE = join(DATA_DIR, 'node-path');

export const ACTION_CATALOG = [
  { id: 'focus_agy', label: '唤起 Antigravity', short: 'AGY' },
  { id: 'focus_orca', label: '唤起 Orca（交接键盘）', short: 'Orca' },
  { id: 'switch_host', label: '切换 AGY ↔ Orca（交接键盘）', short: '切IDE' },
  { id: 'focus_codex', label: '唤起 ChatGPT / Codex（让出键盘）', short: 'Codex' },
  { id: 'new_conversation', label: '新建对话 (Cmd+N)', short: '新建' },
  { id: 'toggle_panel', label: '切换侧栏 (Cmd+L)', short: '侧栏' },
  { id: 'approve', label: '确认 / 发送 (Enter)', short: '确认' },
  { id: 'reject_or_stop', label: '取消 / 中断 (Esc)', short: '中断' },
  { id: 'dictation', label: '语音听写 (Fn×2 / F5)', short: '听写' },
  { id: 'slash_plan', label: 'AGY · /plan（规划模式）', short: '/plan' },
  { id: 'slash_boost', label: 'AGY · /boost（深度思考强化）', short: '/boost' },
  { id: 'slash_grill_me', label: 'AGY · /grill-me（交互拷问方案）', short: '/grill' },
  { id: 'slash_teamwork', label: 'AGY · /teamwork（多智能体协作）', short: '/team' },
  { id: 'slash_swarm', label: 'AGY · /swarm（蜂群协同模式）', short: '/swarm' },
  { id: 'slash_goal', label: 'AGY · /goal（持续目标推进）', short: '/goal' },
  { id: 'slash_learn', label: 'AGY · /learn（沉淀经验规则）', short: '/learn' },
  { id: 'slash_browser', label: 'AGY · /browser（浏览器任务）', short: '/web' },
  { id: 'slash_schedule', label: 'AGY · /schedule（定时/循环任务）', short: '/cron' },
  { id: 'slash_compact', label: 'AGY · /compact（压缩上下文）', short: '/cmp' },
  { id: 'slot_prev', label: '上一智能体槽位', short: '上槽' },
  { id: 'slot_next', label: '下一智能体槽位', short: '下槽' },
  { id: 'scroll_up', label: '向上滚动', short: '上滚' },
  { id: 'scroll_down', label: '向下滚动', short: '下滚' },
  { id: 'custom_text', label: '自定义文本/指令', short: '文本' },
  { id: 'custom_shortcut', label: '自定义快捷键', short: '热键' },
  { id: 'none', label: '未绑定', short: '空' },
];

export const DEFAULT_KEY_BINDINGS = {
  top_left: { action: 'slash_plan', text: '/plan', submit: true },
  agent_0: { action: 'agent_slot', slot: 0 },
  agent_1: { action: 'agent_slot', slot: 1 },
  agent_2: { action: 'agent_slot', slot: 2 },
  agent_3: { action: 'agent_slot', slot: 3 },
  agent_4: { action: 'agent_slot', slot: 4 },
  agent_5: { action: 'agent_slot', slot: 5 },
  dial_press: { action: 'approve' },
  cmd_1: { action: 'slash_boost', text: '/boost', submit: true },
  cmd_2: { action: 'approve' },
  cmd_3: { action: 'reject_or_stop' },
  cmd_4: { action: 'new_conversation' },
  mic_wide: { action: 'dictation' },
  mic_left: { action: 'dictation' },
  mic_right: { action: 'slash_compact', text: '/compact', submit: true },
  cmd_agy: { action: 'focus_agy' },
  stick_up: { action: 'slot_prev' },
  stick_down: { action: 'slot_next' },
  stick_left: { action: 'scroll_up' },
  stick_right: { action: 'scroll_down' },
};

// Default MADE90 numpad physical slot -> Codex Micro logical key mapping
// matching MelGeek Hive factory Codex Mode layout.
export const DEFAULT_MADE90_MAP = {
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
  num_dot: 'cmd_1',
};

export function defaultConfig() {
  return {
    version: 1,
    made90MapVersion: 2,
    layoutView: 'auto', // auto | made90 | codex_micro
    brightness: 100,
    ledSaturation: 'high', // high | soft
    autoDimMinutes: 3,
    dimOnScreenLock: true,
    agentKeyMode: 'recent', // recent | active_first | manual
    pinnedSlots: [null, null, null, null, null, null],
    dialMode: 'input_nav', // input_nav | scroll | slot_switch
    slashSubmitMode: 'enter', // enter | space
    splitMicKey: false,
    singlePressFocus: false,
    slotSwitchAuxMode: 'keep', // keep | auto_close | focus_only
    ambientSync: true,
    ambientSyncMode: 'smart_all', // smart_all | focused | slot_0..slot_5
    mirrorAmbientToA1: true,
    keyBindings: structuredClone(DEFAULT_KEY_BINDINGS),
    made90PhysicalMap: structuredClone(DEFAULT_MADE90_MAP),
    rawKeyAliases: {},
  };
}

export function mergeConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;

  if (['auto', 'made90', 'codex_micro'].includes(raw.layoutView)) base.layoutView = raw.layoutView;
  if (Number.isFinite(Number(raw.brightness))) {
    base.brightness = Math.max(0, Math.min(100, Math.round(Number(raw.brightness))));
  }
  if (['high', 'soft'].includes(raw.ledSaturation)) base.ledSaturation = raw.ledSaturation;
  if ([0, 1, 3, 5, 10].includes(Number(raw.autoDimMinutes))) {
    base.autoDimMinutes = Number(raw.autoDimMinutes);
  }
  if (typeof raw.dimOnScreenLock === 'boolean') base.dimOnScreenLock = raw.dimOnScreenLock;
  if (['recent', 'active_first', 'manual'].includes(raw.agentKeyMode)) base.agentKeyMode = raw.agentKeyMode;
  if (Array.isArray(raw.pinnedSlots)) {
    base.pinnedSlots = Array.from({ length: 6 }, (_, i) => {
      const v = raw.pinnedSlots[i];
      return typeof v === 'string' && v.trim() ? v.trim() : null;
    });
  }
  if (['input_nav', 'scroll', 'slot_switch'].includes(raw.dialMode)) base.dialMode = raw.dialMode;
  if (['enter', 'space'].includes(raw.slashSubmitMode)) base.slashSubmitMode = raw.slashSubmitMode;
  if (typeof raw.splitMicKey === 'boolean') base.splitMicKey = raw.splitMicKey;
  if (typeof raw.singlePressFocus === 'boolean') base.singlePressFocus = raw.singlePressFocus;
  if (['keep', 'auto_close', 'focus_only'].includes(raw.slotSwitchAuxMode)) {
    base.slotSwitchAuxMode = raw.slotSwitchAuxMode;
  }
  if (typeof raw.ambientSync === 'boolean') base.ambientSync = raw.ambientSync;
  if (['smart_all', 'focused', 'slot_0', 'slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5'].includes(raw.ambientSyncMode)) {
    base.ambientSyncMode = raw.ambientSyncMode;
  }
  if (typeof raw.mirrorAmbientToA1 === 'boolean') base.mirrorAmbientToA1 = raw.mirrorAmbientToA1;

  if (raw.keyBindings && typeof raw.keyBindings === 'object') {
    for (const [k, v] of Object.entries(raw.keyBindings)) {
      if (v && typeof v === 'object' && typeof v.action === 'string') {
        base.keyBindings[k] = { ...base.keyBindings[k], ...v };
      }
    }
  }
  if (Number(raw.made90MapVersion || 1) >= 2 && raw.made90PhysicalMap && typeof raw.made90PhysicalMap === 'object') {
    for (const [k, v] of Object.entries(raw.made90PhysicalMap)) {
      if (typeof v === 'string' && v) base.made90PhysicalMap[k] = v;
    }
  }
  base.made90MapVersion = 2;
  if (raw.rawKeyAliases && typeof raw.rawKeyAliases === 'object') {
    for (const [k, v] of Object.entries(raw.rawKeyAliases)) {
      if (typeof v === 'string' && v) base.rawKeyAliases[k] = v;
    }
  }
  return base;
}

export function loadConfig(configPath = CONFIG_PATH) {
  try {
    return mergeConfig(JSON.parse(readFileSync(configPath, 'utf8')));
  } catch {
    return defaultConfig();
  }
}

export function saveConfig(cfg, configPath = CONFIG_PATH) {
  const dir = join(configPath, '..');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const normalized = mergeConfig(cfg);
  const tmp = `${configPath}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(normalized, null, 2), { mode: 0o600 });
  renameSync(tmp, configPath);
  return normalized;
}

export function patchConfig(patch, opts = {}) {
  const configPath = opts.configPath || CONFIG_PATH;
  const replaceMaps = Boolean(opts.replaceMaps);
  const current = loadConfig(configPath);
  if (!patch || typeof patch !== 'object') {
    return saveConfig(current, configPath);
  }
  const next = {
    ...current,
    keyBindings: structuredClone(current.keyBindings || {}),
    made90PhysicalMap: structuredClone(current.made90PhysicalMap || {}),
    rawKeyAliases: structuredClone(current.rawKeyAliases || {}),
  };
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'keyBindings' || k === 'made90PhysicalMap' || k === 'rawKeyAliases') continue;
    if (v !== undefined) next[k] = v;
  }
  if (patch.keyBindings && typeof patch.keyBindings === 'object') {
    if (replaceMaps) {
      next.keyBindings = structuredClone(patch.keyBindings);
    } else {
      for (const [k, v] of Object.entries(patch.keyBindings)) {
        if (v && typeof v === 'object') {
          next.keyBindings[k] = { ...(next.keyBindings[k] || {}), ...v };
        }
      }
    }
  }
  if (patch.made90PhysicalMap && typeof patch.made90PhysicalMap === 'object') {
    if (replaceMaps) {
      next.made90PhysicalMap = structuredClone(patch.made90PhysicalMap);
    } else {
      for (const [k, v] of Object.entries(patch.made90PhysicalMap)) {
        if (typeof v === 'string' && v) next.made90PhysicalMap[k] = v;
      }
    }
  }
  if (patch.rawKeyAliases && typeof patch.rawKeyAliases === 'object') {
    if (replaceMaps) {
      next.rawKeyAliases = structuredClone(patch.rawKeyAliases);
    } else {
      for (const [k, v] of Object.entries(patch.rawKeyAliases)) {
        if (typeof v === 'string' && v) next.rawKeyAliases[k] = v;
      }
    }
  }
  return saveConfig(next, configPath);
}
