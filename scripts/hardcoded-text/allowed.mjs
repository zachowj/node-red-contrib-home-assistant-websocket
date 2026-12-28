import { EXCEPTIONS } from './exceptions.mjs';
import { TEMPORARY_07 } from './temporary-07.mjs';
import { TEMPORARY_08 } from './temporary-08.mjs';

/** Everything the check lets through */
export const ALLOWED = [
    ...EXCEPTIONS,
    ...[...TEMPORARY_07, ...TEMPORARY_08].map(([file, text]) => ({
        file,
        text,
    })),
];
