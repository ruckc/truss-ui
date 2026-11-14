import { test, expect, Harness } from './fixtures';
import { wanted } from './helpers';

const api = <T>(h: Harness, f: (api: any) => T | Promise<T>): Promise<T> =>
	h.page.evaluate(`(async () => { const api = window.__h.api; return await (${f.toString()})(api); })()`) as Promise<T>;
const vp = (h: Harness, width: number) => h.page.setViewportSize({ width, height: 800 });

// #210: PageHeader meta wraps on phones
if (wanted('PageHeader'))
	test.describe('PageHeader on a phone (#210)', () => {
		for (const name of ['PageHeader', 'Page'] as const)
			test(`${name}: four meta badges wrap, the page does not scroll sideways and the title stays readable`, async ({ h }) => {
				await vp(h, 393);
				await h.mount(name, { icon: true, meta: true, manyMeta: true, actions: true }, { width: 393 });
				const hdr = (await h.stage.locator('header.ph').boundingBox())!;
				expect(hdr.width).toBeLessThanOrEqual(393);
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
				const meta = h.stage.locator('.meta');
				expect((await meta.boundingBox())!.width).toBeLessThanOrEqual(393);
				const title = h.stage.getByTestId('page-title');
				expect((await title.boundingBox())!.width).toBeGreaterThan(60);
				expect(await title.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
			});

		test('wide: title and meta stay on one line', async ({ h }) => {
			await h.mount('PageHeader', { meta: true, manyMeta: true }, { width: 1000 });
			const t = (await h.stage.getByTestId('page-title').boundingBox())!;
			const m = (await h.stage.locator('.meta').boundingBox())!;
			expect(Math.abs(t.y + t.height / 2 - (m.y + m.height / 2))).toBeLessThan(12);
		});
	});

// #211: attribute passthrough
if (wanted('Page'))
	test.describe('attribute passthrough (#211)', () => {
		test('Page: headerAttrs on the header, bodyAttrs on the body, data-* still on the heading', async ({ h }) => {
			await h.mount('Page', { attrs: true });
			await expect(h.stage.locator('header')).toHaveAttribute('data-testid', 'hdr');
			await expect(h.stage.getByTestId('bdy')).toHaveClass(/body/);
			await expect(h.stage.getByTestId('bdy')).toHaveClass(/extra/);
			await expect(h.stage.getByTestId('page-title')).toHaveText('Datasets');
		});
		test('PageHeader: headerAttrs merge class onto the header', async ({ h }) => {
			await h.mount('PageHeader', { attrs: true });
			await expect(h.stage.getByTestId('hdr')).toHaveClass(/ph.*extra/);
			expect(await h.stage.getByTestId('hdr').evaluate((e) => e.tagName)).toBe('HEADER');
		});
		test('DesktopOnly: root rest attributes and copyAttrs / shareAttrs', async ({ h }) => {
			await h.mount('DesktopOnly', { gate: 'on', attrs: true });
			await expect(h.stage.getByTestId('gate')).toHaveAttribute('data-desktop-only', 'true');
			await expect(h.stage.getByTestId('copy')).toHaveText('Copy link');
			await expect(h.stage.getByTestId('share')).toHaveText('Share');
		});
		test('ItemList: rowAttrs on the li, linkAttrs on the link / button / static main; a row may have none', async ({ h }) => {
			await h.mount('ItemList', { href: 'all', attrs: true });
			await expect(h.stage.getByTestId('row-r1')).toHaveAttribute('data-index', '0');
			expect(await h.stage.getByTestId('row-r1').evaluate((e) => e.tagName)).toBe('LI');
			expect(await h.stage.getByTestId('link-r2').evaluate((e) => e.tagName)).toBe('A');
			await expect(h.stage.getByTestId('row-r3')).toHaveCount(0);
			await h.mount('ItemList', { href: false, onselect: true, attrs: true });
			expect(await h.stage.getByTestId('link-r1').evaluate((e) => e.tagName)).toBe('BUTTON');
			await h.mount('ItemList', { href: false, onselect: false, attrs: true });
			expect(await h.stage.getByTestId('link-r1').evaluate((e) => e.tagName)).toBe('DIV');
		});
		test('Input mono: monospace with tabular numbers, no spellcheck; plain Input unchanged', async ({ h }) => {
			await h.mount('Input', {}, { props: { mono: true, 'data-testid': 'in' } });
			const input = h.stage.getByTestId('in');
			const st = await input.evaluate((e) => { const c = getComputedStyle(e); return { f: c.fontFamily, v: c.fontVariantNumeric, s: e.getAttribute('spellcheck'), a: e.getAttribute('autocorrect') }; });
			expect(st.f).toContain('mono');
			expect(st.v).toContain('tabular-nums');
			expect([st.s, st.a]).toEqual(['false', 'off']);
			await h.mount('Input', {}, { props: { mono: true, spellcheck: true, 'data-testid': 'in' } });
			await expect(h.stage.getByTestId('in')).toHaveAttribute('spellcheck', 'true');
			await h.mount('Input', {}, { props: { 'data-testid': 'in' } });
			expect(await h.stage.getByTestId('in').evaluate((e) => getComputedStyle(e).fontVariantNumeric)).not.toContain('tabular');
			await expect(h.stage.getByTestId('in')).not.toHaveAttribute('spellcheck', 'false');
		});
	});

// #212: stacked SplitPane heights
if (wanted('SplitPane'))
	test.describe('SplitPane narrow stack heights (#212)', () => {
		const mount = (h: Harness, combo: Record<string, unknown>) =>
			h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0, narrow: 'stack', ...combo }, { width: 400 });
		test('a fill-height first pane keeps a usable height and the second pane sits below it', async ({ h }) => {
			await vp(h, 400);
			await mount(h, { fillFirst: true });
			await h.stage.locator('.split').evaluate((e: HTMLElement) => { e.style.height = '700px'; });
			const a = (await h.stage.locator('.pane.first').boundingBox())!;
			const b = (await h.stage.locator('.pane.second').boundingBox())!;
			expect(a.height).toBeGreaterThanOrEqual(190);
			expect(b.height).toBeGreaterThanOrEqual(190);
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
			// the free space is shared
			expect(a.height + b.height).toBeGreaterThan(650);
			expect((await h.stage.getByTestId('first').boundingBox())!.height).toBeGreaterThanOrEqual(190);
		});
		test('narrowSize sets the first pane height', async ({ h }) => {
			await vp(h, 400);
			await mount(h, { fillFirst: true, narrowSize: '300px' });
			const a = (await h.stage.locator('.pane.first').boundingBox())!;
			expect(Math.round(a.height)).toBe(300);
			const b = (await h.stage.locator('.pane.second').boundingBox())!;
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
		});
		test('above the breakpoint nothing changes', async ({ h }) => {
			await vp(h, 800);
			await mount(h, { fillFirst: true, narrowSize: '300px' });
			const a = (await h.stage.locator('.pane.first').boundingBox())!;
			const b = (await h.stage.locator('.pane.second').boundingBox())!;
			expect(b.x).toBeGreaterThan(a.x + a.width - 1);
		});
	});

