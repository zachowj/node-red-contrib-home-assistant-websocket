import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { editorRules } from '../../../../src/nodes/api/editorRules';

beforeAll(() => {
    vi.stubGlobal('RED', { _: (key: string) => key.split(':')[1] });
});
afterAll(() => {
    vi.unstubAllGlobals();
});

const parameters = 'ha-api.label.parameters';
const data = 'home-assistant.common.data';

describe('api editor rules', () => {
    it.each([
        ['http', 'get', parameters, true],
        ['http', 'delete', parameters, true],
        ['http', 'post', data, true],
        ['websocket', 'get', data, false],
    ])('names the data row of %s %s', (protocol, method, label, allowBlank) => {
        expect(editorRules({ protocol, method })).toEqual({
            'api-data': { label },
            'node-input-data': { allowBlank },
        });
    });
});
