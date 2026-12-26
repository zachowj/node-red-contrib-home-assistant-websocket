import type { Profiler } from 'node:inspector';
import path from 'node:path';

// The library's handler for state messages, up to 9.9.0 and from 9.10.0
const UPDATE_FUNCTIONS = ['processEvent', 'applyUpdates'];

/** Shares are percentages of the profiled time. */
export type ProfileSummary = {
    busy: number;
    busyMs: number;
    gc: number;
    stateUpdates: number;
    /** The functions with the most self time. */
    top: [name: string, share: number][];
};

export function summarizeProfile({
    nodes,
    samples = [],
    timeDeltas = [],
}: Pick<Profiler.Profile, 'nodes' | 'samples' | 'timeDeltas'>): ProfileSummary {
    const frames = new Map(nodes.map(({ id, callFrame }) => [id, callFrame]));
    const parents = new Map<number, number>();
    for (const { id, children = [] } of nodes) {
        for (const child of children) parents.set(child, id);
    }
    const isInStateUpdate = (id: number) => {
        for (
            let at: number | undefined = id;
            at !== undefined;
            at = parents.get(at)
        ) {
            const { functionName, url } = frames.get(at)!;
            if (
                UPDATE_FUNCTIONS.includes(functionName) &&
                path.basename(url) === 'haws.cjs'
            ) {
                return true;
            }
        }
        return false;
    };

    const functions = new Map<string, number>();
    let total = 0;
    let stateUpdates = 0;
    samples.forEach((id, index) => {
        const { functionName, url } = frames.get(id)!;
        // Starting and stopping the profiler is not Node-RED's work
        if (url === 'node:inspector') return;
        const time = timeDeltas[index];
        const file = url && ` ${path.basename(url)}`;
        const name = `${functionName || '(anonymous)'}${file}`;
        functions.set(name, (functions.get(name) ?? 0) + time);
        total += time;
        if (isInStateUpdate(id)) stateUpdates += time;
    });
    const percent = (time: number) => (time / total) * 100;
    const busy = total - (functions.get('(idle)') ?? 0);

    return {
        busy: percent(busy),
        busyMs: busy / 1000,
        gc: percent(functions.get('(garbage collector)') ?? 0),
        stateUpdates: percent(stateUpdates),
        top: [...functions]
            .filter(([name]) => name !== '(idle)')
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([name, time]) => [name, percent(time)]),
    };
}
