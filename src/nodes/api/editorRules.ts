import { i18n } from '../../editor/i18n';
import { ApiMethod, ApiProtocol } from './const';

export const editorRules = ({
    protocol,
    method,
}: {
    protocol: string;
    method: string;
}) => {
    const isHttp = protocol === ApiProtocol.Http;
    // the data row is named after what the request sends
    const sendsParameters =
        isHttp &&
        [ApiMethod.Get, ApiMethod.Delete].includes(method as ApiMethod);

    return {
        'api-data': {
            label: i18n(
                sendsParameters
                    ? 'ha-api.label.parameters'
                    : 'home-assistant.common.data',
            ),
        },
        // a websocket call needs data with a `type`
        'node-input-data': { allowBlank: isHttp },
    };
};
