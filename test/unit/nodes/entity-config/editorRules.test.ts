import { describe, expect, it } from 'vitest';

import {
    configLabel,
    entityTypeRule,
    isValidHaConfig,
} from '../../../../src/nodes/entity-config/editor/editorRules';

describe('entity config type rule', () => {
    it.each([
        [false, 'switch'],
        [true, 'sensor'],
    ])(
        'sets the form type, and hides the type row when it is fixed: %s',
        (isTypeFixed, entityType) => {
            expect(entityTypeRule(isTypeFixed)({ entityType })).toEqual({
                'ha-entity-config-form': { entityType },
                'entity-type-row': { hidden: isTypeFixed },
            });
        },
    );
});

describe('entity config validation', () => {
    it.each([
        ['Foo Bar', false],
        ['foo-bar', false],
        ['foo_bar', true],
        ['', true],
    ])('of the entity ID "%s": %s', (value, valid) => {
        expect(
            isValidHaConfig([{ property: 'object_id', value }], 'switch'),
        ).toBe(valid);
    });

    it.each([
        ['select', [], false],
        ['select', ['a'], true],
        ['switch', [], true],
    ])('of a %s with options %j: %s', (entityType, value, valid) => {
        expect(
            isValidHaConfig([{ property: 'options', value }], entityType),
        ).toBe(valid);
    });

    it('takes a select without an options entry as invalid', () => {
        expect(isValidHaConfig([], 'select')).toBe(false);
    });
});

describe('entity config label', () => {
    const label = (node: Partial<Parameters<typeof configLabel>[0]>) =>
        configLabel({ id: 'abc123', entityType: 'switch', ...node });
    const haConfig = [{ property: 'name', value: 'Lamp' }];

    it('is the node name when it is set', () => {
        expect(label({ name: 'My config', haConfig })).toBe('My config');
    });

    it('falls back to the friendly name when the node name is blank', () => {
        expect(label({ name: '', haConfig })).toBe('Lamp');
    });

    it('falls back to the entity type and id without a friendly name', () => {
        expect(label({ haConfig: [{ property: 'name', value: '' }] })).toBe(
            'switch abc123',
        );
        expect(label({})).toBe('switch abc123');
    });
});
