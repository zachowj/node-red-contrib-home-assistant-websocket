import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import { getExposedSettings } from '../../../src/helpers/exposed-settings';

describe('getExposedSettings', function () {
    it('should expose nothing for a node type', function () {
        expect(getExposedSettings(NodeType.Sensor)).toEqual({});
    });

    it('should expose the credentials of a server node', function () {
        expect(getExposedSettings(NodeType.Server)).toEqual({
            credentials: {
                host: { type: 'text' },
                access_token: { type: 'text' },
            },
        });
    });
});
