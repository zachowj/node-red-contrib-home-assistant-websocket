import type { StorybookConfig } from '@storybook/web-components-vite';

const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
    addons: [
        '@chromatic-com/storybook',
        '@storybook/addon-a11y',
        '@storybook/addon-docs',
    ],
    framework: '@storybook/web-components-vite',
    async viteFinal(config) {
        // Ensure Vaadin packages are included in Vite's optimizeDeps and resolved correctly
        config.optimizeDeps = config.optimizeDeps || {};
        config.optimizeDeps.include = [
            ...(config.optimizeDeps.include || []),
            '@vaadin/accordion',
        ];
        // Also add to ssr.noExternal so build includes modules correctly
        config.ssr = config.ssr || {};
        const currentNoExternal = config.ssr.noExternal;
        config.ssr.noExternal = Array.isArray(currentNoExternal)
            ? [...currentNoExternal, '@vaadin/accordion']
            : ['@vaadin/accordion'];
        return config;
    },
};
export default config;
