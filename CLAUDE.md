# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A Node-RED node package (`node-red-contrib-home-assistant-websocket`) that talks to Home Assistant over WebSocket and REST. Requirements: Node.js >= 22, Node-RED >= 4.0.0, Home Assistant >= 2024.3. Use **pnpm** (version pinned in `packageManager`), not npm.

## Commands

```bash
pnpm install
pnpm build              # node build.mjs build -> dist/
pnpm dev                # watch + Node-RED at :1880, browser-sync reload at :3000 (uses ./.node-red; set up with scripts/setup.sh)
pnpm test               # vitest --run (all tests)
pnpm vitest run test/unit/nodes/action          # one directory
pnpm vitest run test/unit/helpers/url.test.ts -t "name"   # one file / one test
pnpm test:coverage
pnpm test:browser       # lib browser tests, then build, then the editor e2e suite
pnpm test:e2e           # editor e2e only (needs a fresh `pnpm build`), Node-RED 5
pnpm exec playwright test -c test/e2e/playwright.config.ts <spec> -g "<test name>"   # one e2e spec or test (fresh `pnpm build` first; the full suite takes about 5 minutes)
pnpm bench:states       # state-map benchmarks (test/performance)
pnpm lint               # eslint + prettier --check
pnpm lint:fix
pnpm docs:dev           # VuePress docs site in docs/
```

There is no separate type-check script; run `pnpm tsc --noEmit` (server config) when you need one. Husky runs `pnpm test` before each commit and `pnpm run lint` plus `pnpm run test` before each push; lint-staged auto-fixes staged files. Commits follow Conventional Commits (release-please builds the changelog and versions from them).

Code style (Prettier): 4-space indent and single quotes in TS/JS; 2 spaces and double quotes in JSON/MD/YAML. Imports are sorted by `eslint-plugin-simple-import-sort`.

## Architecture

### Two runtimes, two tsconfigs

- **Server (Node.js)**: `src/index.ts` is the Node-RED entry point (`dist/index.js`). It registers every node type from a `Record<NodeType, ...>` map and creates HTTP admin routes (`src/routes.ts`). Compiled with `tsconfig.json`, which excludes all editor code.
- **Editor (browser)**: `src/editor.ts` imports each node's `editor.ts` / `editor/index.ts` plus shared editor code in `src/editor/`. Compiled with `tsconfig.editor.json`; no Node APIs.

`build.mjs` (esbuild, Sass, cheerio, markdown-it) bundles the editor JS, compiles each node's `editor.scss`, merges each node's `editor.html` and `locale.json`, and **renders `docs/node/<doc>.md` into the node's in-editor help panel**. The `nodeMap` in `build.mjs` maps each node directory to its doc file and Node-RED type string (e.g. `action` -> `api-call-service`, `events-state` -> `server-state-changed`). Directory names and Node-RED type names often differ; the source of truth is `NodeType` in `src/const.ts`.

### Adding or changing a node

A node in `src/nodes/<name>/` usually has: `index.ts` (registration), a `*Controller.ts`, `editor.ts` or `editor/`, `editor.html`, `editor.scss`, `locale.json`, `migrations.ts`, and sometimes `issue-check.ts`. A new node must be wired into: `NodeType` (`src/const.ts`), the map in `src/index.ts`, `src/editor.ts`, `src/helpers/migrate.ts`, `nodeMap` in `build.mjs`, and `docs/node/`.

### No jQuery in new editor code

Use DOM APIs and the lib components, not jQuery. When you change code that uses jQuery, convert the function or block you're changing, not the whole file. jQuery stays for Node-RED's own widgets and plugins (`typedInput`, `editableList`, `RED.popover`), jQuery objects Node-RED hands us, and admin API requests (Node-RED adds auth through `$.ajaxSetup`). See `agents/adr/0003-new-editor-code-avoids-jquery.md`.

### Server-side node pattern

`index.ts` follows the same steps every time (see `src/nodes/action/index.ts`):

1. `createNode(this, config)`, then `this.config = migrate(config)`.
2. Resolve the server config node with `getServerConfigNode(this.config.server)` and the shared client with `getHomeAssistant(serverConfigNode)`.
3. Build `Status` (`src/common/status/`), an `InputService` (declarative `NodeInputs` mapping `msg` props / config props / defaults, validated by a Joi schema), and `createControllerDependencies()` (`TypedInputService`, `JSONataService`, `NodeRedContextService`).
4. Instantiate a controller from `src/common/controllers/` (`InputOutputController`, `OutputController`, `SensorBaseController`, with mixins such as `ExposeAsMixin`, `SendSplitMixin`). Input errors go through `inputErrorHandler` (`src/common/errors/`).
5. Subscribe to connection/HA events with `ClientEvents` on `homeAssistant.eventBus` (`ClientEvent` in `homeAssistant/Websocket.ts`, `HaEvent` in `homeAssistant/index.ts`). `ClientEvents` removes listeners when the node closes.

