export const ACTION_CATALOG: { id: string; label: string; short: string }[]
export const DEFAULT_KEY_BINDINGS: Record<string, any>
export const DEFAULT_MADE90_MAP: Record<string, string>
export const DATA_DIR: string
export const CONFIG_PATH: string
export function defaultConfig(): any
export function loadConfig(configPath?: string): any
export function mergeConfig(raw: any): any
export function saveConfig(cfg: any, configPath?: string): any
export function patchConfig(patch: any, opts?: { replaceMaps?: boolean; configPath?: string }): any
