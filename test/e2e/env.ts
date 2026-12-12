/**
 * Which Node-RED the suite runs against. `run.mjs` sets `E2E_NODE_RED` once per
 * supported version; the values are the installed package names.
 */
export const NODE_RED_PACKAGE = process.env.E2E_NODE_RED || 'node-red';

/** Id of the server config node every fixture points at. */
export const SERVER_ID = 'e2e-server';
