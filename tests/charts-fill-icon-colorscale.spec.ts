import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── height="fill" on every chart
const fills = [
	{ name: 'BarChart', probe: 'svg[role=img]', combo: { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 5, title: true }, dflt: 240 },
	{ name: 'Histogram', probe: 'svg[role=group]', combo: { bins: 'auto', domain: false, data: 'many', title: true, range: false }, dflt: 240 },
	{ name: 'ScatterChart', probe: 'svg[role=group]', combo: { points: 12, groups: 0, size: false, labels: false, axisLabels: false, title: true }, dflt: 280 },
	{ name: 'DonutChart', probe: 'svg[role=img]', combo: { slices: 3, centerLabel: true, format: false, title: true, size: 220 }, dflt: 200 }
];

for (const f of fills)
	if (wanted(f.name))
		test.describe(`${f.name} · height='fill'`, () => {
			const mount = (h: any, props: Record<string, unknown>) => h.mount(f.name, f.combo, { props });
			const figH = (h: any) => h.stage.locator('figure').evaluate((el: HTMLElement) => el.getBoundingClientRect().height);

			test('follows the container height and tracks resizes', async ({ h }) => {
				await h.stage.evaluate((el: HTMLElement) => (el.style.height = '420px'));
				await mount(h, { height: 'fill' });
				await expect.poll(async () => Math.abs((await figH(h)) - 372)).toBeLessThan(3); // 420px stage minus its 24px padding
				await h.stage.evaluate((el: HTMLElement) => (el.style.height = '300px'));
				await expect.poll(async () => Math.abs((await figH(h)) - 252)).toBeLessThan(3);
			});

			test('the table toggle keeps working and returns to a sized chart', async ({ h }) => {
				await h.stage.evaluate((el: HTMLElement) => (el.style.height = '400px'));
				await mount(h, { height: 'fill' });
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await h.stage.evaluate((el: HTMLElement) => (el.style.height = '500px'));
				await h.stage.getByRole('button', { name: 'Chart' }).click();
				await expect(h.stage.locator(f.probe).first()).toBeVisible();
			});

			test('a parent without a definite height collapses to the 120px minimum', async ({ h }) => {
				await mount(h, { height: 'fill' });
				await expect(h.stage.locator(f.probe).first()).toBeVisible();
				expect(Math.round((await h.stage.locator(f.probe).first().boundingBox())!.height)).toBeGreaterThanOrEqual(120);
			});

			test('a numeric height keeps working and does not observe the container', async ({ h }) => {
				await mount(h, {});
				expect(Math.round((await h.stage.locator(f.probe).first().boundingBox())!.height)).toBeGreaterThanOrEqual(f.dflt - 1);
				await mount(h, { height: 180 });
				expect(Math.round((await h.stage.locator(f.probe).first().boundingBox())!.height)).toBe(180);
				await expect(h.stage.locator('.fillwrap')).toHaveCount(0);
			});
		});

if (wanted('BarChart'))
	test("BarChart · height='fill' with horizontal bars still grows to fit many categories", async ({ h }) => {
		await h.stage.evaluate((el: HTMLElement) => (el.style.height = '300px'));
		await h.mount('BarChart', { stacked: false, horizontal: true, showValues: true, series: 3, negatives: false, cats: 12, title: true }, { props: { height: 'fill' } });
		await expect(h.stage.locator('svg[role=img]')).toBeVisible();
		expect((await h.stage.locator('svg[role=img]').boundingBox())!.height).toBeGreaterThan(200);
	});

