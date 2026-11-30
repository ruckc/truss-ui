import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Tabs: headless strip (no panel) and fill mode.  SplitPane: pixel sizes, persistence, collapsible panes.
const doc = { variant: 'document', count: 3, closable: true, disabledTab: false, icons: false, dirty: false };
const VARIANTS = ['line', 'pill', 'document'] as const;
const tab = (h: any, id: string) => h.stage.locator(`[role="tab"][data-id="${id}"]`);
const noPanel = { omit: ['panel'] };

if (wanted('Tabs'))
	test.describe('Tabs: headless strip', () => {
		for (const variant of VARIANTS) {
			test(`${variant}: omitting panel (or panel=false) renders only the strip, and the keyboard still switches tabs`, async ({ h }) => {
				const combo = { ...doc, variant, closable: variant === 'document' };
				for (const opts of [noPanel, { props: { panel: false } }]) {
					await h.mount('Tabs', combo, opts);
					await expect(h.stage.getByRole('tablist')).toBeVisible();
					await expect(h.stage.getByRole('tabpanel')).toHaveCount(0);
					await expect(h.stage.locator('[role="tab"][aria-controls]')).toHaveCount(0);
					await tab(h, 'a').focus();
					await h.page.keyboard.press('ArrowRight');
					await expect(tab(h, 'b')).toHaveAttribute('aria-selected', 'true');
					expect(await h.val('value')).toBe('b');
					await h.page.keyboard.press('End');
					await expect(tab(h, 'c')).toBeFocused();
					expect(await h.val('value')).toBe('c');
					expect(await h.audit()).toEqual([]);
				}
			});

			test(`${variant}: controls(id) supplies aria-controls for app-rendered content`, async ({ h }) => {
				await h.mount('Tabs', { ...doc, variant, closable: variant === 'document' }, { omit: ['panel'], fns: { controls: `(ev) => (id) => 'view-' + id` } });
				for (const id of ['a', 'b', 'c']) await expect(tab(h, id)).toHaveAttribute('aria-controls', `view-${id}`);
				// an id that is not provided leaves the attribute off
				await h.mount('Tabs', { ...doc, variant, closable: variant === 'document' }, { omit: ['panel'], fns: { controls: `(ev) => (id) => id === 'a' ? 'only-a' : undefined` } });
				await expect(tab(h, 'a')).toHaveAttribute('aria-controls', 'only-a');
				await expect(tab(h, 'b')).not.toHaveAttribute('aria-controls');
				// with a panel the built-in ids win
				await h.mount('Tabs', { ...doc, variant, closable: variant === 'document' }, { fns: { controls: `(ev) => (id) => 'view-' + id` } });
				await expect(tab(h, 'a')).toHaveAttribute('aria-controls', /-panel-a$/);
				await expect(h.stage.getByRole('tabpanel')).toHaveAttribute('id', /-panel-a$/);
			});
		}

		test('document: close, reorder and overflow work without a panel', async ({ h }) => {
			await h.mount('Tabs', doc, noPanel);
			await tab(h, 'b').focus();
			await h.page.keyboard.press('Control+Shift+ArrowLeft');
			await expect.poll(async () => (await h.events('reorder')).length).toBe(1);
			expect((await h.events('reorder'))[0].args[0]).toEqual(['b', 'a', 'c']);
			await h.stage.getByRole('button', { name: 'Close Tab C' }).click();
			expect((await h.events('close'))[0].args).toEqual(['c']);
			await expect(tab(h, 'c')).toHaveCount(0);
			await h.mount('Tabs', { ...doc, count: 4 }, { omit: ['panel'], width: 150 });
			await expect(h.stage.getByRole('button', { name: 'All tabs' })).toBeVisible();
			await expect(h.stage.getByRole('button', { name: 'Scroll tabs right' })).toBeVisible();
		});
	});

