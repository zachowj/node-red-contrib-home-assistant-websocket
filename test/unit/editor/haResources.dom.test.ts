// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as HaResources from '../../../src/editor/haResources';

let haResources: typeof HaResources;
let ajax: ReturnType<typeof vi.fn>;
let pending: { url: string; deferred: JQuery.Deferred<unknown> }[];

function respond(index: number, results: unknown) {
    pending[index].deferred.resolve(results);
}

function fail(index: number) {
    pending[index].deferred.reject({ status: 500 }, 'error', '');
}

function requestedUrl(index: number) {
    return new URL(pending[index].url, 'http://node-red/');
}

describe('editor Home Assistant resources', () => {
    beforeEach(async () => {
        vi.resetModules();
        pending = [];
        ajax = vi.fn(({ url, data }: JQuery.AjaxSettings) => {
            const deferred = jQuery.Deferred();
            // As jQuery builds a GET request's URL
            pending.push({
                url: `${url}?${jQuery.param(data as object)}`,
                deferred,
            });
            return deferred.promise();
        });
        Object.assign(globalThis, {
            $: Object.assign(
                (...args: Parameters<typeof jQuery>) => jQuery(...args),
                jQuery,
                { ajax },
            ),
            RED: { i18n: { lang: () => 'de-DE' } },
        });
        haResources = await import('../../../src/editor/haResources');
    });

    it('asks for translations with server, category, locale and integrations', async () => {
        const request = haResources.getTranslations(
            'server1',
            'device_automation',
            ['light', 'switch'],
        );
        respond(0, { 'component.light.x': 'X' });

        expect(await request).toEqual({ 'component.light.x': 'X' });
        const url = requestedUrl(0);
        expect(url.pathname).toBe('/homeassistant/translations/server1');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            cat: 'device_automation',
            lang: 'de-DE',
            integration: 'light,switch',
        });
    });

    it('asks for icons with server, category and integrations', async () => {
        const request = haResources.getIcons('server1', 'entity_component', [
            'light',
        ]);
        respond(0, { light: {} });

        expect(await request).toEqual({ light: {} });
        const url = requestedUrl(0);
        expect(url.pathname).toBe('/homeassistant/icons/server1');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            cat: 'entity_component',
            integration: 'light',
        });
    });

    it('leaves out the integration filter when none is given', () => {
        haResources.getIcons('server1', 'entity_component');
        haResources.getIcons('server1', 'entity_component', []);

        expect(requestedUrl(0).searchParams.has('integration')).toBe(false);
        expect(ajax).toHaveBeenCalledOnce();
    });

    it('shares one request between callers asking at the same time', async () => {
        const first = haResources.getIcons('server1', 'entity_component');
        const second = haResources.getIcons('server1', 'entity_component');
        respond(0, { light: {} });

        expect(await first).toEqual({ light: {} });
        expect(await second).toEqual({ light: {} });
        expect(ajax).toHaveBeenCalledOnce();
    });

    it('answers a later call from the remembered result', async () => {
        const first = haResources.getIcons('server1', 'entity_component');
        respond(0, { light: {} });
        await first;

        expect(
            await haResources.getIcons('server1', 'entity_component'),
        ).toEqual({ light: {} });
        expect(ajax).toHaveBeenCalledOnce();
    });

    it('asks separately for a different server', () => {
        haResources.getIcons('server1', 'entity_component');
        haResources.getIcons('server2', 'entity_component');

        expect(ajax).toHaveBeenCalledTimes(2);
    });

    it('does not remember an empty result', async () => {
        const first = haResources.getIcons('server1', 'entity_component');
        respond(0, {});
        expect(await first).toEqual({});

        const second = haResources.getIcons('server1', 'entity_component');
        respond(1, { light: {} });

        expect(await second).toEqual({ light: {} });
        expect(ajax).toHaveBeenCalledTimes(2);
    });

    it('resolves a failed request to {} and asks again next time', async () => {
        const first = haResources.getTranslations('server1', 'title');
        fail(0);
        expect(await first).toEqual({});

        haResources.getTranslations('server1', 'title');
        expect(ajax).toHaveBeenCalledTimes(2);
    });

    it('renders an icon as an SVG that follows the text color', () => {
        const svg = haResources.renderHaIcon('M0,0L24,24', { size: 24 });

        expect(svg.tagName).toBe('svg');
        expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
        expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
        expect(svg.getAttribute('width')).toBe('24');
        expect(svg.getAttribute('height')).toBe('24');
        expect(svg.classList.contains('ha-icon')).toBe(true);
        const paths = svg.querySelectorAll('path');
        expect(paths).toHaveLength(1);
        expect(paths[0].getAttribute('d')).toBe('M0,0L24,24');
    });

    it('renders an 18px icon by default', () => {
        const svg = haResources.renderHaIcon('M0,0');

        expect(svg.getAttribute('width')).toBe('18');
    });

    it('gives the default icon of each domain that has one', async () => {
        const request = haResources.getDomainIcons('server1', ['light', 'zha']);
        respond(0, { light: { _: { default: 'M0 0' } }, zha: {} });

        expect(await request).toEqual({ light: 'M0 0' });
        expect(requestedUrl(0).searchParams.get('cat')).toBe(
            'entity_component',
        );
    });

    describe('getDocumentationUrl', () => {
        it('asks the manifest route for the integration', async () => {
            const request = haResources.getDocumentationUrl('server1', 'light');
            respond(0, { url: 'https://example.com/light' });

            expect(await request).toBe('https://example.com/light');
            const url = requestedUrl(0);
            expect(url.pathname).toBe('/homeassistant/manifest/server1');
            expect(Object.fromEntries(url.searchParams)).toEqual({
                integration: 'light',
            });
        });

        it('is an empty string when there is no page', async () => {
            const request = haResources.getDocumentationUrl('server1', 'x');
            respond(0, {});

            expect(await request).toBe('');
        });
    });
});
