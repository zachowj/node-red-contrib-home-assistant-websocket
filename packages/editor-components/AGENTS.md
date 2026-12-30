# AGENTS.md

Instructions for AI coding agents working in this package.

## What this is

A library of Lit 3 web components (TypeScript, decorators) meant to run inside Node-RED node editor panels, mainly for Home Assistant–style condition editing. It is the private workspace package `@ha-websocket/editor-components` (ADR 0002): never published, it exports its TypeScript source and the editor's esbuild bundle includes it. Package manager: **pnpm**. Lint and format run from the repo root (`pnpm lint`, `pnpm lint:fix`) with package-scoped overrides in `eslint.config.mjs`.

## Commands

```bash
pnpm storybook             # dev Storybook on :6006 (main dev loop; there is no `pnpm start`)

pnpm test                  # unit project only (SKIP_BROWSER_TESTS=1), no Playwright needed; also runs in root `pnpm test`
pnpm test:storybook        # every story (and its play function) as a test in headless Chromium
pnpm test:e2e              # *.e2e.spec.ts in headless Chromium, Firefox and WebKit
BROWSERS=chromium pnpm test:e2e  # just the browsers named
pnpm test:browser          # all projects

# Single file / single test
pnpm exec vitest --run --project unit src/utils/condition-utils.spec.ts
pnpm exec vitest --run --project e2e src/components/NROutputProperties/NROutputProperties.e2e.spec.ts
pnpm exec vitest --run -t "test name substring"
```

Browser tests need `pnpm exec playwright install` (and on Linux `./scripts/install-playwright-deps.sh`). The repo's husky hooks run only the unit project.

## Test layout ([vitest.config.ts](vitest.config.ts))

There are three Vitest projects:

- **unit**: `src/utils/**/*.spec.ts`, run in Node, and `src/components/**/*.value.spec.ts`, which ask for jsdom with a `// @vitest-environment jsdom` comment.
- **storybook**: every story matched by `stories` in [.storybook/main.ts](.storybook/main.ts) is a test, and `play` functions run as assertions. Storybook 11 applies the preview annotations itself, so there is no setup file.
- **e2e**: `src/components/**/*.e2e.spec.ts`, run in Vitest browser mode with Playwright in Chromium, Firefox and WebKit. These tests mount the element directly (`document.createElement`, then `await el.updateComplete`) and query its `shadowRoot` (or, for the light-DOM `ha-ws-listbox`, the element itself). They do not use a Storybook server, and they must not import `@playwright/test`.

Component tests sit in the same folder as the component. `SKIP_BROWSER_TESTS=1` removes both browser projects.

## Writing stories

A story without a `play` function only checks that the story renders without throwing. Give a component you add or change stories that exercise it:

- Write one story for each distinct state, such as empty, disabled, error, or each value type, with realistic args.
- Give an interactive story a `play` function that drives the component and asserts the visible result. Import `expect`, `fn` and `waitFor` from `storybook/test`, and `Meta`/`StoryObj` from `@storybook/web-components-vite`, never from `@storybook/web-components`, which ESLint rejects.
- Assert events through an `fn()` arg. In `render`, forward the event detail to it, for example `@value-changed=${(e) => args.onValueChanged?.(e.detail)}`, then `expect(args.onValueChanged).toHaveBeenLastCalledWith(...)`.
- Keep the explicit `title` grouping: `Node-RED/…`, `Home Assistant/…`, or `Extended Components/…`.
- Never call a real service. Give a selector static `items` or the fake data source.

Shadow DOM changes how `play` functions query and type, because every component except `ha-ws-listbox` renders into a shadow root. Use the helpers in [src/test-helpers/play.ts](src/test-helpers/play.ts), which handle these cases (the file is excluded from the library build):

- `canvas.getByRole(...)` and other Testing Library queries do not pierce shadow roots. Use `host(canvasElement, tag)` for the element, then `shadow(el, selector)` / `shadowAll(el, selector)` inside it.
- `userEvent.clear()` fails inside a shadow root ("could not be focused"), because `document.activeElement` is the host element. Use `retype(userEvent, input, text)`, which types over a full selection.
- An `ha-ws-select` opens from the button in its shadow root, and its options exist only while it is open. Use `pick(userEvent, select, value)` and `selectButton(select)`.
- Text inside inline SVG icons counts toward `textContent`. Read the label element, not the whole option.
- Check that a new `play` function can fail: break the behavior it covers, run the story, and confirm it fails.

