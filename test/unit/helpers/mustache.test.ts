import { describe, expect, it, vi } from 'vitest';

import {
    entityLookup,
    generateRenderTemplate,
    renderTemplate,
} from '../../../src/helpers/mustache';

describe('mustache', function () {
    describe('renderTemplate', function () {
        const mockMessage = { payload: 'test' };
        const mockNodeContext: any = {
            flow: {
                get: vi.fn((key) => {
                    if (key === 'flowVar') return 'flowValue';
                    throw new Error('not found');
                }),
            },
            global: {
                get: vi.fn((key) => {
                    if (key === 'globalVar') return 'globalValue';
                    throw new Error('not found');
                }),
            },
        };

        it('should return unchanged string when no mustache tags present', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                'plain text',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('plain text');
            expect(getEntity).not.toHaveBeenCalled();
        });

        it('should return empty string when input is null/undefined', function () {
            const getEntity = vi.fn();
            expect(
                renderTemplate('', mockMessage, mockNodeContext, getEntity),
            ).toBe('');
            expect(
                renderTemplate(
                    null as any,
                    mockMessage,
                    mockNodeContext,
                    getEntity,
                ),
            ).toBe('');
        });

        it('should render message properties', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '{{payload}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('test');
            expect(getEntity).not.toHaveBeenCalled();
        });

        it('should render flow context variables', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '{{flow.flowVar}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('flowValue');
            expect(getEntity).not.toHaveBeenCalled();
        });

        it('should render flow context with named store', function () {
            const getEntity = vi.fn();
            const contextWithNamedStore = {
                flow: {
                    get: vi.fn((key, store) => {
                        if (key === 'var' && store === 'custom') {
                            return 'customStoreValue';
                        }
                        throw new Error('not found');
                    }),
                },
                global: { get: vi.fn() },
            };
            const result = renderTemplate(
                '{{flow[custom].var}}',
                mockMessage,
                contextWithNamedStore as any,
                getEntity,
            );
            expect(result).toBe('customStoreValue');
        });

        it('should render global context variables', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '{{global.globalVar}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('globalValue');
            expect(getEntity).not.toHaveBeenCalled();
        });

        it('should return empty string when context variable not found', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '{{flow.nonexistent}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should handle context.get() exceptions gracefully', function () {
            const getEntity = vi.fn();
            const errorContext = {
                flow: {
                    get: vi.fn(() => {
                        throw new Error('context error');
                    }),
                },
                global: { get: vi.fn() },
            };
            const result = renderTemplate(
                '{{flow.var}}',
                mockMessage,
                errorContext as any,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should render entity state with states prefix', function () {
            const mockEntity = {
                entity_id: 'light.living_room',
                state: 'on',
                attributes: { brightness: 255 },
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'light.living_room') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{states.light.living_room.state}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('on');
            expect(getEntity).toHaveBeenCalledWith('light.living_room');
        });

        it('should render entity state with entity prefix', function () {
            const mockEntity = {
                entity_id: 'light.living_room',
                state: 'off',
                attributes: { brightness: 0 },
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'light.living_room') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{entity.light.living_room.state}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('off');
        });

        it('should return entity state when path not specified', function () {
            const mockEntity = {
                entity_id: 'sensor.temperature',
                state: '23.5',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.temperature') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{states.sensor.temperature}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('23.5');
        });

        it('should render nested entity attributes', function () {
            const mockEntity = {
                entity_id: 'light.kitchen',
                state: 'on',
                attributes: {
                    brightness: 200,
                    color_temp: 350,
                    xy_color: [0.3, 0.4],
                },
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'light.kitchen') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{states.light.kitchen.attributes.brightness}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('200');
        });

        it('should return empty string when entity not found', function () {
            const getEntity = vi.fn(() => undefined);

            const result = renderTemplate(
                '{{states.nonexistent.entity.state}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should return empty string when entity attribute path not found', function () {
            const mockEntity = {
                entity_id: 'light.test',
                state: 'on',
                attributes: {},
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'light.test') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{states.light.test.attributes.nonexistent}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should work with null nodeContext', function () {
            const mockEntity = {
                entity_id: 'sensor.test',
                state: 'active',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.test') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{states.sensor.test.state}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('active');
        });

        it('should work with null nodeContext.flow', function () {
            const mockEntity = {
                entity_id: 'sensor.test',
                state: 'ready',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.test') return mockEntity;
                return undefined;
            });
            const contextNoFlow = { global: { get: vi.fn() } };

            const result = renderTemplate(
                '{{states.sensor.test.state}}',
                mockMessage,
                contextNoFlow as any,
                getEntity,
            );
            expect(result).toBe('ready');
        });

        it('should render multiple templates in one string', function () {
            const mockEntity = {
                entity_id: 'light.living_room',
                state: 'on',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'light.living_room') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                'Light is {{states.light.living_room.state}} and message is {{payload}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('Light is on and message is test');
        });

        it('should support alternative mustache tags with altTags=true', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '<% payload %>',
                mockMessage,
                mockNodeContext,
                getEntity,
                true,
            );
            expect(result).toBe('test');
        });

        it('should not render alternative tags when altTags=false', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '<% payload %>',
                mockMessage,
                mockNodeContext,
                getEntity,
                false,
            );
            expect(result).toBe('<% payload %>');
        });

        it('should return empty string for empty altTag template', function () {
            const getEntity = vi.fn();
            const result = renderTemplate(
                '<%  %>',
                mockMessage,
                mockNodeContext,
                getEntity,
                true,
            );
            expect(result).toBe('');
        });
    });

    describe('generateRenderTemplate', function () {
        it('should return a function', function () {
            const mockMessage = { payload: 'test' };
            const getEntity = vi.fn();
            const renderFunc = generateRenderTemplate(
                mockMessage,
                null,
                getEntity,
            );
            expect(typeof renderFunc).toBe('function');
        });

        it('should return a function that renders templates', function () {
            const mockMessage = { payload: 'hello' };
            const getEntity = vi.fn();
            const renderFunc = generateRenderTemplate(
                mockMessage,
                null,
                getEntity,
            );
            const result = renderFunc('{{payload}}');
            expect(result).toBe('hello');
        });

        it('should pass through altTags parameter', function () {
            const mockMessage = { payload: 'world' };
            const getEntity = vi.fn();
            const renderFunc = generateRenderTemplate(
                mockMessage,
                null,
                getEntity,
            );
            const result = renderFunc('<% payload %>', true);
            expect(result).toBe('world');
        });

        it('should render multiple templates with same context', function () {
            const mockMessage = { payload: 'test' };
            const getEntity = vi.fn();
            const renderFunc = generateRenderTemplate(
                mockMessage,
                null,
                getEntity,
            );

            const result1 = renderFunc('{{payload}}');
            const result2 = renderFunc('Message: {{payload}}');

            expect(result1).toBe('test');
            expect(result2).toBe('Message: test');
        });

        it('should work with entity lookups', function () {
            const mockMessage = { payload: 'info' };
            const mockEntity = {
                entity_id: 'sensor.info',
                state: 'active',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.info') return mockEntity;
                return undefined;
            });

            const renderFunc = generateRenderTemplate(
                mockMessage,
                null,
                getEntity,
            );
            const result = renderFunc('{{states.sensor.info.state}}');

            expect(result).toBe('active');
            expect(getEntity).toHaveBeenCalledWith('sensor.info');
        });
    });

    describe('parseContext', function () {
        // Testing parseContext indirectly through renderTemplate
        it('should parse flow context without store name', function () {
            const mockMessage = { payload: 'test' };
            const mockNodeContext: any = {
                flow: {
                    get: vi.fn().mockReturnValue('flowDefault'),
                },
                global: { get: vi.fn() },
            };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{flow.var}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('flowDefault');
        });

        it('should parse global context with named store', function () {
            const mockMessage = { payload: 'test' };
            const mockNodeContext: any = {
                flow: { get: vi.fn() },
                global: {
                    get: vi.fn().mockReturnValue('customValue'),
                },
            };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{global[custom].setting}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('customValue');
        });

        it('should return empty string for invalid context format', function () {
            const mockMessage = { payload: 'test' };
            const mockNodeContext: any = {
                flow: { get: vi.fn() },
                global: { get: vi.fn() },
            };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{invalid_format}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should parse context with numeric store name', function () {
            const mockMessage = { payload: 'test' };
            const mockNodeContext: any = {
                flow: {
                    get: vi.fn().mockReturnValue('storeValue'),
                },
                global: { get: vi.fn() },
            };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{flow[custom123].varName}}',
                mockMessage,
                mockNodeContext,
                getEntity,
            );
            expect(result).toBe('storeValue');
        });
    });

    describe('containsAltMustache', function () {
        // Testing indirectly through renderTemplate with altTags
        it('should detect alternative mustache tags', function () {
            const mockMessage = { payload: 'test' };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '<%some_content%>',
                mockMessage,
                null,
                getEntity,
                true,
            );
            expect(result).toBe('');
        });

        it('should not process alt tags when altTags is false', function () {
            const mockMessage = { payload: 'test' };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '<%payload%>',
                mockMessage,
                mockMessage,
                getEntity,
                false,
            );
            expect(result).toBe('<%payload%>');
        });

        it('should handle complex alt tag templates', function () {
            const mockMessage = { data: 'value' };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '<% data %>',
                mockMessage,
                null,
                getEntity,
                true,
            );
            expect(result).toBe('value');
        });

        it('should handle alt tags with entity lookups', function () {
            const mockEntity = {
                entity_id: 'sensor.test',
                state: 'active',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.test') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '<% states.sensor.test.state %>',
                { payload: 'test' },
                null,
                getEntity,
                true,
            );
            expect(result).toBe('active');
        });

        it('should handle multiple alt tags in template', function () {
            const mockMessage = { x: '1', y: '2' };
            const getEntity = vi.fn();

            const result = renderTemplate(
                'Point: <% x %>, <% y %>',
                mockMessage,
                null,
                getEntity,
                true,
            );
            expect(result).toBe('Point: 1, 2');
        });
    });

    describe('CustomContext edge cases', function () {
        it('should resolve names inside a section', function () {
            const result = renderTemplate(
                '{{#items}}{{name}},{{/items}}',
                { items: [{ name: 'a' }, { name: 'b' }] } as any,
                null as any,
                vi.fn(),
            );
            expect(result).toBe('a,b,');
        });

        it('should handle deeply nested message properties', function () {
            const mockMessage = {
                payload: { nested: { deep: { value: 'found' } } },
            };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{payload.nested.deep.value}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('found');
        });

        it('should handle array values in message', function () {
            const mockMessage = { items: ['a', 'b', 'c'] };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{items}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('a,b,c');
        });

        it('should handle boolean values', function () {
            const mockMessage = { isActive: true };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{isActive}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('true');
        });

        it('should handle numeric values', function () {
            const mockMessage = { count: 42 };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{count}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('42');
        });

        it('should handle zero values', function () {
            const mockMessage = { value: 0 };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{value}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('0');
        });

        it('should handle undefined message properties', function () {
            const mockMessage = { existing: 'value' };
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{undefined_prop}}',
                mockMessage,
                null,
                getEntity,
            );
            expect(result).toBe('');
        });

        it('should work with null nodeContext.flow for entity lookups', function () {
            const mockEntity = {
                entity_id: 'sensor.test',
                state: 'ready',
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'sensor.test') return mockEntity;
                return undefined;
            });
            const contextNoFlow = { global: { get: vi.fn() } };

            const result = renderTemplate(
                '{{states.sensor.test.state}}',
                { payload: 'test' },
                contextNoFlow as any,
                getEntity,
            );
            expect(result).toBe('ready');
        });

        it('should handle entity.id format for deeply nested paths', function () {
            const mockEntity = {
                entity_id: 'climate.living_room',
                state: 'heat',
                attributes: {
                    current_temperature: 21,
                    target_temperature: 22,
                    hvac_modes: ['off', 'heat', 'cool'],
                },
            } as any;
            const getEntity = vi.fn((id) => {
                if (id === 'climate.living_room') return mockEntity;
                return undefined;
            });

            const result = renderTemplate(
                '{{entity.climate.living_room.attributes.hvac_modes.0}}',
                { payload: 'test' },
                null,
                getEntity,
            );
            expect(result).toBe('off');
        });

        it('should handle when target context property is undefined', function () {
            const mockMessage = { payload: 'test' };
            const contextNoTarget = {
                flow: { get: vi.fn() },
                // global is undefined
            } as any;
            const getEntity = vi.fn();

            const result = renderTemplate(
                '{{global.var}}',
                mockMessage,
                contextNoTarget,
                getEntity,
            );
            expect(result).toBe('');
        });
    });

    describe('entityLookup', function () {
        it('delegates single-entity reads to the websocket', function () {
            const entity = { entity_id: 'light.kitchen', state: 'on' } as any;
            const websocket = {
                getState: vi.fn((id: string) =>
                    id === 'light.kitchen' ? entity : undefined,
                ),
            };

            const result = renderTemplate(
                '{{entity.light.kitchen}} {{entity.light.missing}}',
                { payload: 'test' },
                {} as any,
                entityLookup(websocket),
            );

            expect(result).toBe('on ');
            expect(websocket.getState).toHaveBeenCalledWith('light.kitchen');
            expect(websocket.getState).toHaveBeenCalledWith('light.missing');
        });
    });
});
