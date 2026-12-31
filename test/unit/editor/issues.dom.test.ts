// @vitest-environment jsdom
import type { HaIssueBadge } from '@ha-websocket/editor-components/components/HaIssueBadge/HaIssueBadge';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { HomeAssistantEditorEvent } from '../../../src/editor/const';
import {
    getIssues,
    type Issue,
    updateIssues,
} from '../../../src/editor/issues';

const TOPIC = 'homeassistant/issues';
const emit = vi.fn();

const issue = (nodeId: string, ...hidden: boolean[]): Issue => ({
    nodeId,
    issues: (hidden.length ? hidden : [false]).map((hidden) => ({
        type: 'tagId',
        message: 'Tag old not found',
        hidden,
    })),
    notices: [],
    color: '',
    icon: '',
});

const toolbar = document.createElement('ul');
toolbar.className = 'red-ui-header-toolbar';
toolbar.innerHTML = '<li id="deploy"></li>';

const badge = () => toolbar.querySelector<HaIssueBadge>('ha-ws-issue-badge')!;

beforeEach(() => {
    vi.stubGlobal('RED', { _: (key: string) => key, events: { emit } });
    document.body.append(toolbar);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

it('counts the issues that are not hidden, first in the header', () => {
    // Importing the module left the page alone
    expect(toolbar.children).toHaveLength(1);

    updateIssues(TOPIC, [issue('a'), issue('b'), issue('c', true)]);
    expect(getIssues()).toHaveLength(3);
    expect(emit).toHaveBeenCalledWith(HomeAssistantEditorEvent.IssuesUpdated);
    expect(toolbar.firstElementChild).toBe(badge().parentElement);
    expect(badge().count).toBe(2);
    expect(badge().label).toContain('issue.tooltip_description');

    updateIssues(TOPIC, [issue('a')]);
    expect(toolbar.children).toHaveLength(2);
    expect(badge().count).toBe(1);
});

it('counts a node until all its issues are hidden, or for a notice', () => {
    updateIssues(TOPIC, [issue('a', true, false), issue('b', true, true)]);
    expect(badge().count).toBe(1);

    const notice = { id: 'conditions', message: 'Changed' };
    updateIssues(TOPIC, [
        { ...issue('a', true), notices: [notice] },
        { ...issue('b'), issues: [], notices: [notice] },
    ]);
    expect(badge().count).toBe(2);
});

it('takes no room in the header without issues to show', () => {
    updateIssues(TOPIC, [issue('a')]);
    expect(badge().parentElement!.hidden).toBe(false);
    updateIssues(TOPIC, [issue('a', true)]);
    expect(badge().count).toBe(0);
    expect(badge().parentElement!.hidden).toBe(true);
});

it('opens the list of issues when the count is pressed', () => {
    updateIssues(TOPIC, [issue('a')]);
    emit.mockClear();
    badge().dispatchEvent(new CustomEvent('issues-open'));
    expect(emit.mock.calls).toEqual([[HomeAssistantEditorEvent.OpenIssues]]);
});
