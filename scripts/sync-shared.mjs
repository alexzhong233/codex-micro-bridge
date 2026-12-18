#!/usr/bin/env node
// Sync packages/shared/* into the standalone package copies used at runtime.
// @author zhongzhaorui
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const SYNCED_FILES = [
  { source: 'protocol.mjs', dest: 'packages/agy/sidecars/codex_micro/protocol.mjs' },
  { source: 'owner.mjs', dest: 'packages/agy/sidecars/codex_micro/owner.mjs' },
  { source: 'config-core.mjs', dest: 'packages/agy/sidecars/codex_micro/config-core.mjs' },
  { source: 'actions-core.mjs', dest: 'packages/agy/sidecars/codex_micro/actions-core.mjs' },
  { source: 'protocol.mjs', dest: 'packages/orca/src/device-protocol.mjs' },
  { source: 'owner.mjs', dest: 'packages/orca/src/owner.mjs' },
  { source: 'config-core.mjs', dest: 'packages/orca/src/config-core.mjs' },
  { source: 'actions-core.mjs', dest: 'packages/orca/src/actions-core.mjs' },
];

const CHECK = process.argv.includes('--check');

let outOfSync = 0;

for (const { source, dest } of SYNCED_FILES) {
  const srcPath = join(ROOT, 'packages', 'shared', source);
  const dstPath = join(ROOT, dest);
  const expected = readFileSync(srcPath);

  if (CHECK) {
    const actual = existsSync(dstPath) ? readFileSync(dstPath) : null;
    if (!actual || !actual.equals(expected)) {
      console.error(`out of sync: ${relative(ROOT, dstPath)} <- packages/shared/${source}`);
      outOfSync += 1;
    }
    continue;
  }

  if (existsSync(dstPath) && readFileSync(dstPath).equals(expected)) continue;

  mkdirSync(dirname(dstPath), { recursive: true });
  const tmp = `${dstPath}.${process.pid}.tmp`;
  writeFileSync(tmp, expected);
  renameSync(tmp, dstPath);
  console.log(`synced ${relative(ROOT, dstPath)} <- packages/shared/${source}`);
}

if (CHECK) {
  if (outOfSync > 0) {
    console.error(`sync-shared: ${outOfSync} file(s) out of sync. Run: node scripts/sync-shared.mjs`);
    process.exit(1);
  }
  console.log(`sync-shared: ${SYNCED_FILES.length} file(s) in sync.`);
}
