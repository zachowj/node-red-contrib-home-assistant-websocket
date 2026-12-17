import {
    type FieldLabels,
    resolveActionDescription,
    resolveLabels,
    type Translations,
} from '@ha-websocket/editor-components/field-labels';
import type { FieldSection } from '@ha-websocket/editor-components/field-schema';

import type { ActionName } from '../shared';

/** Script actions are the user's own; they have no translations. */
const hasTranslations = (domain: string): boolean =>
    !!domain && domain !== 'script';

/**
 * The labels for the picked action, or none when the domain has no
 * translations or the request fails (the form keeps its fallback labels).
 */
export async function loadActionLabels(
    fetchTranslations: (
        category: string,
        domains: string[],
    ) => Promise<Translations>,
    schema: FieldSection[],
    { domain, service }: ActionName,
): Promise<FieldLabels | undefined> {
    if (!hasTranslations(domain) || !schema.length) return undefined;
    // one failed category keeps the other's labels
    const [services, selector] = (
        await Promise.allSettled([
            fetchTranslations('services', [domain]),
            fetchTranslations('selector', [domain]),
        ])
    ).map((result) => (result.status === 'fulfilled' ? result.value : {}));
    return resolveLabels(
        schema,
        { ...services, ...selector },
        {
            domain,
            service,
        },
    );
}

/**
 * The translated description of the picked action, or `undefined` when the
 * domain has none or the request fails (the caller keeps the untranslated one).
 */
export async function loadActionDescription(
    fetchTranslations: (
        category: string,
        domains: string[],
    ) => Promise<Translations>,
    action: ActionName,
    placeholders?: Record<string, unknown>,
): Promise<string | undefined> {
    if (!hasTranslations(action.domain)) return undefined;
    try {
        return resolveActionDescription(
            await fetchTranslations('services', [action.domain]),
            action,
            placeholders,
        );
    } catch {
        return undefined;
    }
}

/**
 * Loads the labels of the picked action and hands them to `apply`, unless a
 * later request or `cancel()` has taken over by the time they arrive.
 */
export function createLabelLoader(
    fetchTranslations: (
        category: string,
        domains: string[],
    ) => Promise<Translations>,
) {
    let latest = 0;
    return {
        load(
            schema: FieldSection[],
            action: ActionName,
            apply: (labels: FieldLabels | undefined) => void,
        ) {
            const request = ++latest;
            loadActionLabels(fetchTranslations, schema, action).then(
                (labels) => {
                    if (request === latest) apply(labels);
                },
            );
        },
        cancel() {
            latest++;
        },
    };
}
