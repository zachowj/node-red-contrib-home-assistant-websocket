import { isError as isJoiError } from 'joi';

import { RED } from '../../globals';
import { NodeDone } from '../../types/nodes';
import Status from '../status/Status';
import BaseError from './BaseError';
import HomeAssistantError, {
    isHomeAssistantApiError,
} from './HomeAssistantError';
interface Dependencies {
    done?: NodeDone;
    status?: Status;
}

export function getErrorData(e: unknown) {
    let statusMessage = RED._('home-assistant.status.error');
    if (isJoiError(e)) {
        statusMessage = RED._('home-assistant.status.validation_error');
        e.message = RED._(e.message);
    } else if (isHomeAssistantApiError(e)) {
        const haError = new HomeAssistantError(e);
        statusMessage = haError.statusMessage;
        e = haError;
    } else if (e instanceof BaseError) {
        statusMessage = e.statusMessage;
    } else if (e instanceof Error) {
        statusMessage = e.name || statusMessage;
    } else if (typeof e === 'string') {
        e = new Error(e);
    } else {
        e = new Error(
            RED._('home-assistant.error.unrecognized_error', {
                error: JSON.stringify(e),
            }),
        );
    }

    return { error: e as Error, statusMessage };
}

export function inputErrorHandler(e: unknown, deps?: Dependencies) {
    const { error, statusMessage } = getErrorData(e);

    deps?.status?.setFailed(statusMessage);
    deps?.done?.(error);
}

type TimerCallback = () => void | Promise<void>;

// Runs a timer callback and sends any error, thrown or rejected, to the
// input error handler
function runWithErrorHandling(callback: TimerCallback, deps?: Dependencies) {
    try {
        const result = callback();
        if (result instanceof Promise) {
            result.catch((e) => inputErrorHandler(e, deps));
        }
    } catch (e) {
        inputErrorHandler(e, deps);
    }
}

export function setTimeoutWithErrorHandling(
    callback: TimerCallback,
    timeout: number,
    deps?: Dependencies,
): NodeJS.Timeout {
    return setTimeout(() => runWithErrorHandling(callback, deps), timeout);
}

export function setIntervalWithErrorHandling(
    callback: TimerCallback,
    interval: number,
    deps?: Dependencies,
): NodeJS.Timeout {
    return setInterval(() => runWithErrorHandling(callback, deps), interval);
}
