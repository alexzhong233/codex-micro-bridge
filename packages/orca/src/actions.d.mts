export function parseShortcutString(spec: string, platform?: string): any
export class ActionExecutor {
  constructor(sendBridgeCommand: (obj: any) => boolean, handlers: Record<string, any>)
  executeBinding(binding: any, ctx: any): any
  executeDialRotate(delta: number, config: any, ctx: any): any
  sendShortcut(spec: string): boolean
}
