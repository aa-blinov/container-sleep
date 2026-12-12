// Unit tests for the scale-to-zero lifecycle engine.
// Run with plain Node: node tests/container-sleep.test.mjs

import assert from 'node:assert/strict';
import {
  createContainer,
  recordRequest,
  sleepNow,
  tickContainers,
  idleRemainingMs,
  savedMs,
  savedUsd,
  summarize,
  seedContainers,
} from '../src/lib/containersleep.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const t0 = new Date('2026-12-12T10:00:00.000Z');
const at = (minutes) => new Date(t0.getTime() + minutes * 60_000);
const ticked = (containers, now) => tickContainers(containers, now).containers;

check('idle containers fall asleep exactly at their timeout', () => {
  let list = [createContainer('web', t0, { idleTimeoutMin: 30 })];
  let out = tickContainers(list, at(29));
  assert.equal(out.containers[0].status, 'running');
  assert.equal(out.events.length, 0);
  out = tickContainers(out.containers, at(31));
  assert.equal(out.containers[0].status, 'sleeping');
  assert.deepEqual(out.events.map((e) => e.type), ['slept']);
  assert.equal(out.containers[0].sleeps, 1);
});

check('production containers never auto-sleep', () => {
  const list = [createContainer('db', t0, { env: 'production', idleTimeoutMin: 5 })];
  const out = tickContainers(list, at(60 * 24));
  assert.equal(out.containers[0].status, 'running');
  assert.equal(out.events.length, 0);
  assert.equal(idleRemainingMs(out.containers[0], at(60 * 24)), null);
});

check('a request wakes a sleeper through starting, then counts queued traffic', () => {
  let container = createContainer('api', t0, { env: 'staging', idleTimeoutMin: 10, sleepMode: 'suspend' });
  container = ticked([container], at(11))[0];
  assert.equal(container.status, 'sleeping');

  const woken = recordRequest(container, at(20), 3);
  assert.equal(woken.container.status, 'starting');
  assert.equal(woken.event.type, 'waking');
  assert.equal(woken.container.pendingRequests, 3);
  assert.ok(woken.container.savedMs > 0, 'sleep duration banked at wake');

  const queued = recordRequest(woken.container, at(20), 2);
  assert.equal(queued.container.pendingRequests, 5);
  assert.equal(queued.event, null);

  const readyAt = new Date(woken.container.wakeReadyAt);
  const done = tickContainers([queued.container], new Date(readyAt.getTime() + 1));
  assert.equal(done.containers[0].status, 'running');
  assert.equal(done.containers[0].requests, 5);
  assert.equal(done.containers[0].pendingRequests, 0);
});

check('suspend wakes faster than stop', () => {
  const stop = createContainer('a', t0, { sleepMode: 'stop' });
  const suspend = createContainer('b', t0, { sleepMode: 'suspend' });
  const stopReady = new Date(recordRequest(sleepNow(stop, t0).container, t0).container.wakeReadyAt);
  const suspendReady = new Date(recordRequest(sleepNow(suspend, t0).container, t0).container.wakeReadyAt);
  assert.ok(suspendReady < stopReady);
});

check('savings accrue per environment rate', () => {
  let container = createContainer('cache', t0, { env: 'staging', idleTimeoutMin: 10 });
  container = ticked([container], at(11))[0];
  // Sleeping for 2 hours at staging rate $0.15/h.
  assert.ok(Math.abs(savedUsd(container, at(131)) - 0.3) < 0.01, `saved $${savedUsd(container, at(131)).toFixed(2)}`);
  assert.equal(savedMs(container, at(131)), 120 * 60_000);
});

check('manual sleep is immediate and idempotent', () => {
  const running = createContainer('web', t0);
  const slept = sleepNow(running, at(1));
  assert.equal(slept.container.status, 'sleeping');
  assert.equal(slept.event.manual, true);
  const again = sleepNow(slept.container, at(2));
  assert.equal(again.container.sleepStartedAt, slept.container.sleepStartedAt);
  assert.equal(again.event, null);
});

check('summarize counts statuses and money', () => {
  const containers = seedContainers(t0);
  const tickedNow = tickContainers(containers, t0).containers;
  const summary = summarize(tickedNow, t0);
  assert.equal(summary.total, 5);
  assert.equal(summary.sleeping, 1);
  assert.equal(summary.starting, 1);
  assert.ok(summary.savedUsd > 0);
});

check('seeds cover each lifecycle phase', () => {
  const seeded = tickContainers(seedContainers(t0), t0).containers;
  const byName = Object.fromEntries(seeded.map((c) => [c.name, c.status]));
  assert.equal(byName['web-dev'], 'running');
  assert.equal(byName['api-staging'], 'sleeping');
  assert.equal(byName['worker-dev'], 'starting');
  assert.equal(byName['db-prod'], 'running');
  assert.equal(byName['cache-staging'], 'running');
  const cache = seeded.find((c) => c.name === 'cache-staging');
  assert.ok(idleRemainingMs(cache, t0) <= 5 * 60_000, 'cache is about to sleep');
});

console.log(`\nAll ${passed} checks passed.`);
