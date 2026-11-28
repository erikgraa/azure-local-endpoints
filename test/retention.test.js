import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTag, planRetention, RetentionError } from '../src/retention.js';

const now = new Date('2026-12-01T00:00:00Z');
const day = (n) => new Date(now.getTime() - n * 86_400_000).toISOString();
let id = 0;
const v = (digest, tags, age) => ({ id: ++id, name: `sha256:${digest}`, created_at: day(age), metadata: { container: { tags } } });
const d = (x) => `sha256:${x}`;
const plan = (versions, children = {}) => planRetention(versions, { now, getChildren: async (dg) => children[dg] ?? [] });
const names = (list) => list.map((e) => e.version.name.slice(7)).sort();

test('classifies tags', () => {
  assert.equal(classifyTag('latest'), 'current');
  assert.equal(classifyTag('nightly'), 'current');
  assert.equal(classifyTag('2026-11-03'), 'ephemeral');
  assert.equal(classifyTag('sha-abc1234'), 'ephemeral');
  assert.equal(classifyTag('v1.2.3'), 'protected');
  assert.equal(classifyTag('experiment'), 'protected');
});

test('applies the 30 day cutoff to dated and sha tags', async () => {
  const r = await plan([v('a', ['latest', '2026-12-01', 'sha-aaaaaaa'], 0), v('b', ['2026-11-10', 'sha-bbbbbbb'], 21), v('c', ['2026-10-01', 'sha-ccccccc'], 61), v('d', ['sha-ddddddd'], 31)]);
  assert.deepEqual(names(r.keep), ['a', 'b']);
  assert.deepEqual(names(r.remove), ['c', 'd']);
});

test('preserves latest, nightly, release and unknown tags regardless of age', async () => {
  const r = await plan([v('a', ['latest'], 0), v('n', ['nightly', '2026-01-01'], 300), v('r', ['v1.0.0', '2026-01-01'], 300), v('u', ['sha-1234567', 'custom'], 300), v('o', ['2026-01-01'], 300)]);
  assert.deepEqual(names(r.keep), ['a', 'n', 'r', 'u']);
  assert.deepEqual(names(r.remove), ['o']);
});

test('keeps untagged children and attestations of retained indexes, removes those of deleted ones', async () => {
  const versions = [v('idx-new', ['latest'], 0), v('amd', [], 90), v('arm', [], 90), v('att', [], 90), v('idx-old', ['2026-01-01'], 300), v('amd-old', [], 300), v('orphan', [], 100)];
  const r = await plan(versions, { [d('idx-new')]: [d('amd'), d('arm'), d('att')], [d('idx-old')]: [d('amd-old')] });
  assert.deepEqual(names(r.keep), ['amd', 'arm', 'att', 'idx-new']);
  assert.deepEqual(names(r.remove), ['amd-old', 'idx-old', 'orphan']);
});

test('keeps an old version still referenced by a protected release index', async () => {
  const r = await plan([v('a', ['latest'], 0), v('rel', ['v2.0.0'], 200), v('child', ['2026-01-01'], 200)], { [d('rel')]: [d('child')] });
  assert.deepEqual(names(r.keep), ['a', 'child', 'rel']);
  assert.equal(r.remove.length, 0);
});

test('aborts when information is incomplete', async () => {
  await assert.rejects(plan([]), RetentionError);
  await assert.rejects(plan([v('a', ['2026-11-30'], 1)]), /latest/);
  await assert.rejects(plan([v('a', ['latest'], 0)], { [d('a')]: [d('missing')] }), /not in the package listing/);
  await assert.rejects(planRetention([v('a', ['latest'], 0)], { now, getChildren: async () => { throw new Error('HTTP 500'); } }), /Could not resolve/);
  await assert.rejects(plan([{ id: 1, name: d('a'), created_at: day(0), metadata: { container: {} } }]), /tag information/);
  await assert.rejects(plan([{ ...v('a', ['latest'], 0), created_at: 'nope' }]), /creation date/);
  await assert.rejects(plan([{ ...v('a', ['latest'], 0), name: 'weird' }]), /digest/);
});
