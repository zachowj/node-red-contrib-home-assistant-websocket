import HomeAssistant from '../../homeAssistant/HomeAssistant';
import {
    DeepReadonly,
    HassEntity,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { IdSelectorType } from '../const';
import ClientEvents from '../events/ClientEvents';
import type { WatchedEntitiesConfig } from './types';

const STATE_CHANGED_TOPIC = 'ha_events:state_changed';

type StateChangeHandler = (
    evt: DeepReadonly<HassStateChangedEvent>,
) => void | Promise<void>;

// Flows upgraded from old versions can lack a list, or have an entry that was
// never set
const withoutBlanksOrRepeats = (list?: (string | undefined)[]) => [
    ...new Set(list?.filter((entry): entry is string => !!entry?.trim())),
];

export default class WatchedEntities {
    readonly invalidRegexes: readonly string[];
    // Set only when nothing but this one entity can match
    readonly singleEntityId?: string;
    readonly #entityIds: ReadonlySet<string>;
    readonly #substrings: readonly string[];
    readonly #regexes: readonly RegExp[];

    constructor(config: WatchedEntitiesConfig) {
        this.#entityIds = new Set(
            withoutBlanksOrRepeats(config[IdSelectorType.Entity]).map((id) =>
                id.trim(),
            ),
        );
        // Substrings and regexes keep their spaces: trimming `foo| ` would
        // make it match everything
        this.#substrings = withoutBlanksOrRepeats(
            config[IdSelectorType.Substring],
        );

        const regexes: RegExp[] = [];
        const invalidRegexes: string[] = [];
        for (const source of withoutBlanksOrRepeats(
            config[IdSelectorType.Regex],
        )) {
            try {
                regexes.push(new RegExp(source));
            } catch {
                invalidRegexes.push(source);
            }
        }
        this.#regexes = regexes;
        this.invalidRegexes = invalidRegexes;

        if (
            this.#entityIds.size === 1 &&
            !this.#hasPatterns &&
            invalidRegexes.length === 0
        ) {
            [this.singleEntityId] = this.#entityIds;
        }
    }

    // No valid entry is left
    get isEmpty(): boolean {
        return this.#entityIds.size === 0 && !this.#hasPatterns;
    }

    get #hasPatterns(): boolean {
        return this.#substrings.length > 0 || this.#regexes.length > 0;
    }

    matches(entityId: string): boolean {
        return (
            this.#entityIds.has(entityId) ||
            this.#substrings.some((substring) =>
                entityId.includes(substring),
            ) ||
            this.#regexes.some((regex) => regex.test(entityId))
        );
    }

    // Returns a function that removes only the listeners added here
    watch(clientEvents: ClientEvents, handler: StateChangeHandler): () => void {
        const topics = this.#hasPatterns
            ? [STATE_CHANGED_TOPIC]
            : [...this.#entityIds].map((id) => `${STATE_CHANGED_TOPIC}:${id}`);
        const removers = topics.map((topic) =>
            clientEvents.addListener(
                topic,
                async (evt: DeepReadonly<HassStateChangedEvent>) => {
                    if (this.matches(evt.event.entity_id)) await handler(evt);
                },
            ),
        );

        return () => removers.forEach((remove) => remove());
    }

    // Entities with no state are left out
    currentStates(homeAssistant: HomeAssistant): DeepReadonly<HassEntity>[] {
        const { websocket } = homeAssistant;
        if (this.#hasPatterns) {
            return Object.values(websocket.getStates()).filter((entity) =>
                this.matches(entity.entity_id),
            );
        }

        // Read one by one, because getStates() can copy every state
        return [...this.#entityIds].flatMap(
            (id) => websocket.getState(id) ?? [],
        );
    }
}
