import { describe, expect, it } from 'vitest';

import { keepRuntimeConfig } from '../../../../src/common/integration/helpers';
import { HassExposedConfig } from '../../../../src/editor/types';

const haConfig = (config: Record<string, unknown>) =>
    Object.entries(config).map(([property, value]) => ({
        property,
        value,
    })) as HassExposedConfig[];

describe('keepRuntimeConfig', function () {
    it('keeps changes to settings that were not edited', function () {
        const runtimeConfig = {
            max_value: { value: 200, editorValue: 10 },
            options: { value: ['a', 'b'], editorValue: ['a'] },
            // Not set in the editor, where it's stored as blank
            name: { value: 'New', editorValue: undefined },
            icon: { value: 'mdi:fan' },
        };

        expect(
            keepRuntimeConfig(
                runtimeConfig,
                haConfig({ max_value: 10, options: ['a'], name: '' }),
            ),
        ).toEqual(runtimeConfig);
    });

    it('drops changes to settings that were edited since', function () {
        expect(
            keepRuntimeConfig(
                {
                    max_value: { value: 200, editorValue: 10 },
                    options: { value: ['a', 'b'], editorValue: ['a'] },
                    name: { value: 'New', editorValue: 'Old' },
                    icon: { value: 'mdi:fan' },
                },
                haConfig({
                    max_value: 50,
                    options: ['a', 'c'],
                    name: '',
                    icon: '',
                }),
            ),
        ).toEqual({ icon: { value: 'mdi:fan' } });
    });

    it.each([
        { name: 'an edited maximum', editor: { min_value: 5, max_value: 40 } },
        { name: 'a removed maximum', editor: { min_value: 5 }, min: 100 },
    ])('drops a kept minimum that passes $name', function ({ editor, min }) {
        expect(
            keepRuntimeConfig(
                {
                    min_value: { value: min ?? 50, editorValue: 5 },
                    max_value: { value: 200, editorValue: 60 },
                    icon: { value: 'mdi:fan' },
                },
                haConfig(editor),
            ),
        ).toEqual({ icon: { value: 'mdi:fan' } });
    });

    it('keeps a minimum below an edited maximum', function () {
        const min = { value: 20, editorValue: 5 };

        expect(
            keepRuntimeConfig(
                {
                    min_value: min,
                    max_value: { value: 200, editorValue: 60 },
                },
                haConfig({ min_value: 5, max_value: 40 }),
            ),
        ).toEqual({ min_value: min });
    });
});
