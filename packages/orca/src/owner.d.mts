// @author zhongzhaorui
export const DEFAULT_OWNER_PATH: string
export function isPidAlive(pid: number): boolean
export interface OwnerStatus {
  hardwareOwner: 'agy' | 'orca' | 'codex'
  isHardwareOwner: boolean
  peerOnline: boolean
  codexOnline: boolean
}
export interface OwnerCoordinator {
  register(): OwnerStatus
  unregister(): void
  handleFrontmostHost(host: string, opts?: { codexPid?: number }): boolean
  handleExternalTerminated(host: string): boolean
  handoverTo(targetHost: string, reason?: string, opts?: { codexPid?: number }): boolean
  isOwner(): boolean
  getStatus(): OwnerStatus
  syncFromDisk(): boolean
}
export function createOwnerCoordinator(opts: {
  selfId: 'agy' | 'orca'
  enabled?: boolean
  ownerPath?: string
  onOwnershipChange?: (isOwner: boolean) => void
}): OwnerCoordinator
