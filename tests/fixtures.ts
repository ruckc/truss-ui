import { test as base, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { CoverageReport } from 'monocart-coverage-reports';
import type { Combo } from '../src/harness/combos';

const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const VIEWPORT = { width: 1100, height: 900 };

/** Console noise that is expected (intentionally broken image URLs, favicon, sandboxed network). */
const IGNORE = [/willReadFrequently/, /Failed to load resource/, /favicon/, /ERR_CONNECTION/, /ERR_NAME_NOT_RESOLVED/, /ResizeObserver loop/, /net::ERR/, /GPU stall due to ReadPixels/];

const COVERAGE = process.env.COVERAGE === '1';

/** V8 coverage of the library source, mapped back to the original files through Vite's inline source maps. */
export function coverageReport(name: string) {
	const mcr = new CoverageReport({
		name,
		outputDir: `coverage/raw/${name}`,
		reports: ['raw'],
		// only what the browser loaded from the dev server's library sources
		entryFilter: (e) => /\/(src|packages\/[^/]+\/src)\/lib\//.test(e.url) && !/node_modules|\/@vite\/|\/@fs\/.*node_modules/.test(e.url),
		sourceFilter: (p) => /(^|\/)(src|packages\/[^/]+\/src)\/lib\//.test(p) && !p.includes('node_modules')
	});
	// Each dev server stamps its optimized-dependency imports with its own hash (`?v=c6ae5ee2`), so the same module arrives
	// from different workers / CI shards as different sources, and the merge keeps one source's counts instead of adding
	// them up. Replace the hash with a fixed one of the same length: the sources become identical and no offset moves.
	const add = mcr.add.bind(mcr);
	type Entry = { source?: unknown; [k: string]: unknown };
	mcr.add = (entries) => add(([] as Entry[]).concat(entries as Entry[]).map((e) => (typeof e?.source === 'string' ? { ...e, source: e.source.replace(/([?&]v=)[0-9a-f]{8}\b/g, '$100000000') } : e)) as unknown as typeof entries);
	return mcr;
}

/** `timeOrigin` identifies the harness document: it changes when the page reloads or navigates away. */
type Shared = { page: Page; errors: string[]; warnings: string[]; timeOrigin?: number };

export class Harness {
	constructor(private shared: Shared) {}
	get page() { return this.shared.page; }
	get errors() { return this.shared.errors; }
	get warnings() { return this.shared.warnings; }
	get stage(): Locator { return this.page.locator('#stage'); }

	/** Mount a component in a given prop combination (see src/harness/specs.ts). */
	async mount(name: string, combo: Combo = {}, opts: { width?: number; props?: Record<string, unknown>; bind?: string[]; fns?: Record<string, string>; omit?: string[] } = {}) {
		this.errors.length = 0;
		this.warnings.length = 0;
		await this.page.evaluate(([n, c, o]) => (window as any).__h.mount(n, c, o), [name, combo, opts] as const);
	}
	/** Write a prop that was bound with the `bind` mount option, so the component re-renders with the new value. */
	async set(key: string, value: unknown) { await this.page.evaluate(([k, v]) => (window as any).__h.set(k, v), [key, value] as const); }
	async clear() { await this.page.evaluate(() => (window as any).__h.clear()); }
	/** Unmount and restore the stage's default styling and the theme (called after every test). */
	async reset() { await this.page.evaluate(() => (window as any).__h.reset()); }
	/** Values bound by the component and callbacks it fired since mounting. */
	async state(): Promise<{ vals: Record<string, any>; events: { name: string; args: unknown[] }[] }> {
		return this.page.evaluate(() => (window as any).__h.state());
	}
	async val(key: string) { return (await this.state()).vals[key]; }
	async events(name?: string) { const e = (await this.state()).events; return name ? e.filter((x) => x.name === name) : e; }
	/** Structure + accessibility invariants for whatever is mounted; returns the violations. */
	async audit(): Promise<string[]> { return this.page.evaluate(() => (window as any).__h.audit()); }
	async theme(t: 'light' | 'dark' | 'system') { await this.page.evaluate((x) => (window as any).__h.theme(x), t); }
	/** Call a pure function from src/lib inside the page (dates, durations, colours, routing…). */
	async lib<T = any>(path: string, ...args: unknown[]): Promise<T> {
		return this.page.evaluate(([p, a]) => { const [mod, fn] = (p as string).split('.'); return (window as any).__h.lib[mod][fn](...(a as unknown[])); }, [path, args] as const);
	}
	/** A short pause for debounced/async widgets. */
	async settle(ms = 60) { await this.page.waitForTimeout(ms); }
}

async function open(browser: Browser): Promise<Shared> {
	const ctx = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT });
	const page = await ctx.newPage();
	const errors: string[] = [];
	const warnings: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (m) => {
		const t = m.text();
		if (IGNORE.some((r) => r.test(t))) return;
		if (m.type() === 'error') errors.push(`console.error: ${t}`);
		else if (m.type() === 'warning') warnings.push(`console.warn: ${t}`);
	});
	if (COVERAGE) await page.coverage.startJSCoverage({ resetOnNavigation: false });
	await page.goto(`${BASE}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	return { page, errors, warnings, timeOrigin: await page.evaluate(() => performance.timeOrigin) };
}

export const test = base.extend<{ h: Harness }, { shared: Shared }>({
	// One browser page per worker: switching components is a function call, not a navigation
	shared: [async ({ browser }, use, workerInfo) => {
		const s = await open(browser);
		await use(s);
		if (COVERAGE) {
			const entries = await s.page.coverage.stopJSCoverage();
			const shard = process.env.COVERAGE_SHARD ?? 'local';
			const mcr = coverageReport(`${shard}-w${workerInfo.workerIndex}-p${process.pid}`);
			await mcr.add(entries);
			await mcr.generate();
		}
		await s.page.context().close();
	}, { scope: 'worker' }],
	h: async ({ shared }, use, info) => {
		const h = new Harness(shared);
		await use(h);
		// The shared page must stay one document for the whole worker: a reload or a navigation away throws out the
		// V8 coverage recorded so far, so whichever worker ran that test lost its counts and the per-file floor
		// failed on files whose tests had passed. Undo a test's stubs in place instead (see app-plumbing-208).
		const origin = await shared.page.evaluate(() => performance.timeOrigin).catch(() => undefined);
		if (origin !== shared.timeOrigin) {
			// put the next test on a working harness document either way, then report it (unless the test already failed)
			await shared.page.goto(`${BASE}/__harness`);
			await shared.page.locator('#stage[data-ready="true"]').waitFor();
			shared.timeOrigin = await shared.page.evaluate(() => performance.timeOrigin);
			if (info.status === info.expectedStatus) throw new Error('The test reloaded or navigated the shared harness page; restore what it changed in place instead.');
		}
		// Every test that uses the harness implicitly asserts a clean console
		if (info.status === info.expectedStatus) {
			if (shared.errors.length) throw new Error(`Console/page errors:\n${shared.errors.join('\n')}`);
			if (shared.warnings.length) throw new Error(`Console warnings:\n${shared.warnings.join('\n')}`);
		}
		await h.reset();
		// The page is shared by every test in the worker: put back what a test may have changed (or left
		// changed by failing part-way), so later tests don't inherit a resized viewport or a hovering pointer.
		const vp = shared.page.viewportSize();
		if (vp?.width !== VIEWPORT.width || vp?.height !== VIEWPORT.height) await shared.page.setViewportSize(VIEWPORT);
		await shared.page.mouse.move(0, 0);
		// ...nor mouse "input modality": after a click, a programmatic focus() does not match :focus-visible, so a
		// later test checking a focus ring would depend on what ran before it. A bare Shift press resets it.
		// (h.reset() above also drops a #hash a test left behind, through SvelteKit's router)
		await shared.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
		await shared.page.keyboard.press('Shift');
	}
});

export { expect };
