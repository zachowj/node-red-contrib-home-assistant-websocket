import 'font-awesome/css/font-awesome.css';
import './node-red-theme.css';
import '../src/styles/nrwc-variables.css';

import type { Preview } from '@storybook/web-components-vite';
import jsonata from 'jsonata';

import { installRedTranslate } from '../src/test-helpers/red-i18n.js';

// ---------------------------------------------------------------------------
// Mock RED.settings.context — store presets switchable from the Storybook toolbar
// ---------------------------------------------------------------------------
const contextPresets: Record<
    string,
    { stores: string[]; default: string } | undefined
> = {
    'default+memory': { stores: ['default', 'memory'], default: 'default' },
    'memory+file': { stores: ['memory', 'file'], default: 'memory' },
    single: { stores: ['default'], default: 'default' },
    three: { stores: ['default', 'memory', 'file'], default: 'default' },
    none: undefined,
};

// ---------------------------------------------------------------------------
// Simulated context key data per scope/store
// Matches Node-RED runtime API: GET context/{scope}/{key}?store={store}&keysOnly
// ---------------------------------------------------------------------------
const mockContextKeys: Record<string, Record<string, string[]>> = {
    flow: {
        default: [
            'count',
            'name',
            'lastMessage',
            'timestamp',
            'data',
            'data.temperature',
            'data.humidity',
            'data.pressure',
            'sensorId',
            'isActive',
        ],
        memory: [
            'tempBuffer',
            'cache',
            'cache.hits',
            'cache.misses',
            'cache.size',
        ],
        file: ['persistedState', 'log', 'log.entries', 'log.level'],
    },
    global: {
        default: [
            'settings',
            'config',
            'config.port',
            'config.host',
            'config.debug',
            'version',
            'startTime',
            'nodeCount',
        ],
        memory: [
            'sessions',
            'sessions.active',
            'sessions.total',
            'metrics',
            'metrics.uptime',
            'metrics.requests',
            'metrics.errors',
        ],
        file: ['userPrefs', 'licenses', 'backupTimestamp'],
    },
};

// ---------------------------------------------------------------------------
// Mock env vars for the env type autoComplete
// ---------------------------------------------------------------------------
const mockEnvVars = [
    'NODE_ENV',
    'PORT',
    'DATABASE_URL',
    'API_KEY',
    'LOG_LEVEL',
    'MQTT_HOST',
    'MQTT_PORT',
    'SECRET_KEY',
    'DEBUG',
    'TZ',
    'HOME',
    'PATH',
];

// ---------------------------------------------------------------------------
// Mock nodes for the node type
// ---------------------------------------------------------------------------
const mockNodes: Record<
    string,
    {
        id: string;
        type: string;
        name?: string;
        _def?: { color?: string };
        z?: string;
    }
> = {
    'node-inject-1': {
        id: 'node-inject-1',
        type: 'inject',
        name: 'Timestamp',
        _def: { color: '#a6bbcf' },
        z: 'flow-1',
    },
    'node-debug-1': {
        id: 'node-debug-1',
        type: 'debug',
        name: 'Debug Output',
        _def: { color: '#87a980' },
        z: 'flow-1',
    },
    'node-function-1': {
        id: 'node-function-1',
        type: 'function',
        name: 'Process Data',
        _def: { color: '#fdd0a2' },
        z: 'flow-1',
    },
    'node-mqtt-1': {
        id: 'node-mqtt-1',
        type: 'mqtt in',
        name: 'MQTT Broker',
        _def: { color: '#d8bfd8' },
        z: 'flow-1',
    },
    'node-http-1': {
        id: 'node-http-1',
        type: 'http in',
        name: 'API Endpoint',
        _def: { color: '#c0d0e0' },
        z: 'flow-1',
    },
};

// ---------------------------------------------------------------------------
// Mock config node definitions for the conf-types type
// ---------------------------------------------------------------------------
const mockConfigDefs = [
    {
        type: 'mqtt-broker',
        set: { module: 'node-red', id: 'node-red/mqtt', enabled: true },
    },
    {
        type: 'tls-config',
        set: { module: 'node-red', id: 'node-red/tls', enabled: true },
    },
    {
        type: 'http-proxy',
        set: {
            module: 'node-red-contrib-http-proxy',
            id: 'http-proxy/config',
            enabled: true,
        },
    },
    {
        type: 'influxdb',
        set: {
            module: 'node-red-contrib-influxdb',
            id: 'influxdb/config',
            enabled: true,
        },
    },
    {
        type: 'mysql-database',
        set: {
            module: 'node-red-node-mysql',
            id: 'mysql/config',
            enabled: true,
        },
    },
];