if (wanted('Tabs'))
	test.describe('Tabs: fill', () => {
		for (const variant of VARIANTS) {
			test(`${variant}: the panel is a padding-free flex child that fills the parent height`, async ({ h }) => {
				await h.page.evaluate(() => { document.getElementById('stage')!.style.cssText = 'padding: 0; height: 300px;'; });
				const combo = { ...doc, variant, closable: variant === 'document' };
				await h.mount('Tabs', combo, { props: { fill: true } });
				const panel = h.stage.getByRole('tabpanel');
				await expect(panel).toHaveCSS('padding', '0px');
				const root = (await h.stage.locator('.tabs').boundingBox())!;
				const p = (await panel.boundingBox())!;
				expect(Math.abs(root.height - 300)).toBeLessThanOrEqual(1);
				expect(Math.abs(p.y + p.height - (root.y + root.height))).toBeLessThanOrEqual(1);
				expect(p.height).toBeGreaterThan(200);
				// without fill the panel keeps its padding and hugs its content
				await h.mount('Tabs', combo);
				await expect(h.stage.getByRole('tabpanel')).toHaveCSS('padding-top', '16px');
				expect((await h.stage.getByRole('tabpanel').boundingBox())!.height).toBeLessThan(100);
				// fill with no panel is harmless
				await h.mount('Tabs', combo, { props: { fill: true }, omit: ['panel'] });
				await expect(h.stage.getByRole('tabpanel')).toHaveCount(0);
				expect(await h.audit()).toEqual([]);
			});
		}
	});

// ───────────────────────────── SplitPane
const sep = (h: any) => h.stage.getByRole('separator');
const num = async (h: any, name: string) => Number(await sep(h).getAttribute(name));
const firstW = async (h: any) => (await h.stage.getByTestId('first').evaluate((el: HTMLElement) => el.parentElement!.getBoundingClientRect())).width;
const ls = (h: any) => ({
	get: (k: string) => h.page.evaluate((x: string) => localStorage.getItem(x), k),
	set: (k: string, v: string) => h.page.evaluate(([x, y]: string[]) => localStorage.setItem(x, y), [k, v]),
	del: (k: string) => h.page.evaluate((x: string) => localStorage.removeItem(x), k)
});
const split = { orientation: 'horizontal', minFirst: 100 };

