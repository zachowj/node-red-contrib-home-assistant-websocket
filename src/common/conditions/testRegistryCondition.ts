import { TypedInputTypes } from '../../const';
import { andThen, MaybeAsync } from '../../helpers/maybeAsync';
import { registryComparators } from '../../helpers/migrate';
import { getDeviceAreaId } from '../../helpers/utils';
import type Websocket from '../../homeAssistant/Websocket';
import {
    DeepReadonly,
    HassArea,
    HassEntityRegistryEntry,
    HassLabel,
} from '../../types/home-assistant';
import type { ConditionContext } from './evaluateConditions';
import { simpleComparison } from './simpleComparison';
import type { RegistryCondition, RegistryOperator } from './types';

export type Registry = Pick<
    Websocket,
    'getEntity' | 'getDevice' | 'getArea' | 'getFloor' | 'getLabel'
>;

/**
 * A number as its text, so a numeric registry property such as a floor's
 * level matches the String value the editor offers.
 */
const asText = (value: unknown) =>
    typeof value === 'number' ? String(value) : value;

/** Tests the device, area, floor or labels of the entity being tested. */
export function testRegistryCondition(
    condition: RegistryCondition,
    ctx: ConditionContext,
): MaybeAsync<boolean> {
    const { registry, entity: state } = ctx;
    const entity = state && registry?.getEntity(state.entity_id);
    if (!registry || !entity) return false;

    if (condition.condition === 'label') {
        return andThen(resolveExpected(condition, ctx), (expected) =>
            hasLabel(condition, entity, expected, registry),
        );
    }

    const subject = registrySubject(condition.condition, entity, registry);
    const actual = (subject as Record<string, unknown> | undefined)?.[
        condition.property
    ];
    // A missing device, area, floor or property fails whatever the operator,
    // while a null property is compared like any other value
    if (actual === undefined) return false;

    return andThen(resolveExpected(condition, ctx), (expected) =>
        compare(condition.operator, actual, expected),
    );
}

/**
 * The value as a registry rule resolved it, which isn't how other conditions
 * do: `entity` is the whole state, and an unset `msg` parent throws.
 */
function resolveExpected(
    { values: [expected] = [] }: RegistryCondition,
    ctx: ConditionContext,
): unknown {
    if (!expected) return undefined;

    return ctx.typedInputService.resolve(
        expected.value,
        expected.valueType as TypedInputTypes,
        { message: ctx.message, entity: ctx.entity },
    );
}

function compare(
    operator: RegistryCondition['operator'],
    actual: unknown,
    expected: unknown,
): boolean {
    return simpleComparison(
        // msg.payload.rules can carry a comparator the editor never offered
        registryComparators[operator] ?? operator,
        asText(actual),
        asText(expected),
    );
}

function registrySubject(
    type: 'device' | 'area' | 'floor',
    entity: DeepReadonly<HassEntityRegistryEntry>,
    registry: Registry,
) {
    if (type === 'device') {
        return entity.device_id
            ? registry.getDevice(entity.device_id)
            : undefined;
    }

    const area = areaOf(entity, registry);
    if (type === 'area') return area;

    return area?.floor_id ? registry.getFloor(area.floor_id) : undefined;
}

/** The entity's own area, else its device's. */
function areaOf(
    entity: DeepReadonly<HassEntityRegistryEntry>,
    registry: Registry,
): DeepReadonly<HassArea> | undefined {
    const own = entity.area_id ? registry.getArea(entity.area_id) : undefined;
    if (own || !entity.device_id) return own;

    const areaId = getDeviceAreaId(registry.getDevice(entity.device_id), (id) =>
        registry.getDevice(id),
    );
    return areaId ? registry.getArea(areaId) : undefined;
}

/** The label operators that pass only when their opposite matches no label. */
const NEGATED_OPERATORS: Partial<Record<RegistryOperator, RegistryOperator>> = {
    is_not: 'is',
    does_not_contain: 'contains',
    not_in: 'in',
};

/**
 * Whether a label of the entity, its device or its area matches. A negated
 * operator passes only when none does.
 */
function hasLabel(
    { property, operator }: RegistryCondition,
    entity: DeepReadonly<HassEntityRegistryEntry>,
    expected: unknown,
    registry: Registry,
): boolean {
    const device = registrySubject('device', entity, registry) as
        { labels?: readonly string[] } | undefined;
    const labelIds = [
        ...(entity.labels ?? []),
        ...(device?.labels ?? []),
        ...(areaOf(entity, registry)?.labels ?? []),
    ];
    const opposite = NEGATED_OPERATORS[operator];
    const positive = opposite ?? operator;
    // Text is searched for a number as its text. An empty value fails
    // `contains` and its opposite alike, which negating would not
    const value = positive === 'contains' ? asText(expected) : expected;
    if (positive === 'contains' && (typeof value !== 'string' || !value)) {
        return false;
    }

    const matched = labelIds.some((labelId) => {
        const label = registry.getLabel(labelId);
        if (!label) return false;

        // Unlike the other registry conditions, the property isn't turned into text
        return simpleComparison(
            registryComparators[positive] ?? positive,
            label[property as keyof HassLabel],
            value,
        );
    });

    return opposite ? !matched : matched;
}
