# Coding standards

The rules that code in this repo follows, for contributors and reviewers. Each rule says where it applies. ADRs in `agents/adr/` give the reasons; this page lists the rules.

ESLint and Prettier enforce formatting, import order and lint rules (`pnpm lint`). They are not repeated here.

## Editor (browser) code

- **Build new UI with DOM APIs and the lib components** (`packages/editor-components`). Applies to new functions and blocks, and to any function or block a change rewrites: convert that one, not the whole file. A small addition inside an existing jQuery function can follow that function's style. jQuery stays for Node-RED's widgets and plugins (`typedInput`, `editableList`, `RED.popover`), jQuery objects Node-RED hands us, and admin API requests (`$.getJSON`, `$.ajax`), which get their auth from `$.ajaxSetup`. ([ADR 0003](agents/adr/0003-new-editor-code-avoids-jquery.md))
- **Get Home Assistant data only through an allowlisted admin route or a `homeassistant/<type>/<serverId>` comms topic.** Which routes this covers is set out in the ADR's [Scope](agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md#scope) section. ([ADR 0001](agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md))
- **Put text from Home Assistant or from the user into the page with `textContent`, attributes or Lit templates**, and encode it with `encodeURIComponent` when it goes into a URL. Applies to new and changed code that builds DOM, including names and keys that come from integrations.
- **Show a field only while its value has an effect.** A field that the node's other settings make it ignore is hidden, and keeps its value.
- **Converting a whole node editor** follows [docs/contributing/editor-components.md](docs/contributing/editor-components.md). Component code follows [packages/editor-components/AGENTS.md](packages/editor-components/AGENTS.md).

## Server (Node.js) code

- **Write new nodes, and nodes you rework, with the TypeScript controller pattern** described under "Server-side node pattern" in [AGENTS.md](AGENTS.md): `InputService` with a Joi schema, a controller from `src/common/controllers/`, `inputErrorHandler`, and `ClientEvents` for subscriptions.
- **Give every admin route a Node-RED permission check.** Routes covered by ADR 0001 check `server.read`. Routes that serve Node-RED's own data check `flows.read` to read and `flows.write` to change state, as the `runtimeConfig` and `storage` routes do.
- **Read entity states without copying the whole state map** on paths that run per message or per event. Check a change to state access with `pnpm bench:states`.
- **Name domain concepts with the terms in [GLOSSARY.md](GLOSSARY.md).** A concept that isn't there yet uses one name throughout the change.

## Config changes and migrations

- **Change a node's stored config shape only through a new migration version** in `packages/migrations/src/nodes/<node>.ts`, with a test in `test/unit/migrations/<node>.test.ts`. A migration that is in a stable release stays as it is; a beta is not a release, so until then it can still change. Adding an optional field with an editor default is still a new version.
- **Move the node's e2e fixtures in `test/e2e/fixtures/` to the new version**, with every editor default filled in.

## Tests

- **Build controller tests on the harnesses in `test/helpers/`** (`controllerTestHarness.ts`, `outputPropertiesHarness.ts`, `inputSchema.ts`). Mock with `vitest-mock-extended`, and HTTP with `nock`.
- **Give every node on a fixture flow tab the round-trip check:** a new node gets a fixture at its latest migration version, and a new lib component gets added to `tray-check/`.
- **Add a `check:ha` exception (`scripts/check-ha/exceptions.ts`) only after confirming that the field's widget can hold every value its selector allows**, such as a list for `multiple`. Otherwise fix the widget. The `reason` says why the difference is harmless.

## Docs and commits

- **Update `docs/node/<doc>.md` when a node's behaviour or options change.** It is the in-editor help panel as well as the docs site.
- **Write commits as [Conventional Commits](https://www.conventionalcommits.org).** release-please builds the version and changelog from them, so the type (`feat`, `fix`, `refactor`...) and scope should match what users will see.
- **Commit a raised minimum version as `feat:`, without `!`**, such as `feat: require Node.js 24`, so the release notes list it under Features. It covers Node.js, Node-RED, Home Assistant and the custom integration. What may be raised, and what needs a major release, is in [Supported Versions](docs/getting-started.md#supported-versions) (ADR 0007).

## Accepted patterns

Reviewers don't flag these as smells:

- `any` and `Record<string, any>` for Home Assistant payloads and node config (`@typescript-eslint/no-explicit-any` is off).
- jQuery covered by the exceptions above, and jQuery that a change leaves untouched.
- Smells already in the code that a change doesn't make worse.
