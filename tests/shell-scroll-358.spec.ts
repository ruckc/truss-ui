import { test as base, expect, type Browser, type ConsoleMessage, type Page } from '@playwright/test';
import { COVERAGE, coverageReport, v8Coverage, type CoverageEntry } from './fixtures';

// #358: Shell's <main> scrolls, not the window. With afterNavigate(shellNavigated) in the root layout, the outermost Shell resets and restores
// main's scroll on SvelteKit navigations. These run against a real SvelteKit app (src/routes/__scroll-358, test-only routes).
// A fresh page costs a full dev-server hydration, so each worker loads one page (and one without the Navigation API, if it runs those
// tests) and every test starts with a client-side navigation to a new /a/ entry on it.

const R = '/__scroll-358';
const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const errorsOf = new WeakMap<Page, string[]>();
// These pages are not the harness, so tests/fixtures.ts records nothing for them: with COVERAGE=1 each records its own library
// coverage the same way (Profiler only) and writes it under coverage/raw/, where the merge picks it up with every other page's.
const coverOf = new WeakMap<Page, () => Promise<CoverageEntry[]>>();
/** Write the page's coverage since the last call as its own report (a snapshot resets the counts, so the reports add up). */
async function saveCoverage(p: Page) {
	const cover = coverOf.get(p);
	if (!cover) return;
	const mcr = coverageReport(`scroll358-${process.env.COVERAGE_SHARD ?? 'local'}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
	await mcr.add(await cover());
	await mcr.generate();
}
/** The document each worker page is on: a reload or a full navigation throws out the coverage it recorded, so only reloadKeepingCoverage may replace it. */
const docOf = new WeakMap<Page, number>();
const timeOrigin = (p: Page) => p.evaluate(() => performance.timeOrigin);
/** Reload, writing first what the outgoing document recorded. */
async function reloadKeepingCoverage(p: Page) {
	await saveCoverage(p);
	await p.reload();
	await hydrated(p);
	docOf.set(p, await timeOrigin(p));
}
/** At worker teardown: write the page's coverage, and close it even if that fails. */
async function closeApp(p: Page) {
	try {
		await saveCoverage(p);
	} finally {
		await p.context().close();
	}
}
/** After each test: a clean page, still on the document it started on (else its coverage so far was lost). */
async function checkApp(p: Page) {
	expect(errorsOf.get(p)).toEqual([]);
	expect(await timeOrigin(p), 'the test reloaded or fully navigated the page without reloadKeepingCoverage: the coverage it recorded is lost').toBe(docOf.get(p));
}

async function openApp(browser: Browser, noNav: boolean): Promise<Page> {
	const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1100, height: 900 } });
	// a browser without the Navigation API: the fallback keys entries by SvelteKit's history index and follows popstate/hashchange
	if (noNav) await ctx.addInitScript(() => Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }));
	const p = await ctx.newPage();
	if (COVERAGE) coverOf.set(p, await v8Coverage(p));
	const errors: string[] = [];
	errorsOf.set(p, errors);
	p.on('pageerror', (e) => errors.push(e.message));
	await p.goto(`${R}/a/`);
	await hydrated(p);
	docOf.set(p, await timeOrigin(p));
	return p;
}
const hydrated = (p: Page) => p.waitForFunction(() => !!(window as any).__t358, undefined, { timeout: 60_000 });
let n = 0;
/** A new /a/ entry, every test switch off, main at the top. */
async function fresh(p: Page) {
	await p.evaluate(() => { const t = (window as any).__t358; t.spinner(false); t.panel(false); t.max(false); t.off(false); t.app(false); t.cancelNext(false); });
	await p.evaluate((i) => (window as any).__t358.goto(`/__scroll-358/a/?t=${i}`), ++n);
	await expect(heading(p)).toHaveText('a');
	await expect.poll(() => top(p)).toBe(0);
	errorsOf.get(p)!.length = 0;
}

const test = base.extend<{ app: Page; noNav: Page }, { sharedApp: Page; sharedNoNav: Page }>({
	sharedApp: [async ({ browser }, use) => { const p = await openApp(browser, false); await use(p); await closeApp(p); }, { scope: 'worker', timeout: 120_000 }],
	sharedNoNav: [async ({ browser }, use) => { const p = await openApp(browser, true); await use(p); await closeApp(p); }, { scope: 'worker', timeout: 120_000 }],
	app: async ({ sharedApp }, use) => { await fresh(sharedApp); await use(sharedApp); await checkApp(sharedApp); },
	noNav: async ({ sharedNoNav }, use) => { await fresh(sharedNoNav); await use(sharedNoNav); await checkApp(sharedNoNav); }
});

const main = (p: Page, nth = 0) => p.locator('main#tr-main').nth(nth);
const top = (p: Page, nth = 0) => main(p, nth).evaluate((e) => Math.round(e.scrollTop));
const heading = (p: Page) => p.getByTestId('page');
/** Scroll main and let its scroll event (which records the position) be dispatched in the next frame. */
const scrollMain = (p: Page, y: number, nth = 0) => main(p, nth).evaluate(async (e, y) => { e.scrollTop = y; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, y);
/** el.click(): page.click() would scroll the link into view and spoil the measurement. */
const click = (p: Page, id: string) => p.evaluate((id) => (document.querySelector(`[data-testid="${id}"]`) as HTMLElement).click(), id);
const frames = (p: Page) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const t358 = (p: Page, fn: string, ...args: unknown[]) => p.evaluate(([fn, args]) => (window as any).__t358[fn as string](...(args as unknown[])), [fn, args] as const);
const offsetOf = (p: Page, id: string) => p.evaluate((id) => { const m = document.getElementById('tr-main')!; const s = document.getElementById(id)!; return Math.round(m.scrollTop + s.getBoundingClientRect().top - m.getBoundingClientRect().top); }, id);
/** The saved position of the current history entry (Navigation API key, else SvelteKit's history index). */
const saved = (p: Page) => p.evaluate(() => {
	const key = (window as any).navigation?.currentEntry?.key ?? `sk:${history.state?.['sveltekit:metadata']?.historyIndex}`;
	return JSON.parse(sessionStorage.getItem('truss:main-scroll') ?? '{}')[key] as number | undefined;
});
/** A shallow entry on the current page: SvelteKit's goto(url, { shallow: true }) (reports itself through afterNavigate), or its deprecated pushState (does not). */
const shallow = (p: Page, deprecated = false, reset = false) =>
	p.evaluate(async ([deprecated, reset]) => {
		const t = (window as any).__t358;
		if (deprecated) await t.pushState('', { modal: 1 });
		else await t.goto(location.pathname + location.search, { shallow: true, state: { modal: 1 }, reset });
	}, [deprecated, reset] as const);
/** Same-page navigations that reset: SvelteKit scrolls the window to the top for each, and the shell does the same for main. */
async function samePageResets(p: Page) {
	await click(p, 'to-a'); // /__scroll-358/a/, so that the to-a link points at the current page
	await expect.poll(() => p.evaluate(() => location.search)).toBe('');
	await scrollMain(p, 700);
	await click(p, 'to-a'); // a link to the current page (an active nav item)
	await expect.poll(() => top(p)).toBe(0);
	await scrollMain(p, 700);
	await p.evaluate(() => (window as any).__t358.goto(location.href));
	await expect.poll(() => top(p)).toBe(0);
	await scrollMain(p, 800);
	await shallow(p, false, true);
	await expect.poll(() => top(p)).toBe(0);
	// and without a reset nothing moves
	await scrollMain(p, 600);
	await shallow(p);
	await frames(p);
	expect(await top(p)).toBe(600);
}
/** Record [heading, scrollTop] every frame until stopped: what the user saw while a navigation was in flight. */
const startSampling = (p: Page) => p.evaluate(() => {
	const w = window as any;
	w.__samples = [];
	w.__sampling = true;
	const f = () => { const m = document.getElementById('tr-main'); w.__samples.push([document.querySelector('[data-testid="page"]')?.textContent ?? '', Math.round(m?.scrollTop ?? -1)]); if (w.__sampling) requestAnimationFrame(f); };
	f();
});
const stopSampling = (p: Page) => p.evaluate(() => { const w = window as any; w.__sampling = false; return w.__samples as [string, number][]; });

test.describe('links and history', () => {
	test('a link opens the new page at the top; back and forward restore each entry; a never-scrolled entry opens at the top', async ({ app }) => {
		await scrollMain(app, 700);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await scrollMain(app, 300);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(700);
		await app.goForward();
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(300);
		// c is never scrolled: back to it opens at the top, not at b's offset
		await click(app, 'to-a');
		await expect(heading(app)).toHaveText('a');
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await scrollMain(app, 900);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(0);
	});

	test('AppShell: the same reset and restore', async ({ app }) => {
		await t358(app, 'app', true);
		await expect(app.locator('header.tr-navbar, .tr-app-bar').first()).toBeAttached();
		await scrollMain(app, 700);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(700);
	});

	for (const how of ['goto(url, { shallow: true })', 'the deprecated pushState'] as const) {
		test(`shallow routing with ${how}: each entry keeps its own position, and back/forward follow SvelteKit's reset counter`, async ({ app }) => {
			await scrollMain(app, 300);
			await shallow(app, how === 'the deprecated pushState');
			await scrollMain(app, 900);
			await click(app, 'to-b');
			await expect(heading(app)).toHaveText('b');
			await expect.poll(() => top(app)).toBe(0);
			await app.goBack(); // the shallow entry: SvelteKit renders /a/ again
			await expect(heading(app)).toHaveText('a');
			await expect.poll(() => top(app)).toBe(900);
			await expect.poll(() => saved(app)).toBe(900);
			await app.goBack(); // the entry before the shallow push: same reset counter, so (as for the window) main is left where it is
			await expect.poll(() => app.evaluate(() => history.state?.['sveltekit:metadata']?.state ?? '')).not.toContain('modal');
			await frames(app);
			expect(await top(app)).toBe(900);
			expect(await saved(app)).toBe(300);
		});
	}

	test('a reset that stays on the page goes to the top: a link to the current page, goto(current URL), a shallow goto with reset', async ({ app }) => {
		await samePageResets(app);
	});

	test('another router\'s types: reload restores the entry, traverse restores a saved entry, replace with another page goes to the top; an unknown type is ignored with a warning', async ({ app }) => {
		await scrollMain(app, 700);
		await expect.poll(() => saved(app)).toBe(700);
		/**
		 * Report `type` for the current URL and return main's position right after, before any scroll event. `entry`: first replace the entry the way
		 * another router would (its own state: no SvelteKit history index or reset counter; the Navigation API key stays). `zero`: move main to the
		 * top first, so only the shell's own restore can bring a position back.
		 */
		const report = (type: string, zero: boolean, entry?: string) => app.evaluate(([type, zero, entry]) => {
			const m = document.getElementById('tr-main')!;
			if (entry !== undefined) history.replaceState(null, '', entry);
			if (zero) m.scrollTop = 0;
			(window as any).__t358.shellNavigated({ type, to: { url: location.href } });
			return Math.round(m.scrollTop);
		}, [type, zero, entry] as const);
		const [state, href] = await app.evaluate(() => [history.state, location.href] as const);
		const warnings: string[] = [];
		const onConsole = (m: ConsoleMessage) => { if (m.type() === 'warning' && m.text().startsWith('shellNavigated')) warnings.push(m.text()); };
		app.on('console', onConsole);
		try {
			expect(await report('reload', true), 'reload').toBe(700);
			// the replaced entry keeps its key, and its position (captured as the entry changed); without reset counters, traverse restores it
			expect(await report('traverse', true, href), 'traverse').toBe(700);
			expect(await report('replace', false, `${new URL(href).origin}/__scroll-358/b/?r=1`), 'replace with another page').toBe(0);
			await scrollMain(app, 300);
			expect(await report('bogus', false), 'unknown type').toBe(300);
			await expect.poll(() => warnings).toEqual(['shellNavigated: unknown navigation type "bogus", ignored']);
		} finally {
			app.off('console', onConsole);
			await app.evaluate(([state, href]) => history.replaceState(state, '', href), [state, href] as const);
		}
	});

	test('the page going hidden (a tab switch) or away (pagehide) writes the position to sessionStorage at once', async ({ app }) => {
		const r = await app.evaluate(async () => {
			const m = document.getElementById('tr-main')!;
			const read = () => JSON.parse(sessionStorage.getItem('truss:main-scroll') ?? '{}')[(window as any).navigation.currentEntry.key] as number | undefined;
			// resolves in a microtask right after the shell's scroll listener has recorded y: what follows runs before its 150 ms save timer can fire
			const scrolled = (y: number) => new Promise<void>((r) => { m.addEventListener('scroll', () => r(), { once: true }); m.scrollTop = y; });
			await scrolled(400);
			const before = read();
			document.dispatchEvent(new Event('visibilitychange')); // still visible: nothing to do
			const visible = read();
			try {
				Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
				document.dispatchEvent(new Event('visibilitychange'));
			} finally {
				delete (document as { visibilityState?: unknown }).visibilityState;
			}
			const hidden = read();
			await scrolled(500);
			const beforePagehide = read();
			dispatchEvent(new Event('pagehide'));
			return { before, visible, hidden, beforePagehide, pagehide: read() };
		});
		expect(r.before).not.toBe(400);
		expect(r).toEqual({ before: r.before, visible: r.before, hidden: 400, beforePagehide: 400, pagehide: 500 });
	});

	test('#hash links on the same page: the browser\'s anchor scroll, and back/forward restore each hash entry', async ({ app }) => {
		await scrollMain(app, 100);
		const s3 = await offsetOf(app, 'sec-3');
		const s4 = await offsetOf(app, 'sec-4');
		await click(app, 'to-sec3');
		await expect.poll(() => top(app)).toBe(s3);
		await click(app, 'to-sec4');
		await expect.poll(() => top(app)).toBe(s4);
		await app.goBack();
		await expect.poll(() => app.evaluate(() => location.hash)).toBe('#sec-3');
		await expect.poll(() => top(app)).toBe(s3);
		await app.goBack();
		await expect.poll(() => app.evaluate(() => location.hash)).toBe('');
		await expect.poll(() => top(app)).toBe(100);
		await app.goForward();
		await expect.poll(() => top(app)).toBe(s3);
	});

	test('a link to another page with a #hash opens at that target', async ({ app }) => {
		await scrollMain(app, 100);
		const target = await offsetOf(app, 'sec-3'); // b has the same layout
		await click(app, 'to-b-sec3');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(target);
	});

	test('goto with reset: false keeps the scroll, on push and replace, and back to it leaves main alone; the default replace resets', async ({ app }) => {
		await scrollMain(app, 700);
		await t358(app, 'goto', '?q=1', { replace: true });
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?q=1');
		await expect.poll(() => top(app)).toBe(0);
		await scrollMain(app, 650);
		await t358(app, 'goto', '?q=2', { replace: true, reset: false });
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?q=2');
		await frames(app);
		expect(await top(app)).toBe(650);
		await scrollMain(app, 400);
		await t358(app, 'goto', '?f=1', { reset: false });
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?f=1');
		await frames(app);
		expect(await top(app)).toBe(400);
		await scrollMain(app, 1200);
		// SvelteKit restores the window on back only when the reset counter differs: the same for main
		await app.goBack();
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?q=2');
		await frames(app);
		expect(await top(app)).toBe(1200);
	});

	test('a cancelled navigation and a rapid double navigation', async ({ app }) => {
		await scrollMain(app, 700);
		await t358(app, 'cancelNext');
		await click(app, 'to-b');
		await frames(app);
		await expect(heading(app)).toHaveText('a');
		expect(await top(app)).toBe(700);
		// the slow load is overtaken by b: only b commits
		await click(app, 'to-slow');
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(700);
	});

	test('a short page: nothing scrolls and the window never moves', async ({ app }) => {
		await click(app, 'to-short');
		await expect(heading(app)).toHaveText('short');
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		expect(await top(app)).toBe(0);
		expect(await app.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
	});

	test('the installed SvelteKit still writes the history fields the shell reads (a kit bump that changes them fails here)', async ({ app }) => {
		type M = { historyIndex: number; resetIndex: number; pageUrl?: string };
		const meta = () => app.evaluate(() => history.state?.['sveltekit:metadata'] as M);
		const m0 = await meta();
		expect(typeof m0.historyIndex).toBe('number');
		expect(typeof m0.resetIndex).toBe('number');
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		const m1 = await meta();
		expect(m1.historyIndex).toBe(m0.historyIndex + 1);
		expect(m1.resetIndex).toBe(m0.resetIndex + 1);
		await t358(app, 'goto', '?k=1', { replace: true, reset: false });
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?k=1');
		const m2 = await meta();
		expect(m2.historyIndex).toBe(m1.historyIndex);
		expect(m2.resetIndex).toBe(m1.resetIndex);
		// a shallow entry records the page it renders
		await t358(app, 'pushState', '', { modal: 1 });
		const m3 = await meta();
		expect(m3.historyIndex).toBe(m2.historyIndex + 1);
		expect(new URL(m3.pageUrl!).pathname).toBe('/__scroll-358/b/');
		expect(await app.evaluate(() => typeof (window as any).navigation?.currentEntry?.key)).toBe('string');
	});
});

