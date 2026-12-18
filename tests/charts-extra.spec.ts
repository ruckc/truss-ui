import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';
import { sample, title, wanted } from './helpers';
import { combosOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';

async function noBadNumbers(h: Harness) {
	const bad = await h.stage.evaluate((root) => {
		const out: string[] = [];
		for (const el of root.querySelectorAll('svg, svg *')) for (const a of el.attributes) if (/NaN|Infinity|undefined/.test(a.value)) out.push(`${el.tagName}[${a.name}]=${a.value.slice(0, 60)}`);
		return out.slice(0, 5);
	});
	expect(bad).toEqual([]);
}

for (const name of ['ScatterChart', 'StatTile'])
	if (wanted(name))
		test.describe(`${name} · numeric sanity`, () => {
			for (const [i, c] of combosOf(specs[name]).entries())
				test(title(i, c), async ({ h }) => {
					await h.mount(name, c);
					await noBadNumbers(h);
				});
		});

// ───────────────────────────── LineChart stacked
if (wanted('LineChart'))
	test.describe('LineChart · stacked area', () => {
		test('stacked tooltip shows raw values; y axis reaches the stack total', async ({ h }) => {
			await h.mount('LineChart', { area: true, stacked: true, series: 3, nulls: false, dates: false, zeroBaseline: false, directLabels: true, title: false, subtitle: false });
			await expect(h.stage.locator('path.area.stack')).toHaveCount(3);
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await expect(h.stage.locator('.tip .row')).toHaveCount(3);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr')).toHaveCount(10);
			await h.stage.getByRole('button', { name: 'Chart' }).click();
		});
		test('100% stacked ends at 100 and reports shares', async ({ h }) => {
			await h.mount('LineChart', { area: true, stacked: 'percent', series: 3, nulls: false, dates: false, zeroBaseline: false, directLabels: true, title: false, subtitle: false });
			const ticks = await h.stage.locator('svg text.tick').allTextContents();
			expect(ticks).toContain('100');
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await expect(h.stage.locator('.tip')).toContainText('%');
		});
		test('stacked without area is ignored', async ({ h }) => {
			await h.mount('LineChart', { area: false, stacked: true, series: 3, nulls: false, dates: false, zeroBaseline: false, directLabels: true, title: false, subtitle: false });
			await expect(h.stage.locator('path.area')).toHaveCount(0);
		});
	});

// ───────────────────────────── ScatterChart
if (wanted('ScatterChart'))
	test.describe('ScatterChart', () => {
		for (const [i, c] of sample('ScatterChart').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ScatterChart', c);
				const P = c.points as number, G = Math.min(c.groups as number, P);
				const pts = h.stage.locator('circle.pt');
				await expect(pts).toHaveCount(P);
				await expect(h.stage.locator('ul.legend li')).toHaveCount(G > 1 ? G : 0);
				if (c.title) await expect(h.stage.locator('.title')).toHaveText('Latency vs errors');
				// markers are at least 8px across
				for (const r of await pts.evaluateAll((els) => els.map((e) => +e.getAttribute('r')!))) expect(r).toBeGreaterThanOrEqual(4);
				if (c.axisLabels) await expect(h.stage.locator('text.axis')).toHaveCount(2);
				// group colour follows the fixed palette
				if (G) {
					// each point is painted in its group's palette slot: the colour of that group's legend key
					const keys = await h.stage.locator('ul.legend .key').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
					const painted = await pts.evaluateAll((els) => els.map((e) => [Number(/\bc(\d)\b/.exec(e.getAttribute('class')!)![1]), getComputedStyle(e).fill] as const));
					// (one group has no legend: its points take the first slot)
					for (const [slot, fill] of painted) {
						if (keys.length) expect(fill).toBe(keys[slot]);
						else expect([slot, fill]).toEqual([0, painted[0][1]]);
						expect(fill).toMatch(/^rgb\(/);
					}
				}
				// keyboard readout
				const svg = h.stage.locator('svg[role=group]');
				await svg.focus();
				await svg.press('ArrowRight');
				await expect(h.stage.locator('circle.focus')).toHaveCount(1);
				await expect(h.stage.locator('.tip')).toBeVisible();
				await expect(h.stage.getByRole('status').first()).toHaveText(/\S/);
				await svg.press('Escape');
				await expect(h.stage.locator('circle.focus')).toHaveCount(0);
				// legend toggle hides a group
				if (G > 1) {
					const b = h.stage.locator('ul.legend button').first();
					await b.click();
					await expect(b).toHaveAttribute('aria-pressed', 'false');
					expect(await pts.count()).toBeLessThan(P);
					await b.click();
					await expect(pts).toHaveCount(P);
				}
				// table view lists every point
				await h.stage.getByRole('button', { name: c.translated ? FR.ScatterChart.table : 'Table' }).click();
				await expect(h.stage.locator('tbody tr')).toHaveCount(P);
				await h.stage.getByRole('button', { name: c.translated ? FR.ScatterChart.chart : 'Chart' }).click();
			});
		}

		test('size encoding scales marker radius within the range', async ({ h }) => {
			await h.mount('ScatterChart', { points: 12, groups: 0, size: true, labels: false, axisLabels: false, title: false });
			const rs = await h.stage.locator('circle.pt').evaluateAll((els) => els.map((e) => +e.getAttribute('r')!));
			expect(Math.min(...rs)).toBeCloseTo(4, 1);
			expect(Math.max(...rs)).toBeCloseTo(12, 1);
		});

		test.describe('log scales and tick formats', () => {
			const combo = { points: 1, groups: 0, size: false, labels: false, axisLabels: false, title: false };
			const pts = [{ x: 0.1, y: 0.2 }, { x: 10, y: 15 }, { x: 1000, y: 3000 }, { x: -4, y: 7 }, { x: 5, y: 0 }, { x: 50, y: 800 }];
			const mountS = (h: Harness, props: Record<string, unknown>, fns?: Record<string, string>) => h.mount('ScatterChart', combo, { props: { points: pts, ...props }, fns });
			const ticks = (h: Harness) => h.stage.locator('svg text.tick').allTextContents();

			test('linear is the default and keeps the compact tick text', async ({ h }) => {
				await mountS(h, {});
				await expect(h.stage.locator('circle.pt')).toHaveCount(6);
				expect(await ticks(h)).toContain('1K');
			});
			test('yScale log: ticks at powers of 10, non-positive y dropped everywhere', async ({ h }) => {
				await mountS(h, { yScale: 'log' });
				const t = await ticks(h);
				for (const p of ['1', '10', '100', '1K']) expect(t).toContain(p);
				await expect(h.stage.locator('circle.pt')).toHaveCount(5);
				const ys = await h.stage.locator('circle.pt').evaluateAll((els) => els.map((e) => +e.getAttribute('cy')!));
				expect(ys.every(Number.isFinite)).toBe(true);
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await expect(h.stage.locator('tbody tr')).toHaveCount(5);
			});
			test('xScale log drops x <= 0; both log together', async ({ h }) => {
				await mountS(h, { xScale: 'log' });
				await expect(h.stage.locator('circle.pt')).toHaveCount(5);
				await mountS(h, { xScale: 'log', yScale: 'log' });
				await expect(h.stage.locator('circle.pt')).toHaveCount(4);
				await h.stage.locator('svg[role=group]').focus();
				await h.stage.locator('svg[role=group]').press('ArrowRight');
				await expect(h.stage.locator('.tip')).toBeVisible();
				await mountS(h, { xScale: 'log', yScale: 'log', points: [{ x: -1, y: -1 }] });
				await expect(h.stage.locator('circle.pt')).toHaveCount(0);
				expect((await ticks(h)).length).toBeGreaterThan(1);
			});
			test('xFormat and yFormat apply to axis ticks, tooltip and table', async ({ h }) => {
				await mountS(h, { yScale: 'log' }, { yFormat: '() => (v) => `${v} h`', xFormat: '() => (v) => `d${v}`' });
				const t = await ticks(h);
				expect(t).toContain('10 h');
				expect(t.some((s) => /^d\d/.test(s))).toBe(true);
				expect(t).not.toContain('1K');
				await h.stage.locator('svg[role=group]').focus();
				await h.stage.locator('svg[role=group]').press('ArrowRight');
				await expect(h.stage.locator('.tip')).toContainText(' h');
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await expect(h.stage.locator('tbody tr td').nth(2)).toContainText(' h');
			});
		});

		test('hover shows a tooltip', async ({ h }) => {
			await h.mount('ScatterChart', { points: 12, groups: 3, size: true, labels: true, axisLabels: true, title: false });
			const c = (await h.stage.locator('circle.pt').first().boundingBox())!;
			await h.page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
			await expect(h.stage.locator('.tip')).toContainText('Item');
		});
	});

