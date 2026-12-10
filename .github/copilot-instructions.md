# Copilot Instructions for node-red-contrib-home-assistant-websocket

## Project Overview

Node-RED extension providing WebSocket and REST API integration with Home Assistant. Built with TypeScript for both the Node.js runtime and the browser-based editor.

**Tech Stack:**

- **Runtime**: Node.js v20+, Node-RED v3.1.1+
- **Language**: TypeScript (separate configs for server and editor)
- **Package Manager**: pnpm, version pinned in `package.json` `packageManager` (never use npm)
- **Build System**: Custom `build.mjs` (esbuild, Sass, HTML/Markdown processing)
- **Testing**: Vitest
- **HA Integration**: WebSocket + REST API (requires HA 2024.3+)

**First-Time Setup:**

```bash
corepack enable && corepack enable pnpm  # Enable pnpm
pnpm install                             # Install dependencies
pnpm build                               # Initial build
./scripts/setup.sh                       # Create .node-red/ for `pnpm dev`
```

## Architecture Patterns

### Node Structure

Each node in `src/nodes/{node}/` usually contains:

1. **`index.ts`**: server-side registration (Node.js runtime). Builds the services and the controller.
2. **`*Controller.ts`**: the node's logic, extending a controller in `src/common/controllers/`.
3. **`editor.html`**: editor form and help template, with `data-i18n` localization.
4. **`editor.ts`** or **`editor/index.ts`**: editor logic (browser runtime, browser APIs only).
5. **`editor.scss`**, **`locale.json`**, **`migrations.ts`**, and optionally **`issue-check.ts`**.

The in-editor help text is generated at build time from `docs/node/{doc}.md`.

### Server and Editor TypeScript Configurations

- **`tsconfig.json`**: server code targeting Node.js. Includes `src/**`, excluding `src/editor.ts`, `src/editor/**`, and every node's `editor.*` / `editor/**`.
- **`tsconfig.editor.json`**: editor code targeting browsers. Entry point is `src/editor.ts`, which imports every node's editor module. No Node.js modules allowed.

### Directory Structure

- **`src/index.ts`**: Node-RED entry point; registers every node type and the admin routes (`src/routes.ts`).
- **`src/nodes/`**: individual node implementations. Legacy JS base classes (`BaseNode.js`, `EntityNode.js`, `EventsHaNode.js`) remain for a few nodes; new code uses the TS controller pattern.
- **`src/common/`**: shared code
  - `controllers/`: `OutputController`, `InputOutputController`, `SensorBaseController`, mixins (`ExposeAsMixin`, `SendSplitMixin`)
  - `services/`: `InputService`, `TypedInputService`, `JSONataService`, `NodeRedContextService`, `ComparatorService`, `IssueService/`, `StorageService/`
  - `integration/`: messages to the Home Assistant Node-RED custom integration (entity nodes, device triggers/actions, sentence, webhook)
  - `status/`: node status management
  - `events/`: `ClientEvents` (listeners removed automatically on node close)
  - `errors/`: `InputError`, `NoConnectionError`, `inputErrorHandler`, ...
- **`src/homeAssistant/`**: HA communication layer. One `HomeAssistant` instance per server config node, wrapping `Http.ts` (REST), `Websocket.ts` (states, registries, services), and a shared `eventBus`.
- **`src/editor/`**: shared editor code (sidebar, data caches, migrations on import, components).
- **`src/helpers/`**: utilities (`migrate`, `mustache`, `createNode`, `node`, ...)
- **`src/types/`**: TypeScript type definitions
- **`test/`**: Vitest tests (`unit/`, `integration/`, `performance/`, shared harnesses in `helpers/`)

## Development Workflow

### Essential Commands

```bash
pnpm build          # Production build -> dist/
pnpm dev            # Watch mode + Node-RED (port 1880) + browser-sync (port 3000)
pnpm test           # Run all unit tests
pnpm vitest run test/unit/nodes/action             # Run one directory
pnpm vitest run path/to/file.test.ts -t "name"     # Run one file / test
pnpm test:watch     # Watch mode for test development
pnpm test:coverage  # Coverage report in coverage/
pnpm bench:states   # State-map benchmarks
pnpm lint           # ESLint + Prettier validation
pnpm lint:fix       # Auto-fix linting issues
pnpm docs:dev       # VuePress documentation site
```

### Build Process Details

`build.mjs` handles:

