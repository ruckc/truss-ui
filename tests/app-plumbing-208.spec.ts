import { test, expect } from './fixtures';

// #208: persisted theme/density, touch targets, urlState, the icon registry and copy/share helpers.
const KEY = 'truss:prefs';
const attr = (h: any, n: string) => h.page.evaluate((a: string) => document.documentElement.getAttribute(a), n);
const stored = (h: any, k = KEY) => h.page.evaluate((x: string) => localStorage.getItem(x), k);
const seed = (h: any, v: string | null, k = KEY) => h.page.evaluate(([x, y]: [string, string | null]) => (y === null ? localStorage.removeItem(x) : localStorage.setItem(x, y)), [k, v]);
const cleanup = (h: any) => h.page.evaluate(() => { localStorage.removeItem('truss:prefs'); localStorage.removeItem('my:prefs'); document.documentElement.removeAttribute('data-density'); document.documentElement.removeAttribute('data-touch-targets'); });

test.describe('Shell persistPrefs', () => {
	test.afterEach(async ({ h }) => { await cleanup(h); });

	test('restores a saved theme and density, then writes changes', async ({ h }) => {
		await seed(h, JSON.stringify({ theme: 'dark', density: 'compact' }));
		await h.mount('Shell', { persistPrefs: true });
		expect(await attr(h, 'data-theme')).toBe('dark');
		expect(await attr(h, 'data-density')).toBe('compact');
		await h.stage.getByRole('button', { name: 'Toggle theme' }).click();
		expect(await attr(h, 'data-theme')).toBe('light');
		expect(JSON.parse((await stored(h))!)).toEqual({ theme: 'light', density: 'compact' });
		await seed(h, JSON.stringify({ theme: 'light', density: 'compact' }));
		await h.mount('Shell', { persistPrefs: true, density: 'comfortable' });
		expect(await attr(h, 'data-density')).toBe('compact');
		await h.stage.getByTestId('set-density').click();
		expect(JSON.parse((await stored(h))!).density).toBe('compact');
	});

	test('uses a custom key, ignores junk and stays off without the prop', async ({ h }) => {
		await seed(h, 'not json');
		await h.mount('Shell', { persistPrefs: true, theme: 'light' });
		expect(await h.stage.getByTestId('pref-theme').textContent()).toBe('light');
		expect(JSON.parse((await stored(h))!)).toEqual({ theme: 'light' });
		await seed(h, JSON.stringify({ theme: 'dark' }), 'my:prefs');
		await h.mount('Shell', { persistPrefs: 'my:prefs' });
		expect(await attr(h, 'data-theme')).toBe('dark');
		await seed(h, null);
		await h.mount('Shell', {});
		expect(await stored(h)).toBeNull();
	});

	test('survives unavailable storage', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__storage = { get: Storage.prototype.getItem, set: Storage.prototype.setItem };
			Storage.prototype.getItem = () => { throw new Error('blocked'); };
			Storage.prototype.setItem = () => { throw new Error('blocked'); };
		});
		try {
			await h.mount('Shell', { persistPrefs: true, theme: 'dark' });
			expect(await h.stage.getByTestId('pref-theme').textContent()).toBe('dark');
		} finally {
			// restore in place: reloading the shared page would drop the coverage this worker has recorded so far
			await h.page.evaluate(() => {
				const w = window as any;
				Storage.prototype.getItem = w.__storage.get;
				Storage.prototype.setItem = w.__storage.set;
				delete w.__storage;
			});
		}
	});
});

test('prefsInitScript applies saved prefs before the app runs', async ({ h }) => {
	await seed(h, JSON.stringify({ theme: 'dark', density: 'comfortable' }));
	try {
		const src = await h.lib<string>('prefs.prefsInitScript');
		await h.page.evaluate((code: string) => { document.documentElement.removeAttribute('data-theme'); new Function(code)(); }, src);
		expect(await attr(h, 'data-theme')).toBe('dark');
		expect(await attr(h, 'data-density')).toBe('comfortable');
	} finally { await cleanup(h); }
});

