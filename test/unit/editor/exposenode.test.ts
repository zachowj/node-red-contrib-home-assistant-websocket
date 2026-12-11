import { describe, expect, it } from 'vitest';

import { NO_VERSION } from '../../../src/const';
import {
    getIntegrationAlertState,
    IntegrationAlertState,
} from '../../../src/editor/exposenode';

describe('getIntegrationAlertState', () => {
    it('reports no server when no server is selected', () => {
        expect(
            getIntegrationAlertState({
                serverId: undefined,
                currentVersion: NO_VERSION,
                minVersion: '1.1.0',
            }),
        ).toBe(IntegrationAlertState.NoServer);
    });

    it('reports not loaded when the selected server has no integration', () => {
        expect(
            getIntegrationAlertState({
                serverId: 'server1',
                currentVersion: NO_VERSION,
                minVersion: '1.1.0',
            }),
        ).toBe(IntegrationAlertState.NotLoaded);
    });

    it('reports outdated when the integration is older than required', () => {
        expect(
            getIntegrationAlertState({
                serverId: 'server1',
                currentVersion: '1.0.9',
                minVersion: '1.1.0',
            }),
        ).toBe(IntegrationAlertState.Outdated);
    });

    it('reports ok when the integration meets the required version', () => {
        expect(
            getIntegrationAlertState({
                serverId: 'server1',
                currentVersion: '4.1.3',
                minVersion: '4.1.0',
            }),
        ).toBe(IntegrationAlertState.Ok);
    });

    it('asks for an entity config when an entity node has none selected', () => {
        expect(
            getIntegrationAlertState({
                serverId: undefined,
                currentVersion: NO_VERSION,
                minVersion: '1.1.0',
                entityConfig: { selected: false },
            }),
        ).toBe(IntegrationAlertState.NoEntityConfig);
    });

    it('points at the entity config when it has no server', () => {
        expect(
            getIntegrationAlertState({
                serverId: undefined,
                currentVersion: NO_VERSION,
                minVersion: '1.1.0',
                entityConfig: { selected: true },
            }),
        ).toBe(IntegrationAlertState.EntityConfigNoServer);
    });

    it('checks the integration once the entity config has a server', () => {
        expect(
            getIntegrationAlertState({
                serverId: 'server1',
                currentVersion: NO_VERSION,
                minVersion: '1.1.0',
                entityConfig: { selected: true },
            }),
        ).toBe(IntegrationAlertState.NotLoaded);
    });
});
