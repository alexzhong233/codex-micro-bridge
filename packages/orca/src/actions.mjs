// Executes mapped Orca actions via the worker's host handlers and the native
// HID/CGEvent bridge. Adapted from codex-micro-agy's actions.mjs: Antigravity
// activation becomes Orca, and semantics that need Orca host APIs (send text
// to a terminal agent, focus a workspace) are delegated to handlers.
// @author zhongzhaorui
import { ActionExecutor as CoreActionExecutor, parseShortcutString } from './actions-core.mjs';

export { parseShortcutString };

const ORCA_SLASH_ACTION_COMMANDS = {
  slash_plan: '/plan',
  slash_compact: '/compact',
  slash_review: '/review',
  slash_clear: '/clear',
  slash_boost: '/boost',
  slash_grill_me: '/grill-me',
  slash_teamwork: '/teamwork',
  slash_swarm: '/swarm',
  slash_goal: '/goal',
  slash_learn: '/learn',
  slash_browser: '/browser',
  slash_schedule: '/schedule',
};

export class ActionExecutor extends CoreActionExecutor {
  constructor(sendBridgeCommand, handlers) {
    const host = handlers || {};
    super(sendBridgeCommand, {
      slashCommands: ORCA_SLASH_ACTION_COMMANDS,
      onSlotFocusChange: (slot, meta) => host.onSlotFocusChange?.(slot, meta),
      focusPrimary: () => host.focusApp?.(),
      focusSlotByIndex: (slot) => host.focusSlotByIndex?.(slot),
      sendFocusedText: (text, submit) => host.sendTextToFocused?.(text, submit),
      newConversation: () => host.newConversation?.(),
      togglePanel: () => host.togglePanel?.(),
      approve: () => host.approve?.(),
      rejectOrStop: () => host.rejectOrStop?.(),
      focusOrca: () => host.focusApp?.(),
      focusAgy: () => (host.focusAgy ? host.focusAgy() : sendBridgeCommand({ cmd: 'activate_app', name: 'Antigravity' })),
      switchHost: () => (host.switchHost ? host.switchHost() : sendBridgeCommand({ cmd: 'activate_app', name: 'Antigravity' })),
      focusCodex: () => (host.focusCodex ? host.focusCodex() : sendBridgeCommand({ cmd: 'activate_app', name: 'ChatGPT' })),
    });
    this.handlers = host;
  }

  focusApp() {
    this.driver.focusPrimary?.();
  }
}
