import { DeviceType } from '../const';

/** Only an action takes a message. */
export const inputCount = (type: string): number =>
    type === DeviceType.Action ? 1 : 0;
