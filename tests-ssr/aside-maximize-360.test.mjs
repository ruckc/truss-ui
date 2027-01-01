// #360: Shell's asideMaximized on the server. The server cannot know the viewport, so the maximized layout is a media-gated rule: a phone paints
// the normal markup, a wide screen the takeover, both before hydration. main is never inert (a dialog declared in it must stay usable).
//   node --test tests-ssr/aside-maximize-360.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, render, K, createRawSnippet;
const snip = (s) => createRawSnippet(() => ({ render: () => s }));

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ createRawSnippet } = await vite.ssrLoadModule('svelte'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const shell = (props) => render(K.Shell, { props: { children: snip('<p>Page</p>'), aside: snip('<p>Chat</p>'), ...props } }).body;

describe('Shell asideMaximized on the server', () => {
	test('flag set: the root is marked, the rule is gated by min-width breakpoint+1, main is not inert, the skip link targets the aside', () => {
		const html = shell({ asideMaximized: true, breakpoint: 900 });
		assert.match(html, /<div class="shell[^"]*"[^>]*data-aside-maximized="true"/);
		const css = html.match(/<style[^>]*>([^<]*data-aside-maximized="true"[^<]*)<\/style>/)?.[1];
		assert.ok(css, 'a generated style with the maximized rule');
		// the exact complement of narrow's (max-width: breakpoint), so no width falls between the two (fractional widths under zoom)
		assert.match(css, /^@media not all and \(max-width:900px\)\{/);
		assert.match(css, /grid-template-columns:auto minmax\(0,1fr\) var\(--aside-w\)/);
		assert.match(css, />\.as\{grid-column:2 \/ -1;grid-row:2;/);
		assert.match(css, />main\{visibility:hidden\}/);
		const main = html.match(/<main[^>]*>/)[0];
		assert.doesNotMatch(main, /\sinert/);
		assert.doesNotMatch(main, /\shidden/);
		const asideId = html.match(/<aside[^>]*\sid="([^"]+)"/)?.[1];
		assert.ok(asideId);
		assert.match(html, new RegExp(`<a[^>]*class="skip[^"]*"[^>]*href="#${asideId}"|<a[^>]*href="#${asideId}"[^>]*class="skip`));
		assert.match(html, /<aside[^>]*tabindex="-1"/);
		assert.doesNotMatch(html, /role="separator"/);
	});

	test('flag off, no aside, or the aside closed: the root is not marked, main is the skip target, and no rule is emitted', () => {
		for (const props of [{}, { asideMaximized: true, aside: undefined }, { asideMaximized: true, asideOpen: false }]) {
			const html = shell(props);
			assert.match(html, /<div class="shell[^"]*"[^>]*data-aside-maximized="false"/);
			assert.match(html, /href="#tr-main"/);
			// a rule that could never match (the root is not marked) is not sent
			assert.doesNotMatch(html, /<style[^>]*>[^<]*data-aside-maximized/, JSON.stringify(props));
		}
		const html = shell({});
		assert.doesNotMatch(html, /<style[^>]*>[^<]*data-aside-maximized/);
		assert.match(html, /role="separator"/);
	});

	test('AppShell forwards it', () => {
		const html = render(K.AppShell, { props: { children: snip('<p>Page</p>'), aside: snip('<p>Chat</p>'), asideMaximized: true, asideLabel: 'Conversation', hosts: false } }).body;
		assert.match(html, /data-aside-maximized="true"/);
		assert.match(html, /<aside[^>]*aria-label="Conversation"/);
		assert.match(html, /@media not all and \(max-width:840px\)/);
	});

	test('a fractional breakpoint is used as is, not rounded', () => {
		assert.match(shell({ asideMaximized: true, breakpoint: 839.5 }), /@media not all and \(max-width:839\.5px\)\{/);
	});
});
