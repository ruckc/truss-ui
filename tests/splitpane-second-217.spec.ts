import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #217: SplitPane `sizeFrom="second"` (size, min, max and persist belong to the second pane) and the app-wide narrow breakpoint (`configureBreakpoints`).
const sep = (h: any) => h.stage.getByRole('separator');
const attr = async (h: any, name: string) => Number(await sep(h).getAttribute(name));
const w = (h: any, id: string) => h.stage.getByTestId(id).evaluate((el: HTMLElement) => el.parentElement!.getBoundingClientRect().width);
const total = (h: any) => h.stage.locator('.split').evaluate((e: HTMLElement) => e.clientWidth);
const stageW = (h: any, px: number) => h.stage.evaluate((e: HTMLElement, v: number) => { e.style.width = `${v}px`; }, px);
const vp = (h: any, width: number) => h.page.setViewportSize({ width, height: 800 });
const mount = (h: any, props: Record<string, unknown>) => h.mount('SplitPane', { orientation: 'horizontal', size: 50 }, { props: { minFirst: 100, minSecond: 100, ...props } });
const ls = (h: any) => ({
	get: (k: string) => h.page.evaluate((x: string) => localStorage.getItem(x), k),
	set: (k: string, v: string) => h.page.evaluate(([x, y]: string[]) => localStorage.setItem(x, y), [k, v]),
	del: (k: string) => h.page.evaluate((x: string) => localStorage.removeItem(x), k)
});

