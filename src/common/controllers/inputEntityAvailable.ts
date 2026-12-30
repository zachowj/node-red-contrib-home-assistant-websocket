import InputEntityIntegration from '../integration/InputEntityIntegration';
import Status from '../status/Status';

/**
 * For a message without a value: send Available on its own, or nothing when
 * it didn't resolve either.
 */
export async function sendAvailableOnly(
    integration: Pick<InputEntityIntegration, 'updateAvailable'> | undefined,
    status: Status,
    available: boolean | undefined,
): Promise<void> {
    if (available === undefined) {
        status.set({ fill: 'grey', shape: 'dot', text: '' });
        return;
    }

    await integration?.updateAvailable(available);
    if (available) {
        status.setSuccess();
    } else {
        status.setUnavailable();
    }
}
