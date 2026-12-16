import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IssueType } from '../../../../src/common/services/IssueService';
import { TAGS_ALL } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import { homeAssistantConnections } from '../../../../src/homeAssistant';
import { TagNodeProperties } from '../../../../src/nodes/tag';
import issueCheck from '../../../../src/nodes/tag/issue-check';
import { entity, seed } from '../../../helpers/controllerTestUtils';

const SERVER_ID = 'tag-issue-check-server';

const checkTags = (tags: string[]) =>
    issueCheck({ server: SERVER_ID, tags } as TagNodeProperties);

describe('tag issueCheck', () => {
    beforeEach(() => {
        const nodeApi = mock<NodeAPI>();
        nodeApi._ = vi.fn((key: string) => key) as unknown as NodeAPI['_'];
        (nodeApi as any).nodes = {
            getNode: (id: string) => (id === SERVER_ID ? { id } : null),
        };
        setRED(nodeApi);

        const { homeAssistant, websocket } = seed({
            'tag.known': entity('tag.known', 'unknown', { tag_id: 'known' }),
        });
        vi.spyOn(websocket, 'isStatesLoaded', 'get').mockReturnValue(true);
        homeAssistantConnections.set(SERVER_ID, homeAssistant);
    });

    afterEach(() => {
        homeAssistantConnections.delete(SERVER_ID);
    });

    it('reports a tag that is missing from Home Assistant', () => {
        expect(checkTags(['known', 'missing'])).toEqual([
            {
                type: IssueType.TagId,
                identity: 'missing',
                message: 'home-assistant.service.issue.tag_not_found',
            },
        ]);
    });

    it('skips blank entries and the all tags option', () => {
        expect(checkTags(['', ' ', TAGS_ALL])).toEqual([]);
    });
});