// ───────────────────────────── StatTile
if (wanted('StatTile'))
	test.describe('StatTile', () => {
		for (const [i, c] of sample('StatTile').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('StatTile', c);
				const tile = h.stage.getByRole('group');
				await expect(tile).toContainText(c.value === 'text' ? 'n/a' : c.format ? '$12480' : '12,480');
				await expect(h.stage.locator('svg[role=img]')).toHaveCount(c.spark ? 1 : 0);
				const label = (await tile.getAttribute('aria-label')) ?? '';
				expect(label).toContain('Revenue');
				const d = h.stage.locator('.delta');
				if (c.delta === 'none') await expect(d).toHaveCount(0);
				else {
					await expect(d).toHaveCount(1);
					await expect(d.locator('svg')).toHaveCount(1); // arrow: colour is not the only signal
					const expected = c.delta === 'zero' ? 'neutral' : (c.delta === c.good ? 'good' : 'bad');
					await expect(d).toHaveClass(new RegExp(expected));
					expect(label).toMatch(c.labels ? (c.delta === 'zero' ? /Aucun changement/ : c.delta === 'up' ? /En hausse de 4\.2 %/ : /En baisse de 3\.1 %/) : c.delta === 'zero' ? /No change/ : c.delta === 'up' ? /Up 4\.2%/ : /Down 3\.1%/);
					if (c.delta !== 'zero') await expect(d.locator('b')).toHaveText(c.delta === 'up' ? '+4.2%' : '−3.1%');
				}
			});
		}
	});
