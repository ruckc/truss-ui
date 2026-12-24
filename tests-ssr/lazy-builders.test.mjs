// #362: src/harness/components.ts is cut up per component for the docs site (scripts/lazy-builders.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// TS 7 ships no classic compiler API; this is the TS team's compatibility package
import ts from '@typescript/typescript6';
import { builderModule, lazyModule } from '../scripts/lazy-builders.mjs';

const src = readFileSync('src/harness/components.ts', 'utf8');

test('a piece holds the entry with the helpers and imports it uses, and nothing else', () => {
	const toy = [
		"import * as K from '#lib';", "import { heavy } from './heavy';", "import { a, b } from './ab';", "import './side.css';", '',
		'const one = () => two + 1; // heavy', 'const two = a;', 'const three = heavy;', "K.setup('x');", '',
		'export const builders: Record<string, any> = {', '	First: { component: K.First, props: () => ({ n: one() }) },', '	Second: {', '		component: K.Second, props: () => ({ x: three })', '	}', '};', ''
	].join('\n');
	const first = builderModule(toy, 'First');
	for (const has of ["from '#lib'", "from './ab'", "'./side.css'", 'const one', 'const two', "K.setup('x')", 'K.First']) assert.ok(first.includes(has), has);
	for (const not of ['./heavy', 'const three', 'K.Second']) assert.ok(!first.includes(not), not);
	assert.match(builderModule(toy, 'Second'), /from '\.\/heavy'/);
	assert.match(lazyModule(toy), /"Second": \(\) => import\("\.\/components\.ts\?builder=Second"\)/);
	assert.throws(() => builderModule(toy, 'Third'), /no builder for Third/);
	assert.throws(() => lazyModule('export const builders = {\n\t...more,\n};\n'), /cannot split/);
});

test('every builder has a piece, and no piece uses a name it does not have (one type-checker pass over all of them)', () => {
	const whole = ts.createSourceFile('components.ts', src, ts.ScriptTarget.Latest, true);
	const object = whole.statements.filter(ts.isVariableStatement).flatMap((s) => [...s.declarationList.declarations]).find((d) => d.name.text === 'builders').initializer;
	const names = object.properties.map((p) => p.name.text);
	assert.ok(names.length > 150);
	assert.deepEqual([...lazyModule(src).matchAll(/builder=([\w$]+)/g)].map((m) => m[1]), names);

	const files = new Map(names.map((n) => [`/pieces/${n}.ts`, builderModule(src, n)]));
	const problems = (extra = []) => {
		const all = new Map([...files, ...extra]);
		// imports are not followed (an imported name is there, whatever it is): only names that nothing declares are of interest
		const options = { noResolve: true, types: [], target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], strict: false, noEmit: true };
		const host = ts.createCompilerHost(options);
		const { getSourceFile, fileExists } = host;
		host.getSourceFile = (f, target, ...rest) => (all.has(f) ? ts.createSourceFile(f, all.get(f), target, true) : getSourceFile(f, target, ...rest));
		host.fileExists = (f) => all.has(f) || fileExists(f);
		const program = ts.createProgram([...all.keys()], options, host);
		const wrong = (d) => d.category === ts.DiagnosticCategory.Error && /^Cannot find (?:name|namespace)/.test(ts.flattenDiagnosticMessageText(d.messageText, ' '));
		return [...all.keys()].flatMap((f) => {
			const file = program.getSourceFile(f);
			return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file).filter(wrong)].map((d) => `${f}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
		});
	};
	assert.deepEqual(problems([['/pieces/broken.ts', "import { a } from './a';\nexport const x = [a, helper(), {} as Missing];"]]), ["/pieces/broken.ts: Cannot find name 'helper'.", "/pieces/broken.ts: Cannot find name 'Missing'."]);
});

test('light components do not pull in the heavy packages', () => {
	for (const name of ['Button', 'DataTable', 'Markdown', 'Tabs']) assert.doesNotMatch(builderModule(src, name), /truss-(code|ol|pdf|graph)'/, name);
});
