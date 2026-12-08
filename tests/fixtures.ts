import { test as base, expect, type Browser, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { AxeResults } from 'axe-core';
import { CoverageReport } from 'monocart-coverage-reports';
import { readdirSync, readFileSync } from 'node:fs';
import type { Combo } from '../src/harness/combos';

const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const VIEWPORT = { width: 1100, height: 900 };

/** Console noise that is expected (intentionally broken image URLs, favicon, sandboxed network). */
const IGNORE = [/willReadFrequently/, /Failed to load resource/, /favicon/, /ERR_CONNECTION/, /ERR_NAME_NOT_RESOLVED/, /ResizeObserver loop/, /net::ERR/, /GPU stall due to ReadPixels/];

const COVERAGE = process.env.COVERAGE === '1';

/**
 * #288: `TRUSS_THEME=<name>` runs every harness test under that theme (`data-truss-theme` on <html>, restored after each test),
 * e.g. `TRUSS_THEME=tactile npx playwright test axe-matrix contrast-tokens focus-ring-contrast-285`. Shipped themes come from
 * src/lib/themes/ (the harness imports them all); test-only themes live in tests/fixtures/themes/ and are injected here.
 */
export const TRUSS_THEME = process.env.TRUSS_THEME || null;
/** `TRUSS_SCHEME=dark` runs the harness with the OS colour scheme emulated dark (the harness follows it), e.g. a theme's axe matrix in dark. */
export const TRUSS_SCHEME = process.env.TRUSS_SCHEME === 'dark' || process.env.TRUSS_SCHEME === 'light' ? process.env.TRUSS_SCHEME : undefined;
/** `TRUSS_DENSITY=compact|comfortable` sets data-density on the harness <html> for the run (a theme's density blocks). */
export const TRUSS_DENSITY = process.env.TRUSS_DENSITY || null;
const TEST_THEMES_DIR = new URL('./fixtures/themes/', import.meta.url);
/** The test-only theme stylesheets (scoped to their own data-truss-theme value, so they change nothing unless selected). */
const TEST_THEME_CSS = readdirSync(TEST_THEMES_DIR).filter((f) => f.endsWith('.css')).map((f) => readFileSync(new URL(f, TEST_THEMES_DIR), 'utf8')).join('\n');

/** V8 coverage of the library source, mapped back to the original files through Vite's inline source maps. */
const LIB_SOURCE = /\/(src|packages\/[^/]+\/src)\/lib\//;

export function coverageReport(name: string) {
	const mcr = new CoverageReport({
		name,
		outputDir: `coverage/raw/${name}`,
		reports: ['raw'],
		// only what the browser loaded from the dev server's library sources
		entryFilter: (e) => LIB_SOURCE.test(e.url) && !/node_modules|\/@vite\/|\/@fs\/.*node_modules/.test(e.url),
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

export type AxeViolation = AxeResults['violations'][number];
export type AxeOptions = {
	/** What to scan: the harness mount point (default), the whole document (overlays or anything outside `#stage`), or a CSS selector. */
	include?: 'stage' | 'page' | string;
	/** Selectors left out of the scan. */
	exclude?: string[];
	/** Rules to switch off for this call: say why next to the call. */
	disableRules?: string[];
	/** Rule ids that are allowed to fire (the known list in tests/axe-known.ts); they are dropped from the result. */
	allow?: readonly string[];
};

/** WCAG 2.0/2.1/2.2 levels A and AA, plus axe's best practices. */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
/**
 * Rules that are about the page a component sits in, not the component. The bare harness page has no landmarks and no
 * <h1>, and the rest of the content is a single component on a blank page, so these would fire for everything.
 * Nothing here may be extended to hide a component bug: add a rule to `disableRules` on the one call instead.
 */
const AXE_PAGE_RULES = [
	'region', // all content must sit in a landmark: the harness page has none, the component under test is not a page
	'landmark-one-main', // the page needs one <main>: the harness page is a bare stage
	'page-has-heading-one', // the page needs an <h1>: the harness page has no title of its own
	'landmark-no-duplicate-main', // several stage mounts of a layout can legitimately hold their own <main> side by side
	'landmark-unique' // the same component mounted twice with the same landmark name is a harness artefact, not one page
];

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
	/**
	 * Run real axe-core on what is mounted and return the violations. Scoped to `#stage` (every overlay in this library, including the
	 * top-layer popovers, dialogs and toasts, is rendered inside it); pass `{ include: 'page' }` to scan the whole document.
	 */
	async axe(opts: AxeOptions = {}): Promise<AxeViolation[]> {
		// a fade or slide in flight blends colours: judge contrast on the settled page (looping animations such as spinners are left running)
		await this.page.evaluate(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))]); });
		let b = new AxeBuilder({ page: this.page }).withTags(AXE_TAGS).disableRules([...AXE_PAGE_RULES, ...(opts.disableRules ?? [])]);
		const inc = opts.include ?? 'stage';
		if (inc !== 'page') b = b.include(inc === 'stage' ? '#stage' : inc);
		for (const x of opts.exclude ?? []) b = b.exclude(x);
		const { violations } = await b.analyze();
		return opts.allow ? violations.filter((v) => !opts.allow!.includes(v.id)) : violations;
	}
	async theme(t: 'light' | 'dark' | 'system') { await this.page.evaluate((x) => (window as any).__h.theme(x), t); }
	/**
	 * Select a Truss theme (#288) on <html>: a shipped one (src/lib/themes/<name>.css) or a test one (tests/fixtures/themes/<name>.css);
	 * `null` removes the attribute (classic). The theme the run was started with (TRUSS_THEME) is restored after the test.
	 */
	async trussTheme(name: string | null) { await this.page.evaluate((x) => (window as any).__h.trussTheme(x), name); }
	/** Call a pure function from src/lib inside the page (dates, durations, colours, routing…). */
	async lib<T = any>(path: string, ...args: unknown[]): Promise<T> {
		return this.page.evaluate(([p, a]) => { const [mod, fn] = (p as string).split('.'); return (window as any).__h.lib[mod][fn](...(a as unknown[])); }, [path, args] as const);
	}
	/** A short pause for debounced/async widgets. */
	async settle(ms = 60) { await this.page.waitForTimeout(ms); }
	/**
	 * Waits until every finite animation and transition on the page has finished (at most 10 s): measure a box or a colour after this,
	 * not after a guessed delay, which a slow or busy runner outlasts (a dialog still scaling in measured 98% of its width).
	 * Two frames first, so that a transition a hover or a mount has just started is already listed.
	 */
	async animations() {
		await this.page.evaluate(async () => {
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
			await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 10_000))]);
		});
	}
}

