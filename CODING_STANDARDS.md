# Coding standards

The rules that code in this repo follows, for contributors and reviewers. Each rule says where it applies. ADRs in `agents/adr/` give the reasons; this page lists the rules.

ESLint and Prettier enforce formatting, import order and lint rules (`pnpm lint`). They are not repeated here.

## Editor (browser) code

- **Use the DOM and the lib components** (`packages/editor-components`), and jQuery only in `src/editor/node-red/`. That folder has a function for each thing Node-RED offers only through jQuery: `onFieldChange`, `bindShowWhen` and `followFields` for fields Node-RED fills (`addEventListener` misses the changes it triggers), `createCodeEditor`, `adminGet`, `adminGetText` and `adminPost` for admin API requests (`fetch` misses the auth token), and `addSidebarTab`. They take and return plain elements, values and promises. ESLint enforces this. ([ADR 0008](agents/adr/0008-editor-uses-jquery-only-in-its-node-red-wrapper.md))
- **A node editor only wires.** No DOM, templates, listeners or view logic in a node's `editor.ts` or `editor*` files: put them in `editor.html`, a lib component, `editorRules.ts`, `editorSave.ts` or a shared helper of `src/editor/`. ESLint enforces this, with no exceptions. ([ADR 0010](agents/adr/0010-node-editors-only-wire.md))
- **Get Home Assistant data only through an allowlisted admin route or a `homeassistant/<type>/<serverId>` comms topic.** Which routes this covers is set out in the ADR's [Scope](agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md#scope) section. ([ADR 0001](agents/adr/0001-editor-home-assistant-data-through-allowlisted-routes.md))
- **Put text from Home Assistant or from the user into the page with `textContent`, attributes or Lit templates**, and encode it with `encodeURIComponent` when it goes into a URL. Applies to new and changed code that builds DOM, including names and keys that come from integrations.
- **Show a field only while its value has an effect.** A field that the node's other settings make it ignore is hidden, and keeps its value.
- **Text set in `oneditprepare` goes on an element without `data-i18n`.** Node-RED translates the tray afterwards and overwrites it.
- **Take editor text from a `locale.json` string.** `pnpm lint` flags literals in editor code and Lit templates, and `test/unit/hardcoded-text/` flags node HTML without `data-i18n`. A name of code or data that stays English goes in `scripts/hardcoded-text/exceptions.mjs` with a reason. Neither check follows a string passed through a variable, so review those by eye.
- **Writing a node editor** follows [docs/contributing/editor-components.md](docs/contributing/editor-components.md). Component code follows [packages/editor-components/AGENTS.md](packages/editor-components/AGENTS.md).

## Server (Node.js) code

- **Write new nodes, and nodes you rework, with the TypeScript controller pattern** described under "Server-side node pattern" in [AGENTS.md](AGENTS.md): `InputService` with a Joi schema, a controller from `src/common/controllers/`, `inputErrorHandler`, and `ClientEvents` for subscriptions.
- **Give every admin route a Node-RED permission check.** Routes covered by ADR 0001 check `server.read`. Routes that serve Node-RED's own data check `flows.read` to read and `flows.write` to change state, as the `runtimeConfig` and `storage` routes do.
- **Read entity states without copying the whole state map** on paths that run per message or per event. Check a change to state access with `pnpm bench:states`.
- **Name domain concepts with the terms in [GLOSSARY.md](GLOSSARY.md).** A concept that isn't there yet uses one name throughout the change.

## Config changes and migrations

- **Change a node's stored config shape only through a new migration version** in `packages/migrations/src/nodes/<node>.ts`, with a test in `test/unit/migrations/<node>.test.ts`. A migration that is in a stable release stays as it is; a beta is not a release, so until then it can still change. Adding an optional field with an editor default is still a new version.
- **Move the node's e2e fixtures in `test/e2e/fixtures/` to the new version**, with every editor default filled in.

## Tests

- **Cover an editor change that adds, moves or rewrites nodes through `RED` with an e2e test against the real Node-RED.** A fake `RED` only repeats what its author believed `RED` does.

- **Build controller tests on the harnesses in `test/helpers/`** (`controllerTestHarness.ts`, `outputPropertiesHarness.ts`, `inputSchema.ts`). Mock with `vitest-mock-extended`, and HTTP with `nock`.
- **Give every node on a fixture flow tab the round-trip check:** a new node gets a fixture at its latest migration version, and a new lib component gets added to `tray-check/`.
- **Add a `check:ha` exception (`scripts/check-ha/exceptions.ts`) only after confirming that the field's widget can hold every value its selector allows**, such as a list for `multiple`. Otherwise fix the widget. The `reason` says why the difference is harmless.

## Docs and commits

- **Edit English text in a `locale.json`, never in `locales/en-US/index.json`,** which is generated: run `pnpm locales:merge` and commit both. If you change a string's `__placeholders__` or HTML tags, also run `pnpm locales:prune`; its translations then show in English.
- **Give a label that more than one node uses one key,** in `home-assistant.common` (`src/common/locale.json`), or in `editor-components.common` when a lib component shows it too. Words that match in English but not in sense keep their own keys. A key that code builds at run time is listed in `test/unit/i18nLocales.test.ts`, which fails on an unused string.
- **Update `docs/node/<doc>.md` when a node's behaviour or options change.** It is the in-editor help panel as well as the docs site.
- **Write commits as [Conventional Commits](https://www.conventionalcommits.org).** release-please builds the version and changelog from them, so the type (`feat`, `fix`, `refactor`...) and scope should match what users will see.
- **Give a change users can see its own `fix` or `feat` commit**, also when it comes up during a refactor. A `refactor` commit is left out of the release notes.
- **Commit a new wire protocol capability as `feat:`,** even when users see no change yet.
- **Commit a raised minimum version as `feat:`, without `!`**, such as `feat: require Node.js 24`, so the release notes list it under Features. It covers Node.js, Node-RED, Home Assistant and the custom integration. What may be raised, and what needs a major release, is in [Supported Versions](docs/getting-started.md#supported-versions) (ADR 0007).
- **Commit a breaking change to an alpha or beta node without `!` or a `BREAKING CHANGE` footer**, either of which makes release-please raise the major version. Say it is breaking in the subject, such as `feat(device): breaking beta change, rename the capability field`, so the release notes show it (ADR 0014). This applies from 1.0.0.

## Accepted patterns

Reviewers don't flag these as smells:

- `any` and `Record<string, any>` for Home Assistant payloads and node config (`@typescript-eslint/no-explicit-any` is off).
- jQuery in `src/editor/node-red/`.
- Smells already in the code that a change doesn't make worse.
