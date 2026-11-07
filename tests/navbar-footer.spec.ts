import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Navbar menuAlign, Navbar/Footer `contained`, Footer brand/meta/links.
const box = async (l: any) => (await l.boundingBox())!;

if (wanted('Navbar'))
	test.describe('Navbar menuAlign', () => {
		const mount = (h: any, extra = {}) => h.mount('Navbar', { start: true, end: true, menu: true, ...extra }, { width: 1100 });
		const links = (h: any) => h.stage.getByRole('link', { name: 'Beta' });

		test('center (default) keeps the menu between start and end', async ({ h }) => {
			await mount(h);
			const [a, e, nb] = [await box(links(h)), await box(h.stage.getByText('End')), await box(h.stage.locator('header'))];
			expect(Math.abs(a.x + a.width / 2 - (nb.x + nb.width / 2))).toBeLessThan(60);
			expect(a.x + a.width).toBeLessThan(e.x);
		});

		test('end places the links at the trailing edge, left of the end content', async ({ h }) => {
			await mount(h, { menuAlign: 'end' });
			const [a, e, nb] = [await box(h.stage.getByRole('link', { name: 'Alpha' })), await box(h.stage.getByText('End')), await box(h.stage.locator('header'))];
			const b = await box(links(h));
			expect(a.x).toBeGreaterThan(nb.x + nb.width / 2);
			expect(b.x + b.width).toBeLessThanOrEqual(e.x);
			expect(e.x - (b.x + b.width)).toBeLessThan(40);
		});

		for (const align of ['center', 'end'])
			test(`collapseBelow moves the links into the drawer (${align})`, async ({ h }) => {
				await h.page.setViewportSize({ width: 500, height: 900 });
				try {
					await mount(h, { menuAlign: align, collapseBelow: 700 });
					await expect(h.stage.getByRole('navigation', { name: 'Site' })).toHaveCount(0);
					await h.stage.getByRole('button', { name: 'Menu' }).click();
					await expect(h.page.getByRole('navigation', { name: 'Site' })).toBeVisible();
				} finally { await h.page.setViewportSize({ width: 1100, height: 900 }); }
			});
	});

if (wanted('Navbar') || wanted('Footer'))
	test.describe('contained Navbar and Footer', () => {
		for (const width of [1440, 375])
			for (const size of [true, 'sm', 'md'] as const)
				test(`content edges match Container (${size}, ${width}px)`, async ({ h }) => {
					await h.mount('ContainedChrome', { size }, { width });
					const ct = await box(h.stage.getByTestId('ct'));
					const inner = await h.stage.evaluate((s: HTMLElement) => { const c = getComputedStyle(s); return s.getBoundingClientRect().width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); });
					for (const [id, side] of [['nb-start', 'l'], ['ft-start', 'l'], ['ft-free', 'l'], ['nb-end', 'r'], ['ft-end', 'r']] as const) {
						if (id === 'ft-end' && width < 640) continue; // the footer stacks, start-aligned, when narrow
						const b = await box(h.stage.getByTestId(id));
						if (side === 'l') expect(Math.abs(b.x - ct.x), id).toBeLessThan(1.5);
						else expect(Math.abs(b.x + b.width - (ct.x + ct.width)), id).toBeLessThan(1.5);
					}
					// the background stays full-bleed
					for (const sel of ['header', 'footer']) {
						const bg = await box(h.stage.locator(sel).first());
						expect(Math.abs(bg.width - inner)).toBeLessThan(1.5);
					}
				});

		test('works with sticky and translucent; default is unchanged', async ({ h }) => {
			await h.mount('ContainedChrome', { size: true, sticky: true, variant: 'translucent' }, { width: 1440 });
			await expect(h.stage.locator('header')).toHaveCSS('position', 'sticky');
			const ct = await box(h.stage.getByTestId('ct'));
			expect(Math.abs((await box(h.stage.getByTestId('nb-start'))).x - ct.x)).toBeLessThan(1.5);
			await h.mount('Navbar', { start: true }, { width: 1440 });
			expect((await box(h.stage.getByText('Brand'))).x - (await box(h.stage)).x).toBeLessThan(40);
			await h.mount('Footer', { start: true }, { width: 1440 });
			await expect(h.stage.locator('.in')).toHaveCSS('padding-left', /^(16|[1-3]\d)px$/);
		});
	});

if (wanted('Footer'))
	test.describe('Footer brand, meta and links', () => {
		const mount = (h: any, width: number, extra = {}) => h.mount('Footer', { brand: true, meta: true, links: true, ...extra }, { width });

		test('wide: meta sits under brand and links share the row, right-aligned', async ({ h }) => {
			await mount(h, 900);
			const [b, m, l, ft] = [await box(h.stage.getByText('Brand')), await box(h.stage.getByText('Meta text')), await box(h.stage.getByRole('link', { name: 'Group two' })), await box(h.stage.locator('footer'))];
			expect(m.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
			expect(m.y - (b.y + b.height)).toBeLessThan(16);
			expect(Math.abs(m.x - b.x)).toBeLessThan(1.5);
			expect(l.y).toBeLessThan(m.y + m.height);
			expect(l.x).toBeGreaterThan(b.x + b.width);
			expect(ft.x + ft.width - (l.x + l.width)).toBeLessThan(40);
		});

		test('narrow: a single column', async ({ h }) => {
			await mount(h, 500);
			const m = await box(h.stage.getByText('Meta text')), l = await box(h.stage.getByRole('link', { name: 'Group one' }));
			expect(l.y).toBeGreaterThan(m.y + m.height - 1);
			expect(Math.abs(l.x - m.x)).toBeLessThan(1.5);
			expect(await h.stage.evaluate((s: HTMLElement) => s.scrollWidth <= s.clientWidth)).toBe(true);
		});

		test('takes precedence over start/center/end', async ({ h }) => {
			await mount(h, 900, { start: true, end: true });
			await expect(h.stage.getByText('Copyright')).toHaveCount(0);
			await expect(h.stage.getByRole('link', { name: 'Social' })).toHaveCount(0);
		});

		test('meta alone renders and the audit is clean', async ({ h }) => {
			await h.mount('Footer', { meta: true }, { width: 900 });
			await expect(h.stage.getByText('Meta text')).toBeVisible();
			expect(await h.audit()).toEqual([]);
		});
	});

if (wanted('Footer'))
	test.describe('Footer regions', () => {
		test('start + end without center: end stays right-aligned, start left', async ({ h }) => {
			await h.mount('Footer', { variant: 'plain', start: true, center: false, end: true }, { width: 1000 });
			const inner = await box(h.stage.locator('footer .in'));
			const s = await box(h.stage.locator('footer .s'));
			const e = await box(h.stage.locator('footer .e'));
			expect(s.x).toBeLessThan(inner.x + inner.width / 3);
			// end's content sits against the trailing edge, not in the middle column
			const last = await box(h.stage.locator('footer .e > *').last());
			expect(inner.x + inner.width - (last.x + last.width)).toBeLessThan(40);
			expect(e.x).toBeGreaterThan(inner.x + inner.width / 2);
		});
	});
