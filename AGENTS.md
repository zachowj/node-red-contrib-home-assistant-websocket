# AGENTS.md

Instructions for AI coding agents working in this repository. This is the one place to write them: each `CLAUDE.md` only imports the `AGENTS.md` beside it.

## Project

A Node-RED node package (`node-red-contrib-home-assistant-websocket`) that talks to Home Assistant over WebSocket and REST. Requirements: Node.js >= 22, Node-RED >= 4.0.0, Home Assistant >= 2026.4, Node-RED custom integration >= 5.1.0 for the nodes that use it. Use **pnpm** (version pinned in `packageManager`), not npm.

## Commands

```bash
corepack enable pnpm    # first time only
pnpm install
./scripts/setup.sh      # first time only: creates ./.node-red for `pnpm dev`
pnpm build              # node build.mjs build -> dist/
pnpm locales:merge      # regenerate locales/en-US/index.json from every locale.json
pnpm locales:check      # list each language's missing, leftover and mismatched strings
pnpm locales:prune      # remove translations whose placeholders or tags no longer match English
pnpm dev                # watch + Node-RED at :1880, browser-sync reload at :3000
pnpm test               # vitest --run (all tests); failures are appended to test-logs/vitest-failures.log
pnpm vitest run test/unit/nodes/action          # one directory
pnpm vitest run test/unit/helpers/url.test.ts -t "name"   # one file / one test
pnpm test:coverage
pnpm coverage:patch [base]   # changed lines Codecov will report as uncovered (runs both coverage suites, Chromium for editor-components; base defaults to origin/main)
pnpm test:browser       # lib browser tests, then build, then the editor e2e suite
pnpm test:e2e           # editor e2e only (needs a fresh `pnpm build`), Node-RED 5
pnpm test:e2e <spec> -g "<test name>"   # one e2e spec or test (fresh `pnpm build` first; the full suite takes about 7 minutes)
pnpm bench:states       # state-map benchmarks (test/performance)
pnpm profile:states [ref...]   # Node-RED CPU spent on state updates, per ref (`.`, `pr/<number>`, any git ref; default origin/main and the working tree); a little over a minute; run it alone, and read a PR's diff first, since its code runs here
pnpm check:ha           # check the action form's values against a Home Assistant image (Docker): every shipped field, and calls to a throwaway container; --latest, --layer selector|service; takes about 5 minutes; CI runs it weekly with --latest; known differences in scripts/check-ha/exceptions.ts, per-field samples and undeclared required fields in field-samples.ts
pnpm check:wire         # package and custom integration together on a Home Assistant image (Docker), through a restart; --package <ref|version>, --integration <repo>, --integration-ref <ref>; run it after a wire protocol change, with each side old
pnpm tray-shot [--ref <git ref>] [--seeded] [--dark] [--open <selector>] <node id>...   # build, then save a PNG of each fixture node's edit tray, config nodes included (test-results/tray-shots/)
pnpm ui-shot [--ref <git ref>] [--dark] <script>   # the same for anything else: a script sets up a dialog or the sidebar and calls shot(name, element?); see scripts/ui-shot.sh
pnpm typecheck          # tsc over server, editor, packages and scripts; test files are not covered
pnpm lint               # typecheck + eslint + prettier --check
pnpm lint:fix
pnpm docs:dev           # VuePress docs site in docs/
pnpm docs:integration   # copy hass-node-red docs into docs/custom-integration (gitignored); optional arg: local checkout path
```

Before each commit, husky runs lint-staged: `eslint --fix`, prettier, and `vitest related` on the staged files. It checks the commit message the way release-please reads it (`fixup!` and `WIP` commits pass). Before each push it runs `pnpm run lint` and `pnpm run test`. Commit without `--no-verify`: a failing hook is a failing check. Commits follow Conventional Commits (release-please builds the changelog and versions from them).

Before you push a pull request branch, run `pnpm coverage:patch` and cover the lines it reports.

When you open a pull request, write its body from `.github/PULL_REQUEST_TEMPLATE.md` (`gh pr create --body` skips it) and delete the sections that don't apply. Under Testing, list only what was actually run. For an editor UI change, attach before and after screenshots (`pnpm tray-shot`, with `--ref origin/main` for the before) with `--attach './shot.png#alt text'` on `gh pr create` or `gh pr edit`. The title and every commit message must be Conventional Commits, with `!` for a breaking change (not one to an alpha or beta node, ADR 0014): a squash merge uses the title, a rebase merge the commits. CI fails on a bad title and only warns on a bad commit message.

## Coding standards