if (wanted('DonutChart'))
	test.describe('DonutChart · height / size', () => {
		const combo = { slices: 3, centerLabel: true, format: false, title: true, size: 220 };
		test('a numeric height is the diameter and overrides size', async ({ h }) => {
			await h.mount('DonutChart', combo, { props: { height: 150 } });
			const b = (await h.stage.locator('svg[role=img]').boundingBox())!;
			expect([Math.round(b.width), Math.round(b.height)]).toEqual([150, 150]);
		});
		test('the size prop still applies without a height', async ({ h }) => {
			await h.mount('DonutChart', combo, {});
			expect(Math.round((await h.stage.locator('svg[role=img]').boundingBox())!.width)).toBe(220);
		});
		test("'fill' is a circle that never exceeds the container width", async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '600px'));
			await h.mount('DonutChart', combo, { props: { height: 'fill' }, width: 260 });
			await expect.poll(async () => Math.round((await h.stage.locator('svg[role=img]').boundingBox())!.width)).toBeLessThanOrEqual(260);
			const b = (await h.stage.locator('svg[role=img]').boundingBox())!;
			expect(Math.round(b.width)).toBe(Math.round(b.height));
			expect(b.width).toBeGreaterThanOrEqual(120);
		});
		test("'fill' in a short container shrinks the donut", async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '300px'));
			await h.mount('DonutChart', combo, { props: { height: 'fill' } });
			await expect.poll(async () => Math.round((await h.stage.locator('svg[role=img]').boundingBox())!.height)).toBeLessThan(220);
		});
	});

// ───────────────────────────── Icon: any px size, spin
if (wanted('Icon'))
	test.describe('Icon · size and spin', () => {
		const mount = (h: any, props: Record<string, unknown>) => h.mount('Icon', { name: 'plus', size: 16, title: false }, { props });

		for (const size of [12, 14, 18, 24, 32])
			test(`${size}px: svg is sized and the stroke stays in screen px`, async ({ h }) => {
				await mount(h, { size });
				const svg = h.stage.locator('svg.tr-icon');
				const b = (await svg.boundingBox())!;
				expect([Math.round(b.width), Math.round(b.height)]).toEqual([size, size]);
				const sw = Number(await svg.getAttribute('stroke-width'));
				expect(sw).toBeGreaterThanOrEqual(1.25);
				expect(sw).toBeLessThanOrEqual(2.5);
				expect(await svg.locator('path, line, polyline').first().evaluate((el: Element) => getComputedStyle(el).vectorEffect)).toBe('non-scaling-stroke');
			});

		test('stroke is 1.5px at 16, scales gently, and is clamped at both ends', async ({ h }) => {
			const sw = async (size: number) => {
				await mount(h, { size });
				return Number(await h.stage.locator('svg.tr-icon').getAttribute('stroke-width'));
			};
			expect(await sw(16)).toBe(1.5);
			expect(await sw(20)).toBe(1.875);
			expect(await sw(8)).toBe(1.25);
			expect(await sw(64)).toBe(2.5);
		});

		test('fractional sizes work; invalid sizes fall back to 16', async ({ h }) => {
			await mount(h, { size: 13.5 });
			expect((await h.stage.locator('svg.tr-icon').boundingBox())!.width).toBeCloseTo(13.5, 1);
			for (const size of [0, -4, NaN]) {
				await mount(h, { size });
				expect(Math.round((await h.stage.locator('svg.tr-icon').boundingBox())!.width)).toBe(16);
			}
		});

		test('definitions and snippets honour any size', async ({ h }) => {
			await h.mount('Icon', { kind: 'def', size: 20, viewBox: '0 0 24 24', title: false }, { props: { size: 30 } });
			expect(Math.round((await h.stage.locator('svg.tr-icon').boundingBox())!.width)).toBe(30);
			await h.mount('Icon', { kind: 'snippet', size: 20, title: false }, { props: { size: 28 } });
			const w = h.stage.locator('.tr-icon-custom');
			expect(Math.round((await w.boundingBox())!.width)).toBe(28);
			expect(Math.round((await w.boundingBox())!.height)).toBe(28);
			await h.mount('Icon', { kind: 'children', size: 20, title: false }, { props: { size: 26 } });
			expect(Math.round((await h.stage.locator('.tr-icon-custom').boundingBox())!.width)).toBe(26);
		});

		test('spin animates a named glyph, a definition and a snippet; off by default', async ({ h }) => {
			const anim = (sel: string) => h.stage.locator(sel).evaluate((el: Element) => getComputedStyle(el).animationName);
			await mount(h, {});
			expect(await anim('svg.tr-icon')).toBe('none');
			await expect(h.stage.locator('.tr-spin')).toHaveCount(0);
			await mount(h, { spin: true });
			expect(await anim('svg.tr-icon')).toContain('tr-icon-spin');
			await h.mount('Icon', { kind: 'def', size: 16, title: false }, { props: { spin: true } });
			expect(await anim('svg.tr-icon')).toContain('tr-icon-spin');
			await h.mount('Icon', { kind: 'snippet', size: 16, title: false }, { props: { spin: true } });
			expect(await anim('.tr-icon-custom')).toContain('tr-icon-spin');
		});

		test('spin slows down under prefers-reduced-motion but keeps turning', async ({ h }) => {
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			await mount(h, { spin: true });
			expect(await h.stage.locator('svg.tr-icon').evaluate((el: Element) => { const cs = getComputedStyle(el); return [cs.animationName, cs.animationDuration]; })).toEqual([expect.stringMatching(/tr-icon-spin$/), '3s']);
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		});

		test('a titled spinning icon keeps its accessible name', async ({ h }) => {
			await h.mount('Icon', { name: 'plus', size: 16, title: true }, { props: { spin: true, size: 24 } });
			await expect(h.stage.getByRole('img', { name: 'Icon title' })).toBeVisible();
		});
	});

