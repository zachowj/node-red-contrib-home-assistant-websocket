import { NodeDef } from 'node-red';

import { NodeType } from '../../../const';
import { RED } from '../../../globals';
import {
    getCurrentVersion,
    upgradeNode,
    upgradeNoticesOf,
} from '../../../helpers/migrate';
import { isConfigNode } from '../../../helpers/node';
import { HaEvent } from '../../../homeAssistant';
import HomeAssistant from '../../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../../homeAssistant/Websocket';
import actionIssueCheck, {
    isActionNodeProperties,
} from '../../../nodes/action/issue-check';
import currentStateIssueCheck, {
    isCurrentStateNodeProperties,
} from '../../../nodes/current-state/issue-check';
import deviceIssueCheck, {
    isDeviceNodeProperties,
} from '../../../nodes/device/issue-check';
import eventsCalendarIssueCheck, {
    isEventsCalendarNodeProperties,
} from '../../../nodes/events-calendar/issue-check';
import eventsStateIssueCheck, {
    isEventsStateNodeProperties,
} from '../../../nodes/events-state/issue-check';
import getHistoryIssueCheck, {
    isGetHistoryNodeProperties,
} from '../../../nodes/get-history/issue-check';
import pollStateIssueCheck, {
    isPollStateNodeProperties,
} from '../../../nodes/poll-state/issue-check';
import tagIssueCheck, {
    isTagNodeProperties,
} from '../../../nodes/tag/issue-check';
import timeIssueCheck, {
    isTimeNodeProperties,
} from '../../../nodes/time/issue-check';
import triggerStateIssueCheck, {
    isTriggerStateProperties,
} from '../../../nodes/trigger-state/issue-check';
import waitUntilIssueCheck, {
    isWaitUntilNodeProperties,
} from '../../../nodes/wait-until/issue-check';
import zoneIssueCheck, {
    isZoneNodeProperties,
} from '../../../nodes/zone/issue-check';
import { HassStateChangedEvent } from '../../../types/home-assistant';
import { BaseNodeProperties, NodeProperties } from '../../../types/nodes';
import storageService from '../../services/StorageService';
import upgradeNotices from '../../services/UpgradeNotices';
import {
    getHomeAssistant,
    getServerId,
    includesIssue,
    isHomeAssistantDataLoaded,
    isHomeAssistantNode,
    isIssuesEqual,
    isNodeDisabled,
} from './utils';

enum NodeRedEvent {
    FlowsStarted = 'flows:started',
}

enum DeploymentType {
    Full = 'full',
    Nodes = 'nodes',
}

export enum IssueType {
    AreaId = 'areaId',
    DeviceId = 'deviceId',
    EntityId = 'entityId',
    FloorId = 'floorId',
    InvalidAction = 'invalidAction',
    InvalidConfig = 'invalidConfig',
    LabelId = 'labelId',
    OutdatedLocked = 'outdatedLocked',
    StateId = 'stateId',
    TagId = 'tagId',
}

const IssueTypeToRegistryEventMap = {
    [IssueType.AreaId]: HaEvent.AreaRegistryUpdated,
    [IssueType.DeviceId]: HaEvent.DeviceRegistryUpdated,
    [IssueType.FloorId]: HaEvent.FloorRegistryUpdated,
    [IssueType.LabelId]: HaEvent.LabelRegistryUpdated,
} as const;

type IssueListener = (event?: HassStateChangedEvent) => void;

export interface Issue {
    type: IssueType;
    message: string;
    identity: string;
    hide?: boolean;
    unsubscribe?: IssueListener;
}

export interface IssueUpdate {
    nodeId: string;
    issues: { type: IssueType; message: string; hidden: boolean }[];
    /** Upgrade notices, which are dismissed one by one. */
    notices: { id: string; message: string }[];
}

type UpdateHandler = (issues: IssueUpdate[]) => void;

