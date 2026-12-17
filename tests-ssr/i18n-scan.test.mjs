// #274: the scanner that lists literal English strings (scripts/i18n-scan.mjs) finds the user-facing ones and ignores the rest,
// the baseline comparison reports new and stale entries, and the copies of the labels reader in the packages match the core.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare, scanAll, scanSource } from '../scripts/i18n-scan.mjs';

const svelte = (markup, script = '') => `<script lang="ts">\n${script}\n</script>\n${markup}`;
const find = (markup, script) => scanSource('x.svelte', svelte(markup, script));

describe('i18n scanner', () => {
	test('a *_CREDIT / *_CREDITS constant (a provider attribution shown verbatim) is not interface text', () => {
		assert.deepEqual(scanSource('x.ts', `const IMAGERY_CREDIT = 'Source: Esri, Vantor and the GIS User Community';\nconst MAP_CREDITS = ['Esri, HERE, Garmin'];\nexport const shown = () => 'Loading the map';`), ['Loading the map']);
	});

	test('finds attribute values on elements and label-ish props on components', () => {
		const got = find(`<button aria-label="Close dialog" title="Close">x</button><input placeholder="Search…" /><img alt="A cat" src="a.png" /><Button label="Save" ariaLabel="Open menu" /><Icon name="cross" />`);
		assert.deepEqual(got, ['A cat', 'Close', 'Close dialog', 'Open menu', 'Save', 'Search…']);
	});

	test('finds visible text, interpolated pieces and strings inside expressions', () => {
		const got = find(`<p>No results</p><span aria-label="Page {n}">{open ? 'Hide input' : 'Show input'}</span><b>{a} of {b}</b>`);
		assert.deepEqual(got, ['Hide input', 'No results', 'Page {}', 'Show input', 'of']);
	});

	test('finds strings passed to announce / toast helpers and assigned to announcement variables', () => {
		const got = find(`<button onclick={() => announce('Item moved')}>{icon}</button>`, `let live = $state(''); function f() { toast.show('Saved'); say(\`Moved \${n} cards\`); announcement = 'Cut cancelled'; const o = { message: 'Could not copy' }; }`);
		assert.deepEqual(got, ['Could not copy', 'Cut cancelled', 'Item moved', 'Moved {} cards', 'Saved']);
	});

	test('ignores DEFAULTS label objects, classes, ids, data attributes, icon names and test ids', () => {
		const got = find(
			`<div class="tr-box big" id="main" data-testid="Close button" data-x="Hello there" role="dialog" style="color: red"><Icon name="chevron-right" /><Button icon="cross" variant="minimal" size="sm" data-testid="Save it" /></div>`,
			`export const DEFAULTS = { close: 'Close', selected: (n: number) => \`\${n} selected\` }; const FR_LABELS = { a: 'Fermer ici' }; const x: MyLabels = { label: 'Nothing here' };`
		);
		assert.deepEqual(got, []);
	});

	test('ignores comments, <style>, code blocks, console messages and errors thrown for developers', () => {
		const got = find(
			`<!-- Say Hello to everyone -->\n<code>Escape</code><pre>Some code here</pre><style>.a::after { content: 'Hello world'; }</style>`,
			`// announce('A comment here')\n/** Sets the title: 'Close dialog' */\nfunction f() { console.warn('Something went wrong here'); throw new Error('Needs a title prop'); if (k === 'Escape') return; }`
		);
		assert.deepEqual(got, []);
	});

	test('ignores key combinations, also under a label-like key', () => {
		assert.deepEqual(scanSource('x.ts', `export const K = { heading: 'mod+shift+h', title: 'Ctrl+K opens it', label: 'alt+Enter' };`), ['Ctrl+K opens it']);
		assert.deepEqual(find(`<Button label="mod+k" shortcut="mod+shift+h" /><Button title="Press shift+k" />`), ['Press shift+k']);
	});

	test('a .ts helper: finds prose messages, ignores code-like strings and comparisons', () => {
		const got = scanSource('x.ts', `import a from 'some package';\nexport const msg = (n: number) => \`\${n} of \${n} selected\`;\nexport const css = (w: number) => \`width:\${w}px\`;\nexport function f(e: KeyboardEvent) { if (e.key === 'Escape') return 'chevron-left'; return 'Copied to the clipboard'; }\nexport const T = labelFor('X', 'k', 'Not scanned here yet');`);
		assert.deepEqual(got, ['Copied to the clipboard', '{} of {} selected']);
	});

	test('a .ts helper: text searched for in the input (patch syntax a parser reads) is not interface text', () => {
		const got = scanSource('x.ts', `export const binary = (row: string) => row.startsWith('Binary files ') || row.includes('No newline at end') || row.endsWith('Not a message');\nexport const shown = () => 'Binary files differ';`);
		assert.deepEqual(got, ['Binary files differ']);
	});

	test('a .ts helper: a LABELS array of words is scanned, a DEFAULTS object is not (the gap that hid password.ts)', () => {
		assert.deepEqual(scanSource('x.ts', `const LABELS = ['Too weak', 'Weak', 'Strong'] as const;`), ['Strong', 'Too weak', 'Weak'].sort());
		assert.deepEqual(scanSource('x.ts', `const LABELS = { weak: 'Weak words here' };\nconst P_DEFAULTS = { level: () => ['Weak', 'Fair'][0] };`), []);
	});

	test('a .ts helper: lone capitalised words are found as fallbacks, results and property values, not as comparisons, arguments or ids', () => {
		const got = scanSource('x.ts', [
			`const a = (o: any) => o.title ?? 'Notice'; const b = (o: any) => o.ok || 'OK';`,
			`const c = (k: boolean) => (k ? 'Ctrl' : 'Alt'); function d() { return 'Feature'; }`,
			`const GLYPHS = { escape: 'Esc', tab: 'Tab' }; const shape = { type: 'Polygon', kind: 'Feature', id: 'Point' };`,
			`const e = (k: string) => k === 'Shift' || ['Shift', 'Control'].includes(k); out.push('Control'); const f = labelFor('Pagination', 'x', 'Next');`
		].join('\n'));
		assert.deepEqual(got, ['Alt', 'Ctrl', 'Esc', 'Feature', 'Notice', 'OK', 'Tab']);
	});

	test('compare reports new strings and stale baseline entries', () => {
		const { added, stale } = compare({ 'a.svelte': ['One', 'Two'], 'b.svelte': ['Three'] }, { 'a.svelte': ['One', 'Gone'], 'c.svelte': ['Old'] });
		assert.deepEqual(added, [['a.svelte', 'Two'], ['b.svelte', 'Three']]);
		assert.deepEqual(stale, [['a.svelte', 'Gone'], ['c.svelte', 'Old']]);
	});

	test('the library sources match the baseline exactly (no new hard-coded string, no stale entry)', () => {
		const { added, stale } = compare(scanAll(), JSON.parse(readFileSync('scripts/i18n-baseline.json', 'utf8')));
		assert.deepEqual({ added, stale }, { added: [], stale: [] });
	});

	test('the converted components have no hard-coded strings left', () => {
		const found = scanAll();
		for (const f of ['src/lib/components/Breadcrumbs.svelte', 'src/lib/components/Dialog.svelte', 'src/lib/components/Pagination.svelte', 'src/lib/pagination.ts', 'packages/code/src/lib/MergeView.svelte', 'packages/chat/src/lib/ToolCall.svelte'])
			assert.equal(found[f], undefined, f);
	});
});

describe('labels reader copies', () => {
	const reader = (path) => readFileSync(path, 'utf8').match(/\/\/ <reader>\n[\s\S]*?\/\/ <\/reader>\n/)[0];
	test('every package carries a copy identical to the core reader', () => {
		const core = reader('src/lib/labels.ts');
		for (const p of ['charts', 'graph', 'map', 'code', 'markdown', 'chat', 'pdf']) assert.equal(reader(`packages/${p}/src/lib/labels.ts`), core, p);
	});
});
