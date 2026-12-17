import { test, expect } from './fixtures';
import { wanted } from './helpers';

const base = { nulls: false, dates: false, zeroBaseline: false, directLabels: false, title: false, subtitle: false, series: 1, area: false, stacked: false };
const x = Array.from({ length: 8 }, (_, i) => i + 1);
const vals = [10, 20, 15, 30, 25, 40, 35, 50];

if (wanted('StatTile'))
	test.describe('StatTile · size', () => {
		const mountTile = (h: any, props: Record<string, unknown>) =>
			h.mount('StatTile', { value: 'number', format: false, delta: 'up', good: 'up', spark: false }, { props: { label: 'Revenue', value: 12480, ...props } });
		const px = (h: any, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el: Element, p: string) => parseFloat(getComputedStyle(el).getPropertyValue(p)), prop);

		test('md is 28px, sm is smaller with tighter padding', async ({ h }) => {
			await mountTile(h, {});
			expect(await px(h, '.value', 'font-size')).toBe(28);
			const mdPad = await px(h, '.tile', 'padding-top');
			await mountTile(h, { size: 'sm' });
			expect(await px(h, '.value', 'font-size')).toBeLessThan(28);
			expect(await px(h, '.tile', 'padding-top')).toBeLessThan(mdPad);
		});
		test('--trc-stat-value-size set on an ancestor drives the value', async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => el.style.setProperty('--trc-stat-value-size', '40px'));
			await mountTile(h, {});
			expect(await px(h, '.value', 'font-size')).toBe(40);
			await mountTile(h, { size: 'sm' });
			expect(await px(h, '.value', 'font-size')).toBe(40);
		});
	});

