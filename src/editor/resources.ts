import { EditorRED } from 'node-red';

import { HassTranslations } from '../types/home-assistant';

declare const RED: EditorRED;

// Results remembered for the editor session, keyed by request URL
const remembered = new Map<string, HassTranslations>();
// Requests in flight, so callers asking at the same time share one
const inFlight = new Map<string, Promise<HassTranslations>>();

function isTranslations(value: unknown): value is HassTranslations {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function request(url: string): Promise<HassTranslations> {
    const cached = remembered.get(url);
    if (cached) return Promise.resolve(cached);

    const existing = inFlight.get(url);
    if (existing) return existing;

    const promise = new Promise<HassTranslations>((resolve) => {
        $.getJSON(url)
            .done((results: unknown) => {
                if (!isTranslations(results)) {
                    resolve({});
                    return;
                }
                if (Object.keys(results).length > 0) {
                    remembered.set(url, results);
                }
                resolve(results);
            })
            // Translations are optional: fall back to raw keys quietly
            .fail(() => resolve({}));
    }).finally(() => inFlight.delete(url));
    inFlight.set(url, promise);

    return promise;
}

/**
 * Home Assistant frontend translations for a category, in the editor's
 * language, optionally limited to some integrations. Never rejects: resolves
 * to `{}` when Home Assistant cannot provide them.
 */
export function getTranslations(
    serverId: string,
    category: string,
    integrations: string[] = [],
): Promise<HassTranslations> {
    const params = new URLSearchParams({
        cat: category,
        lang: RED.i18n.lang(),
    });
    if (integrations.length > 0) {
        params.set('integration', integrations.join(','));
    }

    return request(
        `homeassistant/translations/${encodeURIComponent(serverId)}?${params}`,
    );
}
