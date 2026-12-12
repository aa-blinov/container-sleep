# Changelog

All notable changes to Container Sleep. Versions are ordered newest first.

## [Unreleased]

### Added

- Local execution path: fleet mapping JSON export from the UI, a stdlib-only Docker watcher (`scripts/watcher.py`, stop via compose stop and suspend via pause, CPU-activity idle detection, dry-run mode), a starter compose stack under `examples/`, and `docs/local-setup.md` covering Fly.io autostop, Cloud Run minimum instances and the local watcher. Both sleep modes were verified against real containers.

## 0.1.0 (2026-12-12)

### Added

- Scale-to-zero fleet simulator: register containers per environment (development, staging, production) with idle timeouts and stop/suspend sleep modes.
- Automatic sleep on idle timeout with visible burn-down bars, wake on incoming request with queued requests during startup, and production exemption from auto-sleep.
- Savings accounting per container at environment rates, a simulated clock with fast-forward and reset, and a persistent activity log across visits.
- Seeded demo fleet covering running, suspended, starting, exempt-production and about-to-sleep states, plus a policies panel distilled from Fly.io autostop and Cloud Run minimum-instances documentation.
- Unit tests for idle transitions, wake queueing, production exemption and savings math. Built on the house `@monos/ui` kit with light/dark themes, GitHub Pages deployment, and the house-standard repository layout from day one.
