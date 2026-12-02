import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { BugStore } from '../lib/store.js';
import { DEFAULT_SETTINGS, normalizeSettings } from '../lib/settings.js';
import { cleanupDir, newStore, tempDir } from './helpers.js';

async function withStore(fn) {
  const dir = await tempDir('qa-verify-');
  const store = await newStore(dir);
  try {
    return await fn(store, dir);
  } finally {
    try {
      await store.dispose();
    } catch {
      // best effort
    }
    await cleanupDir(dir);
  }
}

function hoursUntil(iso) {
  return (Date.parse(iso) - Date.now()) / 3600000;
}

test('verification settings are normalized and clamped', () => {
  const normalized = normalizeSettings({
    autoVerify: false,
    staleProgressHours: 9999,
    verifyWarnAt: 0,
    windows: { rerun: 0, check: 500, claim: 'x' },
  });
  assert.equal(normalized.autoVerify, false);
  assert.equal(normalized.staleProgressHours, 720);
  assert.equal(normalized.verifyWarnAt, 1);
  assert.equal(normalized.windows.rerun, 1);
  assert.equal(normalized.windows.check, 168);
  assert.equal(normalized.windows.claim, DEFAULT_SETTINGS.windows.claim);
  assert.equal(normalized.weakAutoClose, true);
  assert.equal(normalized.captureToolFailures, false);
  assert.equal(normalized.qaModeHours, 2);
  assert.equal(normalizeSettings({ qaModeHours: 99 }).qaModeHours, 24);
  assert.equal(normalized.userReportMode, 'model');
  assert.equal(normalizeSettings({ userReportMode: 'candidate' }).userReportMode, 'candidate');
  assert.equal(normalizeSettings({ userReportMode: 'bogus' }).userReportMode, 'model');
});

test('settings survive a reload and partial patches merge', async () => {
  const dir = await tempDir('qa-settings-');
  try {
    const store = await newStore(dir);
    store.updateSettings({ windows: { check: 36 }, verifyWarnAt: 30 });
    await store.flush();
    assert.equal(store.settings().windows.check, 36);
    assert.equal(store.settings().verifyWarnAt, 30);
    assert.equal(store.settings().windows.rerun, DEFAULT_SETTINGS.windows.rerun);
    await store.dispose();
    const reloaded = await new BugStore({ filePath: path.join(dir, 'data.json'), log: () => {} }).load();
    assert.equal(reloaded.settings().windows.check, 36);
    assert.equal(reloaded.settings().verifyWarnAt, 30);
    await reloaded.dispose();
  } finally {
    await cleanupDir(dir);
  }
});

test('evidence levels move a defect to verify with their own window', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '登录接口 500', workspace: 'D:\\demo' });
    store.update(bug.id, { status: 'progress' }, { actor: 'agent' });
    const result = store.markFixedByEvidence(bug.id, { level: 'rerun', note: '重跑通过' });
    const after = store.get(bug.id);
    assert.equal(after.status, 'verify');
    assert.equal(after.evidenceLevel, 'rerun');
    assert.equal(after.awaitingEvidence, false);
    const hours = hoursUntil(result.at);
    assert.ok(hours > 23 && hours <= 24.01);
  });
});

test('weak evidence waits for a human when weakAutoClose is off', async () => {
  await withStore(async store => {
    store.updateSettings({ weakAutoClose: false });
    const bug = store.create({ title: '样式错位', workspace: 'D:\\demo' });
    store.update(bug.id, { status: 'progress' }, { actor: 'agent' });
    store.markFixedByEvidence(bug.id, { level: 'claim', note: '模型说已修复' });
    const after = store.get(bug.id);
    assert.equal(after.status, 'verify');
    assert.equal(after.autoCloseAt, '');
  });
});

test('a blocker enters verify without an auto-close timer', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '启动崩溃', workspace: 'D:\\demo', severity: 'blocker' });
    store.update(bug.id, { status: 'progress' }, { actor: 'agent' });
    store.markFixedByEvidence(bug.id, { level: 'check', note: '编辑后检查通过' });
    const after = store.get(bug.id);
    assert.equal(after.status, 'verify');
    assert.equal(after.autoCloseAt, '');
  });
});

test('stale progress moves to verification with the timeout window', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '检索没反应', workspace: 'D:\\demo' });
    store.update(bug.id, { status: 'progress' }, { actor: 'agent' });
    store.get(bug.id).updatedAt = new Date(Date.now() - 3 * 3600000).toISOString();
    const moved = store.revertStaleProgress();
    const after = store.get(bug.id);
    assert.equal(moved.moved, 1);
    assert.equal(after.status, 'verify');
    assert.equal(after.awaitingEvidence, true);
    assert.equal(after.evidenceLevel, 'timeout');
    assert.ok(after.autoCloseAt);
  });
});

test('revertStaleProgress keeps fresh progress and honors the master switch', async () => {
  await withStore(async store => {
    const old = store.create({ title: '旧缺陷', workspace: 'D:\\demo' });
    store.update(old.id, { status: 'progress' }, { actor: 'agent' });
    store.get(old.id).updatedAt = new Date(Date.now() - 3 * 3600000).toISOString();
    const fresh = store.create({ title: '新缺陷', workspace: 'D:\\demo' });
    store.update(fresh.id, { status: 'progress' }, { actor: 'agent' });

    store.updateSettings({ autoVerify: false });
    assert.equal(store.revertStaleProgress().moved, 0);
    assert.equal(store.get(old.id).status, 'progress');

    store.updateSettings({ autoVerify: true });
    assert.equal(store.revertStaleProgress().moved, 1);
    assert.equal(store.get(old.id).status, 'verify');
    assert.equal(store.get(fresh.id).status, 'progress');
  });
});

test('rerun success schedules its observation window', async () => {
  await withStore(async store => {
    const bug = store.create({
      title: '命令执行失败：x',
      workspace: 'D:\\demo',
      source: 'auto',
      status: 'progress',
    });
    store.get(bug.id).trigger = { tool: 'ops_bash', command: 'npm test', key: 'k1' };
    const verified = store.markVerifiedByRerun({
      workspace: 'D:\\demo',
      trigger: { key: 'k1' },
      tool: 'ops_bash',
      sessionId: 's1',
    });
    assert.equal(verified.id, bug.id);
    assert.equal(store.get(bug.id).status, 'verify');
    assert.equal(store.get(bug.id).evidenceLevel, 'rerun');
    assert.ok(store.get(bug.id).autoCloseAt);
  });
});

test('sweepAutoClose closes a verify defect once its window elapses', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '导出失败', workspace: 'D:\\demo' });
    store.update(bug.id, { status: 'progress' }, { actor: 'agent' });
    store.markFixedByEvidence(bug.id, { level: 'rerun', note: '重跑通过' });
    assert.equal(store.sweepAutoClose({ now: Date.now() + 25 * 3600000 }), 1);
    assert.equal(store.get(bug.id).status, 'closed');
  });
});