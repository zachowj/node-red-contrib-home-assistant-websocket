import {
    HA_CHOICE_KINDS,
    type HaChoice,
    type HaDataMap,
} from '../data/ha-data-source.js';
import { svgIcon } from './entity-icon.js';

/** A suggested value. One whose label isn't the value has it as description. */
export interface Suggestion {
    value: string;
    label: string;
    description?: string;
    /** An inline SVG string. */
    icon?: string;
}

/** Every kind of data the suggestions can come from. */
export const SUGGESTION_KINDS = [
    'entities',
    'icons',
    ...HA_CHOICE_KINDS,
] as const;

type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

/** Reads one kind of the server's data; `undefined` until it has arrived. */
export type SuggestionData = <K extends SuggestionKind>(
    kind: K,
) => HaDataMap[K] | undefined;

/** The languages Home Assistant's own interface is translated into. */
const LANGUAGES =
    'af ar bg bn bs ca cs cy da de el en en-GB eo es es-419 et eu fa fi fr fy ga gl gsw he hi hr hu hy id is it ja ka ko lb lt lv mk ml ms nb nl nn pl pt pt-BR ro ru sk sl sq sr sr-Latn sv ta te th tr uk ur vi zh-Hans zh-Hant'.split(
        ' ',
    );

const plain = (value: string): Suggestion => ({ value, label: value });

const named = (value: string, name?: string | null): Suggestion =>
    name && name !== value
        ? { value, label: name, description: value }
        : plain(value);

const byLabel = (a: Suggestion, b: Suggestion) =>
    a.label.localeCompare(b.label);

const fromChoices = (choices: HaChoice[] = []) =>
    choices.map(({ id, name }) => named(id, name)).sort(byLabel);

const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];

/** Codes with their name in the browser's language. */
function fromCodes(codes: string[], type: 'language' | 'region') {
    const names = new Intl.DisplayNames(undefined, { type });
    return codes
        .map((code) => {
            try {
                return named(code, names.of(code));
            } catch {
                // not a code the browser can read
                return plain(code);
            }
        })
        .sort(byLabel);
}

/** The entity ids a `state` selector names itself, as a list. */
const listOf = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : strings(value);

/** Domains whose state is one choice among those in their `options`. */
const OPTION_ATTRIBUTE_DOMAINS: Record<string, string> = {
    input_select: 'options',
    select: 'options',
};

/**
 * Suggestions for a string-id field. A `state` selector offers the states (or
 * the values of its `attribute`) of the entities it names, else of `entityIds`;
 * the other selectors have none.
 */
export function stateSuggestions(
    config: Record<string, unknown>,
    entityIds: readonly string[],
    entities: Record<
        string,
        { state: string; attributes?: Record<string, unknown> } | undefined
    >,
): string[] {
    const own = listOf(config.entity_id);
    const ids = own.length ? own : entityIds;
    const configured =
        typeof config.attribute === 'string' ? config.attribute : undefined;
    const out = new Set<string>();
    for (const id of ids) {
        const entity = entities[id];
        if (!entity) continue;
        // as Home Assistant does: these hold their choices in an attribute
        const attribute =
            configured ?? OPTION_ATTRIBUTE_DOMAINS[id.split('.')[0]];
        if (!attribute) {
            out.add(entity.state);
            continue;
        }
        const attrs = entity.attributes ?? {};
        for (const key of [attribute, `${attribute}_list`, `${attribute}s`]) {
            const value = attrs[key];
            if (Array.isArray(value)) {
                value.forEach((v) => typeof v === 'string' && out.add(v));
                break;
            }
            if (typeof value === 'string' && key === attribute) {
                out.add(value);
            }
        }
    }
    return [...out];
}

/**
 * The attribute names of the entities a field targets: the selector's own
 * `entity_id`, else `entityIds`. Falls back to the sent attribute keys for
 * entity data without `attribute_names`.
 */