- **Bundling**: esbuild for the server and editor code
- **Sass**: compiles each node's `editor.scss` with autoprefixer/cssnano
- **HTML**: merges each node's `editor.html`, handlebars templates, and inlined JS/CSS
- **Help docs**: renders `docs/node/*.md` into each node's help panel. The `nodeMap` in `build.mjs` maps each node directory to its doc file and Node-RED type (e.g. `action` -> `api-call-service`).
- **Locales**: merges per-node `locale.json` files
- **Watch mode**: rebuilds on change during `pnpm dev`

### Testing Strategy

- **Framework**: Vitest; mocks with `vitest-mock-extended`, HTTP with `nock`
- **Harnesses**: reuse `test/helpers/` (`controllerTestHarness.ts`, `outputPropertiesHarness.ts`, `inputSchema.ts`) rather than hand-built node mocks
- **Layout**: `test/unit/` mirrors `src/` (`nodes/`, `common/`, `homeAssistant/`, `helpers/`, `migrations/`, `editor/`); multi-component scenarios in `test/integration/`
- **Coverage**: v8 provider, HTML reports in `coverage/`

### Node Development Pattern

Condensed from `src/nodes/action/`:

```typescript
// src/nodes/action/index.ts - server-side registration
import Joi from "joi";

import { createControllerDependencies } from "../../common/controllers/helpers";
import ClientEvents from "../../common/events/ClientEvents";
import InputService, { NodeInputs } from "../../common/services/InputService";
import Status from "../../common/status/Status";
import createNode from "../../helpers/createNode";
import { migrate } from "../../helpers/migrate";
import { getServerConfigNode } from "../../helpers/node";
import { getHomeAssistant } from "../../homeAssistant";
import { ClientEvent } from "../../homeAssistant/Websocket";
import { BaseNode, BaseNodeProperties } from "../../types/nodes";
import ActionController from "./ActionController";

// 1. Node properties
export interface ActionNodeProperties extends BaseNodeProperties {
  action: string;
  data: string;
  dataType: string;
  entityId?: string[];
  // ...
}

export interface ActionNode extends BaseNode {
  config: ActionNodeProperties;
}

// 2. Input mapping: message property, config fallback, default
const inputs: NodeInputs = {
  action: { messageProp: "payload.action", configProp: "action" },
  data: { messageProp: "payload.data", configProp: "data", default: {} },
};

// 3. Joi schema validated against the parsed inputs
export const inputSchema: Joi.ObjectSchema = Joi.object({
  action: Joi.string().required(),
  data: Joi.alternatives(Joi.string().allow(""), Joi.object()).required(),
}).unknown(true);

// 4. Registration
export default function actionNode(
  this: ActionNode,
  config: ActionNodeProperties,
): void {
  createNode(this, config);
  this.config = migrate(config);

  const serverConfigNode = getServerConfigNode(this.config.server);
  const homeAssistant = getHomeAssistant(serverConfigNode);
  const status = new Status({ config: serverConfigNode.config, node: this });
  const inputService = new InputService<ActionNodeProperties>({
    inputs,
    nodeConfig: this.config,
    schema: inputSchema,
  });

  // The controller attaches its own 'input' handler.
  const controller = new ActionController({
    inputService,
    node: this,
    status,
    ...createControllerDependencies(this, homeAssistant),
  });

  const clientEvents = new ClientEvents({
    node: this,
    emitter: homeAssistant.eventBus,
  });
  clientEvents.addListener(
    ClientEvent.Ready,
    controller.onClientReady.bind(controller),
  );
}
```

```typescript
// src/nodes/action/ActionController.ts - node logic
export default class ActionController extends InputOutputController<
  ActionNode,
  ActionNodeProperties
> {
  protected async onInput({
    message,
    parsedMessage,
    send,
    done,
  }: InputProperties) {
    if (!this.homeAssistant.websocket.isConnected) {
      throw new NoConnectionError(); // caught by inputErrorHandler
    }
    const [domain, service] = parsedMessage.action.value.split(".");
    // ... call Home Assistant ...
    this.status.setSuccess(`${domain}.${service}`);
    await this.setCustomOutputs(this.node.config.outputProperties, message, {
      /* extras */
    });
    send(message);
    done();
  }
}
```

**Key Patterns:**

- **Properties Interface**: extend `BaseNodeProperties`
- **Config**: always `this.config = migrate(config)` before use
- **Input Mapping**: `messageProp` + `configProp` (+ `default`) in `NodeInputs`; `inputService.disableInputOverrides()` when the node blocks msg overrides
- **Validation**: Joi schema passed to `InputService`; `InputOutputController` parses and validates before calling `onInput`
- **Errors**: throw `InputError` / `NoConnectionError` from `onInput`; the controller routes them through `inputErrorHandler`, which updates status and calls `done(err)`
- **Output**: `setCustomOutputs(outputProperties, message, extras)` fills user-configured output properties

