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

**Public surface.** [src/index.ts](src/index.ts) is the bundle entry point. It must re-export every public component class and type. Node editors import one component's module at a time (`@ha-websocket/editor-components/components/<folder>/<file>`), so only what they use is bundled; see [docs/contributing/editor-components.md](../../docs/contributing/editor-components.md).

**Component composition.** The outer component nests the others:

- `ha-ws-conditions-node-editor` (HaConditionsNodeEditor): a list of outputs, each a native `<details>` panel. Each output has a title, a condition tree, and an output mode. In custom mode it adds an `ha-ws-output-properties` list.
- `ha-ws-conditions-editor` (HaConditionsEditor, about 2.2k lines): a recursive tree editor for and/or/not condition groups. It supports Sortable.js drag and drop between groups and one `ha-ws-menu` shared by its ⋮ buttons and Add Condition buttons. It edits the events-state condition tree as stored. Condition types are schema-driven ([src/utils/condition-types.ts](src/utils/condition-types.ts)): a `ConditionType` with `fields` (`select`, `entity`, `property`, `typed-property`, `comparison` = operator, values and cast, `expression`). Each instance takes its own `conditionTypes` (built-in names `entity`, `context`, `jsonata`, or full types) and `valueTypes`; `server-id` feeds the entity picker and property suggestions. `isValidConditions(root, types)` is the shape check for a node editor's validation.
- `ha-ws-typed-input` (NRTypedInput): a reimplementation of Node-RED's jQuery `typedInput`. Its value types are str/num/bool/json/jsonata/msg/flow/global/env/node/etc. Types with completions render an `ha-ws-combobox`.
- `ha-ws-combobox` (NRCombobox): an inline text input with suggestions from a `search` function. Any text is a valid value; it commits on a pick, Enter, Tab or blur.
- `ha-ws-property-combobox` (HaPropertyCombobox): a form row around the combobox that suggests entity property paths, from the `HaDataSource` for `server-id` (of one entity with `entity-id`) or from `items`, which can have a name next to their value.
- `ha-ws-number-field` (NRNumberField, with the other form rows): a native number input row; a stored value it can't show is kept in a text input.
- `ha-ws-menu` (NRMenu): a menu of actions on the anchored popover (`ha-ws-anchored-popover`, which it extends). It takes its name from the trigger and owns the trigger's `aria-expanded`/`aria-controls`.
- `ha-ws-editable-list` (NREditableList): the generic add/remove/reorder list; build new lists on it. Rows come from `renderItem(item, index, update)` and render into its shadow root; `createItem` makes a new row's item, `addButtons` gives one button per kind of item, or `addMenu` one button that opens a menu of them and focuses the new row (`focus-new-row` does so for the other buttons). Sorting uses Sortable.js on a drag handle, or Alt+Up/Down on it. `value` is the array; row keys are internal. The node editor sets `error` to show a message under the list and mark it invalid (`requireItems` in [src/editor/required-field.ts](../../src/editor/required-field.ts) does so while it has no non-blank string).
- `ha-ws-text-list` (HaTextList) and `ha-ws-media-list` (HaMediaList): the field form's lists for a text and a media selector with `multiple`, a text or media field per row on `ha-ws-editable-list`. With `suggest`, each text row is an `ha-ws-property-combobox` over `items`. Both extend `HaListField`, which keeps a stored value as it is until the user edits the list.
- `ha-ws-output-properties` (NROutputProperties): a node's output properties on `ha-ws-editable-list`. `value` is the stored `{property, propertyType, value, valueType}` array; `valueTypes` takes custom types as full type objects.
- `ha-ws-target-list` (HaTargetList): a node's targets on `ha-ws-editable-list`, with registry selector rows and substring/regex rows that preview their matches (in the internal `ha-ws-entity-matches`, a `readonly` listbox). With `add-menu` it has one Add target button that opens a menu of the kinds `allowedIds` leaves (one kind left is its own Add button, none a disabled one) and focuses the new row. `value` is the stored `{entity: [], regex: [], …}` object; `cleanTargets` is what `oneditsave` writes.
- `ha-ws-listbox` (NRListbox): the virtualized listbox primitive, driven by the arrow keys itself or, with `virtual-focus`, by an owning text input through `aria-activedescendant`. Unlike the other components it renders into light DOM, because IDREFs do not cross shadow roots. Render the input and the listbox in the same tree.
- `ha-ws-select` (NRSelect): a button that opens an `ha-ws-listbox` in an `ha-ws-anchored-popover`. It and the HA selectors are the leaf inputs.
- `ha-ws-entity-selector`, on the `HaRegistrySelector` base class: a form row holding a picker (a field button, and a popover with a search input and a virtual-focus `ha-ws-listbox`), with a row per id (its own picker, a remove button) and, when `multiple`, an empty row below them that adds the next (no add button). `ha-ws-device-selector`, `-area-`, `-floor-`, `-label-` and `-action-selector` are the same picker over other kinds of data. Given a `server-id`, a selector reads the registered `HaDataSource` ([src/data/ha-data-source.ts](src/data/ha-data-source.ts)) and follows its changes; `items` gives a static list instead. `stacked` (any form row) puts the label above the field; `bare` (also any form row) hides it, for a control beside others or in a list row; `freeform` marks no value "not found".
- **Home Assistant data** reaches selectors only through that one source. The editor registers its implementation over the comms stores at startup ([src/editor/haDataSource.ts](../../src/editor/haDataSource.ts)); tests and stories use [src/test-helpers/fake-ha-data-source.ts](src/test-helpers/fake-ha-data-source.ts). Components never fetch from Home Assistant.

