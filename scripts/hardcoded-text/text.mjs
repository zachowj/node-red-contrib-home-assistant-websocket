/** A string as the check reports and lists it */
export const normalize = (text) => text.replace(/\s+/g, ' ').trim();

/** Numbers, symbols and punctuation need no translation */
export const hasLetters = (text) => /\p{L}/u.test(text.replace(/\$\{\}/g, ''));
