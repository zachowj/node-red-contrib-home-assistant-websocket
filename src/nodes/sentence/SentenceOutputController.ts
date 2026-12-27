import ExposedOutputController from '../../common/exposedNode/ExposedOutputController';
import { Provides } from '../../common/services/TypedInputService';
import { TypedInputTypes } from '../../const';
import { NodeMessage } from '../../types/nodes';
import { SentenceNode } from '.';

interface SentenceResponse {
    sentence: string;
    result: Record<string, unknown> | null;
    deviceId: string | null;
    responseId: number;
}

export default class SentenceController extends ExposedOutputController<
    SentenceNode,
    Provides<'triggerId' | 'results' | 'deviceId'>
> {
    public async onReceivedMessage(data: SentenceResponse) {
        if (!this.isEnabled) return;

        const message: NodeMessage = {};
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                [TypedInputTypes.TriggerId]: data.sentence,
                [TypedInputTypes.Results]: data.result,
                [TypedInputTypes.DeviceId]: data.deviceId,
            },
        );
        message._sentence_response_id = data.responseId;
        this.status.setSuccess('home-assistant.status.triggered');
        this.node.send(message);
    }
}