**Condition tree.** Data lives in [src/utils/condition-utils.ts](src/utils/condition-utils.ts) as `ConditionNode` (`LogicalCondition | BaseCondition`), and nodes are addressed by index paths. Internally every node has an `id`: call `ensureIds` on input and `removeIds` before emitting. Do not mutate the tree in place. Use the immutable helpers (`getConditionAtPath`, `insertConditionAtPath`, `insertConditionAfterPath`, `deleteConditionAtPath`, `updateConditionAtPath`, `cloneCondition`, `getLogicalGroupAtPath`).

**Node-RED integration.** All `RED.*` access goes through `getRed()` in [src/utils/red.ts](src/utils/red.ts); nothing else reads `window.RED`. Its types list the allowlisted members, so adding one is a deliberate change; at runtime only the top-level keys are filtered. It returns `undefined` without `RED`, so chain optionally. Home Assistant data never comes through it. `NRTypedInput.setSettings()` writes `RED.settings`. Storybook mocks these globals in [.storybook/preview.ts](.storybook/preview.ts), including toolbar-switchable context-store presets.

**Translation.** Components translate only their own chrome, with `t(key, args)` from [src/utils/translate.ts](src/utils/translate.ts), never `RED._`. Strings are plain text and live in [src/locale.json](src/locale.json) under `editor-components.*`, which the root build merges into the package's `…/all` namespace. A key with a Node-RED core equivalent also goes in `CORE_KEY_MAP`. Node editors pass node-specific labels as already-translated props; a component never takes a translation key as a prop. Storybook and the e2e tests install an en-US `RED._` mock; unit tests assert on keys.

**The value contract.** Every value component follows it, so that opening a node editor and pressing Done changes nothing:

- No events during init or when the node editor sets a property. `value-changed` means the user did it.
- A stored `type` or `value` is never rewritten except by the user, also when `types` changes. An unknown type shows as an "unavailable" entry with a plain text value; a value that isn't among the options is kept.
- Extend `ValueElementMixin` ([src/utils/value-element.ts](src/utils/value-element.ts)) for `value`, so that one set before the element is defined isn't lost.
- Test it in a `*.value.spec.ts` beside the component: these run in jsdom, in the unit project.

**Public API conventions.**

- Events are `CustomEvent`s with `bubbles: true, composed: true`:
  - `conditions-changed` `{conditions}` (IDs stripped)
  - `value-changed` `{type, value}` from NRTypedInput and `{value}` from the combobox, the select, the number field, the property combobox, the selectors (an array from a `multiple` selector), the text list and the media list (an array from both)
  - `outputs-changed`
  - a plain `change` `Event` (bubbles, not composed), on user input only, from NRTypedInput, the number field, the property combobox, the selectors, the text list and the media list: what Node-RED revalidates a bound field on
  - `option-select` `{value, index}` from the listbox
  - `menu-select` `{value}` from the menu, before its `popover-close`
  - `change` `{value}` from NREditableList (the `change` and `value-changed` events of its rows are stopped there)
  - `change` `{value}` from NROutputProperties (its list's event)
  - `change` `{value}` from HaTargetList (the grouped object)
  - `popover-close` from AnchoredPopover when it dismisses itself
  - internal `nr-conditions-dragstart`/`dragend`
- The conditions editors expose `getValues()`/`setValues()` and a `value` getter and setter for jQuery `.val()` compatibility. The setter accepts a JSON string or an array.
- Use `@property()` for external API and `@state()` for UI-only state. Tags are kebab-case and classes are PascalCase.
- `disconnectedCallback` must remove listeners and destroy Sortable instances. When Sortable moves DOM nodes that Lit renders, remove the moved node (`evt.item?.remove()`) and let Lit re-render from data.

**Theming.** Components style themselves only through CSS custom properties. The fallback chain is `--nrwc-*` → `--red-ui-*` (Node-RED's own tokens) → a hardcoded default. All of these mappings live in [src/styles/nrwc-variables.css](src/styles/nrwc-variables.css), which is distributed as `./styles`. Inside a component's styles, use `var(--nrwc-..., fallback)` and don't hardcode colors. Storybook loads `.storybook/node-red-theme.css` to imitate the Node-RED editor. Icons are inline SVG strings: Node-RED's type icons in `NR_TYPE_ICONS` and Font Awesome 4.7 glyphs in `FA_ICONS` ([src/utils/fa-icons.ts](src/utils/fa-icons.ts)). Don't use `fa` classes in a template: document stylesheets don't reach into a shadow root, and copying them in made every edit tray slow to open. To add a glyph, copy its outline from Node-RED's `fontawesome-webfont.svg` the same way.

## Notes

- `TODO` at the repo root tracks planned work.