if (wanted('SplitPane'))
	test.describe('SplitPane: pixel and string sizes', () => {
		test('a px size sets the first pane in pixels, keeps the unit, and exposes pixel separator values', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '280px' }, { props: { minFirst: '100px', minSecond: '100px', defaultSize: '200px' } });
			expect(await firstW(h)).toBeCloseTo(280, 0);
			expect(await num(h, 'aria-valuenow')).toBe(280);
			expect(await num(h, 'aria-valuemin')).toBe(100);
			const total = (await h.stage.locator('.split').evaluate((el: HTMLElement) => el.clientWidth));
			expect(await num(h, 'aria-valuemax')).toBe(total - 101); // the 1px divider counts against the second pane
			await sep(h).focus();
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('size')).toBe('296px');
			await h.page.keyboard.press('Shift+ArrowLeft');
			expect(await h.val('size')).toBe('216px');
			await h.page.keyboard.press('Home');
			expect(await h.val('size')).toBe('100px');
			expect(await num(h, 'aria-valuenow')).toBe(100);
			await h.page.keyboard.press('End');
			expect(await h.val('size')).toBe(`${total - 101}px`);
			await h.page.keyboard.press('Enter'); // not collapsible: restores defaultSize
			expect(await h.val('size')).toBe('200px');
			expect(await firstW(h)).toBeCloseTo(200, 0);
		});

		test('dragging resizes in pixels and respects minimums given as pixels and percentages', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '300px' }, { props: { minFirst: '150px', minSecond: '20%' } });
			const bb = (await sep(h).boundingBox())!;
			const y = bb.y + bb.height / 2;
			await h.page.mouse.move(bb.x, y);
			await h.page.mouse.down();
			await h.page.mouse.move(bb.x + 100, y, { steps: 4 });
			await h.page.mouse.up();
			expect(await h.val('size')).toMatch(/^\d+(\.\d+)?px$/);
			expect(await firstW(h)).toBeCloseTo(400, -1);
			await h.page.mouse.move(bb.x + 100, y);
			await h.page.mouse.down();
			await h.page.mouse.move(0, y, { steps: 4 });
			await h.page.mouse.up();
			expect(await firstW(h)).toBeCloseTo(150, 0);
			const total = (await h.stage.locator('.split').evaluate((el: HTMLElement) => el.clientWidth));
			await sep(h).focus();
			await h.page.keyboard.press('End');
			expect(await firstW(h)).toBeCloseTo(total * 0.8 - 1, 0); // 20% minimum for the second pane
		});

		test('a percentage string and a bare number are both percentages; the number stays a number', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '30%' }, { props: { minFirst: '10%', minSecond: 100 } });
			expect(await num(h, 'aria-valuenow')).toBe(30);
			await sep(h).focus();
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('size')).toBe(32);
			await h.mount('SplitPane', { ...split, size: 40 }, { props: { minFirst: '10%' } });
			await sep(h).focus();
			await h.page.keyboard.press('Home');
			expect(await num(h, 'aria-valuenow')).toBe(10);
		});

		test('vertical px sizes follow the height, and an unparseable size falls back to 50%', async ({ h }) => {
			await h.page.evaluate(() => { document.getElementById('stage')!.style.height = '400px'; });
			await h.mount('SplitPane', { orientation: 'vertical', minFirst: 50, size: 'wide' }, { props: { minFirst: '50px', minSecond: '50px' } });
			expect(await num(h, 'aria-valuenow')).toBe(50);
			await h.mount('SplitPane', { orientation: 'vertical', minFirst: 50, size: '120px' }, { props: { minFirst: '50px', minSecond: '50px' } });
			const h1 = (await h.stage.getByTestId('first').evaluate((el: HTMLElement) => el.parentElement!.getBoundingClientRect())).height;
			expect(h1).toBeCloseTo(120, 0);
			await sep(h).focus();
			await h.page.keyboard.press('ArrowDown');
			expect(await h.val('size')).toBe('136px');
		});

		test('shrinking the container pulls a px size back inside the minimum of the second pane', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '350px' }, { props: { minFirst: '100px', minSecond: '100px' }, width: 800 });
			await h.stage.evaluate((el: HTMLElement) => { el.style.width = '400px'; });
			const room = () => h.stage.locator('.split').evaluate((el: HTMLElement) => el.clientWidth - 101);
			await expect.poll(async () => Math.abs((await firstW(h)) - (await room()))).toBeLessThan(1);
			expect(parseFloat(await h.val('size'))).toBeCloseTo(await room(), 0);
		});

		test('in a zero-width container a px size is kept as is', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '280px' }, { width: 0, props: { minFirst: '100px' } });
			expect(await num(h, 'aria-valuenow')).toBe(280);
			expect(await num(h, 'aria-valuemax')).toBeGreaterThanOrEqual(280);
			await sep(h).focus();
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('size')).toBe('296px');
		});

		test('double-click restores the size the pane mounted with when defaultSize is not given', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '250px' }, { props: { minFirst: '100px' } });
			await sep(h).focus();
			await h.page.keyboard.press('Shift+ArrowRight');
			expect(await h.val('size')).toBe('330px');
			await sep(h).dblclick({ position: { x: 0.5, y: 5 } });
			expect(await h.val('size')).toBe('250px');
		});
	});

