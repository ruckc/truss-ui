import { test, expect } from './fixtures';
import { wanted } from './helpers';

type P = { x: number; y: number };
type Curve = { i: number; side: string; pts: P[] };

if (wanted('Tour'))
	test.describe('Tour connectors, groups, markers and radius', () => {
		const mount = (h: any, combo: Record<string, unknown> = {}) => h.mount('Tour', { open: false, ...combo });
		const start = async (h: any, combo: Record<string, unknown> = {}) => {
			await mount(h, combo);
			await h.stage.getByTestId('start').click();
		};
		const dialog = (h: any, name: string) => h.page.getByRole('dialog', { name });
		const box = async (h: any, id: string) => (await h.stage.locator(`#${id}`).boundingBox())!;
		/** Targets on both sides of, above (or below) the centred card. Rows in step order: First (low left), Second (right), Third (above / below), Fourth (high left). */
		const wide = (h: any, below = false) =>
			h.stage.evaluate((s: HTMLElement, below: boolean) => {
				const at = (id: string, css: string) => ((s.querySelector(`#${id}`) as HTMLElement).style.cssText = `position:absolute;${css}`);
				(s.querySelector('[data-testid=page]') as HTMLElement).style.cssText = 'position:relative;width:1000px;height:900px';
				at('t-a', 'left:20px;top:440px');
				at('t-b', 'right:20px;top:360px');
				at('t-els', `left:600px;top:${below ? 760 : 40}px`);
				at('t-c', 'left:20px;top:300px');
			}, below);
		const curves = (h: any): Promise<Curve[]> =>
			h.page.locator('.tr-tour path.link').evaluateAll((ns: SVGPathElement[]) =>
				ns.map((n) => {
					const v = n.getAttribute('d')!.match(/-?\d+(\.\d+)?/g)!.map(Number);
					return { i: +n.dataset.i!, side: n.dataset.side!, pts: [0, 2, 4, 6].map((k) => ({ x: v[k], y: v[k + 1] })) };
				})
			);
		const rect = (h: any, sel: string) => h.page.locator(sel).first().evaluate((n: Element) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
		const center = async (h: any, i: number) => { const r = await rect(h, `.tr-tour [data-badge="${i}"]`); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
		const near = (a: number, b: number, tol = 1.5) => Math.abs(a - b) <= tol;
		const tgt = async (h: any, id: string) => { const b = await box(h, id); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
		const press = (h: any, k: string) => h.page.keyboard.press(k);
		const settled = async (h: any) => { await expect(h.page.locator('.tr-tour path.link')).toHaveCount(4); await h.page.waitForTimeout(700); };

		test('curve connectors leave the nearest card edge level with the row and enter each target perpendicular to its side', async ({ h }) => {
			await mount(h, { mode: 'overview', connector: 'curve', placement: 'centre' });
			await wide(h);
			await h.stage.getByTestId('start').click();
			await settled(h);
			const card = await rect(h, '.panel.card');
			const byStep = Object.fromEntries((await curves(h)).map((c) => [c.i, c]));
			const [a, b, els, c] = [0, 1, 2, 3].map((i) => byStep[i]);
			expect([a.side, b.side, els.side, c.side]).toEqual(['left', 'right', 'top', 'left']);
			await expect(h.page.locator('.tr-tour path.link').first()).toHaveAttribute('pathLength', '1');
			// left / right edges: the start is on the card edge, level with the row's badge
			for (const [l, i, edge] of [[a, 0, card.x], [b, 1, card.x + card.w], [c, 3, card.x]] as const) {
				const row = await center(h, i);
				expect(near(l.pts[0].x, edge)).toBe(true);
				expect(near(l.pts[0].y, row.y)).toBe(true);
				// it leaves perpendicular to the card edge (first control point level with the start, outwards)
				expect(near(l.pts[1].y, l.pts[0].y)).toBe(true);
				expect(Math.sign(l.pts[1].x - l.pts[0].x)).toBe(edge === card.x ? -1 : 1);
			}
			// the top edge: the start is on it; the curve rises
			expect(near(els.pts[0].y, card.y)).toBe(true);
			expect(near(els.pts[1].x, els.pts[0].x)).toBe(true);
			expect(els.pts[1].y).toBeLessThan(els.pts[0].y);
			// each ends on the target's facing side and arrives perpendicular to it
			const ta = await tgt(h, 't-a'), tb = await tgt(h, 't-b'), te = await tgt(h, 't-els'), tc = await tgt(h, 't-c');
			expect(near(a.pts[3].x, ta.x + ta.w)).toBe(true);
			expect(near(a.pts[2].y, a.pts[3].y)).toBe(true);
			expect(a.pts[2].x).toBeGreaterThan(a.pts[3].x);
			expect(near(b.pts[3].x, tb.x)).toBe(true);
			expect(near(c.pts[3].x, tc.x + tc.w)).toBe(true);
			expect(near(els.pts[3].y, te.y + te.h)).toBe(true);
			expect(near(els.pts[2].x, els.pts[3].x)).toBe(true);
			expect(els.pts[2].y).toBeGreaterThan(els.pts[3].y);
			// the animation is kept
			expect(await h.page.locator('.tr-tour path.link').first().evaluate((n: Element) => getComputedStyle(n).animationName)).toMatch(/draw$/);
		});

		test('a target below the card leaves from the bottom edge', async ({ h }) => {
			await mount(h, { mode: 'overview', connector: 'curve', placement: 'centre' });
			await wide(h, true);
			await h.stage.getByTestId('start').click();
			await settled(h);
			const card = await rect(h, '.panel.card');
			const els = (await curves(h)).find((c) => c.i === 2)!;
			expect(els.side).toBe('bottom');
			expect(near(els.pts[0].y, card.y + card.h)).toBe(true);
			expect(els.pts[1].y).toBeGreaterThan(els.pts[0].y);
			const te = await tgt(h, 't-els');
			expect(near(els.pts[3].y, te.y)).toBe(true);
			expect(els.pts[2].y).toBeLessThan(els.pts[3].y);
		});

		test('the list is ordered by target position and no two connectors cross', async ({ h }) => {
			await mount(h, { mode: 'overview', connector: 'curve', placement: 'centre' });
			await wide(h);
			await h.stage.getByTestId('start').click();
			await settled(h);
			const card = dialog(h, 'Tour');
			// First (low left) and Fourth (high left) swap places so their rows run in the order of their targets
			await expect(card.locator('.callout .title')).toHaveText(['Fourth', 'Second', 'Third', 'First']);
			await expect(card.locator('.callout .badge')).toHaveText(['1', '2', '3', '4']);
			await expect(h.page.locator('.tr-tour .mark').first()).toBeVisible();
			const marks = await h.page.locator('.tr-tour .mark').allTextContents();
			expect(marks.sort()).toEqual(['1', '2', '3', '4']);
			const cs = await curves(h);
			expect(cs).toHaveLength(4);
			const sampled: P[][] = [];
			for (const c of cs) sampled.push(await h.lib('tourGeometry.sample', { pts: c.pts }, 64));
			for (let i = 0; i < sampled.length; i++)
				for (let j = i + 1; j < sampled.length; j++) expect(await h.lib('tourGeometry.polylinesCross', sampled[i], sampled[j]), `links ${i} and ${j}`).toBe(false);
			// the rows are in the same order as their link starts
			const starts = await Promise.all([3, 1, 0].map(async (i) => (await center(h, i)).y));
			expect(starts[0]).toBeLessThan(starts[2]);
		});

		test('straight (default) and none: lines or nothing, in both modes', async ({ h }) => {
			await start(h, { mode: 'overview' });
			await expect(h.page.locator('.tr-tour')).toHaveAttribute('data-connector', 'straight');
			await expect(h.page.locator('.tr-tour line.link')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour path.link')).toHaveCount(0);
			await press(h, 'Escape');
			await start(h, { mode: 'overview', connector: 'off' });
			await expect(dialog(h, 'Tour')).toBeVisible();
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(0);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(4);
			await press(h, 'Escape');
			// steps mode: nothing by default (and the popover keeps its 12px gap), a line or a curve when asked for
			await start(h);
			await expect(dialog(h, 'First')).toBeVisible();
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(0);
			await expect(h.page.locator('.tr-tour')).toHaveAttribute('data-connector', 'none');
			await h.page.waitForTimeout(400);
			const gap = async () => { const p = (await dialog(h, 'First').boundingBox())!, t = await box(h, 't-a'); return Math.round(p.x - (t.x + t.width)); };
			expect(await gap()).toBe(6 + 12);
			await press(h, 'Escape');
			await start(h, { connector: 'straight' });
			await expect(h.page.locator('.tr-tour line.link')).toHaveCount(1);
			await h.page.waitForTimeout(400);
			expect(await gap()).toBe(6 + 28);
			await press(h, 'Escape');
			await start(h, { connector: 'off' });
			await expect(dialog(h, 'First')).toBeVisible();
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(0);
		});

		test('steps mode draws the connector from the popover edge facing the target', async ({ h }) => {
			await start(h, { connector: 'curve' });
			const d = dialog(h, 'First');
			await expect(d).toHaveAttribute('data-side', 'right');
			const link = h.page.locator('.tr-tour path.link');
			await expect(link).toHaveCount(1);
			await expect(link).toHaveAttribute('data-side', 'left');
			await h.page.waitForTimeout(500);
			const c = (await curves(h))[0];
			const p = (await d.boundingBox())!, t = await tgt(h, 't-a');
			expect(near(c.pts[0].x, p.x)).toBe(true);
			// 1px of slack for sub-pixel layout, like near() above
			expect(c.pts[0].y).toBeGreaterThanOrEqual(p.y - 1);
			expect(c.pts[0].y).toBeLessThanOrEqual(p.y + p.height + 1);
			expect(near(c.pts[3].x, t.x + t.w)).toBe(true);
			// vertical placements start from the top or bottom edge
			await press(h, 'ArrowRight');
			await press(h, 'ArrowRight');
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Fourth')).toBeVisible();
			await expect(link).toHaveAttribute('data-side', 'top');
		});

		test('a group target is spotlit as one ring with one connector and one marker', async ({ h }) => {
			await start(h, { group: true, mode: 'overview', connector: 'curve' });
			const card = dialog(h, 'Tour');
			await expect(card.locator('.callout')).toHaveCount(5);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(5);
			await expect(h.page.locator('.tr-tour .ring')).toHaveCount(5);
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(5);
			await expect(h.page.locator('.tr-tour .mark')).toHaveCount(5);
			const union = await h.stage.evaluate((s: HTMLElement) => {
				const a = s.querySelector('#t-a')!.getBoundingClientRect(), b = s.querySelector('#t-els')!.getBoundingClientRect();
				const x = Math.min(a.left, b.left), y = Math.min(a.top, b.top);
				return { x, y, w: Math.max(a.right, b.right) - x, h: Math.max(a.bottom, b.bottom) - y };
			});
			await expect.poll(async () => {
				const c = await h.page.locator('.tr-tour .cut[data-i="0"]').evaluate((n: SVGElement) => ({ x: +n.getAttribute('x')!, y: +n.getAttribute('y')!, w: +n.getAttribute('width')!, h: +n.getAttribute('height')! }));
				return [c.x + 6 - union.x, c.y + 6 - union.y, c.w - 12 - union.w, c.h - 12 - union.h].map((n) => Math.abs(n) < 1.5);
			}).toEqual([true, true, true, true]);
			// every member points at the step text while the overview is up
			const id = await card.locator('.callout[data-i="0"]').locator('.text').getAttribute('id');
			await expect(h.stage.locator('#t-a')).toHaveAttribute('aria-describedby', new RegExp(id!));
			await expect(h.stage.locator('#t-els')).toHaveAttribute('aria-describedby', new RegExp(id!));
			await press(h, 'Escape');
			await expect(h.stage.locator('#t-els')).not.toHaveAttribute('aria-describedby', /.*/);
			// steps mode: one ring around both, and the group counts as one step
			await start(h, { group: true });
			await expect(dialog(h, 'Toolbar').getByText('1 of 5')).toBeVisible();
			await expect(h.page.locator('.tr-tour .ring')).toHaveCount(1);
			// a member that is gone is left out of the ring
			await h.stage.locator('#t-els').evaluate((n: HTMLElement) => n.remove());
			const a = await tgt(h, 't-a');
			await expect.poll(async () => {
				const c = await h.page.locator('.tr-tour .cut').evaluate((n: SVGElement) => ({ x: +n.getAttribute('x')!, w: +n.getAttribute('width')! }));
				return Math.abs(c.x + 6 - a.x) < 1.5 && Math.abs(c.w - 12 - a.w) < 1.5;
			}).toBe(true);
		});

		test('a group whose members are all gone skips the step', async ({ h }) => {
			await mount(h, { group: true });
			await h.stage.evaluate((s: HTMLElement) => s.querySelectorAll('#t-a, #t-els').forEach((n) => n.remove()));
			await h.stage.getByTestId('start').click();
			await expect(dialog(h, 'Second')).toBeVisible();
		});

		test('markers={false} hides every badge and the list reflows without a badge column', async ({ h }) => {
			await start(h, { mode: 'overview', plain: true });
			const card = dialog(h, 'Tour');
			const textX = async () => (await card.locator('.callout').nth(1).locator('.title').boundingBox())!.x - (await card.locator('.callout').nth(1).boundingBox())!.x;
			const plainX = async () => (await card.locator('.callout').first().locator('.title').boundingBox())!.x - (await card.locator('.callout').first().boundingBox())!.x;
			const withBadge = await textX();
			expect(withBadge).toBeGreaterThan(20);
			expect(await plainX()).toBeGreaterThan(20);
			await press(h, 'Escape');
			await start(h, { mode: 'overview', plain: true, markers: false });
			await expect(card.locator('.callout')).toHaveCount(6);
			await expect(card.locator('.badge')).toHaveCount(0);
			await expect(h.page.locator('.tr-tour .mark')).toHaveCount(0);
			// the spotlights and connectors stay
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(4);
			expect(await textX()).toBeLessThan(2);
			expect(await plainX()).toBeLessThan(2);
			// links start on the card edge, level with the entry's title
			const l = await h.page.locator('.tr-tour line.link').first().evaluate((n: SVGElement) => ({ x1: +n.getAttribute('x1')!, y1: +n.getAttribute('y1')!, i: +n.dataset.i! }));
			const cardBox = (await card.boundingBox())!;
			const inside = l.x1 >= cardBox.x - 1 && l.x1 <= cardBox.x + cardBox.width + 1 && l.y1 >= cardBox.y - 1 && l.y1 <= cardBox.y + cardBox.height + 1;
			expect(inside).toBe(true);
			expect(await h.audit()).toEqual([]);
		});

		test('the ring radius comes from the target, a custom property, or the radius prop, in that order of precedence', async ({ h }) => {
			const ring = (i = 0) => h.page.locator('.tr-tour .ring').nth(i);
			const rx = (i = 0) => ring(i).evaluate((n: Element) => getComputedStyle(n).getPropertyValue('rx'));
			const rounded = (r: string) => (h as any).stage.evaluate((s: HTMLElement, r: string) => { const a = s.querySelector('#t-a') as HTMLElement; a.style.borderRadius = r; a.style.width = '100px'; a.style.height = '48px'; }, r);
			await mount(h);
			await rounded('16px');
			await h.stage.getByTestId('start').click();
			// the target's own radius, kept concentric with the padding (16 + 6)
			await expect.poll(() => rx()).toBe('22px');
			expect(await h.page.locator('.tr-tour .cut').first().evaluate((n: Element) => getComputedStyle(n).getPropertyValue('rx'))).toBe('22px');
			// the custom property overrides it when set
			await h.stage.evaluate((s: HTMLElement) => s.style.setProperty('--tr-tour-ring-radius', '9px'));
			await expect.poll(() => rx()).toBe('9px');
			await press(h, 'Escape');
			await h.stage.evaluate((s: HTMLElement) => s.style.removeProperty('--tr-tour-ring-radius'));
			// the prop beats both
			await h.mount('Tour', { open: false, radius: 5 });
			await h.stage.evaluate((s: HTMLElement) => s.style.setProperty('--tr-tour-ring-radius', '9px'));
			await h.stage.getByTestId('start').click();
			await expect.poll(() => rx()).toBe('5px');
			await press(h, 'Escape');
			await h.stage.evaluate((s: HTMLElement) => s.style.removeProperty('--tr-tour-ring-radius'));
			// a group takes the first element's radius; a sharp target gets just the padding
			await mount(h, { group: true, mode: 'overview' });
			await rounded('16px');
			await h.stage.getByTestId('start').click();
			await expect.poll(() => rx(0)).toBe('22px');
			await expect.poll(() => rx(2)).toBe('6px');
			// a percentage radius is taken against the element's size
			await press(h, 'Escape');
			await mount(h);
			await rounded('50%');
			await h.stage.getByTestId('start').click();
			const half = await h.stage.locator('#t-a').evaluate((n: HTMLElement) => Math.min(n.offsetWidth, n.offsetHeight) / 2 + 6);
			await expect.poll(async () => parseFloat(await rx())).toBeCloseTo(half, 0);
		});

		test('link colour and width come from custom properties; both themes keep the connectors visible', async ({ h }) => {
			await start(h, { mode: 'overview', connector: 'curve', stepper: 'dots' });
			const link = h.page.locator('.tr-tour path.link').first();
			await expect(link).toHaveCount(1);
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				const s = await link.evaluate((n: Element) => ({ stroke: getComputedStyle(n).stroke, width: getComputedStyle(n).strokeWidth, fill: getComputedStyle(n).fill }));
				expect(s.stroke).not.toBe('none');
				expect(s.width).toBe('2px');
				expect(s.fill).toBe('none');
			}
			await h.stage.evaluate((s: HTMLElement) => { s.style.setProperty('--tr-tour-link-color', 'rgb(255, 0, 0)'); s.style.setProperty('--tr-tour-link-width', '5px'); });
			expect(await link.evaluate((n: Element) => getComputedStyle(n).stroke)).toBe('rgb(255, 0, 0)');
			expect(await link.evaluate((n: Element) => getComputedStyle(n).strokeWidth)).toBe('5px');
			expect(await h.audit()).toEqual([]);
		});

		test('reduced motion: no connector or ring animation, curve included', async ({ h }) => {
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			await start(h, { mode: 'overview', connector: 'curve' });
			const link = h.page.locator('.tr-tour path.link').first();
			await expect(link).toHaveCount(1);
			expect(await link.evaluate((n: Element) => getComputedStyle(n).animationName)).toBe('none');
			expect(await h.page.locator('.tr-tour .ring').first().evaluate((n: Element) => getComputedStyle(n).transitionDuration)).toMatch(/^(1e-05s|0s)(, (1e-05s|0s))*$/);
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		});

		test('375px phone: the overview card and the steps popover stay on screen', async ({ h }) => {
			await h.page.setViewportSize({ width: 375, height: 700 });
			await start(h, { mode: 'overview', connector: 'curve', markers: false, group: true, tourLabel: true });
			const fits = async (sel: string) => {
				// (the popover glides to its place, so wait for it)
				await expect.poll(async () => { const b = (await h.page.locator(sel).first().boundingBox())!; return b.x >= 0 && b.x + b.width <= 375; }).toBe(true);
				expect(await h.page.locator(sel).first().evaluate((n: HTMLElement) => n.scrollWidth <= n.clientWidth)).toBe(true);
			};
			await fits('.panel.card');
			await expect(dialog(h, 'Tour').getByRole('button', { name: 'Take the tour' })).toBeVisible();
			await dialog(h, 'Tour').getByRole('button', { name: 'Take the tour' }).click();
			await expect(dialog(h, 'Toolbar')).toBeVisible();
			await fits('.panel');
			await press(h, 'Escape');
			await start(h, { stepper: 'segments', stepTitles: true, overview: true });
			await fits('.panel');
			await expect(dialog(h, 'First').getByRole('button', { name: 'Back to overview' })).toBeVisible();
			expect(await h.audit()).toEqual([]);
		});
	});