// ───────────────────────────── ColorScale: gradient / stops
if (wanted('ColorScale'))
	test.describe('ColorScale · custom gradient and stops', () => {
		const cs = { palette: 'sequential', vertical: false, mid: false, caption: true, label: false };
		const bg = (h: any) => h.stage.locator('.bar').evaluate((e: HTMLElement) => e.style.background);

		test('gradient is used as given and overrides palette', async ({ h }) => {
			await h.mount('ColorScale', cs, { props: { gradient: 'linear-gradient(to left, var(--a), var(--b))' } });
			const v = await bg(h);
			expect(v).toContain('to left');
			expect(v).toContain('--a');
			expect(v).not.toContain('--trc-seq');
		});

		test('stops build a left-to-right gradient, and bottom-to-top when vertical', async ({ h }) => {
			const stops = ['var(--c1)', 'var(--c2)', 'var(--c3)'];
			await h.mount('ColorScale', cs, { props: { stops } });
			let v = await bg(h);
			expect(v).toContain('to right');
			expect(v.indexOf('--c1')).toBeLessThan(v.indexOf('--c2'));
			expect(v.indexOf('--c2')).toBeLessThan(v.indexOf('--c3'));
			expect(v).not.toContain('--trc-seq');
			await h.mount('ColorScale', { ...cs, vertical: true }, { props: { stops } });
			v = await bg(h);
			expect(v).toContain('to top');
			await expect(h.stage.locator('.ends span')).toHaveText(['40+%', '0%']);
		});

		test('gradient wins over stops; fewer than two stops falls back to the palette', async ({ h }) => {
			await h.mount('ColorScale', cs, { props: { gradient: 'linear-gradient(to left, var(--g1), var(--g2))', stops: ['var(--s1)', 'var(--s2)'] } });
			let v = await bg(h);
			expect(v).toContain('--g1');
			expect(v).not.toContain('--s1');
			await h.mount('ColorScale', { ...cs, palette: 'diverging' }, { props: { stops: ['var(--only)'] } });
			v = await bg(h);
			expect(v).toContain('--trc-div-4');
			expect(v).not.toContain('--only');
			await h.mount('ColorScale', cs, { props: { stops: [] } });
			expect(await bg(h)).toContain('--trc-seq-1');
		});

		test('labels, caption and accessible name are unchanged', async ({ h }) => {
			await h.mount('ColorScale', { ...cs, mid: true }, { props: { stops: ['#fff', '#06c'] } });
			await expect(h.stage.getByRole('img', { name: 'Error rate: 0% to 40+%' })).toBeVisible();
			await expect(h.stage.locator('figcaption')).toHaveText('Error rate');
			await expect(h.stage.locator('.ends span')).toHaveText(['0%', '20%', '40+%']);
		});
	});
