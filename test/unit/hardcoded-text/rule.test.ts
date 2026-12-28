/* eslint-disable no-template-curly-in-string -- the cases are source code */
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';

import { rule } from '../../../scripts/hardcoded-text/rule.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
    languageOptions: { parser: tseslint.parser as any },
});

const found = (...texts: string[]) =>
    texts.map((text) => ({ messageId: 'hardcoded', data: { text } }));

/** `code` inside a Lit template, without escaping it here */
const html = (markup: string) => `const t = html\`${markup}\`;`;

tester.run('no-hardcoded-text', rule as any, {
    valid: [
        html('<${tag} label=${this.label}>${x}</${tag}>'),
        "const a = { label: i18n('ha-x.label.name') };",
        "const a = { paletteLabel: 'ha-x.palette' && i18n('ha-x.palette') };",
        "const a = { label: '', placeholder: '255, 255, 255' };",
        'const a = { label: `${prefix}: ${name}` };',
        "const a = { label: function () { return this.name || i18n('x'); } };",
        'const a = { label: fromSomewhere };',
        "const a = { value: 'entity', type: 'str', labelStyle: 'node_label' };",
        "interface A { label: 'Name' }",
        "element.textContent = '';",
        "element.setAttribute('role', 'alert');",
        "element.className = 'Big red';",
        html('<div class="form-row">${this.label}</div>'),
        html('<i class="fa fa-times"></i> &times; (${count})'),
        html('<input type="${\'text\'}" aria-labelledby="name-label" />'),
        html('<!-- A comment --><style>a { color: red; }</style>'),
        {
            code: "const a = { label: 'msg.' };",
            options: [{ allow: [{ text: 'msg.' }] }],
        },
        {
            code: "const a = { label: 'common.env' };",
            options: [{ allow: [{ pattern: /^common\./ }] }],
        },
        {
            code: "const a = { label: 'Name' };",
            options: [{ allow: [{ file: 'src/a.ts', text: 'Name' }] }],
            filename: 'src/a.ts',
        },
    ],
    invalid: [
        { code: "const a = { label: 'Name' };", errors: found('Name') },
        {
            code: "const a = { paletteLabel: 'fire event' };",
            errors: found('fire event'),
        },
        {
            code: "const a = { 'placeholder': `Search` };",
            errors: found('Search'),
        },
        {
            code: "const a = { label: function () { if (x) { return 'one'; } return this.name || `tag: ${x}`; } };",
            errors: found('one', 'tag: ${}'),
        },
        {
            code: "const a = { paletteLabel: () => 'zone' };",
            errors: found('zone'),
        },
        {
            code: "const a = { outputLabels: ['matched', x ? 'other' : y] };",
            errors: found('matched', 'other'),
        },
        {
            code: "const a = { title: 'Output ' + (i + 1) };",
            errors: found('Output'),
        },
        {
            code: "let label; label = 'always sent';",
            errors: found('always sent'),
        },
        {
            code: "const placeholder = 'Type here';",
            errors: found('Type here'),
        },
        {
            code: "class A { @property() searchLabel = 'Search'; }",
            errors: found('Search'),
        },
        {
            code: "function f({ label = 'Value' }) {}",
            errors: found('Value'),
        },
        { code: "element.textContent = 'Saved';", errors: found('Saved') },
        {
            code: 'element.innerHTML = `<p>Sure? <b>${i18n("x")}</b></p>`;',
            errors: found('Sure?'),
        },
        {
            code: "element.setAttribute('aria-label', 'Close');",
            errors: found('Close'),
        },
        { code: "RED.notify('Bad URL: ' + host);", errors: found('Bad URL:') },
        { code: "notifyText('Sure');", errors: found('Sure') },
        {
            code: "new Option('Pick one', ''); document.createTextNode('Hi');",
            errors: found('Pick one', 'Hi'),
        },
        {
            code: html('<div><span>Delete ${name}?</span></div>'),
            errors: found('Delete ${}?'),
        },
        {
            code: html(
                '<input placeholder="Search" aria-label="Find" title=${"Tip"} .label=${x ?? "Name"} />',
            ),
            errors: found('Search', 'Find', 'Tip', 'Name'),
        },
        {
            code: html("<span>${on ? 'On' : html`<b>Off</b>`}</span>"),
            errors: found('On', 'Off'),
        },
        {
            code: "const a = { label: 'Name' };",
            options: [{ allow: [{ file: 'src/a.ts', text: 'Name' }] }],
            filename: 'src/b.ts',
            errors: found('Name'),
        },
    ],
});
