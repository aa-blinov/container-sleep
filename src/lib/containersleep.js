// Pure scale-to-zero lifecycle model. Time is always an explicit
// argument, so the UI's simulated clock and the tests drive the exact
// same transitions. Production containers are exempt from auto-sleep by
// policy, mirroring min-instances-running on real platforms.

export const ENVS = [
  { id: 'development', label: 'Development', hourlyUsd: 0.04, allowSleep: true },
  { id: 'staging', label: 'Staging', hourlyUsd: 0.15, allowSleep: true },
  { id: 'production', label: 'Production', hourlyUsd: 0.45, allowSleep: false },
];

export const SLEEP_MODES = [
  { id: 'stop', label: 'Stop (cold start)', wakeMs: 8000 },
  { id: 'suspend', label: 'Suspend (fast resume)', wakeMs: 1500 },
];

export function envOf(container) {
  return ENVS.find((e) => e.id === container.env) ?? ENVS[0];
}

export function wakeMsFor(container) {
  return SLEEP_MODES.find((m) => m.id === container.sleepMode)?.wakeMs ?? 8000;
}

export function createContainer(name, now, { env = 'development', idleTimeoutMin = 30, sleepMode = 'stop' } = {}) {
  const t = now.getTime();
  return {
    name: String(name),
    env: ENVS.some((e) => e.id === env) ? env : 'development',
    sleepMode: SLEEP_MODES.some((m) => m.id === sleepMode) ? sleepMode : 'stop',
    idleTimeoutMin: Math.max(1, Math.round(idleTimeoutMin) || 30),
    status: 'running',
    createdAt: new Date(t).toISOString(),
    lastRequestAt: new Date(t).toISOString(),
    sleepStartedAt: null,
    wakeReadyAt: null,
    requests: 0,
    pendingRequests: 0,
    savedMs: 0,
    sleeps: 0,
  };
}

// One incoming request (or a burst of them). A sleeping container starts
// waking and queues the request; a starting one queues behind the boot;
// a running one just resets its idle clock.
export function recordRequest(container, now, count = 1) {
  const next = { ...container };
  if (next.status === 'sleeping') {
    next.savedMs += now.getTime() - new Date(next.sleepStartedAt).getTime();
    next.sleepStartedAt = null;
    next.status = 'starting';
    next.wakeReadyAt = new Date(now.getTime() + wakeMsFor(next)).toISOString();
    next.pendingRequests += count;
    return { container: next, event: { type: 'waking', name: next.name } };
  }
  if (next.status === 'starting') {
    next.pendingRequests += count;
    return { container: next, event: null };
  }
  next.lastRequestAt = now.toISOString();
  next.requests += count;
  return { container: next, event: null };
}

export function sleepNow(container, now) {
  if (container.status === 'sleeping') return { container, event: null };
  return {
    container: {
      ...container,
      status: 'sleeping',
      sleepStartedAt: now.toISOString(),
      wakeReadyAt: null,
      pendingRequests: 0,
    },
    event: { type: 'slept', name: container.name, manual: true },
  };
}

export function tickContainers(containers, now) {
  const events = [];
  const next = containers.map((container) => {
    let current = container;
    if (current.status === 'starting' && current.wakeReadyAt && now.getTime() >= new Date(current.wakeReadyAt).getTime()) {
      current = {
        ...current,
        status: 'running',
        lastRequestAt: current.wakeReadyAt,
        wakeReadyAt: null,
        requests: current.requests + current.pendingRequests,
        pendingRequests: 0,
      };
      events.push({ type: 'ready', name: current.name });
    }
    if (
      current.status === 'running' &&
      envOf(current).allowSleep &&
      now.getTime() - new Date(current.lastRequestAt).getTime() >= current.idleTimeoutMin * 60_000
    ) {
      current = {
        ...current,
        status: 'sleeping',
        sleepStartedAt: now.toISOString(),
        sleeps: current.sleeps + 1,
      };
      events.push({ type: 'slept', name: current.name, manual: false });
    }
    return current;
  });
  return { containers: next, events };
}

export function idleRemainingMs(container, now) {
  if (container.status !== 'running' || !envOf(container).allowSleep) return null;
  const elapsed = now.getTime() - new Date(container.lastRequestAt).getTime();
  return Math.max(0, container.idleTimeoutMin * 60_000 - elapsed);
}

export function savedMs(container, now) {
  let total = container.savedMs;
  if (container.status === 'sleeping' && container.sleepStartedAt) {
    total += now.getTime() - new Date(container.sleepStartedAt).getTime();
  }
  return total;
}

export function savedUsd(container, now) {
  return (savedMs(container, now) / 3_600_000) * envOf(container).hourlyUsd;
}

export function summarize(containers, now) {
  const counts = { running: 0, sleeping: 0, starting: 0 };
  let savedUsdTotal = 0;
  for (const container of containers) {
    counts[container.status] = (counts[container.status] ?? 0) + 1;
    savedUsdTotal += savedUsd(container, now);
  }
  return { ...counts, total: containers.length, savedUsd: savedUsdTotal };
}

export function seedContainers(now) {
  const minute = 60_000;
  const at = (minutesAgo) => new Date(now.getTime() - minutesAgo * minute);
  const base = [
    createContainer('web-dev', at(2), { env: 'development', idleTimeoutMin: 30, sleepMode: 'stop' }),
    createContainer('api-staging', at(180), { env: 'staging', idleTimeoutMin: 60, sleepMode: 'suspend' }),
    createContainer('worker-dev', at(0.05), { env: 'development', idleTimeoutMin: 15, sleepMode: 'stop' }),
    createContainer('db-prod', at(20), { env: 'production', idleTimeoutMin: 60, sleepMode: 'stop' }),
    createContainer('cache-staging', at(27), { env: 'staging', idleTimeoutMin: 30, sleepMode: 'suspend' }),
  ];
  base[0].requests = 148;
  base[1].status = 'sleeping';
  base[1].sleepStartedAt = at(45).toISOString();
  base[1].lastRequestAt = at(105).toISOString();
  base[1].savedMs = 2 * 3_600_000;
  base[1].sleeps = 4;
  base[1].requests = 31_204;
  base[2].status = 'starting';
  base[2].wakeReadyAt = new Date(now.getTime() + 4_000).toISOString();
  base[2].pendingRequests = 3;
  base[3].requests = 902_110;
  base[4].requests = 18_442;
  return base;
}