interface FlowsStartedEvent {
    config: {
        flows: NodeDef[];
        rev: string;
    };
    type: DeploymentType;
    diff?: {
        added: string[];
        changed: string[];
        removed: string[];
        rewired: string[];
        linked: string[];
        flowChanged: string[];
        globalConfigChanged: boolean;
    };
}

const SIX_HOURS = 6 * 60 * 60 * 1000;

class IssueService {
    #initialized = false;
    #nodesToCheck = new Map<string, BaseNodeProperties[]>();
    #issues = new Map<string, Issue[]>();
    #hiddenIssues: Set<string> = new Set();
    #hiddenUpdates: Promise<void> = Promise.resolve();
    #updateHandlers: UpdateHandler[] = [];
    #tabs: Record<string, { disabled?: boolean; locked?: boolean }> = {};

    public init(updateHandler?: UpdateHandler | UpdateHandler[]) {
        if (this.#initialized) {
            return;
        }
        this.#initialized = true;
        if (updateHandler) {
            if (Array.isArray(updateHandler)) {
                this.#updateHandlers.push(...updateHandler);
            } else {
                this.#updateHandlers.push(updateHandler);
            }
        }

        upgradeNotices.onChange(() => this.#issuesUpdated());

        storageService
            .whenReady()
            .then(() => {
                this.#loadHiddenIssues();
                this.#issuesUpdated();
            })
            .catch((error) => RED.log.error(error));

        RED.events.on(NodeRedEvent.FlowsStarted, (event: FlowsStartedEvent) => {
            const relocked = this.#refreshTabs();
            this.#handleFlowsStarted(event, relocked);
            this.#queueHiddenUpdate(() => this.#pruneHiddenIssues());
        });

        // every hour, check all nodes for issues
        setInterval(this.#handlePeriodicCheck.bind(this), SIX_HOURS);
    }

    #getChangedNodes(eventData: FlowsStartedEvent): NodeDef[] {
        if (eventData.type === DeploymentType.Full) {
            // Each one by itself, so that the editor hears of it
            for (const id of [...this.#issues.keys()]) {
                this.#removeIssue(id);
            }
            return eventData.config.flows;
        }

        const changedNodes = new Set<string>();
        if (eventData.diff) {
            for (const id of eventData.diff.changed) {
                // a node can be changed and removed in the same deploy
                if (eventData.diff.removed.includes(id)) {
                    continue;
                }
                changedNodes.add(id);
            }
            for (const id of eventData.diff.added) {
                changedNodes.add(id);
            }
            for (const id of eventData.diff.removed) {
                this.#removeIssue(id);
            }
        }

        const changedNodesArray = Array.from(changedNodes);
        const changedNodesArrayWithDefs = changedNodesArray.reduce(
            (acc: NodeDef[], id: string) => {
                const node = eventData.config.flows.find(
                    (flow) => flow.id === id,
                );
                if (node) {
                    acc.push(node);
                }
                return acc;
            },
            [],
        );

        return changedNodesArrayWithDefs;
    }

    // There's no way to get tab info from a node def without looping over all nodes
    // so we need to listen for flows started and save tabs info in a map
    // Returns the tabs that were locked or unlocked
    #refreshTabs(): Set<string> {
        const relocked = new Set<string>();
        RED.nodes.eachNode((node) => {
            if (node.type === 'tab') {
                const { disabled, locked } = node as NodeDef & {
                    disabled?: boolean;
                    locked?: boolean;
                };
                if (!!this.#tabs[node.id]?.locked !== !!locked) {
                    relocked.add(node.id);
                }
                this.#tabs[node.id] = { disabled, locked };
            }
        });
        return relocked;
    }

    #handleFlowsStarted(event: FlowsStartedEvent, relocked: Set<string>) {
        // Locking or unlocking a tab changes none of its nodes
        const nodes = new Set([
            ...this.#getChangedNodes(event),
            ...event.config.flows.filter((node) => relocked.has(node.z)),
        ]);
        const changedNodes = [...nodes].filter((node) => {
            const disabled = isNodeDisabled(node, this.#tabs[node.z]?.disabled);
            if (disabled) this.#removeIssue(node.id);
            return !disabled;
        });
        this.#performChecks(changedNodes);
        this.#updateNotices(event, nodes);
    }

    // Needs nothing from Home Assistant
    #updateNotices(event: FlowsStartedEvent, nodes: Set<NodeDef>) {
        let changed =
            event.type === DeploymentType.Full && upgradeNotices.clear();
        for (const id of event.diff?.removed ?? []) {
            changed = upgradeNotices.setNode(id, []) || changed;
        }
        for (const node of nodes) {
            if (!isHomeAssistantNode(node)) continue;
            // What the server and the editor upgrade it to
            const notices = isNodeDisabled(node, this.#tabs[node.z]?.disabled)
                ? []
                : upgradeNoticesOf(upgradeNode(node as NodeDef).node);
            changed = upgradeNotices.setNode(node.id, notices) || changed;
        }
        if (changed) this.#issuesUpdated();
    }

    #handlePeriodicCheck() {
        if (!storageService.isReady()) return;
        this.#queueHiddenUpdate(() => this.#runPeriodicCheck());
    }

