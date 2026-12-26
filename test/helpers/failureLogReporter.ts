import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { Reporter, SerializedError } from 'vitest/node';

// Not under test-results/, which Playwright empties before a run
export const FAILURE_LOG = 'test-logs/vitest-failures.log';

/**
 * Appends each failure to a file, so the name of a flaky test is still there
 * after the terminal output is cut off and a rerun passes.
 */
export default function failureLogReporter(file = FAILURE_LOG): Reporter {
    return {
        onTestRunEnd(testModules, unhandledErrors) {
            const failures: string[] = [];
            const add = (name: string, errors: readonly SerializedError[]) => {
                for (const error of errors) {
                    const [message] = (error.message ?? '').split('\n');
                    failures.push(`${name}: ${message}`);
                }
            };

            for (const module of testModules) {
                const path = module.relativeModuleId;
                // Errors of the file itself and of its hooks have no test
                add(path, module.errors());
                for (const suite of module.children.allSuites()) {
                    add(`${path} > ${suite.fullName}`, suite.errors());
                }
                for (const test of module.children.allTests('failed')) {
                    add(
                        `${path} > ${test.fullName}`,
                        test.result().errors ?? [],
                    );
                }
            }
            add('unhandled error', unhandledErrors);

            if (!failures.length) return;
            const path = resolve(file);
            mkdirSync(dirname(path), { recursive: true });
            appendFileSync(
                path,
                [new Date().toISOString(), ...failures, '', ''].join('\n'),
            );
        },
    };
}
