// Executes mapped Antigravity & macOS actions via native HID/CGEvent bridge.
// @author zhongzhaorui
import { ActionExecutor as CoreActionExecutor, parseShortcutString } from './actions-core.mjs';

export { parseShortcutString };

const AGY_SLASH_ACTION_COMMANDS = {
  slash_plan: '/plan',
  slash_boost: '/boost',
  slash_grill_me: '/grill-me',
  slash_teamwork: '/teamwork',
  slash_swarm: '/swarm',
  slash_goal: '/goal',
  slash_learn: '/learn',
  slash_browser: '/browser',
  slash_schedule: '/schedule',
  slash_compact: '/compact',
};

export class ActionExecutor extends CoreActionExecutor {
  constructor(sendBridgeCommand, onSlotFocusChange, hostHandlers = {}) {
    const hosts = hostHandlers || {};
    const activateAntigravity = () => sendBridgeCommand({ cmd: 'activate_app', name: 'Antigravity' });
    super(sendBridgeCommand, {
      slashCommands: AGY_SLASH_ACTION_COMMANDS,
      onSlotFocusChange,
      focusPrimary: activateAntigravity,
      focusSlotByIndex: activateAntigravity,
      sendFocusedText: (text, submit) => {
        activateAntigravity();
        setTimeout(() => sendBridgeCommand({ cmd: 'paste_text', text, submit }), 70);
      },
      focusOrca: hosts.focusOrca
        ? () => hosts.focusOrca()
        : () => sendBridgeCommand({ cmd: 'activate_app', name: 'Orca' }),
      focusAgy: activateAntigravity,
      switchHost: hosts.switchHost
        ? () => hosts.switchHost()
        : () => sendBridgeCommand({ cmd: 'activate_app', name: 'Orca' }),
      focusCodex: hosts.focusCodex
        ? () => hosts.focusCodex()
        : () => sendBridgeCommand({ cmd: 'activate_app', name: 'ChatGPT' }),
    });
    this.onSlotFocusChange = onSlotFocusChange;
    this.hostHandlers = hosts;
  }

  activateAntigravity() {
    this.driver.focusPrimary?.();
  }
}
