import type {
    ActionFormLogic,
    ActionFormView,
} from '../components/HaActionForm/HaActionForm.js';

export const EMPTY_ACTION_VIEW: ActionFormView = {
    schema: [],
    service: undefined,
    targetRowShown: true,
    allowedIds: undefined,
    entityIds: [],
    targetsFixed: false,
    dataKeys: [],
    convert: { shown: false, enabled: false },
};

/**
 * Stands in for a node's rules. The view follows the inputs: the server's
 * `services` give the action's description, `light.*` actions have a
 * brightness field, Data can be converted when it holds `brightness`, and
 * `bad` is the paste that can't be read.
 */
export function actionLogic(
    overrides: Partial<ActionFormLogic> = {},
): ActionFormLogic {
    const parseName = (action: string) => {
        const [domain, service = ''] = action.split('.');
        return { domain, service };
    };
    return {
        view: ({ action, data, keepTargetRow, services }) => {
            const { domain, service } = parseName(action);
            const known = services[domain]?.[service];
            return {
                ...EMPTY_ACTION_VIEW,
                schema:
                    domain === 'light'
                        ? [
                              {
                                  label: '',
                                  fields: [
                                      {
                                          name: 'brightness',
                                          label: 'Brightness',
                                          selector: { number: {} },
                                      },
                                  ],
                              },
                          ]
                        : [],
                service: known,
                targetRowShown: domain === 'light' || keepTargetRow,
                convert: {
                    shown: data !== '',
                    enabled: data.includes('brightness'),
                    reason:
                        data === '' || data.includes('brightness')
                            ? undefined
                            : 'nothing',
                },
            };
        },
        pick: (_action, current) => current,
        convert: () => ({
            ok: true,
            fields: { brightness: { type: 'value', value: 5 } },
            data: '',
        }),
        parse: (text) =>
            text === 'bad'
                ? { ok: false, error: 'invalid' }
                : {
                      ok: true,
                      call: {
                          action: text,
                          targets: { entity: ['light.hall'] },
                          fields: {},
                          data: { effect: 'x' },
                          summary: {
                              targets: ['entity_id'],
                              fields: [],
                              data: ['effect'],
                              moved: [],
                              skipped: [],
                              jsonata: false,
                          },
                      },
                  },
        replaces: () => false,
        parseName,
        createLabelLoader: () => ({ load: () => {}, cancel: () => {} }),
        description: async () => undefined,
        ...overrides,
    };
}