if (wanted('LineChart'))
	test.describe('LineChart · band, reference lines, xFormat, fill, log scales', () => {
		const mount = (h: any, props: Record<string, unknown>, fns?: Record<string, string>, combo: Record<string, unknown> = {}) =>
			h.mount('LineChart', { ...base, ...combo }, { props: { x, series: [{ name: 'Load', values: vals }], ...props }, fns });
		const ticks = (h: any) => h.stage.locator('svg text.tick').allTextContents();
		const noBad = async (h: any) => {
			const bad = await h.stage.evaluate((root: HTMLElement) => [...root.querySelectorAll('svg *')].flatMap((el) => [...el.attributes].filter((a) => /NaN|Infinity|undefined/.test(a.value)).map((a) => a.name)));
			expect(bad).toEqual([]);
		};
		const readout = async (h: any) => {
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
		};

		test('band is drawn, widens the domain, and reads out in tooltip and table', async ({ h }) => {
			const lo = vals.map((v) => v - 5), hi = vals.map((v) => v + 40);
			hi[3] = null as any;
			await mount(h, { band: { lo, hi, label: 'Forecast' } });
			await expect(h.stage.locator('path.band')).toHaveCount(2); // gap at index 3 splits it
			expect(await h.stage.locator('path.band').first().getAttribute('fill')).toBe('var(--trc-s1, light-dark(#2a78d6, #3987e5))');
			expect(Math.max(...(await ticks(h)).map((t: string) => Number(t.replace(/\D/g, ''))))).toBeGreaterThanOrEqual(90);
			await noBad(h);
			await readout(h);
			await expect(h.stage.locator('.tip')).toContainText('Forecast');
			await expect(h.stage.locator('.tip')).toContainText('5 – 50');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th').last()).toHaveText('Forecast');
			await expect(h.stage.locator('tbody tr').nth(0).locator('td').last()).toHaveText('5 – 50');
			await expect(h.stage.locator('tbody tr').nth(3).locator('td').last()).toHaveText('—');
		});
		test('band custom colour, default label, and no tooltip row at a gap', async ({ h }) => {
			const lo = vals.map((v) => v - 5), hi = vals.map((v) => v + 5);
			lo[1] = null as any;
			await mount(h, { band: { lo, hi, color: 'rgb(9, 8, 7)' } });
			expect(await h.stage.locator('path.band').first().getAttribute('fill')).toBe('rgb(9, 8, 7)');
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await expect(h.stage.locator('.tip')).toContainText('Band');
			await svg.press('ArrowRight');
			await expect(h.stage.locator('.tip .band-key')).toHaveCount(0);
		});
		test('band with no series falls back to the neutral colour', async ({ h }) => {
			await mount(h, { series: [], band: { lo: vals, hi: vals.map((v) => v + 1) } });
			expect(await h.stage.locator('path.band').first().getAttribute('fill')).toBe('var(--tr-outline)');
		});
		test('band is ignored when stacked', async ({ h }) => {
			await mount(h, { band: { lo: vals, hi: vals }, area: true, stacked: true });
			await expect(h.stage.locator('path.band')).toHaveCount(0);
		});

		test('referenceLines: emphasised, labelled, in the domain, the accessible name and the table', async ({ h }) => {
			await mount(h, { referenceLines: [{ value: 80, label: 'Limit' }, { value: 0 }] });
			await expect(h.stage.locator('line.ref')).toHaveCount(2);
			await expect(h.stage.locator('text.reflabel')).toHaveText(['Limit']);
			expect(Number((await ticks(h)).find((t: string) => /^\d+$/.test(t) && +t >= 80))).toBeGreaterThanOrEqual(80);
			expect(await h.stage.locator('svg[role=group]').getAttribute('aria-label')).toContain('Limit at 80, Reference at 0');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tfoot tr')).toHaveCount(2);
			await expect(h.stage.locator('tfoot tr').first()).toContainText('Limit');
			await noBad(h);
		});
		test('referenceLines table footer spans the band column too', async ({ h }) => {
			await mount(h, { referenceLines: [{ value: 5, label: 'r' }], band: { lo: vals, hi: vals } });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tfoot td')).toHaveAttribute('colspan', '2');
		});
		test('zeroBaseline alone draws no line', async ({ h }) => {
			await mount(h, {}, undefined, { zeroBaseline: true });
			await expect(h.stage.locator('line.ref')).toHaveCount(0);
		});

		test('xFormat is used by ticks, tooltip and table (numbers)', async ({ h }) => {
			await mount(h, {}, { xFormat: '() => (v) => `W${v}`' });
			expect((await ticks(h)).filter((t: string) => /^W\d/.test(t)).length).toBeGreaterThan(3);
			await readout(h);
			await expect(h.stage.locator('.tip .head')).toHaveText('W1');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr td').first()).toHaveText('W1');
		});
		test('xFormat receives Dates when x is dates', async ({ h }) => {
			await h.mount('LineChart', { ...base, dates: true }, { fns: { xFormat: '() => (d) => (d instanceof Date ? "D" + d.getUTCDate() : "bad")' } });
			const t = await ticks(h);
			expect(t.some((s: string) => /^D\d+$/.test(s))).toBe(true);
			expect(t.includes('bad')).toBe(false);
		});

		test("height='fill' follows the container height", async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '420px'));
			await mount(h, { height: 'fill', title: 'T' });
			const first = await h.stage.locator('svg[role=group]').evaluate((s: SVGElement) => s.getBoundingClientRect().height);
			const fig = await h.stage.locator('figure').evaluate((f: HTMLElement) => f.getBoundingClientRect().height);
			expect(first).toBeGreaterThan(240);
			expect(Math.abs(fig - 372)).toBeLessThan(3); // 420px stage minus its 24px padding
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '300px'));
			await expect.poll(() => h.stage.locator('figure').evaluate((f: HTMLElement) => Math.round(f.getBoundingClientRect().height))).toBeLessThan(255);
			// table toggle keeps working and returns to a sized chart
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '500px')); // resize while no chart is shown
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await expect(h.stage.locator('svg[role=group]')).toBeVisible();
		});
		test('numeric height keeps the px default', async ({ h }) => {
			await mount(h, {});
			expect(await h.stage.locator('svg[role=group]').getAttribute('height')).toBe('240');
			await mount(h, { height: 300 });
			expect(await h.stage.locator('svg[role=group]').getAttribute('height')).toBe('300');
		});

		test('yFormat is used by the y ticks (linear and log), and the default ticks are unchanged', async ({ h }) => {
			const series = [{ name: 'Load', values: [1, 10, 100, 1000, 5000, 20, 30, 40] }];
			await mount(h, { series });
			expect(await ticks(h)).toContain('1K');
			await mount(h, { series }, { yFormat: '() => (v) => `${v} h`' });
			expect(await ticks(h)).toContain('1000 h');
			await mount(h, { yScale: 'log', series }, { yFormat: '() => (v) => `${v} h`' });
			const t = await ticks(h);
			expect(t).toContain('10 h');
			expect(t).not.toContain('1K');
			await readout(h);
			await expect(h.stage.locator('.tip')).toContainText('1 h');
		});

		test('log y: ticks at powers of 10, non-positive values are gaps', async ({ h }) => {
			await mount(h, { yScale: 'log', series: [{ name: 'Load', values: [1, 10, 0, 1000, -5, 50000, 300, 20] }], area: true });
			const t = await ticks(h);
			for (const p of ['1', '10', '100', '1K', '10K', '100K']) expect(t).toContain(p);
			await expect(h.stage.locator('path.line')).toHaveCount(1);
			expect(await h.stage.locator('path.line').getAttribute('d')).toMatch(/M.*M/);
			await expect(h.stage.locator('path.area')).toHaveCount(3);
			await noBad(h);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr').nth(2).locator('td').nth(1)).toHaveText('—');
		});
		test('log y: band, reference lines and stacked handling', async ({ h }) => {
			await mount(h, {
				yScale: 'log', area: true, stacked: 'percent',
				series: [{ name: 'A', values: [5, 50, 500, 5, 50, 500, 5, 50] }],
				band: { lo: [0, 1, 2, 3, 4, 5, 6, 7], hi: [10, 100, 1000, 10, 100, 1000, 10, 100000] },
				referenceLines: [{ value: -1, label: 'bad' }, { value: 1000, label: 'ok' }]
			});
			await expect(h.stage.locator('path.area.stack')).toHaveCount(0);
			await expect(h.stage.locator('line.ref')).toHaveCount(1);
			expect(await ticks(h)).toContain('100K');
			await noBad(h);
			await readout(h);
			await expect(h.stage.locator('.tip')).not.toContainText('Band');
			await h.stage.locator('svg[role=group]').press('ArrowRight');
			await expect(h.stage.locator('.tip')).toContainText('Band');
		});
		test('log y with no positive data falls back to 1–10', async ({ h }) => {
			await mount(h, { yScale: 'log', series: [{ name: 'Load', values: vals.map(() => 0) }] });
			expect(await ticks(h)).toContain('10');
			await noBad(h);
		});
		test('log y with a single magnitude still spans a decade', async ({ h }) => {
			await mount(h, { yScale: 'log', series: [{ name: 'Load', values: vals.map(() => 10) }] });
			expect(await ticks(h)).toEqual(expect.arrayContaining(['10', '100']));
		});

		test('log x: x <= 0 dropped, ticks at powers of 10', async ({ h }) => {
			const lx = [0, -3, 1, 10, 100, 1000, 10000, 100000, 1000000, 5];
			await mount(h, { xScale: 'log', x: lx, series: [{ name: 'Load', values: lx.map((_, i) => i + 1) }] });
			const t = await ticks(h);
			for (const p of ['1', '10', '100', '1,000', '1,000,000']) expect(t).toContain(p);
			await noBad(h);
			await readout(h);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr')).toHaveCount(8);
		});
		test('log x is ignored for date x', async ({ h }) => {
			await h.mount('LineChart', { ...base, dates: true }, { props: { xScale: 'log' } });
			await noBad(h);
			await expect(h.stage.locator('path.line')).toHaveCount(1);
		});
		test('log x over a narrow range stays finite', async ({ h }) => {
			await mount(h, { xScale: 'log', x: [1, 2, 4, 8], series: [{ name: 'Load', values: [1, 2, 3, 4] }] });
			await noBad(h);
		});
	});
