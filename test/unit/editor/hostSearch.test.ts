import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createHostSearch } from '../../../src/editor/hostSearch';
import { adminGet } from '../../../src/editor/node-red/requests';

vi.mock('../../../src/editor/node-red/requests', () => ({
    adminGet: vi.fn(),
}));

const home = { label: 'Home', value: 'http://ha.local:8123' };
const cabin = { label: 'Cabin', value: 'http://10.0.0.2:8123' };

describe('createHostSearch', () => {
    beforeEach(() => {
        vi.mocked(adminGet).mockReset().mockResolvedValue([home, cabin]);
    });

    it('asks once, past the browser cache, and filters what it got', async () => {
        const search = createHostSearch();

        await expect(search('')).resolves.toEqual([home, cabin]);
        await expect(search('CAB')).resolves.toEqual([cabin]);
        await expect(search('ha.local')).resolves.toEqual([home]);
        await expect(search('nowhere')).resolves.toEqual([]);

        expect(adminGet).toHaveBeenCalledExactlyOnceWith(
            'homeassistant/discover',
            { _: expect.any(Number) },
        );
    });

    it('asks again after a failure', async () => {
        vi.mocked(adminGet).mockRejectedValueOnce(new Error('no'));
        const search = createHostSearch();

        await expect(search('home')).rejects.toThrow('no');
        await expect(search('home')).resolves.toEqual([home]);
        expect(adminGet).toHaveBeenCalledTimes(2);
    });
});
