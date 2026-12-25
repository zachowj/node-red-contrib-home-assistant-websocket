import { planFields } from './plan-call';
import { type Result, skippedResult } from './result';
import type { SampleTable } from './samples';
import type { Actions } from './service-layer';

/** One value for the selector of one shipped field. */
export interface Check {
    domain: string;
    service: string;
    field: string;
    value: unknown;
}

/**
 * Runs `selectors.py` with the image's Python: `services` returns every shipped
 * action as `get_services` would describe it, `validate` takes `Check`s and
 * returns each one's refusal, or `null`.
 */
export type ImagePython = (
    mode: 'services' | 'validate',
    input?: unknown,
) => Promise<unknown>;

interface Shipped {
    version: string;
    services: Actions;
}

/** Every shipped `services.yaml` of the image, and its version. */
export const shippedActions = async (python: ImagePython) =>
    (await python('services')) as Shipped;

/** Validates the value of every field of every shipped action. */
export async function runSelectorLayer(
    python: ImagePython,
    samples: SampleTable,
): Promise<{ version: string; results: Result[] }> {
    const { version, services } = await shippedActions(python);
    const checks: Check[] = [];
    const planned = Object.entries(services).flatMap(([domain, actions]) =>
        Object.entries(actions).flatMap(([service, definition]) => {
            const action = `${domain}.${service}`;
            return planFields(action, definition ?? {}, samples).map((plan) => {
                if (plan.kind === 'field') {
                    const { field, data } = plan;
                    checks.push({
                        domain,
                        service,
                        field,
                        value: data[field],
                    });
                }
                return { action, plan };
            });
        }),
    );

    const refusals = (await python('validate', checks)) as (string | null)[];
    let next = 0;
    const results = planned.map(({ action, plan }): Result => {
        if (plan.kind === 'skipped') {
            return skippedResult('selector', action, plan);
        }
        const base = { layer: 'selector' as const, action, field: plan.field };
        const refusal = refusals[next++];
        return refusal === null
            ? { ...base, data: plan.data, status: 'accepted' }
            : {
                  ...base,
                  data: plan.data,
                  status: 'rejected',
                  message: refusal,
              };
    });
    return { version, results };
}
