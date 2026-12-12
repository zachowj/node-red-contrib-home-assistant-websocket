import { NodeAPI } from 'node-red';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { mock } from 'vitest-mock-extended';

import HomeAssistantError from '../../../../src/common/errors/HomeAssistantError';
import {
    getErrorData,
    setIntervalWithErrorHandling,
    setTimeoutWithErrorHandling,
} from '../../../../src/common/errors/inputErrorHandler';
import Status from '../../../../src/common/status/Status';
import { setRED } from '../../../../src/globals';

describe('getErrorData', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    it.each([
        {
            code: 'invalid_format',
            status: 'home-assistant.status.validation_error',
        },
        { code: 'unknown_error', status: 'home-assistant.status.error' },
    ])(
        'uses $status for a Home Assistant $code reply',
        function ({ code, status }) {
            const { error, statusMessage } = getErrorData({
                code,
                message: 'Rejected',
            });

            expect(error).toBeInstanceOf(HomeAssistantError);
            expect(error.message).toBe('Rejected');
            expect(statusMessage).toBe(status);
        },
    );
});

describe.each([
    { name: 'setTimeoutWithErrorHandling', start: setTimeoutWithErrorHandling },
    {
        name: 'setIntervalWithErrorHandling',
        start: setIntervalWithErrorHandling,
    },
])('$name', function ({ start }) {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    beforeEach(function () {
        vi.useFakeTimers();
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it.each([
        {
            kind: 'throws',
            callback: (error: Error) => () => {
                throw error;
            },
        },
        {
            kind: 'rejects',
            callback: (error: Error) => async () => {
                throw error;
            },
        },
    ])('handles a callback that $kind', async function ({ callback }) {
        const error = new Error('failed');
        const done = vi.fn();
        const status = mock<Status>();

        const id = start(callback(error), 100, { done, status });
        await vi.advanceTimersByTimeAsync(100);
        clearInterval(id);

        expect(done).toHaveBeenCalledExactlyOnceWith(error);
        expect(status.setFailed).toHaveBeenCalledOnce();
    });
});
