import jsonata from 'jsonata';
import { describe, expect, it } from 'vitest';

import { dataKeys as read } from '../../../src/nodes/action/editor/data-keys';

const dataKeys = (data: string, dataType: string) =>
    read(data, dataType, jsonata);

describe('dataKeys', () => {
    it('reads the keys of JSON data', () => {
        expect(
            dataKeys('{"brightness": 1, "effect": "{{ payload }}"}', 'json'),
        ).toEqual(['brightness', 'effect']);
    });

    it.each(['', '   ', '{"a": {{ b }}}', '[1]', '"a"', 'null', '7'])(
        'finds none in JSON data %j',
        (data) => {
            expect(dataKeys(data, 'json')).toEqual([]);
        },
    );

    it('reads the literal keys of a JSONata object literal', () => {
        expect(
            dataKeys(
                '{"brightness": payload.level, \'effect\': "a,}", /* c */ "n": {"inner": 1}}',
                'jsonata',
            ),
        ).toEqual(['brightness', 'effect', 'n']);
    });

    it.each([
        '',
        '{"a":',
        'payload',
        '$merge([{"a": 1}, payload])',
        '({"a": 1})',
        '[{"a": 1}]',
        '{"a": 1}[0]',
        '{"a": 1}{"b": 2}',
        '{"a": 1}[]',
        '{"a": 1} ~> |$|{"b": 2}|',
        '{a: 1}',
        '{`a`: 1}',
        '{"a" & "b": 1}',
        '{"a": 1, $key: 2}',
    ])('finds none in the JSONata data %j', (data) => {
        expect(dataKeys(data, 'jsonata')).toEqual([]);
    });

    it('finds none in data of another type', () => {
        expect(dataKeys('{"a": 1}', 'msg')).toEqual([]);
    });
});
