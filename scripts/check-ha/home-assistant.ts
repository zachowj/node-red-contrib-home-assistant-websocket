import { setTimeout as sleep } from 'node:timers/promises';

import {
    type Connection,
    createConnection,
    createLongLivedTokenAuth,
} from 'home-assistant-js-websocket';

import type { Container } from './container';

const START_TIMEOUT = 180_000;

async function waitFor<T>(
    what: string,
    attempt: () => Promise<T | undefined>,
): Promise<T> {
    const deadline = Date.now() + START_TIMEOUT;
    while (Date.now() < deadline) {
        const result = await attempt();
        if (result !== undefined) return result;
        await sleep(1000);
    }
    throw new Error(`Timed out waiting for ${what}`);
}

async function request(url: string, init?: RequestInit) {
    const response = await fetch(url, init);
    if (!response.ok) {
        throw new Error(`${url}: ${response.status} ${await response.text()}`);
    }
    return response.json();
}

/**
 * Creates the first user of a fresh Home Assistant and returns an access
 * token. An instance that already has a user refuses this.
 */
async function onboard(url: string): Promise<string> {
    const clientId = `${url}/`;
    const { auth_code: code } = await request(`${url}/api/onboarding/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            client_id: clientId,
            name: 'check',
            username: 'check',
            password: 'check',
            language: 'en',
        }),
    });
    const { access_token: token } = await request(`${url}/auth/token`, {
        method: 'POST',
        body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: clientId,
            code,
        }),
    });
    return token;
}

export interface Config {
    version: string;
    state: string;
    /** Loaded integrations; `demo.light` is the light platform of `demo`. */
    components: string[];
}

export const getConfig = (connection: Connection) =>
    connection.sendMessagePromise<Config>({ type: 'get_config' });

/** Onboards a fresh container and connects once it has finished starting. */
export async function connect(container: Container): Promise<Connection> {
    const { url } = container;
    await waitFor('Home Assistant to answer', async () => {
        const ready = await fetch(`${url}/api/onboarding`).then(
            (r) => r.ok,
            () => false,
        );
        if (ready) return true;
        if (!(await container.isRunning())) {
            throw new Error(
                `Home Assistant stopped:\n${await container.logs()}`,
            );
        }
    });
    const token = await onboard(url);
    const connection = await createConnection({
        auth: createLongLivedTokenAuth(url, token),
    });
    // platforms load one by one, so wait until the list stops growing
    let loaded = 0;
    await waitFor('Home Assistant to start', async () => {
        const { state, components } = await getConfig(connection);
        const settled = components.length === loaded;
        loaded = components.length;
        if (state === 'RUNNING' && settled) return true;
    });
    return connection;
}
