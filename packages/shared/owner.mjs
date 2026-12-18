// Shared source of truth: packages/shared/owner.mjs. Synced to
// packages/agy/sidecars/codex_micro/owner.mjs and packages/orca/src/owner.mjs.
// Sticky Owner coordinator for 3-way coexistence across codex-micro-agy, codex-micro-orca, and ChatGPT/Codex.
// @author zhongzhaorui
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  renameSync,
  unwatchFile,
  watch,
  watchFile,
  writeFileSync,
} from 'node:fs';

export const DEFAULT_OWNER_PATH = join(
  homedir(),
  '.config',
  'codex-micro',
  'owner.json'
);

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function emptyOwnerState() {
  return {
    version: 1,
    owner: null,
    reason: '',
    updatedAt: 0,
    peers: {},
  };
}

function validOwner(v) {
  return v === 'agy' || v === 'orca' || v === 'codex' ? v : null;
}

function readOwnerFile(ownerPath) {
  try {
    const raw = JSON.parse(readFileSync(ownerPath, 'utf8'));
    if (!raw || typeof raw !== 'object') return emptyOwnerState();
    return {
      version: 1,
      owner: validOwner(raw.owner),
      reason: typeof raw.reason === 'string' ? raw.reason : '',
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0,
      peers: raw.peers && typeof raw.peers === 'object' ? { ...raw.peers } : {},
    };
  } catch {
    return emptyOwnerState();
  }
}

