import {
    fieldKind,
    initialValue,
    startingValue,
} from '@ha-websocket/editor-components/field-kind';
import { type FieldDef } from '@ha-websocket/editor-components/field-schema';
import { selectorKind } from '@ha-websocket/editor-components/selectors';

import { buildActionCall } from '../../src/nodes/action/buildActionCall';
import { buildFieldSchema } from '../../src/nodes/action/editor/field-schema';
import type { ServiceField } from '../../src/nodes/action/shared';
import { ALSO_NEEDED, FIELD_SAMPLES, PAST_REFUSALS } from './field-samples';
import {
    entityDomain,
    fakeEntity,
    formTakesList,
    inList,
    isWrong,
    SAMPLE_VALUES,
    type SampleTable,
} from './samples';

export interface CheckedAction {
    fields?: Record<string, ServiceField>;
    target?: { entity?: unknown } | null;
}

/** A field the check can't fill. */
export interface Skipped {
    kind: 'skipped';
    /** `not-called`: the action wasn't called, for want of a required field. */
    reason: 'jsonata-only' | 'no-sample' | 'not-called';
    field: string;
    selector: string | undefined;
}

export type CallPlan =
    | {
          kind: 'call';
          /** The optional field added; none in the required-only call. */
          field?: string;
          variant?: Variant;
          data: Record<string, unknown>;
          target: Record<string, unknown>;
      }
    | Skipped;

const isEmpty = (value: unknown) =>
    value === undefined ||
    value === '' ||
    (typeof value === 'object' && value !== null && !Object.keys(value).length);

/**
 * The value the form sends for a field: what it prefills for a required field
 * or puts into an optional one on ticking it, else what the user would enter,
 * taken from the sample table. A wrong sample replaces the form's value too.
 */
function fieldValue(
    action: string,
    field: FieldDef,
    samples: SampleTable,
): { value: unknown } | Skipped {
    const selector = selectorKind(field.selector);
    const skipped = (reason: Skipped['reason']): Skipped => ({
        kind: 'skipped',
        reason,
        field: field.name,
        selector,
    });
    if (!field.selector || !fieldKind(field.selector)) {
        return skipped('jsonata-only');
    }
    const domain = domainOf(action);
    const sample = selector ? samples[selector] : undefined;
    const prefilled = field.required
        ? initialValue(field)
        : startingValue(field);
    if (!isEmpty(prefilled) && !isWrong(sample)) return { value: prefilled };

    const typed =
        FIELD_SAMPLES[`${action}.${field.name}`] ??
        FIELD_SAMPLES[`${domain}.${field.name}`];
    if (typed !== undefined && !isWrong(sample)) return { value: typed };
    if (!sample) return skipped('no-sample');
    const value = sample({
        selector: field.selector,
        config: Object(field.selector[selector!]),
        domain,
        samples,
    });
    return { value: inList(value, formTakesList(field.selector)) };
}

export const domainOf = (action: string) => action.split('.')[0];

/** Every field of an action, those inside sections included. */
const fieldsOf = (definition: CheckedAction) =>
    (buildFieldSchema(definition) ?? []).flatMap((section) => section.fields);

/**
 * Another value a field can end up with, sent besides the one of its main call:
 * a media value without its content type, which the editor lets through, and
 * for a field that takes several, that value in a list and a list of more than
 * one.
 */
export type Variant = 'id-only' | 'id-only-list' | 'list';

function variantsOf(
    action: string,
    field: FieldDef,
    samples: SampleTable,
): { kind: Variant; value: unknown }[] {
    if (selectorKind(field.selector) !== 'media') return [];
    const filled = fieldValue(action, field, samples);
    if ('kind' in filled) return [];
    // the value of a field that takes several is a list
    const [first] = [filled.value].flat();
    const item = Object(first);
    const { media_content_id: id } = item;
    // a wrong sample is checked as it is
    if (id === undefined) return [];
    const idOnly = { media_content_id: id };
    const multiple = Object(field.selector!.media).multiple === true;
    return [
        { kind: 'id-only', value: idOnly },
        ...(multiple
            ? [
                  { kind: 'id-only-list' as const, value: [idOnly] },
                  { kind: 'list' as const, value: [item, item] },
              ]
            : []),
    ];
}

export type FieldPlan =
    | {
          kind: 'field';
          field: string;
          data: Record<string, unknown>;
      }
    | Skipped;

/** The data of a call for each field of an action on its own, sections included. */
export function planFields(
    action: string,
    definition: CheckedAction,
    samples: SampleTable = SAMPLE_VALUES,
): FieldPlan[] {
    return fieldsOf(definition).map((field) => {
        const filled = fieldValue(action, field, samples);
        if ('kind' in filled) return filled;
        const { data } = buildActionCall(
            { fields: { [field.name]: filled.value } },
            definition,
        );
        return {
            kind: 'field',
            field: field.name,
            data,
        };
    });
}

/**
 * The calls of an action: one with its required fields only, then one per
 * optional field added to them, so a refusal names the field, and one per
 * variant of a media value. An action with a
 * required field the check can't fill isn't called at all. `action` is
 * `domain.service`.
 */
export function planCalls(
    action: string,
    definition: CheckedAction,
    samples: SampleTable = SAMPLE_VALUES,
): CallPlan[] {
    const domain = domainOf(action);
    const fields = fieldsOf(definition);

    const configTarget: Record<string, unknown> = {};
    if (definition.target) {
        configTarget.entity_id = fakeEntity(
            entityDomain(
                { entity: { filter: definition.target.entity } },
                domain,
            ),
        );
    }

    // the required fields and what else the action wants, `added` on top
    const call = (
        added?: FieldDef,
        variant?: { kind: Variant; value: unknown },
    ): CallPlan => {
        const needed =
            (added && ALSO_NEEDED[`${action}.${added.name}`]) ??
            ALSO_NEEDED[action] ??
            [];
        const values: Record<string, unknown> = {};
        for (const field of [
            ...fields.filter((f) => f.required || needed.includes(f.name)),
            ...(added ? [added] : []),
        ]) {
            const filled = fieldValue(action, field, samples);
            if ('kind' in filled) return filled;
            values[field.name] = filled.value;
        }
        if (added) Object.assign(values, PAST_REFUSALS[action]);
        if (variant) values[added!.name] = variant.value;
        const { data, target } = buildActionCall(
            { fields: values, configTarget },
            definition,
            action,
        );
        return {
            kind: 'call',
            ...(added && { field: added.name }),
            ...(variant && { variant: variant.kind }),
            data,
            target,
        };
    };

    const base = call();
    if (base.kind === 'skipped') {
        return [
            base,
            ...fields
                .filter((f) => f.name !== base.field)
                .map((f): Skipped => ({
                    kind: 'skipped',
                    reason: 'not-called',
                    field: f.name,
                    selector: selectorKind(f.selector),
                })),
        ];
    }
    const always = ALSO_NEEDED[action] ?? [];
    return [
        base,
        ...fields.flatMap((field) => [
            ...(field.required || always.includes(field.name)
                ? []
                : [call(field)]),
            ...variantsOf(action, field, samples).map((v) => call(field, v)),
        ]),
    ];
}
