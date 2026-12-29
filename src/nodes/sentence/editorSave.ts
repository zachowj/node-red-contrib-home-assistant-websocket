import { SentenceMode } from './const';

/** Only a response node takes input messages. */
export const inputCount = (mode: string) =>
    mode === SentenceMode.Trigger ? 0 : 1;
