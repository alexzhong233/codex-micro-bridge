// @author zhongzhaorui
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createConfigCore, DEFAULT_MADE90_MAP } from './config-core.mjs';

export { DEFAULT_MADE90_MAP };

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

const core = createConfigCore({
  configPath: CONFIG_PATH,
  defaultKeyBindings: DEFAULT_KEY_BINDINGS,
  defaultMade90Map: DEFAULT_MADE90_MAP,
});

export const defaultConfig = core.defaultConfig;
export const mergeConfig = core.mergeConfig;
export const loadConfig = core.loadConfig;
export const saveConfig = core.saveConfig;
export const patchConfig = core.patchConfig;
