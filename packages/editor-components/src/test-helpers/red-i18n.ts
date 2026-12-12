import locale from '../locale.json';

const NAMESPACE = 'node-red-contrib-home-assistant-websocket/all:';

/** Resolve a dotted key against the en-US locale. */
function resolve(path: string): string | undefined {
    let node: unknown = locale;
    for (const part of path.split('.')) {
        if (typeof node !== 'object' || node === null) return undefined;
        node = (node as Record<string, unknown>)[part];
    }
    return typeof node === 'string' ? node : undefined;
}

/**
 * A `RED._` mock backed by the lib's en-US locale, with Node-RED's `__arg__`
 * interpolation. Unknown keys return `defaultValue` or the bare key, like
 * i18next. Installed by Storybook's preview and the browser tests.
 */
export function mockRedTranslate(
    id: string,
    options: Record<string, unknown> = {},
): string {
    const key = id.startsWith(NAMESPACE) ? id.slice(NAMESPACE.length) : id;
    const text = resolve(key);
    if (text === undefined) {
        return typeof options.defaultValue === 'string'
            ? options.defaultValue
            : (key.split(':').pop() ?? key);
    }
    return text.replace(/__(\w+)__/g, (_m, name: string) =>
        String(options[name] ?? ''),
    );
}

export function installRedTranslate(): void {
    const w = window as unknown as { RED?: Record<string, unknown> };
    w.RED ??= {};
    w.RED._ = mockRedTranslate;
}
