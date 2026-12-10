import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #341: thousands of coloured Tags (or ItemList rows with tags) froze the main thread. Two things scaled with the page:
// - every SsrStyle also rendered its `<style>` in the browser, one stylesheet per instance, and Blink matches every element against every sheet;
// - every generated `<style>` looked up the CSP meta tag with a document-wide querySelector, which walks the whole DOM when there is no such tag.
// Measured on a dev build (Chromium, this suite's machine), 3,000 tags: mount 669 -> 304 ms, recolour 467 -> 167 ms; an ItemList of 3,000 rows
// with two tags each: mount 1546 -> 650 ms; a server-rendered 3,000-row list: hydrated at 3442 -> 2218 ms from navigation start (the same as with uncoloured tags);
// the hydration itself is now about 2 s of that.
// The budgets are several times the fixed numbers; the counts are what a regression would change outright. On CI or under coverage
// (instrumented code on a shared runner, about 10x slower) the time budgets get a x4 allowance: there the counts are the real guard.
const SLOW = process.env.CI || process.env.COVERAGE === '1' ? 4 : 1;

const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** Mounts, recolours every tag, toggles a prop on every row; returns the timings and what the mount did to the document. */
async function run(page: Page, kind: 'tags' | 'list', count: number) {
	return page.evaluate(
		async ([kind, count, frames]) => {
			const settle = new Function(`return (${frames})()`) as () => Promise<void>;
			const h = (window as any).__h;
			// count document-wide lookups made while mounting: one per instance is the quadratic pattern #341 removed
			const qs = Document.prototype.querySelector;
			let lookups = 0;
			Document.prototype.querySelector = function (this: Document, s: string) { lookups++; return qs.call(this, s); } as typeof qs;
			let t = performance.now();
			try {
				await h.mount('ManyTags', { kind, count });
				await settle();
			} finally {
				Document.prototype.querySelector = qs;
			}
			const mount = performance.now() - t;
			const styles = document.querySelectorAll('#stage style').length;
			const colored = document.querySelectorAll('#stage .tag[data-color]').length;
			const first = getComputedStyle(document.querySelector('#stage .tag[data-color]')!).getPropertyValue('--chip-c').trim();
			t = performance.now();
			h.set('gen', 1);
			await settle();
			const update = performance.now() - t;
			const after = getComputedStyle(document.querySelector('#stage .tag[data-color]')!).getPropertyValue('--chip-c').trim();
			t = performance.now();
			h.set('dense', true);
			await settle();
			const toggle = performance.now() - t;
			return { mount, update, toggle, styles, colored, lookups, first, after };
		},
		[kind, count, frames.toString()] as const
	);
}

async function hydrate(browser: Browser, n: number) {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	try {
		const page = await ctx.newPage();
		const html = await (await page.request.get(`/__ssr-many-tags?n=${n}`)).text();
		const server = html.match(/<style[ >][^<]*\[data-sv=/g)?.length ?? 0;
		await page.goto(`/__ssr-many-tags?n=${n}`);
		await page.waitForFunction(() => document.documentElement.dataset.hydrated, null, { timeout: 60_000 });
		await page.evaluate(frames);
		return await page.evaluate(async ([server, frames]) => {
			const settle = new Function(`return (${frames})()`) as () => Promise<void>;
			const hydrated = Number(document.documentElement.dataset.hydrated);
			const loaded = Number(document.documentElement.dataset.loaded);
			const before = getComputedStyle(document.querySelector('.tag[data-color]')!).getPropertyValue('--chip-c').trim();
			const t = performance.now();
			(window as any).__bump();
			await settle();
			return { server, hydrated, hydration: hydrated - loaded, update: performance.now() - t, styles: document.querySelectorAll('body style').length, before };
		}, [server, frames.toString()] as const);
	} finally {
		await ctx.close();
	}
}

test.describe('#341 thousands of coloured tags', () => {
	test.describe.configure({ mode: 'serial' });
	test.setTimeout(120_000);

	test('3,000 coloured tags mount and recolour without a stylesheet or a document scan per tag', async ({ h }) => {
		const r = await run(h.page, 'tags', 3000);
		console.log(`#341 tags n=3000: mount ${r.mount.toFixed(0)}ms, update ${r.update.toFixed(0)}ms, lookups ${r.lookups}, <style> ${r.styles}`);
		expect(r.colored).toBe(3000);
		// the colour still arrives (through the CSSOM) and still follows the prop
		expect(r.first).toBe('#e11d48');
		expect(r.after).not.toBe(r.first);
		expect(r.styles, 'no per-instance <style> in the browser').toBe(0);
		expect(r.lookups, 'document-wide querySelector calls while mounting').toBeLessThan(50);
		expect(r.mount, 'mount').toBeLessThan(2500 * SLOW);
		expect(r.update, 'recolour every tag').toBeLessThan(1500 * SLOW);
	});

	test('an ItemList of 3,000 rows with meta tags mounts, recolours and toggles within budget', async ({ h }) => {
		const r = await run(h.page, 'list', 3000);
		console.log(`#341 list n=3000: mount ${r.mount.toFixed(0)}ms, update ${r.update.toFixed(0)}ms, toggle ${r.toggle.toFixed(0)}ms, lookups ${r.lookups}, <style> ${r.styles}`);
		expect(r.styles).toBe(0);
		expect(r.lookups).toBeLessThan(50);
		expect(r.mount).toBeLessThan(4000 * SLOW);
		expect(r.update).toBeLessThan(1500 * SLOW);
		expect(r.toggle).toBeLessThan(1500 * SLOW);
	});

	test('a server-rendered list of 3,000 coloured tags paints from its <style> rules, then hydrates without them', async ({ browser }) => {
		const r = await hydrate(browser, 3000);
		console.log(`#341 ssr n=3000: hydrated at ${r.hydrated.toFixed(0)}ms (hydration ${r.hydration.toFixed(0)}ms), update ${r.update.toFixed(0)}ms, server <style> ${r.server}, after ${r.styles}`);
		// first paint: one rule per coloured tag in the server markup (CSP-safe, no style= attributes)
		expect(r.server).toBeGreaterThanOrEqual(3000);
		// hydration drops them, and the CSSOM values keep the colour
		expect(r.styles).toBe(0);
		expect(r.before).toBe('#e11d48');
		// The budget covers only the hydration: onMount minus the route's load, which runs once every module has arrived. That takes
		// 1.9-2.2 s locally, and 2-4.3 s on one core with a second worker. Timed from navigation start, the number also included the dev
		// server's ~460 uncached modules, loaded and run over a 3,000-row document. That came to 17-34 s on
		// one core and 30-52 s on CI. It swings with the other worker and the runner, not with this page, which is what broke the old
		// 12 s x4 budget. The number from navigation start is still logged above.
		expect(r.hydration, 'hydration, without loading the modules').toBeGreaterThan(0);
		expect(r.hydration, 'hydration, without loading the modules').toBeLessThan(8_000 * SLOW);
		expect(r.update).toBeLessThan(1500 * SLOW);
	});
});
