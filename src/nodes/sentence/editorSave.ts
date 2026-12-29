import { SentenceMode } from './const';

/** Only a response node takes input messages. */
export const inputCount = (mode: string) =>
    mode === SentenceMode.Trigger ? 0 : 1;

/** Empty rows aren't sentences; anything typed is kept as it is. */
export const savedSentences = (values: string[]) => values.filter(Boolean);