if (wanted('SplitPane'))
	test.describe('SplitPane: sizeFrom="second"', () => {
		test('size is the second pane, in px, and it keeps its width when the container resizes', async ({ h }) => {
			await mount(h, { sizeFrom: 'second', size: '280px' });
			expect(await w(h, 'second')).toBeCloseTo(280, 0);
			expect(await w(h, 'first')).toBeCloseTo((await total(h)) - 1 - 280, 0);
			await stageW(h, 600);
			await expect.poll(() => w(h, 'second')).toBeCloseTo(280, 0);
			const t = await total(h);
			expect(t).toBeLessThan(600);
			expect(await w(h, 'first')).toBeCloseTo(t - 1 - 280, 0);
			expect(await attr(h, 'aria-valuenow')).toBe(280);
			expect(await attr(h, 'aria-valuemin')).toBe(100);
			// the max follows the container through a ResizeObserver, a frame or more after the resize
			await expect.poll(() => attr(h, 'aria-valuemax')).toBe(t - 101);
		});

		test('the default (first) is unchanged: the first pane keeps its px', async ({ h }) => {
			await mount(h, { size: '280px' });
			await stageW(h, 600);
			await expect.poll(() => w(h, 'first')).toBeCloseTo(280, 0);
		});

		test('a percentage size is a share of the container for the second pane', async ({ h }) => {
			await mount(h, { sizeFrom: 'second', size: 25 });
			expect(await w(h, 'second')).toBeCloseTo((await total(h)) / 4, 0);
			expect(await attr(h, 'aria-valuenow')).toBe(25);
		});

		test('arrow keys move the divider the way they point; Home and End go to the edges; Enter restores defaultSize', async ({ h }) => {
			await mount(h, { sizeFrom: 'second', size: '280px', defaultSize: '200px' });
			const t = await total(h);
			await sep(h).focus();
			await h.page.keyboard.press('ArrowLeft'); // divider left: the second pane grows
			expect(await h.val('size')).toBe('296px');
			await h.page.keyboard.press('Shift+ArrowRight');
			expect(await h.val('size')).toBe('216px');
			await h.page.keyboard.press('Home'); // divider to the start: the second pane is as big as it can be
			expect(await h.val('size')).toBe(`${t - 101}px`);
			await h.page.keyboard.press('End');
			expect(await h.val('size')).toBe('100px');
			await h.page.keyboard.press('Enter');
			expect(await h.val('size')).toBe('200px');
		});

		test('dragging the divider sizes the second pane and respects min and max', async ({ h }) => {
			await mount(h, { sizeFrom: 'second', size: '300px', minSecond: 150, max: 400 });
			const drag = async (dx: number) => {
				const bb = (await sep(h).boundingBox())!;
				const y = bb.y + bb.height / 2;
				await h.page.mouse.move(bb.x, y);
				await h.page.mouse.down();
				await h.page.mouse.move(bb.x + dx, y, { steps: 4 });
				await h.page.mouse.up();
			};
			await drag(-50);
			expect(await w(h, 'second')).toBeCloseTo(350, -1);
			await drag(-300);
			expect(await w(h, 'second')).toBeCloseTo(400, 0);
			await drag(800);
			expect(await w(h, 'second')).toBeCloseTo(150, 0);
		});

		test('max also caps the first pane when sizeFrom is first', async ({ h }) => {
			await mount(h, { size: '200px', max: '300px' });
			await sep(h).focus();
			await h.page.keyboard.press('End');
			expect(await w(h, 'first')).toBeCloseTo(300, 0);
		});

		test('persists the second pane size, and restores it', async ({ h }) => {
			const key = 'sp217';
			await ls(h).del(key);
			await mount(h, { sizeFrom: 'second', size: '280px', persist: key });
			await sep(h).focus();
			await h.page.keyboard.press('ArrowLeft');
			await expect.poll(() => ls(h).get(key)).toBe('{"size":"296px","collapsed":false}');
			await ls(h).set(key, '350px');
			await mount(h, { sizeFrom: 'second', size: '280px', persist: key });
			await expect.poll(() => w(h, 'second')).toBeCloseTo(350, 0);
			await ls(h).del(key);
		});

		test('#219: defaultSize applies when size is unset, with persist: empty storage first, then a stored value', async ({ h }) => {
			const key = 'sp219';
			for (const sizeFrom of ['second', 'first'] as const) {
				await ls(h).del(key);
				await h.mount('SplitPane', { orientation: 'horizontal' }, { omit: ['size'], props: { minFirst: 100, minSecond: 100, sizeFrom, defaultSize: '420px', persist: key } });
				await expect.poll(() => w(h, sizeFrom)).toBeCloseTo(420, 0);
				expect(await attr(h, 'aria-valuenow')).toBe(420);
				await expect.poll(() => ls(h).get(key)).toBe('{"size":"420px","collapsed":false}');
				await ls(h).set(key, '300px');
				await h.mount('SplitPane', { orientation: 'horizontal' }, { omit: ['size'], props: { minFirst: 100, minSecond: 100, sizeFrom, defaultSize: '420px', persist: key } });
				await expect.poll(() => w(h, sizeFrom)).toBeCloseTo(300, 0);
				await sep(h).dblclick();
				await expect.poll(() => w(h, sizeFrom)).toBeCloseTo(420, 0);
				await ls(h).del(key);
			}
		});

		test('#219: with neither size nor defaultSize the split is 50%', async ({ h }) => {
			await h.mount('SplitPane', { orientation: 'horizontal' }, { omit: ['size'], props: { minFirst: 100, minSecond: 100 } });
			expect(await attr(h, 'aria-valuenow')).toBe(50);
		});

		test('collapsing either pane works, and the separator values follow', async ({ h }) => {
			await mount(h, { sizeFrom: 'second', size: '280px', collapsible: 'second' });
			await sep(h).focus();
			await h.page.keyboard.press('Enter');
			expect(await w(h, 'second')).toBeCloseTo(0, 0);
			expect(await attr(h, 'aria-valuenow')).toBe(0);
			await h.page.keyboard.press('Enter');
			expect(await w(h, 'second')).toBeCloseTo(280, 0);
			await mount(h, { sizeFrom: 'second', size: '280px', collapsible: 'first' });
			await sep(h).focus();
			await h.page.keyboard.press('Enter');
			expect(await w(h, 'first')).toBeCloseTo(0, 0);
			expect(await w(h, 'second')).toBeCloseTo((await total(h)) - 1, 0);
			expect(await attr(h, 'aria-valuenow')).toBe(await attr(h, 'aria-valuemax'));
		});

		test('vertical: the second pane is the bottom, sized in px', async ({ h }) => {
			await h.stage.evaluate((e: HTMLElement) => { e.style.height = '400px'; });
			await h.mount('SplitPane', { orientation: 'vertical', size: 50 }, { props: { sizeFrom: 'second', size: '120px', minFirst: 50, minSecond: 50 } });
			await expect.poll(() => h.stage.getByTestId('second').evaluate((el: HTMLElement) => el.parentElement!.getBoundingClientRect().height)).toBeCloseTo(120, 0);
			await sep(h).focus();
			await h.page.keyboard.press('ArrowUp'); // divider up: the second pane grows
			expect(await h.val('size')).toBe('136px');
		});
	});

