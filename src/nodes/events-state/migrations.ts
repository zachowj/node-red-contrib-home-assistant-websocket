import type {
    Comparison,
    Condition,
    ConditionGroup,
    ConditionValue,
    Operator,
} from '../../common/conditions/types';
import { IdSelectorType } from '../../common/const';

const casts: Record<string, Comparison['cast']> = {
    num: 'number',
    bool: 'boolean',
    habool: 'ha_boolean',
};

// The keys that aren't an operator of a condition. The last five were only
// stored by very old flows.
const operators: Record<string, Operator> = {
    includes: 'in',
    does_not_include: 'not_in',
    cont: 'contains',
    greater_than: 'gt',
    less_than: 'lt',
    '>': 'gt',
    '>=': 'gte',
    '<': 'lt',
    '<=': 'lte',
};

function toConditions(schema: any): ConditionGroup {
    const { ifState, ifStateType, ifStateOperator, stateType } = schema;
    const root = (...conditions: Condition[]): ConditionGroup => ({
        condition: 'and',
        conditions,
    });
    // The Home Assistant boolean type has no value of its own
    const isHaBoolean = ifStateType === 'habool';

    if (!ifState && !isHaBoolean) return root();

    if (ifStateOperator === 'jsonata') {
        return root({ condition: 'jsonata', expression: ifState });
    }

    const cast = casts[stateType];
    const leaf = (operator: string, values: any[]): Condition => ({
        condition: 'trigger_entity',
        state: 'new',
        property: 'state',
        operator: (operators[operator] ?? operator) as Operator,
        values: values as ConditionValue[],
        ...(cast && { cast }),
    });

    if (isHaBoolean) {
        const negated = ['is_not', 'does_not_include'].includes(
            ifStateOperator,
        );
        return root(leaf(negated ? 'is_false' : 'is_true', []));
    }

    if (ifStateType === 're') {
        const regex = leaf('regex', [{ value: ifState, valueType: 'str' }]);
        return root(
            ifStateOperator === 'is_not'
                ? { condition: 'not', conditions: [regex] }
                : regex,
        );
    }

    // A list typed into the node is split; a value looked up is used whole
    const isTypedList =
        ['includes', 'does_not_include'].includes(ifStateOperator) &&
        ['str', 'num', 'bool'].includes(ifStateType);
    const values = isTypedList
        ? String(ifState)
              .split(',')
              .map((value) => value.trim())
        : [ifState];

    return root(
        leaf(
            ifStateOperator,
            values.map((value) => ({ value, valueType: ifStateType })),
        ),
    );
}

export default [
    {
        version: 0,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 0,
                state_type:
                    schema.state_type !== undefined ? schema.state_type : 'str',
                halt_if_type:
                    schema.halt_if_type !== undefined
                        ? schema.halt_if_type
                        : 'str',
                halt_if_compare:
                    schema.halt_if_compare !== undefined
                        ? schema.halt_if_compare
                        : 'is',
            };

            return newSchema;
        },
    },
    {
        // CHANGES:
        // - if state changed to send true condition to the first out and false to the second
        version: 1,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 1,
                ignorePrevStateNull: false,
                ignorePrevStateUnknown: false,
                ignorePrevStateUnavailable: false,
                ignoreCurrentStateUnknown: false,
                ignoreCurrentStateUnavailable: false,
            };

            return newSchema;
        },
    },
    {
        version: 2,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 2,
                for: schema.for !== undefined ? schema.for : '0',
                forType: schema.forType || 'num',
                forUnits: schema.forUnits || 'minutes',
            };

            return newSchema;
        },
    },
    {
        version: 3,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 3,
                outputProperties: [
                    {
                        property: 'payload',
                        propertyType: 'msg',
                        value: '',
                        valueType: 'entityState',
                    },
                    {
                        property: 'data',
                        propertyType: 'msg',
                        value: '',
                        valueType: 'eventData',
                    },
                    {
                        property: 'topic',
                        propertyType: 'msg',
                        value: '',
                        valueType: 'triggerId',
                    },
                ],
            };

            return newSchema;
        },
    },
    {
        version: 4,
        up: (schema: any) => {
            const newSchema: {
                version: number;
                entityidfilter: string | string[];
                entityidfiltertype: 'exact' | 'substring' | 'regex' | 'list';
            } = {
                ...schema,
                version: 4,
            };

            if (
                schema.entityidfiltertype === 'substring' &&
                schema.entityidfilter?.includes(',')
            ) {
                newSchema.entityidfiltertype = 'list';
                newSchema.entityidfilter = schema.entityidfilter
                    .split(',')
                    .map((e: string) => e.trim())
                    .filter((e: string) => e.length > 0);
            }
            return newSchema;
        },
    },
    {
        version: 5,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 5,
                entityId: schema.entityidfilter,
                entityIdType: schema.entityidfiltertype,
                ifState: schema.haltifstate,
                ifStateType: schema.halt_if_type,
                ifStateOperator: schema.halt_if_compare,
                outputInitially: schema.outputinitially,
                stateType: schema.state_type,
                outputOnlyOnStateChange: schema.output_only_on_state_change,
                exposeAsEntityConfig: '',
            };

            newSchema.entityidfilter = undefined;
            newSchema.entityidfiltertype = undefined;
            newSchema.haltifstate = undefined;
            newSchema.halt_if_type = undefined;
            newSchema.halt_if_compare = undefined;
            newSchema.outputinitially = undefined;
            newSchema.state_type = undefined;
            newSchema.output_only_on_state_change = undefined;
            newSchema.exposeToHomeAssistant = undefined;
            newSchema.haConfig = undefined;

            return newSchema;
        },
    },

    {
        version: 6,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 6,
                entities: [],

                entityId: undefined,
                entityIdType: undefined,
            };

            const entitites: {
                [IdSelectorType.Entity]: string[];
                [IdSelectorType.Substring]: string[];
                [IdSelectorType.Regex]: string[];
            } = {
                [IdSelectorType.Entity]: [],
                [IdSelectorType.Substring]: [],
                [IdSelectorType.Regex]: [],
            };
            switch (schema.entityIdType) {
                case 'list':
                    entitites[IdSelectorType.Entity] = schema.entityId;
                    break;
                case 'exact':
                    entitites[IdSelectorType.Entity] = [schema.entityId];
                    break;
                case 'substring':
                    entitites[IdSelectorType.Substring] = [schema.entityId];
                    break;
                case 'regex':
                    entitites[IdSelectorType.Regex] = [schema.entityId];
                    break;
            }
            newSchema.entities = entitites;

            return newSchema;
        },
    },
    {
        // The If State check becomes a condition tree
        version: 7,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 7,
                conditions: toConditions(schema),
                ifState: undefined,
                ifStateType: undefined,
                ifStateOperator: undefined,
                stateType: undefined,
            };

            return newSchema;
        },
    },
];
