# Running it against your own containers

The page you are reading this from models the control plane: policies, idle budgets and wake behavior. Executing stop/start on real infrastructure takes one of three paths below. Pick by where your containers already live.

## Path 1: Fly.io (zero new code)

Fly Proxy implements exactly this lifecycle natively. In `fly.toml`:

```toml
[http_service]
  internal_port = 8080
  force_https = true
  auto_stop_machines = "stop"
  auto_start_machines = true
  min_machines_running = 0
```

Then `fly deploy`. Idle Machines stop after several minutes and the next request wakes one (about two seconds cold from `stop`; `suspend` resumes in hundreds of milliseconds where supported). For a production service that must stay warm, set `min_machines_running = 1` instead of 0. Two platform warnings carry over directly: machines running a replicated database must keep autostop off, and background work invisible to the proxy needs either a warm minimum or scheduled wake-up requests. Verify with the fleet view here: register the same services, fast-forward a day, and confirm the shape matches what Fly will do.

## Path 2: Cloud Run (mostly defaults)

Cloud Run scales to zero by default (`min-instances` 0): idle instances drain away and only a request scales back from zero. For an always-warm production service:

```bash
gcloud run deploy SERVICE --min-instances=1 --region=REGION
```

Keep minimum instances at 0 for dev and staging, 1 (or 3 for high availability) for anything user-facing. Services doing background processing outside requests need the minimum or an explicit wake-up ping, because scaling from zero can only be triggered by a request.

## Path 3: local Docker with the bundled watcher

For self-hosted Compose stacks, this repository ships `scripts/watcher.py`, a small stdlib-only executor that consumes the mapping exported from the UI.

1. Register your Compose services in the UI with the exact service names from your compose file, and set environment, idle timeout and sleep mode per service.
2. Press **Export mapping JSON** and save it next to the compose file.
3. Bring the stack up and start the watcher:

```bash
docker compose up -d
python scripts/watcher.py watch --mapping container-sleep-mapping.json --compose docker-compose.yml
```

The watcher polls Docker every five seconds. A service whose CPU stays above the busy threshold counts as active and resets its idle clock; a quiet service past its timeout is stopped (`docker compose stop`) or paused (`docker pause`, the local analogue of Fly suspend). Waking is manual or scripted:

```bash
python scripts/watcher.py wake --mapping container-sleep-mapping.json --compose docker-compose.yml web
python scripts/watcher.py status --mapping container-sleep-mapping.json --compose docker-compose.yml
```

Always dry-run first: add `--dry-run` to any subcommand to print the exact Docker commands without running them. Production entries in the mapping are skipped by the watcher itself, even if the policies change in the UI.

Limits, honestly: activity here is approximated by CPU percent, not proxy traffic, so a container serving cheap cached responses can look idle while busy, and a spinning worker can look busy while doing nothing useful. For HTTP services that must wake on real traffic, put a proxy (Traefik, nginx) in front and have it call the `wake` subcommand on demand; the watcher then owns only the idle side. A runnable starter stack lives in `examples/docker-compose.yml` with `examples/mapping.example.json`.

## Choosing

| Situation | Path |
| --- | --- |
| Already on Fly.io | fly.toml settings, nothing to install |
| Already on Cloud Run | min-instances tuning only |
| Self-hosted Compose on one machine | Bundled watcher with the exported mapping |
| Rehearsing policies before rollout | This page alone, no path needed |
