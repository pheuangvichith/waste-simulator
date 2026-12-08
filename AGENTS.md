# Agent instructions — waste-simulator

This repository is a Python DS pipeline (`ds-pipeline/`) plus a React/TypeScript
web simulator (`web-simulator/`).

## Required reading before editing

1. [`docs/ENGINEERING_PLAYBOOK.md`](docs/ENGINEERING_PLAYBOOK.md) — verified
   17-item engineering playbook, frozen-file list, corrections, and the P0/P1/P2 plan.
2. [`web-simulator/AGENTS.md`](web-simulator/AGENTS.md) and
   [`web-simulator/DESIGN_SYSTEM.md`](web-simulator/DESIGN_SYSTEM.md) before touching web UI.

## Frozen files (clean diff required vs `main`)

`ds-pipeline/`, `web-simulator/src/engine/v2/`, `web-simulator/src/data/`,
`web-simulator/WEB_HANDOFF_SPEC.md`, `web-simulator/model_artifacts.schema.json`,
`presentation-assets/`, `web-simulator/package.json`, `web-simulator/package-lock.json`.

Changing the DS pipeline or `v2_model_bundle.json` requires a v2.3.0 re-freeze.

## Standing rule — log every completed item to Obsidian

After finishing **any** work item, append an entry to
`~/Documents/Obsidian Vault/Waste Simulator/11 - Progress Log.md`:

- date, task, files touched, verification evidence (`npm run build`, `make test` 47/47),
  and the next step.

This is required so progress survives a lost chat context. Keep entries short.

## Verification before claiming done

```bash
cd web-simulator && npm run build
cd .. && make test            # expect 47/47 OK
```
