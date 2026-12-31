import { Bonjour } from 'bonjour-service';
import debug from 'debug';
import { NextFunction, Request, Response } from 'express';

import issueService from './common/services/IssueService';
import { IssueType } from './common/services/IssueService/const';
import storageService from './common/services/StorageService';
import { NO_VERSION, NodeType } from './const';
import { RED } from './globals';
import { getEnvironmentData } from './helpers/diagnostics';
import { getNode, getServerConfigNode } from './helpers/node';
import { Credentials, getHomeAssistant } from './homeAssistant';
import { toHaLanguage } from './homeAssistant/FrontendResources';
import HomeAssistant from './homeAssistant/HomeAssistant';
import { EntityConfigNode } from './nodes/entity-config';
import { HassTag } from './types/home-assistant';
import { ServerNode } from './types/nodes';

interface CustomRequest extends Request {
    homeAssistant?: HomeAssistant;
}

function disableCache(req: Request, res: Response, next: NextFunction): void {
    const node = RED.nodes.getNode(req.params.id) as ServerNode<Credentials>;

    if (node?.config?.cacheJson === false) {
        res.setHeader('Surrogate-Control', 'no-store');
        res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, proxy-revalidate',
        );
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }

    next();
}

function checkHomeAssistant(
    req: CustomRequest,
    res: Response,
    next: NextFunction,
): void {
    try {
        const node = getServerConfigNode(req.params.serverId);
        req.homeAssistant = getHomeAssistant(node);
    } catch (err) {
        const errorMessage = RED._('config-server.error.no_server_selected');
        res.status(503).send({ error: errorMessage });
        return;
    }

    next();
}

async function getDeviceActions(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    let message: string | undefined;
    let success = true;
    const deviceId = req.query.deviceId?.toString();
    const actions = await req?.homeAssistant?.websocket
        .getDeviceActions(deviceId)
        .catch((e) => {
            debug('home-assistant:routes')(
                `Error getting device actions. ${JSON.stringify(e)}`,
            );
            success = false;
            message = e.message;
            return [];
        });

    res.json({ success, data: actions ?? [], message });
}

async function getDeviceActionCapabilities(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    let success = true;
    let message: string | undefined;
    const queryEvent = req.query.event;
    let event: Record<string, unknown>;
    try {
        event = JSON.parse(queryEvent as string);
    } catch (e) {
        success = false;
        message = RED._('home-assistant.route_error.invalid_event');
        res.json({ success, data: [], message });
        return;
    }

    const capabilities = await req?.homeAssistant?.websocket
        .getDeviceActionCapabilities(event)
        .catch((e) => {
            success = false;
            message = e.message;
            return [];
        });

    res.json({ success, data: capabilities ?? [], message });
}

async function getDeviceTriggers(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    let success = true;
    let message: string | undefined;
    const deviceId = req.query.deviceId?.toString();
    const triggers = await req?.homeAssistant?.websocket
        .getDeviceTriggers(deviceId)
        .catch((e) => {
            success = false;
            message = e.message;
            return [];
        });

    res.json({ success, data: triggers ?? [], message });
}

async function getDeviceTriggerCapabilities(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    let success = true;
    let message: string | undefined;
    const queryEvent = req.query.event;
    let event: Record<string, unknown>;
    try {
        event = JSON.parse(queryEvent as string);
    } catch (e) {
        success = false;
        message = RED._('home-assistant.route_error.invalid_event');
        res.json({ success, data: [], message });
        return;
    }

    const capabilities = await req?.homeAssistant?.websocket
        .getDeviceTriggerCapabilities(event)
        .catch((e) => {
            success = false;
            message = e.message;
            return [];
        });

    res.json({ success, data: capabilities ?? [], message });
}

function getEntities(req: CustomRequest, res: Response): void {
    const states = req?.homeAssistant?.getEntities();
    res.json(states ?? []);
}

function getStates(req: CustomRequest, res: Response): void {
    const entityId = req.query.entityId?.toString();
    if (entityId === undefined) {
        res.json(req?.homeAssistant?.websocket.getStates());
        return;
    }

    const entity = req?.homeAssistant?.websocket.getState(entityId);
    res.json(entity ?? []);
}

function getServices(req: CustomRequest, res: Response): void {
    const services = req?.homeAssistant?.websocket.getServices();
    res.json(services ?? []);
}

