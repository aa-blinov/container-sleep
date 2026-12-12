#!/usr/bin/env python3
"""Container Sleep local watcher: execute a mapping exported from the UI.

The browser page is the control plane (names, idle timeouts, policies).
This script is the local executor: it polls Docker for each mapped
service, treats CPU activity as a busy signal, stops (or pauses, for
suspend mode) services that have been idle past their timeout, and can
wake a service on demand. Production entries are exempt, always.

Usage:
    python scripts/watcher.py watch --mapping mapping.json --compose docker-compose.yml
    python scripts/watcher.py watch --mapping mapping.json --compose docker-compose.yml --once --dry-run
    python scripts/watcher.py wake  --mapping mapping.json --compose docker-compose.yml web
    python scripts/watcher.py status --mapping mapping.json --compose docker-compose.yml

Activity is approximated by CPU percent via `docker stats`: a busy
container resets its idle clock. For HTTP services behind a proxy, prefer
waking from the proxy on real traffic and let this script handle the
idle side; see docs/local-setup.md.
"""

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

CPU_BUSY_THRESHOLD = 2.0


def load_mapping(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    entries = data["containers"] if isinstance(data, dict) else data
    if not isinstance(entries, list):
        raise SystemExit("mapping must be a list or an object with a containers list")
    return entries


def decide(entry, state, cpu_percent, idle_seconds):
    """Pure decision: returns 'stop', 'suspend', 'active', or None."""
    if entry.get("env") == "production":
        return None
    if state == "running" and cpu_percent is not None and cpu_percent > CPU_BUSY_THRESHOLD:
        return "active"
    timeout = max(0, int(entry.get("idleTimeoutMin", 30))) * 60
    if state == "running" and idle_seconds >= timeout:
        return "suspend" if entry.get("sleepMode") == "suspend" else "stop"
    return None


class Docker:
    def __init__(self, compose_file, dry_run):
        self.compose = compose_file
        self.dry = dry_run

    def _run(self, args):
        return subprocess.run(args, capture_output=True, text=True, timeout=60)

    def container_id(self, service):
        if self.dry:
            return "dry-run"
        out = self._run(["docker", "compose", "-f", self.compose, "ps", "-q", service])
        return out.stdout.strip().splitlines()[0] if out.stdout.strip() else ""

    def state(self, service):
        cid = self.container_id(service)
        if not cid or cid == "dry-run":
            return "unknown"
        out = self._run(["docker", "inspect", "-f", "{{.State.Status}}", cid])
        return out.stdout.strip() if out.returncode == 0 else "unknown"

    def started_epoch(self, service):
        cid = self.container_id(service)
        if not cid or cid == "dry-run":
            return time.time()
        out = self._run(["docker", "inspect", "-f", "{{.State.StartedAt}}", cid])
        if out.returncode != 0:
            return time.time()
        try:
            parsed = datetime.fromisoformat(out.stdout.strip().replace("Z", "+00:00"))
            return parsed.timestamp()
        except ValueError:
            return time.time()

    def cpu_percent(self, service):
        cid = self.container_id(service)
        if not cid or cid == "dry-run":
            return None
        out = self._run(["docker", "stats", "--no-stream", "--format", "{{.CPUPerc}}", cid])
        if out.returncode != 0:
            return None
        try:
            return float(out.stdout.strip().rstrip("%"))
        except ValueError:
            return None

    def act(self, service, action):
        cid = self.container_id(service)
        if action == "stop":
            cmd = ["docker", "compose", "-f", self.compose, "stop", service]
        elif action == "suspend":
            cmd = ["docker", "pause", cid]
        elif action == "wake-stop":
            cmd = ["docker", "compose", "-f", self.compose, "start", service]
        elif action == "wake-suspend":
            cmd = ["docker", "unpause", cid]
        else:
            return
        if self.dry:
            print(f"  dry-run: {' '.join(cmd)}")
            return
        out = self._run(cmd)
        print(f"  {' '.join(cmd)} -> {'ok' if out.returncode == 0 else out.stderr.strip()}")


def cmd_status(args, entries, docker):
    for entry in entries:
        name = entry.get("name", "?")
        state = docker.state(name) if not docker.dry else entry.get("status", "unknown")
        print(f"{name:<16} env={entry.get('env')} mode={entry.get('sleepMode')} timeout={entry.get('idleTimeoutMin')}m state={state}")


def cmd_wake(args, entries, docker):
    by_name = {e.get("name"): e for e in entries}
    entry = by_name.get(args.service)
    if not entry:
        raise SystemExit(f"service {args.service} is not in the mapping")
    state = docker.state(args.service)
    if state == "paused":
        docker.act(args.service, "wake-suspend")
    elif state in ("exited", "created", "unknown") or docker.dry:
        docker.act(args.service, "wake-stop")
    elif state == "running":
        print(f"{args.service} is already running")
    else:
        docker.act(args.service, "wake-stop")


def cmd_watch(args, entries, docker):
    last_active = {}
    while True:
        now = time.time()
        for entry in entries:
            name = entry.get("name", "?")
            state = docker.state(name) if not docker.dry else entry.get("status", "running")
            if name not in last_active:
                last_active[name] = docker.started_epoch(name)
            cpu = docker.cpu_percent(name) if state == "running" and not docker.dry else None
            idle = now - last_active[name]
            action = decide(entry, state, cpu, idle)
            if action == "active":
                last_active[name] = now
            elif action in ("stop", "suspend"):
                print(f"[{time.strftime('%H:%M:%S')}] {name}: idle {idle / 60:.1f}m -> {action}")
                docker.act(name, action)
                last_active.pop(name, None)
        if args.once:
            return
        time.sleep(args.interval)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Container Sleep local watcher")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("watch", "wake", "status"):
        p = sub.add_parser(name)
        p.add_argument("--mapping", default="mapping.json")
        p.add_argument("--compose", default="docker-compose.yml")
        p.add_argument("--dry-run", action="store_true")
    watch_parser = sub.choices["watch"]
    watch_parser.add_argument("--interval", type=int, default=5)
    watch_parser.add_argument("--once", action="store_true")
    wake_parser = sub.choices["wake"]
    wake_parser.add_argument("service")
    args = parser.parse_args(argv)

    entries = load_mapping(args.mapping)
    docker = Docker(args.compose, args.dry_run)
    if args.command == "status":
        cmd_status(args, entries, docker)
    elif args.command == "wake":
        cmd_wake(args, entries, docker)
    else:
        cmd_watch(args, entries, docker)
    return 0


if __name__ == "__main__":
    sys.exit(main())