/** Inject the test-only themes and select TRUSS_THEME (it becomes the theme `reset()` restores). */
async function prepareThemes(page: Page) {
	if (TEST_THEME_CSS) await page.addStyleTag({ content: TEST_THEME_CSS });
	await page.evaluate((t) => (window as any).__h.defaultTrussTheme(t), TRUSS_THEME);
	if (TRUSS_DENSITY) await page.evaluate((d) => document.documentElement.setAttribute('data-density', d), TRUSS_DENSITY);
}

async function open(browser: Browser): Promise<Shared> {
	const ctx = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, ...(TRUSS_SCHEME ? { colorScheme: TRUSS_SCHEME } : {}) });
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
	await prepareThemes(page);
	return { page, errors, warnings, timeOrigin: await page.evaluate(() => performance.timeOrigin) };
}

export const test = base.extend<{ h: Harness }, { shared: Shared }>({
	// One browser page per worker: switching components is a function call, not a navigation
	shared: [async ({ browser }, use, workerInfo) => {
		const s = await open(browser);
		await use(s);
		if (COVERAGE) {
			// keep only the library sources before handing them to the report: the page also loaded Monaco, OpenLayers and the
			// rest of node_modules, whose (large) entries the report would only discard after processing
			const entries = (await s.page.coverage.stopJSCoverage()).filter((e) => LIB_SOURCE.test(e.url) && !/node_modules|\/@vite\//.test(e.url));
			const shard = process.env.COVERAGE_SHARD ?? 'local';
			const mcr = coverageReport(`${shard}-w${workerInfo.workerIndex}-p${process.pid}`);
			await mcr.add(entries);
			await mcr.generate();
		}
		await s.page.context().close();
	}, { scope: 'worker', timeout: 180_000 }], // teardown writes the worker's whole coverage: a long shard outgrows the 45 s default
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
			await prepareThemes(shared.page);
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

/** One readable block per violation: rule, impact, help, then each node's selector and the one-line reason axe gives. */
export function formatAxe(violations: AxeViolation[]): string {
	return violations
		.map((v) => {
			const nodes = v.nodes.map((n) => `    ${n.target.join(' >> ')}\n      ${(n.failureSummary ?? '').split('\n').filter(Boolean).slice(0, 2).join(' / ').replace(/\s+/g, ' ')}`);
			return `  ${v.id} (${v.impact ?? 'n/a'}): ${v.help}\n${nodes.join('\n')}`;
		})
		.join('\n');
}

/** Fail with a readable report when axe finds anything. */
export async function expectNoAxeViolations(h: Harness, opts: AxeOptions = {}) {
	const found = await h.axe(opts);
	expect(found, `axe-core violations:\n${formatAxe(found)}\n`).toEqual([]);
}

export { expect };
