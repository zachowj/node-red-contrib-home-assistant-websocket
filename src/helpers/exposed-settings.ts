import { NodeCredentials } from 'node-red';

import { NodeType } from '../const';
import { Credentials } from '../homeAssistant';

type Options = {
    credentials?: NodeCredentials<Credentials>;
};

export function getExposedSettings(type: NodeType) {
    const expose: Options = {};

    if (type === NodeType.Server) {
        expose.credentials = {
            host: { type: 'text' },
            access_token: { type: 'text' },
        };
    }

    return expose;
}
