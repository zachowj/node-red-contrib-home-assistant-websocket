import { startingValue } from '@ha-websocket/editor-components/field-kind';
import {
    entityConfig,
    type FieldSelector,
} from '@ha-websocket/editor-components/field-schema';
import {
    selectOptions,
    selectorKind,
} from '@ha-websocket/editor-components/selectors';

/** A fake id, so no entity acts. */
export const FAKE_OBJECT_ID = 'ha_check_fake';

export const fakeEntity = (domain: string) => `${domain}.${FAKE_OBJECT_ID}`;

export const EXAMPLE_URL = 'http://example.com/';

/** The first domain an entity selector narrows to, else `fallback`. */
export const entityDomain = (selector: FieldSelector, fallback: string) =>
    entityConfig(selector).domain.split(' ')[0] || fallback;

/*
 * Whether a value is sent as a list. A field of the form takes the shape of its
 * field kind, which gives one value for some selectors that take several.
 * A field inside an object is typed by hand, so it takes the selector's shape.
 */
export const formTakesList = (selector: FieldSelector) =>
    Array.isArray(startingValue({ name: '', label: '', selector }));

const typedTakesList = (selector: FieldSelector) =>
    Object(selector[selectorKind(selector)!]).multiple === true;

export const inList = (value: unknown, takesList: boolean) =>
    takesList && !Array.isArray(value) ? [value] : value;

export interface SampleContext {
    /** The field's selector. */
    selector: FieldSelector;
    /** The selector's own config, `{}` when it has none. */
    config: Record<string, unknown>;
    /** The domain of the action. */
    domain: string;
    /** The table itself, for a selector made of other selectors. */
    samples: SampleTable;
}

/** What a user would type or pick for one selector kind. */
export type Sample = (context: SampleContext) => unknown;

export type SampleTable = Record<string, Sample>;

// a number as text, for actions that take a number from a text box
const text: Sample = () => '1';
const fakeId: Sample = () => FAKE_OBJECT_ID;

const number: Sample = ({ config }) => {
    const { min, max } = config as { min?: number; max?: number };
    return min ?? Math.min(1, max ?? 1);
};

// an option of the list, as a user picks one
const option: Sample = ({ selector }) =>
    selectOptions(selector)[0]?.value ?? '1';

// an object selector naming its fields takes a value per field; any other also
// takes text, typed as is
const object: Sample = ({ config, domain, samples }) => {
    const { fields, multiple } = config as {
        fields?: Record<string, { selector: FieldSelector }>;
        multiple?: boolean;
    };
    if (!fields) return '1';
    const value = Object.fromEntries(
        Object.entries(fields).map(([name, { selector }]) => {
            const kind = selectorKind(selector)!;
            const config = Object(selector[kind]);
            const item = samples[kind]?.({ selector, config, domain, samples });
            return [name, inList(item, typedTakesList(selector))];
        }),
    );
    return multiple ? [value] : value;
};

/**
 * By selector kind, for a field the form leaves empty. A kind that takes a list
 * in the form gets its sample wrapped in one.
 */
export const SAMPLE_VALUES: SampleTable = {
    boolean: () => false,
    number,
    text: ({ config }) =>
        config.type === 'url'
            ? EXAMPLE_URL
            : config.type === 'email'
              ? 'ha_check@example.com'
              : config.type === 'time'
                ? '12:00:00'
                : config.type === 'datetime-local'
                  ? '2026-01-01 12:00:00'
                  : '1',
    template: text,
    select: option,
    button_toggle: option,
    constant: ({ config }) => config.value,
    entity: ({ selector, domain }) =>
        fakeEntity(entityDomain(selector, domain)),
    area: fakeId,
    device: fakeId,
    floor: fakeId,
    label: fakeId,
    date: () => '2026-01-01',
    time: () => '12:00:00',
    datetime: () => '2026-01-01 12:00:00',
    duration: () => ({ seconds: 1 }),
    color_rgb: () => [255, 0, 0],
    color_temp: ({ config }) =>
        config.min ?? (config.unit === 'kelvin' ? 3000 : 300),
    media: () => ({
        media_content_id: 'http://example.com/ha_check.mp3',
        media_content_type: 'music',
    }),
    object,
    target: ({ domain }) => ({ entity_id: fakeEntity(domain) }),
    location: () => ({ latitude: 0, longitude: 0 }),
    file: fakeId,
    // a state of the targeted entity; `climate` states are its HVAC modes
    state: ({ domain }) => (domain === 'climate' ? 'heat' : 'on'),
    attribute: () => 'friendly_name',
    icon: () => 'mdi:home',
    theme: () => 'default',
    language: () => 'en',
    country: () => 'US',
    config_entry: fakeId,
    addon: fakeId,
    app: fakeId,
    backup_location: fakeId,
    // one of those there are to pick
    conversation_agent: () => 'conversation.home_assistant',
    assist_pipeline: fakeId,
    statistic: ({ domain }) => fakeEntity(domain),
};

const wrongSample: Sample = () => ({ ha_check_wrong: true });

export const isWrong = (sample: Sample | undefined) => sample === wrongSample;

/** `samples` with a value for `kind` that Home Assistant has to reject. */
export function withWrongSample(
    samples: SampleTable,
    kind: string,
): SampleTable {
    if (!samples[kind]) throw new Error(`No sample for selector kind ${kind}`);
    return { ...samples, [kind]: wrongSample };
}
