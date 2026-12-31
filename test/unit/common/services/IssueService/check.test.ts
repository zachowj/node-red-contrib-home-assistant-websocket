import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getInvalidIds } from '../../../../../src/common/services/IssueService/check';
import { IssueType } from '../../../../../src/common/services/IssueService/const';
import { NodeType } from '../../../../../src/const';
import { setRED } from '../../../../../src/globals';
import { homeAssistantConnections } from '../../../../../src/homeAssistant';
import HomeAssistant from '../../../../../src/homeAssistant/HomeAssistant';
import { BaseNodeProperties } from '../../../../../src/types/nodes';

const config = {
    id: 'srv1',
    type: NodeType.Server,
} as BaseNodeProperties;

describe('getInvalidIds', () => {
    let websocket: Record<string, any>;

    const install = (isStatesLoaded: boolean) => {
        websocket = {
            isStatesLoaded,
            getArea: vi.fn((id: string) => id === 'ok' || undefined),
            getDevice: vi.fn((id: string) => id === 'ok' || undefined),
            getEntity: vi.fn((id: string) => id === 'ok' || undefined),
            getFloor: vi.fn((id: string) => id === 'ok' || undefined),
            getLabel: vi.fn((id: string) => id === 'ok' || undefined),
            getState: vi.fn((id: string) => id === 'ok' || undefined),
        };
        homeAssistantConnections.set('srv1', {
            websocket,
        } as unknown as HomeAssistant);
    };

    beforeEach(() => {
        setRED({ nodes: { getNode: vi.fn() } } as any);
        install(true);
    });

    afterEach(() => {
        homeAssistantConnections.delete('srv1');
    });

    it.each([
        [IssueType.AreaId, 'getArea'],
        [IssueType.DeviceId, 'getDevice'],
        [IssueType.EntityId, 'getEntity'],
        [IssueType.FloorId, 'getFloor'],
        [IssueType.LabelId, 'getLabel'],
        [IssueType.StateId, 'getState'],
    ])('%s returns only ids missing from Home Assistant', (type, lookup) => {
        expect(getInvalidIds(type, config, ['ok', 'missing'])).toEqual([
            'missing',
        ]);
        expect(websocket[lookup]).toHaveBeenCalledWith('missing');
    });

    it('accepts a single id string', () => {
        expect(getInvalidIds(IssueType.AreaId, config, 'missing')).toEqual([
            'missing',
        ]);
    });

    it('returns nothing when ids are undefined or empty', () => {
        expect(getInvalidIds(IssueType.AreaId, config, undefined)).toEqual([]);
        expect(getInvalidIds(IssueType.AreaId, config, '')).toEqual([]);
    });

    it('skips dynamic values', () => {
        expect(
            getInvalidIds(IssueType.EntityId, config, ['{{payload}}']),
        ).toEqual([]);
        expect(websocket.getEntity).not.toHaveBeenCalled();
    });

    it('ignores issue types without an id lookup', () => {
        expect(getInvalidIds(IssueType.TagId, config, ['x'])).toEqual([]);
    });

    it('returns nothing when states are not loaded', () => {
        install(false);
        expect(getInvalidIds(IssueType.AreaId, config, ['missing'])).toEqual(
            [],
        );
    });

    it('returns nothing when no Home Assistant connection exists', () => {
        homeAssistantConnections.delete('srv1');
        expect(getInvalidIds(IssueType.AreaId, config, ['missing'])).toEqual(
            [],
        );
    });
});