// ---------------------------------------------------------------------------
// Initialise window.RED with settings + utils mock
// ---------------------------------------------------------------------------
function applyContextPreset(presetKey: string) {
    const ctx = contextPresets[presetKey];
    const red = (((window as unknown as Record<string, unknown>).RED as Record<
        string,
        unknown
    >) ??= {});
    red.settings = ctx ? { context: ctx } : {};
}

installRedTranslate();

// Node-RED exposes JSONata's parser here, which typed inputs use to validate expressions
(window as { jsonata?: typeof jsonata }).jsonata = jsonata;

// The context endpoint, which the typed input reads through jQuery
(window as { jQuery?: unknown }).jQuery ??= {
    getJSON: async (url: string) => {
        const [path, query] = url.split('?');
        const parts = path.split('/');
        const scope = parts[1];
        const parent = decodeURIComponent(parts[parts.length - 1]);
        const store = new URLSearchParams(query).get('store')!;
        const prefix = parent ? `${parent}.` : '';
        const keys = (mockContextKeys[scope]?.[store] ?? [])
            .filter((key) => key.startsWith(prefix))
            .map((key) => key.slice(prefix.length))
            .filter((key) => !key.includes('.'))
            .map((key) => ({ key }));
        return { [store]: { keys } };
    },
};

// Set up RED.utils once (persists across preset changes)
(function initREDUtils() {
    const red = (((window as unknown as Record<string, unknown>).RED as Record<
        string,
        unknown
    >) ??= {});
    red.utils = {
        getEnvVars: (): string[] => mockEnvVars,
        getNodeLabel: (
            node: { name?: string; type: string; id: string },
            defaultLabel?: string,
        ): string => node.name || defaultLabel || node.id,
        getNodeColor: (_type: string, def?: unknown): string =>
            (def as { color?: string })?.color || '#ddd',
    };
})();

// ---------------------------------------------------------------------------
// Mock RED.editor — expand editor dialogs for JSON, JSONata, Buffer
// These create lightweight modal overlays matching the Node-RED editor API:
//   RED.editor.editJSON({ value, focus, complete })
//   RED.editor.editExpression({ value, focus, complete })
// ---------------------------------------------------------------------------
interface EditorOptions {
    value: string;
    focus?: boolean;
    complete: (value: string) => void;
}