Before writing or reviewing code, read `CODING_STANDARDS.md`: the rules for editor code (jQuery, Home Assistant data, escaping), server nodes, migrations, tests, docs and commits, and the patterns reviewers accept.

## Architecture

### Node-RED's editor

To learn what a `RED.*` call really does, read `node_modules/.pnpm/@node-red+editor-client@*/node_modules/@node-red/editor-client/public/red/red.js`: the package ships no other source.

### Two runtimes, two tsconfigs

- **Server (Node.js)**: `src/index.ts` is the Node-RED entry point (`dist/index.js`). It registers every node type from a `Record<NodeType, ...>` map and creates HTTP admin routes (`src/routes.ts`). Compiled with `tsconfig.json`, which excludes all editor code.
- **Editor (browser)**: `src/editor.ts` imports each node's `editor.ts` / `editor/index.ts` plus shared editor code in `src/editor/`. Compiled with `tsconfig.editor.json`; no Node APIs. It uses the DOM and the lib components; jQuery is only in `src/editor/node-red/`, the functions for what Node-RED offers only through jQuery (ADR 0008).

`build.mjs` (esbuild, Sass, cheerio, markdown-it) bundles the editor JS, compiles each node's `editor.scss`, merges each node's `editor.html`, and **renders `docs/node/<doc>.md` into the node's in-editor help panel**. The `nodeMap` in `build.mjs` maps each node directory to its doc file and Node-RED type string (e.g. `action` -> `api-call-service`, `events-state` -> `server-state-changed`). Directory names and Node-RED type names often differ; the source of truth is `NodeType` in `packages/migrations/src/const.ts`.

English text is edited only in the `locale.json` files beside the code. `locales/en-US/index.json` is generated from them (`agents/adr/0009`): after changing one, run `pnpm locales:merge` and commit the result. `pnpm dev` does this by itself; `pnpm build` ships the committed file.

### Adding or changing a node

A node in `src/nodes/<name>/` usually has: `index.ts` (registration), a `*Controller.ts`, `editor.ts` or `editor/`, `editor.html`, `editor.scss`, `locale.json`, and sometimes `issue-check.ts`. Its migrations live in the migrations package (below). A new node must be wired into: `NodeType` (`packages/migrations/src/const.ts`), the map in `src/index.ts`, `src/editor.ts`, `packages/migrations/src/migrate.ts`, `nodeMap` in `build.mjs`, and `docs/node/`.

### Server-side node pattern

`index.ts` follows the same steps every time (see `src/nodes/action/index.ts`):

1. `createNode(this, config)`, then `this.config = migrate(config)`.
2. Resolve the server config node with `getServerConfigNode(this.config.server)` and the shared client with `getHomeAssistant(serverConfigNode)`.
3. Build `Status` (`src/common/status/`), an `InputService` (declarative `NodeInputs` mapping `msg` props / config props / defaults, validated by a Joi schema), and `createControllerDependencies()` (`TypedInputService`, `JSONataService`, `NodeRedContextService`).
4. Instantiate a controller from `src/common/controllers/` (`InputOutputController`, `OutputController`, `SensorBaseController`, with mixins such as `SendSplitMixin`). An exposed node (`GLOSSARY.md`) builds one `ExposedNode` (`src/common/exposedNode/`), which owns its `ClientEvents`, status and enabled state, and passes it to its controller, usually an `ExposedOutputController`. Input errors go through `inputErrorHandler` (`src/common/errors/`).
5. Subscribe to connection/HA events with `ClientEvents` on `homeAssistant.eventBus` (`ClientEvent` in `homeAssistant/Websocket.ts`, `HaEvent` in `homeAssistant/index.ts`). `ClientEvents` removes listeners when the node closes.

`ha-entity` (`src/nodes/entity/`) is a retired node: a stub that only reports an error.

### Migrations

`packages/migrations/` (`@ha-websocket/migrations`, private, ADR 0004) holds every node's migrations (`packages/migrations/src/nodes/<name>.ts`), `migrate()`, `getCurrentVersion()` and the definitions they need, which `src/` re-exports. Server code takes runtime values from it only through `src/helpers/migrate.ts`, the one bundled server file (lint enforces this; `import type` is fine anywhere). It has no DOM, Node or `RED` access; `pnpm lint` type-checks it.

Each of those files exports an ordered array of `{ version, up }`. `migrate()` brings a stored config up to the latest version on the server; the editor runs the same migrations (`src/editor/version.ts`).

### Home Assistant layer (`src/homeAssistant/`)

