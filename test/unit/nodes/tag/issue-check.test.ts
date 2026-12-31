import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IssueType } from '../../../../src/common/services/IssueService/const';
import { NodeType, TAGS_ALL } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import { homeAssistantConnections } from '../../../../src/homeAssistant';
import { TagNodeProperties } from '../../../../src/nodes/tag';
import issueCheck from '../../../../src/nodes/tag/issue-check';
import { entity, seed } from '../../../helpers/controllerTestUtils';

const SERVER_ID = 'tag-issue-check-server';

function makeConfig(tags: string[]): TagNodeProperties {
    return {
        id: 'node-1',
        type: NodeType.Tag,
        server: SERVER_ID,
        tags,
    } as TagNodeProperties;
}

describe('tag issueCheck', () => {
    beforeEach(() => {
        const nodeApi = mock<NodeAPI>();
        nodeApi._ = vi.fn(
            (key: string, params?: Record<string, unknown>) =>
                `${key}:${JSON.stringify(params)}`,
        ) as unknown as NodeAPI['_'];
        (nodeApi as any).nodes = {
            getNode: (id: string) => (id === SERVER_ID ? { id } : null),
        };
        setRED(nodeApi);

        const { homeAssistant } = seed({
            'tag.front_door': entity('tag.front_door', 'unknown', {
                tag_id: 'known',
            }),
        });
        homeAssistantConnections.set(SERVER_ID, homeAssistant);
    });

    afterEach(() => {
        homeAssistantConnections.delete(SERVER_ID);
    });

    it('reports nothing for blank entries', () => {
        expect(issueCheck(makeConfig(['', '   ']))).toEqual([]);
    });

    it('reports only the real tag that is missing from Home Assistant', () => {
        const issues = issueCheck(
            makeConfig([TAGS_ALL, '', 'known', 'missing']),
        );

        expect(issues).toEqual([
            expect.objectContaining({
                type: IssueType.TagId,
                identity: 'missing',
            }),
        ]);
    });
});
