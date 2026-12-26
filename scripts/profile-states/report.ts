import type { RunResult } from './measure';
import type { PreparedRef } from './prepare';

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
}

function row(
    { libraryVersion }: PreparedRef,
    runs: RunResult[],
    changes: number,
) {
    const percent = (key: 'cpu' | 'busy' | 'stateUpdates' | 'gc') =>
        `${median(runs.map((run) => run[key])).toFixed(1)}%`;
    const cpus = runs.map(({ cpu }) => cpu);
    const range = [Math.min(...cpus), Math.max(...cpus)];
    const busyMs = median(runs.map((run) => run.busyMs / changes));
    return {
        library: libraryVersion,
        'process CPU': percent('cpu'),
        'CPU range': range.map((value) => value.toFixed(1)).join('-'),
        'main thread busy': percent('busy'),
        'state updates': percent('stateUpdates'),
        GC: percent('gc'),
        'busy ms per change': busyMs.toFixed(3),
    };
}

/** Prints the medians per ref; `changes` is the number in each profile. */
export function printReport(
    title: string,
    results: Map<PreparedRef, RunResult[]>,
    changes: number,
) {
    const entries = [...results];
    console.log(`\n${title}`);
    console.table(
        Object.fromEntries(
            entries.map(([prepared, runs]) => [
                prepared.label,
                row(prepared, runs, changes),
            ]),
        ),
    );
    for (const [{ label }, runs] of entries) {
        const top = runs
            .at(-1)!
            .top.map(([name, share]) => `${name} ${share.toFixed(1)}%`);
        console.log(`  ${label}, most self time: ${top.join(', ')}`);
    }
}
