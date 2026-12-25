import { type CheckedAction, planCalls } from './plan-call';
import {
    classify,
    type Outcome,
    type Result,
    skippedResult,
    type Unreached,
} from './result';
import type { SampleTable } from './samples';

/**
 * `file` with every other domain of `domains` named too, which is what loads an
 * integration or at least registers its actions.
 */
export function configuration(
    file: string,
    domains: readonly string[],
): string {
    const named = new Set(
        [...file.matchAll(/^(\w+):/gm)].map(([, domain]) => domain),
    );
    return (
        file +
        domains
            .filter((domain) => !named.has(domain))
            .map((domain) => `${domain}:\n`)
            .join('')
    );
}

/** The actions of each domain. */
export type Actions<T = CheckedAction | null> = Record<
    string,
    Record<string, T>
>;

interface Service extends CheckedAction {
    response?: unknown;
}

/** The part of the websocket connection used. */
export interface Sender {
    sendMessagePromise<T>(message: {
        type: string;
        [key: string]: unknown;
    }): Promise<T>;
}

// actions not called, and why
const LEFT_ALONE = new Map<string, Unreached['reason']>([
    // the rest of the run needs the instance
    ['homeassistant.restart', 'would stop Home Assistant'],
    ['homeassistant.stop', 'would stop Home Assistant'],
    // they walk or trace the whole process: gigabytes, and minutes without an
    // answer to anything
    ...[
        'dump_log_objects',
        'dump_sockets',
        'memory',
        'start',
        'start_log_object_sources',
        'start_log_objects',
    ].map(
        (service) =>
            [`profiler.${service}`, 'would exhaust the machine'] as const,
    ),
]);

const DEADLINE = 10_000;
// an action can hold the event loop for a while before anything is answered
const BUSY_DEADLINE = 120_000;
const NO_ANSWER = Symbol('no answer');

function withDeadline<T>(
    promise: Promise<T>,
    ms = DEADLINE,
): Promise<T | typeof NO_ANSWER> {
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
        promise,
        new Promise<typeof NO_ANSWER>((resolve) => {
            timer = setTimeout(resolve, ms, NO_ANSWER);
        }),
    ]).finally(() => clearTimeout(timer));
}

/**
 * What Home Assistant says to one call. Its schema refuses before the action
 * runs, so a call still running at the deadline has passed it, as long as the
 * instance is still there to have refused.
 */
async function call(
    connection: Sender,
    action: string,
    message: Parameters<Sender['sendMessagePromise']>[0],
): Promise<Outcome> {
    const error = await withDeadline(
        connection.sendMessagePromise(message).then(
            () => undefined,
            (e: unknown) => e,
        ),
    );
    if (error !== NO_ANSWER) return classify(error);

    const pong = await withDeadline(
        connection.sendMessagePromise({ type: 'ping' }),
        BUSY_DEADLINE,
    );
    if (pong === NO_ANSWER) {
        throw new Error(`Home Assistant stopped answering after ${action}`);
    }
    return {
        status: 'errored',
        message: `no answer in ${DEADLINE / 1000} s`,
    };
}

const actionsOf = <T>(services: Actions<T>): [string, string, T][] =>
    Object.keys(services)
        .sort()
        .flatMap((domain) =>
            Object.entries(services[domain]).map(
                ([service, definition]): [string, string, T] => [
                    domain,
                    service,
                    definition,
                ],
            ),
        );

/**
 * Calls every action the instance has registered and records the answers, and
 * which of those `shipped` in a `services.yaml` it did not get to.
 */
export async function runServiceLayer(
    connection: Sender,
    shipped: Actions,
    samples: SampleTable,
): Promise<{ results: Result[]; unreached: Unreached[] }> {
    const services = await connection.sendMessagePromise<Actions<Service>>({
        type: 'get_services',
    });
    const results: Result[] = [];
    const unreached: Unreached[] = actionsOf(shipped)
        .filter(([domain, service]) => !services[domain]?.[service])
        .map(([domain, service]) => ({
            action: `${domain}.${service}`,
            reason: 'not registered',
        }));

    for (const [domain, service, definition] of actionsOf(services)) {
        const action = `${domain}.${service}`;
        const leftAlone = LEFT_ALONE.get(action);
        if (leftAlone) {
            unreached.push({ action, reason: leftAlone });
            continue;
        }
        const plans = planCalls(action, definition, samples);
        // the required-only call comes first
        if (plans[0].kind === 'skipped') {
            unreached.push({ action, reason: 'required field not filled' });
        }
        for (const plan of plans) {
            const base = { layer: 'service' as const, action };
            if (plan.kind === 'skipped') {
                results.push(skippedResult('service', action, plan));
                continue;
            }
            const { field, variant, data, target } = plan;
            // the message `Websocket.callService` of the node sends
            const outcome = await call(connection, action, {
                type: 'call_service',
                domain,
                service,
                service_data: Object.keys(data).length ? data : undefined,
                target,
                return_response: !!definition.response,
            });
            // another action unloaded it, so the values met no schema
            if (
                outcome.status === 'errored' &&
                outcome.message.startsWith('not_found:')
            ) {
                unreached.push({ action, reason: 'gone when called' });
                break;
            }
            results.push({
                ...base,
                ...(field && { field }),
                ...(variant && { variant }),
                data,
                ...outcome,
            });
        }
    }
    return { results, unreached };
}
