import { test, expect, type Harness } from './fixtures';
import { PALETTE } from '../packages/charts/src/lib/palette';
import { wanted } from './helpers';

const barCombo = { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 3, title: false };
const categories = ['Q1', 'Q2', 'Q3'];
const series = [{ name: 'Revenue', values: [10, 20, 30] }];

// ───────────────────────────── BarChart
if (wanted('BarChart'))
	test.describe('BarChart · reference lines and per-bar details', () => {
		test('a labelled reference line is drawn across a vertical chart and extends the value domain', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series, reference: { value: 80, label: 'Target' } } });
			const line = h.stage.locator('line.ref');
			await expect(line).toHaveCount(1);
			await expect(h.stage.locator('text.ref-label')).toHaveText('Target · 80');
			// horizontal line, above the tallest bar (30)
			const y1 = Number(await line.getAttribute('y1'));
			expect(await line.getAttribute('y2')).toBe(String(y1));
			const barTop = await h.stage.locator('path.bar[data-cat=Q3]').evaluate((p) => (p as SVGPathElement).getBBox().y);
			expect(y1).toBeLessThan(barTop);
			// the axis grew to include 80
			await expect(h.stage.locator('text.tick', { hasText: /^80$/ })).toHaveCount(1);
		});

		test('yFormat formats the value-axis ticks (both orientations); the default stays compact', async ({ h }) => {
			const big = [{ name: 'Revenue', values: [1000, 2000, 3000] }];
			await h.mount('BarChart', barCombo, { props: { categories, series: big } });
			expect(await h.stage.locator('text.tick').allTextContents()).toContain('2K');
			for (const horizontal of [false, true]) {
				await h.mount('BarChart', { ...barCombo, horizontal }, { props: { categories, series: big }, fns: { yFormat: '() => (v) => `${v} h`' } });
				const t = await h.stage.locator('text.tick').allTextContents();
				expect(t).toContain('2000 h');
				expect(t).not.toContain('2K');
			}
		});

		test('several references, one unlabelled; horizontal bars get vertical lines', async ({ h }) => {
			await h.mount('BarChart', { ...barCombo, horizontal: true }, { props: { categories, series, reference: [{ value: 25, label: 'Goal' }, { value: -5 }] } });
			const lines = h.stage.locator('line.ref');
			await expect(lines).toHaveCount(2);
			const x1 = Number(await lines.first().getAttribute('x1'));
			expect(await lines.first().getAttribute('x2')).toBe(String(x1));
			await expect(h.stage.locator('text.ref-label').nth(0)).toHaveText('Goal · 25');
			await expect(h.stage.locator('text.ref-label').nth(1)).toHaveText('-5');
		});

		test('references on a 100% stacked chart are labelled in percent', async ({ h }) => {
			await h.mount('BarChart', { ...barCombo, stacked: 'percent', series: 2 }, { props: { categories, series: [{ name: 'A', values: [1, 2, 3] }, { name: 'B', values: [3, 2, 1] }], reference: { value: 50, label: 'Half' } } });
			await expect(h.stage.locator('text.ref-label')).toHaveText('Half · 50%');
		});

		test('no reference means no reference lines', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series } });
			await expect(h.stage.locator('line.ref')).toHaveCount(0);
		});

		test('details appear in the tooltip and as a table column; references are listed in the table', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series, details: ['Launch quarter', 'Steady growth'], reference: [{ value: 25, label: 'Plan' }, { value: 5 }] } });
			await h.stage.locator('path.bar[data-cat=Q2]').focus();
			await expect(h.stage.locator('.tip .detail')).toHaveText('Steady growth');
			await h.stage.locator('path.bar[data-cat=Q3]').focus(); // no detail given for Q3
			await expect(h.stage.locator('.tip .head')).toHaveText('Q3');
			await expect(h.stage.locator('.tip .detail')).toHaveCount(0);

			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th').last()).toHaveText('Details');
			await expect(h.stage.locator('tbody tr').first().locator('td').last()).toHaveText('Launch quarter');
			await expect(h.stage.locator('tbody tr').nth(2).locator('td').last()).toHaveText('');
			await expect(h.stage.locator('tfoot tr')).toHaveCount(2);
			await expect(h.stage.locator('tfoot tr').nth(0)).toContainText('Plan');
			await expect(h.stage.locator('tfoot tr').nth(1)).toContainText('Reference');
		});

		test('without details there is no Details column or detail row', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series } });
			await h.stage.locator('path.bar').first().focus();
			await expect(h.stage.locator('.tip .detail')).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th')).toHaveCount(2);
			await expect(h.stage.locator('tfoot')).toHaveCount(0);
		});
	});

