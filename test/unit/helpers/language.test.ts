import { describe, expect, it } from 'vitest';

import { toHomeAssistantLanguage } from '../../../src/helpers/language';

describe('toHomeAssistantLanguage', () => {
    it.each([
        ['en-US', 'en'],
        ['es-ES', 'es'],
        ['zh-CN', 'zh-Hans'],
        ['zh-TW', 'zh-Hant'],
        ['pt-BR', 'pt-BR'],
        ['de-DE', 'de'],
        ['fr', 'fr'],
        [undefined, 'en'],
        ['', 'en'],
        ['not a locale!', 'en'],
    ])('maps %s to %s', (locale, expected) => {
        expect(toHomeAssistantLanguage(locale)).toBe(expected);
    });
});