The legacy JS classes (`src/nodes/BaseNode.js`, `EntityNode.js`, `EventsHaNode.js`) are still used by a few nodes (e.g. `entity/`). New code uses the TS controller pattern.

### Migrations

Each node's `migrations.ts` exports an ordered array of `{ version, up }`. `migrate()` brings a stored config up to the latest version on the server; the editor runs the same migrations (`src/editor/version.ts`). When you change a node's config shape, add a new migration version and a test in `test/unit/migrations/<node>.test.ts`; don't edit old migrations.

### Home Assistant layer (`src/homeAssistant/`)

`createHomeAssistantClient()` creates one `HomeAssistant` instance per server config node, cached in `homeAssistantConnections`. It wraps `Http.ts` (REST via axios) and `Websocket.ts` (home-assistant-js-websocket), with a shared `EventEmitter` event bus. `Websocket.ts` holds the in-memory entity states, registries (areas, devices, floors, labels, entities) and services. Recent work makes state snapshots lazy, so avoid patterns that force a full-state copy on hot paths (see `pnpm bench:states` and `docs/guide/development.md`).

The editor never talks to Home Assistant directly: it gets Home Assistant data only through two server-controlled, read-only channels: allowlisted admin routes (pull) and `homeassistant/<type>/<serverId>` comms topics published by `src/nodes/config-server/Comms.ts` (push). It never uses a generic proxy. Follow `agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md` when adding a Home Assistant resource to the editor.

### Custom integration (`src/common/integration/`)

Entity nodes (sensor, switch, button, number, select, text, time-entity...), device triggers/actions, sentence, webhook and update-config rely on the companion **Node-RED custom integration** running in Home Assistant. `Integration` and its subclasses (`EntityIntegration`, `BidirectionalEntityIntegration`, `SensorEntityIntegration`, ...) send `nodered/*` WebSocket messages (`MessageType`) to register or update entities. Entity and device config nodes (`entity-config`, `device-config`) hold the shared HA entity/device definition.

### Other shared pieces

- `src/common/services/IssueService/`: detects config problems in flows (per-node `issue-check.ts`) and pushes them to the editor sidebar.
- `src/common/services/StorageService/`: persisted per-node storage, exposed through `routes.ts`.
- `src/helpers/mustache.ts`, `TransformState.ts`, `ComparatorService.ts`: templating, state type coercion and the comparison operators that state/trigger nodes share.

## Tests

Vitest; layout under `test/`: `unit/` mirrors `src/` (`nodes/`, `common/`, `homeAssistant/`, `helpers/`, `migrations/`, `editor/`), `integration/` holds multi-component scenarios, and `performance/` holds the benchmarks. Reusable controller harnesses live in `test/helpers/` (`controllerTestHarness.ts`, `outputPropertiesHarness.ts`, `inputSchema.ts`); use them rather than building node mocks by hand. Mocks use `vitest-mock-extended` and `nock` for HTTP. CI runs the suite against several Node and Node-RED versions.

### Editor e2e (`test/e2e/`)

A `@playwright/test` suite against a real Node-RED that loads this package from `dist/`, so run `pnpm build` first. Husky and `pnpm test` skip it; the CI `editor-e2e` job runs it, split into two jobs. Browsers: `pnpm exec playwright install chromium`.

- Every node on a flow tab in `test/e2e/fixtures/*.json` gets the round-trip check (open, Done, config unchanged and flow clean), with empty and with seeded comms stores. To cover a node, add a fixture at its latest migration version, with every editor default.
- `seed.ts` holds the registry data for the seeded pass; fixtures should store its ids.
- `tray-check/` is a test-only node that hosts lib components in a real tray. Add each new component to it.

### Editor components package

`packages/editor-components/` (`@ha-websocket/editor-components`, private, ADR 0002) holds the Lit components. Root `pnpm test` runs only its Node unit tests (`*.spec.ts`); its Storybook and `*.e2e.spec.ts` browser projects run via `pnpm --filter @ha-websocket/editor-components test:browser`. `pnpm lint` covers it with package-scoped overrides in its `eslint.config.mjs`. See the package's own `CLAUDE.md`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `zachowj/node-red-contrib-home-assistant-websocket`; use the `gh` CLI. Large builds can use local markdown under `.scratch/<feature>/` (gitignored) instead, when asked. See `agents/issue-tracker.md`.

### Triage labels

Default roles mapped to this repo's existing labels (`needs-triage`, `waiting-for-response`, `wontfix`) plus `ready-for-agent` / `ready-for-human`. See `agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` at the repo root, and ADRs in `agents/adr/`. Read and write ADRs there even when a skill says `docs/adr/`; `docs/` is only the user-facing docs site. See `agents/domain.md`.
