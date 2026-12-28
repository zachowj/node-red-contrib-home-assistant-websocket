const OBJECT_ID_PATTERN = /^[a-z0-9_]+$/;

// Blank is valid: Home Assistant then derives the entity ID from the friendly
// name. Only an empty string is blank; whitespace is invalid.
export const isValidObjectId = (value: string) =>
    value === '' || OBJECT_ID_PATTERN.test(value);

// Close to Home Assistant's slugify, for a placeholder only
export const slugify = (text: string) =>
    text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['"]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
