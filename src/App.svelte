<script>
  import { Badge, Button, SelectField, TextField, Toaster, toast } from '@monos/ui';
  import { Download, Moon, Play, Plus, Sun, Trash2, Zap } from 'lucide-svelte';
  import { onDestroy, onMount } from 'svelte';
  import {
    ENVS,
    SLEEP_MODES,
    createContainer,
    idleRemainingMs,
    recordRequest,
    savedMs,
    savedUsd,
    seedContainers,
    sleepNow,
    summarize,
    tickContainers,
  } from './lib/containersleep.js';

  const MODE_KEY = 'container-sleep:mode';
  const STATE_KEY = 'container-sleep:state-v1';

  let mode = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-mode') || 'dark' : 'dark';

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.containers)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  const persisted = typeof localStorage !== 'undefined' ? loadPersisted() : null;
  let offsetMs = persisted?.offsetMs ?? 0;
  let containers = persisted?.containers ?? seedContainers(new Date(Date.now() + offsetMs));
  let log = persisted?.log ?? [];
  let nowMs = Date.now();

  // Registration form
  let newName = 'api-dev';
  let newEnv = 'development';
  let newTimeout = '30';
  let newSleepMode = 'stop';

  const envOptions = ENVS.map((e) => ({ value: e.id, label: e.label }));
  const timeoutOptions = [
    { value: '5', label: '5 minutes' },
    { value: '30', label: '30 minutes' },
    { value: '120', label: '2 hours' },
    { value: '480', label: '8 hours' },
  ];
  const sleepModeOptions = SLEEP_MODES.map((m) => ({ value: m.id, label: m.label }));

  function vnow() {
    return new Date(Date.now() + offsetMs);
  }

  function persist() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ containers, log, offsetMs }));
    } catch {
      // Storage full or blocked: keep working in memory.
    }
  }

  function pushLog(text, at = vnow()) {
    log = [{ at: at.toISOString(), text }, ...log].slice(0, 60);
  }

  function advance() {
    const now = vnow();
    const { containers: next, events } = tickContainers(containers, now);
    if (!events.length) return;
    containers = next;
    for (const event of [...events].reverse()) {
      if (event.type === 'slept') {
        pushLog(`${event.name} went to sleep${event.manual ? ' (manual)' : ' (idle)'}`);
        toast({ title: `${event.name} sleeping`, description: 'It will wake on the next request.', duration: 2200 });
      } else if (event.type === 'ready') {
        pushLog(`${event.name} is awake and serving`);
      }
    }
    persist();
  }

  let timer = null;
  onMount(() => {
    timer = setInterval(() => {
      nowMs = Date.now();
      advance();
    }, 1000);
  });
  onDestroy(() => {
    if (timer) clearInterval(timer);
  });

  $: virtualNowMs = nowMs + offsetMs;
  $: summary = summarize(containers, new Date(virtualNowMs));

  function statusTone(container) {
    if (container.status === 'running') return 'success';
    if (container.status === 'starting') return 'warning';
    return 'accent';
  }

  function statusLabel(container) {
    if (container.status === 'running') return 'Running';
    if (container.status === 'starting') return 'Starting';
    return container.sleepMode === 'suspend' ? 'Suspended' : 'Sleeping';
  }

  function idlePct(container) {
    if (container.status !== 'running') return 0;
    const remaining = idleRemainingMs(container, new Date(virtualNowMs));
    if (remaining === null) return 0;
    const total = container.idleTimeoutMin * 60_000;
    return Math.min(100, Math.round((1 - remaining / total) * 100));
  }

  function agoText(iso) {
    const mins = Math.max(0, Math.round((virtualNowMs - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const h = Math.floor(mins / 60);
    return mins % 60 ? `${h}h ${mins % 60}m ago` : `${h}h ago`;
  }

  function addContainer() {
    const name = newName.trim();
    if (!name) {
      toast({ title: 'Enter a container name', tone: 'danger', duration: 2000 });
      return;
    }
    if (containers.some((c) => c.name === name)) {
      toast({ title: `${name} already exists`, tone: 'danger', duration: 2200 });
      return;
    }
    const now = vnow();
    const container = createContainer(name, now, {
      env: newEnv,
      idleTimeoutMin: Number(newTimeout),
      sleepMode: newSleepMode,
    });
    containers = [...containers, container];
    pushLog(`${name} registered (${container.env}, sleep after ${container.idleTimeoutMin}m idle)`, now);
    persist();
    toast({ title: `${name} is running`, duration: 1800 });
  }

  function sendRequest(container, count = 1) {
    const now = vnow();
    const { container: next, event } = recordRequest(container, now, count);
    containers = containers.map((c) => (c.name === container.name ? next : c));
    if (event?.type === 'waking') {
      pushLog(`${container.name} waking on incoming request`, now);
      toast({ title: `${container.name} waking`, description: 'Cold start in progress; requests queue until ready.', duration: 2400 });
    }
    persist();
    advance();
  }

  function toggleSleep(container) {
    const now = vnow();
    if (container.status === 'sleeping') {
      sendRequest(container, 0);
      return;
    }
    const { container: next, event } = sleepNow(container, now);
    containers = containers.map((c) => (c.name === container.name ? next : c));
    if (event) pushLog(`${container.name} went to sleep (manual)`, now);
    persist();
  }

  function removeContainer(container) {
    containers = containers.filter((c) => c.name !== container.name);
    pushLog(`${container.name} removed from the fleet`, vnow());
    persist();
  }

  function shiftClock(ms) {
    offsetMs += ms;
    nowMs = Date.now();
    advance();
    persist();
  }

  function resetClock() {
    offsetMs = 0;
    nowMs = Date.now();
    persist();
  }

  function downloadMapping() {
    const payload = {
      version: 1,
      exportedAt: vnow().toISOString(),
      containers: containers.map((c) => ({
        name: c.name,
        env: c.env,
        idleTimeoutMin: c.idleTimeoutMin,
        sleepMode: c.sleepMode,
        status: c.status,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'container-sleep-mapping.json';
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Mapping downloaded', duration: 1800 });
  }

  function toggleMode() {
    mode = mode === 'light' ? 'dark' : 'light';
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-mode', mode);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }
</script>

<div class="flex min-h-screen flex-col bg-canvas font-mono text-ink">
  <header class="border-b border-line bg-canvas px-3 py-2.5 sm:px-5">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="text-sm font-semibold sm:text-base">container-sleep</span>
        <span class="hidden text-xs text-ink-faint md:inline">| Stop idle. Wake on request.</span>
      </div>
      <Button variant="secondary" size="sm" class="px-2" on:click={toggleMode} aria-label="Toggle color mode" title="Toggle light / dark">
        {#if mode === 'light'}
          <Moon class="h-3.5 w-3.5" />
        {:else}
          <Sun class="h-3.5 w-3.5" />
        {/if}
      </Button>
    </div>
  </header>

  <main class="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
    <div class="space-y-4">
      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Register a container">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Register container</h2>
        <div class="space-y-2.5">
          <TextField label="Container name" variant="boxed" size="sm" placeholder="api-dev" bind:value={newName} />
          <SelectField label="Environment" variant="boxed" size="sm" options={envOptions} bind:value={newEnv} />
          <SelectField label="Sleep after idle" variant="boxed" size="sm" options={timeoutOptions} bind:value={newTimeout} />
          <SelectField label="Sleep mode" variant="boxed" size="sm" options={sleepModeOptions} bind:value={newSleepMode} />
        </div>
        <Button variant="primary" size="sm" full class="mt-3" on:click={addContainer}>
          <Plus class="h-3.5 w-3.5" />
          <span>Add container</span>
        </Button>
        <p class="mt-2 text-xs leading-relaxed text-ink-faint">
          Production containers never auto-sleep (a minimum of one running, like min-instances on Cloud Run).
          Databases with replicas should keep autostop off for the same reason Fly warns about.
        </p>
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Simulated clock">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Simulated clock</h2>
        <p class="text-xs text-ink-faint tabular-nums">
          Virtual now <strong class="text-ink">{new Date(virtualNowMs).toLocaleString()}</strong>
          {#if offsetMs !== 0}
            <span>({offsetMs > 0 ? '+' : ''}{Math.round(offsetMs / 3600000)}h vs real time)</span>
          {/if}
        </p>
        <div class="mt-3 flex gap-2">
          <Button variant="secondary" size="sm" class="flex-1" on:click={() => shiftClock(3600000)}>
            <span>+1 hour</span>
          </Button>
          <Button variant="secondary" size="sm" class="flex-1" on:click={() => shiftClock(86400000)}>
            <span>+1 day</span>
          </Button>
        </div>
        <Button variant="secondary" size="sm" full class="mt-2" on:click={resetClock} disabled={offsetMs === 0}>
          <span>Back to real time</span>
        </Button>
        <p class="mt-2 text-xs leading-relaxed text-ink-faint">
          Fast-forward to watch fresh containers drift to sleep, then wake one with a request.
        </p>
      </section>
    </div>

    <div class="space-y-4">
      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Containers">
        <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xs font-semibold uppercase tracking-wider">Fleet</h2>
          <span class="text-xs text-ink-faint tabular-nums">
            {summary.running} running · {summary.sleeping} sleeping · {summary.starting} starting · saved ${summary.savedUsd.toFixed(2)}
          </span>
        </div>
        {#if containers.length === 0}
          <p class="text-xs text-ink-faint">No containers yet. Register one on the left.</p>
        {:else}
          <ul class="space-y-1.5">
            {#each containers as container}
              <li class="rounded-ui border border-line bg-canvas px-3 py-2">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span class="min-w-0">
                    <span class="block truncate text-xs font-bold">{container.name}</span>
                    <span class="block text-[11px] text-ink-faint tabular-nums">
                      {container.env} · {container.sleepMode} · {container.requests.toLocaleString()} requests
                    </span>
                  </span>
                  <span class="ml-auto flex items-center gap-1.5">
                    <Badge tone={statusTone(container)}>{statusLabel(container)}</Badge>
                    <Button variant="primary" size="sm" class="px-2" aria-label="Send request to {container.name}" title="Send request (wakes it if asleep)" on:click={() => sendRequest(container)}>
                      <Zap class="h-3.5 w-3.5" />
                      <span>Request</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      class="px-2"
                      aria-label={container.status === 'sleeping' ? 'Wake {container.name}' : 'Sleep {container.name} now'}
                      title={container.status === 'sleeping' ? 'Wake now' : 'Sleep now'}
                      on:click={() => toggleSleep(container)}
                    >
                      {#if container.status === 'sleeping'}
                        <Play class="h-3.5 w-3.5" />
                      {:else}
                        <Moon class="h-3.5 w-3.5" />
                      {/if}
                    </Button>
                    <Button variant="danger" size="sm" class="px-2" aria-label="Remove {container.name}" title="Remove container" on:click={() => removeContainer(container)}>
                      <Trash2 class="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </div>
                <div class="mt-2 flex items-center gap-3 text-[11px] text-ink-faint tabular-nums">
                  {#if container.status === 'running'}
                    <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <span class="block h-full bg-warning" style="width: {idlePct(container)}%;"></span>
                    </span>
                    <span>{container.env === 'production' ? 'never auto-sleeps' : `sleeps in ${Math.max(0, Math.round((idleRemainingMs(container, new Date(virtualNowMs)) ?? 0) / 60000))}m`}</span>
                  {:else if container.status === 'starting'}
                    <span class="flex-1">waking… {container.pendingRequests} queued</span>
                  {:else}
                    <span class="flex-1">asleep since {agoText(container.sleepStartedAt)} · saved {(savedMs(container, new Date(virtualNowMs)) / 3600000).toFixed(1)}h (${savedUsd(container, new Date(virtualNowMs)).toFixed(2)})</span>
                  {/if}
                  <span>last {agoText(container.lastRequestAt)}</span>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="mt-3 border-t border-line pt-3">
          <Button variant="secondary" size="sm" full on:click={downloadMapping} disabled={containers.length === 0}>
            <Download class="h-3.5 w-3.5" />
            <span>Export mapping JSON</span>
          </Button>
          <p class="mt-2 text-[11px] leading-relaxed text-ink-faint">
            Fed to the local watcher (`scripts/watcher.py`) or your CI runner, this executes the real stop/start on Docker.
          </p>
        </div>
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Activity log">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Activity</h2>
        {#if log.length === 0}
          <p class="text-xs text-ink-faint">Nothing yet. Containers drift to sleep on their own; watch the log while you fast-forward the clock.</p>
        {:else}
          <ul class="max-h-56 space-y-1 overflow-y-auto pr-0.5">
            {#each log as item}
              <li class="flex items-baseline gap-2 text-xs">
                <span class="shrink-0 text-ink-faint tabular-nums">{new Date(item.at).toLocaleTimeString()}</span>
                <span class="text-ink-soft">{item.text}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Policies">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Policies that matter</h2>
        <ul class="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-soft">
          <li>Production keeps a minimum of one running instance; background work needs a wake-up request or that same minimum.</li>
          <li>Replicated databases must not autostop: a stale primary can win an election and lose newer writes.</li>
          <li>Stop pays nothing for CPU/RAM while asleep; suspend resumes in hundreds of milliseconds instead of seconds.</li>
        </ul>
      </section>
    </div>
  </main>

  <footer class="px-5 pb-4 text-center text-xs text-ink-faint">
    Simulation only: this page models the control plane. Your proxy or runner executes the real stop/start on incoming traffic.
  </footer>

  <Toaster position="bottom-right" />
</div>
