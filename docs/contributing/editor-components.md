# Converting a node editor to lib components

Node editors are moving from jQuery widgets to the Lit components in
`packages/editor-components`, one node at a time. These are the steps for one
node, or a few small nodes with the same widgets. `events-calendar` was the
first and is the example to copy.

The one rule: opening a node and pressing Done changes nothing in its stored
config. No new config shape and no new migration.

## 1. Add the round-trip fixture first

Add `test/e2e/fixtures/<node>.json`: a tab and hand-written nodes at the latest
migration version. Every node on the tab gets the round-trip check, once with
empty Home Assistant stores and once seeded (`test/e2e/seed.ts`). Cover:

- the defaults
- every value type and option the node's widgets offer, its custom types
  included
- empty values, and a date `''` (milliseconds since epoch)
- an unknown type on each typed input and output property
- an id the server doesn't have

Run `pnpm build && pnpm test:e2e` before touching the editor. A failure here is
the old widget rewriting stored config (an unknown type, a date option, a
context store). The swap has to fix it, so don't change the fixture to make it
pass.

## 2. Swap the widgets

Only a row that holds a converted widget changes. Plain rows (name, checkboxes,
plain selects) and config-node rows (`server`, `exposeAsEntityConfig`) stay
Node-RED's.

In `editor.ts`, import each component's module for its side effect, so that only
what is used reaches the editor bundle:

```ts
import "@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput";
import type { NRTypedInput } from "@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput";
```

Labels are translated by the node editor (`i18n(...)`) and set as properties in
`oneditprepare`. A component never takes a translation key.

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
| Scalar with a type                                  | also `type-field="<typeKey>"`, plus `<input type="hidden" id="node-input-<typeKey>">` | set `types`                                             |
| Array of objects (output properties, lists)         | any other id                                                                          | set `value` in `oneditprepare`, read it in `oneditsave` |
| Server id for a selector                            | no id binding                                                                         | set `serverId` (below)                                  |

A Home Assistant selector takes only the server id:

```ts
haServer.init(this, "#node-input-server", (serverId) => {
  selector.serverId = serverId;
});
selector.serverId = haServer.getSelectedServerId();
```

Output properties go through `src/editor/output-properties-row.ts`:
`setOutputProperties(id, this.outputProperties, [...])` in `oneditprepare`, with
the names the node used to pass as `extraTypes`, and `getOutputProperties(id)` in
`oneditsave`. It imports the component, so the editor doesn't.

A new node's default for an `entityState` output is
`EntityStateCastType.String`, not `''`, which the cast picker shows as blank.
Stored values stay as they are.

### Field changes and requests

Editor code uses jQuery only in `src/editor/node-red/`, and ESLint enforces it.
Use its functions for what the DOM can't do:

- `showRowsWhen(rows, field, test)` shows rows while `test` passes for the
  field's value, or for its checked state if it is a checkbox. It works on plain
  rows and lib rows.
- `onFieldChange(field, handler)` is for any other handler on a field Node-RED
  fills. Node-RED announces its own changes only through jQuery, so
  `addEventListener('change')` misses them.
- `adminGet`, `adminGetText` and `adminPost` make requests to the admin API.

```ts
showRowsWhen(
  "#ha-custom-ouputs",
  "#node-input-outputOnStateChange",
  (checked) => checked === true,
);
```

When the node's editor no longer uses jQuery, take its file off the allowlist in
`eslint.config.mjs`.

### Dialogs

A dialog is a `<ha-ws-dialog>`, or a component built on one, opened with
`openDialog(element)` from `src/editor/dialog.ts`, which removes it once it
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

- A selector is its own row. Replace the whole `.form-row` with it.
- A selector beside another control goes in a compound field, or in a list row,
  with the `bare` attribute: its label then only names it. Set `freeform` while
  any text is a value (a regex, say), so that none is marked "not found".
- A list of ids is `<ha-ws-editable-list>` with one selector per row, bound as
  an array of objects, since the node cleans it up on save. Write its
  `renderItem` with `html` from `@ha-websocket/editor-components/template`, and
  call `requestUpdate()` on the list when something else it reads changes, such
  as the server id.
- A typed input is not. Wrap it, with any other control of its row, in
  `<ha-ws-compound-field>`. Set `label` on the field, and give each control its
  own name: `label` on a typed input, `aria-label`
  (`data-i18n="[aria-label]..."`) on a plain control.
- Put the hidden type input outside the compound field.
- `<ha-ws-output-properties>` goes in a `.form-row`.
- A lib row's control takes the rest of the row, so it widens with the tray.
  Give a small control beside a typed input a fixed width
  (`style="flex: none; width: 110px"`), so the value gets the extra room.
- The rows you leave to Node-RED (name, server, a plain `<select>`, a config
  node picker) have to widen too. Add `ha-full-width` to their `.form-row`.

## 3. Delete what has no users left

- the `typedInput`, `editableList` and jQuery `autocomplete` calls of the node
- the `data-i18n` label rows the lib rows replace
- the node's own `.scss` rules for the old widgets
- when this was the last user of a shared jQuery component (such as
  output-properties) or of one of its modes (such as an autocomplete type in
  `src/editor/data.ts`): the component or mode, and its jsdom tests

`src/editor/output-properties-row.ts` has `validateOutputProperties`, which the
node's `defaults` keep using.

## 4. Checks

- `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:browser`
- Add `test/e2e/<node>.spec.ts` for what the round-trip can't see: a pick or
  typed value is saved, a selector follows the server row, converted rows line
  up with the plain ones.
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
