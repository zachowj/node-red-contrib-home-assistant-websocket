import fs from 'fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { connections, axiosGet } = vi.hoisted(() => ({
    connections: new Map<string, any>(),
    axiosGet: vi.fn(),
}));

vi.mock('axios', () => ({ default: { get: axiosGet } }));
vi.mock('../../../src/homeAssistant', () => ({
    homeAssistantConnections: connections,
}));
vi.mock('fs/promises');
vi.mock('../../../src/globals', () => ({
    RED: { version: () => '4.1.0' },
}));

function server(overrides: Record<string, unknown> = {}) {
    return {
        version: '2025.1.0',
        integrationVersion: '5.0.0',
        isConnected: true,
        isHomeAssistantRunning: true,
        ...overrides,
    };
}

describe('diagnostics getEnvironmentData', function () {
    let getEnvironmentData: () => Promise<string>;

    beforeEach(async function () {
        vi.resetModules();
        connections.clear();
        axiosGet.mockReset();
        vi.mocked(fs.stat).mockRejectedValue(new Error('ENOENT'));
        vi.mocked(fs.readFile).mockRejectedValue(new Error('ENOENT'));
        delete process.env.SUPERVISOR_TOKEN;
        ({ getEnvironmentData } =
            await import('../../../src/helpers/diagnostics'));
    });

    afterEach(function () {
        delete process.env.SUPERVISOR_TOKEN;
    });

    describe('Home Assistant servers', function () {
        it('reports no configured server', async function () {
            expect(await getEnvironmentData()).toContain(
                'No Home Assistant server configured\n',
            );
        });

        it('reports a single server', async function () {
            connections.set('s1', server());
            const content = await getEnvironmentData();
            expect(content).toContain('Home Assistant version: 2025.1.0\n');
            expect(content).toContain('Companion version: 5.0.0\n');
            expect(content).not.toContain('Home Assistant instances');
        });

        it('lists every server when there are several', async function () {
            connections.set('s1', server());
            connections.set('s2', server({ version: '2024.12.0' }));
            const content = await getEnvironmentData();
            expect(content).toContain('Home Assistant instances: 2\n');
            expect(content).toContain('Server: s1\n');
            expect(content).toContain('Server: s2\n');
            expect(content).toContain('Home Assistant version: 2024.12.0\n');
        });

        it('reports unknown versions for a disconnected server', async function () {
            connections.set(
                's1',
                server({ isConnected: false, isHomeAssistantRunning: false }),
            );
            const content = await getEnvironmentData();
            expect(content).toContain('Home Assistant version: unknown\n');
            expect(content).toContain('Companion version: unknown\n');
        });

        it('reports unknown companion version when Home Assistant is not running', async function () {
            connections.set('s1', server({ isHomeAssistantRunning: false }));
            const content = await getEnvironmentData();
            expect(content).toContain('Home Assistant version: 2025.1.0\n');
            expect(content).toContain('Companion version: unknown\n');
        });
    });

    describe('Docker detection', function () {
        it('is not docker when neither check matches', async function () {
            vi.mocked(fs.readFile).mockResolvedValue('0::/user.slice');
            expect(await getEnvironmentData()).toContain('Docker: no\n');
        });

        it('detects /.dockerenv', async function () {
            vi.mocked(fs.stat).mockResolvedValue({} as any);
            expect(await getEnvironmentData()).toContain('Docker: yes\n');
            expect(fs.stat).toHaveBeenCalledWith('/.dockerenv');
        });

        it('detects docker in /proc/self/cgroup', async function () {
            vi.mocked(fs.readFile).mockResolvedValue('12:cpu:/docker/abc');
            expect(await getEnvironmentData()).toContain('Docker: yes\n');
            expect(fs.readFile).toHaveBeenCalledWith(
                '/proc/self/cgroup',
                'utf8',
            );
        });

        it('caches the result', async function () {
            vi.mocked(fs.stat).mockResolvedValue({} as any);
            await getEnvironmentData();
            vi.mocked(fs.stat).mockClear();
            await getEnvironmentData();
            expect(fs.stat).not.toHaveBeenCalled();
        });
    });

    describe('add-on version', function () {
        it('is "no" without a supervisor token', async function () {
            expect(await getEnvironmentData()).toContain('Add-on: no\n');
            expect(axiosGet).not.toHaveBeenCalled();
        });

        it('fetches the version from the Supervisor, then caches it', async function () {
            process.env.SUPERVISOR_TOKEN = 'tok';
            axiosGet.mockResolvedValue({
                data: { result: 'ok', data: { version: '1.2.3' } },
            });
            expect(await getEnvironmentData()).toContain('Add-on: 1.2.3\n');
            expect(axiosGet).toHaveBeenCalledWith(
                'http://supervisor/addons/self/info',
                { headers: { Authorization: 'Bearer tok' } },
            );

            axiosGet.mockClear();
            expect(await getEnvironmentData()).toContain('Add-on: 1.2.3\n');
            expect(axiosGet).not.toHaveBeenCalled();
        });

        it('reports an error when the request fails', async function () {
            process.env.SUPERVISOR_TOKEN = 'tok';
            axiosGet.mockRejectedValue(new Error('boom'));
            expect(await getEnvironmentData()).toContain(
                'Add-on: error fetching version\n',
            );
        });
    });
});