async function getTags(req: CustomRequest, res: Response): Promise<void> {
    const homeAssistant = req?.homeAssistant;
    const tags = req.query.update
        ? await homeAssistant?.websocket.updateTagList()
        : homeAssistant?.getTags();

    const mappedTags = tags?.map((t: HassTag) => {
        const tagName = homeAssistant?.websocket.getEntity(t.id)?.name;

        return {
            id: t.id,
            name: tagName ?? t.name,
        };
    });

    res.json(mappedTags ?? []);
}

// Comma-separated integration filter, e.g. ?integration=light,switch
function getIntegrations(req: Request): string[] {
    return (req.query.integration?.toString() ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);
}

// Data the editor can do without: `{}` when there is no Home Assistant, the
// load gives nothing or it fails
async function sendOptional(
    req: CustomRequest,
    res: Response,
    load: (homeAssistant: HomeAssistant) => Promise<object | undefined>,
): Promise<void> {
    let data: object | undefined;
    try {
        data = req.homeAssistant && (await load(req.homeAssistant));
    } catch (err) {
        debug('home-assistant:routes')(`Error loading ${req.path}: ${err}`);
    }
    res.json(data ?? {});
}

async function sendFrontendResource(
    req: CustomRequest,
    res: Response,
    load: (homeAssistant: HomeAssistant, category: string) => Promise<object>,
): Promise<void> {
    const category = req.query.cat?.toString();
    await sendOptional(req, res, async (homeAssistant) =>
        category ? load(homeAssistant, category) : undefined,
    );
}

async function getTranslations(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    await sendFrontendResource(req, res, (homeAssistant, category) =>
        homeAssistant.frontendResources.getTranslations(
            category,
            toHaLanguage(req.query.lang?.toString()),
            getIntegrations(req),
        ),
    );
}

async function getIcons(req: CustomRequest, res: Response): Promise<void> {
    await sendFrontendResource(req, res, (homeAssistant, category) =>
        homeAssistant.frontendResources.getIcons(
            category,
            getIntegrations(req),
        ),
    );
}

// One integration's documentation link: `{ url }`, or `{}` when there is
// none, Home Assistant isn't connected or the command fails
async function getManifest(req: CustomRequest, res: Response): Promise<void> {
    const [integration] = getIntegrations(req);
    await sendOptional(req, res, async ({ frontendResources }) => {
        const url =
            integration &&
            (await frontendResources.getDocumentation(integration));
        return url ? { url } : undefined;
    });
}

// What the action form suggests for a field: `{ choices }`, or `{}` when Home
// Assistant isn't connected or the command fails
function choicesRoute(
    load: (resources: HomeAssistant['frontendResources']) => Promise<object[]>,
) {
    return (req: CustomRequest, res: Response): Promise<void> =>
        sendOptional(req, res, async ({ websocket, frontendResources }) =>
            websocket.isConnected
                ? { choices: await load(frontendResources) }
                : undefined,
        );
}

// Comma-separated mdi: names, e.g. ?names=mdi:sofa,mdi:lamp
async function getMdiPaths(req: CustomRequest, res: Response): Promise<void> {
    const names = (req.query.names?.toString() ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);
    if (!req.homeAssistant) {
        res.json({});
        return;
    }
    res.json(await req.homeAssistant.frontendResources.getMdiPaths(names));
}

function getIntegrationVersion(req: CustomRequest, res: Response): void {
    res.json({
        version: req?.homeAssistant?.integrationVersion ?? NO_VERSION,
    });
}

async function postDismissNotice(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    const { node, notice } = req.body;
    try {
        await issueService.dismissNotice(node, notice);
        res.json({});
    } catch (error) {
        RED.log.error(error as Error);
        res.status(500).json({
            error: RED._('home-assistant.route_error.dismiss_notice'),
        });
    }
}

async function postHandleHiddenIssue(
    req: CustomRequest,
    res: Response,
): Promise<void> {
    const { node, type, hidden } = req.body;
    if (
        typeof node !== 'string' ||
        !node ||
        !Object.values(IssueType).includes(type) ||
        typeof hidden !== 'boolean'
    ) {
        res.status(400).json({
            error: RED._('home-assistant.route_error.invalid_hidden_issue'),
        });
        return;
    }
    try {
        await issueService.setIssueHidden(node, type, hidden);
        res.json({});
    } catch (error) {
        RED.log.error(error as Error);
        res.status(500).json({
            error: RED._('home-assistant.route_error.save_hidden_issue'),
        });
    }
}

// Settings changed by update-config nodes: an empty result when there are none
// or the entity config isn't deployed
function getRuntimeConfig(req: Request, res: Response): void {
    const node = getNode<EntityConfigNode>(req.params.nodeId);
    res.json(
        node?.type === NodeType.EntityConfig
            ? node.integration.getRuntimeHaConfig()
            : {},
    );
}

