/** The allowed and blocked ports, which come before the custom outputs. */
export const FIXED_OUTPUTS = 2;

/**
 * Node-RED's map of old to new port numbers, which moves the wires with their
 * output: -1 for a removed output, and a new output's key is one no wire is on.
 * The number of entries that aren't -1 is the node's output count.
 *
 * `ports` is the old port of each custom output, in the new order;
 * `storedOutputs` how many custom outputs the node had.
 */
export function getPortMap(
    ports: number[],
    storedOutputs: number,
): Record<number, number> {
    const map: Record<number, number> = {};
    for (let port = 0; port < FIXED_OUTPUTS + storedOutputs; port++) {
        map[port] = port < FIXED_OUTPUTS ? port : -1;
    }
    ports.forEach((port, index) => {
        map[port] = FIXED_OUTPUTS + index;
    });
    return map;
}