function createEditorDialog(opts: {
    title: string;
    value: string;
    language: string;
    focus?: boolean;
    onDone: (value: string) => void;
    formatBtn?: { label: string; action: (v: string) => string };
}) {
    // Backdrop
    const backdrop = document.createElement('div');
    Object.assign(backdrop.style, {
        position: 'fixed',
        inset: '0',
        background: 'rgba(0,0,0,0.4)',
        zIndex: '10000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    });

    // Dialog panel
    const dialog = document.createElement('div');
    Object.assign(dialog.style, {
        background: '#fff',
        borderRadius: '6px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
        width: '640px',
        maxWidth: '90vw',
        maxHeight: '80vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: "'Helvetica Neue', Arial, Helvetica, sans-serif",
        fontSize: '14px',
    });
    backdrop.appendChild(dialog);

    // Header
    const header = document.createElement('div');
    Object.assign(header.style, {
        padding: '12px 16px',
        borderBottom: '1px solid #ddd',
        fontWeight: '600',
        fontSize: '15px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
    });
    header.textContent = opts.title;
    dialog.appendChild(header);

    // Textarea
    const textarea = document.createElement('textarea');
    textarea.value = opts.value;
    textarea.spellcheck = false;
    Object.assign(textarea.style, {
        flex: '1',
        margin: '0',
        padding: '12px 16px',
        border: 'none',
        outline: 'none',
        resize: 'none',
        fontFamily: 'monospace',
        fontSize: '13px',
        lineHeight: '1.5',
        minHeight: '300px',
        background: '#fafafa',
    });
    dialog.appendChild(textarea);

    // Footer with buttons
    const footer = document.createElement('div');
    Object.assign(footer.style, {
        padding: '10px 16px',
        borderTop: '1px solid #ddd',
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '8px',
    });
    dialog.appendChild(footer);

    const btnStyle = {
        padding: '6px 16px',
        border: '1px solid #ccc',
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: '13px',
        background: '#fff',
    };

    // Format button (optional)
    if (opts.formatBtn) {
        const formatBtn = document.createElement('button');
        formatBtn.textContent = opts.formatBtn.label;
        Object.assign(formatBtn.style, { ...btnStyle, marginRight: 'auto' });
        formatBtn.addEventListener('click', () => {
            textarea.value = opts.formatBtn!.action(textarea.value);
        });
        footer.appendChild(formatBtn);
    }

    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    Object.assign(cancelBtn.style, btnStyle);
    cancelBtn.addEventListener('click', () => backdrop.remove());
    footer.appendChild(cancelBtn);

    // Done button
    const doneBtn = document.createElement('button');
    doneBtn.textContent = 'Done';
    Object.assign(doneBtn.style, {
        ...btnStyle,
        background: '#0070d2',
        color: '#fff',
        borderColor: '#0070d2',
    });
    doneBtn.addEventListener('click', () => {
        opts.onDone(textarea.value);
        backdrop.remove();
    });
    footer.appendChild(doneBtn);

    // Close on backdrop click
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.remove();
    });

    // Close on Escape
    const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            backdrop.remove();
            document.removeEventListener('keydown', onKey);
        }
    };
    document.addEventListener('keydown', onKey);

    document.body.appendChild(backdrop);
    if (opts.focus) textarea.focus();
}

(function initREDEditor() {
    const red = (((window as unknown as Record<string, unknown>).RED as Record<
        string,
        unknown
    >) ??= {});
    red.editor = {
        editJSON(options: EditorOptions) {
            createEditorDialog({
                title: 'Edit JSON',
                value: options.value,
                language: 'json',
                focus: options.focus,
                onDone: options.complete,
                formatBtn: {
                    label: 'Format',
                    action: (v: string) => {
                        try {
                            return JSON.stringify(JSON.parse(v), null, 4);
                        } catch {
                            return v;
                        }
                    },
                },
            });
        },
        editExpression(options: EditorOptions) {
            createEditorDialog({
                title: 'Edit JSONata Expression',
                value: options.value,
                language: 'jsonata',
                focus: options.focus,
                onDone: options.complete,
            });
        },
        editBuffer(options: EditorOptions) {
            createEditorDialog({
                title: 'Edit Buffer',
                value: options.value,
                language: 'text',
                focus: options.focus,
                onDone: options.complete,
            });
        },
        generateViewStateId(
            prefix: string,
            _instance: unknown,
            type: string,
        ): string {
            return `${prefix}-${type}-${Date.now()}`;
        },
        getEditStack(): Array<{ id: string; type: string; z?: string }> {
            return [{ id: 'node-function-1', type: 'function', z: 'flow-1' }];
        },
    };
})();

