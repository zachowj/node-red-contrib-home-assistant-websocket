export default [
    {
        version: 0,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 0,
            };
            return newSchema;
        },
    },
    {
        version: 1,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 1,
                exposeAsEntityConfig: '',
            };

            newSchema.exposeToHomeAssistant = undefined;
            newSchema.haConfig = undefined;

            return newSchema;
        },
    },
    {
        version: 2,
        up: (schema: any) => ({
            ...schema,
            version: 2,
            // an action's fields can read their value from elsewhere
            ...(schema.deviceType === 'action' &&
                schema.capabilities && {
                    capabilities: schema.capabilities.map(
                        (capability: any) => ({
                            ...capability,
                            valueType: 'value',
                        }),
                    ),
                }),
        }),
    },
];
