// @vitest-environment jsdom
import './HaExposeAs.js';

import { beforeEach, describe, expect, it } from 'vitest';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaExposeAs } from './HaExposeAs.js';

let source: ReturnType<typeof installFakeHaDataSource>;

beforeEach(() => {
    document.body.innerHTML = '';
    setHaDataSource(undefined);
    source = installFakeHaDataSource();
});

async function mount(props: Partial<HaExposeAs> = {}) {
    const row = document.createElement('ha-ws-expose-as');
    row.innerHTML = '<label for="expose">Expose as</label><input id="expose">';
    Object.assign(row, props);
    document.body.append(row);
    await row.updateComplete;
    return row;
}

const isShown = (row: HaExposeAs) => row.style.display !== 'none';

describe('ha-ws-expose-as', () => {
    it('keeps the label and input in the document', async () => {
        const row = await mount({ serverId: 'server' });

        expect(row.shadowRoot).toBeNull();
        expect(document.getElementById('expose')?.parentElement).toBe(row);
        expect(row.querySelector('label')?.textContent).toBe('Expose as');
    });

    it('shows the row without the integration unless it requires it', async () => {
        const row = await mount({ serverId: 'server' });

        expect(isShown(row)).toBe(true);
    });

    it('shows a row that requires the integration once it is loaded', async () => {
        const row = await mount({
            serverId: 'server',
            requiresIntegration: true,
        });
        expect(isShown(row)).toBe(false);

        source.set('server', 'integrationVersion', '1.0.0');
        await row.updateComplete;

        expect(isShown(row)).toBe(true);
    });

    it('follows the selected server', async () => {
        source.set('server', 'integrationVersion', '1.0.0');
        const row = await mount({
            serverId: 'server',
            requiresIntegration: true,
        });

        row.serverId = 'other';
        await row.updateComplete;
        expect(isShown(row)).toBe(false);
        expect(source.listenerCount('server', 'integrationVersion')).toBe(0);

        row.serverId = 'server';
        await row.updateComplete;
        expect(isShown(row)).toBe(true);
    });

    it('stops listening when removed', async () => {
        const row = await mount({ serverId: 'server' });

        row.remove();

        expect(source.listenerCount('server', 'integrationVersion')).toBe(0);
    });
});
