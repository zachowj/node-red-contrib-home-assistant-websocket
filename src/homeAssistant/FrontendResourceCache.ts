import Debug from 'debug';
import { EventEmitter } from 'events';

import {
    HassTranslations,
    HassTranslationsResponse,
} from '../types/home-assistant';
import Websocket, { ClientEvent, ClientState } from './Websocket';

const debug = Debug('home-assistant:frontend-resources');

const DEFAULT_LANGUAGE = 'en';

// Node-RED editor locales whose Home Assistant language code is not simply
// the locale without its region
const LANGUAGE_MAP: Record<string, string> = {
    'en-US': 'en',
    'es-ES': 'es',
    'zh-CN': 'zh-Hans',
    'zh-TW': 'zh-Hant',
    'pt-BR': 'pt-BR',
};

const LOCALE_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

/**
 * Map a Node-RED editor locale to the language code Home Assistant uses for
 * its frontend translations.
 */
export function toHomeAssistantLanguage(locale?: string): string {
    if (!locale || !LOCALE_PATTERN.test(locale)) return DEFAULT_LANGUAGE;

    return LANGUAGE_MAP[locale] ?? locale.split('-')[0].toLowerCase();
}

// Cache key part used for a request with no integration filter
const ALL_INTEGRATIONS = '*';

/**
 * Fetches Home Assistant frontend resources for the editor and caches them
 * per integration, so each one is asked of Home Assistant only once.
 *
 * The cache is cleared whenever the connection opens or closes and whenever
 * Home Assistant loads a component, as any of these can change the data.
 * Nothing is cached while disconnected, and failures resolve to `{}`.
 */
export default class FrontendResourceCache {
    readonly #websocket: Websocket;
    readonly #translations = new Map<string, HassTranslations>();
    // Bumped on every clear so a fetch that spans a clear is not cached
    #generation = 0;

    constructor(websocket: Websocket, eventBus: EventEmitter) {
        this.#websocket = websocket;

        const clear = () => this.#clear();
        eventBus.on(ClientEvent.Open, clear);
        eventBus.on(ClientEvent.Close, clear);
        // Home Assistant resubscribes on reconnect, so one subscription
        // after the first connection is enough
        eventBus.once(ClientEvent.Connected, () =>
            this.#subscribeComponentLoaded(clear),
        );
    }

    get #isConnected(): boolean {
        return this.#websocket.connectionState === ClientState.Connected;
    }

    #clear(): void {
        this.#generation += 1;
        this.#translations.clear();
    }

    async #subscribeComponentLoaded(onLoaded: () => void): Promise<void> {
        try {
            await this.#websocket.subscribeMessage(
                onLoaded,
                { type: 'subscribe_events', event_type: 'component_loaded' },
                { resubscribe: true },
            );
        } catch (err) {
            debug(`Error subscribing to component_loaded: ${err}`);
        }
    }

    async getTranslations(
        category: string,
        language: string,
        integrations: string[] = [],
    ): Promise<HassTranslations> {
        if (!this.#isConnected) return {};

        try {
            return await this.#getTranslations(
                category,
                language,
                integrations,
            );
        } catch (err) {
            debug(`Error getting translations: ${err}`);
            return {};
        }
    }

    async #getTranslations(
        category: string,
        language: string,
        integrations: string[],
    ): Promise<HassTranslations> {
        const keyFor = (integration: string) =>
            JSON.stringify([category, language, integration]);
        const generation = this.#generation;
        const canCache = () =>
            generation === this.#generation && this.#isConnected;

        if (integrations.length === 0) {
            const key = keyFor(ALL_INTEGRATIONS);
            const cached = this.#translations.get(key);
            if (cached) return cached;

            const resources = await this.#fetchTranslations(category, language);
            if (canCache()) this.#translations.set(key, resources);
            return resources;
        }

        const requested = [...new Set(integrations)];
        const missing = requested.filter(
            (integration) => !this.#translations.has(keyFor(integration)),
        );
        const fetched = new Map<string, HassTranslations>();
        if (missing.length > 0) {
            const resources = await this.#fetchTranslations(
                category,
                language,
                missing,
            );
            const split = splitByIntegration(resources, missing);
            const cache = canCache();
            for (const [integration, translations] of split) {
                fetched.set(integration, translations);
                if (cache) {
                    this.#translations.set(keyFor(integration), translations);
                }
            }
        }

        return Object.assign(
            {},
            ...requested.map(
                (integration) =>
                    fetched.get(integration) ??
                    this.#translations.get(keyFor(integration)),
            ),
        );
    }

    async #fetchTranslations(
        category: string,
        language: string,
        integration?: string[],
    ): Promise<HassTranslations> {
        const results = await this.#websocket.send<HassTranslationsResponse>({
            type: 'frontend/get_translations',
            category,
            language,
            ...(integration ? { integration } : {}),
        });

        return results?.resources ?? {};
    }
}

// Split translations by the `component.<integration>.` prefix of their keys.
// Every requested integration gets an entry, empty if Home Assistant had
// nothing for it.
function splitByIntegration(
    resources: HassTranslations,
    integrations: string[],
): Map<string, HassTranslations> {
    const split = new Map<string, HassTranslations>(
        integrations.map((integration) => [integration, {}]),
    );
    for (const [key, value] of Object.entries(resources)) {
        const [prefix, integration] = key.split('.');
        const translations = split.get(integration);
        if (prefix === 'component' && translations) {
            translations[key] = value;
        }
    }

    return split;
}