// ───────────────────────────── ColorScale + palette tokens
const cs = { palette: 'sequential', vertical: false, mid: false, caption: false, label: false };

if (wanted('ColorScale'))
	test.describe('ColorScale · gradient legend', () => {
		test('horizontal: low and high labels, role=img named "low to high", gradient from the sequential tokens', async ({ h }) => {
			await h.mount('ColorScale', cs);
			const fig = h.stage.getByRole('img', { name: '0% to 40+%' });
			await expect(fig).toBeVisible();
			await expect(fig.locator('.ends span')).toHaveText(['0%', '40+%']);
			await expect(fig.locator('figcaption')).toHaveCount(0);
			const bg = await fig.locator('.bar').evaluate((e) => (e as HTMLElement).style.background);
			expect(bg).toContain('to right');
			expect(bg).toContain('--trc-seq-1');
			expect(bg).toContain('--trc-seq-7');
		});

		test('caption becomes part of the accessible name; an explicit label wins', async ({ h }) => {
			await h.mount('ColorScale', { ...cs, caption: true });
			await expect(h.stage.getByRole('img', { name: 'Error rate: 0% to 40+%' })).toBeVisible();
			await expect(h.stage.locator('figcaption')).toHaveText('Error rate');
			await h.mount('ColorScale', { ...cs, caption: true, label: true });
			await expect(h.stage.getByRole('img', { name: 'Share of failing requests' })).toBeVisible();
		});

		test('diverging with a mid label; vertical runs low at the bottom', async ({ h }) => {
			await h.mount('ColorScale', { ...cs, palette: 'diverging', mid: true });
			await expect(h.stage.locator('.ends span')).toHaveText(['0%', '20%', '40+%']);
			expect(await h.stage.locator('.bar').evaluate((e) => (e as HTMLElement).style.background)).toContain('--trc-div-4');

			await h.mount('ColorScale', { ...cs, vertical: true });
			await expect(h.stage.locator('.ends span')).toHaveText(['40+%', '0%']);
			expect(await h.stage.locator('.bar').evaluate((e) => (e as HTMLElement).style.background)).toContain('to top');
			const box = await h.stage.locator('.bar').boundingBox();
			expect(box!.height).toBeGreaterThan(box!.width);
		});

		test('size sets the bar length', async ({ h }) => {
			await h.mount('ColorScale', cs, { props: { size: 120 } });
			const box = await h.stage.locator('.bar').boundingBox();
			expect(Math.round(box!.width)).toBe(120);
		});
	});

test.describe('chart palettes · gradientFrom and token validation', () => {
	test('gradientFrom builds the CSS gradient from the tokens', async ({ h }) => {
		const g = (...a: unknown[]) => h.lib<string>('chartUtil.gradientFrom', ...a);
		// each token with its built-in value, light and dark, where it is not set (#388)
		const at = (p: string, k: number) => ({ seq: [`--trc-seq-${k}`, PALETTE.seq], div: [`--trc-div-${k}`, PALETTE.div] } as const)[p as 'seq' | 'div'];
		const stops = (p: string) => [1, 2, 3, 4, 5, 6, 7].map((k) => `var(${at(p, k)[0]}, light-dark(${at(p, k)[1][k - 1].join(', ')}))`).join(', ');
		expect(await g('sequential')).toBe(`linear-gradient(to right, ${stops('seq')})`);
		expect(await g('diverging', 'to top')).toBe(`linear-gradient(to top, ${stops('div')})`);
		expect(stops('seq')).toMatch(/^var\(--trc-seq-1, light-dark\(#eaf3fe, #0e294a\)\), /);
	});

	// Lightness (OKLab L) of each token, resolved by the browser in the current theme.
	const lightness = (h: Harness) =>
		h.page.evaluate(() => {
			const probe = document.createElement('canvas').getContext('2d')!;
			const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
			const L = (hex: string) => {
				probe.fillStyle = '#000';
				probe.fillStyle = hex;
				const v = probe.fillStyle as string;
				const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(v.slice(i, i + 2), 16) / 255));
				return 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) + 0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) - 0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
			};
			const cssv = getComputedStyle(document.documentElement);
			const tok = (p: string) => [1, 2, 3, 4, 5, 6, 7].map((i) => L(cssv.getPropertyValue(`--trc-${p}-${i}`).trim()));
			return { seq: tok('seq'), div: tok('div') };
		});
	const rises = (a: number[]) => a.every((v, i) => !i || v > a[i - 1]);
	const falls = (a: number[]) => a.every((v, i) => !i || v < a[i - 1]);

	test('light mode: sequential lightness falls monotonically; diverging lightens to the neutral midpoint and darkens after', async ({ h }) => {
		await h.theme('light');
		const { seq, div } = await lightness(h);
		expect(falls(seq)).toBe(true);
		expect(rises(div.slice(0, 4)) && falls(div.slice(3))).toBe(true);
	});

	test('dark mode: sequential lightness rises monotonically; diverging darkens to the neutral midpoint and lightens after', async ({ h }) => {
		await h.theme('dark');
		const { seq, div } = await lightness(h);
		expect(rises(seq)).toBe(true);
		expect(falls(div.slice(0, 4)) && rises(div.slice(3))).toBe(true);
	});
});

