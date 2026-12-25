import { parseArgs } from 'node:util';

import CONFIGURATION from './configuration.yaml';
import {
    LATEST_IMAGE,
    PINNED_IMAGE,
    pullImage,
    runPython,
    withContainer,
} from './container';
import { applyExceptions, EXCEPTIONS } from './exceptions';
import { connect, getConfig } from './home-assistant';
import { layersToRun } from './layers';
import { exitCode, formatReport, type Result, type Unreached } from './result';
import { SAMPLE_VALUES, type SampleTable, withWrongSample } from './samples';
import {
    type ImagePython,
    runSelectorLayer,
    shippedActions,
} from './selector-layer';
import selectorsScript from './selectors.py';
import { configuration, runServiceLayer } from './service-layer';
import { compareUnreached, EXPECTED_UNREACHED } from './unreached';

const USAGE = `Usage: pnpm check:ha [--latest] [--layer selector|service]
                     [--wrong-sample <selector kind>]

  --latest        use the latest Home Assistant release, not the pinned one
  --layer         run one layer, not both
  --wrong-sample  send a wrong sample value, to see that the check fails`;

/** Runs the check and returns the exit code. */
export async function main(args: string[]): Promise<number> {
    const { values } = parseArgs({
        args,
        options: {
            latest: { type: 'boolean', default: false },
            layer: { type: 'string' },
            'wrong-sample': { type: 'string' },
            help: { type: 'boolean', default: false },
        },
    });
    if (values.help) {
        console.log(USAGE);
        return 0;
    }
    const layers = layersToRun(values.layer);
    const wrong = values['wrong-sample'];
    const samples = wrong
        ? withWrongSample(SAMPLE_VALUES, wrong)
        : SAMPLE_VALUES;
    const image = values.latest ? LATEST_IMAGE : PINNED_IMAGE;

    await pullImage(image, values.latest);
    const python: ImagePython = async (mode, input) =>
        JSON.parse(
            await runPython(
                image,
                selectorsScript,
                [mode],
                input === undefined ? '' : JSON.stringify(input),
            ),
        );
    const codes: number[] = [];
    for (const layer of layers) {
        const run =
            layer === 'selector'
                ? await selectorLayer(image, python, samples)
                : await serviceLayer(image, python, samples);
        const { results, stale } = applyExceptions(run.results, EXCEPTIONS);
        // only the service layer says what it didn't reach
        const reach =
            run.unreached &&
            compareUnreached(run.unreached, EXPECTED_UNREACHED);
        console.log(
            formatReport(
                results,
                stale,
                run.unreached,
                reach?.unexpected,
                reach?.stale,
            ),
        );
        // each on its own, so a layer that checked nothing fails
        codes.push(exitCode(results, reach?.unexpected));
    }
    return Math.max(...codes);
}

async function selectorLayer(
    image: string,
    python: ImagePython,
    samples: SampleTable,
): Promise<{ results: Result[]; unreached?: Unreached[] }> {
    console.log(`\nSelector layer: the shipped services.yaml of ${image}`);
    const { version, results } = await runSelectorLayer(python, samples);
    console.log(`Home Assistant ${version}`);
    return { results };
}

async function serviceLayer(
    image: string,
    python: ImagePython,
    samples: SampleTable,
) {
    console.log(
        `\nService layer: starting a throwaway Home Assistant from ${image}`,
    );
    const { services } = await shippedActions(python);
    return withContainer(
        image,
        configuration(CONFIGURATION, Object.keys(services)),
        async (container) => {
            const connection = await connect(container);
            try {
                const { version } = await getConfig(connection);
                console.log(`Home Assistant ${version}`);
                return await runServiceLayer(connection, services, samples);
            } finally {
                connection.close();
            }
        },
    );
}