## Architecture

**Public surface.** [src/index.ts](src/index.ts) is the bundle entry point. It must re-export every public component class and type; `public-types.spec.ts` checks the types that public properties use. Node editors import one component's module at a time (`@ha-websocket/editor-components/components/<folder>/<file>`), so only what they use is bundled; see [docs/contributing/editor-components.md](../../docs/contributing/editor-components.md).

**Finding a component.** Each component's doc comment, above its class in `src/components/<folder>/<file>.ts`, describes its properties, keys and events. Read it before using or changing the component, and update it with the code. Build new UI on these:

- a list: `NREditableList`, or `HaStringList`, `HaEntityList` or `HaAttributeList` when the items are those (`NRRequiredList` is the base for a list of strings that can be `required`; `HaTagList` is the tags one); `HaRuleList` is get-entities'; `HaStateConstraintList` and `HaCustomOutputList` are trigger-state's, and the second wraps a list instead of extending it, to keep a port beside each item without it being in `value`; a field form list with a control per row: `HaListField`, which wraps it
- a form row: `FormRow`, which gives every row `stacked` and `bare`
- a dropdown, menu or popover: `NRSelect`, `NRMenu`, `AnchoredPopover`
- a text input with suggestions: `NRCombobox`; its options list: `NRListbox`, the one component that renders into light DOM, because IDREFs do not cross shadow roots
- a picker over registry data: `HaRegistrySelector`

**Shared shapes** of node config, such as `Constraint` and its enums, come from `@ha-websocket/migrations`, runtime values included: this package is only ever bundled, so the rule that server files go through `src/helpers/migrate.ts` (ADR 0004) is off here.

**One-node components.** Node editors only wire (ADR 0010), so view behaviour is a component here even when only one node uses it, such as `HaActionForm`, `HaActionImportDialog` and `HaDeviceForm` (which needs no `logic`). It imports nothing from the node: what the node's pure modules do (parsing, asking about its form) is passed in as a `logic` property, whose interface the component declares and documents, and results go back as events. Fields Node-RED binds by id stay in the light DOM: the node puts them in a slot, and the component finds them by a `data-*` attribute it documents (see `HaActionForm`). Its own strings are in the package's `locale.json`; labels the node's form shares are passed in already translated.

**Dialogs** open with `openDialog` from [src/utils/open-dialog.ts](src/utils/open-dialog.ts), exported as `./open-dialog`; `whenNoDialog` there only knows the dialogs opened that way.

**Home Assistant data** reaches components only through the registered `HaDataSource` ([src/data/ha-data-source.ts](src/data/ha-data-source.ts)). The editor registers its implementation over the comms stores at startup ([src/editor/haDataSource.ts](../../src/editor/haDataSource.ts)); tests and stories use [src/test-helpers/fake-ha-data-source.ts](src/test-helpers/fake-ha-data-source.ts). Components never fetch from Home Assistant. Tags are asked for with the source's `load`, and read with `get` once its subscribers are told. What isn't kept at all, such as translations and a device's triggers and actions, is a method that returns a promise; drop an answer that a newer request has overtaken (see `HaDeviceForm`). A component that shows that data takes the server as a `serverId` property (`server-id` attribute) and passes it down to its children, list rows through `renderItem`'s `serverId` argument: `ha.setup` sets it on the elements in the light DOM only, of a node's tray or a config node's dialog. An element that only has to update when a server's data changes adds a `ServerDataController` ([src/utils/server-data.ts](src/utils/server-data.ts)).

**Condition tree.** Data lives in [src/utils/condition-utils.ts](src/utils/condition-utils.ts) as `ConditionNode` (`LogicalCondition | BaseCondition`), and nodes are addressed by index paths. Internally every node has an `id`: call `ensureIds` on input and `removeIds` before emitting. Do not mutate the tree in place. Use the immutable helpers (`getConditionAtPath`, `appendCondition`, `insertConditionAfterPath`, `moveCondition`, `deleteConditionAtPath`, `updateConditionAtPath`, `cloneCondition`, `getLogicalGroupAtPath`).

