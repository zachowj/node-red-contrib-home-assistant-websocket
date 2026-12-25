import Debug from 'debug';
import { EventEmitter } from 'events';

import { HA_EVENT_COMPONENT_LOADED } from '../const';
import {
    HassChoice,
    HassIcons,
    HassIconsResponse,
    HassManifestResponse,
    HassTranslations,
    HassTranslationsResponse,
} from '../types/home-assistant';
import type Websocket from './Websocket';
import { ClientEvent } from './Websocket';

const debug = Debug('home-assistant:frontend-resources');

const ALL_INTEGRATIONS = '*';
const MDI_PREFIX = 'mdi:';
const FALLBACK_ICON = 'mdiHelpCircleOutline';

// Node-RED editor locales whose code differs from Home Assistant's
const LANGUAGE_MAP: Record<string, string> = {
    'en-US': 'en',
    'es-ES': 'es',
    'zh-CN': 'zh-Hans',
    'zh-TW': 'zh-Hant',
    'pt-BR': 'pt-BR',
};

/**
 * Map a Node-RED editor locale to a Home Assistant language code: the fixed
 * table first, then the locale without its region, then English.
 */
export function toHaLanguage(locale?: string): string {
    if (!locale) return 'en';
    if (LANGUAGE_MAP[locale]) return LANGUAGE_MAP[locale];
    const [base] = locale.split('-');
    return /^[a-z]{2,3}$/i.test(base) ? base.toLowerCase() : 'en';
}

type MdiIcons = Record<string, string>;

/**
 * Read-only Home Assistant frontend data for the editor. Translations, icons
 * and documentation links are cached per integration until the connection is
 * reset or an integration is loaded; the lists of config entries, themes,
 * conversation agents and apps are not cached.
 */
export default class FrontendResources {
    readonly #websocket: Websocket;
    #translations = new Map<string, HassTranslations>();
    #icons = new Map<string, HassIcons>();
    #documentation = new Map<string, string>();
    #mdi?: Promise<MdiIcons>;
    #componentLoadedSubscribed = false;
    // Bumped on every clear, so a fetch that overlaps a clear isn't cached
    #generation = 0;

    constructor(websocket: Websocket, eventBus: EventEmitter) {
        this.#websocket = websocket;
        eventBus.on(ClientEvent.Open, () => {
            this.clear();
            // Retries a subscription that failed on an earlier connection
            this.#subscribeComponentLoaded();
        });
        eventBus.on(ClientEvent.Close, () => this.clear());
        // Open doesn't fire for the first connection
        eventBus.on(ClientEvent.Connected, () =>
            this.#subscribeComponentLoaded(),
        );
    }

    clear(): void {
        this.#generation += 1;
        this.#translations.clear();
        this.#icons.clear();
        this.#documentation.clear();
    }

