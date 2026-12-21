import { NodeType } from './const';
import action from './nodes/action';
import api from './nodes/api';
import binarySensor from './nodes/binary-sensor';
import configServer from './nodes/config-server';
import currentState from './nodes/current-state';
import device from './nodes/device';
import deviceConfig from './nodes/device-config';
import entity from './nodes/entity';
import entityConfig from './nodes/entity-config';
import eventsAll from './nodes/events-all';
import eventsCalendar from './nodes/events-calendar';
import eventsState from './nodes/events-state';
import fireEvent from './nodes/fire-event';
import getEntities from './nodes/get-entities';
import getHistory from './nodes/get-history';
import number from './nodes/number';
import pollState from './nodes/poll-state';
import renderTemplate from './nodes/render-template';
import select from './nodes/select';
import sensor from './nodes/sensor';
import sentence from './nodes/sentence';
import switchMigration from './nodes/switch';
import tag from './nodes/tag';
import text from './nodes/text';
import time from './nodes/time';
import timeEntity from './nodes/time-entity';
import triggerState from './nodes/trigger-state';
import updateConfig from './nodes/update-config';
import waitUntil from './nodes/wait-until';
import webhook from './nodes/webhook';
import zone from './nodes/zone';

export interface Migration {
    version: number;
    up: (node: any) => any;
}

export const migrationsByType: Partial<Record<NodeType, Migration[]>> = {
    [NodeType.API]: api,
    [NodeType.BinarySensor]: binarySensor,
    [NodeType.Action]: action,
    [NodeType.Server]: configServer,
    [NodeType.CurrentState]: currentState,
    [NodeType.Device]: device,
    [NodeType.DeviceConfig]: deviceConfig,
    [NodeType.Entity]: entity,
    [NodeType.EntityConfig]: entityConfig,
    [NodeType.EventsAll]: eventsAll,
    [NodeType.EventsCalendar]: eventsCalendar,
    [NodeType.EventsState]: eventsState,
    [NodeType.FireEvent]: fireEvent,
    [NodeType.GetEntities]: getEntities,
    [NodeType.GetHistory]: getHistory,
    [NodeType.Number]: number,
    [NodeType.PollState]: pollState,
    [NodeType.RenderTemplate]: renderTemplate,
    [NodeType.Select]: select,
    [NodeType.Sensor]: sensor,
    [NodeType.Sentence]: sentence,
    [NodeType.Switch]: switchMigration,
    [NodeType.TriggerState]: triggerState,
    [NodeType.UpdateConfig]: updateConfig,
    [NodeType.Tag]: tag,
    [NodeType.Text]: text,
    [NodeType.Time]: time,
    [NodeType.TimeEntity]: timeEntity,
    [NodeType.WaitUntil]: waitUntil,
    [NodeType.Webhook]: webhook,
    [NodeType.Zone]: zone,
};

type NodeTypeKey = keyof typeof migrationsByType;

export function migrate<T extends object>(node: T): T {
    const { type, version } = node as { type: NodeTypeKey; version?: number };
    const currentVersion = getCurrentVersion(type);
    if (version !== undefined && version >= currentVersion) {
        return node;
    }

    const currentMigration = findMigration(type, version)?.up;

    if (currentMigration) {
        const newNode = currentMigration(node) as T;

        return migrate(newNode);
    }

    return node;
}

function findMigration(
    nodeType: NodeTypeKey,
    version = -1,
): Migration | undefined {
    const migrations = getMigrationsByType(nodeType);
    const migration = migrations?.find(
        (m) => m.version === Number(version) + 1,
    );

    return migration;
}

function getMigrationsByType(nodeType: NodeTypeKey): Migration[] | undefined {
    return migrationsByType[nodeType];
}

export function getCurrentVersion(nodeType: NodeTypeKey): number {
    const migrations = getMigrationsByType(nodeType) ?? [];
    const currentVersion = migrations.reduce((acc, i) => {
        return i.version > acc ? i.version : acc;
    }, 0);

    return currentVersion;
}

export function isMigrationArray(
    migrations: unknown,
): migrations is Migration[] {
    if (!Array.isArray(migrations)) {
        throw new Error('Migrations must be an array');
    }

    return migrations.every((m) => {
        if (typeof m.version !== 'number') {
            throw new Error('Migration version must be a number');
        }
        if (typeof m.up !== 'function') {
            throw new Error('Migration up must be a function');
        }

        return true;
    });
}
