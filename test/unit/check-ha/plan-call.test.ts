import { describe, expect, it } from 'vitest';

import { planCalls, planFields } from '../../../scripts/check-ha/plan-call';
import {
    SAMPLE_VALUES,
    withWrongSample,
} from '../../../scripts/check-ha/samples';

describe('planCalls', () => {
    it('sends the required fields only first, to a fake entity', () => {
        const [plan] = planCalls('climate', {
            target: { entity: [{ domain: ['climate'] }] },
            fields: {
                hvac_mode: {
                    required: true,
                    selector: { select: { options: ['heat', 'cool'] } },
                },
                other: { selector: { text: {} } },
            },
        });

        expect(plan).toEqual({
            kind: 'call',
            data: { hvac_mode: 'heat' },
            target: { entity_id: 'climate.ha_check_fake' },
        });
    });

    it('adds each optional field to the required ones in a call of its own', () => {
        const plans = planCalls('light', {
            target: { entity: [{ domain: ['light'] }] },
            fields: {
                mode: { required: true, selector: { text: {} } },
                level: { selector: { number: {} } },
                advanced: { fields: { flag: { selector: { boolean: {} } } } },
            },
        });

        const target = { entity_id: 'light.ha_check_fake' };
        expect(plans).toEqual([
            { kind: 'call', data: { mode: '1' }, target },
            {
                kind: 'call',
                field: 'level',
                data: { mode: '1', level: 0 },
                target,
            },
            {
                kind: 'call',
                field: 'flag',
                data: { mode: '1', flag: false },
                target,
            },
        ]);
    });

    it('still calls without an optional field it cannot fill', () => {
        const plans = planCalls('demo', {
            fields: {
                rule: { selector: { trigger: {} } },
                flag: { selector: { boolean: {} } },
            },
        });

        expect(plans).toMatchObject([
            { kind: 'call', data: {} },
            { kind: 'skipped', field: 'rule' },
            { kind: 'call', field: 'flag', data: { flag: false } },
        ]);
    });

    it('makes no call when a required field cannot be filled', () => {
        const plans = planCalls('demo', {
            fields: {
                flag: { selector: { boolean: {} } },
                rule: { required: true, selector: { trigger: {} } },
            },
        });

        expect(plans).toMatchObject([
            { kind: 'skipped', field: 'rule', reason: 'jsonata-only' },
            { kind: 'skipped', field: 'flag', reason: 'not-called' },
        ]);
    });

    it('gets past a refused default in the calls of the optional fields', () => {
        const plans = planCalls('lcn.var_abs', {
            fields: {
                variable: {
                    required: true,
                    default: 'native',
                    selector: { select: { options: ['var1', 'native'] } },
                },
                value: { selector: { number: {} } },
            },
        });

        expect(plans).toMatchObject([
            { data: { variable: 'native' } },
            { field: 'value', data: { variable: 'var1', value: 0 } },
        ]);
    });

    it('fills what the form leaves empty from the sample table', () => {
        const [plan] = planCalls('demo', {
            fields: {
                note: { required: true, selector: { text: {} } },
                level: {
                    required: true,
                    selector: { number: { min: 5, max: 9 } },
                },
                who: {
                    required: true,
                    selector: {
                        entity: {
                            multiple: true,
                            filter: { domain: 'light' },
                        },
                    },
                },
                clip: { required: true, selector: { media: {} } },
            },
        });

        expect(plan).toMatchObject({
            data: {
                note: '1',
                level: 5,
                who: ['light.ha_check_fake'],
                clip: {
                    media_content_id: 'http://example.com/ha_check.mp3',
                    media_content_type: 'music',
                },
            },
        });
    });

    it('reports a selector with no sample instead of calling', () => {
        const [plan] = planCalls(
            'demo',
            { fields: { note: { required: true, selector: { text: {} } } } },
            {},
        );

        expect(plan).toEqual({
            kind: 'skipped',
            reason: 'no-sample',
            field: 'note',
            selector: 'text',
        });
    });

    it('reports a selector with no widget instead of calling', () => {
        const [plan] = planCalls('demo', {
            fields: { rule: { required: true, selector: { trigger: {} } } },
        });

        expect(plan).toEqual({
            kind: 'skipped',
            reason: 'jsonata-only',
            field: 'rule',
            selector: 'trigger',
        });
    });

    it('can send a wrong sample, to prove the check can fail', () => {
        const [plan] = planCalls(
            'demo',
            {
                fields: {
                    level: { required: true, selector: { number: {} } },
                },
            },
            withWrongSample(SAMPLE_VALUES, 'number'),
        );

        expect(plan).toMatchObject({
            data: { level: { ha_check_wrong: true } },
        });
    });
});

describe('fields the description leaves out', () => {
    const data = (plans: ReturnType<typeof planCalls>) =>
        plans.map((plan) => (plan.kind === 'call' ? plan.data : plan));

    it('types what that field of that action takes, not the sample of its kind', () => {
        const duration = { required: true, selector: { text: {} } };

        expect(
            data(planCalls('pi_hole.disable', { fields: { duration } })),
        ).toEqual([{ duration: '00:00:15' }]);
    });

    it('still sends a wrong sample to such a field', () => {
        const [plan] = planCalls(
            'pi_hole.disable',
            {
                fields: {
                    duration: { required: true, selector: { text: {} } },
                },
            },
            withWrongSample(SAMPLE_VALUES, 'text'),
        );

        expect(plan).toMatchObject({
            data: { duration: { ha_check_wrong: true } },
        });
    });

    it('adds a field the action needs to every call', () => {
        const plans = planCalls('nuki.set_continuous_mode', {
            fields: {
                enable: { selector: { boolean: {} } },
                other: { selector: { boolean: {} } },
            },
        });

        expect(data(plans)).toEqual([
            { enable: false },
            { enable: false, other: false },
        ]);
    });

    it('adds what one optional field needs instead, in its own call', () => {
        const number = { selector: { number: {} } };
        const plans = planCalls('climate.set_temperature', {
            fields: {
                temperature: number,
                target_temp_high: number,
                target_temp_low: number,
            },
        });

        expect(data(plans)).toEqual([
            { temperature: 0 },
            { target_temp_high: 0, target_temp_low: 0 },
            { target_temp_low: 0, target_temp_high: 0 },
        ]);
    });
});

