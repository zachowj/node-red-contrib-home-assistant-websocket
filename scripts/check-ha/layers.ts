import type { Layer } from './result';

const LAYERS: readonly Layer[] = ['selector', 'service'];

/** `--layer`: the one named, else both. */
export function layersToRun(layer: string | undefined): readonly Layer[] {
    if (layer === undefined) return LAYERS;
    const found = LAYERS.find((l) => l === layer);
    if (!found) {
        throw new Error(`--layer takes ${LAYERS.join(' or ')}, not ${layer}`);
    }
    return [found];
}
