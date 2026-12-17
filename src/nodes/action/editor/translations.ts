import {
    type FieldLabels,
    resolveLabels,
    type Translations,
} from '@ha-websocket/editor-components/field-labels';
import type { FieldSection } from '@ha-websocket/editor-components/field-schema';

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
    domain: string,
    service: string,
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