// #213: hotkeys inside a Monaco editor
if (wanted('CodeEditor'))
	test.describe('hotkeys inside an editor (#213)', () => {
		test('typing "g e" in a CodeEditor does not fire the sequence; outside it does', async ({ h }) => {
			await h.mount('CodeEditor', { language: 'sql' }, { props: { value: '' }, bind: ['value'] });
			await h.page.waitForFunction(() => document.querySelector('#stage [data-ready]')?.getAttribute('data-ready') === 'true', null, { timeout: 20_000 });
			await api(h, (a) => { const w = window as any; w.__hk = { hits: [], off: a.hotkeys.register('g e', () => w.__hk.hits.push('nav')) }; });
			await h.stage.locator('.monaco-editor .view-lines').first().click();
			await h.page.waitForFunction(() => !!document.activeElement?.closest('.monaco-editor'));
			await h.page.keyboard.type('age', { delay: 20 });
			await h.page.keyboard.type('g e', { delay: 20 });
			expect(await h.page.evaluate(() => (window as any).__hk.hits)).toEqual([]);
			expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).closest('.monaco-editor') !== null)).toBe(true);
			await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
			await h.page.keyboard.press('g'); await h.page.keyboard.press('e');
			expect(await h.page.evaluate(() => (window as any).__hk.hits)).toEqual(['nav']);
			await h.page.evaluate(() => { (window as any).__hk.off(); delete (window as any).__hk; });
		});
		test('isTyping: role=textbox, data-typing hosts, EditContext hosts and Monaco content are text entry; buttons are not', async ({ h }) => {
			const r = await api(h, (api) => {
				const mk = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; document.body.append(d); return d; };
				const host = mk('<div role="textbox" tabindex="0" id="a"></div><div data-typing><span tabindex="0" id="b"></span></div><div class="monaco-editor"><div id="c" tabindex="0"></div></div><button id="d">x</button><div id="e" tabindex="0"></div>');
				const g = (id: string) => host.querySelector('#' + id) as HTMLElement;
				const e = g('e');
				Object.defineProperty(e, 'editContext', { value: {} });
				const out = { a: api.isTyping(g('a')), b: api.isTyping(g('b')), c: api.isTyping(g('c')), d: api.isTyping(g('d')), e: api.isTyping(e), n: api.isTyping(null) };
				host.remove();
				return out;
			});
			expect(r).toEqual({ a: true, b: true, c: true, d: false, e: true, n: false });
		});
	});
