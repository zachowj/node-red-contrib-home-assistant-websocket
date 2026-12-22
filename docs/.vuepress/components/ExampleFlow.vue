<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { withBase } from 'vuepress/client';

import type { NodeDefinition } from '../../../scripts/docs-node-definitions';

// One fetch per page load, shared by every example render on the page
let definitionsRequest: Promise<Record<string, NodeDefinition>> | undefined;
function loadDefinitions() {
    definitionsRequest ??= fetch(
        withBase('/flow-renderer/node-definitions.json'),
    )
        .then((response) => {
            if (!response.ok) {
                throw new Error(
                    `Could not load node-definitions.json: ${response.status}`,
                );
            }
            return response.json() as Promise<Record<string, NodeDefinition>>;
        })
        .catch((error) => {
            definitionsRequest = undefined; // let the next render retry
            throw error;
        });
    return definitionsRequest;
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

/**
 * Scale the visible flow down so all of its nodes are in view.
 *
 * This depends on renderer internals of the pinned `@flowfuse/flow-renderer`
 * fork commit: the `g.outerContainer` group, its `g.flow-layer-0` layer and the
 * `_scale_current` attribute. Re-check them when the fork is bumped.
 */
function fitToContainer(element: HTMLElement) {
    const chart = element.querySelector<HTMLElement>('.red-ui-workspace-chart');
    const svg = chart?.querySelector('svg');
    const group = svg?.querySelector<SVGGElement>('g.outerContainer');
    if (!chart || !svg || !group) return;
    const current = parseFloat(group.getAttribute('_scale_current') || '1');
    // Measure the flow's layer, not the grid behind it
    const layer = group.querySelector<SVGGElement>('g.flow-layer-0');
    if (!layer) return;
    const box = layer.getBBox();
    const padding = 20;
    const scale = Math.min(
        1,
        (chart.clientWidth - padding) / (box.x + box.width),
        (chart.clientHeight - padding) / (box.y + box.height),
    );
    // The renderer sizes the svg as workspace size * scale
    const width = parseFloat(svg.style.width) / current;
    const height = parseFloat(svg.style.height) / current;
    group.setAttribute('transform', `scale(${scale})`);
    group.setAttribute('_scale_current', String(scale));
    svg.style.width = `${width * scale}px`;
    svg.style.height = `${height * scale}px`;
    chart.scrollLeft = 0;
    chart.scrollTop = 0;
}

onMounted(async () => {
    const load = examples[`../../../examples/${props.path}`];
    if (!load) throw new Error(`Unknown example flow: ${props.path}`);
    const json = await load();

    const [{ default: FlowRenderer }, definitions] = await Promise.all([
        import('@flowfuse/flow-renderer'),
        loadDefinitions(),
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
    let parsed: unknown;
    try {
        parsed = JSON.parse(json);
    } catch (error) {
        throw new Error(
            `Invalid JSON in example flow examples/${props.path}: ${(error as Error).message}`,
        );
    }
    const element = container.value;
    new FlowRenderer().renderFlows(Array.isArray(parsed) ? parsed : [parsed], {
        container: element,
        nodeDefinitions,
        gridLines: true,
        zoom: true,
        autoZoom: true,
    });
    // The renderer only fits the first tab to the container; fit a tab
    // opened later the same way (a click on a tab runs its own handler first)
    element?.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('.red-ui-tab')) {
            requestAnimationFrame(() => fitToContainer(element));
        }
    });
});
</script>

<template>
    <ClientOnly>
        <div class="example-flow">
            <div ref="container" class="flow-renderer example-flow-render" />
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
/* A subflow tab's label is wider than the renderer's default tab width */
.example-flow .red-ui-tab {
    min-width: 240px;
    max-width: 300px;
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
</style>
