import { ValueIntegrationMode } from '../const';

/** A value entity node takes input messages in every mode but listen. */
export const inputCount = (mode: string) =>
    mode === ValueIntegrationMode.Listen ? 0 : 1;
