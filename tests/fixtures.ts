import { test as base, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from '@playwright/test';
import axeCore, { type AxeResults, type ElementContext, type RunOptions } from 'axe-core';
import { CoverageReport } from 'monocart-coverage-reports';
import { readdirSync, readFileSync } from 'node:fs';
import type { Combo } from '../src/harness/combos';

const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const VIEWPORT = { width: 1100, height: 900 };

/** Console noise that is expected (intentionally broken image URLs, favicon, sandboxed network). */
const IGNORE = [/willReadFrequently/, /Failed to load resource/, /favicon/, /ERR_CONNECTION/, /ERR_NAME_NOT_RESOLVED/, /ResizeObserver loop/, /net::ERR/, /GPU stall due to ReadPixels/,
	// WebKit's refusal of a deliberately unreachable URL (the Avatar specs' broken src on port 1): Chromium reports it as net::ERR_UNSAFE_PORT
	/Not allowed to use restricted network port/,
	// Firefox's own performance advisory when a page moves things as it scrolls (virtual lists, popovers that follow their anchor): the browser's note, not the page's
	/scroll-linked positioning effect/];

export const COVERAGE = process.env.COVERAGE === '1';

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
type Shared = { page: Page; errors: string[]; warnings: string[]; timeOrigin?: number; cover?: () => Promise<CoverageEntry[]> };
export type CoverageEntry = { url: string; scriptId: string; source: string; functions: unknown[] };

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
	/** Unmount and restore the stage (its styling, and no dir, lang, class or attribute a test added), <html> dir and lang, and the theme (called after every test, #377). */
	async reset() { await this.page.evaluate(() => (window as any).__h.reset()); }
	/** Values bound by the component and callbacks it fired since mounting. */
	async state(): Promise<{ vals: Record<string, any>; events: { name: string; args: unknown[] }[]; writes: Record<string, number> }> {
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
		// axe-core goes into the page once per document, not once per scan as @axe-core/playwright does: the shared page lives
		// for the whole worker, and with JS coverage on, the debugger keeps every script evaluated in it, so a fresh copy of the
		// 1.5 MB source on each of axe-matrix's scans grew the renderer by about 1 GB in 13 minutes and got CI runners OOM-killed.
		// No component renders an iframe, so the main frame is the whole scan.
		if (!(await this.page.evaluate(() => 'axe' in window))) await this.page.evaluate(axeCore.source);
		const inc = opts.include ?? 'stage';
		const exclude = (opts.exclude ?? []).map((x) => [x]);
		const context: ElementContext = inc === 'page' ? (exclude.length ? { exclude } : 'html') : { include: [[inc === 'stage' ? '#stage' : inc]], exclude };
		const rules = Object.fromEntries([...AXE_PAGE_RULES, ...(opts.disableRules ?? [])].map((id) => [id, { enabled: false }]));
		const options: RunOptions = { runOnly: { type: 'tag', values: AXE_TAGS }, rules };
		const { violations } = await this.page.evaluate(([c, o]) => (window as any).axe.run(c, o) as Promise<AxeResults>, [context, options] as const);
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

/**
 * V8 block coverage of the library sources, recorded over CDP for the page's whole life; the returned function hands over the
 * counts. Playwright's page.coverage would keep the debugger on throughout,
 * and the debugger keeps every script the page ever ran (each page.evaluate, and axe-core per scan, included): one page held
 * for a whole shard grew by gigabytes and got CI runners OOM-killed. Here the debugger is on only while a snapshot reads the
 * sources. Specs that drive their own pages (shell-scroll-358 on the SvelteKit routes) record theirs with it too.
 */
export async function v8Coverage(page: Page): Promise<() => Promise<CoverageEntry[]>> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Profiler.enable');
	await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
	return async () => {
		// enabling the debugger reports every script still alive before it returns; only the library sources are kept: the page
		// also loaded Monaco, OpenLayers and the rest of node_modules, whose (large) entries the report would only discard
		const urls = new Map<string, string>();
		const parsed = (e: { scriptId: string; url: string }) => {
			if (LIB_SOURCE.test(e.url) && !/node_modules|\/@vite\//.test(e.url)) urls.set(e.scriptId, e.url);
		};
		cdp.on('Debugger.scriptParsed', parsed);
		try {
			await cdp.send('Debugger.enable');
			const { result } = await cdp.send('Profiler.takePreciseCoverage');
			// all the sources asked for at once: one at a time, a page's ~550 library modules cost a round trip each (12 s idle, far more on a busy runner)
			return await Promise.all(result.flatMap((r) => {
				const url = urls.get(r.scriptId);
				if (!url) return [];
				return [cdp.send('Debugger.getScriptSource', { scriptId: r.scriptId }).then(({ scriptSource }): CoverageEntry => ({ url, scriptId: r.scriptId, source: scriptSource, functions: r.functions }))];
			}));
		} finally {
			cdp.off('Debugger.scriptParsed', parsed);
			await cdp.send('Debugger.disable');
		}
	};
}

/**
 * A new context and page on the harness. The worker's shared page and `withFreshPage` both use it, so both get the same viewport and
 * TRUSS_SCHEME, the same collected console and page errors, the same coverage recording (Profiler only, see v8Coverage) and the
 * test themes.
 */
async function open(browser: Browser, origin = BASE, context: BrowserContextOptions = {}): Promise<Shared> {
	const ctx = await browser.newContext({ baseURL: origin, viewport: VIEWPORT, ...(TRUSS_SCHEME ? { colorScheme: TRUSS_SCHEME } : {}), ...context });
	const page = await ctx.newPage();
	const errors: string[] = [];
	const warnings: string[] = [];
	// the ResizeObserver loop notice is the spec's report that a resize was deferred to the next frame, not a script failure: Chromium
	// and Firefox log it to the console (ignored above), WebKit raises it as an error event. Every other page error still fails the test.
	page.on('pageerror', (e) => {
		if (/^ResizeObserver loop/.test(e.message)) return;
		errors.push(`pageerror: ${e.message}`);
	});
	page.on('console', (m) => {
		const t = m.text();
		if (IGNORE.some((r) => r.test(t))) return;
		if (m.type() === 'error') errors.push(`console.error: ${t}`);
		else if (m.type() === 'warning') warnings.push(`console.warn: ${t}`);
	});
	const cover = COVERAGE ? await v8Coverage(page) : undefined;
	await page.goto(`${origin}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	await prepareThemes(page);
	return { page, errors, warnings, cover, timeOrigin: await page.evaluate(() => performance.timeOrigin) };
}

export const test = base.extend<{ h: Harness }, { shared: Shared }>({
	// One browser page per worker: switching components is a function call, not a navigation
	shared: [async ({ browser }, use, workerInfo) => {
		const s = await open(browser);
		const mcr = COVERAGE ? coverageReport(`${process.env.COVERAGE_SHARD ?? 'local'}-w${workerInfo.workerIndex}-p${process.pid}`) : undefined;
		await use(s);
		if (mcr) {
			// one snapshot at the end: the report loses counts when it adds up several snapshots of the same source
			await mcr.add(await s.cover!());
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
		// ...nor a tab in front of it. A test that clicks a target="_blank" link (the Button matrix's anchor=blank) opens a new
		// page in this context, and that page takes the front. The harness then runs as a background tab for the rest of the
		// worker, with throttled timers and frames and stale hover. The sidebar peek's overlay, which opens under a still pointer,
		// then never closed when the pointer moved away (peek-followups-352:28). The paged lists lost their next page or their
		// scroll position after a programmatic scroll (paged-options-333:135 and :323). Both depended only on whether this worker
		// had run such a Button earlier.
		const extra = shared.page.context().pages().filter((p) => p !== shared.page);
		if (extra.length) {
			for (const p of extra) await p.close();
			await shared.page.bringToFront();
		}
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

/**
 * A brand-new page (Monaco not loaded yet, no earlier state) for tests that must see a first load: the worker's shared page has run
 * whatever tests the shard scheduled on it before, so "nothing loaded yet" holds there only by luck of the order. Its coverage is
 * kept like every other page's.
 * `context` adds browser-context options (e.g. `{ hasTouch: true }` for `page.touchscreen.tap`).
 */
export async function withFreshPage(browser: Browser, origin: string, run: (h: Harness) => Promise<void>, context: BrowserContextOptions = {}) {
	// set up like the shared page, coverage included (Profiler only: page.coverage keeps the debugger on for the page's whole
	// life, which made Monaco's first load on a fresh page several times slower, past the test timeout on a busy runner)
	const fresh = await open(browser, origin, context);
	try {
		await run(new Harness(fresh));
		// the clean console every harness test asserts
		expect(fresh.errors).toEqual([]);
		expect(fresh.warnings).toEqual([]);
	} finally {
		if (fresh.cover) {
			const mcr = coverageReport(`fresh-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			await mcr.add(await fresh.cover());
			await mcr.generate();
		}
		await fresh.page.context().close();
	}
}
/** The origin the harness is served from, for `withFreshPage`. */
export const originOf = (h: Harness) => new URL(h.page.url()).origin;

export { expect };
