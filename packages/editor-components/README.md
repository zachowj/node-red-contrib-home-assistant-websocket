# node-red-web-components

Lit web components for building Node-RED node editor UIs, with a focus on Home Assistant–style condition editing. The library ships as a single ES module bundle and a CSS variables file that follows the Node-RED editor theme.

## Components

- `ha-ws-conditions-node-editor`: list of outputs, each with a title, a condition tree, and optional custom output properties. Fires `outputs-changed` `{ outputs }`.
- `ha-ws-conditions-editor`: recursive and/or/not condition tree editor with drag and drop, driven by `conditionTypes` and `conditions`. Fires `conditions-changed` `{ conditions }`.
- `ha-ws-entity-selector`: Home Assistant entity combo box; items come from the registered Home Assistant data source for `server-id`, or from the `items` property. Fires `value-changed` `{ value }`.
- `ha-ws-typed-input`: Lit port of Node-RED's `typedInput` (str, num, bool, json, jsonata, msg, flow, global, env, node, …). Fires `value-changed` `{ type, value }`.
- `ha-ws-select`: select-only combobox for fixed options, with an icon per item.
- `ha-ws-output-properties`: editable list of key/value rows, each side a typed input. Fires `values-changed` `{ values }`.
- `ha-ws-anchored-popover`: top-layer popover that stays attached to its `anchor` element. Set `open` to show it. Fires `popover-close` when it dismisses itself.

All events bubble and are `composed`. The container components also expose `getValues()` / `setValues()` and a `value` getter/setter (the setter accepts an array or a JSON string), so they work with jQuery `.val()`.

See the Storybook stories under `src/components/**` for complete examples.

## Usage

Build the library (see below), then load the bundle and the theme variables in your node's editor HTML:

```html
<link rel="stylesheet" href="nrwc-variables.css" />
<script type="module" src="nrwc.js"></script>

<ha-ws-conditions-node-editor id="outputs"></ha-ws-conditions-node-editor>

<script type="module">
  const editor = document.getElementById("outputs");
  editor.setValues(node.outputs ?? []);
  editor.addEventListener("outputs-changed", () => {
    node.outputs = editor.getValues();
  });
</script>
```

When used as a package, the entry points are:

- `node-red-web-components` → `dist/nrwc.js` (all components plus TypeScript types)
- `node-red-web-components/styles` → `dist/nrwc-variables.css`

### Node-RED integration

`ha-ws-typed-input` uses the Node-RED editor's `window.RED` APIs when they exist: `RED.settings.context` for context stores, `RED.utils.getContextKeys` for autocomplete, the `RED.editor.editJSON` / `editExpression` / `editBuffer` editors, and `RED.view.selectNodes` for node pickers. Outside Node-RED these features fall back gracefully. You can supply settings yourself with `NRTypedInput.setSettings(...)`.

### Theming

Components are styled only through CSS custom properties. `nrwc-variables.css` maps them in this order:

```
--vaadin-*  →  --nrwc-*  →  --red-ui-*  →  hardcoded fallback
```

Inside Node-RED, the components pick up the editor's `--red-ui-*` theme automatically. To restyle them without touching Node-RED, override the `--nrwc-*` variables on `:root`.

## Development

Requires [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm storybook        # component workbench on http://localhost:6006
```

Lint and format run from the repo root (`pnpm lint`). The repo's Husky hooks run only the unit tests.

## Testing

Tests run with Vitest in three projects, chosen by filename:

| Project     | Files                             | Runs in                   |
| ----------- | --------------------------------- | ------------------------- |
| `unit`      | `src/utils/**/*.spec.ts`          | Node                      |
| `storybook` | `*.stories.ts` (play functions)   | Chromium (Playwright)     |
| `e2e`       | `src/components/**/*.e2e.spec.ts` | Chromium, Firefox, WebKit |

```bash
pnpm test:unit        # unit tests only, no browser needed
pnpm test:storybook   # Storybook tests
pnpm test:e2e         # end-to-end tests
pnpm test:ci          # install Playwright browsers, then run everything once
pnpm test             # watch mode
```

The browser projects need Playwright browsers. On Linux they also need system libraries:

```bash
pnpm exec playwright install   # all of Chromium, Firefox and WebKit
./scripts/install-playwright-deps.sh   # Linux system dependencies
# or both at once:
pnpm exec playwright install --with-deps
```

Set `SKIP_BROWSER_TESTS=1` to disable the browser projects entirely.

### CI

`.github/workflows/ci.yml` runs on pushes and pull requests to `main`. It tests on Ubuntu, macOS, and Windows, caches the pnpm store and Playwright browsers, and runs Vitest through `scripts/retry-vitest.sh` (up to 3 attempts). Test results and coverage are uploaded as artifacts.

## Notes

- `@vaadin/vaadin-accordion` is deprecated; this project uses `@vaadin/accordion`.

## License

MIT
