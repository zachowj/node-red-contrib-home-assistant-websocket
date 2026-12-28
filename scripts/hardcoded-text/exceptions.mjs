/**
 * Strings that stay English for good, each with the reason. An entry covers a
 * `text` or a `pattern`, in one `file` or, without it, everywhere
 */
const NR_TYPED_INPUT =
    'packages/editor-components/src/components/NRTypedInput/NRTypedInput.ts';

export const EXCEPTIONS = [
    { text: 'msg.', reason: 'name of the message object' },
    { text: 'flow.', reason: 'name of the flow context' },
    { text: 'global.', reason: 'name of the global context' },
    { text: 'entity.', reason: 'name of the entity object' },
    { text: 'prevEntity.', reason: 'name of the previous entity object' },
    { text: 'prev entity.', reason: 'name of the previous entity object' },
    { text: 'Home Assistant', reason: 'product name' },
    { text: 'ISO 8601', reason: 'name of a standard' },
    {
        file: 'src/editor/output-value-types.ts',
        text: 'config.',
        reason: 'name of the node config object',
    },
    {
        file: NR_TYPED_INPUT,
        text: 'true',
        reason: 'boolean value, as Node-RED shows it',
    },
    {
        file: NR_TYPED_INPUT,
        text: 'false',
        reason: 'boolean value, as Node-RED shows it',
    },
    {
        file: NR_TYPED_INPUT,
        pattern: /^(common|typedInput)(\.[\w-]+)+$/,
        reason: "Node-RED's translation key, which the component translates",
    },
    {
        file: 'src/nodes/api/editor.ts',
        pattern: /^(home-assistant|ha-api)(\.\w+)+$/,
        reason: 'translation key, translated where the label is set',
    },
    {
        file: 'src/editor/exposenode.ts',
        text: 'bool',
        reason: 'name of a value type, in <code>',
    },
    {
        file: 'src/editor/exposenode.ts',
        text: 'true',
        reason: 'value, in <code>',
    },
    {
        file: 'src/nodes/action/editor.html',
        text: 'lightOptions',
        reason: 'example name of a context variable',
    },
    {
        file: 'src/nodes/api/editor.html',
        text: 'config',
        reason: 'example API path',
    },
    {
        file: 'src/nodes/config-server/editor.html',
        text: 'http://localhost:8123',
        reason: 'example URL',
    },
    {
        file: 'src/nodes/time/editor.html',
        text: 'state',
        reason: 'name of an entity property',
    },
    {
        file: 'src/nodes/time/editor.ts',
        text: 'state',
        reason: 'name of an entity property',
    },
];