**Node-RED integration.** All `RED.*` access goes through `getRed()` in [src/utils/red.ts](src/utils/red.ts); nothing else reads `window.RED`. Its types list the allowlisted members, so adding one is a deliberate change; at runtime only the top-level keys are filtered. It returns `undefined` without `RED`, so chain optionally. Home Assistant data never comes through it. `NRTypedInput.setSettings()` writes `RED.settings`. Storybook mocks these globals in [.storybook/preview.ts](.storybook/preview.ts), including toolbar-switchable context-store presets.

**Translation.** Components translate only their own chrome, with `t(key, args)` from [src/utils/translate.ts](src/utils/translate.ts), never `RED._`. Strings are plain text and live in [src/locale.json](src/locale.json) under `editor-components.*`, which the root build merges into the package's `…/all` namespace. A key with a Node-RED core equivalent also goes in `CORE_KEY_MAP`. Node editors pass node-specific labels as already-translated props or attributes (`data-i18n="[label]key"` in `editor.html`); a component never takes a translation key as a prop. So that markup can set them up, keep `label` an observed attribute, and fixed lists such as `types` JSON attributes. Storybook and the e2e tests install an en-US `RED._` mock; unit tests assert on keys.

**The value contract.** Every value component follows it, so that opening a node editor and pressing Done changes nothing:

- No events during init or when the node editor sets a property. `value-changed` means the user did it.
- A stored `type` or `value` is never rewritten except by the user, also when `types` changes. An unknown type shows as an "unavailable" entry with a plain text value; a value that isn't among the options is kept.
- Extend `ValueElementMixin` ([src/utils/value-element.ts](src/utils/value-element.ts)) for `value`, so that one set before the element is defined isn't lost. A whole form (HaEntityConfigForm, HaDeviceFields) may instead write its own accessors and call `upgradeProperties` for the same reason.
- Test it in a `*.value.spec.ts` beside the component: these run in jsdom, in the unit project.

**Public API conventions.**

- A component never calls `RED.notify`: it fires `ha-ws-notify` `{message, type}` with `notify` from [src/utils/notify.ts](src/utils/notify.ts), and the editor shows it.
- Events are `CustomEvent`s with `bubbles: true, composed: true`, documented with `@fires`. A form control fires `value-changed` `{value}` (`{type, value}` from NRTypedInput), then a plain `change` `Event` (bubbles, not composed), which Node-RED revalidates a bound field on. The list components (NREditableList, NROutputProperties, HaTargetList) and the whole forms (HaEntityConfigForm, HaDeviceFields) fire `change` `{value}` instead, and stop their rows' own events.
- The conditions editors expose `getValues()`/`setValues()` and a `value` getter and setter for jQuery `.val()` compatibility. The setter accepts a JSON string or an array.
- Use `@property()` for external API and `@state()` for UI-only state. Tags are kebab-case and classes are PascalCase.
- `disconnectedCallback` must remove listeners and destroy Sortable instances. When Sortable moves DOM nodes that Lit renders, remove the moved node (`evt.item?.remove()`) and let Lit re-render from data.

**Theming.** Components style themselves only through CSS custom properties. The fallback chain is `--nrwc-*` → `--red-ui-*` (Node-RED's own tokens) → a hardcoded default. All of these mappings live in [src/styles/nrwc-variables.css](src/styles/nrwc-variables.css), which is distributed as `./styles`. Inside a component's styles, use `var(--nrwc-..., fallback)` and don't hardcode colors. Storybook loads `.storybook/node-red-theme.css` to imitate the Node-RED editor. Icons are inline SVG strings: Node-RED's type icons in `NR_TYPE_ICONS` and Font Awesome 4.7 glyphs in `FA_ICONS` ([src/utils/fa-icons.ts](src/utils/fa-icons.ts)). Don't use `fa` classes in a template: document stylesheets don't reach into a shadow root, and copying them in made every edit tray slow to open. To add a glyph, copy its outline from Node-RED's `fontawesome-webfont.svg` the same way. The exception is `HaIssueList`: a node's icon can be any Font Awesome glyph, so it shows the character in the page's `FontAwesome` font, which does reach into a shadow root.
