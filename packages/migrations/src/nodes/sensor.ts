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
                available: schema.available ?? 'true',
                availableType: schema.availableType ?? 'bool',
            };
            return newSchema;
        },
    },
    {
        version: 2,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 2,
                mode: 'set',
                inputs: 1,
                outputs: 1,
                exposeAsEntityConfig: '',
            };
            return newSchema;
        },
    },
];
