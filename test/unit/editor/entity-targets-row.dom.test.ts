// @vitest-environment jsdom
import type { HaTargetList } from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import { beforeEach, describe, expect, it } from 'vitest';

import type { WatchedEntitiesConfig } from '../../../src/common/watchedEntities/types';
import {
    getEntityTargets,
    setEntityTargets,
} from '../../../src/editor/entity-targets-row';

const list = () => document.querySelector('ha-ws-target-list') as HaTargetList;

describe('entity target list', () => {
    beforeEach(() => {
        Object.assign(globalThis, { RED: { _: (id: string) => id } });
        document.body.innerHTML =
            '<ha-ws-target-list id="entity-list"></ha-ws-target-list>';
    });

    it('fills the list with the stored entities', () => {
        const entities = {
            entity: ['light.kitchen'],
            substring: ['sensor.'],
            regex: [],
        };

        setEntityTargets('entity-list', entities);

        expect(list().value).toEqual(entities);
        expect(list().types).toEqual(['entity', 'substring', 'regex']);
        expect(list().label).toBe(
            'node-red-contrib-home-assistant-websocket/all:home-assistant.common.entities',
        );
    });

    it('reads back without blanks and repeats, with every kind', () => {
        setEntityTargets('entity-list', {
            entity: ['light.kitchen', '', 'light.kitchen'],
            substring: [''],
        } as unknown as WatchedEntitiesConfig);

        expect(getEntityTargets('entity-list')).toEqual({
            entity: ['light.kitchen'],
            substring: [],
            regex: [],
        });
    });
});