## Key Conventions

- **Package Manager**: pnpm only (never npm)
- **Code Style**: Prettier with 4-space indent and single quotes for TS/JS (2 spaces, double quotes for JSON/MD/YAML); imports sorted by `eslint-plugin-simple-import-sort`
- **Imports**: relative imports (`../../`)
- **Commits**: Conventional Commits (release-please generates the changelog and versions)
- **Migrations**: each node's `migrations.ts` is an ordered array of `{ version, up }`. Add a new version for any config shape change (never edit old ones) and a test in `test/unit/migrations/{node}.test.ts`.
- **Registering a new node**: add it to `NodeType` (`src/const.ts`), `src/index.ts`, `src/editor.ts`, `src/helpers/migrate.ts`, `nodeMap` in `build.mjs`, and `docs/node/`.

## Common Patterns

### Entity/Device/Area Selection

```typescript
// Node config uses arrays for multi-selection
entityId?: string[];
deviceId?: string[];
areaId?: string[];
floorId?: string[];
labelId?: string[];
```

### Typed Inputs with TypedInputService

`createControllerDependencies()` provides a `TypedInputService`; controllers access it as `this.typedInputService`.

```typescript
// Supports msg, flow, global, json, jsonata, bool, num, str, and more
const value = await this.typedInputService.getValue(
  this.node.config.data,
  this.node.config.dataType,
  { message },
);
```

### Event Handling with ClientEvents

```typescript
import ClientEvents from "../../common/events/ClientEvents";
import { ClientEvent } from "../../homeAssistant/Websocket";

const clientEvents = new ClientEvents({
  node: this,
  emitter: homeAssistant.eventBus,
});

clientEvents.addListener(ClientEvent.Close, () => {
  /* ... */
});
clientEvents.addListener(ClientEvent.Running, () => {
  /* ... */
});
```

Home Assistant events (`HaEvent` in `src/homeAssistant/index.ts`, e.g. `state_changed`) are also emitted on the event bus, typically as `ha_events:{event_type}`.

### Status Management

```typescript
import Status from "../../common/status/Status";

const status = new Status({ config: serverConfigNode.config, node: this });

status.setSuccess("home-assistant.status.triggered"); // i18n keys or text
status.setFailed("Connection lost");
status.setSending();
status.setText("Custom status");
```

### Message Queue (action node)

```typescript
// src/nodes/action/const.ts: behavior while HA is disconnected
enum Queue {
  None = "none", // Don't queue; error if not connected
  First = "first", // Keep the first message
  All = "all", // Keep all messages
  Last = "last", // Keep the last message
}
```

## CI/CD Validation

- **Node Versions**: CI tests Node.js 20/22/24/26
- **Node-RED Versions**: CI tests 3.1.1, ^3, ^4 and ^5
- **Pre-commit**: Husky runs `pnpm test`
- **Pre-push**: Husky runs `pnpm run lint` and `pnpm run test`
- **Lint-staged**: auto-fixes ESLint/Prettier on staged files

## Troubleshooting

- **Build Issues**: delete `dist/` and rebuild with `pnpm build`
- **Type Errors**: check whether the file is server or editor code
  - Server code: `tsconfig.json` (Node.js APIs allowed)
  - Editor code: `tsconfig.editor.json` (browser APIs only)
- **Missing help text in the editor**: check `docs/node/{doc}.md` and the `nodeMap` entry in `build.mjs`
- **Test Failures**: prefer the harnesses in `test/helpers/` for controller tests
- **pnpm Issues**: ensure corepack is enabled: `corepack enable pnpm`

## File Patterns

- **Node Registration**: `src/nodes/{node}/index.ts`
- **Node Logic**: `src/nodes/{node}/*Controller.ts`
- **Editor UI**: `src/nodes/{node}/editor.html`
- **Editor Logic**: `src/nodes/{node}/editor.ts` or `src/nodes/{node}/editor/`
- **Help Docs**: `docs/node/{doc}.md`
- **Migrations**: `src/nodes/{node}/migrations.ts`
- **Tests**: `test/unit/nodes/{node}/**/*.test.ts`, `test/unit/migrations/{node}.test.ts`
- **Shared Services**: `src/common/services/`
- **HA API**: `src/homeAssistant/`
- **Type Definitions**: `src/types/`
