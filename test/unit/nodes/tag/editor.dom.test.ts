// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type TagEditorType from '../../../../src/nodes/tag/editor';

vi.mock('../../../../src/editor/ha', () => ({
    default: { setup: vi.fn(), labelStyle: vi.fn() },
    NodeCategory: { HomeAssistant: 'home_assistant' },
    NodeColor: { HaBlue: '#41BDF5' },
}));
vi.mock('../../../../src/editor/exposenode', () => ({ init: vi.fn() }));
vi.mock('../../../../src/editor/haserver', () => ({}));
vi.mock('../../../../src/editor/socialbar', () => ({
    insertSocialBar: vi.fn(),
}));
vi.mock('../../../../src/editor/output-properties-row', () => ({
    getOutputProperties: () => [],
    setOutputProperties: vi.fn(),
    validateOutputProperties: vi.fn(),
}));
vi.mock('../../../../src/nodes/entity-config/editor/helpers', () => ({
    saveEntityType: vi.fn(),
}));
vi.mock(
    '@ha-websocket/editor-components/components/NREditableList/NREditableList',
    () => ({}),
);
vi.mock(
    '@ha-websocket/editor-components/components/HaStringList/HaStringList',
    () => ({}),
);
vi.mock(
    '@ha-websocket/editor-components/components/NRSelect/NRSelect',
    () => ({}),
);

let TagEditor: typeof TagEditorType;

beforeAll(async () => {
    Object.assign(globalThis, {
        RED: { settings: { get: (_key: string, def: unknown) => def } },
    });
    ({ default: TagEditor } = await import('../../../../src/nodes/tag/editor'));
});

describe('tag editor', () => {
    describe('tags validation', () => {
        const validate = (tags: string[]) =>
            (TagEditor.defaults.tags.validate as any).call({}, tags);

        it.each([[[]], [['']], [['  ', '']]])('rejects %j', (tags) => {
            expect(validate(tags)).toBe(false);
        });

        it.each([[['abc']], [['__ALL_TAGS__']], [['', 'abc']]])(
            'accepts %j',
            (tags) => {
                expect(validate(tags)).toBe(true);
            },
        );
    });
});
