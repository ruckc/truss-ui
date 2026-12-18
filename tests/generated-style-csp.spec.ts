import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// GeneratedStyle is the one component that renders a <style> element, and it carries the CSP nonce (#251). Since #341 an SsrStyle gives it css
// on the server only (an empty GeneratedStyle renders nothing), so in the browser it is mounted here directly, for the core and every companion
// package's copy (each with its own csp.ts), with the nonce from each source: none, the <meta> tag in <head> (name/content or property/nonce),
// configureCsp, and setCspNonce.

const PKGS = ['core', 'charts', 'code', 'graph', 'map'] as const;
const CSS = '.gen-style-probe{color:rgb(1, 2, 3)}';

/** Adds a `<meta>` to `<head>` for the duration of `fn`. */
async function withMeta(page: Page, attrs: Record<string, string> | null, fn: () => Promise<void>) {
	if (attrs) await page.evaluate((a) => {
		const m = document.createElement('meta');
		for (const [k, v] of Object.entries(a)) m.setAttribute(k, v);
		m.dataset.genStyleTest = '';
		document.head.append(m);
	}, attrs);
	try {
		await fn();
	} finally {
		await page.evaluate(() => document.head.querySelectorAll('meta[data-gen-style-test]').forEach((m) => m.remove()));
	}
}

const style = (page: Page) =>
	page.locator('#stage .gen-style style').evaluate((s: HTMLStyleElement) => ({ text: s.textContent, nonce: s.nonce, attr: s.hasAttribute('nonce'), applies: s.sheet?.cssRules.length ?? 0 }));

for (const pkg of PKGS) {
	test.describe(`GeneratedStyle (${pkg})`, () => {
		test('renders the css without a nonce when there is none', async ({ h }) => {
			await withMeta(h.page, null, async () => {
				await h.mount('GeneratedStyle', { pkg, css: CSS });
				const s = await style(h.page);
				expect(s.text).toBe(CSS);
				expect(s.attr).toBe(false);
				expect(s.nonce).toBe('');
				expect(s.applies).toBe(1);
			});
		});

		test('renders no <style> while the css is empty (what an SsrStyle mounts in the browser)', async ({ h }) => {
			await h.mount('GeneratedStyle', { pkg, css: '' });
			await expect(h.page.locator('#stage .gen-style')).toBeAttached();
			await expect(h.page.locator('#stage .gen-style style')).toHaveCount(0);
		});

		test('takes the nonce from <meta name="csp-nonce" content> in <head>', async ({ h }) => {
			await withMeta(h.page, { name: 'csp-nonce', content: 'meta-content' }, async () => {
				await h.mount('GeneratedStyle', { pkg, css: CSS });
				const s = await style(h.page);
				expect(s.text).toBe(CSS);
				expect(s.nonce).toBe('meta-content');
			});
		});

		test('takes the nonce from <meta property="csp-nonce" nonce> in <head>', async ({ h }) => {
			await withMeta(h.page, { property: 'csp-nonce', nonce: 'meta-nonce' }, async () => {
				await h.mount('GeneratedStyle', { pkg, css: CSS });
				const s = await style(h.page);
				expect(s.text).toBe(CSS);
				expect(s.nonce).toBe('meta-nonce');
			});
		});

		test('configureCsp and then setCspNonce take precedence over the meta tag', async ({ h }) => {
			await withMeta(h.page, { name: 'csp-nonce', content: 'meta-content' }, async () => {
				await h.mount('GeneratedStyle', { pkg, css: CSS, ambient: 'app-wide' });
				expect((await style(h.page)).nonce).toBe('app-wide');
				await h.mount('GeneratedStyle', { pkg, css: CSS, ambient: 'app-wide', nonce: 'per-request' });
				expect((await style(h.page)).nonce).toBe('per-request');
				await h.clear();
			});
			// unmounting restores the default (no configureCsp nonce left behind)
			await h.mount('GeneratedStyle', { pkg, css: CSS });
			expect((await style(h.page)).attr).toBe(false);
		});
	});
}

test('a meta tag outside <head> is not looked up (#341: no document-wide scan)', async ({ h }) => {
	await h.page.evaluate(() => {
		const m = document.createElement('meta');
		m.setAttribute('name', 'csp-nonce');
		m.setAttribute('content', 'in-body');
		m.id = 'gen-style-body-meta';
		document.body.append(m);
	});
	try {
		for (const pkg of PKGS) {
			await h.mount('GeneratedStyle', { pkg, css: CSS });
			expect((await style(h.page)).attr, pkg).toBe(false);
		}
	} finally {
		await h.page.evaluate(() => document.getElementById('gen-style-body-meta')?.remove());
	}
});

test('css with & or < is written as it is in the browser too, with the nonce, and nothing in it ends the element (#394)', async ({ h }) => {
	const nested = '.gen-style-probe{color:rgb(1, 2, 3);& b{color:rgb(4, 5, 6)}}';
	const styles = () => h.page.locator('#stage .gen-style style').evaluateAll((all: HTMLStyleElement[]) => all.map((s) => ({ text: s.textContent, nonce: s.nonce, rules: s.sheet?.cssRules.length ?? 0 })));
	await h.mount('GeneratedStyle', { pkg: 'core', css: nested, ambient: 'n&"1' }, { bind: ['css'] });
	expect(await styles()).toEqual([{ text: nested, nonce: 'n&"1', rules: 1 }]);
	await h.set('css', '@media (1px < width){.gen-style-probe{color:red}}.x{content:"</style><b>"}');
	await expect.poll(styles).toEqual([{ text: '@media (1px < width){.gen-style-probe{color:red}}.x{content:"<\\/style><b>"}', nonce: 'n&"1', rules: 2 }]);
	await expect(h.page.locator('#stage .gen-style b')).toHaveCount(0);
	// plain css again, then none
	await h.set('css', CSS);
	await expect.poll(styles).toEqual([{ text: CSS, nonce: 'n&"1', rules: 1 }]);
	await h.set('css', '');
	await expect.poll(styles).toEqual([]);
	await h.mount('GeneratedStyle', { pkg: 'core', css: nested });
	expect((await styles())[0].nonce).toBe('');
});
