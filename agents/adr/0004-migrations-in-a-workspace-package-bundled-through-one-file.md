# Migrations live in a private workspace package, bundled through one server file

Every node's migrations, `migrate()`, `getCurrentVersion()` and the definitions they need live in a private pnpm workspace package, `packages/migrations/` (`@ha-websocket/migrations`): source TypeScript, no build step, no dependencies, as in [ADR 0002](0002-editor-components-as-workspace-package.md). The server source re-exports the moved definitions, and dependencies only point from `src/` to the package.

`build.mjs` transpiles server files one by one, and the package is never published, so the built server can't load it by name. `src/helpers/migrate.ts` is therefore `export * from '@ha-websocket/migrations'`, and it is the one server file built with `bundle: true`. All other server code takes runtime values through it (`import type` from the package is fine anywhere). A lint rule enforces this, because nothing else would: the workspace link exists inside the repo, so tests and e2e would pass with a leaked import that fails after publishing.

## Why

- **The server, the editor and the docs site run the same migrations.** The docs site's Scrubber upgrades flows in the browser, and it can't reach into `src/`, which assumes Node-RED and Node.js.
- **The published package gains no dependency.**

## Rejected

- **Bundling the whole server.** It would change all of `dist/` for an unrelated reason.
- **Publishing the package to npm.** A new runtime dependency and release work, as in ADR 0002.
