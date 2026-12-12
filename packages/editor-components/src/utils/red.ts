/**
 * Typed adapter over `window.RED`. Every Node-RED editor API the lib uses goes
 * through `getRed()`; nothing else reads `window.RED`. Adding an entry is a
 * deliberate change to `REDAllowlist` and the typed interface below. Home
 * Assistant data never comes through `RED`.
 */

/** Global settings, matching Node-RED's `RED.settings` pattern. */
export interface NRSettings {
    context?: {
        stores: string[];
        default: string;
    };
}

/** Options for RED.editor.editJSON / editExpression / editBuffer. */
export interface EditorEditOptions {
    value: string;
    stateId?: string;
    focus?: boolean;
    complete: (value: string) => void;
}

export interface RedAdapter {
    _?: (id: string, options?: Record<string, unknown>) => string;
    settings?: NRSettings;
    utils?: {
        getContextKeys?: (
            scope: string,
            store: string,
            searchKey: string,
        ) => Promise<string[]>;
        parseContextKey?: (value: string) => unknown;
        validatePropertyExpression?: (value: string) => boolean;
        getEnvVars?: () => string[];
        getNodeLabel?: (
            node: { name?: string; type: string; id: string },
            defaultLabel?: string,
        ) => string;
        getNodeColor?: (type: string, def?: unknown) => string;
    };
    editor?: {
        editJSON?: (options: EditorEditOptions) => void;
        editExpression?: (options: EditorEditOptions) => void;
        editBuffer?: (options: EditorEditOptions) => void;
        generateViewStateId?: (
            prefix: string,
            instance: unknown,
            type: string,
        ) => string;
    };
    nodes?: {
        node?: (id: string) => {
            id: string;
            type: string;
            name?: string;
            _def?: { color?: string };
        } | null;
        registry?: {
            getNodeDefinitions?: (opts: {
                configOnly: boolean;
                filter?: (def: {
                    type: string;
                    set: { module: string; id: string; enabled?: boolean };
                }) => boolean;
            }) => Array<{
                type: string;
                set: { module: string; id: string; enabled?: boolean };
            }>;
        };
    };
    tray?: {
        hide?: () => void;
        show?: () => void;
    };
    view?: {
        selectNodes?: (opts: {
            single?: boolean;
            filter?: (node: { id: string; type: string }) => boolean;
            selected?: string[];
            onselect: (selection: { id: string }) => void;
            oncancel: () => void;
        }) => void;
    };
}

const REDAllowlist = [
    '_',
    'settings',
    'utils',
    'editor',
    'nodes',
    'tray',
    'view',
] as const satisfies ReadonlyArray<keyof RedAdapter>;

declare global {
    interface Window {
        RED?: unknown;
    }
}

/** The allowlisted slice of `window.RED`, or undefined when RED is absent. */
export function getRed(): RedAdapter | undefined {
    const red =
        typeof window === 'undefined'
            ? undefined
            : (window.RED as Record<string, unknown> | undefined);
    if (!red) return undefined;
    const adapter: Record<string, unknown> = {};
    for (const key of REDAllowlist) {
        if (key in red) adapter[key] = red[key];
    }
    return adapter as RedAdapter;
}

/** Write `RED.settings` (used by Storybook and tests; creates RED if absent). */
export function setRedSettings(settings: NRSettings): void {
    if (typeof window === 'undefined') return;
    const w = window as { RED?: Record<string, unknown> };
    if (!w.RED) w.RED = {};
    w.RED.settings = settings;
}
