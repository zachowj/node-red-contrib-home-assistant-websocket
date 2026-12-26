import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { CHANGING_ENTITIES, measure, type RunResult } from './measure';
import { prepare, type PreparedRef } from './prepare';
import { printReport } from './report';

const USAGE = `Usage: pnpm profile:states [ref...] [options]

Measures the CPU that Node-RED spends on Home Assistant state updates with each
ref's server code. A ref is "." (the working tree), pr/<number>, or anything git
accepts. The default is "origin/main .". pr/<number> runs that pull request's
code on this machine.

  --entities <n>  entities in Home Assistant (3400); ${CHANGING_ENTITIES} of them change, in turn
  --rate <n>      state changes per second (300)
  --seconds <n>   length of each run's two measurements: CPU, then profile (2)
  --runs <n>      runs per ref, with global context off and on (3)`;

type Paths = { rootDir: string; nodeRedScript: string };

function wholeNumber(option: string, value: string): number {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1) {
        throw new Error(`--${option} must be a whole number above 0`);
    }
    return number;
}

export async function main(args: string[], { rootDir, nodeRedScript }: Paths) {
    const { values, positionals } = parseArgs({
        args,
        allowPositionals: true,
        options: {
            entities: { type: 'string', default: '3400' },
            rate: { type: 'string', default: '300' },
            seconds: { type: 'string', default: '2' },
            runs: { type: 'string', default: '3' },
            help: { type: 'boolean', short: 'h' },
        },
    });
    if (values.help) {
        console.log(USAGE);
        return;
    }
    const load = {
        entities: wholeNumber('entities', values.entities),
        rate: wholeNumber('rate', values.rate),
        seconds: wholeNumber('seconds', values.seconds),
    };
    const runs = wholeNumber('runs', values.runs);
    const refs = positionals.length ? positionals : ['origin/main', '.'];

    const outDir = path.join(rootDir, 'test-results/state-profiles');
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    // Inside node_modules, so the bundles find this checkout's dependencies
    const workDir = mkdtempSync(
        path.join(rootDir, 'node_modules/.profile-states-'),
    );
    const cleanUp = () => rmSync(workDir, { recursive: true, force: true });
    process.once('SIGINT', () => {
        cleanUp();
        process.exit(130);
    });

    try {
        const preparedRefs: PreparedRef[] = [];
        for (const [index, ref] of refs.entries()) {
            const dir = path.join(workDir, String(index));
            preparedRefs.push(await prepare(ref, rootDir, dir));
        }
        console.log(
            `${load.entities} entities, ${load.rate} changes/s, 2 x ${load.seconds}s per run, ${runs} run(s), Node ${process.version}`,
        );

        for (const globalContext of [false, true]) {
            const context = globalContext ? 'on' : 'off';
            const results = new Map<PreparedRef, RunResult[]>(
                preparedRefs.map((prepared) => [prepared, []]),
            );
            for (let run = 1; run <= runs; run++) {
                // Alternate the order, so drift doesn't favour one ref
                const order =
                    run % 2 ? preparedRefs : [...preparedRefs].reverse();
                for (const prepared of order) {
                    const position = preparedRefs.indexOf(prepared) + 1;
                    const name = `${position}-${prepared.label}-context-${context}-${run}`;
                    const file = `${name.replace(/[^\w.-]+/g, '_')}.cpuprofile`;
                    results
                        .get(prepared)!
                        .push(
                            await measure(
                                prepared,
                                globalContext,
                                load,
                                path.join(outDir, file),
                                nodeRedScript,
                            ),
                        );
                }
            }
            printReport(
                `Global context ${context}`,
                results,
                load.seconds * load.rate,
            );
        }
        console.log(
            `\nProfiles (open in Chrome DevTools or VS Code): ${path.relative(process.cwd(), outDir)}`,
        );
    } finally {
        cleanUp();
    }
}