// ---------------------------------------------------------------------------
// Mock RED.nodes, RED.tray, RED.view — for node & conf-types types
// ---------------------------------------------------------------------------
(function initREDNodesAndView() {
    const red = (((window as unknown as Record<string, unknown>).RED as Record<
        string,
        unknown
    >) ??= {});
    red.nodes = {
        node(id: string) {
            return mockNodes[id] || null;
        },
        registry: {
            getNodeDefinitions(opts: {
                configOnly: boolean;
                filter?: (def: {
                    type: string;
                    set: { module: string; id: string; enabled?: boolean };
                }) => boolean;
            }) {
                let defs = mockConfigDefs;
                if (opts.filter) {
                    defs = defs.filter(opts.filter);
                }
                return defs;
            },
        },
    };
    red.tray = {
        hide() {
            /* no-op in Storybook */
        },
        show() {
            /* no-op in Storybook */
        },
    };
    red.view = {
        selectNodes(opts: {
            single?: boolean;
            selected?: string[];
            onselect: (selection: { id: string }) => void;
            oncancel: () => void;
        }) {
            // Build a simple selection dialog showing available mock nodes
            const backdrop = document.createElement('div');
            Object.assign(backdrop.style, {
                position: 'fixed',
                inset: '0',
                background: 'rgba(0,0,0,0.4)',
                zIndex: '10000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            });
            const dialog = document.createElement('div');
            Object.assign(dialog.style, {
                background: '#fff',
                borderRadius: '6px',
                boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
                width: '400px',
                maxWidth: '90vw',
                padding: '0',
                fontFamily: "'Helvetica Neue', Arial, Helvetica, sans-serif",
                fontSize: '14px',
            });
            backdrop.appendChild(dialog);

            const header = document.createElement('div');
            Object.assign(header.style, {
                padding: '12px 16px',
                borderBottom: '1px solid #ddd',
                fontWeight: '600',
            });
            header.textContent = 'Select a Node';
            dialog.appendChild(header);

            const list = document.createElement('div');
            Object.assign(list.style, {
                maxHeight: '300px',
                overflowY: 'auto',
            });
            dialog.appendChild(list);

            Object.entries(mockNodes).forEach(([id, node]) => {
                const row = document.createElement('div');
                Object.assign(row.style, {
                    padding: '8px 16px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    borderBottom: '1px solid #eee',
                });
                row.addEventListener('mouseenter', () => {
                    row.style.background = '#f0f0f0';
                });
                row.addEventListener('mouseleave', () => {
                    row.style.background = '';
                });
                const swatch = document.createElement('div');
                Object.assign(swatch.style, {
                    width: '20px',
                    height: '20px',
                    borderRadius: '3px',
                    background: node._def?.color || '#ddd',
                    border: '1px solid rgba(0,0,0,0.1)',
                    flexShrink: '0',
                });
                row.appendChild(swatch);
                const label = document.createElement('span');
                label.textContent = `${node.name || node.type} (${id})`;
                row.appendChild(label);
                row.addEventListener('click', () => {
                    backdrop.remove();
                    opts.onselect({ id });
                });
                list.appendChild(row);
            });

            const footer = document.createElement('div');
            Object.assign(footer.style, {
                padding: '10px 16px',
                borderTop: '1px solid #ddd',
                textAlign: 'right',
            });
            const cancelBtn = document.createElement('button');
            cancelBtn.textContent = 'Cancel';
            Object.assign(cancelBtn.style, {
                padding: '6px 16px',
                border: '1px solid #ccc',
                borderRadius: '4px',
                cursor: 'pointer',
                background: '#fff',
            });
            cancelBtn.addEventListener('click', () => {
                backdrop.remove();
                opts.oncancel();
            });
            footer.appendChild(cancelBtn);
            dialog.appendChild(footer);

            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) {
                    backdrop.remove();
                    opts.oncancel();
                }
            });

            document.body.appendChild(backdrop);
        },
    };
})();

// Initialize with default preset
applyContextPreset('default+memory');

const preview: Preview = {
    globalTypes: {
        contextStores: {
            description: 'RED.settings.context store configuration',
            toolbar: {
                title: 'Context Stores',
                icon: 'database',
                items: [
                    { value: 'default+memory', title: 'default + memory' },
                    { value: 'memory+file', title: 'memory + file' },
                    { value: 'single', title: 'single (no dropdown)' },
                    { value: 'three', title: 'default + memory + file' },
                    { value: 'none', title: 'none (no context)' },
                ],
                dynamicTitle: true,
            },
        },
    },
    decorators: [
        (story, context) => {
            applyContextPreset(
                context.globals.contextStores || 'default+memory',
            );
            return story();
        },
    ],
    parameters: {
        controls: {
            matchers: {
                color: /(background|color)$/i,
                date: /Date$/i,
            },
        },
        backgrounds: {
            default: 'light',
            values: [
                {
                    name: 'light',
                    value: '#ffffff',
                },
                {
                    name: 'dark',
                    value: '#1a1a1a',
                },
                {
                    name: 'node-red',
                    value: '#f6f6f6',
                },
            ],
        },
        a11y: {
            // 'todo' - show a11y violations in the test UI only
            // 'error' - fail CI on a11y violations
            // 'off' - skip a11y checks entirely
            test: 'todo',
        },
    },
};

export default preview;
