import { IdSelectorType } from '../common/const';
import { comparatorGroup, ComparatorType, TypedInputTypes } from '../const';
import { addNotices, hasBlankEntity } from '../upgradeNotices';

export enum TargetType {
    ThisEntity = 'this_entity',
    EntityId = 'entity_id',
}

export enum PropertyType {
    CurrentState = 'current_state',
    PreviousState = 'previous_state',
    Property = 'property',
}

export interface Constraint {
    targetType: TargetType;
    targetValue: string;
    propertyType: PropertyType;
    propertyValue: string;
    comparatorType: ComparatorType;
    comparatorValueDatatype: TypedInputTypes;
    comparatorValue: string;
}

export enum MessageType {
    Default = 'default',
    Custom = 'custom',
    Payload = 'payload',
}

export enum ComparatorPropertyType {
    Always = 'always',
    CurrentState = 'current_state',
    PreviousState = 'previous_state',
    Property = 'property',
}

export interface CustomOutput {
    messageType: MessageType;
    messageValue: string;
    messageValueType: TypedInputTypes;
    comparatorPropertyType: ComparatorPropertyType;
    comparatorPropertyValue: string;
    comparatorType: ComparatorType;
    comparatorValue: string;
    comparatorValueDataType: TypedInputTypes;
}

/** Whether the comparator checks the value against a list. */
export const isListComparator = (comparator: string) =>
    comparatorGroup(comparator) === 'list';

// State Type Boolean casts the state to true or false before it's compared
const statePaths = ['new_state.state', 'old_state.state'];

export const isCastConstraint = (stateType: string, constraint: Constraint) =>
    stateType === 'habool' &&
    constraint.targetType === TargetType.ThisEntity &&
    statePaths.includes(constraint.propertyValue);

export const isCastOutput = (stateType: string, output: CustomOutput) =>
    stateType === 'habool' &&
    output.comparatorPropertyType !== ComparatorPropertyType.Always &&
    statePaths.includes(output.comparatorPropertyValue);

// `is` can't match the list of boolean values that habool stands for
const listComparators: Record<string, string> = {
    is: 'includes',
    is_not: 'does_not_include',
};
// and on a cast state, the list can't hold the true or false being compared
const castComparators: Record<string, string> = {
    is: 'is',
    includes: 'is',
    is_not: 'is_not',
    does_not_include: 'is_not',
};

function migrateHaboolRow(
    row: any,
    typeField: 'comparatorValueDatatype' | 'comparatorValueDataType',
    castState: boolean,
) {
    if (row[typeField] !== 'habool') return row;

    const comparatorType = (castState ? castComparators : listComparators)[
        row.comparatorType
    ];
    if (!comparatorType) return row;

    return {
        ...row,
        comparatorType,
        ...(castState && { [typeField]: 'bool', comparatorValue: 'true' }),
    };
}

// The rows that version 6 changed, or that it left to compare as they now do
const hasHaboolRows = (schema: any) =>
    (schema.constraints ?? []).some(
        (row: any) =>
            row.comparatorValueDatatype === 'habool' ||
            (isCastConstraint(schema.stateType, row) &&
                row.comparatorValueDatatype === 'bool'),
    ) ||
    (schema.customOutputs ?? []).some(
        (row: any) =>
            row.comparatorPropertyType !== ComparatorPropertyType.Always &&
            (row.comparatorValueDataType === 'habool' ||
                (isCastOutput(schema.stateType, row) &&
                    row.comparatorValueDataType === 'bool')),
    );

export default [
    {
        version: 0,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 0,
            };
            return newSchema;
        },
    },
    {
        version: 1,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 1,
                inputs: 1,
                enableInput: true,
            };
            return newSchema;
        },
    },
    {
        version: 2,
        up: (schema: any) => {
            const newSchema: {
                version: number;
                entityid: string | string[];
                entityidfiltertype: 'exact' | 'substring' | 'regex' | 'list';
            } = {
                ...schema,
                version: 2,
            };

            if (
                schema.entityidfiltertype === 'substring' &&
                schema.entityid?.includes(',')
            ) {
                newSchema.entityidfiltertype = 'list';
                newSchema.entityid = schema.entityid
                    .split(',')
                    .map((e: string) => e.trim())
                    .filter((e: string) => e.length > 0);
            }
            return newSchema;
        },
    },
    {
        version: 3,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 3,
                entityId: schema.entityid,
                entityIdType: schema.entityidfiltertype,
                debugEnabled: schema.debugenabled,
                customOutputs: schema.customoutputs,
                outputInitially: schema.outputinitially,
                stateType: schema.state_type,
                exposeAsEntityConfig: '',
            };

            newSchema.entityid = undefined;
            newSchema.entityidfiltertype = undefined;
            newSchema.debugenabled = undefined;
            newSchema.customoutputs = undefined;
            newSchema.outputinitially = undefined;
            newSchema.state_type = undefined;

            return newSchema;
        },
    },
    {
        version: 4,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 4,
            };

            if (schema.stateType === undefined) {
                newSchema.stateType = 'str';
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
        version: 6,
        up: (schema: any) => ({
            ...schema,
            version: 6,
            constraints: schema.constraints?.map((constraint: any) =>
                migrateHaboolRow(
                    constraint,
                    'comparatorValueDatatype',
                    isCastConstraint(schema.stateType, constraint),
                ),
            ),
            customOutputs: schema.customOutputs?.map((output: any) =>
                migrateHaboolRow(
                    output,
                    'comparatorValueDataType',
                    isCastOutput(schema.stateType, output),
                ),
            ),
        }),
    },
    {
        // Upgrade notices
        version: 7,
        up: (schema: any) =>
            addNotices(
                { ...schema, version: 7 },
                hasBlankEntity(schema.entities) && 'blank-entity',
                hasHaboolRows(schema) && 'habool-rows',
            ),
    },
];