if (wanted('SplitPane'))
	test.describe('SplitPane: persist', () => {
		const key = 'tr-test-split-persist';
		test('reads the stored size on mount, writes every change, and a bad value is ignored', async ({ h }) => {
			const s = ls(h);
			try {
				await s.set(key, '300px');
				await h.mount('SplitPane', { ...split, size: '200px' }, { props: { persist: key, minFirst: '100px' } });
				await expect.poll(() => firstW(h)).toBeCloseTo(300, 0);
				expect(await h.val('size')).toBe('300px');
				await sep(h).focus();
				await h.page.keyboard.press('ArrowRight');
				await expect.poll(() => s.get(key)).toBe('{"size":"316px","collapsed":false}');
				await sep(h).dblclick({ position: { x: 0.5, y: 5 } }); // resets to the mount size, not the stored one
				expect(await h.val('size')).toBe('200px');
				await expect.poll(() => s.get(key)).toBe('{"size":"200px","collapsed":false}');

				// a value stored by an earlier version (the bare size) still restores, and percentages come back as numbers
				await s.set(key, '35');
				await h.mount('SplitPane', { ...split, size: 50 }, { props: { persist: key } });
				await expect.poll(() => h.val('size')).toBe(35);
				await sep(h).focus();
				await h.page.keyboard.press('ArrowRight');
				await expect.poll(() => s.get(key)).toBe('{"size":37,"collapsed":false}');

				// garbage is ignored and overwritten with the current size
				await s.set(key, 'wide');
				await h.mount('SplitPane', { ...split, size: 50 }, { props: { persist: key } });
				expect(await h.val('size')).toBe(50);
				await expect.poll(() => s.get(key)).toBe('{"size":50,"collapsed":false}');

				// nothing stored: the bound size is written on mount; a stored value equal to the size changes nothing
				await s.del(key);
				await h.mount('SplitPane', { ...split, size: 60 }, { props: { persist: key } });
				await expect.poll(() => s.get(key)).toBe('{"size":60,"collapsed":false}');
				await h.mount('SplitPane', { ...split, size: 60 }, { props: { persist: key } });
				expect(await h.val('size')).toBe(60);

				// without a key nothing is written
				await s.del(key);
				await h.mount('SplitPane', { ...split, size: 60 });
				await sep(h).focus();
				await h.page.keyboard.press('ArrowRight');
				expect(await s.get(key)).toBeNull();
			} finally {
				await s.del(key);
			}
		});

		test('unavailable storage is ignored', async ({ h }) => {
			try {
				await h.page.evaluate(() => {
					(window as any).__orig = [Storage.prototype.getItem, Storage.prototype.setItem];
					Storage.prototype.getItem = () => { throw new Error('blocked'); };
					Storage.prototype.setItem = () => { throw new Error('blocked'); };
				});
				await h.mount('SplitPane', { ...split, size: 40 }, { props: { persist: key } });
				await sep(h).focus();
				await h.page.keyboard.press('ArrowRight');
				expect(await h.val('size')).toBe(42);
				expect(h.errors).toEqual([]);
			} finally {
				await h.page.evaluate(() => { const o = (window as any).__orig; if (o) { Storage.prototype.getItem = o[0]; Storage.prototype.setItem = o[1]; } });
			}
		});
	});

