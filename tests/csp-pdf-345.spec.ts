import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #345: the PDF viewer (pdf.js worker, canvas, text layer, links, annotations, a region and a quote highlight, fit width) raises no
// security-policy violation under the strict policy /__csp* is served with (src/hooks.server.ts): `style-src 'self' 'nonce-…'` without
// 'unsafe-inline', `script-src 'self' 'nonce-…'`, `worker-src 'self' blob:`, `connect-src 'self'`. pdf.js positions its text layer through
// the CSSOM (el.style.…), which style-src does not govern, and its fonts through the FontFace API.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
type Violation = { directive: string; file: string; sample: string };
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);

test('the PDF viewer under a strict CSP', async ({ browser }) => {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	try {
		await page.addInitScript(() => {
			(window as unknown as { __v: Violation[] }).__v = [];
			document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, sample: e.sample }));
		});
		await page.goto(`${base}/__csp-pdf/`);
		await expect(page.locator('.page[data-page="1"] .textLayer span').first()).toBeAttached({ timeout: 30_000 });
		await expect(page.locator('.page[data-page="1"] .canvas canvas')).toBeAttached();
		await expect(page.locator('.ann')).toHaveCount(5);
		// the text layer is placed: its first span sits inside the page, left of the middle
		const [pb, sb] = await Promise.all([page.locator('.page').boundingBox(), page.locator('.textLayer span').first().boundingBox()]);
		expect(sb!.x).toBeGreaterThan(pb!.x);
		expect(sb!.x).toBeLessThan(pb!.x + pb!.width / 2);
		const goTo = (t: unknown) => page.evaluate((t) => (window as unknown as { __pdf: { goTo: (t: unknown) => Promise<string> } }).__pdf.goTo(t), t);
		expect(await goTo({ page: 2, quote: 'termination clause' })).toBe('found');
		expect(await goTo({ page: 3, x: 70, y: 714, width: 140, height: 18 })).toBe('found');
		await expect(page.locator('.hl')).toHaveCount(1);
		await page.getByRole('radio', { name: 'Fit width' }).click();
		await page.getByRole('button', { name: 'Draw a box to annotate' }).click();
		await page.waitForTimeout(500);
		// SvelteKit's own #svelte-announcer (a style attribute set by the Svelte runtime after hydration, see the CSP docs page) is the one report
		// allowed; nothing comes from pdf.js (its prebundled module is pdfjs-dist.js) or the package
		const all = await violations(page);
		expect(all.filter((v) => !(v.directive === 'style-src-attr' && (v.file === '' || /\.vite\/deps\/runtime-/.test(v.file))))).toEqual([]);
		expect(all.length).toBeLessThanOrEqual(1);
	} finally {
		await ctx.close();
	}
});
