// Minimal Node declarations for `tsc` (Orca's generated tsconfig only pulls
// in the orca/* type packages). The worker runs in a real Node process, so
// node: builtins resolve at runtime exactly as written.
declare const process: { env: Record<string, string | undefined> }
type Buffer = any

declare module 'node:child_process' {
  export const spawn: any
  export const execFile: any
}
declare module 'node:fs' {
  export const existsSync: (path: string) => boolean
}
declare module 'node:os' {
  export const homedir: () => string
}
declare module 'node:path' {
  export const dirname: (p: string) => string
  export const join: (...parts: string[]) => string
}
declare module 'node:url' {
  export const fileURLToPath: (url: any) => string
}