    // Run one at a time so saves of the hidden issues don't overlap
    #queueHiddenUpdate(task: () => Promise<void>) {
        this.#hiddenUpdates = this.#hiddenUpdates
            .then(task)
            .catch((error) => RED.log.error(error));
    }

    // Forget hidden issues of nodes that no longer exist
    async #pruneHiddenIssues() {
        await storageService.whenReady();

        const nodeIds = new Set<string>();
        RED.nodes?.eachNode((node) => {
            nodeIds.add(node.id);
        });
        await upgradeNotices.prune((nodeId) => nodeIds.has(nodeId));

        const found = new Set<string>();
        RED.nodes?.eachNode((node) => {
            if (this.#hiddenIssues.has(node.id)) {
                found.add(node.id);
            }
        });
        if (found.size === this.#hiddenIssues.size) {
            return;
        }

        this.#hiddenIssues = found;
        await this.#saveHiddenIssues();
    }

    async #runPeriodicCheck() {
        await this.#pruneHiddenIssues();

        const nodes: NodeDef[] = [];
        RED.nodes?.eachNode((node) => {
            // only check nodes that are not disabled
            if (!isNodeDisabled(node, this.#tabs[node.z]?.disabled)) {
                nodes.push(node);
            }
        });
        this.#performChecks(nodes);
    }

    // Loop through nodes, check if HA data is not loaded, wait for it to load then run checks
    #performChecks(nodes: NodeDef[]) {
        for (const node of nodes) {
            if (!isHomeAssistantNode(node)) {
                continue;
            }
            if (isHomeAssistantDataLoaded(node)) {
                this.#checkForIssues(node);
                continue;
            }
            // Needs nothing from Home Assistant, so it doesn't wait
            this.#checkOutdatedLocked(node);

            const serverId = getServerId(node);
            if (!serverId) {
                continue;
            }
            if (this.#nodesToCheck.has(serverId)) {
                this.#nodesToCheck.get(serverId)?.push(node);
            } else {
                this.#nodesToCheck.set(serverId, [node]);
            }
            const ha = getHomeAssistant(node);
            // if HA is not connected, wait for it to connect and load data
            ha?.eventBus.once(ClientEvent.RegistriesLoaded, () => {
                const nodes = this.#nodesToCheck.get(serverId);
                if (nodes) {
                    for (const node of nodes) {
                        this.#checkForIssues(node);
                    }
                }
                this.#nodesToCheck.delete(serverId);
            });
        }
    }

    // The editor leaves a locked flow's nodes out of "Update HA Nodes", so
    // this is what says they are outdated
    #outdatedLockedIssue(node: BaseNodeProperties): Issue | undefined {
        if (!this.#tabs[node.z]?.locked) return;

        const { type, version } = node as { type: NodeType; version?: number };
        // `ha-entity` is retired: at any version it has yet to be converted
        if (type !== NodeType.Entity) {
            // The editor takes a config node's missing version as current
            if (version === undefined && isConfigNode(node)) return;
            if (version !== undefined && version >= getCurrentVersion(type)) {
                return;
            }
        }

        return {
            type: IssueType.OutdatedLocked,
            identity: node.id,
            message: RED._('home-assistant.service.issue.outdated_locked'),
        };
    }

    #checkOutdatedLocked(node: BaseNodeProperties) {
        const others = (this.#issues.get(node.id) ?? []).filter(
            ({ type }) => type !== IssueType.OutdatedLocked,
        );
        const outdated = this.#outdatedLockedIssue(node);
        const issues = outdated ? [...others, outdated] : others;

        if (issues.length) {
            this.#setIssue(node.id, issues);
        } else {
            this.#removeIssue(node.id);
        }
    }

    // Define a mapping of node type check functions to issue check functions
    #issueCheckMap: [
        (node: NodeProperties) => boolean,
        (node: any) => Issue[],
    ][] = [
        [isActionNodeProperties, actionIssueCheck],
        [isCurrentStateNodeProperties, currentStateIssueCheck],
        [isDeviceNodeProperties, deviceIssueCheck],
        [isEventsCalendarNodeProperties, eventsCalendarIssueCheck],
        [isEventsStateNodeProperties, eventsStateIssueCheck],
        [isGetHistoryNodeProperties, getHistoryIssueCheck],
        [isPollStateNodeProperties, pollStateIssueCheck],
        [isTagNodeProperties, tagIssueCheck],
        [isTimeNodeProperties, timeIssueCheck],
        [isTriggerStateProperties, triggerStateIssueCheck],
        [isWaitUntilNodeProperties, waitUntilIssueCheck],
        [isZoneNodeProperties, zoneIssueCheck],
    ] as const;

    // Check for issues on a node
    #checkForIssues(node: BaseNodeProperties): Issue[] {
        let issues: Issue[] = [];

        for (const [checkFn, issueFn] of this.#issueCheckMap) {
            if (checkFn(node)) {
                issues = issueFn(node);
                break;
            }
        }
        const outdated = this.#outdatedLockedIssue(node);
        if (outdated) issues = [...issues, outdated];

        if (issues.length) {
            this.#listenForIssueEvents(node, issues);
            this.#setIssue(node.id, issues);
        } else {
            this.#removeIssue(node.id);
        }

        return issues;
    }

    // Listen for events to check if the issue is fixed on the Home Assistant side
    #listenForIssueEvents(node: BaseNodeProperties, issues: Issue[]) {
        const ha = getHomeAssistant(node);
        if (!ha) {
            return;
        }

        for (const issue of issues) {
            switch (issue.type) {
                case IssueType.StateId: {
                    // listen for state changes to check if the issue is fixed
                    const eventName = `ha_events:state_changed:${issue.identity}`;
                    const onEvent = (event?: HassStateChangedEvent) => {
                        if (event?.entity_id === issue.identity) {
                            const foundIssues = this.#checkForIssues(node);
                            // if the issue is still present, keep listening
                            if (!includesIssue(foundIssues, issue)) {
                                issue.unsubscribe?.();
                            }
                        }
                    };
                    this.#addListener(ha, issue, eventName, onEvent);
                    break;
                }
                case IssueType.AreaId:
                case IssueType.DeviceId:
                case IssueType.EntityId:
                case IssueType.FloorId:
                case IssueType.LabelId:
                    this.#listenForRegistryEvent(ha, issue, node);
                    break;
            }
        }
    }

    // Listen for registry events to check if the issue is fixed on the Home Assistant side
    #listenForRegistryEvent(
        ha: HomeAssistant,
        issue: Issue,
        node: BaseNodeProperties,
    ) {
        const event =
            IssueTypeToRegistryEventMap[
                issue.type as keyof typeof IssueTypeToRegistryEventMap
            ];
        // listen for registry changes to check if the issue is fixed
        const onEvent = () => {
            const foundIssues = this.#checkForIssues(node);
            // if the issue is still present, keep listening
            if (!includesIssue(foundIssues, issue)) {
                issue.unsubscribe?.();
            }
        };
        this.#addListener(ha, issue, event, onEvent);
    }

    #setIssue(nodeId: string, issues: Issue[]) {
        const previous = this.#issues.get(nodeId);
        const unchanged = isIssuesEqual(issues, previous || []);

        // The checks above register listeners on the new issue objects. Always
        // remove listeners from the previous objects before replacing them, even
        // when the issue itself has not changed.
        previous?.forEach((issue) => {
            issue.unsubscribe?.();
        });

        this.#issues.set(nodeId, issues);

        if (unchanged) {
            return;
        }

        RED.log.debug(`[Home Assistant] Issue added: ${nodeId}`);
        this.#issuesUpdated();
    }

    #removeIssue(nodeId: string) {
        if (!this.#issues.has(nodeId)) {
            return;
        }

        // remove listeners
        const issues = this.#issues.get(nodeId);
        issues?.forEach((issue) => {
            issue.unsubscribe?.();
        });

        this.#issues.delete(nodeId);
        RED.log.debug(`[Home Assistant] Issue removed: ${nodeId}`);
        this.#issuesUpdated();
    }

    #issuesUpdated(): void {
        const notices = upgradeNotices.list();
        const nodeIds = new Set([...this.#issues.keys(), ...notices.keys()]);
        const issues = Array.from(nodeIds, (nodeId) => ({
            nodeId,
            issues: (this.#issues.get(nodeId) ?? []).map(
                ({ type, message }) => ({
                    type,
                    message,
                    hidden: this.#hiddenIssues.has(nodeId),
                }),
            ),
            notices: (notices.get(nodeId) ?? []).map((id) => ({
                id,
                message: RED._(`home-assistant.service.upgrade_notice.${id}`),
            })),
        }));

        this.#updateHandlers.forEach((handler) => handler(issues));
    }

    public async dismissNotice(nodeId: string, notice: string): Promise<void> {
        // Upgrading an exposed node gives it a new id
        const ids = new Set([nodeId]);
        RED.nodes.eachNode((node) => {
            if (node.id === nodeId) ids.add(upgradeNode(node).node.id);
        });
        await upgradeNotices.dismiss([...ids], notice);
    }

    public toggleIssueHiddenStatus(nodeId: string): Promise<void> {
        const update = this.#hiddenUpdates.then(() =>
            this.#toggleIssueHiddenStatus(nodeId),
        );
        this.#hiddenUpdates = update.catch(() => undefined);
        return update;
    }

    async #toggleIssueHiddenStatus(nodeId: string) {
        await storageService.whenReady();
        const wasHidden = this.#hiddenIssues.has(nodeId);
        if (wasHidden) {
            this.#hiddenIssues.delete(nodeId);
        } else {
            this.#hiddenIssues.add(nodeId);
        }

        try {
            await this.#saveHiddenIssues();
        } catch (error) {
            if (wasHidden) this.#hiddenIssues.add(nodeId);
            else this.#hiddenIssues.delete(nodeId);
            throw error;
        }
        this.#issuesUpdated();
    }

    #loadHiddenIssues() {
        this.#hiddenIssues = new Set(storageService.getIssues());
    }

    #saveHiddenIssues() {
        return storageService.saveIssues(Array.from(this.#hiddenIssues));
    }

    #addListener(
        ha: HomeAssistant,
        issue: Issue,
        event: string,
        handler: IssueListener,
    ) {
        ha.eventBus.on(event, handler);

        issue.unsubscribe = () => {
            ha.eventBus.removeListener(event, handler);
            issue.unsubscribe = undefined;
        };
    }

    public addUpdateHandler(handler: UpdateHandler) {
        this.#updateHandlers.push(handler);
    }

    public removeUpdateHandler(handler: UpdateHandler) {
        const index = this.#updateHandlers.indexOf(handler);
        if (index !== -1) {
            this.#updateHandlers.splice(index, 1);
        }
    }
}

export default new IssueService();
