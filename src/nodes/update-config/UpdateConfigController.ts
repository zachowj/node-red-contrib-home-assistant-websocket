import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import InputError from '../../common/errors/InputError';
import NoConnectionError from '../../common/errors/NoConnectionError';
import EntityIntegration from '../../common/integration/EntityIntegration';
import { ParsedMessage } from '../../common/services/InputService';
import { Provides } from '../../common/services/TypedInputService';
import { EntityType } from '../../const';
import { getNode } from '../../helpers/node';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { EntityConfigNode } from '../entity-config';
import { UpdateConfigNode, UpdateConfigNodeProperties } from '.';

/** The entity type that each type-specific input is for */
const INPUT_ENTITY_TYPES: Record<string, EntityType> = {
    options: EntityType.Select,
    minValue: EntityType.Number,
    maxValue: EntityType.Number,
    stepValue: EntityType.Number,
    mode: EntityType.Number,
    unitOfMeasurement: EntityType.Number,
};

// Home Assistant's limits for a number entity that has none set
const DEFAULT_MIN_VALUE = 0;
const DEFAULT_MAX_VALUE = 100;

export interface UpdateConfigControllerOptions<
    T extends UpdateConfigNode,
    P extends UpdateConfigNodeProperties,
> extends InputOutputControllerOptions<T, P> {
    homeAssistant: HomeAssistant;
}

export default class UpdateConfig<
    T extends UpdateConfigNode,
    P extends UpdateConfigNodeProperties,
> extends InputOutputController<T, P, Provides<never>> {
    readonly #homeAssistant: HomeAssistant;
    protected integration?: EntityIntegration;

    constructor(props: UpdateConfigControllerOptions<T, P>) {
        super(props);
        this.#homeAssistant = props.homeAssistant;
    }

    async onInput({ parsedMessage, message, send, done }: InputProperties) {
        if (!this.integration?.isConnected) {
            throw new NoConnectionError();
        }

        if (!(await this.integration?.waitForIntegration())) {
            throw new InputError(
                'home-assistant.error.integration_not_loaded',
                'home-assistant.error.error',
            );
        }

        // payload.id can point at another entity config than the node's own
        const entityId = parsedMessage.id.value ?? this.node.id;
        const entityConfigNode = getNode<EntityConfigNode>(entityId);
        if (entityConfigNode) {
            this.#validateEntityType(
                parsedMessage,
                entityConfigNode.config.entityType,
            );
            this.#validateLimits(parsedMessage, entityConfigNode.integration);
        }

        const config = {
            entity_picture: parsedMessage.entityPicture.value,
            name: parsedMessage.name.value,
            icon: parsedMessage.icon.value,
            options: parsedMessage.options.value,
            min_value: parsedMessage.minValue.value,
            max_value: parsedMessage.maxValue.value,
            step_value: parsedMessage.stepValue.value,
            mode: parsedMessage.mode.value,
            unit_of_measurement: parsedMessage.unitOfMeasurement.value,
        };

        this.status.setSending();
        await this.integration?.sendUpdateConfig(
            this.integration.getEntityConfigNode().config.server,
            entityId,
            config,
        );
        entityConfigNode?.integration?.saveHaConfigToContext(config);
        this.status.setSuccess('home-assistant.status.updated');

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {},
        );
        send(message);
        done();
    }

    /** Throw if an input isn't for this entity type, as Home Assistant ignores it */
    #validateEntityType(parsedMessage: ParsedMessage, entityType: EntityType) {
        for (const [input, inputType] of Object.entries(INPUT_ENTITY_TYPES)) {
            if (
                parsedMessage[input].value !== undefined &&
                inputType !== entityType
            ) {
                throw new InputError(
                    [
                        'ha-update-config.error.wrong_entity_type',
                        { input, input_type: inputType, type: entityType },
                    ],
                    'home-assistant.status.error',
                );
            }
        }
    }

    /** Throw if the limits would cross, using the current one if only one is sent */
    #validateLimits(
        parsedMessage: ParsedMessage,
        integration: EntityIntegration,
    ) {
        const { minValue, maxValue } = parsedMessage;
        if (minValue.value === undefined && maxValue.value === undefined) {
            return;
        }
        const min = Number(
            minValue.value ??
                integration.getEntityHomeAssistantConfigValue('min_value') ??
                DEFAULT_MIN_VALUE,
        );
        const max = Number(
            maxValue.value ??
                integration.getEntityHomeAssistantConfigValue('max_value') ??
                DEFAULT_MAX_VALUE,
        );
        if (min >= max) {
            throw new InputError(
                ['ha-update-config.error.limits_crossed', { min, max }],
                'home-assistant.status.error',
            );
        }
    }
}
