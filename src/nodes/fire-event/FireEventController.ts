import InputOutputController, {
    InputProperties,
} from '../../common/controllers/InputOutputController';
import NoConnectionError from '../../common/errors/NoConnectionError';
import { DataSource } from '../../common/services/InputService';
import { TypedInputTypes } from '../../const';
import { renderTemplate } from '../../helpers/mustache';
import { FireEventNode, FireEventNodeProperties } from '.';

export default class FireEventController extends InputOutputController<
    FireEventNode,
    FireEventNodeProperties
> {
    protected async onInput({
        message,
        parsedMessage,
        send,
        done,
    }: InputProperties) {
        if (!this.homeAssistant.websocket.isConnected) {
            throw new NoConnectionError();
        }

        const getEntity = (id: string) =>
            this.homeAssistant.websocket.getState(id);

        const eventType =
            parsedMessage.event.source === DataSource.Message
                ? parsedMessage.event.value
                : renderTemplate(
                      parsedMessage.event.value,
                      message,
                      this.node.context(),
                      getEntity,
                  );

        let eventData: unknown;
        if (parsedMessage.data.source === DataSource.Message) {
            eventData = parsedMessage.data.value;
        } else if (parsedMessage.data.value) {
            if (parsedMessage.dataType.value === TypedInputTypes.JSONata) {
                eventData = await this.jsonataService.evaluate(
                    parsedMessage.data.value,
                    {
                        message,
                    },
                );
            } else {
                const dataString = renderTemplate(
                    typeof parsedMessage.data.value === 'object'
                        ? JSON.stringify(parsedMessage.data.value)
                        : parsedMessage.data.value,
                    message,
                    this.node.context(),
                    getEntity,
                );
                try {
                    eventData = JSON.parse(dataString);
                } catch (e) {
                    eventData = dataString;
                }
            }
        }

        this.node.debug(`Fire Event: ${eventType} -- ${JSON.stringify({})}`);

        this.status.setSending();

        try {
            await this.homeAssistant.websocket.send({
                type: 'fire_event',
                event_type: eventType,
                event_data: eventData,
            });
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.status.setError(e.message);
                done(e);
            }
            this.node.error(e);
            return;
        }

        this.status.setSuccess(eventType);
        send(message);
        done();
    }
}
