import EventEmitter from 'events';
import { Node } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import ClientEvents from '../../../../src/common/events/ClientEvents';
import WatchedEntities from '../../../../src/common/watchedEntities/WatchedEntities';
import { entity, seed } from '../../../helpers/controllerTestUtils';

const STATE_CHANGED = 'ha_events:state_changed';

function watched({
    entity = [],
    substring = [],
    regex = [],
}: {
    entity?: string[];
    substring?: string[];
    regex?: string[];
}) {
    return new WatchedEntities({
        [IdSelectorType.Entity]: entity,
        [IdSelectorType.Substring]: substring,
        [IdSelectorType.Regex]: regex,
    });
}

describe('WatchedEntities', () => {
    describe('matches', () => {
        it.each([
            ['an ID', { entity: ['light.hall'] }, 'light.hall', true],
            [
                'part of an ID',
                { entity: ['light.hall'] },
                'light.hall_2',
                false,
            ],
            ['a substring', { substring: ['hall'] }, 'light.hall_2', true],
            ['no substring', { substring: ['hall'] }, 'light.porch', false],
            ['a regex', { regex: ['^light\\.'] }, 'light.porch', true],
            ['no regex', { regex: ['^light\\.'] }, 'sensor.light.a', false],
            ['an ID with spaces', { entity: [' light.a '] }, 'light.a', true],
            ['a blank ID', { entity: ['', ' '] }, 'light.a', false],
            ['a blank substring', { substring: ['', ' '] }, 'light.a', false],
            ['a blank regex', { regex: ['', ' '] }, 'light.a', false],
            ['an invalid regex', { regex: ['['] }, 'light.a', false],
            [
                'a valid regex beside an invalid one',
                { regex: ['[', 'light'] },
                'light.a',
                true,
            ],
        ])('%s', (_name, lists, entityId, expected) => {
            expect(watched(lists).matches(entityId)).toBe(expected);
        });

        it('any entry of a mixed list', () => {
            const entities = watched({
                entity: ['light.hall'],
                substring: ['kitchen'],
                regex: ['_temp$'],
            });

            expect(
                [
                    'light.hall',
                    'light.kitchen',
                    'sensor.porch_temp',
                    'light.porch',
                ].filter((id) => entities.matches(id)),
            ).toEqual(['light.hall', 'light.kitchen', 'sensor.porch_temp']);
        });

        it('keeps the spaces of substrings and regexes', () => {
            // Trimmed, `foo|` would match everything
            expect(watched({ regex: ['foo| '] }).matches('light.a')).toBe(
                false,
            );
            expect(watched({ substring: ['light '] }).matches('light.a')).toBe(
                false,
            );
        });
    });

    it.each([
        ['nothing', {}, true],
        ['only blanks', { entity: [' '], substring: [''], regex: [''] }, true],
        ['only an invalid regex', { regex: ['['] }, true],
        ['an ID', { entity: ['light.a'] }, false],
        ['a substring', { substring: ['a'] }, false],
        ['a regex', { regex: ['a'] }, false],
    ])('isEmpty with %s', (_name, lists, expected) => {
        expect(watched(lists).isEmpty).toBe(expected);
    });

    it('treats a list or an ID missing from the stored config as blank', () => {
        const entities = new WatchedEntities({
            [IdSelectorType.Entity]: [undefined, 'light.a'],
        } as any);

        expect(entities.singleEntityId).toBe('light.a');
        expect(new WatchedEntities({} as any).isEmpty).toBe(true);
    });

    it('lists each regex that does not compile once', () => {
        expect(
            watched({ regex: ['[', 'light', '(', '['] }).invalidRegexes,
        ).toEqual(['[', '(']);
    });

    it.each([
        ['one ID', { entity: ['light.a'] }, 'light.a'],
        [
            'one ID after clean-up',
            { entity: ['light.a ', '', 'light.a'], substring: [''] },
            'light.a',
        ],
        ['no ID', {}, undefined],
        ['two IDs', { entity: ['light.a', 'light.b'] }, undefined],
        [
            'a substring too',
            { entity: ['light.a'], substring: ['b'] },
            undefined,
        ],
        ['a regex too', { entity: ['light.a'], regex: ['b'] }, undefined],
        [
            'an invalid regex too',
            { entity: ['light.a'], regex: ['['] },
            undefined,
        ],
    ])('singleEntityId with %s', (_name, lists, expected) => {
        expect(watched(lists).singleEntityId).toBe(expected);
    });

    describe('watch', () => {
        function watch(lists: Parameters<typeof watched>[0]) {
            const emitter = new EventEmitter();
            const clientEvents = new ClientEvents({
                node: mock<Node>(),
                emitter,
            });
            const seen: string[] = [];
            const stop = watched(lists).watch(clientEvents, ({ event }) => {
                seen.push(event.entity_id);
            });

            return {
                clientEvents,
                emitter,
                seen,
                stop,
                // Emits on both topics, as the websocket client does
                change: async (entityId: string) => {
                    const event = { event: { entity_id: entityId } };
                    emitter.emit(STATE_CHANGED, event);
                    emitter.emit(`${STATE_CHANGED}:${entityId}`, event);
                    await new Promise((resolve) => setImmediate(resolve));
                },
            };
        }

        it('listens to each ID once when there are only IDs', async () => {
            const { change, emitter, seen } = watch({
                entity: ['light.a ', 'light.b', '', 'light.a'],
            });

            await change('light.a');
            await change('light.b');
            await change('light.c');

            expect(seen).toEqual(['light.a', 'light.b']);
            expect(emitter.listenerCount(STATE_CHANGED)).toBe(0);
        });

        it.each([
            ['substring', { entity: ['light.a'], substring: ['kitchen'] }],
            ['regex', { entity: ['light.a'], regex: ['kitchen', '['] }],
        ])(
            'passes on matching events only, once, with a %s',
            async (_name, lists) => {
                const { change, seen } = watch(lists);

                await change('light.a');
                await change('light.kitchen');
                await change('light.c');

                expect(seen).toEqual(['light.a', 'light.kitchen']);
            },
        );

        it('listens to the IDs when the only regex is invalid', async () => {
            const { change, emitter, seen } = watch({
                entity: ['light.a'],
                regex: ['['],
            });

            await change('light.a');

            expect(seen).toEqual(['light.a']);
            expect(emitter.listenerCount(STATE_CHANGED)).toBe(0);
        });

        it.each([
            ['IDs', { entity: ['light.a', 'light.b'] }],
            ['a substring', { substring: ['light'] }],
        ])(
            'stop removes only its own listeners with %s',
            async (_name, lists) => {
                const { change, clientEvents, seen, stop } = watch(lists);
                const other = vi.fn();
                watched(lists).watch(clientEvents, other);

                stop();
                await change('light.a');
                await change('light.b');

                expect(seen).toEqual([]);
                expect(other).toHaveBeenCalledTimes(2);
            },
        );
    });

    describe('currentStates', () => {
        const states = {
            'light.a': entity('light.a', 'on'),
            'light.b': entity('light.b', 'off'),
            'sensor.c': entity('sensor.c', '1'),
        };

        function currentStates(lists: Parameters<typeof watched>[0]) {
            const { homeAssistant, websocket } = seed(states);
            const getStates = vi.spyOn(websocket, 'getStates');
            const ids = watched(lists)
                .currentStates(homeAssistant)
                .map(({ entity_id: id }) => id);

            return { getStates, ids };
        }

        it('reads only the listed IDs, in list order', () => {
            const { getStates, ids } = currentStates({
                entity: ['sensor.c', 'light.gone', ' light.a', 'sensor.c'],
                regex: ['['],
            });

            expect(ids).toEqual(['sensor.c', 'light.a']);
            expect(getStates).not.toHaveBeenCalled();
        });

        it('scans all states once, in their order, with a substring or regex', () => {
            const { getStates, ids } = currentStates({
                entity: ['sensor.c'],
                substring: ['.b'],
                regex: ['^light'],
            });

            expect(ids).toEqual(['light.a', 'light.b', 'sensor.c']);
            expect(getStates).toHaveBeenCalledOnce();
        });
    });
});
