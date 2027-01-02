import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import { noticeSection } from '../../../src/editor/sidebar/noticeSections';

// The anchors the docs site gives these headings
const anchors = readFileSync('docs/help/breaking-changes.md', 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('#'))
    .map((line) =>
        line
            .replace(/^#+ |[`_]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9$]+/g, '-')
            .replace(/^-|-$/g, ''),
    );

describe('noticeSection', () => {
    it.each([
        'blank-entity',
        'client-events',
        'habool-rows',
        'input-action-domain-service',
        'input-wait-until-comparison',
        'input-wait-until-entity',
        'pre1-for',
        'state-rules',
    ])('links %s to a section of the page', (notice) => {
        expect(anchors).toContain(noticeSection(notice, undefined));
    });

    it.each([
        NodeType.CurrentState,
        NodeType.EventsState,
        NodeType.PollState,
        NodeType.WaitUntil,
    ])('links the conditions notice of %s to a section', (type) => {
        expect(anchors).toContain(noticeSection('conditions', type));
    });

    it('gives none for what it does not know', () => {
        expect(noticeSection('new-notice', undefined)).toBeUndefined();
        expect(noticeSection('conditions', undefined)).toBeUndefined();
    });
});
