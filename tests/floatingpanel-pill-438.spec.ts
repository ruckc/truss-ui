import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { sample, title as caseTitle, wanted } from './helpers';

// #438: FloatingPanel hugs its content (`minWidth`), a compact `shape="pill"`, and a stack that starts with a narrow panel.

if (wanted('FloatingPanel') || wanted('FloatingPanelPill'))
	test.describe('FloatingPanel minWidth and pill (#438)', () => {
		const base = { anchor: 'top-right', title: false, toggle: 'never', open: true, count: 1 };
		const mount = (h: Harness, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('FloatingPanel', { ...base, ...c }, { width: 700, props });
		const fp = (h: Harness, i = 0) => h.stage.getByTestId(`fp-${i}`);
		const box = async (l: ReturnType<Harness['stage']['locator']>) => (await l.boundingBox())!;
		const surface = (h: Harness, i = 0) => fp(h, i).locator('.surface');
		const px = (v: string) => parseFloat(v);

		test('a card keeps its 12rem minimum width by default (unchanged)', async ({ h }) => {
			await mount(h, { title: true, anchor: 'top-left' });
			expect(await surface(h).evaluate((e) => getComputedStyle(e).minWidth)).toBe('192px');
			expect(await fp(h).evaluate((e: HTMLElement) => e.style.getPropertyValue('--tr-fp-min-w'))).toBe('');
			expect(await fp(h).getAttribute('data-shape')).toBeNull();
			expect(await surface(h).evaluate((e) => getComputedStyle(e).borderRadius)).not.toBe('9999px');
		});

		test('minWidth="0" sets --tr-fp-min-w and the card hugs its content', async ({ h }) => {
			await mount(h, { minWidth: '0' }, { pillFirst: false });
			expect(await fp(h).evaluate((e: HTMLElement) => e.style.getPropertyValue('--tr-fp-min-w'))).toBe('0');
			expect(await surface(h).evaluate((e) => getComputedStyle(e).minWidth)).toBe('0px');
			// the content is a "Button 0" button inside md padding: the surface is that plus 2 x 12px padding and 2 x 1px border
			const btn = await box(fp(h).getByTestId('fp-btn-0'));
			const s = await box(surface(h));
			expect(s.width).toBeLessThan(192);
			expect(Math.round(s.width)).toBe(Math.round(btn.width + 24 + 2));
		});

		test('a card with a title and actions shows exactly one action control in its header', async ({ h }) => {
			await mount(h, { title: true, withActions: true, anchor: 'top-left' });
			await expect(h.stage.getByRole('button', { name: 'Act' })).toHaveCount(1);
			await expect(fp(h).locator('header').getByRole('button', { name: 'Act' })).toHaveCount(1);
		});

		test('minWidth takes any CSS length', async ({ h }) => {
			await mount(h, { minWidth: '20rem', title: true });
			expect(Math.round((await box(surface(h))).width)).toBe(320);
		});

		test('pill: fully rounded, an even 4px ring around a 32px button, hugging it, flush to the corner', async ({ h }) => {
			await mount(h, { shape: 'pill' });
			const canvas = await box(h.stage.getByTestId('canvas'));
			const s = await box(surface(h));
			const b = await box(fp(h).getByTestId('fp-btn-0'));
			expect(b.width).toBe(32);
			expect(b.height).toBe(32);
			// 32 + 2 x 4 padding + 2 x 1 border, on both axes
			expect(s.width).toBe(42);
			expect(s.height).toBe(42);
			const ring = [b.x - s.x, b.y - s.y, s.x + s.width - (b.x + b.width), s.y + s.height - (b.y + b.height)];
			expect(ring).toEqual([5, 5, 5, 5]);
			const cs = await surface(h).evaluate((e) => { const c = getComputedStyle(e); return { r: c.borderTopLeftRadius, o: c.overflow, min: c.minWidth }; });
			expect(px(cs.r)).toBeGreaterThanOrEqual(s.height / 2);
			expect(cs.o).toBe('visible'); // an inner focus ring is not clipped by the round edge
			expect(cs.min).toBe('0px');
			const pad = await fp(h).locator('.body').evaluate((e) => getComputedStyle(e).padding);
			expect(pad).toBe('4px');
			expect(Math.round(canvas.x + canvas.width - (s.x + s.width))).toBe(12);
			expect(Math.round(s.y - canvas.y)).toBe(12);
			expect(await h.audit()).toEqual([]);
		});

		test('pill: no header even with a title, which becomes the accessible name; label without a title', async ({ h }) => {
			await mount(h, { shape: 'pill', title: true, withActions: true });
			await expect(fp(h).locator('header')).toHaveCount(0);
			await expect(fp(h).getByRole('button', { name: 'Act' })).toHaveCount(0);
			await expect(h.stage.getByRole('region', { name: 'Panel 1' })).toHaveCount(1);
			expect(await surface(h).getAttribute('aria-labelledby')).toBeNull();
			await mount(h, { shape: 'pill' });
			await expect(h.stage.getByRole('region', { name: 'Floating 1' })).toHaveCount(1);
		});

		test('pill: an inherited --tr-fp-min-w does not widen it; a card takes it, and an explicit minWidth still wins', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true }, { pillFirst: true });
			await h.stage.getByTestId('canvas').evaluate((e: HTMLElement) => e.style.setProperty('--tr-fp-min-w', '15rem'));
			await h.settle(100);
			expect((await box(surface(h, 0))).width).toBe(42);
			expect(Math.round((await box(surface(h, 1))).width)).toBe(240);
			await mount(h, { shape: 'pill', minWidth: '4rem' });
			await h.stage.getByTestId('canvas').evaluate((e: HTMLElement) => e.style.setProperty('--tr-fp-min-w', '15rem'));
			expect((await box(surface(h))).width).toBe(64);
		});

		test('pill: many buttons in a narrow canvas wrap and stay on it; the next stacked panel sits below the real height', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true }, { pillFirst: true, pillButtons: 10, canvasHeight: 500 });
			const cv = h.stage.getByTestId('canvas');
			await cv.evaluate((e: HTMLElement) => (e.style.width = '160px'));
			await h.settle(150);
			const c = await box(cv);
			const btns = fp(h).locator('button');
			expect(await btns.count()).toBe(10);
			for (const b of await btns.all()) {
				const bb = await box(b);
				expect(bb.x).toBeGreaterThanOrEqual(c.x);
				expect(bb.x + bb.width).toBeLessThanOrEqual(c.x + c.width);
				expect(bb.y).toBeGreaterThanOrEqual(c.y);
			}
			const [a, b] = [await box(fp(h, 0)), await box(fp(h, 1))];
			const s0 = await box(surface(h, 0));
			expect(s0.height).toBeGreaterThan(100); // wrapped onto several rows
			expect(a.height).toBe(s0.height); // not clamped
			expect(b.y).toBe(a.y + a.height + 8);
		});

		test('pill: with neither title nor label it is not a region, and warns in dev; actions warn too', async ({ h }) => {
			await mount(h, { shape: 'pill' }, { label: null });
			await expect(h.stage.getByRole('region')).toHaveCount(0);
			expect(await surface(h).getAttribute('aria-label')).toBeNull();
			await expect.poll(() => h.warnings.join('\n')).toContain('needs a `label`');
			h.warnings.length = 0;
			await mount(h, { shape: 'pill', title: true, withActions: true });
			await expect.poll(() => h.warnings.join('\n')).toContain('`actions` is not shown');
			h.warnings.length = 0;
			await mount(h, { shape: 'pill' });
			await h.settle(100);
			expect(h.warnings).toEqual([]);
		});

		test('pill: padding and minWidth still apply when given', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' });
			expect((await box(surface(h))).width).toBe(34);
			await mount(h, { shape: 'pill', padding: 'md', minWidth: '5rem' });
			const s = await box(surface(h));
			expect(s.width).toBe(80);
			expect(s.height).toBe(58);
		});

		test('pill: the tuck button still tucks it, and sits on the anchor edge', async ({ h }) => {
			await mount(h, { shape: 'pill', toggle: 'always' });
			const tog = fp(h).locator('.tog');
			const t = await box(tog);
			const s = await box(surface(h));
			expect(Math.round(t.x + t.width)).toBe(Math.round(s.x + s.width));
			await tog.click();
			await expect(surface(h)).toBeHidden();
			await expect(tog).toHaveAttribute('aria-expanded', 'false');
		});

		for (const dir of ['ltr', 'rtl'] as const)
			test(`stack at top-right (${dir}): a narrow pill above a card, right edges aligned, the card at the pill's bottom + 8px`, async ({ h }) => {
				await mount(h, { stack: true, count: 2, title: true }, { pillFirst: true, dir });
				await h.settle(100);
				const canvas = await box(h.stage.getByTestId('canvas'));
				const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
				expect(a.width).toBe(42);
				expect(b.width).toBeGreaterThanOrEqual(192);
				expect(a.x + a.width).toBe(b.x + b.width);
				expect(Math.round(canvas.x + canvas.width - (a.x + a.width))).toBe(12);
				expect(b.y).toBe(a.y + a.height + 8);
				expect(await fp(h, 1).evaluate((e: HTMLElement) => e.style.getPropertyValue('--fp-offset'))).toBe('50px');
				expect(await h.audit()).toEqual([]);
			});

		test('stack mirrored for RTL (top-left): left edges aligned, the card at the pill bottom + 8px', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true, anchor: 'top-left' }, { pillFirst: true, dir: 'rtl' });
			await h.settle(100);
			const canvas = await box(h.stage.getByTestId('canvas'));
			const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
			expect(a.x).toBe(b.x);
			expect(Math.round(a.x - canvas.x)).toBe(12);
			expect(b.y).toBe(a.y + a.height + 8);
		});

		test('stack at bottom-right: the card sits above a narrow pill by its real height', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true, anchor: 'bottom-right' }, { pillFirst: true });
			await h.settle(100);
			const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
			expect(a.x + a.width).toBe(b.x + b.width);
			expect(b.y + b.height + 8).toBe(a.y);
		});

		for (const dir of ['ltr', 'rtl'] as const)
			test(`RTL keeps the tuck button on the anchor's edge (${dir}, top-right card)`, async ({ h }) => {
				await mount(h, { title: true, toggle: 'always' }, { dir });
				const t = await box(fp(h).locator('.tog'));
				const s = await box(surface(h));
				expect(Math.round(t.x + t.width)).toBe(Math.round(s.x + s.width));
			});

		// the direction that counts is the computed one: a dir attribute and the CSS direction can disagree
		for (const [dir, css] of [['rtl', 'ltr'], ['ltr', 'rtl']] as const)
			for (const anchor of ['top-right', 'top-left'] as const)
				test(`dir="${dir}" with CSS direction ${css}: the tuck button stays on the ${anchor} edge`, async ({ h }) => {
					await mount(h, { title: true, toggle: 'always', anchor }, { dir });
					await h.stage.getByTestId('canvas').evaluate((e: HTMLElement, d) => (e.style.direction = d), css);
					expect(await fp(h).evaluate((e) => getComputedStyle(e).direction)).toBe(css);
					const t = await box(fp(h).locator('.tog'));
					const s = await box(surface(h));
					if (anchor === 'top-right') expect(Math.round(t.x + t.width)).toBe(Math.round(s.x + s.width));
					else expect(Math.round(t.x)).toBe(Math.round(s.x));
				});

		test('RTL keeps the tuck button on the anchor edge (top-left card)', async ({ h }) => {
			await mount(h, { title: true, toggle: 'always', anchor: 'top-left' }, { dir: 'rtl' });
			expect(Math.round((await box(fp(h).locator('.tog'))).x)).toBe(Math.round((await box(surface(h))).x));
		});

		for (const scheme of ['light', 'dark'] as const)
			test(`axe: a pill stacked above a card, ${scheme}`, async ({ h }) => {
				await h.theme(scheme);
				await mount(h, { stack: true, count: 2, title: true, toggle: 'always' }, { pillFirst: true });
				expect(await h.axe()).toEqual([]);
				await mount(h, { shape: 'pill', title: true });
				expect(await h.axe()).toEqual([]);
			});
	});