export function attributeNameSuggestions(
    config: Record<string, unknown>,
    entityIds: readonly string[],
    entities: Record<
        string,
        | {
              attribute_names?: string[];
              attributes?: Record<string, unknown>;
          }
        | undefined
    >,
): string[] {
    const own = listOf(config.entity_id);
    const names = new Set<string>();
    for (const id of own.length ? own : entityIds) {
        const entity = entities[id];
        for (const name of entity?.attribute_names ??
            Object.keys(entity?.attributes ?? {})) {
            names.add(name);
        }
    }
    return [...names];
}

type Source = (
    config: Record<string, unknown>,
    data: SuggestionData,
    entityIds: readonly string[],
) => Suggestion[];

const apps: Source = (_, data) => fromChoices(data('apps'));
// a kind no shipped action uses, or one with values the user knows
const nothing: Source = () => [];

/**
 * Where the suggestions come from, for each selector whose value is a string id.
 * One listed here gets a box with suggestions, or a list of them.
 */
const SOURCES = new Map<string, Source>([
    [
        'state',
        (config, data, entityIds) =>
            stateSuggestions(config, entityIds, data('entities') ?? {}).map(
                plain,
            ),
    ],
    [
        'attribute',
        (config, data, entityIds) =>
            attributeNameSuggestions(
                config,
                entityIds,
                data('entities') ?? {},
            ).map(plain),
    ],
    [
        'config_entry',
        ({ integration }, data) =>
            fromChoices(
                data('configEntries')?.filter(
                    ({ domain }) => !integration || domain === integration,
                ),
            ),
    ],
    [
        'theme',
        (config, data) => [
            ...(config.include_default ? [plain('default')] : []),
            ...fromChoices(data('themes')),
        ],
    ],
    [
        'conversation_agent',
        (_, data) => fromChoices(data('conversationAgents')),
    ],
    ['app', apps],
    ['addon', apps],
    [
        'language',
        (config) => {
            const own = strings(config.languages);
            return fromCodes(own.length ? own : LANGUAGES, 'language');
        },
    ],
    ['country', (config) => fromCodes(strings(config.countries), 'region')],
    [
        'icon',
        (_, data) =>
            Object.entries(data('icons')?.named ?? {})
                .map(([name, path]) => ({
                    ...plain(name),
                    icon: svgIcon(path),
                }))
                .sort(byLabel),
    ],
    [
        'statistic',
        // what the recorder keeps statistics of
        (_, data) =>
            Object.values(data('entities') ?? {})
                .filter((entity) =>
                    entity.attribute_names?.includes('state_class'),
                )
                .map((entity) =>
                    named(entity.entity_id, entity.attributes?.friendly_name),
                )
                .sort(byLabel),
    ],
    ['backup_location', nothing],
    ['assist_pipeline', nothing],
]);

// these depend on the entities the user picked, so the form says when they
// have nothing to suggest
const FROM_PICKED_ENTITIES = ['state', 'attribute'];

/** Whether a selector of this kind gets a box with suggestions. */
export const hasSuggestions = (kind?: string): boolean =>
    kind !== undefined && SOURCES.has(kind);

/**
 * The suggestions for a string-id field, from its selector's kind and config, or
 * `undefined` when there is nothing to suggest. A `state` or `attribute` field
 * gives an empty list instead.
 */
export function fieldSuggestions(
    { kind = '', config }: { kind?: string; config: Record<string, unknown> },
    entityIds: readonly string[],
    data: SuggestionData,
): Suggestion[] | undefined {
    const found = SOURCES.get(kind)?.(config, data, entityIds) ?? [];
    return found.length || FROM_PICKED_ENTITIES.includes(kind)
        ? found
        : undefined;
}

/** The name of a suggested value, or an empty string if it has none of its own. */
export function nameOf(value: unknown, items: Suggestion[] = []): string {
    const item = items.find((item) => item.value === value);
    return item?.description ? item.label : '';
}
