import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSettings } from '../lib/settings.js';
import { cleanupDir, newStore, tempDir } from './helpers.js';

async function withStore(fn) {
  const dir = await tempDir('qa-archive-');
  const store = await newStore(dir);
  try {
    return await fn(store);
  } finally {
    try {
      await store.dispose();
    } catch {
      // best effort
    }
    await cleanupDir(dir);
  }
}

const DAY = 86400000;

test('archive hides a defect from the board list and unarchive restores it', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '已修复缺陷', workspace: 'D:\\demo', status: 'closed' });
    const result = store.archiveMany([bug.id]);
    assert.deepEqual(result.archived, [bug.id]);
    assert.notEqual(store.get(bug.id).archivedAt, '');
    assert.equal(store.list().some(item => item.id === bug.id), false);
    assert.equal(store.list({ includeArchived: true }).some(item => item.id === bug.id), true);

    const restored = store.unarchiveMany([bug.id]);
    assert.deepEqual(restored.restored, [bug.id]);
    assert.equal(store.get(bug.id).archivedAt, '');
    assert.equal(store.list().some(item => item.id === bug.id), true);
  });
});

test('autoArchive only takes quiet terminal defects', async () => {
  await withStore(async store => {
    const oldClosed = store.create({ title: '旧关闭', workspace: 'D:\\demo', status: 'closed' });
    store.get(oldClosed.id).updatedAt = new Date(Date.now() - 40 * DAY).toISOString();
    const oldIgnored = store.create({ title: '旧忽略', workspace: 'D:\\demo', status: 'ignored' });
    store.get(oldIgnored.id).updatedAt = new Date(Date.now() - 40 * DAY).toISOString();
    const oldOpen = store.create({ title: '旧待修', workspace: 'D:\\demo', status: 'open' });
    store.get(oldOpen.id).updatedAt = new Date(Date.now() - 40 * DAY).toISOString();
    const fresh = store.create({ title: '新关闭', workspace: 'D:\\demo', status: 'closed' });

    const result = store.autoArchive();
    assert.deepEqual(result.archived.sort(), [oldClosed.id, oldIgnored.id].sort());
    assert.equal(store.get(oldOpen.id).archivedAt, '');
    assert.equal(store.get(fresh.id).archivedAt, '');
  });
});

test('autoArchive can be switched off', async () => {
  await withStore(async store => {
    store.updateSettings({ autoArchive: false });
    const bug = store.create({ title: '旧关闭', workspace: 'D:\\demo', status: 'closed' });
    store.get(bug.id).updatedAt = new Date(Date.now() - 40 * DAY).toISOString();
    assert.deepEqual(store.autoArchive().archived, []);
    assert.equal(store.get(bug.id).archivedAt, '');
  });
});

test('stats and cleanup ignore archived defects', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '已忽略', workspace: 'D:\\demo', status: 'ignored' });
    store.get(bug.id).updatedAt = new Date(Date.now() - 40 * DAY).toISOString();
    store.archiveMany([bug.id]);
    const stats = store.stats();
    assert.equal(stats.total, 0);
    assert.equal(stats.archived, 1);
    assert.deepEqual(store.cleanupTargets({ scope: 'ignored', days: 0 }), []);
  });
});

test('a new user report does not merge into an archived defect', async () => {
  await withStore(async store => {
    const bug = store.create({ title: '登录接口 500', workspace: 'D:\\demo', status: 'closed' });
    store.archiveMany([bug.id]);
    const report = store.recordUserReport({
      workspace: 'D:\\demo',
      workspaceName: 'demo',
      sessionId: 's1',
      sessionTitle: 't',
      draft: { title: '登录接口 500', severity: 'critical' },
      evidence: { kind: 'user-report' },
    });
    assert.equal(report.created, true);
    assert.notEqual(report.bug.id, bug.id);
  });
});

test('archiving a merged master also archives its duplicates', async () => {
  await withStore(async store => {
    const master = store.create({ title: '主缺陷', workspace: 'D:\\demo', status: 'closed' });
    const dup = store.create({ title: '重复缺陷', workspace: 'D:\\demo', status: 'open' });
    store.mergeBugs(master.id, [dup.id]);
    const result = store.archiveMany([master.id]);
    assert.deepEqual(result.archived.sort(), [master.id, dup.id].sort());
    assert.equal(store.list().some(item => item.id === dup.id), false);
  });
});

test('a tool failure after archiving creates a new record', async () => {
  await withStore(async store => {
    const draft = {
      title: '测试失败：x',
      signature: 'tool:abc',
      severity: 'major',
      trigger: { tool: 'ops_bash', command: 'npm test', key: 'k' },
    };
    const first = store.recordToolFailure({
      draft,
      workspace: 'D:\\demo',
      workspaceName: 'demo',
      sessionId: 's1',
      evidence: { kind: 'tool-error', excerpt: 'x' },
    });
    store.archiveMany([first.bug.id]);
    const second = store.recordToolFailure({
      draft,
      workspace: 'D:\\demo',
      workspaceName: 'demo',
      sessionId: 's1',
      evidence: { kind: 'tool-error', excerpt: 'x' },
    });
    assert.equal(second.created, true);
    assert.notEqual(second.bug.id, first.bug.id);
    assert.equal(store.get(first.bug.id).occurrence, 1);
  });
});

test('a concurrent edit does not unarchive a record', async () => {
  const dir = await tempDir('qa-archive-merge-');
  try {
    const first = await newStore(dir);
    const second = await newStore(dir);
    const bug = first.create({ title: '并发', workspace: 'D:\\demo', status: 'closed' });
    await first.flush();
    await second.load();
    first.archiveMany([bug.id]);
    await first.flush();
    second.update(bug.id, { title: 'B 改名' }, { actor: 'human' });
    await second.flush();

    const final = await newStore(dir);
    assert.notEqual(final.get(bug.id).archivedAt, '');
    assert.equal(final.get(bug.id).title, 'B 改名');
    await first.dispose();
    await second.dispose();
    await final.dispose();
  } finally {
    await cleanupDir(dir);
  }
});

test('archive settings default on with a 30 day window and clamp', () => {
  const defaults = normalizeSettings({});
  assert.equal(defaults.autoArchive, true);
  assert.equal(defaults.archiveAfterDays, 30);
  assert.equal(normalizeSettings({ archiveAfterDays: 0 }).archiveAfterDays, 1);
  assert.equal(normalizeSettings({ archiveAfterDays: 99999 }).archiveAfterDays, 3650);
  assert.equal(normalizeSettings({ autoArchive: false }).autoArchive, false);
});