if (wanted('SplitPane') || wanted('BottomNav') || wanted('Navbar'))
	test.describe('configureBreakpoints', () => {
		const set = (h: any, narrow: number) => h.page.evaluate((n: number) => (window as any).__h.lib.breakpointsMod.configureBreakpoints({ narrow: n }), narrow);
		test.afterEach(async ({ h }) => { await h.page.evaluate(() => (window as any).__h.lib.breakpointsMod.resetBreakpoints()); });

		test('moves the default for BottomNav, Navbar and SplitPane, and a prop still overrides it', async ({ h }) => {
			await set(h, 768);
			const nav = h.page.locator('nav[aria-label="Primary"]');
			await h.mount('BottomNav', { framed: false, items: 4, showBelow: undefined });
			await vp(h, 768);
			await expect(nav).toBeVisible();
			await vp(h, 769);
			await expect(nav).toBeHidden();
			await h.mount('BottomNav', { framed: false, items: 4, showBelow: 500 });
			await vp(h, 600);
			await expect(nav).toBeHidden();

			await vp(h, 1000);
			await h.mount('BottomNavShell', { hideMenu: true });
			await vp(h, 768);
			await expect(h.page.getByRole('link', { name: 'Alpha' })).toBeHidden();
			await vp(h, 769);
			await expect(h.page.getByRole('link', { name: 'Alpha' })).toBeVisible();

			await h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0 }, { props: { narrow: 'first' } });
			await vp(h, 768);
			await expect(h.stage.getByTestId('second')).toBeHidden();
			await vp(h, 769);
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0 }, { props: { narrow: 'first', breakpoint: 400 } });
			await vp(h, 500);
			await expect(h.stage.getByTestId('second')).toBeVisible();
		});

		test('the device flags follow it unless configureDevice overrode them', async ({ h }) => {
			await set(h, 768);
			await h.page.evaluate(() => (window as any).__h.lib.deviceMod.resetDevice());
			await vp(h, 700);
			const flags = () => h.page.evaluate(async () => { const d = (window as any).__h.lib.deviceMod.device; d.phone; await new Promise((r) => setTimeout(r, 50)); return [d.phone, d.narrow]; });
			expect(await flags()).toEqual([true, true]);
			await vp(h, 800);
			await expect.poll(() => h.page.evaluate(() => (window as any).__h.lib.deviceMod.device.phone)).toBe(false);
			await h.page.evaluate(() => (window as any).__h.lib.deviceMod.configureDevice({ phone: '(max-width: 1000px)' }));
			await set(h, 500);
			await expect.poll(() => h.page.evaluate(() => { const d = (window as any).__h.lib.deviceMod.device; return [d.phone, d.narrow]; })).toEqual([true, false]);
			await h.page.evaluate(() => (window as any).__h.lib.deviceMod.resetDevice());
		});
	});

if (wanted('SplitPane'))
	test.describe('breakpoints module', () => {
		test('ignores invalid and unchanged widths, notifies subscribers once per change, and unsubscribes', async ({ h }) => {
			const r = await h.page.evaluate(() => {
				const m = (window as any).__h.lib.breakpointsMod;
				let calls = 0;
				const off = m.onBreakpointsChange(() => calls++);
				m.configureBreakpoints({});
				m.configureBreakpoints({ narrow: 0 });
				m.configureBreakpoints({ narrow: -5 });
				m.configureBreakpoints({ narrow: NaN });
				m.configureBreakpoints({ narrow: Infinity });
				m.configureBreakpoints({ narrow: m.NARROW_BREAKPOINT });
				const untouched = [m.narrowBreakpoint(), calls];
				m.configureBreakpoints({ narrow: 900 });
				const changed = [m.narrowBreakpoint(), calls];
				m.resetBreakpoints();
				const reset = [m.narrowBreakpoint(), calls];
				off();
				m.configureBreakpoints({ narrow: 700 });
				const afterOff = [m.narrowBreakpoint(), calls];
				m.resetBreakpoints();
				return { untouched, changed, reset, afterOff };
			});
			expect(r).toEqual({ untouched: [640, 0], changed: [900, 1], reset: [640, 2], afterOff: [700, 2] });
		});
	});
