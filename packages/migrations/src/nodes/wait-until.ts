import { comparisonToCondition } from '../common/conditions/ifStateToConditions';
import type { Condition } from '../common/conditions/types';
import { IdSelectorType } from '../common/const';
import { TypedInputTypes } from '../const';
import { addNotices, conditionsDiffer } from '../upgradeNotices';

export default [
    {
        version: 0,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 0,
                entityIdFilterType: schema.entityIdFilterType || 'exact',
                timeoutType: schema.timeoutType || 'num',
            };

            if (newSchema.blockInputOverrides === undefined) {
                newSchema.blockInputOverrides = true;
            }
            if (newSchema.checkCurrentState === undefined) {
                newSchema.checkCurrentState = false;
            }
            return newSchema;
        },
    },
    {
        version: 1,
        up: (schema: any) => {
            const newSchema: {
                version: number;
                entityId: string | string[];
                entityIdFilterType: 'exact' | 'substring' | 'regex' | 'list';
            } = {
                ...schema,
                version: 1,
            };

            if (
                schema.entityIdFilterType === 'substring' &&
                schema.entityId?.includes(',')
            ) {
                newSchema.entityIdFilterType = 'list';
                newSchema.entityId = schema.entityId
                    .split(',')
                    .map((e: string) => e.trim())
                    .filter((e: string) => e.length > 0);
            }
            return newSchema;
        },
    },
    {
        version: 2,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 2,
                outputProperties: [],
                entityLocation: undefined,
                entityLocationType: undefined,
            };

            if (schema.entityLocationType !== 'none') {
                newSchema.outputProperties.push({
                    property: schema.entityLocation,
                    propertyType: schema.entityLocationType,
                    value: '',
                    valueType: TypedInputTypes.Entity,
                });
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
                entities: [],

                entityId: undefined,
                entityIdFilterType: undefined,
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
            switch (schema.entityIdFilterType) {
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
        // The property, comparator and value become a condition tree
        version: 4,
        up: (schema: any) => {
            const { comparator, value, valueType } = schema;
            const conditions: Condition[] = [];

            if (comparator !== 'jsonata') {
                conditions.push(
                    comparisonToCondition({
                        property: schema.property,
                        operator: comparator,
                        value,
                        valueType,
                    }),
                );
            } else if (value) {
                // A blank expression always passed
                conditions.push({ condition: 'jsonata', expression: value });
            }

            return {
                ...schema,
                version: 4,
                conditions: { condition: 'and', conditions },
                property: undefined,
                comparator: undefined,
                value: undefined,
                valueType: undefined,
            };
        },
    },
    {
        // Upgrade notices
        version: 5,
        up: (schema: any) =>
            addNotices(
                { ...schema, version: 5 },
                conditionsDiffer(schema.conditions) && 'conditions',
            ),
    },
];
