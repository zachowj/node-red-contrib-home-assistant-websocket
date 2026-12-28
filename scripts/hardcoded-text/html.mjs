import * as cheerio from 'cheerio';

import { hasLetters, normalize } from './text.mjs';

/** The attributes, and Lit properties, that a user reads */
const TEXT_ATTRIBUTE =
    /^\.?([\w-]*label|[\w-]*placeholder|title|alt|helper(-?text)?)$/i;

const BUTTON_TYPES = ['button', 'submit', 'reset'];

/** What data-i18n translates: `key` is the content, `[name]key` an attribute */
function translated(element) {
    const targets = (element.attribs['data-i18n'] ?? '')
        .split(';')
        .filter(Boolean)
        .map((part) => /^\s*\[([^\]]+)\]/.exec(part)?.[1].toLowerCase() ?? '');
    return {
        content: targets.some((t) => ['', 'html', 'text'].includes(t)),
        attributes: new Set(targets),
    };
}

/** Every text and text attribute of `html`, translated or not */
function walk(html, report) {
    const visit = (node, isTranslated) => {
        if (node.type === 'text') {
            if (!isTranslated) report(node.data);
            return;
        }
        if (node.type === 'tag') {
            const { content, attributes } = translated(node);
            const isButton =
                node.name === 'input' &&
                BUTTON_TYPES.includes(node.attribs.type);
            for (const [name, value] of Object.entries(node.attribs)) {
                const isText =
                    TEXT_ATTRIBUTE.test(name) || (isButton && name === 'value');
                if (isText && !attributes.has(name)) report(value, name);
            }
            isTranslated ||= content;
        } else if (node.type !== 'root') {
            // comments, scripts and styles
            return;
        }
        node.children.forEach((child) => visit(child, isTranslated));
    };
    visit(cheerio.load(html, null, false).root()[0], false);
}

/**
 * The text a user would read in `html` that no data-i18n replaces
 * @returns {{ text: string, attribute?: string }[]}
 */
export function findHtmlText(html) {
    const found = [];
    walk(html, (value, attribute) => {
        const text = normalize(value);
        if (hasLetters(text)) found.push({ text, attribute });
    });
    return found;
}

/**
 * The parts of a Lit template that a user reads
 * @param {string} html the template with `__lit0__`... for its expressions
 * @returns the strings written in it, and the numbers of the expressions that
 * sit where their value is read
 */
export function readTemplate(html) {
    const texts = [];
    const expressions = new Set();
    // an expression for a tag name, as static-html allows
    const markup = html.replace(/(<\/?)__lit\d+__/g, '$1x-lit');
    walk(markup, (value) => {
        const text = normalize(
            value.replace(/__lit(\d+)__/g, (_, index) => {
                expressions.add(Number(index));
                return '${}';
            }),
        );
        if (hasLetters(text)) texts.push(text);
    });
    return { texts, expressions };
}
