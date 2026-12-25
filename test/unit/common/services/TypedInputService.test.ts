import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mock, MockProxy, mockReset } from 'vitest-mock-extended';

import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService, {
    getRequiredProp,
} from '../../../../src/common/services/TypedInputService';
import { EntityStateCastType, TypedInputTypes } from '../../../../src/const';

const nodeConfig = {
    id: 'test',
    type: 'ha-test',
    name: 'test node',
};

describe('Typed Input Service', function () {
    let contextServiceStub: MockProxy<NodeRedContextService>;
    let jsonataServiceStub: MockProxy<JSONataService>;
    let typedInputService: TypedInputService;

    beforeAll(function () {
        contextServiceStub = mock<NodeRedContextService>();
        jsonataServiceStub = mock<JSONataService>();
        typedInputService = new TypedInputService({
            nodeConfig,
            context: contextServiceStub,
            jsonata: jsonataServiceStub,
        });
    });

    afterEach(function () {
        mockReset(contextServiceStub);
        mockReset(jsonataServiceStub);
    });

    describe('getValue', function () {
        it('should return the value of the msg property', async function () {
            const message = { payload: 'bar' };
            contextServiceStub.get
                .calledWith('msg', 'payload', message)
                .mockReturnValue('bar');
            const results = await typedInputService.getValue(
                'payload',
                TypedInputTypes.Message,
                {
                    message,
                },
            );

            expect(contextServiceStub.get).toHaveBeenCalledWith(
                'msg',
                'payload',
                message,
            );
            expect(results).toEqual('bar');
        });

        it('should return the value of an env variable', async function () {
            const message = { payload: 'bar' };
            contextServiceStub.getEnv
                .calledWith('MY_VAR', message)
                .mockReturnValue('from-env');
            const results = await typedInputService.getValue(
                'MY_VAR',
                TypedInputTypes.Enviroment,
                { message },
            );

            expect(results).toEqual('from-env');
        });

        it('should return the value of the flow property', async function () {
            contextServiceStub.get
                .calledWith('flow', 'payload')
                .mockReturnValue('bar');
            const results = await typedInputService.getValue(
                'payload',
                TypedInputTypes.Flow,
            );

            expect(results).toEqual('bar');
        });

        it('should return the value of the global property', async function () {
            contextServiceStub.get
                .calledWith('global', 'payload')
                .mockReturnValue('bar');
            const results = await typedInputService.getValue(
                'payload',
                TypedInputTypes.Global,
            );

            expect(results).toEqual('bar');
        });

        describe('bool', function () {
            it('should return true when type is set to bool and value "true"', async function () {
                const results = await typedInputService.getValue(
                    'true',
                    TypedInputTypes.Boolean,
                );
                expect(results).toEqual(true);
            });

            it('should return false when type is set to bool and value "false"', async function () {
                const results = await typedInputService.getValue(
                    'false',
                    TypedInputTypes.Boolean,
                );
                expect(results).toEqual(false);
            });

            it('should return false when type is set to bool and value is not "true"', async function () {
                const results = await typedInputService.getValue(
                    'foo',
                    TypedInputTypes.Boolean,
                );
                expect(results).toEqual(false);
            });
        });

        describe('json', function () {
            it('should return the value of the json property', async function () {
                const results = await typedInputService.getValue(
                    '{"foo": "bar"}',
                    TypedInputTypes.JSON,
                );
                expect(results).toEqual({ foo: 'bar' });
            });

            it('should catch errors silently when parsing the json', async function () {
                const results = await typedInputService.getValue(
                    '{"foo": "bar"',
                    TypedInputTypes.JSON,
                );
                expect(results).toEqual(undefined);
            });
        });

        it('should return the current timestamp', async function () {
            vi.useFakeTimers();
            const now = new Date();
            vi.setSystemTime(now);
            const results = await typedInputService.getValue(
                '',
                TypedInputTypes.Date,
            );
            expect(results).toEqual(now.getTime());
            vi.useRealTimers();
        });

        it('should return a number', async function () {
            const results = await typedInputService.getValue(
                '1',
                TypedInputTypes.Number,
            );
            expect(results).toEqual(1);
        });

        it('should return undefined when type set to "none"', async function () {
            const results = await typedInputService.getValue(
                '',
                TypedInputTypes.None,
            );
            expect(results).toEqual(undefined);
        });

        it('should retun a string', async function () {
            const results = await typedInputService.getValue(
                'foo',
                TypedInputTypes.String,
            );
            expect(results).toEqual('foo');
        });

        describe('JSONata', function () {
            it('should return undefined when value is empty', async function () {
                const results = await typedInputService.getValue(
                    '',
                    TypedInputTypes.JSONata,
                );
                expect(results).toEqual(undefined);
            });

            it('should pass the correct properties to the JSONata service', async function () {
                const objs = {
                    data: { foo: 'bar2' },
                    entity: { foo: 'bar' } as never,
                    entityId: 'light.light',
                    eventData: { foo: 'bar3' },
                    message: { payload: 'bar' },
                    headers: { authorization: 'token' },
                    prevEntity: { foo: 'bar4' } as never,
                    triggerId: 'trigger-1',
                    results: 'hello',
                };
                jsonataServiceStub.evaluate
                    .calledWith('foo')
                    .mockResolvedValue('bar');
                const results = await typedInputService.getValue(
                    'foo',
                    TypedInputTypes.JSONata,
                    objs,
                );

                expect(jsonataServiceStub.evaluate).toHaveBeenCalledWith(
                    'foo',
                    objs,
                );
                expect(results).toEqual('bar');
            });

            it('should pass all supplied properties to JSONata', async function () {
                const props = {
                    message: { payload: 'bar' },
                    headers: { authorization: 'token' },
                    triggerId: 'trigger-1',
                };
                jsonataServiceStub.evaluate.mockResolvedValue('result');

                await typedInputService.getValue(
                    'outputData()',
                    TypedInputTypes.JSONata,
                    props,
                );

                expect(jsonataServiceStub.evaluate).toHaveBeenCalledWith(
                    'outputData()',
                    props,
                );
            });
        });

        describe('config', function () {
            it('should return the id value of the config', async function () {
                const results = await typedInputService.getValue(
                    'id',
                    TypedInputTypes.Config,
                );
                expect(results).toEqual('test');
            });

            it('should return the name value of the config', async function () {
                const results = await typedInputService.getValue(
                    'name',
                    TypedInputTypes.Config,
                );
                expect(results).toEqual('test node');
            });

            it('should return the complete config when value is empty', async function () {
                const results = await typedInputService.getValue(
                    '',
                    TypedInputTypes.Config,
                );
                expect(results).toEqual({
                    id: 'test',
                    type: 'ha-test',
                    name: 'test node',
                });
            });

            it('returns a copy of the whole node config', async function () {
                const results = await typedInputService.getValue(
                    '',
                    TypedInputTypes.Config,
                );

                expect(results).toEqual(nodeConfig);
                expect(results).not.toBe(nodeConfig);
            });

            it('returns a copy of a nested config property', async function () {
                const nested = { list: [1, 2] };
                const service = new TypedInputService({
                    nodeConfig: { nested },
                    context: contextServiceStub,
                    jsonata: jsonataServiceStub,
                });

                const results = await service.getValue(
                    'nested',
                    TypedInputTypes.Config,
                );

                expect(results).toEqual(nested);
                expect(results).not.toBe(nested);
                expect(results.list).not.toBe(nested.list);
            });
        });

        describe('custom ouput properties', function () {
            const props: Partial<Record<TypedInputTypes, any>> = {
                calendarItem: 'calendarItem_value',
                data: 'data_value',
                deviceId: 'deviceId_value',
                entity: 'entity_value',
                eventData: 'eventData_value',
                headers: 'headers_value',
                params: 'params_value',
                previousValue: 'previousValue_value',
                triggerId: 'triggerId_value',
                prevEntity: 'prevEntity_value',
                results: 'results_value',
                value: 'value_value',
            };

            it('should return the prop value for a given prop', async function () {
                const properties = Object.keys(props) as TypedInputTypes[];
                for (const prop of properties) {
                    const results = await typedInputService.getValue(
                        '',
                        prop,
                        props,
                    );
                    expect(results).toEqual(prop + '_value');
                }
            });

            it('should declare the props required by prop-backed types', function () {
                expect(getRequiredProp(TypedInputTypes.CalendarItem)).toBe(
                    'calendarItem',
                );
                expect(getRequiredProp(TypedInputTypes.DeviceId)).toBe(
                    'deviceId',
                );
                expect(getRequiredProp(TypedInputTypes.EntityState)).toBe(
                    'entity',
                );
                expect(
                    getRequiredProp(TypedInputTypes.TimeSinceChangedMs),
                ).toBe('entity');
                expect(getRequiredProp(TypedInputTypes.JSON)).toBeUndefined();
            });
        });
        describe('getValue - EntityState', () => {
            it('should use injected HA boolean values without a server ID', async () => {
                const service = new TypedInputService({
                    nodeConfig: { entityConfig: 'entity-config' },
                    context: contextServiceStub,
                    jsonata: jsonataServiceStub,
                    haBooleans: ['on', 'yes'],
                });

                const result = await service.getValue(
                    EntityStateCastType.HA_Boolean,
                    TypedInputTypes.EntityState,
                    { entity: { state: 'on' } },
                );

                expect(result).toBe(true);
            });

            it.each(['ON', 'On', 'on'])(
                'should match HA boolean values ignoring case: %s',
                async (state) => {
                    const service = new TypedInputService({
                        nodeConfig: {},
                        context: contextServiceStub,
                        jsonata: jsonataServiceStub,
                        haBooleans: ['oN'],
                    });

                    const result = await service.getValue(
                        EntityStateCastType.HA_Boolean,
                        TypedInputTypes.EntityState,
                        { entity: { state } },
                    );

                    expect(result).toBe(true);
                },
            );

            it('should return entity state as string by default', async () => {
                const entity = { state: 'on' };
                const result = await typedInputService.getValue(
                    '',
                    TypedInputTypes.EntityState,
                    { entity },
                );
                expect(result).toBe('on');
            });

            it('should return entity state as number when value is "number"', async () => {
                const entity = { state: '42' };
                const result = await typedInputService.getValue(
                    EntityStateCastType.Number,
                    TypedInputTypes.EntityState,
                    { entity },
                );
                expect(result).toBe(42);
            });

            it('should return entity state as boolean when value is "boolean"', async () => {
                const entity = { state: 'true' };
                const result = await typedInputService.getValue(
                    EntityStateCastType.Boolean,
                    TypedInputTypes.EntityState,
                    { entity },
                );
                expect(result).toBe(true);
            });

            it('should return entity state as boolean (false) when value is "boolean" and state is falsy', async () => {
                const entity = { state: 'off' };
                const result = await typedInputService.getValue(
                    EntityStateCastType.Boolean,
                    TypedInputTypes.EntityState,
                    { entity },
                );
                expect(result).toBe(false);
            });

            it('should return undefined if entity is missing', async () => {
                const result = await typedInputService.getValue(
                    '',
                    TypedInputTypes.EntityState,
                    {},
                );
                expect(result).toBeUndefined();
            });

            it('should return undefined if last_changed is invalid', async () => {
                const result = await typedInputService.getValue(
                    '',
                    TypedInputTypes.TimeSinceChangedMs,
                    { entity: { last_changed: 'not-a-date' } },
                );
                expect(result).toBeUndefined();
            });
        });

        describe('getValue - TimeSinceChangedMs', () => {
            it('should return the milliseconds since the entity last changed', async () => {
                vi.useFakeTimers();
                vi.setSystemTime(new Date('2024-01-01T00:01:00Z'));
                const result = await typedInputService.getValue(
                    '',
                    TypedInputTypes.TimeSinceChangedMs,
                    { entity: { last_changed: '2024-01-01T00:00:00Z' } },
                );
                vi.useRealTimers();
                expect(result).toBe(60000);
            });

            it('should return undefined if entity is missing', async () => {
                const result = await typedInputService.getValue(
                    '',
                    TypedInputTypes.TimeSinceChangedMs,
                    {},
                );
                expect(result).toBeUndefined();
            });
        });

        describe('getValue - fallback/default', () => {
            it('should return value for unknown type', async () => {
                const result = await typedInputService.getValue(
                    'foo',
                    // @ts-expect-error test fallback
                    'unknown_type',
                );
                expect(result).toBe('foo');
            });
        });
    });
});
