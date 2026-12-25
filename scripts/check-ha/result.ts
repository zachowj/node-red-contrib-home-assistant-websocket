import type { Exception } from './exceptions';
import type { Skipped, Variant } from './plan-call';

export type Outcome =
    | { status: 'accepted' }
    | { status: 'rejected' | 'errored'; message: string };

export type Layer = 'selector' | 'service';

export type Result = {
    layer: Layer;
    action: string;
    /** The one field checked, when the layer checks fields one by one. */
    field?: string;
    /** Set when the call sent another value for the field than its main one. */
    variant?: Variant;
} & (
    | (Outcome & { data: Record<string, unknown> })
    | {
          /** A rejection listed in exceptions.ts. */
          status: 'excepted';
          message: string;
          reason: string;
          data: Record<string, unknown>;
      }
    | {
          status: 'skipped';
          /**
           * `behind-known-refusal`: the call was refused by a listed difference
           * that hides what Home Assistant says about the field.
           */
          reason: Skipped['reason'] | 'behind-known-refusal';
          field: string;
          /** The selector kind. */
          selector?: string;
      }
);

export const skippedResult = (
    layer: Layer,
    action: string,
    { reason, field, selector }: Skipped,
): Result => ({
    layer,
    action,
    status: 'skipped',
    reason,
    field,
    selector,
});

/** An action the service layer did not call. */
export interface Unreached {
    action: string;
    reason:
        | 'not registered'
        | 'would stop Home Assistant'
        | 'would exhaust the machine'
        | 'gone when called'
        | 'required field not filled';
}

/**
 * What Home Assistant's answer to a call says about the values sent:
 * `invalid_format` is its schema refusing them. Any other error comes after the
 * schema, from the action itself, for example because the entity is fake.
 */
export function classify(error: unknown): Outcome {
    if (error === undefined) return { status: 'accepted' };
    const { code, message } = Object(error) as {
        code?: unknown;
        message?: unknown;
    };
    if (typeof code !== 'string') {
        throw new Error(`Home Assistant did not answer: ${String(error)}`);
    }
    return code === 'invalid_format'
        ? { status: 'rejected', message: String(message) }
        : { status: 'errored', message: `${code}: ${String(message)}` };
}

/**
 * Fails on a rejected value, on an action the run should have reached, and on a
 * run that checked nothing.
 */
export function exitCode(
    results: readonly Result[],
    unexpected: readonly Unreached[] = [],
): number {
    const called = results.filter((r) => r.status !== 'skipped');
    return !called.length ||
        unexpected.length ||
        called.some((r) => r.status === 'rejected')
        ? 1
        : 0;
}

export function formatReport(
    results: readonly Result[],
    stale: readonly Exception[] = [],
    unreached: readonly Unreached[] = [],
    unexpected: readonly Unreached[] = [],
    reached: readonly string[] = [],
): string {
    const lines: string[] = [];
    const section = (
        title: string,
        status: Result['status'],
        where: (r: Result) => boolean = () => true,
    ) => {
        const found = results.filter((r) => r.status === status && where(r));
        if (!found.length) return;
        lines.push('', `${title} (${found.length}):`);
        for (const r of found) {
            lines.push(
                r.status === 'skipped'
                    ? `  ${r.action}: ${r.reason} for "${r.field}"${r.reason === 'behind-known-refusal' ? '' : ` (${r.selector ?? 'no selector'})`}`
                    : `  ${r.action}${r.field ? ` ${r.field}` : ''}${r.variant ? ` (${r.variant})` : ''} ${JSON.stringify(r.data)}${r.status === 'accepted' ? '' : `: ${r.message}`}`,
            );
            if (r.status === 'excepted') lines.push(`    ${r.reason}`);
        }
    };
    section('Rejected', 'rejected');
    // a crash in Home Assistant can come from a value, so it is worth a look
    const unknown = (r: Result) =>
        r.status === 'errored' && r.message.startsWith('unknown_error:');
    section('Other errors, values accepted', 'errored', (r) => !unknown(r));
    section(
        'Unknown errors, counted as accepted by the schema',
        'errored',
        unknown,
    );
    section('Known differences', 'excepted');
    section('Not checked', 'skipped');
    for (const reason of new Set(unreached.map((u) => u.reason))) {
        const actions = unreached
            .filter((u) => u.reason === reason)
            .map((u) => u.action);
        lines.push(
            '',
            `Not reached, ${reason} (${actions.length}):`,
            `  ${actions.join(', ')}`,
        );
    }
    if (unexpected.length) {
        lines.push('', `Unexpectedly not reached (${unexpected.length}):`);
        for (const u of unexpected) lines.push(`  ${u.action}: ${u.reason}`);
    }
    if (reached.length) {
        lines.push(
            '',
            `Listed in unreached.ts, no longer so (${reached.length}):`,
            `  ${reached.join(', ')}`,
        );
    }
    if (stale.length) {
        lines.push('', `Exceptions that no longer fail (${stale.length}):`);
        for (const e of stale) {
            lines.push(
                `  ${e.action}${e.field ? ` ${e.field}` : ''}: "${e.message}" (${e.reason})`,
            );
        }
    }

    const count = (status: Result['status']) =>
        results.filter((r) => r.status === status).length;
    lines.push(
        '',
        `${count('accepted')} accepted, ${count('rejected')} rejected, ${count('errored')} other errors, ${count('excepted')} known differences, ${count('skipped')} not checked`,
    );
    if (unreached.length) {
        lines.push(`${unreached.length} actions not reached`);
    }
    return lines.join('\n');
}
