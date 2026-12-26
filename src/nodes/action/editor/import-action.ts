import { accepts } from '@ha-websocket/editor-components/field-kind';
import {
    type FieldSection,
    type FieldValue,
    fixedEntryFor,
    JSONATA,
} from '@ha-websocket/editor-components/field-schema';
import { isPlainObject } from '@ha-websocket/editor-components/selectors';
import { parse } from 'yaml';

import { ACTION_QUIRKS } from '../quirks';
import type { ActionTargets } from '../shared';

/** The target kinds, by the key Home Assistant gives each. */
const TARGET_KEYS = {
    entity_id: 'entity',
    device_id: 'device',
    area_id: 'area',
    floor_id: 'floor',
    label_id: 'label',
} as const;

type TargetKey = keyof typeof TARGET_KEYS;

export type ImportedTargets = Required<ActionTargets>;

/** Why a paste was turned down; the dialog words each one. */
export type ImportError =
    'empty' | 'invalid' | 'not_one_step' | 'not_a_step' | 'no_action';

/** Where each key of the pasted step went. */
export interface ImportSummary {
    /** Target keys filled from `target:`. */
    targets: string[];
    /** Keys that became action fields. */
    fields: string[];
    /** Keys that went to data. */
    data: string[];
    /**
     * Keys put somewhere other than where they were written (the older
     * `entity_id` becomes a target). Shown so the user sees what changed.
     */
    moved: string[];
    /** Keys that were not imported. */
    skipped: string[];
    /** True when the node's JSONata data stays and an import does not apply data. */
    jsonata: boolean;
}

export interface ImportedCall {
    action: string;
    targets: ImportedTargets;
    fields: FieldValue;
    data: Record<string, unknown>;
    summary: ImportSummary;
}

export interface ParseOptions {
    /** The node holds JSONata data that an import must not replace. */
    jsonata?: boolean;
}

export type ImportResult =
    { ok: true; call: ImportedCall } | { ok: false; error: ImportError };

export const isTemplated = (value: unknown): boolean => {
    const text = JSON.stringify(value) ?? '';
    return text.includes('{{') || text.includes('{%');
};

/** Whether the form would send `value`, a one-item list, as the item itself. */
export const sendsAsItem = (action: string, key: string, value: unknown) =>
    Boolean(ACTION_QUIRKS[action]?.singleValue?.includes(key)) &&
    Array.isArray(value) &&
    value.length === 1;

/** An action's fields by name, the keys a data key can match. */
export const fieldsByName = (schema: FieldSection[] | undefined) =>
    new Map(
        (schema ?? []).flatMap((section) =>
            section.fields.map((field) => [field.name, field] as const),
        ),
    );

/** Sets an own key, so that a key such as `__proto__` stays plain data. */
const put = (target: Record<string, unknown>, key: string, value: unknown) =>
    Object.defineProperty(target, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
    });

/** A target value as a list of fixed ids, or `undefined` when it isn't one. */
function toIds(value: unknown): string[] | undefined {
    const items =
        typeof value === 'string'
            ? value.split(',').map((id) => id.trim())
            : Array.isArray(value)
              ? value
              : undefined;
    if (!items || !items.every((id) => typeof id === 'string')) {
        return undefined;
    }
    const ids = (items as string[]).filter(Boolean);
    if (ids.some((id) => isTemplated(id) || id === 'all' || id === 'none')) {
        return undefined;
    }
    return ids;
}

function readStep(
    text: string,
): { step: Record<string, unknown> } | { error: ImportError } {
    if (!text.trim()) return { error: 'empty' };
    let parsed: unknown;
    try {
        parsed = parse(text);
    } catch {
        return { error: 'invalid' };
    }
    if (Array.isArray(parsed)) {
        if (parsed.length !== 1) return { error: 'not_one_step' };
        parsed = parsed[0];
    }
    if (!isPlainObject(parsed)) return { error: 'not_a_step' };
    return { step: parsed };
}

