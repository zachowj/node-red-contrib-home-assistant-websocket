import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Data from '../../../src/editor/data';
import type * as HaChoices from '../../../src/editor/haChoices';

const getChoices = vi.fn();
vi.mock('../../../src/editor/haResources', async (original) => ({
    ...(await original<object>()),
    getChoices,
}));

let data: typeof Data;
let haChoices: typeof HaChoices;

const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('editor choice lists', () => {
    beforeEach(async () => {
        vi.resetModules();
        getChoices.mockReset();
        data = await import('../../../src/editor/data');
        haChoices = await import('../../../src/editor/haChoices');
    });

    it('loads a list once, and says when it is in', async () => {
        const themes = [{ id: 'Nord', name: 'Nord' }];
        getChoices.mockResolvedValue(themes);
        const cb = vi.fn();
        data.changes.addEventListener('themes/s1', cb);

        expect(haChoices.getServerChoices('s1', 'themes')).toBeUndefined();
        expect(haChoices.getServerChoices('s1', 'themes')).toBeUndefined();
        await flush();

        expect(cb).toHaveBeenCalledOnce();
        expect(haChoices.getServerChoices('s1', 'themes')).toEqual(themes);
        data.updateServices('homeassistant/services/s1', {});
        expect(getChoices).toHaveBeenCalledOnce();
    });

    it('asks again for a list that did not come once services arrive', async () => {
        getChoices.mockResolvedValueOnce(undefined).mockResolvedValue([]);
        haChoices.getServerChoices('s1', 'apps');
        await flush();
        expect(haChoices.getServerChoices('s1', 'apps')).toBeUndefined();
        expect(getChoices).toHaveBeenCalledOnce();

        data.updateServices('homeassistant/services/s1', {});
        await flush();
        expect(haChoices.getServerChoices('s1', 'apps')).toEqual([]);
        expect(getChoices).toHaveBeenCalledTimes(2);
    });

    it('asks again when services arrive during a request that fails', async () => {
        getChoices.mockResolvedValueOnce(undefined).mockResolvedValue([]);
        haChoices.getServerChoices('s1', 'apps');
        data.updateServices('homeassistant/services/s1', {});
        await flush();
        expect(haChoices.getServerChoices('s1', 'apps')).toEqual([]);
        expect(getChoices).toHaveBeenCalledTimes(2);
    });
});
