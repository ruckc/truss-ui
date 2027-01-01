// #284: the scroll containers of the side packages take their tab stop in the browser, after they are measured. The server markup carries no tabindex, role or name on them (no hydration
// mismatch, and no tab stop on a container that turns out to fit), and no inline style.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render;
const load = async (p) => (await vite.ssrLoadModule(p)).default;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const SRC = 'a very long line '.repeat(30);
/** The opening tag of the first element matching `re`. */
const tag = (html, re) => html.match(re)?.[0] ?? '';

describe('scroll containers on the server', () => {
	test('CodeBlock <pre>: no tabindex, role or aria-label', async () => {
		const b = render(await load('/packages/code/src/lib/CodeBlock.svelte'), { props: { code: SRC, language: 'sql', maxHeight: 60 } }).body;
		const pre = tag(b, /<pre[^>]*class="[^"]*\bcb\b[^"]*"[^>]*>/);
		assert.ok(pre, 'the block renders');
		assert.doesNotMatch(pre, /tabindex|role=|aria-label/);
		assert.doesNotMatch(b, /\sstyle=/);
	});

	test('PatchText <pre>: no tabindex, role or aria-label', async () => {
		const b = render(await load('/packages/code/src/lib/PatchText.svelte'), { props: { text: '--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n', maxHeight: 60 } }).body;
		const pre = tag(b, /<pre[^>]*class="[^"]*\bpt\b[^"]*"[^>]*>/);
		assert.ok(pre, 'the patch renders');
		assert.doesNotMatch(pre, /tabindex|role=|aria-label/);
		assert.doesNotMatch(b, /\sstyle=/);
	});

	test('MergeView result region: named in the client only (the versions region is the keyboard entry point and keeps its tab stop)', async () => {
		const b = render(await load('/packages/code/src/lib/MergeView.svelte'), { props: { base: 'a\nb\n', ours: 'a\nx\n', theirs: 'a\ny\n' } }).body;
		for (const re of [/<div[^>]*class="[^"]*\bresult\b[^"]*"[^>]*>/]) {
			const el = tag(b, re);
			assert.ok(el, `${re} renders`);
			assert.doesNotMatch(el, /tabindex|role=|aria-label/);
		}
		assert.match(tag(b, /<div[^>]*class="[^"]*\bscroll\b[^"]*"[^>]*>/), /tabindex="0"/);
	});

	test('Markdown code fence and table: no tabindex, role or aria-label on the scrollers', async () => {
		const b = render(await load('/packages/markdown/src/lib/Markdown.svelte'), { props: { text: '```ts\nconst a = 1;\n```\n\n| A | B |\n|:--|--:|\n| 1 | 2 |\n' } }).body;
		const pre = tag(b, /<pre[^>]*>/);
		const table = tag(b, /<div[^>]*class="[^"]*\btable\b[^"]*"[^>]*>/);
		assert.ok(pre && table, 'both render');
		assert.doesNotMatch(pre, /tabindex|role=|aria-label/);
		assert.doesNotMatch(table, /tabindex|role=|aria-label/);
	});

	test('chart: the legend and body render, the table view (client state) is not in the markup', async () => {
		const b = render(await load('/packages/charts/src/lib/BarChart.svelte'), { props: { categories: ['a', 'b'], series: [{ name: 'S1', values: [1, 2] }, { name: 'S2', values: [2, 1] }] } }).body;
		assert.match(b, /class="legend/);
		assert.doesNotMatch(b, /class="tbl/);
	});

	test('ChatThread log and ToolCall output: no tabindex', async () => {
		const t = render(await load('/src/harness/ChatThreadHarness.svelte'), { props: { count: 3 } }).body;
		const log = tag(t, /<div[^>]*role="log"[^>]*>/);
		assert.ok(log, 'the log renders');
		assert.doesNotMatch(log, /tabindex/);
		assert.match(log, /aria-label=/, 'the log keeps its own name and role');
		const c = render(await load('/packages/chat/src/lib/ToolCall.svelte'), { props: { name: 'Read', status: 'completed', input: { a: 1 }, output: 'ok', mode: 'inline', open: true } }).body;
		for (const p of c.match(/<pre[^>]*>/g) ?? []) assert.doesNotMatch(p, /tabindex|role=|aria-label/);
		assert.doesNotMatch(tag(c, /<div[^>]*class="[^"]*\bdetails\b[^"]*"[^>]*>/), /tabindex/);
	});

	test('core Table wrapper: no tabindex or role on the server, the caption is still there', async () => {
		const b = render(await load('/src/harness/TableHarness.svelte'), { props: { caption: 'Runs', rows: 3 } }).body;
		const wrap = tag(b, /<div[^>]*class="[^"]*\bwrap\b[^"]*"[^>]*>/);
		assert.ok(wrap, 'the wrapper renders');
		assert.doesNotMatch(wrap, /tabindex|role=|aria-label/);
		assert.match(b, /<caption[^>]*>Runs<\/caption>/);
	});
});
