import type { HaChoiceKind } from '@ha-websocket/editor-components/ha-data-source';
import { EditorRED } from 'node-red';

import {
    HassChoice,
    HassIcons,
    HassTranslations,
} from '../types/home-assistant';
import { adminGet } from './node-red/requests';

declare const RED: EditorRED;

// Results for this editor session, keyed by path and parameters. Pending
// requests are shared so callers asking at the same time send one request.
const cache = new Map<string, Promise<Record<string, unknown>>>();

function fetchResource<T extends Record<string, unknown>>(
    type: 'translations' | 'icons' | 'mdi' | 'manifest' | HaChoiceKind,
    serverId: string,
    params: Record<string, string>,
): Promise<T> {
    const path = `homeassistant/${type}/${serverId}`;
    const key = `${path}?${new URLSearchParams(params)}`;
    let request = cache.get(key);
    if (!request) {
        request = adminGet<Record<string, unknown> | undefined>(path, params)
            // Translations and icons are optional: fail quietly
            .catch(() => undefined)
            .then((answer) => {
                const results = answer ?? {};
                // Don't keep empty results, so the next call asks again
                if (Object.keys(results).length === 0) cache.delete(key);
                return results;
            });
        cache.set(key, request);
    }
    return request as Promise<T>;
}

function integrationParam(integrations?: string[]): Record<string, string> {
    return integrations?.length ? { integration: integrations.join(',') } : {};
}

export function getTranslations(
    serverId: string,
    category: string,
    integrations?: string[],
): Promise<HassTranslations> {
    return fetchResource('translations', serverId, {
        cat: category,
        lang: RED.i18n.lang(),
        ...integrationParam(integrations),
    });
}

export function getIcons(
    serverId: string,
    category: string,
    integrations?: string[],
): Promise<HassIcons> {
    return fetchResource('icons', serverId, {
        cat: category,
        ...integrationParam(integrations),
    });
}

/** The default icon of each domain, from the `entity_component` icons. */
export async function getDomainIcons(
    serverId: string,
    domains: string[],
): Promise<Record<string, string>> {
    const icons = await getIcons(serverId, 'entity_component', domains);
    const paths: Record<string, string> = {};
    for (const domain of domains) {
        const byClass = icons[domain] as
            Record<string, { default?: string }> | undefined;
        const path = byClass?._?.default;
        if (path) paths[domain] = path;
    }
    return paths;
}

/**
 * The SVG paths of `mdi:` names, by name. Names the server doesn't return
 * are left out.
 */
export function getMdiPaths(
    serverId: string,
    names: string[],
): Promise<Record<string, string>> {
    return fetchResource('mdi', serverId, { names: names.join(',') });
}

/**
 * The documentation page of an integration, or an empty string when Home
 * Assistant has none to link.
 */
export async function getDocumentationUrl(
    serverId: string,
    integration: string,
): Promise<string> {
    const { url } = await fetchResource<{ url?: string }>(
        'manifest',
        serverId,
        { integration },
    );
    return url ?? '';
}

/** One of the choice lists (`HA_CHOICE_KINDS`); `undefined` when Home Assistant didn't give it. */
export async function getChoices(
    serverId: string,
    kind: HaChoiceKind,
): Promise<HassChoice[] | undefined> {
    const { choices } = await fetchResource<{ choices?: HassChoice[] }>(
        kind,
        serverId,
        {},
    );
    return choices;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * An icon from an SVG path returned by getIcons. It takes the text color.
 */
export function renderHaIcon(
    path: string,
    { size = 18 }: { size?: number } = {},
): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size.toString());
    svg.setAttribute('height', size.toString());
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ha-icon');
    const pathEl = document.createElementNS(SVG_NS, 'path');
    pathEl.setAttribute('d', path);
    svg.appendChild(pathEl);
    return svg;
}