function writeOwnerFileAtomic(ownerPath, state) {
  mkdirSync(dirname(ownerPath), { recursive: true, mode: 0o700 });
  const tmp = `${ownerPath}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  renameSync(tmp, ownerPath);
}

export function createOwnerCoordinator({
  selfId,
  enabled = true,
  ownerPath = DEFAULT_OWNER_PATH,
  onOwnershipChange,
}) {
  if (selfId !== 'agy' && selfId !== 'orca') {
    throw new Error(`Invalid owner coordinator selfId: ${selfId}`);
  }
  const otherId = selfId === 'agy' ? 'orca' : 'agy';

  let cachedOwner = selfId;
  let cachedPeerPid = null;
  let cachedCodexPid = null;
  let lastReportedOwn = null;
  let registered = false;
  let watching = false;
  let dirWatcher = null;
  let pollingFallback = false;

  function notifyIfChanged(nextOwn) {
    if (lastReportedOwn === null) {
      lastReportedOwn = nextOwn;
      return;
    }
    if (lastReportedOwn === nextOwn) return;
    lastReportedOwn = nextOwn;
    try {
      onOwnershipChange?.(nextOwn);
    } catch {}
  }

  function updateOwnerFile(mutator) {
    const state = readOwnerFile(ownerPath);
    const changed = mutator(state);
    if (changed !== false) {
      writeOwnerFileAtomic(ownerPath, state);
    }
    return state;
  }

  function applyState(state) {
    cachedPeerPid = Number.isInteger(state?.peers?.[otherId]?.pid)
      ? state.peers[otherId].pid
      : null;
    cachedCodexPid = Number.isInteger(state?.peers?.codex?.pid)
      ? state.peers.codex.pid
      : null;
    if (!enabled) {
      cachedOwner = selfId;
      return true;
    }
    if (state.owner === 'codex' && isPidAlive(cachedCodexPid)) {
      cachedOwner = 'codex';
      return false;
    }
    if (state.owner === otherId && isPidAlive(cachedPeerPid)) {
      cachedOwner = otherId;
      return false;
    }
    cachedOwner = selfId;
    return true;
  }

  function startPollingFallback() {
    if (!watching || pollingFallback) return;
    pollingFallback = true;
    try {
      watchFile(ownerPath, { interval: 1000, persistent: false }, () => {
        if (watching) syncFromDisk();
      });
    } catch {}
  }

  function startWatching() {
    if (watching) return;
    watching = true;
    const targetDir = dirname(ownerPath);
    const targetName = basename(ownerPath);
    try {
      const watcher = watch(targetDir, { persistent: false }, (_eventType, filename) => {
        if (!watching) return;
        const name = filename == null ? '' : String(filename);
        if (!name || name === targetName) syncFromDisk();
      });
      dirWatcher = watcher;
      watcher.on('error', () => {
        if (dirWatcher !== watcher) return;
        try {
          watcher.close();
        } catch {}
        dirWatcher = null;
        startPollingFallback();
      });
    } catch {
      startPollingFallback();
    }
  }

  function stopWatching() {
    if (!watching) return;
    watching = false;
    if (dirWatcher) {
      try {
        dirWatcher.close();
      } catch {}
      dirWatcher = null;
    }
    if (pollingFallback) {
      pollingFallback = false;
      try {
        unwatchFile(ownerPath);
      } catch {}
    }
  }

  function syncFromDisk() {
    if (!enabled) return true;
    let state = readOwnerFile(ownerPath);
    const peerPid = Number.isInteger(state?.peers?.[otherId]?.pid)
      ? state.peers[otherId].pid
      : null;
    const codexPid = Number.isInteger(state?.peers?.codex?.pid)
      ? state.peers.codex.pid
      : null;
    const ownerDead =
      (state.owner === otherId && !isPidAlive(peerPid)) ||
      (state.owner === 'codex' && !isPidAlive(codexPid));

    if (registered && ownerDead) {
      state = updateOwnerFile((s) => {
        const curPeerPid = Number.isInteger(s?.peers?.[otherId]?.pid) ? s.peers[otherId].pid : null;
        const curCodexPid = Number.isInteger(s?.peers?.codex?.pid) ? s.peers.codex.pid : null;
        if (!isPidAlive(curPeerPid)) delete s.peers[otherId];
        if (!isPidAlive(curCodexPid)) delete s.peers.codex;
        if (
          (s.owner === otherId && !isPidAlive(curPeerPid)) ||
          (s.owner === 'codex' && !isPidAlive(curCodexPid))
        ) {
          const prevOwner = s.owner;
          s.owner = selfId;
          s.reason = prevOwner === 'codex' ? 'codex_exit' : 'fallback';
          s.updatedAt = Date.now();
          return true;
        }
        return false;
      });
    }
    const own = applyState(state);
    notifyIfChanged(own);
    return own;
  }

  function register() {
    registered = true;
    if (!enabled) {
      cachedOwner = selfId;
      cachedPeerPid = null;
      cachedCodexPid = null;
      lastReportedOwn = true;
      return getStatus();
    }
    const state = updateOwnerFile((s) => {
      s.peers = s.peers && typeof s.peers === 'object' ? { ...s.peers } : {};
      s.peers[selfId] = { pid: process.pid, startedAt: Date.now() };
      const peerPid = Number.isInteger(s.peers?.[otherId]?.pid) ? s.peers[otherId].pid : null;
      const codexPid = Number.isInteger(s.peers?.codex?.pid) ? s.peers.codex.pid : null;
      if (!isPidAlive(peerPid)) delete s.peers[otherId];
      if (!isPidAlive(codexPid)) delete s.peers.codex;
      if (
        !s.owner ||
        (s.owner === otherId && !isPidAlive(peerPid)) ||
        (s.owner === 'codex' && !isPidAlive(codexPid))
      ) {
        s.owner = selfId;
        s.reason = 'register';
        s.updatedAt = Date.now();
      }
      return true;
    });
    const own = applyState(state);
    lastReportedOwn = own;
    startWatching();
    return getStatus();
  }

  function unregister() {
    registered = false;
    stopWatching();
    if (!enabled) return;
    try {
      updateOwnerFile((s) => {
        let dirty = false;
        if (s.peers?.[selfId]?.pid === process.pid) {
          delete s.peers[selfId];
          dirty = true;
        }
        const peerPid = Number.isInteger(s.peers?.[otherId]?.pid) ? s.peers[otherId].pid : null;
        if (s.owner === selfId && isPidAlive(peerPid)) {
          s.owner = otherId;
          s.reason = 'unregister';
          s.updatedAt = Date.now();
          dirty = true;
        }
        return dirty;
      });
    } catch {}
  }

  function handleFrontmostHost(host, opts = {}) {
    if (Number.isInteger(opts?.codexPid)) {
      cachedCodexPid = opts.codexPid > 0 ? opts.codexPid : null;
    }
    if (!enabled) return true;
    if (host !== 'agy' && host !== 'orca' && host !== 'codex') {
      return isOwner();
    }

    if (host === 'codex') {
      const disk = readOwnerFile(ownerPath);
      const diskCodexPid = Number.isInteger(disk?.peers?.codex?.pid) ? disk.peers.codex.pid : null;
      const pid = (Number.isInteger(opts?.codexPid) && opts.codexPid > 0)
        ? opts.codexPid
        : (isPidAlive(cachedCodexPid) ? cachedCodexPid : diskCodexPid);
      if (!isPidAlive(pid)) {
        return isOwner();
      }
      const nextState = (disk.owner === 'codex' && disk.peers?.codex?.pid === pid)
        ? disk
        : updateOwnerFile((s) => {
            s.peers = s.peers && typeof s.peers === 'object' ? { ...s.peers } : {};
            s.peers.codex = { pid, startedAt: s.peers.codex?.startedAt || Date.now() };
            s.owner = 'codex';
            s.reason = 'frontmost';
            s.updatedAt = Date.now();
            return true;
          });
      const own = applyState(nextState);
      notifyIfChanged(own);
      return own;
    }

    if (host === selfId) {
      const state = updateOwnerFile((s) => {
        s.peers = s.peers && typeof s.peers === 'object' ? { ...s.peers } : {};
        s.peers[selfId] = { pid: process.pid, startedAt: s.peers[selfId]?.startedAt || Date.now() };
        let dirty = false;
        if (Number.isInteger(opts?.codexPid)) {
          if (opts.codexPid > 0 && s.peers.codex?.pid !== opts.codexPid) {
            s.peers.codex = { pid: opts.codexPid, startedAt: s.peers.codex?.startedAt || Date.now() };
            dirty = true;
          } else if (opts.codexPid === 0 && s.peers.codex) {
            delete s.peers.codex;
            dirty = true;
          }
        }
        if (s.owner !== selfId) {
          s.owner = selfId;
          s.reason = 'frontmost';
          s.updatedAt = Date.now();
          dirty = true;
        }
        return dirty;
      });
      const own = applyState(state);
      notifyIfChanged(own);
      return own;
    }

    const state = readOwnerFile(ownerPath);
    const peerPid = Number.isInteger(state?.peers?.[otherId]?.pid) ? state.peers[otherId].pid : null;
    if (!isPidAlive(peerPid)) {
      cachedPeerPid = null;
      cachedOwner = selfId;
      notifyIfChanged(true);
      return true;
    }
    const nextState = state.owner === otherId
      ? state
      : updateOwnerFile((s) => {
          const p = Number.isInteger(s?.peers?.[otherId]?.pid) ? s.peers[otherId].pid : null;
          if (!isPidAlive(p) || s.owner === otherId) return false;
          s.owner = otherId;
          s.reason = 'frontmost';
          s.updatedAt = Date.now();
          return true;
        });
    const own = applyState(nextState);
    notifyIfChanged(own);
    return own;
  }

  function handleExternalTerminated(host) {
    if (host !== 'codex') return isOwner();
    cachedCodexPid = null;
    if (!enabled) return true;
    const state = updateOwnerFile((s) => {
      let dirty = false;
      if (s.peers?.codex) {
        delete s.peers.codex;
        dirty = true;
      }
      if (s.owner === 'codex') {
        s.owner = selfId;
        s.reason = 'codex_exit';
        s.updatedAt = Date.now();
        dirty = true;
      }
      return dirty;
    });
    const own = applyState(state);
    notifyIfChanged(own);
    return own;
  }

  function handoverTo(targetHost, reason = 'switch_host', opts = {}) {
    if (!enabled) return true;
    if (targetHost !== 'agy' && targetHost !== 'orca' && targetHost !== 'codex') {
      return isOwner();
    }
    if (targetHost === 'codex') {
      const disk = readOwnerFile(ownerPath);
      const diskCodexPid = Number.isInteger(disk?.peers?.codex?.pid) ? disk.peers.codex.pid : null;
      const pid = (Number.isInteger(opts?.codexPid) && opts.codexPid > 0)
        ? opts.codexPid
        : (isPidAlive(cachedCodexPid) ? cachedCodexPid : diskCodexPid);
      if (!isPidAlive(pid)) {
        return isOwner();
      }
      const nextState = updateOwnerFile((s) => {
        s.peers = s.peers && typeof s.peers === 'object' ? { ...s.peers } : {};
        s.peers.codex = { pid, startedAt: s.peers.codex?.startedAt || Date.now() };
        s.owner = 'codex';
        s.reason = reason;
        s.updatedAt = Date.now();
        return true;
      });
      const own = applyState(nextState);
      notifyIfChanged(own);
      return own;
    }
    if (targetHost === selfId) {
      const state = updateOwnerFile((s) => {
        s.peers = s.peers && typeof s.peers === 'object' ? { ...s.peers } : {};
        s.peers[selfId] = { pid: process.pid, startedAt: s.peers[selfId]?.startedAt || Date.now() };
        s.owner = selfId;
        s.reason = reason;
        s.updatedAt = Date.now();
        return true;
      });
      const own = applyState(state);
      notifyIfChanged(own);
      return own;
    }

    const state = readOwnerFile(ownerPath);
    const peerPid = Number.isInteger(state?.peers?.[otherId]?.pid) ? state.peers[otherId].pid : null;
    if (!isPidAlive(peerPid)) {
      return isOwner();
    }
    const nextState = updateOwnerFile((s) => {
      const p = Number.isInteger(s?.peers?.[otherId]?.pid) ? s.peers[otherId].pid : null;
      if (!isPidAlive(p)) return false;
      s.owner = otherId;
      s.reason = reason;
      s.updatedAt = Date.now();
      return true;
    });
    const own = applyState(nextState);
    notifyIfChanged(own);
    return own;
  }

  function isOwner() {
    if (!enabled) return true;
    if (cachedOwner === selfId) return true;
    if (cachedOwner === 'codex' && isPidAlive(cachedCodexPid)) return false;
    if (cachedOwner === otherId && isPidAlive(cachedPeerPid)) return false;
    return syncFromDisk();
  }

  function getStatus() {
    const own = isOwner();
    return {
      hardwareOwner: own ? selfId : cachedOwner,
      isHardwareOwner: own,
      peerOnline: enabled ? isPidAlive(cachedPeerPid) : false,
      codexOnline: enabled ? isPidAlive(cachedCodexPid) : false,
    };
  }

  return {
    register,
    unregister,
    handleFrontmostHost,
    handleExternalTerminated,
    handoverTo,
    isOwner,
    getStatus,
    syncFromDisk,
  };
}
