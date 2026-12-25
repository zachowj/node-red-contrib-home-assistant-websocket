import { describe, expect, it } from 'vitest';

import {
    classify,
    exitCode,
    formatReport,
} from '../../../scripts/check-ha/result';

describe('classify', () => {
    it('accepts a call that succeeds', () => {
        expect(classify(undefined)).toEqual({ status: 'accepted' });
    });

    it('fails a call Home Assistant rejects with invalid_format', () => {
        expect(
            classify({ code: 'invalid_format', message: 'expected float' }),
        ).toEqual({ status: 'rejected', message: 'expected float' });
    });

    it('does not fail a call whose values passed and then errored', () => {
        expect(
            classify({
                code: 'service_validation_error',
                message: 'no entity',
            }),
        ).toEqual({
            status: 'errored',
            message: 'service_validation_error: no entity',
        });
    });

    it('throws what is not an answer from Home Assistant', () => {
        // the websocket library rejects a lost connection with a number
        expect(() => classify(3)).toThrow();
    });
});

describe('report', () => {
    const rejected = {
        layer: 'service' as const,
        action: 'light.turn_on',
        status: 'rejected' as const,
        message: 'expected float',
        data: { brightness: 'x' },
    };
    const skipped = {
        layer: 'service' as const,
        action: 'demo.thing',
        status: 'skipped' as const,
        reason: 'no-sample' as const,
        field: 'note',
        selector: 'text',
    };

    it('fails on a rejected call and names it', () => {
        expect(exitCode([rejected])).toBe(1);
        expect(formatReport([rejected])).toContain(
            'light.turn_on {"brightness":"x"}: expected float',
        );
    });

    it('lists skipped actions without failing', () => {
        const results = [
            {
                layer: 'service' as const,
                action: 'light.toggle',
                status: 'accepted' as const,
                data: {},
            },
            skipped,
        ];

        expect(exitCode(results)).toBe(0);
        expect(formatReport(results)).toContain(
            'demo.thing: no-sample for "note" (text)',
        );
    });

    it('names the field checked on its own', () => {
        const report = formatReport([
            { ...rejected, field: 'brightness' },
            { ...skipped, field: 'rule' },
        ]);

        expect(report).toContain('light.turn_on brightness {"brightness":"x"}');
        expect(report).toContain('demo.thing: no-sample for "rule" (text)');
    });

    it('sets unknown errors apart from the other errors', () => {
        const errored = (action: string, message: string) => ({
            layer: 'service' as const,
            action,
            data: {},
            status: 'errored' as const,
            message,
        });

        const report = formatReport([
            errored('a.b', 'unknown_error: boom'),
            errored('c.d', 'home_assistant_error: no entity'),
        ]);

        expect(report).toContain('Other errors, values accepted (1):\n  c.d');
        expect(report).toContain(
            'Unknown errors, counted as accepted by the schema (1):\n  a.b',
        );
    });

    it('fails on an action unexpectedly not reached, and names it', () => {
        const accepted = {
            layer: 'service' as const,
            action: 'light.toggle',
            status: 'accepted' as const,
            data: {},
        };
        const lost = [
            { action: 'light.turn_on', reason: 'not registered' as const },
        ];

        expect(exitCode([accepted], lost)).toBe(1);
        expect(formatReport([accepted], [], [], lost)).toContain(
            'Unexpectedly not reached (1):\n  light.turn_on: not registered',
        );
    });

    it('fails when no action was called', () => {
        expect(exitCode([skipped])).toBe(1);
    });
});

describe('report of exceptions', () => {
    const excepted = {
        layer: 'selector' as const,
        action: 'media_player.play_media',
        field: 'media',
        data: { media: 'x' },
        status: 'excepted' as const,
        message: 'required key',
        reason: 'the action takes it',
    };

    it('lists a known difference with its reason, without failing', () => {
        expect(exitCode([excepted])).toBe(0);
        const report = formatReport([excepted]);
        expect(report).toContain(
            'media_player.play_media media {"media":"x"}: required key\n    the action takes it',
        );
        expect(report).toContain('1 known differences');
    });

    it('lists stale exceptions', () => {
        const report = formatReport(
            [excepted],
            [
                {
                    layer: 'service',
                    action: 'climate.set_temperature',
                    message: 'at least one of',
                    reason: 'needs one',
                },
            ],
        );

        expect(report).toContain('Exceptions that no longer fail (1)');
        expect(report).toContain(
            'climate.set_temperature: "at least one of" (needs one)',
        );
    });
});

describe('unreached actions', () => {
    it('are listed by reason and counted', () => {
        const report = formatReport(
            [],
            [],
            [
                { action: 'nest.set_fan_timer', reason: 'not registered' },
                { action: 'vallox.set_profile', reason: 'not registered' },
                {
                    action: 'homeassistant.stop',
                    reason: 'would stop Home Assistant',
                },
            ],
        );

        expect(report).toContain(
            'Not reached, not registered (2):\n  nest.set_fan_timer, vallox.set_profile',
        );
        expect(report).toContain(
            'Not reached, would stop Home Assistant (1):\n  homeassistant.stop',
        );
        expect(report).toContain('3 actions not reached');
    });
});
