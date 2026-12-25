import path from 'node:path';

import ts from 'typescript';
import { expect, it } from 'vitest';

const packageDir = path.resolve(import.meta.dirname, '../..');
const srcDir = path.join(packageDir, 'src');
const entry = path.join(srcDir, 'index.ts');

/** `Component.property: Type` for each type a property uses and index.ts lacks. */
function missingTypes(): string[] {
    const { config } = ts.readConfigFile(
        path.join(packageDir, 'tsconfig.json'),
        ts.sys.readFile,
    );
    const { options } = ts.parseJsonConfigFileContent(
        config,
        ts.sys,
        packageDir,
    );
    const program = ts.createProgram([entry], options);
    const checker = program.getTypeChecker();
    const resolve = (symbol: ts.Symbol) =>
        symbol.flags & ts.SymbolFlags.Alias
            ? checker.getAliasedSymbol(symbol)
            : symbol;
    const index = checker.getSymbolAtLocation(program.getSourceFile(entry)!)!;
    const exported = new Set(checker.getExportsOfModule(index).map(resolve));

    const missing = new Set<string>();
    const isMissing = (symbol: ts.Symbol) =>
        !(symbol.flags & ts.SymbolFlags.TypeParameter) &&
        !exported.has(symbol) &&
        symbol.declarations?.some((declaration) =>
            path
                .normalize(declaration.getSourceFile().fileName)
                .startsWith(srcDir),
        );
    const isPublicProperty = (member: ts.ClassElement) =>
        ts.canHaveDecorators(member) &&
        ts
            .getDecorators(member)
            ?.some(({ expression }) =>
                /^property\(/.test(expression.getText()),
            );

    for (const component of exported) {
        const declaration = component.declarations?.find(ts.isClassDeclaration);
        for (const member of declaration?.members ?? []) {
            if (!isPublicProperty(member)) continue;
            const visit = (node: ts.Node): void => {
                // an accessor's body isn't public
                if (ts.isBlock(node)) return;
                if (ts.isTypeReferenceNode(node)) {
                    const symbol = checker.getSymbolAtLocation(node.typeName);
                    const type = symbol && resolve(symbol);
                    if (type && isMissing(type)) {
                        missing.add(
                            `${component.name}.${member.name?.getText()}: ${type.name}`,
                        );
                    }
                }
                ts.forEachChild(node, visit);
            };
            visit(member);
        }
    }
    return [...missing];
}

// Building the program can outlast the 5s default on a busy machine
it('index.ts exports every type a public property uses', () => {
    expect(missingTypes()).toEqual([]);
}, 60_000);