if (wanted('FloatingPanelPill'))
	test.describe('FloatingPanelPill matrix (#438)', () => {
		for (const [i, c] of sample('FloatingPanelPill').entries()) {
			test(caseTitle(i, c), async ({ h }) => {
				await h.mount('FloatingPanelPill', c, { width: 700 });
				await h.settle(60);
				const canvas = (await h.stage.getByTestId('canvas').boundingBox())!;
				const p = (await h.stage.getByTestId('fp-0').boundingBox())!;
				if ((c.anchor as string).startsWith('top')) expect(Math.round(p.y - canvas.y)).toBe(12);
				else expect(Math.round(canvas.y + canvas.height - (p.y + p.height))).toBe(12);
				if ((c.anchor as string).endsWith('left')) expect(Math.round(p.x - canvas.x)).toBe(12);
				else expect(Math.round(canvas.x + canvas.width - (p.x + p.width))).toBe(12);
				await expect(h.stage.locator('header')).toHaveCount(0);
				await expect(h.stage.locator('.fp[data-shape="pill"]')).toHaveCount(c.count as number);
				const name = c.title ? 'Panel 1' : 'Floating 1';
				await expect(h.stage.getByRole('region', { name, includeHidden: true })).toHaveCount(1);
				await expect(h.stage.locator('.body').first()).toHaveAttribute('data-padding', c.padding === 'default' ? 'sm' : (c.padding as string));
				if (c.open) expect((await h.stage.getByTestId('fp-0').locator('.surface').boundingBox())!.width).toBeLessThan(192);
				expect(await h.audit()).toEqual([]);
			});
		}
	});