/**
 * Reads one action step copied from Home Assistant (YAML or JSON, `action` or
 * `service`) into the values for the node. Data keys that match a field of
 * the action become fixed values where the field accepts them (see `accepts`);
 * other values, unmatched keys and templated ones stay in data. JSONata data
 * can't take keys, so there a value a field doesn't accept becomes its JSONata
 * value, and `null` is left out. `schemaFor` gives the fields of an action, or
 * `undefined` when none are known, and then all of `data:` goes to data.
 */
export function parseActionCall(
    text: string,
    schemaFor: (action: string) => FieldSection[] | undefined,
    options: ParseOptions = {},
): ImportResult {
    const read = readStep(text);
    if ('error' in read) return { ok: false, error: read.error };
    const stepKeys = read.step;

    const action = stepKeys.action ?? stepKeys.service;
    if (typeof action !== 'string' || !action.trim()) {
        return { ok: false, error: 'no_action' };
    }
    const name = action.trim();

    const targets: ImportedTargets = {
        entity: [],
        device: [],
        area: [],
        floor: [],
        label: [],
    };
    const data: Record<string, unknown> = {};
    const fields: FieldValue = {};
    const summary: ImportSummary = {
        targets: [],
        fields: [],
        data: [],
        moved: [],
        skipped: [],
        jsonata: Boolean(options.jsonata),
    };

    const addTarget = (key: TargetKey, ids: string[]) => {
        const kind = TARGET_KEYS[key];
        targets[kind] = [...new Set([...targets[kind], ...ids])];
    };

    if (isPlainObject(stepKeys.target)) {
        for (const [key, value] of Object.entries(stepKeys.target)) {
            if (!Object.prototype.hasOwnProperty.call(TARGET_KEYS, key)) {
                summary.skipped.push(`target.${key}`);
                continue;
            }
            const ids = toIds(value);
            if (ids) {
                addTarget(key as TargetKey, ids);
                summary.targets.push(key);
            } else {
                put(data, key, value);
                summary.data.push(`target.${key}`);
            }
        }
    }

    // the older way of writing a target
    if (stepKeys.entity_id !== undefined) {
        const ids = toIds(stepKeys.entity_id);
        if (ids) {
            addTarget('entity_id', ids);
            summary.moved.push('entity_id');
        } else {
            put(data, 'entity_id', stepKeys.entity_id);
            summary.data.push('entity_id');
        }
    }

    const known = fieldsByName(schemaFor(name));
    if (isPlainObject(stepKeys.data)) {
        for (const [key, value] of Object.entries(stepKeys.data)) {
            const field = known.get(key);
            const matched = field && !isTemplated(value) ? field : undefined;
            const fixed =
                matched && !sendsAsItem(name.toLowerCase(), key, value)
                    ? accepts(matched, value)
                    : undefined;
            if (matched && fixed !== undefined) {
                fields[key] = fixedEntryFor(matched, fixed);
            } else if (matched && summary.jsonata && value !== null) {
                fields[key] = { type: JSONATA, value: JSON.stringify(value) };
            } else {
                put(data, key, value);
                summary.data.push(key);
                continue;
            }
            summary.fields.push(key);
        }
    }

    // JSONata data is an expression; it can't take keys, so it stays as is
    if (summary.jsonata) {
        summary.skipped.push(...summary.data);
        summary.data = [];
    }

    const handled = new Set([
        'action',
        'service',
        'target',
        'entity_id',
        'data',
    ]);
    for (const key of Object.keys(stepKeys)) {
        if (!handled.has(key)) summary.skipped.push(key);
    }
    // `service` is read only when there's no `action`
    if (stepKeys.action !== undefined && stepKeys.service !== undefined) {
        summary.skipped.push('service');
    }

    return {
        ok: true,
        call: {
            action: name,
            targets,
            fields,
            data,
            summary,
        },
    };
}

/** What the node holds now, to know whether an import would replace work. */
export interface CurrentValues {
    action: string;
    targets: Record<string, string[] | undefined>;
    fields: FieldValue;
    data: string;
}

export function hasExistingValues(current: CurrentValues): boolean {
    return (
        current.action.trim() !== '' ||
        Object.values(current.targets).some((ids) => ids?.length) ||
        Object.keys(current.fields).length > 0 ||
        current.data.trim() !== ''
    );
}
