// @vitest-environment jsdom
import './HaIntegrationAlert.js';

import { beforeEach, describe, expect, it } from 'vitest';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaIntegrationAlert } from './HaIntegrationAlert.js';

let source: ReturnType<typeof installFakeHaDataSource>;

beforeEach(() => {
    document.body.innerHTML = '';
    setHaDataSource(undefined);
    source = installFakeHaDataSource();
    source.set('server', 'entities', {});
    source.set('other', 'entities', {});
});

async function mount(props: Partial<HaIntegrationAlert> = {}) {
    const alert = document.createElement('ha-ws-integration-alert');
    Object.assign(alert, { minVersion: '1.6.0', ...props });
    document.body.append(alert);
    await alert.updateComplete;
    return alert;
}

/** The banner's text, or `undefined` while the alert is hidden. */
async function message(alert: HaIntegrationAlert) {
    await alert.updateComplete;
    if (alert.hidden) return;
    return alert.shadowRoot!.querySelector('ha-ws-alert')!.textContent!;
}

// without `RED` a message is its key
const KEY = 'integrationAlert';

describe('ha-ws-integration-alert', () => {
    it('shows nothing without a minimum version', async () => {
        const alert = await mount({ minVersion: undefined, serverId: '' });

        expect(await message(alert)).toBeUndefined();
    });

    it('asks for a server when none is selected', async () => {
        const alert = await mount({ serverId: '' });
        expect(await message(alert)).toContain(`${KEY}.noServer`);

        alert.serverId = '_ADD_';
        expect(await message(alert)).toContain(`${KEY}.noServer`);
    });

    it('leaves a server with no data to the no-data warning', async () => {
        const alert = await mount({ serverId: 'silent' });
        expect(await message(alert)).toBeUndefined();

        source.set('silent', 'entities', {});
        expect(await message(alert)).toContain(`${KEY}.notLoaded`);
    });

    it('says the integration is not loaded, with links to fix that', async () => {
        const alert = await mount({ serverId: 'server' });

        expect(await message(alert)).toContain(`${KEY}.notLoaded`);
        const links = alert.shadowRoot!.querySelectorAll('a');
        expect([...links].map((link) => link.href)).toEqual([
            'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/custom-integration/',
            'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/help/diagnostics.html',
        ]);
        for (const link of links) {
            expect([link.target, link.rel]).toEqual([
                '_blank',
                'noopener noreferrer',
            ]);
        }
    });

    it('says the integration is outdated, and links to its releases', async () => {
        source.set('server', 'integrationVersion', '1.5.0');

        const alert = await mount({ serverId: 'server' });

        expect(await message(alert)).toContain(`${KEY}.outdated`);
        expect(alert.shadowRoot!.querySelector('a')!.href).toBe(
            'https://github.com/zachowj/hass-node-red/releases',
        );
    });

    it('follows the version while it is shown', async () => {
        const alert = await mount({ serverId: 'server' });

        source.set('server', 'integrationVersion', '1.5.0');
        expect(await message(alert)).toContain(`${KEY}.outdated`);

        source.set('server', 'integrationVersion', '4.1.3');
        expect(await message(alert)).toBeUndefined();
    });

    it('follows only the selected server', async () => {
        const alert = await mount({ serverId: 'server' });

        source.set('other', 'integrationVersion', '4.1.3');
        expect(await message(alert)).toContain(`${KEY}.notLoaded`);

        alert.serverId = 'other';
        expect(await message(alert)).toBeUndefined();
    });

    it('asks for an entity config when none is selected', async () => {
        const alert = await mount({
            serverId: '',
            entityConfigSelected: false,
        });

        expect(await message(alert)).toContain(`${KEY}.noEntityConfig`);
    });

    it('points at the entity config when it has no server', async () => {
        const alert = await mount({
            serverId: '',
            entityConfigSelected: true,
        });

        expect(await message(alert)).toContain(`${KEY}.entityConfigNoServer`);

        alert.serverId = 'server';
        expect(await message(alert)).toContain(`${KEY}.notLoaded`);
    });
});
