import { test, expect, type Harness } from './fixtures';

// #286: Tabs, Dialog / Drawer / Widget headers, toasts and badges follow the density scale (default values unchanged);
// the toast glyph uses --tr-on-{intent}; the Widget fullscreen backdrop uses --tr-scrim.
const setDensity = (h: Harness, d: string | null) => h.page.evaluate((x) => { if (x) document.documentElement.dataset.density = x; else delete document.documentElement.dataset.density; }, d);
test.afterEach(async ({ h }) => { await setDensity(h, null); });

const px = (h: Harness, sel: string) => h.page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).height));
const minPx = (h: Harness, sel: string) => h.page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).minHeight));
const ctl = (h: Harness) => h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tr-control-h')));
const widgetBase = { icon: true, subtitle: true, editing: false, collapsible: true, expandable: true, settings: 'popover', help: 'text', removable: true, actions: true, state: 'ok', narrow: false };

type Case = { name: string; mount: (h: Harness) => Promise<void>; sel: string; measure: typeof px; def: number };
const CASES: Case[] = [
	{ name: 'Tabs tab', mount: (h) => h.mount('Tabs', { variant: 'line', count: 2, value: 'none' }), sel: '[role="tab"]', measure: px, def: 36 },
	{ name: 'Dialog header', mount: (h) => h.mount('Dialog', { size: 'md', footer: false, alert: false }), sel: 'dialog header', measure: px, def: 44 },
	{ name: 'Widget header', mount: (h) => h.mount('Widget', widgetBase), sel: 'section header', measure: minPx, def: 40 },
	{ name: 'Toast', mount: (h) => h.mount('Toaster', { intent: 'primary', timeout: 0, count: 1 }), sel: '.toast', measure: minPx, def: 40 },
	{ name: 'Badge', mount: (h) => h.mount('Badge', { intent: 'primary', dot: false }), sel: '.tr-badge', measure: px, def: 20 },
	{ name: 'Drawer header', mount: (h) => h.mount('Drawer', { position: 'right', size: 'md', footer: false }), sel: '.tr-drawer header', measure: px, def: 44 }
];

test.describe('Density reaches chrome heights (#286)', () => {
	for (const c of CASES) {
		test(`${c.name}: default unchanged, compact smaller, comfortable larger`, async ({ h }) => {
			await c.mount(h);
			await h.page.locator(c.sel).first().waitFor();
			expect(await c.measure(h, c.sel)).toBe(c.def);
			await setDensity(h, 'default');
			expect(await c.measure(h, c.sel)).toBe(c.def);
			await setDensity(h, 'compact');
			expect(await ctl(h)).toBe(26);
			expect(await c.measure(h, c.sel)).toBeLessThan(c.def);
			await setDensity(h, 'comfortable');
			expect(await ctl(h)).toBe(40);
			expect(await c.measure(h, c.sel)).toBeGreaterThan(c.def);
		});
	}

	test('SegmentedControl small size follows density too', async ({ h }) => {
		await h.mount('SegmentedControl', { size: 'sm', icons: false, labels: true });
		const sel = '[data-size="sm"] button';
		await h.page.locator(sel).first().waitFor();
		expect(await px(h, sel)).toBe(20);
		await setDensity(h, 'compact');
		expect(await px(h, sel)).toBe(16);
		await setDensity(h, 'comfortable');
		expect(await px(h, sel)).toBe(24);
	});
});

test.describe('Toast glyph and Widget scrim use their tokens (#286)', () => {
	for (const intent of ['primary', 'success', 'warning', 'danger']) {
		test(`toast glyph on ${intent} is --tr-on-${intent}`, async ({ h }) => {
			await h.mount('Toaster', { intent, timeout: 0, count: 1 });
			const glyph = h.page.locator('.toast .glyph').first();
			await glyph.waitFor();
			const [got, want] = await glyph.evaluate((e, i) => {
				const probe = document.createElement('i');
				probe.style.color = `var(--tr-on-${i})`;
				document.body.appendChild(probe);
				const w = getComputedStyle(probe).color;
				probe.remove();
				return [getComputedStyle(e).color, w];
			}, intent);
			expect(got).toBe(want);
		});
	}

	test('fullscreen backdrop colour is --tr-scrim', async ({ h }) => {
		await h.mount('Widget', widgetBase);
		const region = h.stage.getByRole('region', { name: 'Tasks' });
		await region.getByRole('button', { name: 'Fullscreen', exact: true }).click();
		await expect(region).toHaveAttribute('data-fullscreen', 'true');
		const [got, want] = await region.evaluate((e) => {
			const probe = document.createElement('i');
			probe.style.color = 'var(--tr-scrim)';
			document.body.appendChild(probe);
			const w = getComputedStyle(probe).color;
			probe.remove();
			return [getComputedStyle(e).boxShadow, w];
		});
		expect(got.startsWith(want)).toBe(true);
		await h.page.keyboard.press('Escape');
	});
});
