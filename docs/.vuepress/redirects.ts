/**
 * Old URL -> new URL. Rendered as static redirect pages by
 * `@vuepress/plugin-redirect`, so links from issues, forums and older
 * versions of the editor keep working.
 */
const moved: Record<string, string> = {
    '/guide/': '/getting-started.html',
    '/guide/getting-started.html': '/getting-started.html',
    '/guide/first-automation.html': '/first-automation.html',
    '/guide/jsonata/': '/guides/jsonata/',
    '/guide/jsonata/jsonata-primer.html': '/guides/jsonata/jsonata-primer.html',
    '/guide/custom_integration/': '/custom-integration/',
    '/guide/custom_integration/entities.html':
        '/custom-integration/entities.html',
    '/guide/custom_integration/exposed-nodes.html':
        '/custom-integration/exposed-nodes.html',
    '/guide/custom_integration/troubleshooting.html':
        '/custom-integration/troubleshooting.html',
    '/node/API.html': '/node/api.html',
    '/FAQ.html': '/faq.html',
    '/cookbook/actionable-notifications-subflow-for-android.html':
        '/cookbook/actionable-notifications-subflow.html',
};

for (const page of [
    'action',
    'conditionals',
    'mustache-templates',
    'output-properties',
    'trigger-state-to-events-state',
]) {
    moved[`/guide/${page}.html`] = `/guides/${page}.html`;
}
for (const page of ['diagnostics', 'issues', 'breaking-changes', 'migration']) {
    moved[`/guide/${page}.html`] = `/help/${page}.html`;
}
for (const page of ['development', 'documentation', 'editor-components']) {
    moved[`/guide/${page}.html`] = `/contributing/${page}.html`;
}

/** Pages renamed or removed before the URL restructure. */
const legacy: Record<string, string> = {
    '/cookbook/get-entities.html': '/node/get-entities.html',
    '/guide/custom_integration/switch.html': '/node/switch.html',
    '/node/call-service.html': '/node/action.html',
    '/guide/call-service.html': '/guides/action.html',
    '/cookbook/jsonata/call-service.html': '/cookbook/jsonata/action.html',
};

export const redirects: Record<string, string> = { ...legacy, ...moved };
