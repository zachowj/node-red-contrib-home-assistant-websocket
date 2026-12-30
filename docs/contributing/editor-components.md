# Writing a node editor

A node editor only wires: it passes values in, reads values out, and calls
Node-RED or a shared helper ([ADR 0010](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/blob/main/agents/adr/0010-node-editors-only-wire.md)).
`events-calendar` is a small one to copy. Each kind of code has one place:

| What                                    | Where                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------- |
| Rows, labels, type lists                | `editor.html`                                                           |
| Showing and hiding rows                 | [`data-show-when`](#showing-and-hiding-rows) in `editor.html`           |
| What one field decides about another    | [`editorRules.ts`](#field-rules), run by `followFields`                 |
| A value that only matters once saved    | a function in [`editorSave.ts`](#save-time-values), run by `oneditsave` |
| Server, companion integration, messages | [`ha.setup`](#the-selected-server)                                      |
| View behaviour                          | a Lit component in `packages/editor-components`                         |
| What Node-RED offers only itself        | a function of `src/editor/node-red/`                                    |

ESLint rejects the rest in a node's `editor.ts` and `editor*` files:
`document` and `window`, `lit` and `html`, listeners, queries and DOM writes,
`renderItem`, `hidden`, `disabled`, `dataset`, `show`, `onFieldChange` and
`RED.editor.createEditor`. `eslint-disable` has no effect there.
`element(id)` and `findField(name)` from `src/editor/element.ts`, and setting
`.value` or `.checked`, are fine. Shared code in `src/editor/` may use the DOM.

## The widgets

The widgets are the Lit components in `packages/editor-components`.
Config-node rows (`server`, `exposeAsEntityConfig`) stay Node-RED's `<input>`.

In `editor.ts`, import each component's module for its side effect, so that only
what is used reaches the editor bundle:

```ts
import "@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput";
import type { NRTypedInput } from "@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput";
```

A component never takes a translation key. A fixed `label`, `placeholder` or
`helper` is declared in the tray HTML, as under
[Labels and type lists](#labels-and-type-lists). A text that changes with
another field is translated by the node editor (`i18n(...)`) and set as a
property.

For a value the node requires and the user can leave empty, call
`requireValue(row, control)` from `src/editor/required-field.ts`. It marks the
row required and shows "Required" under it while the control is empty. A
selector is its own row and control: `requireValue(selector)`. In a compound
field only that control is marked invalid. A component never
decides on its own to show an error, so without this an empty field only gets
Node-RED's red border.

### Binding

| Stored value                                        | Markup                                                                                | Code                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Scalar (string, number, boolean, flat string array) | host has `id="node-input-<key>"`                                                      | none: Node-RED fills and reads it                       |
| Scalar with a type                                  | also `type-field="<typeKey>"`, plus `<input type="hidden" id="node-input-<typeKey>">` | `types` in the HTML (below)                             |
| Array of objects (lists)                            | any other id                                                                          | set `value` in `oneditprepare`, read it in `oneditsave` |
| Output properties                                   | `<ha-ws-output-properties id="node-input-outputProperties">`                          | `outputTypes` in `ha.setup`                             |
| Server id for a selector                            | no id binding                                                                         | none: `ha.setup` sets it (below)                        |

### The selected server

A node editor writes no server wiring. When the tray has a server row,
`ha.setup` selects the default server for a new node, warns while the server
has sent no data, and sets `serverId`, on open and on each change, on every
element of the tray that has that property. So:

- A component that shows Home Assistant data has a `serverId` property
  (`server-id` attribute) and passes it to its children.
- A list row takes it from `renderItem`'s fourth argument.
- A component that loads its own data reloads it when `serverId` changes, so
  that the node editor never follows the server.

A config node's dialog with a server row gets `serverId` the same way, without
the default server or the warning. An entity node has no server row: its server
is its entity config's, and `ha.setup` sets that one the same way.

`ha.setup` also puts a config node's id on its dialog.
`findConfigField(name, nodeId)`, from `src/editor/element.ts`, returns a field
only from that node's dialog, for a validator that Node-RED runs on every config
node while one of them is open.

A host field's `search` is `createHostSearch()` from `src/editor/hostSearch.ts`:
it asks for the Home Assistant instances on the network once per dialog, again
after a failure.

### The help bar

A node's `editor.html` starts with `<ha-ws-help-bar page="...">`, `page` being
its documentation page (`docs/node/<page>.md`). Config nodes have none. A banner
added to the tray from code goes below it, through `prependToTray` or
`prependAlert` in `src/editor/alert.ts`.

### A component for part of a tray

What one node's form does between its controls can be a component of its own,
such as `<ha-ws-action-form>`, also when
only one node uses it. The node passes its rules, plain functions in
the node folder, as a `logic` property whose interface the component declares.
The fields Node-RED binds by id stay in the light DOM: `editor.html` puts them
inside the component, which shows them in a slot, finds them by the `data-*`
attributes it documents, and reads them there.

```html
<ha-ws-action-form id="action-form">
  <details>
    <ha-ws-typed-input
      id="node-input-data"
      data-action-data
    ></ha-ws-typed-input>
  </details>
</ha-ws-action-form>
```

A component that loads what it shows, such as `<ha-ws-device-form>`, takes the
stored values as `value` and reads `undefined` until the data has arrived.
`oneditsave` assigns only what it read, so that Done can't wipe a config while
the server is slow or away.

```ts
const loaded = element<HaDeviceForm>("device-form").value;
if (loaded) this.device = loaded.device;
```

### The companion integration

`ha.setup` also does everything a tray has to do with the Node-RED Companion
integration, so a node editor writes none of it. `integrationNodes`, in
`src/editor/integration.ts`, lists the nodes that can't work without it and,
for an entity node, the type of its entity config.

- A node in the table has `<ha-ws-integration-alert id="integrationAlert">`
  below the help bar in its `editor.html`.
- The "Expose as" row is `<ha-ws-expose-as>` around the label and the input.
  For a node outside the table it shows only with the integration loaded. A
  mode or type rule goes on a `<div>` around it.

```html
<div data-show-when="node-input-mode=listen">
  <ha-ws-expose-as class="form-row ha-full-width" id="exposed-as-row">
    <label
      for="node-input-exposeAsEntityConfig"
      data-i18n="ha-tag.label.expose_as"
    ></label>
    <input type="text" id="node-input-exposeAsEntityConfig" />
  </ha-ws-expose-as>
</div>
```

An entity config added from the tray gets its type preset: the node's from the
entity config row, `switch` from the "Expose as" row.

### Output properties

Give `<ha-ws-output-properties>` the id `node-input-outputProperties`, so that
Node-RED saves it like any field, and name the value types only this node offers:

```ts
ha.setup(this, { outputTypes: ["entity", "entityState"] });
```

`ha.setup` imports the component and restores its rows, so the editor does
neither. A node without stored rows stays without them. The type names are those
of `src/editor/output-value-types.ts`. Types that follow a field are
`outputValueTypes([...])` in a field rule. The `outputProperties` default takes
`validateOutputProperties`, from `src/editor/output-properties-row.ts`.

A new node's default for an `entityState` output is
`EntityStateCastType.String`, not `''`, which the cast picker shows as blank.

### Value entities

A [value entity](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/blob/main/GLOSSARY.md)
node with a new kind of value has no editor logic of its own. Its `editor.ts`
is one call of `src/editor/valueEntity.ts` with the node type, entity type, icon
and the locale key of its default name:

- `numberEntityEditor` when Home Assistant and the flow can both set the value
  (number, select, text, time). It listens by default, and its value and
  available rows are `value` and `available`.
- `sensorEntityEditor` when only the flow sets it (sensor, binary sensor). It
  sets by default, and has state, available, attribute and input override rows.
  Its output value types follow the mode.

The module owns the defaults, the input count of each mode and the "Expose as"
default. The palette name comes from the `<type>.node.name` locale key.
`editor.html` stays one copy per node, with
its type lists written out and `data-show-when="node-input-mode=set"` on each set
mode row. Switch and button are ordinary editors.

### Labels and type lists

A row's label and a typed input's fixed types are declared on the element in
`editor.html`, with no code in `editor.ts`:

```html
<ha-ws-compound-field
  id="render-template-template-location"
  data-i18n="[label]api-render-template.label.template"
>
  <ha-ws-typed-input
    id="node-input-templateLocation"
    type-field="templateLocationType"
    types='["msg","flow","global","none"]'
  ></ha-ws-typed-input>
</ha-ws-compound-field>
```

- `data-i18n="[label]key"` works on any component with a `label`: rows,
  selectors, lists, target lists and accordion items.
- A compound field passes its label to each child that has a `label` property
  and no label of its own. A child that needs another name declares one.
- `types` is a JSON array. Write it out on each element, short lists too. A
  target list takes its kinds the same way.
- Set `types` from code only when they change with another field (a
  [field rule](#field-rules)), or when a type needs a label or options of its
  own.
- A typo in a type name shows as a type with that name, so look at the menu.

### Plain rows

A plain row is one element with the field's id. Node-RED fills and saves it, so
it needs no code in `editor.ts` beyond the import. The id of a config node's
field starts with `node-config-input-`.

```html
<ha-ws-text-field
  id="node-input-name"
  data-i18n="[label]ha-tag.label.name"
></ha-ws-text-field>

<ha-ws-text-field
  id="node-input-eventType"
  data-i18n="[label]server-events.label.event_type;[placeholder]server-events.placeholder.all_events"
></ha-ws-text-field>

<ha-ws-number-field
  id="node-input-queueSize"
  min="1"
  data-i18n="[label]my-node.label.queue_size"
></ha-ws-number-field>

<ha-ws-checkbox
  type="checkbox"
  id="node-input-outputInitially"
  data-i18n="[label]my-node.label.output_initially"
></ha-ws-checkbox>

<ha-ws-select-field
  id="node-input-eventType"
  data-i18n="[label]ha-events-calendar.label.eventType"
>
  <option value="start" data-i18n="ha-events-calendar.label.start"></option>
  <option value="end" data-i18n="ha-events-calendar.label.end"></option>
</ha-ws-select-field>
```

```ts
import "@ha-websocket/editor-components/components/FormRow/NRCheckbox";
import "@ha-websocket/editor-components/components/FormRow/NRNumberField";
import "@ha-websocket/editor-components/components/FormRow/NRSelectField";
import "@ha-websocket/editor-components/components/FormRow/NRTextField";
```

- `type="checkbox"` on `ha-ws-checkbox` is what makes Node-RED read and set its
  `checked`. Without it, the node saves a string.
- The `data-i18n` keys are separated by `;`. The text is plain: a label can't
  hold markup.
- A password or URL row is `<ha-ws-text-field type="password">`.
- `ha-ws-select-field` takes its options from its `<option>` children, also ones
  added or translated later. It keeps and shows a value that is not among them.
  It never picks the first option by itself, as a `<select>` does, so a value
  that can be empty needs its own `<option value="">`. It has no `options` or
  `selectedIndex`; use its `<option>` children.
- `ha-ws-text-field` and `ha-ws-checkbox` can't be disabled. `ha-ws-select-field`
  can.
- Checkboxes that belong to the row or heading above them go in a
  `<div class="ha-checkbox-group">`, which indents them.
- A lib row has no `.form-row` around it, so an `.scss` rule reaches for the
  element itself.
- Node-RED marks an invalid row with `input-error`, from the `validate` of the
  node's `defaults`.
- In an e2e test, fill or check the control inside: `#node-input-name input`. To
  pick, click `#node-input-eventType button`, then the option by its role.
  Playwright's `fill` doesn't fire `change`, so `blur()` before looking for the
  invalid mark.

### Showing and hiding rows

A row that shows only for some values of another field says so in
`editor.html`, and needs no code. `ha.setup` applies the rules.

```html
<ha-ws-text-field
  id="node-input-path"
  data-show-when="node-input-protocol=http"
></ha-ws-text-field>
```

| Rule      | Shows the element while the field |
| --------- | --------------------------------- |
| `id`      | is ticked, or has a value         |
| `!id`     | is unticked, or empty             |
| `id=a\|b` | has one of these values           |

- Any element takes it, also a `<div>` around several rows. A row inside a
  hidden one stays hidden, so nested rules all have to pass.
- The id is that of a field in the same dialog. The e2e round-trip check fails
  on an id that doesn't exist.

### Requiring a choice

`data-require-one` on a group of checkboxes marks the group as an error while
none of them is ticked; `ha.setup` applies it. It only marks: keep the
`validate` in `defaults`, which makes the node invalid.

```html
<div class="ha-checkbox-group" data-require-one>...</div>
```

### Notifications

A component with something to tell the user fires `ha-ws-notify`
`{message, type}`, with the message translated, through `notify(host, detail)`
from the package's `utils/notify.ts`. `ha.setup` shows it with `RED.notify`, so
the node editor does nothing.

### What only Node-RED offers

`src/editor/node-red/` wraps it, so that a node editor never touches jQuery
([ADR 0008](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/blob/main/agents/adr/0008-editor-uses-jquery-only-in-its-node-red-wrapper.md)):

- `followFields(ids, rule)` sets one control from another (below).
- `bindPortMap` keeps the outputs field on a list's `portMap`.
- `createCodeEditor(id, value)` is Node-RED's code editor. Keep what it returns:
  call `resize()` in `oneditresize`, `destroy()` in `oneditsave` and
  `oneditcancel`, and set the hidden field to `getValue()` in `oneditsave`.
- `adminGet`, `adminGetText` and `adminPost` make requests to the admin API.

### Field rules

What one field decides about another (a label, the types on offer, `disabled`,
`hidden`) is a pure function in the node's `editorRules.ts`: field values in,
properties to set out, by field name or element id.

```ts
export const editorRules = ({ comparator }: { comparator: string }) => ({
  "node-input-property": { disabled: comparator === "jsonata" },
});
```

```ts
followFields(["comparator"], editorRules);
```

`followFields` runs the rule on open and on each change, typing and a conditions
editor's `conditions-changed` included. An id is a node or config node field's
name, or an element's id. A checkbox's value is whether it is checked. `hidden`
beats a row's own `display` rule. Import any component the rule needs, and test
the rule in `test/unit/nodes/<node>/`.

A rule that changes a typed input's `types` leaves its type alone. Add
`reset-type` to the element to have it take the first new type when they drop
the current one. A stored type that wasn't on offer stays. Start it with
`types="[]"`, so that the rule's first types drop nothing.

When a field decides a node's default output rows, the rule sets `defaults` on
its `<ha-ws-output-properties>`: rows still at the old defaults take the new
ones, and edited rows stay. The first `defaults` set leaves the rows alone, so
call `followFields` after `ha.setup`, which sets `value` to the stored ones.

### Save-time values

A value that only matters once saved, such as an input count or a trimmed
string, is a pure function in `editorSave.ts`. `oneditsave` sets the field with
it; don't rewrite a field while the user types.

### Dialogs

A dialog is part of a component: a `<ha-ws-dialog>`, or a component built on
one, opened with
`openDialog(element)` from
`@ha-websocket/editor-components/open-dialog`, which removes it once it
closes. A button only fires `dialog-action`: set `open = false` to close, or
leave the dialog open to show that a save failed. It keeps keys from Node-RED
and gives the focus back, so don't call `RED.keyboard.disable()`. For content
that isn't in a component, the class `red-ui-editor-dialog` on the element gives
Node-RED's text and field styles.

An open dialog covers `RED.notify` messages. Put one that goes away by itself
in `whenNoDialog(() => RED.notify(...))`, from the same file, when a dialog may
be open by then.

In an e2e test, find it with `libDialog(page, title)`.

### Rows

- A selector is its own row, with no `.form-row` around it.
- A selector beside another control goes in a compound field, or in a list row,
  with the `bare` attribute: its label then only names it. Set `freeform` while
  any text is a value (a regex, say), so that none is marked "not found".
- A list of typed strings is `<ha-ws-string-list>`, of entity ids
  `<ha-ws-entity-list domain="...">`, of entity attributes
  `<ha-ws-attribute-list>`. Set `value` in `oneditprepare` and read it in
  `oneditsave`. They keep the values as typed: a node that trims on save does it
  in a function in `editorSave.ts`. Declare `item-label`
  (`data-i18n="[item-label]..."`) when a row's control isn't named by the list's
  label, and `required` on a string or entity list that must have a value.
- trigger-state's conditions are `<ha-ws-state-constraint-list>` and its
  custom outputs `<ha-ws-custom-output-list>`. The second has a `portMap`:
  `bindPortMap` from the wrapper folder keeps the node's outputs field on it,
  so wires stay with their output.
- Home Assistant tags are `<ha-ws-tag-list>`, with its refresh button and "no
  tags found" alert. Set `allValue` to the value that means every tag.
- get-entities' rules are `<ha-ws-rule-list>`, with its own add buttons.
- Any other list is a component of its own in the package, built on
  `<ha-ws-editable-list>`. A node editor sets no `renderItem`.
- A typed input is not its own row. Wrap it, with any other control of its row, in
  `<ha-ws-compound-field>`. Label the field, which names the typed input too,
  and give a plain control beside it an `aria-label`
  (`data-i18n="[aria-label]..."`).
- Put the hidden type input outside the compound field.
- `<ha-ws-output-properties>` goes in a `.form-row` (see
  [Output properties](#output-properties)).
- A lib row's control takes the rest of the row, so it widens with the tray.
  Give a small control beside a typed input a fixed width
  (`style="flex: none; width: 110px"`), so the value gets the extra room.
- The rows you leave to Node-RED (a config node picker) have to widen too. Add
  `ha-full-width` to their `.form-row`.

## Checks

- Add `test/e2e/fixtures/<node>.json`: a tab and hand-written nodes at the
  latest migration version, with every editor default. Every node on the tab
  gets the round-trip check (open, Done, nothing changed), once with empty Home
  Assistant stores and once seeded (`test/e2e/seed.ts`). Cover each value type
  and option the widgets offer, empty values, an unknown type and an id the
  server doesn't have.
- Add `test/e2e/<node>.spec.ts` for what the round-trip can't see: a pick or
  typed value is saved, a selector follows the server row, rows show and hide.
- Test `editorRules.ts` and `editorSave.ts` in `test/unit/nodes/<node>/`, and a
  component in a `*.value.spec.ts` beside it.
- `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:browser`
- Look at the open tray by hand: rows aligned, nothing clipped or overflowing,
  invalid fields marked.

## The mixed-tray screenshot

`test/e2e/events-state.spec.ts` compares the events-state tray, which mixes lib
and Node-RED rows, with a baseline to guard the shared row CSS. It only
runs with `CI` set, since fonts differ between machines. After a deliberate
change to the tray, run `pnpm build`, then update the baseline in the Playwright
image that matches the `@playwright/test` version, and look at the new image:

```bash
docker run --rm --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp -e CI=1 \
    -v "$PWD:$PWD" -w "$PWD" mcr.microsoft.com/playwright:v1.66.0-noble \
    node node_modules/@playwright/test/cli.js test \
    -c test/e2e/playwright.config.ts -g "mixed tray" --update-snapshots
```