describe('media values besides the full one', () => {
    const full = {
        media_content_id: 'http://example.com/ha_check.mp3',
        media_content_type: 'music',
    };
    const idOnly = { media_content_id: 'http://example.com/ha_check.mp3' };
    const media = (config: object, required = false) => ({
        fields: {
            clip: { required, selector: { media: config } },
        },
    });
    const calls = (definition: Parameters<typeof planCalls>[1]) =>
        planCalls('demo.play', definition).map((plan) =>
            plan.kind === 'call'
                ? [plan.field, plan.variant, plan.data.clip]
                : plan,
        );

    it('also sends the id without the type, as the editor lets through', () => {
        expect(calls(media({}))).toEqual([
            [undefined, undefined, undefined],
            ['clip', undefined, full],
            ['clip', 'id-only', idOnly],
        ]);
    });

    it('does so for a required field too', () => {
        expect(calls(media({}, true))).toEqual([
            [undefined, undefined, full],
            ['clip', 'id-only', idOnly],
        ]);
    });

    it('also sends a list of two to a field that takes several', () => {
        expect(calls(media({ multiple: true }))).toEqual([
            [undefined, undefined, undefined],
            ['clip', undefined, [full]],
            ['clip', 'id-only', idOnly],
            ['clip', 'id-only-list', [idOnly]],
            ['clip', 'list', [full, full]],
        ]);
    });

    it('does so for a required field that takes several', () => {
        expect(calls(media({ multiple: true }, true))).toEqual([
            [undefined, undefined, [full]],
            ['clip', 'id-only', idOnly],
            ['clip', 'id-only-list', [idOnly]],
            ['clip', 'list', [full, full]],
        ]);
    });
});

describe('planFields', () => {
    const values = (definition: Parameters<typeof planFields>[1]) =>
        planFields('demo', definition).map((plan) =>
            plan.kind === 'field' ? plan.data : plan,
        );

    it('plans every field on its own, those inside sections too', () => {
        expect(
            values({
                fields: {
                    note: { required: true, selector: { text: {} } },
                    advanced: {
                        fields: { flag: { selector: { boolean: {} } } },
                    },
                },
            }),
        ).toEqual([{ note: '1' }, { flag: false }]);
    });

    it('sends what ticking an optional field puts in it', () => {
        expect(
            values({
                fields: {
                    level: { selector: { number: { min: -5, max: 5 } } },
                    wait: { selector: { duration: {} } },
                },
            }),
        ).toEqual([{ level: -5 }, { wait: { seconds: 0 } }]);
    });

    it('takes the sample where ticking leaves the field empty', () => {
        expect(
            values({
                fields: {
                    who: { selector: { entity: { multiple: true } } },
                    clip: { selector: { media: { accept: ['audio/*'] } } },
                },
            }),
        ).toEqual([
            { who: ['demo.ha_check_fake'] },
            {
                clip: {
                    media_content_id: 'http://example.com/ha_check.mp3',
                    media_content_type: 'music',
                },
            },
        ]);
    });

    it('reports a field it cannot fill and still plans the others', () => {
        expect(
            values({
                fields: {
                    rule: { selector: { trigger: {} } },
                    raw: {},
                    flag: { selector: { boolean: {} } },
                },
            }),
        ).toEqual([
            {
                kind: 'skipped',
                reason: 'jsonata-only',
                field: 'rule',
                selector: 'trigger',
            },
            {
                kind: 'skipped',
                reason: 'jsonata-only',
                field: 'raw',
                selector: undefined,
            },
            { flag: false },
        ]);
    });

    it('sends a wrong sample also where the form has a value of its own', () => {
        const [plan] = planFields(
            'demo',
            { fields: { flag: { selector: { boolean: {} } } } },
            withWrongSample(SAMPLE_VALUES, 'boolean'),
        );

        expect(plan).toMatchObject({
            data: { flag: { ha_check_wrong: true } },
        });
    });

    it('picks an option of a list and fills the fields of an object', () => {
        expect(
            values({
                fields: {
                    days: {
                        selector: {
                            select: {
                                multiple: true,
                                options: [{ value: 'mon', label: 'Monday' }],
                            },
                        },
                    },
                    rows: {
                        selector: {
                            object: {
                                multiple: true,
                                fields: {
                                    name: { selector: { text: {} } },
                                    count: { selector: { number: {} } },
                                },
                            },
                        },
                    },
                },
            }),
        ).toEqual([{ days: ['mon'] }, { rows: [{ name: '1', count: 1 }] }]);
    });

    it('picks a list for a list widget whose default is empty', () => {
        expect(
            values({
                fields: {
                    rooms: {
                        required: true,
                        default: '',
                        selector: { area: { multiple: true } },
                    },
                },
            }),
        ).toEqual([{ rooms: ['ha_check_fake'] }]);
    });

    it('types a list for a multiple selector inside an object', () => {
        expect(
            values({
                fields: {
                    data: {
                        selector: {
                            object: {
                                fields: {
                                    images: {
                                        selector: { text: { multiple: true } },
                                    },
                                },
                            },
                        },
                    },
                },
            }),
        ).toEqual([{ data: { images: ['1'] } }]);
    });
});