`createHomeAssistantClient()` creates one `HomeAssistant` instance per server config node, cached in `homeAssistantConnections`. It wraps `Http.ts` (REST via axios) and `Websocket.ts` (home-assistant-js-websocket), with a shared `EventEmitter` event bus. `Websocket.ts` holds the in-memory entity states, registries (areas, devices, floors, labels, entities) and services.

The editor never talks to Home Assistant directly: it gets Home Assistant data only through two server-controlled, read-only channels: allowlisted admin routes (pull) and `homeassistant/<type>/<serverId>` comms topics published by `src/nodes/config-server/Comms.ts` (push). It never uses a generic proxy. Follow `agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md` when adding a Home Assistant resource to the editor.

### Custom integration (`src/common/integration/`)

Entity nodes (sensor, switch, button, number, select, text, time-entity...), device triggers/actions, sentence, webhook and update-config rely on the companion **Node-RED custom integration** running in Home Assistant. `Integration` and its subclasses (`EntityIntegration`, `BidirectionalEntityIntegration`, `SensorEntityIntegration`, ...) send `nodered/*` WebSocket messages (`MessageType`) to register or update entities. Entity and device config nodes (`entity-config`, `device-config`) hold the shared HA entity/device definition.

### Other shared pieces

- `src/common/services/IssueService/`: detects config problems in flows (per-node `issue-check.ts`) and pushes them to the editor sidebar.
- `src/common/services/StorageService/`: persisted per-node storage, exposed through `routes.ts`.
- `src/helpers/mustache.ts`, `src/common/TransformState.ts`, `src/common/services/ComparatorService.ts`: templating, state type coercion and the comparison operators that state/trigger nodes share.

## Tests

Vitest; layout under `test/`: `unit/` mirrors `src/` (`nodes/`, `common/`, `homeAssistant/`, `helpers/`, `migrations/`, `editor/`), `integration/` holds multi-component scenarios, and `performance/` holds the benchmarks. Reusable controller harnesses live in `test/helpers/` (`controllerTestHarness.ts`, `outputPropertiesHarness.ts`, `inputSchema.ts`). Mocks use `vitest-mock-extended` and `nock` for HTTP. CI runs the suite against several Node and Node-RED versions.

### Editor e2e (`test/e2e/`)

A `@playwright/test` suite against a real Node-RED that loads this package from `dist/`, so run `pnpm build` first. Husky and `pnpm test` skip it; the CI `editor-e2e` job runs it, split into two jobs. Browsers: `pnpm exec playwright install chromium`. With `git config e2e.remote <ssh host>` set, a `pnpm test:e2e` that would wait for another browser suite on this machine builds and runs on that one instead (`E2E_REMOTE`; see `scripts/e2e.mjs`).

- Every node on a flow tab in `test/e2e/fixtures/*.json` gets the round-trip check (open, Done, config unchanged and flow clean), with empty and with seeded comms stores. To cover a node, add a fixture at its latest migration version, with every editor default.
- `seed.ts` holds the registry data for the seeded pass; fixtures should store its ids.
- The shared Node-RED is never deployed to. A test of what a deploy does starts its own with `helpers/nodeRed.ts`, as `deploy.spec.ts` does.
- `tray-check/` is a test-only node that hosts lib components in a real tray. Add each new component to it.
- To see a layout you changed, run `pnpm tray-shot` and Read the PNG. The seed's `light.turn_on` has no fields, so to see an action field form add the fields you need to `seed.ts`.

### Editor components package

`packages/editor-components/` (`@ha-websocket/editor-components`, private, ADR 0002) holds the Lit components. Root `pnpm test` runs only its Node unit tests (`*.spec.ts`); its Storybook and `*.e2e.spec.ts` browser projects run via `pnpm --filter @ha-websocket/editor-components test:browser`. `pnpm lint` covers it with package-scoped overrides in its `eslint.config.mjs`. Before working in the package, read [its `AGENTS.md`](packages/editor-components/AGENTS.md).

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `zachowj/node-red-contrib-home-assistant-websocket`; use the `gh` CLI. Large builds can use local markdown under `.scratch/<feature>/` (gitignored) instead, when asked. See `agents/issue-tracker.md`.

Before you start work on a GitHub issue, check its assignees. If someone else is assigned, stop and tell the user. If nobody is, claim it by commenting `/take` (nothing else in the comment), which works without write access.

### Triage labels

Default roles mapped to this repo's existing labels (`needs-triage`, `needs-info`, `wontfix`) plus `ready-for-agent` / `ready-for-human`. See `agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` at the repo root, and ADRs in `agents/adr/`. Read and write ADRs there even when a skill says `docs/adr/`; `docs/` is only the user-facing docs site. See `agents/domain.md`.
