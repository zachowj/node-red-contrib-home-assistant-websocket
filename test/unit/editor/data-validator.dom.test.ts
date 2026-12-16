// @vitest-environment jsdom
import jQuery from 'jquery';
import jsonata from 'jsonata';
import { beforeEach, describe, expect, it } from 'vitest';

import { dataValidator } from '../../../src/editor/data-validator';

// Stands in for Node-RED's RED.utils.validateTypedProperty, as 4.0 has it: it
// allows an environment variable by itself, and returns the message whether or
// not `opt` is passed.
function validateTypedProperty(
    value: string,
    type: string,
    opt?: { label?: string },
) {
    if (/^\${[^}]+}$/.test(value)) return true;
    try {
        if (type === 'json') JSON.parse(value);
        if (type === 'jsonata') jsonata(value);
    } catch (e) {
        const error = `invalid ${type}: ${(e as Error).message}`;
        return opt?.label ? `${opt.label}: ${error}` : error;
    }
    return true;
}

function validate(value: string, dataType: string, opt?: { label?: string }) {
    return dataValidator().call({ dataType }, value, opt);
}

describe('data field validator', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        Object.assign(globalThis, {
            $: jQuery,
            RED: { utils: { validateTypedProperty } },
        });
    });

    it('rejects JSON that does not parse', () => {
        expect(validate('{"a": }', 'json')).toBe(false);
    });

    it('accepts JSON that parses', () => {
        expect(validate('{"a": 1}', 'json')).toBe(true);
    });

    it.each([
        '{"brightness_pct": {{payload}}}',
        '{"brightness_pct": <% payload %>}',
    ])('accepts JSON with Mustache tags without parsing it: %s', (value) => {
        expect(validate(value, 'json')).toBe(true);
    });

    it.each(['json', 'jsonata'])('accepts a blank %s value', (type) => {
        expect(validate('', type)).toBe(true);
    });

    it('accepts a JSONata expression that compiles', () => {
        expect(validate('{"a": payload}', 'jsonata')).toBe(true);
    });

    it('rejects a JSONata expression that does not compile', () => {
        expect(validate('{"a": ', 'jsonata')).toBe(false);
    });

    it.each(['json', 'jsonata'])(
        'accepts a value that is only an environment variable as %s',
        (type) => {
            // eslint-disable-next-line no-template-curly-in-string
            expect(validate('${ENV}', type)).toBe(true);
        },
    );

    it('returns the error when opt is passed', () => {
        expect(validate('{"a": }', 'json', {})).toMatch(/^invalid json: /);
    });

    it('prefixes the error with opt.label', () => {
        expect(validate('{"a": ', 'jsonata', { label: 'Data' })).toMatch(
            /^Data: invalid jsonata: /,
        );
    });

    it('reads the type from the open dialog before the node', () => {
        document.body.innerHTML =
            '<input id="node-input-dataType" value="json" />';

        expect(validate('payload', 'jsonata')).toBe(false);
    });
});
