import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { IssueType } from '../../../../../src/common/services/IssueService';
import { getInvalidIds } from '../../../../../src/common/services/IssueService/check';
import { setRED } from '../../../../../src/globals';
import { homeAssistantConnections } from '../../../../../src/homeAssistant';

const config = { id: 'n1', type: 'api-current-state', server: 'srv1' } as any;

describe('getInvalidIds', () => {
    let isStatesLoaded: boolean;

    beforeEach(() => {
        isStatesLoaded = true;
        setRED({ nodes: { getNode: (id: string) => ({ id }) } } as any);
        const exists = (id: string) => (id === 'known' ? { id } : undefined);
        homeAssistantConnections.set('srv1', {
            websocket: {
                get isStatesLoaded() {
                    return isStatesLoaded;
                },
                getArea: exists,
                getDevice: exists,
                getEntity: exists,
                getFloor: exists,
                getLabel: exists,
                getState: exists,
            },
        } as any);
    });

    afterEach(() => {
        homeAssistantConnections.delete('srv1');
    });

    it.each([
        IssueType.AreaId,
        IssueType.DeviceId,
        IssueType.EntityId,
        IssueType.FloorId,
        IssueType.LabelId,
        IssueType.StateId,
    ])('returns the unknown %s ids', (type) => {
        expect(getInvalidIds(type, config, ['known', 'missing'])).toEqual([
            'missing',
        ]);
    });

    it('accepts a single id', () => {
        expect(getInvalidIds(IssueType.StateId, config, 'missing')).toEqual([
            'missing',
        ]);
    });

    it.each([undefined, '', []])('returns nothing for no ids (%j)', (ids) => {
        expect(getInvalidIds(IssueType.StateId, config, ids)).toEqual([]);
    });

    it('skips mustache templates and environment variables', () => {
        expect(
            getInvalidIds(IssueType.StateId, config, [
                '{{ entity }}',
                // eslint-disable-next-line no-template-curly-in-string
                '${ENTITY}',
            ]),
        ).toEqual([]);
    });

    it('returns nothing for types it does not check', () => {
        expect(getInvalidIds(IssueType.TagId, config, ['missing'])).toEqual([]);
    });

    it('returns nothing until states are loaded', () => {
        isStatesLoaded = false;
        expect(getInvalidIds(IssueType.StateId, config, ['missing'])).toEqual(
            [],
        );
    });

    it('returns nothing without a server connection', () => {
        expect(
            getInvalidIds(IssueType.StateId, { ...config, server: 'other' }, [
                'missing',
            ]),
        ).toEqual([]);
    });
});