test.describe('loading and layout', () => {
	test('a slow load: the old page does not move until the new one renders, in either direction', async ({ app }) => {
		await scrollMain(app, 500);
		await startSampling(app);
		await click(app, 'to-slow');
		await expect(heading(app)).toHaveText('slow', { timeout: 10_000 });
		await expect.poll(() => top(app)).toBe(0);
		let samples = await stopSampling(app);
		expect(samples.filter(([h]) => h === 'a').every(([, y]) => y === 500), JSON.stringify(samples)).toBe(true);
		await scrollMain(app, 800);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await scrollMain(app, 300);
		await startSampling(app);
		await app.goBack(); // the slow page's load takes 900 ms while b is still shown
		await expect(heading(app)).toHaveText('slow', { timeout: 10_000 });
		await expect.poll(() => top(app)).toBe(800);
		samples = await stopSampling(app);
		const onB = samples.filter(([h]) => h === 'b');
		expect(onB.length).toBeGreaterThan(5);
		expect(onB.every(([, y]) => y === 300), JSON.stringify(samples)).toBe(true);
	});

	test('a navigating spinner in main: its clamp is not saved, and back restores the real position', async ({ app }) => {
		await t358(app, 'spinner', true);
		await scrollMain(app, 700);
		await click(app, 'to-slow');
		await expect(app.getByTestId('spinner')).toBeVisible();
		await expect(heading(app)).toHaveText('slow', { timeout: 10_000 });
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(700);
	});

	test('content that arrives 800 ms after render: the restore waits for room; a user scroll meanwhile wins', async ({ app }) => {
		await click(app, 'to-late');
		await expect(app.getByTestId('grown')).toBeAttached();
		await scrollMain(app, 2000);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await app.goBack();
		await expect(app.getByTestId('grown')).toBeAttached();
		await expect.poll(() => top(app)).toBe(2000);
		// again, but the user turns the wheel before the content arrives
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await app.goBack();
		await expect(heading(app)).toHaveText('late');
		expect(await app.getByTestId('grown').count()).toBe(0);
		await main(app).dispatchEvent('wheel');
		await expect(app.getByTestId('grown')).toBeAttached();
		await frames(app);
		expect(await top(app)).toBe(0);
	});

	test('a display:none main (panel mode) gets its reset once shown again, and back restores the real position', async ({ app }) => {
		await scrollMain(app, 700);
		await t358(app, 'panel', true);
		await expect(main(app)).toBeHidden();
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await t358(app, 'panel', false);
		await expect(main(app)).toBeVisible();
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(700);
		// visibility: hidden (a maximized aside, #360): a scroll meanwhile (reflow, anchoring) is not recorded
		await expect.poll(() => saved(app)).toBe(700);
		await main(app).evaluate((e) => { e.style.visibility = 'hidden'; });
		await scrollMain(app, 50); // its scroll event has been handled
		await app.evaluate(() => dispatchEvent(new Event('pagehide'))); // writes anything recorded to sessionStorage now
		expect(await saved(app)).toBe(700);
		await main(app).evaluate((e) => { e.style.visibility = ''; e.scrollTop = 700; });
	});

	test('a visibility:hidden main (a maximized aside, #360) is still reset and restored', async ({ app }) => {
		await scrollMain(app, 300);
		await expect.poll(() => saved(app)).toBe(300);
		await main(app).evaluate((e) => { e.style.visibility = 'hidden'; });
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(300);
		await app.goForward();
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await main(app).evaluate((e) => { e.style.visibility = ''; });
	});

	test('a real maximized aside (#360): main under it is reset and restored across navigations, and a replace + reset: false navigation while maximized keeps its position', async ({ app }) => {
		await scrollMain(app, 300);
		await expect.poll(() => saved(app)).toBe(300);
		await t358(app, 'max', true);
		await expect(app.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		expect(await main(app).evaluate((e) => getComputedStyle(e).visibility)).toBe('hidden');
		expect(await top(app)).toBe(300); // maximizing moves nothing
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('a');
		await expect.poll(() => top(app)).toBe(300);
		await t358(app, 'max', false);
		await expect(app.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		expect(await top(app)).toBe(300);
		// a same-page replace with reset: false while maximized (here the flag is set directly; ?chat does not drive it)
		await t358(app, 'max', true);
		await app.evaluate(() => (window as any).__t358.goto(`${location.pathname}?chat`, { replace: true, reset: false }));
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?chat');
		await frames(app);
		expect(await top(app)).toBe(300);
		await t358(app, 'max', false);
		expect(await top(app)).toBe(300);
	});

	test('two Shells: only the outermost is driven; with it off, the inner one is not driven either', async ({ app }) => {
		await click(app, 'to-two');
		await expect(heading(app)).toHaveText('two');
		await scrollMain(app, 500, 0);
		await scrollMain(app, 200, 1);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await expect.poll(() => top(app)).toBe(0);
		await app.goBack();
		await expect(heading(app)).toHaveText('two');
		await expect.poll(() => top(app)).toBe(500); // not the inner Shell's 200
		// outer off, inner on: a reset navigation that keeps both mounted moves neither
		await t358(app, 'off', true);
		await scrollMain(app, 600, 0);
		await scrollMain(app, 250, 1);
		await t358(app, 'goto', '?x=1');
		await expect.poll(() => app.evaluate(() => location.search)).toBe('?x=1');
		await frames(app);
		expect([await top(app, 0), await top(app, 1)]).toEqual([600, 250]);
	});

	test('scrollRestoration={false}: main is left alone', async ({ app }) => {
		await t358(app, 'off', true);
		await scrollMain(app, 700);
		await click(app, 'to-b');
		await expect(heading(app)).toHaveText('b');
		await frames(app);
		expect(await top(app)).toBe(700);
	});

	test('a reload restores the entry\'s position', async ({ app }) => {
		await scrollMain(app, 900);
		// saved to sessionStorage shortly after the scroll (and on pagehide): wait for it rather than racing the reload
		await expect.poll(() => saved(app)).toBe(900);
		await reloadKeepingCoverage(app);
		await expect.poll(() => top(app)).toBe(900);
	});
});

test.describe('without the Navigation API', () => {
	test('push, back and forward, keyed by SvelteKit\'s history index; a reused index starts from the new page\'s position', async ({ noNav }) => {
		expect(await noNav.evaluate(() => (window as any).navigation)).toBeUndefined();
		await scrollMain(noNav, 700);
		await click(noNav, 'to-b');
		await expect(heading(noNav)).toHaveText('b');
		await expect.poll(() => top(noNav)).toBe(0);
		await scrollMain(noNav, 900);
		await noNav.goBack();
		await expect(heading(noNav)).toHaveText('a');
		await expect.poll(() => top(noNav)).toBe(700);
		// b again takes the same history index as before: it must not inherit the old b's 900
		await click(noNav, 'to-b');
		await expect(heading(noNav)).toHaveText('b');
		await click(noNav, 'to-a');
		await expect(heading(noNav)).toHaveText('a');
		await noNav.goBack();
		await expect(heading(noNav)).toHaveText('b');
		await expect.poll(() => top(noNav)).toBe(0);
	});

	test('a link to the current page, goto(current URL) and a shallow goto with reset: true reset main', async ({ noNav }) => {
		await samePageResets(noNav);
	});

	test('#hash entries and a shallow goto', async ({ noNav }) => {
		await scrollMain(noNav, 100);
		const s3 = await offsetOf(noNav, 'sec-3');
		const s4 = await offsetOf(noNav, 'sec-4');
		await click(noNav, 'to-sec3');
		await expect.poll(() => top(noNav)).toBe(s3);
		await click(noNav, 'to-sec4');
		await expect.poll(() => top(noNav)).toBe(s4);
		await noNav.goBack();
		await expect.poll(() => top(noNav)).toBe(s3);
		await noNav.goBack();
		await expect.poll(() => top(noNav)).toBe(100);
		// shallow: the outgoing entry keeps its position, the new one gets its own
		await scrollMain(noNav, 300);
		await shallow(noNav);
		await scrollMain(noNav, 900);
		await expect.poll(() => saved(noNav)).toBe(900);
		await noNav.goBack();
		await expect.poll(() => saved(noNav)).toBe(300);
	});
});