// ───────────────────────────── FloatingTip
const ft = { open: true, content: 'text', rich: false, at: 'top-left' };
const rects = async (h: Harness) => {
	const c = (await h.stage.getByTestId('ft-container').boundingBox())!;
	const t = (await h.stage.page().locator('[role=tooltip]').boundingBox())!;
	return { c, t };
};

if (wanted('FloatingTip'))
	test.describe('FloatingTip · pointer-following tooltip', () => {
		test('sits right of and below the pointer, relative to the container, with no pointer events', async ({ h }) => {
			await h.mount('FloatingTip', ft);
			const tip = h.page.locator('[role=tooltip]');
			await expect(tip).toHaveText('Pointer tip');
			await expect(tip).toHaveAttribute('data-ready', 'true');
			await expect(tip).toHaveAttribute('data-flip-x', 'false');
			await expect(tip).toHaveAttribute('data-flip-y', 'false');
			await expect(tip).toHaveCSS('pointer-events', 'none');
			const { c, t } = await rects(h);
			expect(Math.round(t.x - c.x)).toBe(32);
			expect(Math.round(t.y - c.y)).toBe(32);
		});

		test('follows x/y when they change', async ({ h }) => {
			await h.mount('FloatingTip', ft, { props: { x: 100, y: 60 } });
			await expect(h.page.locator('[role=tooltip]')).toHaveAttribute('data-ready', 'true');
			const { c, t } = await rects(h);
			expect(Math.round(t.x - c.x)).toBe(112);
			expect(Math.round(t.y - c.y)).toBe(72);
		});

		test('flips left and above near the bottom-right edge and stays inside the container', async ({ h }) => {
			await h.mount('FloatingTip', { ...ft, at: 'bottom-right' });
			const tip = h.page.locator('[role=tooltip]');
			await expect(tip).toHaveAttribute('data-flip-x', 'true');
			await expect(tip).toHaveAttribute('data-flip-y', 'true');
			const { c, t } = await rects(h);
			expect(t.x + t.width).toBeLessThanOrEqual(c.x + 290 - 12 + 1);
			expect(t.y + t.height).toBeLessThanOrEqual(c.y + 190 - 12 + 1);
			expect(t.x).toBeGreaterThanOrEqual(c.x);
			expect(t.y).toBeGreaterThanOrEqual(c.y);
		});

		test('a tip too wide to fit on either side is clamped inside the container', async ({ h }) => {
			await h.mount('FloatingTip', ft, { props: { x: 150, y: 100, text: 'A rather long tooltip text that will not fit beside the pointer on either side' } });
			await expect(h.page.locator('[role=tooltip]')).toHaveAttribute('data-ready', 'true');
			const { c, t } = await rects(h);
			expect(t.x).toBeGreaterThanOrEqual(c.x - 0.5);
			expect(t.x + t.width).toBeLessThanOrEqual(c.x + c.width + 0.5);
		});

		test('rich children render inside the tip', async ({ h }) => {
			await h.mount('FloatingTip', { ...ft, content: 'none', rich: true });
			await expect(h.page.locator('[role=tooltip]').getByTestId('rich')).toHaveText('Rich note');
		});

		test('closed renders nothing; without a container the tip stays hidden', async ({ h }) => {
			await h.mount('FloatingTip', { ...ft, open: false });
			await expect(h.page.locator('[role=tooltip]')).toHaveCount(0);
			await h.mount('FloatingTip', ft, { props: { detached: true } });
			await expect(h.page.locator('[role=tooltip]')).toHaveAttribute('data-ready', 'false');
		});

		test('an id is passed through for aria-describedby', async ({ h }) => {
			await h.mount('FloatingTip', ft, { props: { id: 'mark-tip' } });
			await expect(h.page.locator('#mark-tip[role=tooltip]')).toHaveCount(1);
		});
	});