function findServers(req: CustomRequest, res: Response): void {
    const instances: {
        label: string;
        value: string;
    }[] = [];
    const bonjourInstance: Bonjour = new Bonjour();
    const browser = bonjourInstance.find(
        { type: 'home-assistant' },
        (service) => {
            instances.push({
                label: service.name
                    ? `${service.name} (${service.txt.base_url})`
                    : service.txt.base_url,
                value: service.txt.base_url,
            });
        },
    );

    // Add a bit of delay for all services to be discovered
    setTimeout(() => {
        res.json(instances);
        browser.stop();
    }, 3000);
}

export function createRoutes(): void {
    const endpoints = {
        deviceActions: getDeviceActions,
        deviceActionCapabilities: getDeviceActionCapabilities,
        deviceTriggers: getDeviceTriggers,
        deviceTriggerCapabilities: getDeviceTriggerCapabilities,
        apps: choicesRoute((resources) => resources.getApps()),
        configEntries: choicesRoute((resources) =>
            resources.getConfigEntries(),
        ),
        conversationAgents: choicesRoute((resources) =>
            resources.getConversationAgents(),
        ),
        themes: choicesRoute((resources) => resources.getThemes()),
        entities: getEntities,
        icons: getIcons,
        manifest: getManifest,
        mdi: getMdiPaths,
        services: getServices,
        states: getStates,
        tags: getTags,
        translations: getTranslations,
    };
    Object.entries(endpoints).forEach(([key, value]) =>
        RED.httpAdmin.get(
            `/homeassistant/${key}/:serverId?`,
            RED.auth.needsPermission('server.read'),
            disableCache,
            checkHomeAssistant,
            value,
        ),
    );

    RED.httpAdmin.get(
        `/homeassistant/version/:serverId`,
        RED.auth.needsPermission('server.read'),
        checkHomeAssistant,
        getIntegrationVersion,
    );

    RED.httpAdmin.get(
        '/homeassistant/discover',
        RED.auth.needsPermission('flows.write'),
        findServers,
    );
    RED.httpAdmin.get(
        '/homeassistant/diagnostics',
        RED.auth.needsPermission('server.read'),
        async (req: CustomRequest, res: Response) => {
            res.send(await getEnvironmentData());
        },
    );

    RED.httpAdmin.post(
        '/homeassistant/issues/hidden',
        RED.auth.needsPermission('flows.write'),
        postHandleHiddenIssue,
    );
    RED.httpAdmin.post(
        '/homeassistant/issues/notices/dismiss',
        RED.auth.needsPermission('flows.write'),
        postDismissNotice,
    );
    RED.httpAdmin.get(
        '/homeassistant/runtimeConfig/:nodeId',
        RED.auth.needsPermission('flows.read'),
        getRuntimeConfig,
    );
    RED.httpAdmin.get(
        '/homeassistant/storage',
        RED.auth.needsPermission('flows.read'),
        (_req: Request, res: Response) => {
            res.json(storageService.getStoreInfo());
        },
    );
    RED.httpAdmin.post(
        '/homeassistant/storage/migration-notification',
        RED.auth.needsPermission('flows.write'),
        async (_req: Request, res: Response) => {
            try {
                const show = await storageService.claimMigrationNotification();
                res.json({ show });
            } catch (error) {
                RED.log.error(error as Error);
                res.status(500).json({
                    error: RED._(
                        'home-assistant.route_error.storage_migration',
                    ),
                });
            }
        },
    );
    RED.httpAdmin.post(
        '/homeassistant/storage',
        RED.auth.needsPermission('flows.write'),
        async (req: Request, res: Response) => {
            const persistentAcknowledged = req.body?.persistentAcknowledged;
            if (
                typeof req.body?.store !== 'string' ||
                !storageService
                    .getStoreInfo()
                    .stores.includes(req.body.store) ||
                (persistentAcknowledged !== undefined &&
                    typeof persistentAcknowledged !== 'boolean')
            ) {
                res.status(400).json({
                    error: RED._(
                        'home-assistant.route_error.invalid_context_store',
                    ),
                });
                return;
            }
            try {
                await storageService.setStore(
                    req.body.store,
                    persistentAcknowledged,
                );
                res.json(storageService.getStoreInfo());
            } catch (error) {
                RED.log.error(error as Error);
                res.status(500).json({
                    error: RED._(
                        'home-assistant.route_error.change_context_store',
                    ),
                });
            }
        },
    );
}