    async #subscribeComponentLoaded(): Promise<void> {
        // The websocket library resubscribes after a reconnect
        if (this.#componentLoadedSubscribed) return;
        this.#componentLoadedSubscribed = true;
        try {
            await this.#websocket.client.subscribeEvents(
                () => this.clear(),
                HA_EVENT_COMPONENT_LOADED,
            );
        } catch (e) {
            this.#componentLoadedSubscribed = false;
            debug(`Error subscribing to ${HA_EVENT_COMPONENT_LOADED}: ${e}`);
        }
    }

    async getTranslations(
        category: string,
        language: string,
        integrations: string[] = [],
    ): Promise<HassTranslations> {
        return this.#getCached({
            cache: this.#translations,
            prefix: `${category}:${language}`,
            integrations,
            fetch: async (integration) => {
                const results =
                    await this.#websocket.send<HassTranslationsResponse>({
                        type: 'frontend/get_translations',
                        language,
                        category,
                        ...(integration && { integration }),
                    });
                return splitTranslations(results?.resources ?? {}, integration);
            },
        });
    }

    async getIcons(
        category: string,
        integrations: string[] = [],
    ): Promise<HassIcons> {
        return this.#getCached({
            cache: this.#icons,
            prefix: category,
            integrations,
            fetch: async (integration) => {
                const results = await this.#websocket.send<HassIconsResponse>({
                    type: 'frontend/get_icons',
                    category,
                    ...(integration && { integration }),
                });
                const resources = await this.#resolveIcons(
                    results?.resources ?? {},
                );
                const byIntegration = new Map<string, HassIcons>();
                if (!integration) {
                    byIntegration.set(ALL_INTEGRATIONS, resources);
                    return byIntegration;
                }
                for (const name of integration) {
                    byIntegration.set(
                        name,
                        resources[name] === undefined
                            ? {}
                            : { [name]: resources[name] },
                    );
                }
                return byIntegration;
            },
        });
    }

    /**
     * Return the cached entries for the requested integrations and fetch the
     * missing ones in one call. With no integrations, the whole category is
     * cached under one key. Nothing is cached while disconnected.
     */
    async #getCached<T extends Record<string, unknown>>({
        cache,
        prefix,
        integrations,
        fetch,
    }: {
        cache: Map<string, T>;
        prefix: string;
        integrations: string[];
        fetch: (integration?: string[]) => Promise<Map<string, T>>;
    }): Promise<T> {
        const key = (name: string) => `${prefix}:${name}`;
        const wanted = integrations.length
            ? [...new Set(integrations)]
            : [ALL_INTEGRATIONS];

        const missing = wanted.filter((name) => !cache.has(key(name)));
        if (missing.length) {
            if (!this.#websocket.isConnected) return {} as T;
            const generation = this.#generation;
            const fetched = await fetch(
                integrations.length ? missing : undefined,
            );
            // The connection may have reset, or an integration loaded, while
            // waiting: return the result but don't keep it
            if (
                generation !== this.#generation ||
                !this.#websocket.isConnected
            ) {
                return mergeEntries(wanted.map((name) => fetched.get(name)));
            }
            for (const [name, value] of fetched) {
                cache.set(key(name), value);
            }
        }

        return mergeEntries(wanted.map((name) => cache.get(key(name))));
    }

    /**
     * The documentation page of an integration, from its manifest: the
     * home-assistant.io page for a built-in one, the author's for a custom
     * one. Empty when there is none, the page isn't http(s), or Home
     * Assistant isn't connected. Nothing is cached while disconnected.
     */
    async getDocumentation(integration: string): Promise<string> {
        const cached = this.#documentation.get(integration);
        if (cached !== undefined) return cached;
        if (!this.#websocket.isConnected) return '';
        const generation = this.#generation;
        const manifest = await this.#websocket.send<HassManifestResponse>({
            type: 'manifest/get',
            integration,
        });
        const url = httpUrl(manifest?.documentation);
        if (generation === this.#generation && this.#websocket.isConnected) {
            this.#documentation.set(integration, url);
        }
        return url;
    }

    // The lists below are not cached: they can change without any of the events
    // that clear the cache. The editor asks once per session (ADR 0001).

    /** The config entries, without anything but their id, domain and title. */
    async getConfigEntries(): Promise<HassChoice[]> {
        const entries = await this.#websocket.send<
            { entry_id: string; domain: string; title: string }[]
        >({ type: 'config_entries/get' });
        return entries.map((entry) => ({
            id: entry.entry_id,
            domain: entry.domain,
            name: entry.title,
        }));
    }

    async getThemes(): Promise<HassChoice[]> {
        const { themes } = await this.#websocket.send<{
            themes: Record<string, unknown>;
        }>({ type: 'frontend/get_themes' });
        return Object.keys(themes).map((name) => ({ id: name, name }));
    }

    async getConversationAgents(): Promise<HassChoice[]> {
        const { agents } = await this.#websocket.send<{
            agents: HassChoice[];
        }>({ type: 'conversation/agent/list' });
        return agents.map(({ id, name }) => ({ id, name }));
    }

    /** The installed apps (add-ons). Rejects without a Supervisor. */
    async getApps(): Promise<HassChoice[]> {
        const { addons } = await this.#websocket.send<{
            addons: { slug: string; name: string }[];
        }>({ type: 'supervisor/api', endpoint: '/addons', method: 'get' });
        return addons.map(({ slug, name }) => ({ id: slug, name }));
    }

    /**
     * The SVG paths of `mdi:` names, such as the icons entities set
     * themselves. Names that aren't `mdi:` ones are left out.
     */
    async getMdiPaths(names: string[]): Promise<Record<string, string>> {
        const wanted = names.filter((name) => name.startsWith(MDI_PREFIX));
        if (wanted.length === 0) return {};
        const mdi = await this.#loadMdi();
        return Object.fromEntries(
            wanted.map((name) => [name, resolveMdiPath(mdi, name)]),
        );
    }

    async #resolveIcons(resources: HassIcons): Promise<HassIcons> {
        const mdi = await this.#loadMdi();
        const resolve = (value: unknown): unknown => {
            if (typeof value === 'string') {
                return value.startsWith(MDI_PREFIX)
                    ? resolveMdiPath(mdi, value)
                    : value;
            }
            if (Array.isArray(value)) return value.map(resolve);
            if (value && typeof value === 'object') {
                return Object.fromEntries(
                    Object.entries(value).map(([k, v]) => [k, resolve(v)]),
                );
            }
            return value;
        };
        return resolve(resources) as HassIcons;
    }

    #loadMdi(): Promise<MdiIcons> {
        // Loaded on first use: @mdi/js holds ~5 MB of paths that most
        // Node-RED runs never need. A dynamic import() would not type-check
        // under the editor tsconfig, so require() it lazily.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        this.#mdi ??= Promise.resolve().then(() => require('@mdi/js'));
        return this.#mdi;
    }
}

/**
 * Turn `mdi:lightbulb-outline` into the SVG path of `mdiLightbulbOutline`,
 * or the fallback icon when this version of @mdi/js doesn't have it.
 */
export function resolveMdiPath(mdi: MdiIcons, name: string): string {
    const exportName = `mdi${name
        .slice(MDI_PREFIX.length)
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('')}`;
    const path = mdi[exportName];
    if (path) return path;
    debug(`Unknown icon ${name}, using fallback`);
    return mdi[FALLBACK_ICON];
}

// Translation keys look like component.<integration>.<category>...
function splitTranslations(
    resources: HassTranslations,
    integrations?: string[],
): Map<string, HassTranslations> {
    const byIntegration = new Map<string, HassTranslations>();
    if (!integrations) {
        byIntegration.set(ALL_INTEGRATIONS, resources);
        return byIntegration;
    }
    for (const name of integrations) {
        byIntegration.set(name, {});
    }
    for (const [key, value] of Object.entries(resources)) {
        const entry = byIntegration.get(key.split('.')[1]);
        if (entry) entry[key] = value;
    }
    return byIntegration;
}

// A manifest is third-party data, and the editor links to it: http(s) only
function httpUrl(value: unknown): string {
    if (typeof value !== 'string') return '';
    try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:' ? value : '';
    } catch {
        return '';
    }
}

function mergeEntries<T extends Record<string, unknown>>(
    entries: (T | undefined)[],
): T {
    return Object.assign({}, ...entries.filter(Boolean)) as T;
}
