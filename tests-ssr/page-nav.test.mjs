// #275: the Page / PageHeader nav line and setPageNav render on the server, with no inline style attribute and nothing that would break hydration.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render, Harness, Header;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	Harness = (await vite.ssrLoadModule('/src/harness/PageNavHarness.svelte')).default;
	Header = (await vite.ssrLoadModule('/src/lib/components/PageHeader.svelte')).default;
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const body = (props) => render(Harness, { props }).body;
const count = (s, needle) => s.split(needle).length - 1;

describe('page nav on the server', () => {
	for (const kind of ['Page', 'PageHeader']) {
		test(`${kind}: the nav prop renders above the title`, () => {
			const b = body({ kind, mode: 'prop' });
			assert.match(b, /<div class="nav[^"]*">[\s\S]*data-testid="own"[\s\S]*<\/div>[\s\S]*<h1/);
			assert.doesNotMatch(b, /\sstyle=/);
		});

		test(`${kind}: setPageNav's snippet renders once at level 1 and not at level 2`, () => {
			const b = body({ kind, mode: 'context' });
			assert.equal(count(b, 'data-testid="trail"'), 1);
			assert.match(b, /aria-label="Breadcrumb"/);
			assert.doesNotMatch(b, /\sstyle=/);
			assert.doesNotMatch(body({ kind, mode: 'context', level: 2 }), /data-testid="trail"/);
		});

		test(`${kind}: nav={null} opts out, and the prop beats the context`, () => {
			assert.doesNotMatch(body({ kind, mode: 'null' }), /data-testid="trail"|class="nav/);
			const b = body({ kind, mode: 'prop', both: true });
			assert.match(b, /data-testid="own"/);
			assert.doesNotMatch(b, /data-testid="trail"/);
		});
	}

	test('an empty context snippet renders an empty wrapper (collapsed by CSS)', () => {
		assert.match(body({ kind: 'Page', mode: 'empty' }), /<div class="nav[^"]*">(<!--[^>]*-->|\s)*<\/div>/);
	});

	test('a PageHeader with no layout renders no nav', () => {
		assert.doesNotMatch(render(Header, { props: { title: 'T' } }).body, /class="nav/);
	});

	test('a Page in a Dialog or Drawer does not inherit the nav', () => {
		for (const overlay of ['dialog', 'drawer']) {
			// one trail: the outer page's; the overlay's Page has none
			assert.equal(count(body({ kind: 'Page', mode: 'context', overlay }), 'data-testid="trail"'), 1, overlay);
		}
	});
});