test('touch targets: coarse pointers get 44px controls, fine pointers are unchanged', async ({ h, browser }) => {
	// desktop (fine pointer): data-touch-targets changes nothing
	await h.mount('Shell', { touchTargets: true, density: 'compact' });
	expect(await attr(h, 'data-touch-targets')).toBe('');
	const fine = await h.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tr-control-h'));
	expect(fine.trim()).toBe('26px');

	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 800 }, baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}` });
	try {
		const page = await ctx.newPage();
		await page.goto('/__harness');
		await page.locator('#stage[data-ready="true"]').waitFor();
		expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
		const vars = () => page.evaluate(() => { const s = getComputedStyle(document.documentElement); return ['--tr-control-h-sm', '--tr-control-h', '--tr-control-h-lg', '--tr-row-h', '--tr-tree-row-h'].map((v) => s.getPropertyValue(v).trim()); });
		await page.evaluate(() => { document.documentElement.dataset.density = 'compact'; });
		expect(await vars()).toEqual(['20px', '26px', '32px', '24px', '22px']);
		await page.evaluate(() => { document.documentElement.dataset.touchTargets = ''; });
		expect(await vars()).toEqual(['44px', '44px', '48px', '44px', '44px']);
		await page.evaluate(() => { document.documentElement.dataset.touchTargets = 'off'; });
		expect(await vars()).toEqual(['20px', '26px', '32px', '24px', '22px']);
		// a density set on a subtree element does not undo it
		await page.evaluate(() => { document.documentElement.dataset.touchTargets = ''; document.body.dataset.density = 'compact'; });
		expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--tr-control-h').trim())).toBe('44px');
	} finally { await ctx.close(); }
});

test.describe('icon registry', () => {
	const reg = (h: any, fn: string, arg: unknown) => h.page.evaluate(([f, a]: [string, unknown]) => (window as any).__h.lib.iconRegistry[f](a), [fn, arg]);
	test.afterEach(async ({ h }) => { await h.page.evaluate(() => (window as any).__h.lib.iconRegistry.unregisterIcons('dataset', 'tbl', 'a', 'b', 'home', 'later', 'unknown-yet')); });

	test('a registered string renders wherever an IconSource is accepted', async ({ h }) => {
		await reg(h, 'registerIcons', { dataset: { path: '<circle data-testid="ds" cx="8" cy="8" r="5"/>' } });
		await h.mount('Button', {}, { props: { icon: 'dataset', 'aria-label': 'Data' } });
		await expect(h.stage.locator('[data-testid="ds"]')).toHaveCount(1);
		await h.mount('Tag', {}, { props: { icon: 'dataset' } });
		await expect(h.stage.locator('[data-testid="ds"]')).toHaveCount(1);
	});

	test('aliases, overrides, late registration and unknown names', async ({ h }) => {
		await reg(h, 'registerIcons', { dataset: { path: '<path data-testid="p1" d="M1 1h4"/>' } });
		await reg(h, 'registerIconAliases', { tbl: 'dataset', a: 'b', b: 'a' });
		await h.mount('Button', {}, { props: { icon: 'tbl', 'aria-label': 'T' } });
		await expect(h.stage.locator('[data-testid="p1"]')).toHaveCount(1);
		// a built-in glyph through an alias
		await reg(h, 'registerIconAliases', { later: 'home' });
		await h.mount('Button', {}, { props: { icon: 'later', 'aria-label': 'T' } });
		await expect(h.stage.locator('svg.tr-icon > *')).not.toHaveCount(0);
		// an override of a built-in name
		await reg(h, 'registerIcons', { home: { path: '<path data-testid="over" d="M0 0"/>' } });
		await h.mount('Button', {}, { props: { icon: 'home', 'aria-label': 'T' } });
		await expect(h.stage.locator('[data-testid="over"]')).toHaveCount(1);
		// a cyclic alias draws nothing but keeps the box
		await h.mount('Button', {}, { props: { icon: 'a', 'aria-label': 'T' } });
		await expect(h.stage.locator('svg.tr-icon')).toHaveCount(1);
		await expect(h.stage.locator('svg.tr-icon > *')).toHaveCount(0);
		// registering after mount updates the icon on screen
		await h.mount('Button', {}, { props: { icon: 'unknown-yet', 'aria-label': 'T' } });
		await reg(h, 'registerIcons', { 'unknown-yet': { path: '<path data-testid="late" d="M0 0"/>' } });
		await expect(h.stage.locator('[data-testid="late"]')).toHaveCount(1);
	});
});

test('urlState reads, writes and reloads the search params', async ({ h }) => {
	const out = await h.page.evaluate(async () => {
		const { urlState } = (window as any).__h.lib.urlStateMod;
		const before = location.search;
		history.replaceState(history.state, '', '/__harness?keep=1&q=hi&page=3&on=true&sel=a&sel=b');
		const s = urlState({ q: '', sort: 'name', page: 1, on: false, sel: [] as string[] }, { debounce: 20 });
		const first = JSON.stringify(s.values);
		s.set({ q: 'x y', sort: 'name' });
		const pending = location.search;
		await new Promise((r) => setTimeout(r, 60));
		const written = location.search;
		s.set({ sel: [], page: 1 });
		s.flush();
		const flushed = location.search;
		s.reset();
		s.flush();
		const reset = location.search;
		history.replaceState(history.state, '', '/__harness?q=again');
		s.reload();
		const reloaded = s.values.q;
		history.replaceState(history.state, '', '/__harness' + before);
		return { first, pending, written, flushed, reset, reloaded };
	});
	h.warnings.length = 0; // SvelteKit warns about direct history calls; the test makes them on purpose (apps pass `replace`)
	expect(JSON.parse(out.first)).toEqual({ q: 'hi', sort: 'name', page: 3, on: true, sel: ['a', 'b'] });
	expect(out.pending).toContain('q=hi');
	expect(out.written).toContain('q=x+y');
	expect(out.written).toContain('keep=1');
	expect(out.written).toContain('page=3');
	expect(out.flushed).not.toContain('sel');
	expect(out.flushed).not.toContain('page');
	expect(out.reset).toBe('?keep=1');
	expect(out.reloaded).toBe('again');
});

test('copyText and shareOrCopy report the outcome and toast', async ({ h }) => {
	await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	expect(await h.page.evaluate(() => (window as any).__h.lib.clipboard.copyText('hello', { success: 'Got it' }))).toBe(true);
	expect(await h.page.evaluate(() => (window as any).__h.api.toasts.items.map((t: any) => t.message))).toContain('Got it');
	expect(await h.page.evaluate(() => navigator.clipboard.readText())).toBe('hello');
	const r = await h.page.evaluate(async () => {
		Object.defineProperty(navigator, 'share', { value: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }, configurable: true });
		const cancelled = await (window as any).__h.lib.clipboard.shareOrCopy({ url: 'https://example.com/a' });
		Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
		const copied = await (window as any).__h.lib.clipboard.shareOrCopy({ url: 'https://example.com/b' }, { success: false });
		return { cancelled, copied };
	});
	expect(r).toEqual({ cancelled: 'cancelled', copied: 'copied' });
	expect(await h.page.evaluate(() => navigator.clipboard.readText())).toBe('https://example.com/b');
});

test('edge branches: failed copy toast, share fallbacks, prefs and urlState options', async ({ h }) => {
	const r = await h.page.evaluate(async () => {
		const lib = (window as any).__h.lib;
		const toasts = (window as any).__h.api.toasts;
		const out: Record<string, unknown> = {};
		const exec = document.execCommand;
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true });
		document.execCommand = () => { throw new Error('no'); };
		out.failed = await lib.clipboard.copyText('keep me');
		out.failToast = toasts.items.at(-1).message;
		out.silent = await lib.clipboard.copyText('x', { failure: false, success: false });
		out.failCustom = await lib.clipboard.copyText('x', { failure: 'Oops' });
		document.execCommand = () => true;
		out.viaExec = await lib.clipboard.writeClipboard('y');
		Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new Error('boom')), configurable: true });
		out.shareFallback = await lib.clipboard.shareOrCopy({ text: 't' });
		Object.defineProperty(navigator, 'share', { value: async () => {}, configurable: true });
		out.shared = await lib.clipboard.shareOrCopy({ title: 'T' });
		out.noText = await lib.clipboard.shareOrCopy({});
		Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
		out.noShare = await lib.clipboard.shareOrCopy({ title: 'T' });
		document.execCommand = exec;
		delete (navigator as any).clipboard;
		// prefs
		localStorage.setItem('p', JSON.stringify({ theme: 'bogus', density: 'compact' }));
		out.prefs = lib.prefs.readPrefs('p');
		lib.prefs.applyPrefs({ theme: 'system', density: 'compact' });
		lib.prefs.applyPrefs({});
		out.written = lib.prefs.writePrefs({ theme: 'light' }, 'p');
		localStorage.setItem('p', '3');
		out.num = lib.prefs.readPrefs('p');
		localStorage.removeItem('p');
		document.documentElement.removeAttribute('data-density');
		// urlState
		const { urlState } = lib.urlStateMod;
		const seen: string[] = [];
		const s = urlState({ n: 1, on: true, l: ['a'], q: '' }, { url: () => new URL('http://x/?n=3&on=0&l=&q=z'), replace: (u: URL) => seen.push(u.search), debounce: 0 });
		out.vals = JSON.stringify(s.values);
		s.set({ l: ['b'], on: false });
		s.set({ n: 1, l: ['a'], on: true });
		out.seen = seen;
		return out;
	});
	h.warnings.length = 0;
	expect(r.failed).toBe(false);
	expect(r.failToast).toContain('keep me');
	expect(r.silent).toBe(false);
	expect(r.failCustom).toBe(false);
	expect(r.viaExec).toBe(true);
	expect(r.shareFallback).toBe('copied');
	expect(r.shared).toBe('shared');
	expect(r.noText).toBe('shared');
	expect(r.noShare).toBe('copied');
	expect(r.prefs).toEqual({ density: 'compact' });
	expect(r.written).toBe(true);
	expect(r.num).toEqual({});
	expect(r.vals).toBe(JSON.stringify({ n: 3, on: false, l: [], q: 'z' }));
	expect(r.seen).toEqual(['?n=3&on=false&l=b&q=z', '?q=z']);
});
