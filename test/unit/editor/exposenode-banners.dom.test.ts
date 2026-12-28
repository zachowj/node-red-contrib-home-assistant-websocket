// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../../src/const';
import type * as ExposeNode from '../../../src/editor/exposenode';
import { HassNodeProperties } from '../../../src/editor/types';

const DOCS_URL =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket';

let exposeNode: typeof ExposeNode;

const links = (element: Element) =>
    [...element.querySelectorAll('a')].map((link) => ({
        href: link.getAttribute('href'),
        target: link.target,
        rel: link.rel,
    }));
const newTab = (href: string) => ({
    href,
    target: '_blank',
    rel: 'noopener noreferrer',
});

const setVersion = (serverId: string, version: string) =>
    exposeNode.updateIntegration(`homeassistant/integration/${serverId}`, {
        version,
    });

beforeEach(async () => {
    vi.resetModules();
    Object.assign(globalThis, {
        $: jQuery,
        RED: {
            // the message that has markup is read from its translation
            _: (id: string, args?: Record<string, string>) =>
                id.endsWith('.available_companion_alert')
                    ? `Ab <a href="${args?.url}">Version ${args?.version}+</a>: nicht <code>bool</code>.`
                    : id,
            nodes: { node: () => undefined },
        },
    });
    exposeNode = await import('../../../src/editor/exposenode');
    const { updateEntities } = await import('../../../src/editor/data');
    updateEntities('homeassistant/entities/server1', {});
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-server" value="server1" />
            <input id="node-input-available" value="x" />
            <input id="node-input-availableType" value="msg" />
        </div>`;
});

describe('banners', () => {
    it('shows the integration banner as an alert with its help links', () => {
        exposeNode.init({
            type: NodeType.Webhook,
        } as unknown as HassNodeProperties);

        const alert = document.querySelector('ha-ws-alert#integrationAlert')!;
        expect(links(alert)).toEqual([
            newTab(`${DOCS_URL}/custom-integration/`),
            newTab(`${DOCS_URL}/help/diagnostics.html`),
        ]);
    });

    it('shows the Available companion banner as an alert with its link', () => {
        setVersion('server1', '1.0.0');

        exposeNode.setupAvailableCompanionWarning('5.0.0');

        const alert = document.querySelector<HTMLElement>(
            'ha-ws-alert#availableCompanionAlert',
        )!;
        expect(alert.hidden).toBe(false);
        expect(alert.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'Ab Version 5.0.0+ : nicht bool.',
        );
        expect(links(alert)).toEqual([
            newTab('https://github.com/zachowj/hass-node-red'),
        ]);
    });
});

describe('onIntegrationVersion', () => {
    it('replaces the earlier handler of the same name', () => {
        const first = vi.fn();
        const second = vi.fn();
        const other = vi.fn();

        exposeNode.onIntegrationVersion('hint', first);
        exposeNode.onIntegrationVersion('other', other);
        exposeNode.onIntegrationVersion('hint', second);
        setVersion('server1', '5.2.0');

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledExactlyOnceWith('server1');
        expect(other).toHaveBeenCalledExactlyOnceWith('server1');
    });
});
