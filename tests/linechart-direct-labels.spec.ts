import { test, expect } from './fixtures';
import { wanted } from './helpers';

const base = { nulls: false, dates: false, zeroBaseline: false, directLabels: false, title: false, subtitle: false, series: 1, area: false, stacked: false };
const x = Array.from({ length: 8 }, (_, i) => i + 1);
const rise = (end: number) => x.map((_, i) => Math.round(((end * (i + 1)) / 8) * 10) / 10);

if (wanted('LineChart')) {
	test.describe('spreadLabels and label helpers', () => {
		test('two labels within one line height are pushed a full gap apart', async ({ h }) => {
			const r = await h.lib<number[]>('chartUtil.spreadLabels', [100, 106], 22, 10, 200);
			expect(r[1] - r[0]).toBeGreaterThanOrEqual(22);
			expect(r[0]).toBeGreaterThanOrEqual(10);
		});
		test('three clustered labels keep order and spacing; input order is preserved', async ({ h }) => {
			const r = await h.lib<number[]>('chartUtil.spreadLabels', [100, 98, 101], 20, 10, 200);
			const order = [1, 0, 2];
			for (let k = 1; k < 3; k++) expect(r[order[k]] - r[order[k - 1]]).toBeGreaterThanOrEqual(20);
		});
		test('labels pinned at the plot top and bottom stay inside [lo, hi]', async ({ h }) => {
			expect(await h.lib<number[]>('chartUtil.spreadLabels', [0, 1, 2], 20, 10, 200)).toEqual([10, 30, 50]);
			expect(await h.lib<number[]>('chartUtil.spreadLabels', [199, 200, 205], 20, 10, 200)).toEqual([160, 180, 200]);
		});
		test('well separated labels do not move', async ({ h }) => {
			expect(await h.lib<number[]>('chartUtil.spreadLabels', [150, 20, 80], 20, 10, 200)).toEqual([150, 20, 80]);
		});
		test('labelGap, labelsFit, isDisplaced and estimateLabelWidth', async ({ h }) => {
			expect(await h.lib<number>('chartUtil.labelGap', 20)).toBe(22);
			expect(await h.lib<number>('chartUtil.labelGap', 20, 6)).toBe(26);
			expect(await h.lib<boolean>('chartUtil.labelsFit', 3, 22, 0, 44)).toBe(true);
			expect(await h.lib<boolean>('chartUtil.labelsFit', 3, 22, 0, 43)).toBe(false);
			expect(await h.lib<boolean>('chartUtil.labelsFit', 1, 22, 0, 0)).toBe(true);
			expect(await h.lib<boolean>('chartUtil.isDisplaced', 100, 104, 6)).toBe(false);
			expect(await h.lib<boolean>('chartUtil.isDisplaced', 100, 90, 6)).toBe(true);
			expect(await h.lib<number>('chartUtil.estimateLabelWidth', 'abcd', 10)).toBe(23);
			expect(await h.lib<number>('chartUtil.estimateLabelWidth', 'abcd')).toBeGreaterThan(23);
		});
	});

	test.describe('LineChart · direct labels', () => {
		const mount = (h: any, series: { name: string; values: number[] }[], props: Record<string, unknown> = {}, width?: number) =>
			h.mount('LineChart', { ...base, directLabels: true }, { width, props: { x, series, ...props } });
		const pair = [{ name: 'Consumption', values: rise(28) }, { name: 'Solar generation', values: rise(25) }];
		const labels = (h: any) => h.stage.locator('svg text.direct');
		/** One consistent layout: after the web fonts have loaded and the labels re-measured in them, every box read in one go. */
		const geometry = async (h: any) => {
			const g = await h.stage.evaluate(async (stage: HTMLElement) => {
				await document.fonts.ready;
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				const rect = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
				return {
					boxes: [...stage.querySelectorAll('svg text.direct')].map(rect),
					svg: rect(stage.querySelector('svg[role=group]')!),
					fig: rect(stage.querySelector('figure')!),
					x2: +stage.querySelector('line.grid')!.getAttribute('x2')!
				};
			});
			return { boxes: g.boxes, svg: g.svg, fig: g.fig, plotRight: g.svg.l + g.x2 };
		};

		test('two series ending at 28 and 25: no overlap, inside the plot and the panel', async ({ h }) => {
			await mount(h, pair, { title: 'Daily usage vs. solar generation' });
			await expect(labels(h)).toHaveCount(2);
			const { boxes, svg, fig, plotRight } = await geometry(h);
			const [a, b] = boxes.sort((p: any, q: any) => p.t - q.t);
			expect(a.b).toBeLessThanOrEqual(b.t); // no overlapping label boxes
			for (const l of boxes) {
				expect(l.t).toBeGreaterThanOrEqual(svg.t + 12); // plot top
				expect(l.b).toBeLessThanOrEqual(svg.b - 26); // plot bottom
				expect(l.l).toBeGreaterThanOrEqual(plotRight);
				expect(l.r).toBeLessThanOrEqual(svg.r);
				expect(l.r).toBeLessThanOrEqual(fig.r - 12);
			}
			await expect(h.stage.locator('line.leader')).toHaveCount(0); // barely moved: no leaders
			await expect(h.stage.locator('circle.dkey')).toHaveCount(2);
			expect(await h.audit()).toEqual([]);
		});

		test('spacing follows the rendered line height', async ({ h }) => {
			const clustered = [{ name: 'A', values: rise(28) }, { name: 'B', values: rise(27.9) }];
			await mount(h, clustered);
			const gapAt = async () => { const [p, q] = (await geometry(h)).boxes; return Math.abs(p.t - q.t); };
			const small = await gapAt();
			await h.stage.evaluate((el: HTMLElement) => el.style.setProperty('--tr-text-sm', '24px'));
			await mount(h, clustered);
			expect(await gapAt()).toBeGreaterThan(small + 4);
		});

		test('leader lines only when a label is displaced beyond the threshold', async ({ h }) => {
			await mount(h, [{ name: 'A', values: rise(28) }, { name: 'B', values: rise(27.8) }, { name: 'C', values: rise(27.6) }]);
			await expect(labels(h)).toHaveCount(3);
			const n = await h.stage.locator('line.leader').count();
			expect(n).toBeGreaterThanOrEqual(2);
			expect(n).toBeLessThan(3); // the label that stays put has no leader
			const ok = await h.stage.evaluate((root: HTMLElement) => {
				const keys = [...root.querySelectorAll('circle.dkey')];
				return [...root.querySelectorAll('line.leader')].every((l) => keys.some((k) => k.getAttribute('cy') === l.getAttribute('y2')));
			});
			expect(ok).toBe(true);
			await mount(h, [{ name: 'A', values: rise(28) }, { name: 'B', values: rise(5) }]); // well separated: none
			await expect(h.stage.locator('line.leader')).toHaveCount(0);
		});

		test('right margin follows the widest label and stays inside the panel', async ({ h }) => {
			const plotRight = async () => (await geometry(h)).plotRight;
			await mount(h, [{ name: 'A', values: rise(28) }, { name: 'B', values: rise(5) }]);
			const short = await plotRight();
			await mount(h, [{ name: 'A much longer series name', values: rise(28) }, { name: 'B', values: rise(5) }]);
			const long = await plotRight();
			expect(long).toBeLessThan(short - 40);
			const g = await geometry(h);
			for (const l of g.boxes) expect(l.r).toBeLessThanOrEqual(g.svg.r);
			await h.mount('LineChart', base, { props: { x, series: pair, directLabels: false } });
			expect(await plotRight()).toBeGreaterThan(short); // no labels: the small default margin
		});

		test('legend-only fallback when labels cannot fit the height or the width; true forces them', async ({ h }) => {
			const four = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name, i) => ({ name, values: rise(28 - i * 0.1) }));
			await h.mount('LineChart', base, { props: { x, series: four, directLabels: 'auto', height: 100 } });
			await expect(labels(h)).toHaveCount(0);
			await expect(h.stage.locator('.legend li')).toHaveCount(4);
			await h.mount('LineChart', base, { props: { x, series: four, directLabels: true, height: 100 } });
			await expect(labels(h)).toHaveCount(4);
			await h.mount('LineChart', base, { width: 260, props: { x, series: pair, directLabels: 'auto' } }); // too narrow
			await expect(labels(h)).toHaveCount(0);
			await h.mount('LineChart', base, { width: 260, props: { x, series: pair, directLabels: true } });
			await expect(labels(h)).toHaveCount(2);
			await h.mount('LineChart', base, { props: { x, series: pair }, omit: ['directLabels'] }); // default is 'auto'
			await expect(labels(h)).toHaveCount(2);
		});

		test('toggling a series in the legend relays the labels out', async ({ h }) => {
			const four = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name, i) => ({ name, values: rise(28 - i * 0.1) }));
			await h.mount('LineChart', base, { props: { x, series: four, directLabels: 'auto', height: 110 } });
			await expect(labels(h)).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Delta' }).click();
			await h.stage.getByRole('button', { name: 'Charlie' }).click();
			await expect(labels(h)).toHaveCount(2);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await expect(labels(h)).toHaveCount(2);
		});

		test('one series and more than four series show no direct labels, in every mode', async ({ h }) => {
			const many = Array.from({ length: 5 }, (_, i) => ({ name: `S${i}`, values: rise(10 + i * 5) }));
			for (const mode of [true, 'auto', false]) {
				await h.mount('LineChart', base, { props: { x, series: [pair[0]], directLabels: mode } });
				await expect(labels(h)).toHaveCount(0);
				await h.mount('LineChart', base, { props: { x, series: many, directLabels: mode } });
				await expect(labels(h)).toHaveCount(0);
			}
		});

		test('label text uses a text token (>= 4.5:1 on the panel) with a series-colour marker, light and dark', async ({ h }) => {
			await mount(h, pair);
			const ratio = () =>
				h.stage.evaluate((root: HTMLElement) => {
					const rgb = (c: string) => { const k = document.createElement('canvas').getContext('2d')!; k.fillStyle = '#000'; k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); };
					const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
					const fg = lum(rgb(getComputedStyle(root.querySelector('text.direct')!).fill));
					const bg = lum(rgb(getComputedStyle(root.querySelector('figure')!).backgroundColor));
					return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
				});
			expect(await ratio()).toBeGreaterThanOrEqual(4.5);
			await h.theme('dark');
			expect(await ratio()).toBeGreaterThanOrEqual(4.5);
			const fills = await h.stage.locator('circle.dkey').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('fill')));
			const strokes = await h.stage.locator('path.line').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('stroke')));
			expect(fills).toEqual(strokes);
		});
	});
}
