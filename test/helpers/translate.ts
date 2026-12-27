import { readFileSync } from 'fs';
import { join } from 'path';

const english = JSON.parse(
    readFileSync(join(process.cwd(), 'locales/en-US/index.json'), 'utf8'),
) as Record<string, any>;

/** What RED._ returns for `key` when the system language is English */
export function translateKey(
    key: string,
    params?: Record<string, unknown>,
): string {
    const template = key
        .split('.')
        .reduce<any>((acc, part) => acc?.[part], english);
    let message = typeof template === 'string' ? template : key;
    for (const [param, value] of Object.entries(params ?? {})) {
        message = message.split(`__${param}__`).join(String(value));
    }
    return message;
}