if (wanted('SplitPane'))
	test.describe('SplitPane: collapsible', () => {
		const first = { ...split, size: '280px' };
		const base = { minFirst: '100px', minSecond: '100px', collapsible: 'first', collapsed: false };
		const bound = { bind: ['collapsed'] };
		const toggle = (h: any) => h.stage.locator('.toggle');

		test.beforeEach(async ({ h }) => { await h.page.evaluate(() => { document.getElementById('stage')!.style.height = '300px'; }); });

		test('the divider button collapses and expands the first pane, keeping its size', async ({ h }) => {
			await h.mount('SplitPane', first, { props: base, ...bound });
			await expect(toggle(h)).toHaveAttribute('aria-label', 'Collapse first pane');
			await expect(toggle(h)).toHaveAttribute('aria-expanded', 'true');
			await toggle(h).click();
			expect(await h.val('collapsed')).toBe(true);
			await expect(toggle(h)).toHaveAttribute('aria-label', 'Expand first pane');
			await expect(toggle(h)).toHaveAttribute('aria-expanded', 'false');
			expect(await firstW(h)).toBe(0);
			await expect(h.stage.locator('.pane.first')).toHaveAttribute('inert', '');
			expect(await num(h, 'aria-valuenow')).toBe(0);
			expect(await num(h, 'aria-valuemin')).toBe(0);
			expect(await h.val('size')).toBe('280px');
			await toggle(h).click();
			expect(await h.val('collapsed')).toBe(false);
			expect(await firstW(h)).toBeCloseTo(280, 0);
			await expect(h.stage.locator('.pane.first')).not.toHaveAttribute('inert');
			expect(await h.audit()).toEqual([]);
		});

		test('Enter toggles, arrows and Home/End expand and resize, double-click resets and expands', async ({ h }) => {
			await h.mount('SplitPane', first, { props: { ...base, defaultSize: '200px' }, ...bound });
			await sep(h).focus();
			await h.page.keyboard.press('Enter');
			expect(await h.val('collapsed')).toBe(true);
			await h.page.keyboard.press('Enter');
			expect(await h.val('collapsed')).toBe(false);
			expect(await h.val('size')).toBe('280px');
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('collapsed')).toBe(false);
			expect(await h.val('size')).toBe('296px');
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('Home');
			expect(await h.val('collapsed')).toBe(false);
			expect(await h.val('size')).toBe('100px');
			await h.page.keyboard.press('Enter');
			await sep(h).dblclick({ position: { x: 0.5, y: 5 } }); // the button sits on the middle of the divider
			expect(await h.val('collapsed')).toBe(false);
			expect(await h.val('size')).toBe('200px');
			await h.page.keyboard.press('Enter');
			const bb = (await sep(h).boundingBox())!;
			await h.page.mouse.move(bb.x, bb.y + 20);
			await h.page.mouse.down();
			await h.page.mouse.move(bb.x + 150, bb.y + 20, { steps: 3 });
			await h.page.mouse.up();
			expect(await h.val('collapsed')).toBe(false);
			expect(await firstW(h)).toBeGreaterThan(100);
		});

		test('collapsing the second pane gives the first the whole container; Enter expands again', async ({ h }) => {
			await h.mount('SplitPane', { ...split, size: '60%' }, { props: { ...base, collapsible: 'second' }, ...bound });
			await expect(toggle(h)).toHaveAttribute('aria-label', 'Collapse second pane');
			await expect(toggle(h)).toHaveAttribute('aria-expanded', 'true');
			await toggle(h).click();
			expect(await h.val('collapsed')).toBe(true);
			const total = await h.stage.locator('.split').evaluate((el: HTMLElement) => el.clientWidth);
			expect(await firstW(h)).toBeGreaterThanOrEqual(total - 1);
			await expect(h.stage.locator('.pane.second')).toHaveAttribute('inert', '');
			expect(await num(h, 'aria-valuenow')).toBe(100); // percent mode: the whole container
			expect(await num(h, 'aria-valuemax')).toBe(100);
			await expect(toggle(h)).toBeVisible();
			await sep(h).focus();
			await h.page.keyboard.press('Enter');
			expect(await h.val('collapsed')).toBe(false);
			expect(await num(h, 'aria-valuemax')).toBeLessThan(100);
		});

		test('vertical panes collapse too, and `collapsed` without `collapsible` does nothing', async ({ h }) => {
			await h.page.evaluate(() => { document.getElementById('stage')!.style.height = '400px'; });
			for (const which of ['first', 'second']) {
				await h.mount('SplitPane', { orientation: 'vertical', minFirst: 50, size: 50 }, { props: { collapsible: which, collapsed: true, minFirst: '50px', minSecond: '50px' }, ...bound });
				await expect(h.stage.locator('.split')).toHaveAttribute('data-collapsed', which);
				await expect(toggle(h)).toHaveAttribute('aria-label', /^Expand /);
				await toggle(h).click();
				expect(await h.val('collapsed')).toBe(false);
				await expect(toggle(h)).toHaveAttribute('aria-label', /^Collapse /);
			}
			await h.mount('SplitPane', { ...split, size: 40 }, { props: { collapsed: true }, ...bound });
			await expect(toggle(h)).toHaveCount(0);
			expect(await firstW(h)).toBeGreaterThan(100);
			await sep(h).focus();
			await h.page.keyboard.press('Enter'); // resets instead
			expect(await h.val('collapsed')).toBe(false);
		});
	});
