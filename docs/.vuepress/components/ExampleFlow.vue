<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { withBase } from 'vuepress/client';

interface NodeDefinition {
    color: string;
    icon: string;
    label: string;
    inputs: number;
}

const props = defineProps<{
    /** Example flow path relative to `examples/`, e.g. `cookbook/sun-events/option_01.json` */
    path: string;
}>();

// Every example flow's JSON, loaded when its page needs it
const examples = import.meta.glob('../../../examples/**/*.json', {
    query: '?raw',
    import: 'default',
}) as Record<string, () => Promise<string>>;

const container = ref<HTMLElement>();
const json = ref('');
const copied = ref(false);

async function copy() {
    await navigator.clipboard.writeText(json.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
}

onMounted(async () => {
    const load = examples[`../../../examples/${props.path}`];
    if (!load) throw new Error(`Unknown example flow: ${props.path}`);
    json.value = await load();

    const [{ default: FlowRenderer }, definitions] = await Promise.all([
        import('@flowfuse/flow-renderer'),
        fetch(withBase('/flow-renderer/node-definitions.json')).then(
            (response) =>
                response.json() as Promise<Record<string, NodeDefinition>>,
        ),
    ]);
    const nodeDefinitions = Object.fromEntries(
        Object.entries(definitions).map(([type, definition]) => [
            type,
            {
                ...definition,
                icon: new URL(
                    withBase(`/flow-renderer/${definition.icon}`),
                    location.href,
                ).href,
            },
        ]),
    );
    const parsed = JSON.parse(json.value);
    new FlowRenderer().renderFlows(Array.isArray(parsed) ? parsed : [parsed], {
        container: container.value,
        nodeDefinitions,
        gridLines: true,
        zoom: true,
        autoZoom: true,
    });
});
</script>

<template>
    <ClientOnly>
        <div class="example-flow">
            <div ref="container" class="flow-renderer example-flow-render" />
            <details class="example-flow-json">
                <summary>Flow JSON</summary>
                <button type="button" class="example-flow-copy" @click="copy">
                    {{ copied ? 'Copied' : 'Copy' }}
                </button>
                <pre><code>{{ json }}</code></pre>
            </details>
        </div>
    </ClientOnly>
</template>

<style>
/*
 * The flow render takes its canvas colours from these variables. Node fill
 * colours stay the same in both modes, as in the Node-RED editor.
 */
:root {
    --flow-renderer-canvas-background: #f3f3f3;
    --flow-renderer-grid-color: #e3e3e3;
    --flow-renderer-wire-color: #999;
    --flow-renderer-label-color: #333;
}
html[data-theme='dark'] {
    --flow-renderer-canvas-background: #1e1e1e;
    --flow-renderer-grid-color: #2c2c2c;
    --flow-renderer-wire-color: #888;
    --flow-renderer-wire-disabled-color: #555;
    --flow-renderer-default-node-fill: #3a3a3a;
    --flow-renderer-default-node-stroke: #777;
    --flow-renderer-group-label-color: #ddd;
}
/* The renderer's own toolbar is drawn for a light canvas */
html[data-theme='dark'] .example-flow .toolbar {
    filter: invert(1);
}
/* Its tabs keep a light background, so the site's light text would vanish */
html[data-theme='dark'] .example-flow .red-ui-tabs {
    color: #333;
}

.example-flow {
    margin: 1rem 0;
}
.example-flow-render {
    height: 320px;
    border: 1px solid var(--vp-c-border, #dfe2e5);
    border-radius: 6px;
    overflow: hidden;
}
.example-flow-json {
    position: relative;
    margin-top: 0.5rem;
}
.example-flow-json summary {
    cursor: pointer;
}
.example-flow-copy {
    position: absolute;
    top: 0;
    right: 0;
    cursor: pointer;
}
.example-flow-json pre {
    max-height: 400px;
    overflow: auto;
}
</style>
