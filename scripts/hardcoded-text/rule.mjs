import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readTemplate } from './html.mjs';
import { hasLetters, normalize } from './text.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** Names of properties and variables whose strings a user reads */
const TEXT_NAME =
    /^(\w*[lL]abels?|\w*[pP]laceholders?|title|text|helper|helperText|textContent|innerText|innerHTML)$/;
const HTML_NAME = 'innerHTML';
const TEXT_ATTRIBUTES = /^(.*label|.*placeholder|title|alt)$/;

const nameOf = (node) => {
    if (node?.type === 'MemberExpression') return nameOf(node.property);
    return node?.name ?? node?.value;
};

/**
 * Whether an entry of the lists covers a string
 * @param {{ file?: string, text?: string, pattern?: RegExp }} entry
 */
export const covers = (entry, file, text) =>
    (!entry.file || entry.file === file) &&
    (entry.pattern ? entry.pattern.test(text) : entry.text === text);

/**
 * The strings written in an expression. Variables and calls are not followed
 * @returns {[object, string][]} each with the node it is written in
 */
function literals(node) {
    switch (node?.type) {
        case 'Literal':
            return typeof node.value === 'string' ? [[node, node.value]] : [];
        case 'TemplateLiteral':
            return [
                [node, node.quasis.map((q) => q.value.cooked).join('${}')],
                ...node.expressions.flatMap(literals),
            ];
        case 'ConditionalExpression':
            return [node.consequent, node.alternate].flatMap(literals);
        case 'LogicalExpression':
            return node.operator === '&&'
                ? literals(node.right)
                : [node.left, node.right].flatMap(literals);
        case 'BinaryExpression':
            return node.operator === '+'
                ? [node.left, node.right].flatMap(literals)
                : [];
        case 'ArrayExpression':
            return node.elements.flatMap(literals);
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
        case 'TSNonNullExpression':
            return literals(node.expression);
        default:
            return [];
    }
}

/**
 * The rule. `onText` gets the text of each string it reports, which ESLint
 * only hands on inside the message
 * @param {(text: string) => void} [onText]
 */
export const createRule = (onText) => ({
    meta: {
        type: 'problem',
        docs: { description: 'editor text comes from the locale files' },
        schema: [
            {
                type: 'object',
                properties: { allow: { type: 'array' } },
                additionalProperties: false,
            },
        ],
        messages: {
            hardcoded:
                "Hardcoded editor text '{{text}}': use a locale.json string, or list it with a reason in scripts/hardcoded-text/exceptions.mjs.",
        },
    },
    create(context) {
        const allow = context.options[0]?.allow ?? [];
        const file = path
            .relative(root, path.resolve(root, context.filename))
            .replaceAll(path.sep, '/');
        /** The functions whose returns are text, and the text they return */
        const textFunctions = [];

        const report = (node, value) => {
            const text = normalize(value);
            if (!hasLetters(text)) return;
            if (allow.some((entry) => covers(entry, file, text))) return;
            onText?.(text);
            context.report({ node, messageId: 'hardcoded', data: { text } });
        };

        const reportMarkup = (node, quasis, expressions) => {
            const markup = quasis
                .map((q, index) =>
                    index
                        ? `__lit${index - 1}__${q.value.cooked}`
                        : q.value.cooked,
                )
                .join('');
            const read = readTemplate(markup);
            read.texts.forEach((text) => report(node, text));
            for (const index of read.expressions) {
                literals(expressions[index]).forEach((l) => report(...l));
            }
        };

        const check = (name, value) => {
            if (!value) return;
            if (name === HTML_NAME) {
                if (value.type === 'TemplateLiteral') {
                    reportMarkup(value, value.quasis, value.expressions);
                } else {
                    literals(value).forEach(([node, html]) =>
                        readTemplate(html).texts.forEach((text) =>
                            report(node, text),
                        ),
                    );
                }
            } else if (/FunctionExpression$/.test(value.type)) {
                if (value.body.type === 'BlockStatement') {
                    textFunctions.push(value);
                } else {
                    literals(value.body).forEach((l) => report(...l));
                }
            } else {
                literals(value).forEach((l) => report(...l));
            }
        };

        const checkNamed = (target, value) => {
            const name = nameOf(target);
            if (typeof name === 'string' && TEXT_NAME.test(name)) {
                check(name, value);
            }
        };

        return {
            Property: (node) =>
                !node.computed && checkNamed(node.key, node.value),
            PropertyDefinition: (node) => checkNamed(node.key, node.value),
            VariableDeclarator: (node) => checkNamed(node.id, node.init),
            AssignmentExpression: (node) => checkNamed(node.left, node.right),
            AssignmentPattern: (node) => checkNamed(node.left, node.right),
            ReturnStatement(node) {
                const owner = context.sourceCode
                    .getAncestors(node)
                    .findLast((a) => /Function/.test(a.type));
                if (textFunctions.includes(owner)) {
                    literals(node.argument).forEach((l) => report(...l));
                }
            },
            CallExpression(node) {
                const method = nameOf(node.callee);
                const [first, second] = node.arguments;
                if (
                    method === 'setAttribute' &&
                    TEXT_ATTRIBUTES.test(first?.value)
                ) {
                    check('text', second);
                } else if (method === 'insertAdjacentHTML') {
                    check(HTML_NAME, second);
                } else if (
                    method === 'createTextNode' ||
                    method === 'notifyText' ||
                    (method === 'notify' &&
                        nameOf(node.callee.object) === 'RED')
                ) {
                    check('text', first);
                }
            },
            NewExpression(node) {
                if (nameOf(node.callee) === 'Option') {
                    check('text', node.arguments[0]);
                }
            },
            TaggedTemplateExpression(node) {
                if (['html', 'svg'].includes(nameOf(node.tag))) {
                    reportMarkup(
                        node.quasi,
                        node.quasi.quasis,
                        node.quasi.expressions,
                    );
                }
            },
        };
    },
});

export const rule = createRule();
