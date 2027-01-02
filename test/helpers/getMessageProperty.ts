import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// `@node-red/util` is a dependency of `node-red`, not of this package
const { util } = createRequire(require.resolve('node-red/package.json'))(
    '@node-red/util',
);

/** Node-RED's own, which throws where a parent of the property is unset. */
export const getMessageProperty = util.getMessageProperty as (
    message: object,
    property: string,
) => unknown;
