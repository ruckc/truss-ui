import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #374: LineChart vertical reference lines, a bindable cursor that can follow an animation, and axis titles.
const base = { nulls: false, dates: false, zeroBaseline: false, directLabels: false, title: false, subtitle: false, series: 1, area: false, stacked: false };
const x = [1, 2, 3, 4, 5, 6, 7, 8];
const load = [10, 20, 15, 30, 25, 40, 35, 50];
const gap = [5, 6, 7, 8, null, 10, 11, 12];
const two = [{ name: 'Load', values: load }, { name: 'Gap', values: gap }];

const mount = (h: any, props: Record<string, unknown>, opts: { bind?: string[]; fns?: Record<string, string>; combo?: Record<string, unknown> } = {}) =>
	h.mount('LineChart', { ...base, ...opts.combo }, { props: { x, series: [{ name: 'Load', values: load }], ...props }, bind: opts.bind, fns: opts.fns });
const svg = (h: any) => h.stage.locator('svg[role=group]');
/** The plot's x scale, read from the axis line (`M left,top V bottom H right`). */
const plot = async (h: any) => {
	const d = (await h.stage.locator('path.axisline').getAttribute('d')) as string;
	const [, left, top, bottom, right] = d.match(/M([\d.]+),([\d.]+)V([\d.]+)H([\d.]+)/)!.map(Number);
	return { left, top, bottom, right, X: (v: number, lo = 1, hi = 8) => left + ((v - lo) / (hi - lo)) * (right - left) };
};
const translateX = async (h: any) => Number(((await h.stage.locator('g.cursor').getAttribute('transform')) as string).match(/translate\(([-\d.]+)/)![1]);
/** The y of each point of a series' line, from its path. */
const lineYs = async (h: any, k = 0) => ((await h.stage.locator('path.line').nth(k).getAttribute('d')) as string).split(/[ML]/).filter(Boolean).map((p) => Number(p.split(',')[1]));

if (wanted('LineChart'))
	test.describe('LineChart · cursor, x reference lines, axis titles (#374)', () => {
		test('defaults are unchanged when the new props are unset', async ({ h }) => {
			await mount(h, { referenceLines: [{ value: 30, label: 'Target' }] });
			const p = await plot(h);
			expect([p.left, p.top]).toEqual([46, 12]);
			await expect(svg(h)).not.toHaveAttribute('aria-describedby');
			for (const sel of ['g.cursor', '.xref', '.axtitle', 'desc', '.readout', '.sr', 'svg.drag']) await expect(h.stage.locator(sel)).toHaveCount(0);
			// the non-rotated x labels sit 8px above the bottom, as before
			const height = Number(await svg(h).getAttribute('height'));
			expect(Number(await h.stage.locator('text.xt').first().getAttribute('y'))).toBe(height - 8);
			await expect(svg(h)).toHaveAttribute('aria-label', 'Line chart. Use left and right arrow keys to read values. Reference lines: Target at 30.');
			// the arrow keys still drive the tooltip
			await svg(h).focus();
			await svg(h).press('ArrowRight');
			await expect(h.stage.locator('.tip')).toContainText('10');
			expect(await h.val('cursor')).toBeUndefined();
		});

		test('x reference lines: drawn at their x inside the domain, labelled above the plot, announced and tabled', async ({ h }) => {
			await mount(h, { referenceLines: [{ value: 30, label: 'Target' }, { axis: 'x', value: 4, label: 'Mid' }, { axis: 'x', value: 6 }, { axis: 'x', value: 99, label: 'Far' }, { axis: 'x', value: 0 }] });
			const p = await plot(h);
			expect(p.top).toBe(28); // room for the label above the plot
			const lines = h.stage.locator('line.xref');
			await expect(lines).toHaveCount(2);
			expect(Number(await lines.first().getAttribute('x1'))).toBeCloseTo(p.X(4), 3);
			expect(Number(await lines.first().getAttribute('y1'))).toBe(p.top);
			expect(Number(await lines.first().getAttribute('y2'))).toBe(p.bottom);
			const label = h.stage.locator('text.xreflabel');
			await expect(label).toHaveCount(1);
			await expect(label).toHaveText('Mid');
			await expect(label).toHaveAttribute('text-anchor', 'middle');
			expect(Number(await label.getAttribute('y'))).toBeLessThan(p.top);
			await expect(svg(h)).toHaveAttribute('aria-label', /Reference lines: Target at 30, Mid at 4, Reference at 6\.$/);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			const foot = h.stage.locator('tfoot tr');
			await expect(foot).toHaveCount(3);
			await expect(foot.nth(1)).toHaveText('Mid4');
			await expect(foot.nth(2)).toHaveText('Reference6');
		});

		test('x reference lines alone fill the table footer; an unlabelled one keeps the default top margin', async ({ h }) => {
			await mount(h, { referenceLines: [{ axis: 'x', value: 2 }] }, { fns: { xFormat: '() => (v) => `${v}°`' } });
			expect((await plot(h)).top).toBe(12);
			await expect(svg(h)).toHaveAttribute('aria-label', /Reference lines: Reference at 2°\.$/);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tfoot tr')).toHaveText('Reference2°');
		});

		test('x reference lines and the cursor take Dates when x holds Dates', async ({ h }) => {
			await h.mount('LineChart', { ...base, dates: true, xRefs: true, cursor: 'static' });
			await expect(h.stage.locator('line.xref')).toHaveCount(1);
			await expect(h.stage.locator('text.xreflabel')).toHaveText('Release');
			await expect(svg(h)).toHaveAttribute('aria-label', /Release at Jan 3/);
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			const p = await plot(h);
			const day = 864e5, t0 = Date.UTC(2026, 0, 1);
			expect(await translateX(h)).toBeCloseTo(p.X(Date.UTC(2026, 0, 5, 12), t0, t0 + 9 * day), 3);
			await expect(h.stage.locator('.readout')).toContainText('Jan 5');
		});

		test('cursor: marker at x, dots at interpolated values, a gap has no dot and a null value', async ({ h }) => {
			await mount(h, { series: two, cursor: 4.5, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const p = await plot(h);
			expect(await translateX(h)).toBeCloseTo(p.X(4.5), 3);
			const ln = h.stage.locator('g.cursor line');
			expect([Number(await ln.getAttribute('x1')), Number(await ln.getAttribute('y1')), Number(await ln.getAttribute('y2'))]).toEqual([0, p.top, p.bottom]);
			const dots = h.stage.locator('g.cursor circle.cdot');
			await expect(dots).toHaveCount(1); // the Gap series is missing at x = 5
			const ys = await lineYs(h);
			expect(Number(await dots.getAttribute('cy'))).toBeCloseTo((ys[3] + ys[4]) / 2, 0);
			expect(await dots.getAttribute('fill')).toBe('var(--trc-s1, light-dark(#2a78d6, #3987e5))');
			expect(await h.val('cursorValues')).toEqual([{ series: 'Load', value: 27.5, color: 'var(--trc-s1, light-dark(#2a78d6, #3987e5))' }, { series: 'Gap', value: null, color: 'var(--trc-s2, light-dark(#eb6834, #d95926))' }]);

			// exactly on a point: that point's value, even next to a gap; and on the last x
			await h.set('cursor', 4);
			await expect(dots).toHaveCount(2);
			expect(await h.val('cursorValues')).toEqual([{ series: 'Load', value: 30, color: 'var(--trc-s1, light-dark(#2a78d6, #3987e5))' }, { series: 'Gap', value: 8, color: 'var(--trc-s2, light-dark(#eb6834, #d95926))' }]);
			await h.set('cursor', 8);
			expect(await translateX(h)).toBeCloseTo(p.right, 3);
			expect((await h.val('cursorValues')).map((v: any) => v.value)).toEqual([50, 12]);

			// a hidden series has no dot and no value
			await h.stage.getByRole('button', { name: 'Gap' }).click();
			await expect(dots).toHaveCount(1);
			expect((await h.val('cursorValues')).map((v: any) => v.series)).toEqual(['Load']);
		});

		test('cursor outside the domain (or unset) is ignored: nothing drawn, no values', async ({ h }) => {
			await mount(h, { cursor: 4, cursorValues: [], cursorReadout: true }, { bind: ['cursor', 'cursorValues'] });
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			for (const v of [0.5, 8.01, 99, -3]) {
				await h.set('cursor', v);
				await expect(h.stage.locator('g.cursor')).toHaveCount(0);
				expect(await h.val('cursorValues')).toEqual([]);
				await expect(h.stage.locator('.readout')).toBeEmpty();
			}
			await h.set('cursor', undefined);
			await expect(h.stage.locator('g.cursor')).toHaveCount(0);
			await h.set('cursor', 1);
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
		});

		test('updating the cursor 60 times moves only its transform and dots: no path, tick or axis re-render', async ({ h }) => {
			await mount(h, { series: two, area: true, referenceLines: [{ axis: 'x', value: 3, label: 'Mark' }, { value: 20 }], cursor: 1, cursorValues: [], cursorReadout: true }, { bind: ['cursor', 'cursorValues'] });
			const counts = await h.page.evaluate(async () => {
				await document.fonts.ready;
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				const root = document.querySelector('#stage svg[role=group]')!;
				// the readout: its swatches are styled once; only the value texts change
				const swatch: string[] = [];
				const ro = new MutationObserver((ms) => { for (const m of ms) if ((m.target as Element).closest?.('.line-key') || (m.target as Element).classList?.contains('line-key')) swatch.push(m.attributeName ?? m.type); });
				ro.observe(document.querySelector('#stage .readout')!, { subtree: true, attributes: true, childList: true });
				// the hidden x-label probe, watched on its own
				const probe: string[] = [];
				const po = new MutationObserver((ms) => { for (const m of ms) probe.push(m.type); });
				po.observe(root.querySelector('.xprobe')!, { subtree: true, attributes: true, childList: true, characterData: true });
				const seen: { name: string; tag: string; inCursor: boolean }[] = [];
				const mo = new MutationObserver((ms) => {
					for (const m of ms) {
						const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as Element;
						// the hidden x-label probe measures text on its own schedule (fonts loading): not a render of the chart
						if (!el.closest('.xprobe')) seen.push({ name: m.type === 'attributes' ? m.attributeName! : m.type, tag: `${el.tagName}.${el.getAttribute('class')}`, inCursor: !!el.closest('g.cursor') });
					}
				});
				mo.observe(root, { subtree: true, attributes: true, childList: true, characterData: true });
				for (let i = 1; i <= 60; i++) {
					(window as any).__h.set('cursor', 1 + (i * 7) / 60);
					await new Promise((r) => requestAnimationFrame(r));
				}
				await new Promise((r) => setTimeout(r, 50));
				mo.disconnect();
				ro.disconnect();
				po.disconnect();
				return {
					swatch,
					probe,
					readout: document.querySelector('#stage .readout .rx')!.textContent,
					d: seen.filter((s) => s.name === 'd').length,
					outside: seen.filter((s) => !s.inCursor).map((s) => `${s.tag}.${s.name}`),
					transform: seen.filter((s) => s.inCursor && s.name === 'transform').length,
					cy: seen.filter((s) => s.inCursor && s.name === 'cy').length
				};
			});
			expect(counts.d).toBe(0);
			expect(counts.outside).toEqual([]);
			expect(counts.probe).toEqual([]);
			expect(counts.swatch).toEqual([]);
			expect(counts.readout).toBe('8');
			expect(counts.transform).toBe(60);
			expect(counts.cy).toBeGreaterThan(60);
			expect(await translateX(h)).toBeCloseTo((await plot(h)).right, 3);
		});

		test('cursorReadout lists the x and the values with the formatters; an em dash in a gap', async ({ h }) => {
			await mount(h, { series: two, cursor: 4.5, cursorReadout: true }, { fns: { xFormat: '() => (v) => `${v}°`', yFormat: '() => (n) => `${n} mm`' } });
			const r = h.stage.locator('.readout');
			await expect(r.locator('.rx')).toHaveText('4.5°');
			await expect(r.locator('.rv')).toHaveText(['27.5 mm Load', '— Gap']);
			await expect(r).not.toHaveAttribute('aria-live');
			const strokes = await h.stage.locator('path.line').evaluateAll((els) => els.map((e) => getComputedStyle(e).stroke));
			expect(strokes[0]).not.toBe(strokes[1]);
			await expect(r.locator('.line-key').nth(0)).toHaveCSS('background-color', strokes[0]);
			await expect(r.locator('.line-key').nth(1)).toHaveCSS('background-color', strokes[1]);
		});

		test('cursor on a stacked area sits on the stack; on log axes it follows the drawn line', async ({ h }) => {
			await mount(h, { series: [{ name: 'A', values: load }, { name: 'B', values: load }], area: true, stacked: true, cursor: 2, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const ys = await lineYs(h, 1);
			expect(Number(await h.stage.locator('circle.cdot').nth(1).getAttribute('cy'))).toBeCloseTo(ys[1], 0);
			expect((await h.val('cursorValues')).map((v: any) => v.value)).toEqual([20, 20]);

			await mount(h, { x: [1, 10, 100], series: [{ name: 'L', values: [10, 100, 1000] }], xScale: 'log', yScale: 'log', cursor: Math.sqrt(10), cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const [v] = (await h.val('cursorValues')).map((c: any) => c.value);
			expect(v).toBeCloseTo(Math.sqrt(1000), 6);
			const ly = await lineYs(h);
			expect(Number(await h.stage.locator('circle.cdot').getAttribute('cy'))).toBeCloseTo((ly[0] + ly[1]) / 2, 0);
			const p = await plot(h);
			expect(await translateX(h)).toBeCloseTo(p.left + 0.25 * (p.right - p.left), 3); // a quarter of the way along a 1..100 log axis
		});

		test('cursorInteractive: arrow keys, Home and End step through the points and are announced; code changes are not', async ({ h }) => {
			await mount(h, { series: two, cursorInteractive: true, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const live = h.stage.locator('.sr');
			await expect(live).toHaveAttribute('aria-live', 'polite');
			await expect(live).toHaveText('');
			await expect(svg(h)).toHaveClass(/drag/);
			const s = svg(h);
			await s.focus();
			await s.press('ArrowRight');
			expect(await h.val('cursor')).toBe(1);
			await expect(live).toHaveText('1: Load 10, Gap 5');
			await expect(h.stage.locator('.tip')).toHaveCount(0); // the keys move the cursor, not the tooltip
			await s.press('ArrowRight');
			expect(await h.val('cursor')).toBe(2);
			await s.press('End');
			expect(await h.val('cursor')).toBe(8);
			await s.press('ArrowRight');
			expect(await h.val('cursor')).toBe(8);
			await s.press('Home');
			expect(await h.val('cursor')).toBe(1);
			await s.press('ArrowLeft');
			expect(await h.val('cursor')).toBe(1);
			await expect(live).toHaveText('1: Load 10, Gap 5');

			// a change from code is drawn but never announced
			await h.set('cursor', 4.5);
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			await expect(live).toHaveText('1: Load 10, Gap 5');
			await s.press('ArrowLeft'); // between two points: to the one before
			expect(await h.val('cursor')).toBe(4);
			await h.set('cursor', 4.5);
			await s.press('ArrowRight');
			expect(await h.val('cursor')).toBe(5);
			await expect(live).toHaveText('5: Load 25, Gap —');
			await s.press('ArrowLeft');
			expect(await h.val('cursor')).toBe(4);
			// from no cursor (or one outside the domain), Left starts at the last point
			await h.set('cursor', undefined);
			await s.press('ArrowLeft');
			expect(await h.val('cursor')).toBe(8);
			await h.set('cursor', 99);
			await s.press('ArrowRight');
			expect(await h.val('cursor')).toBe(1);
		});

		test('cursorInteractive: dragging on the plot sets the cursor, kept inside the domain, announced once at the end', async ({ h }) => {
			await mount(h, { cursorInteractive: true, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const p = await plot(h);
			const box = (await svg(h).boundingBox())!;
			const y = box.y + (p.top + p.bottom) / 2;
			const live = h.stage.locator('.sr');
			await h.page.mouse.move(box.x + p.X(3), y);
			await h.page.mouse.down();
			expect(await h.val('cursor')).toBeCloseTo(3, 1);
			await h.page.mouse.move(box.x + p.X(5.5), y);
			expect(await h.val('cursor')).toBeCloseTo(5.5, 1);
			await expect(h.stage.locator('.tip')).toHaveCount(0); // no hover tooltip while dragging
			await expect(live).toHaveText('');
			await h.page.mouse.move(box.x + p.right + 60, y); // past the end: kept at the last x
			expect(await h.val('cursor')).toBe(8);
			await h.page.mouse.up();
			await expect(live).toHaveText('8: Load 50');
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			await h.page.mouse.move(box.x + p.left - 30, y); // a plain move after the drag: the tooltip again, the cursor stays
			expect(await h.val('cursor')).toBe(8);
			await expect(h.stage.locator('.tip')).toHaveCount(1);
			await h.page.mouse.down();
			expect(await h.val('cursor')).toBe(1);
			await svg(h).dispatchEvent('pointercancel');
			await h.page.mouse.up();
			await expect(live).toHaveText('8: Load 50'); // a cancelled drag says nothing
		});

		test('cursorInteractive with Dates sets Dates; with no points it does nothing', async ({ h }) => {
			await h.mount('LineChart', { ...base, dates: true, cursor: 'interactive' }, { bind: ['cursor'] });
			const s = svg(h);
			await s.focus();
			await s.press('Home');
			const v = await h.val('cursor');
			expect(v instanceof Date ? v.getTime() : v).toBe(Date.UTC(2026, 0, 1));
			await mount(h, { x: [], series: [], cursorInteractive: true }, { bind: ['cursor'] });
			await svg(h).focus();
			await svg(h).press('Home');
			expect(await h.val('cursor')).toBeUndefined();
		});

		test('axis titles: drawn on the axes, read as the description, the x one heads the table', async ({ h }) => {
			await mount(h, { xLabel: 'Crank angle (°)', yLabel: 'Velocity (m/s)' });
			const p = await plot(h);
			expect(p.left).toBe(64);
			const height = Number(await svg(h).getAttribute('height'));
			expect(p.bottom).toBe(height - 44);
			expect(Number(await h.stage.locator('text.xt').first().getAttribute('y'))).toBe(height - 26);
			const xt = h.stage.locator('text.xtitle'), yt = h.stage.locator('text.ytitle');
			await expect(xt).toHaveText('Crank angle (°)');
			await expect(yt).toHaveText('Velocity (m/s)');
			await expect(yt).toHaveAttribute('transform', 'rotate(-90)');
			await expect(svg(h)).toHaveAccessibleDescription('X axis: Crank angle (°). Y axis: Velocity (m/s).');
			await expect(svg(h)).toHaveAccessibleName('Line chart. Use left and right arrow keys to read values.');
			// both titles inside the svg box
			const sb = (await svg(h).boundingBox())!;
			for (const t of [xt, yt]) {
				const b = (await t.boundingBox())!;
				expect(b.x).toBeGreaterThanOrEqual(sb.x - 0.5);
				expect(b.y + b.height).toBeLessThanOrEqual(sb.y + sb.height + 0.5);
			}
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th').first()).toHaveText('Crank angle (°)');

			await mount(h, { yLabel: 'Load (%)' });
			await expect(svg(h)).toHaveAccessibleDescription('Y axis: Load (%).');
			await expect(h.stage.locator('text.xtitle')).toHaveCount(0);
			await mount(h, { xLabel: 'Hour' });
			await expect(svg(h)).toHaveAccessibleDescription('X axis: Hour.');
			expect((await plot(h)).left).toBe(46);
		});

		test('French labels: axes description and the cursor announcement', async ({ h }) => {
			await h.mount('LineChart', { ...base, labels: true, axisTitles: true, cursor: 'interactive' }, { bind: ['cursor'] });
			await expect(svg(h)).toHaveAccessibleDescription('Axe X : Crank angle (°). Axe Y : Requests (per s).');
			await expect(svg(h)).toHaveAttribute('aria-label', /^Graphique en courbes\. Utilisez les flèches gauche et droite pour déplacer le curseur, Début et Fin/);
			await svg(h).focus();
			await svg(h).press('End');
			await expect(h.stage.locator('.sr')).toHaveText(/^9 : S1 \d+$/);
		});

		test('cursorInteractive on a log x axis: a drag past the end lands exactly on the last x', async ({ h }) => {
			await mount(h, { x: [7, 70, 700, 7000], series: [{ name: 'L', values: [1, 2, 3, 4] }], xScale: 'log', cursorInteractive: true, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const p = await plot(h);
			const box = (await svg(h).boundingBox())!;
			const y = box.y + (p.top + p.bottom) / 2;
			await h.page.mouse.move(box.x + (p.left + p.right) / 2, y);
			await h.page.mouse.down();
			expect(await h.val('cursor')).toBeCloseTo(Math.sqrt(7 * 7000), -1);
			await h.page.mouse.move(box.x + p.right + 40, y);
			expect(await h.val('cursor')).toBe(7000);
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			expect((await h.val('cursorValues'))[0].value).toBe(4);
			await h.page.mouse.move(box.x + p.left - 40, y);
			expect(await h.val('cursor')).toBe(7);
			await h.page.mouse.up();
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
		});

		test('cursorInteractive with onselect: the click ending a drag does not select; a click, Enter and Space do', async ({ h }) => {
			const fns = { onselect: '(ev) => (d) => ev("select", d)' };
			await mount(h, { series: two, cursorInteractive: true }, { bind: ['cursor'], fns });
			const p = await plot(h);
			const box = (await svg(h).boundingBox())!;
			const ys = await lineYs(h);
			// a scrub: down, move, up, which ends in a click
			await h.page.mouse.move(box.x + p.X(2), box.y + ys[1]);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + p.X(3.2), box.y + ys[2]);
			await h.page.mouse.up();
			expect(await h.val('cursor')).toBeCloseTo(3.2, 1);
			expect(await h.events('select')).toEqual([]);
			await expect(svg(h)).toBeFocused(); // focus comes with the press, whose default is prevented
			// a click without a move selects as before (and sets the cursor)
			await h.page.mouse.click(box.x + p.X(6), box.y + ys[5]);
			expect((await h.events('select')).map((e: any) => e.args[0])).toEqual([{ index: 5, x: 6, series: 'Load', value: 40 }]);
			expect(await h.val('cursor')).toBeCloseTo(6, 1);
			// a secondary button neither scrubs nor sets the cursor
			await h.page.mouse.click(box.x + p.X(2), box.y + ys[1], { button: 'right' });
			expect(await h.val('cursor')).toBeCloseTo(6, 1);
			// Enter / Space: the point nearest the cursor
			await h.set('cursor', 4.6);
			await svg(h).press('Enter');
			await h.set('cursor', 4.2);
			await svg(h).press(' ');
			expect((await h.events('select')).slice(1).map((e: any) => e.args[0])).toEqual([{ index: 4, x: 5, series: 'Load', value: 25 }, { index: 3, x: 4, series: 'Load', value: 30 }]);
			// a cursor outside the domain: nothing to select
			await h.page.mouse.move(2, 2); // no hover either (with one, Enter falls through to it: see below)
			await h.set('cursor', 99);
			await svg(h).press('Enter');
			expect(await h.events('select')).toHaveLength(3);
			// the nearest point is in a gap of every series
			await mount(h, { series: [{ name: 'G', values: [null, null, 1, 1, 1, 1, 1, 1] }], cursorInteractive: true, cursor: 1.2 }, { bind: ['cursor'], fns });
			await svg(h).focus();
			const prevented = (key: string) => svg(h).evaluate((el: Element, k: string) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), key);
			expect(await prevented('Enter')).toBe(false); // nothing selected: the key keeps its default
			expect(await prevented(' ')).toBe(true); // but Space never scrolls the page while the cursor takes keys
			expect(await h.events('select')).toEqual([]);
			// the nearest point is in a gap, the other neighbour has a value: that one
			await h.set('cursor', 2.2);
			expect(await prevented(' ')).toBe(true);
			expect((await h.events('select')).map((e: any) => e.args[0])).toEqual([{ index: 2, x: 3, series: 'G', value: 1 }]);
			// without onselect, Enter and Space are not taken (Space scrolls the page)
			await mount(h, { cursorInteractive: true, cursor: 3 }, { bind: ['cursor'] });
			expect(await prevented(' ')).toBe(false);
			expect(await prevented('Enter')).toBe(false);
			expect(h.errors).toEqual([]);
		});

		test('cursorInteractive: the accessible name lists the cursor keys', async ({ h }) => {
			await mount(h, { cursorInteractive: true, referenceLines: [{ value: 30, label: 'Target' }] }, { fns: { onselect: '() => () => {}' } });
			await expect(svg(h)).toHaveAttribute('aria-label', 'Line chart. Use left and right arrow keys to move the cursor, Home and End for the first and last point, Enter to select the nearest point. Reference lines: Target at 30.');
			// Enter is mentioned only when it does something
			await mount(h, { cursorInteractive: true });
			await expect(svg(h)).toHaveAttribute('aria-label', 'Line chart. Use left and right arrow keys to move the cursor, Home and End for the first and last point.');
			await h.mount('LineChart', { ...base, labels: true, cursor: 'interactive' }, { fns: { onselect: '() => () => {}' } });
			await expect(svg(h)).toHaveAttribute('aria-label', 'Graphique en courbes. Utilisez les flèches gauche et droite pour déplacer le curseur, Début et Fin pour le premier et le dernier point, Entrée pour sélectionner le point le plus proche.');
		});

		test('announcements: debounced to the last of quick moves; the same text again is cleared and re-set', async ({ h }) => {
			await mount(h, { cursorInteractive: true }, { bind: ['cursor'] });
			const log = await h.page.evaluateHandle(() => {
				const out: string[] = [];
				const el = document.querySelector('#stage .sr')!;
				new MutationObserver(() => out.push(el.textContent ?? '')).observe(el, { subtree: true, childList: true, characterData: true });
				return out;
			});
			const s = svg(h);
			await s.focus();
			// three quick presses (in one task, so a busy runner cannot spread them past the 250 ms)
			await s.evaluate((el: Element) => { for (let k = 0; k < 3; k++) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
			await expect(h.stage.locator('.sr')).toHaveText('3: Load 15');
			expect(await log.evaluate((o) => [...o])).toEqual(['3: Load 15']);
			// a change from code inside the 250 ms is not what gets said
			await s.evaluate((el: Element) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })); (window as any).__h.set('cursor', 2); });
			await expect(h.stage.locator('.sr')).toHaveText('8: Load 50');
			// End again at the edge: the same text is cleared, then set again on the next frame
			await s.evaluate((el: Element) => { for (let k = 0; k < 2; k++) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })); });
			await expect.poll(() => log.evaluate((o) => o.slice(2))).toEqual(['', '8: Load 50']);
		});

		test('stacked: the dot stays on the stack through a gap and between points; the value stays raw', async ({ h }) => {
			await mount(h, { series: two, area: true, stacked: true, cursor: 4.5, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			const top = await lineYs(h, 1);
			const dots = h.stage.locator('circle.cdot');
			await expect(dots).toHaveCount(2);
			expect(Number(await dots.nth(1).getAttribute('cy'))).toBeCloseTo((top[3] + top[4]) / 2, 0);
			expect((await h.val('cursorValues')).map((v: any) => v.value)).toEqual([27.5, null]);
			await h.set('cursor', 2.25);
			const low = await lineYs(h, 0);
			expect(Number(await dots.nth(0).getAttribute('cy'))).toBeCloseTo(low[1] + (low[2] - low[1]) / 4, 0);
			expect(Number(await dots.nth(1).getAttribute('cy'))).toBeCloseTo(top[1] + (top[2] - top[1]) / 4, 0);
			expect((await h.val('cursorValues')).map((v: any) => v.value)).toEqual([18.75, 6.25]);
		});

		test('cursorValues is written only when a value changes', async ({ h }) => {
			await mount(h, { x: [1, 2, 3], series: [{ name: 'Flat', values: [5, 5, 9] }], cursor: 1, cursorValues: [] }, { bind: ['cursor', 'cursorValues'] });
			// the harness counts the component's calls of the bound setter
			const writes = async () => (await h.state()).writes.cursorValues ?? 0;
			const first = await writes();
			for (const c of [1.25, 1.5, 1.75, 2]) { await h.set('cursor', c); await h.settle(20); }
			expect(await writes()).toBe(first); // 5 all the way: nothing changed, nothing written
			await h.set('cursor', 2.5);
			await expect.poll(writes).toBe(first + 1);
			expect((await h.val('cursorValues'))[0].value).toBe(7);
			await h.set('cursor', 99); // out of the domain: [] once
			await h.set('cursor', -5);
			await expect.poll(writes).toBe(first + 2);
			expect(await h.val('cursorValues')).toEqual([]);
		});

		test('fill height: a readout that wraps shrinks the plot, the figure stays inside its box', async ({ h }) => {
			const names = ['Position of the piston', 'Velocity of the piston', 'Acceleration of the piston'];
			const series = names.map((name, k) => ({ name, values: load.map((v) => v + k) }));
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '360px'; el.style.padding = '0'; });
			await h.mount('LineChart', base, { width: 260, props: { x, height: 'fill', series, cursor: 4.5, cursorReadout: true, directLabels: false } });
			expect((await h.stage.locator('.readout').boundingBox())!.height).toBeGreaterThan(40); // it wraps
			const stage = (await h.stage.boundingBox())!;
			const fig = h.stage.locator('figure');
			await expect.poll(async () => { const b = (await fig.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(stage.y + stage.height + 1);
			const withReadout = Number(await svg(h).getAttribute('height'));
			await h.mount('LineChart', base, { width: 260, props: { x, height: 'fill', series, directLabels: false } });
			await expect.poll(async () => Number(await svg(h).getAttribute('height'))).toBeGreaterThan(withReadout + 30);
		});

		test('yLabel: the left margin fits the widest tick, so long ticks clear the title', async ({ h }) => {
			await mount(h, { yLabel: 'Load' }, { fns: { yFormat: '() => (n) => (n * 100000).toLocaleString("en-US") + " units"' } });
			await expect.poll(async () => (await plot(h)).left).toBeGreaterThan(100);
			const title = (await h.stage.locator('text.ytitle').boundingBox())!;
			for (const t of await h.stage.locator('text.tick:not(.xt)').all()) expect((await t.boundingBox())!.x).toBeGreaterThan(title.x + title.width);
			// short ticks keep the 64px floor
			await mount(h, { yLabel: 'Load' });
			expect((await plot(h)).left).toBe(64);
		});

		test('fill height with a readout at a near-wrap width: moving the cursor never re-lays out the plot, no ResizeObserver loop', async ({ h }) => {
			// values whose text changes length as the cursor moves ("—", "-12.3", "5")
			const swing = x.map((v) => (v % 2 ? -12.3 * v : v));
			const gappy = x.map((v) => (v === 4 ? null : v * 1.5));
			await h.page.evaluate(() => { (window as any).__roErrors = []; window.addEventListener('error', (e) => { if (/ResizeObserver loop/.test(e.message)) (window as any).__roErrors.push(e.message); }); });
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '360px'; el.style.padding = '0'; });
			for (const width of [230, 250, 270, 290]) {
				await h.mount('LineChart', base, { width, props: { x, height: 'fill', series: [{ name: 'Velocity', values: swing }, { name: 'Gap', values: gappy }], cursor: 1, cursorReadout: true, directLabels: false }, bind: ['cursor'] });
				await h.animations();
				const seen = await h.page.evaluate(async () => {
					const svg = document.querySelector('#stage svg[role=group]')!;
					const readout = document.querySelector('#stage .readout') as HTMLElement;
					const heights = new Set<string>(), readoutH = new Set<number>();
					const outside: string[] = [];
					const mo = new MutationObserver((ms) => { for (const m of ms) { const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as Element; if (!el.closest('g.cursor, .xprobe')) outside.push(el.tagName + "." + (m.attributeName ?? m.type)); } });
					mo.observe(svg, { subtree: true, attributes: true, childList: true, characterData: true });
					for (let i = 0; i <= 60; i++) {
						(window as any).__h.set('cursor', 1 + (i * 7) / 60);
						await new Promise((r) => requestAnimationFrame(r));
						heights.add(svg.getAttribute('height')!);
						readoutH.add(readout.getBoundingClientRect().height);
					}
					await new Promise((r) => setTimeout(r, 100));
					mo.disconnect();
					return { heights: [...heights], readoutH: [...readoutH], outside };
				});
				expect(seen.readoutH, "readout height at " + width + "px").toHaveLength(1);
				expect(seen.heights, "svg height at " + width + "px").toHaveLength(1);
				expect(seen.outside, "re-layout at " + width + "px").toEqual([]);
			}
			expect(await h.page.evaluate(() => (window as any).__roErrors)).toEqual([]);
		});

		test('fill height: chrome that appears after mount is measured (a legend at 1 → 2 series, a readout switched on)', async ({ h }) => {
			await h.page.evaluate(() => { (window as any).__roErrors = []; window.addEventListener('error', (e) => { if (/ResizeObserver loop/.test(e.message)) (window as any).__roErrors.push(e.message); }); });
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '360px'; el.style.padding = '0'; });
			const stage = (await h.stage.boundingBox())!;
			const fits = async () => { const b = (await h.stage.locator('figure').boundingBox())!; return b.y + b.height <= stage.y + stage.height + 1; };
			const svgH = async () => Number(await svg(h).getAttribute('height'));
			await h.mount('LineChart', base, { props: { x, height: 'fill', series: [{ name: 'Load', values: load }], cursor: 4.5, cursorReadout: false, directLabels: false }, bind: ['series', 'cursorReadout'] });
			await expect.poll(fits).toBe(true);
			const one = await svgH();
			await h.set('series', two); // the legend appears
			await expect(h.stage.locator('ul.legend')).toBeVisible();
			await expect.poll(svgH).toBeLessThan(one);
			await expect.poll(fits).toBe(true);
			const legend = await svgH();
			await h.set('cursorReadout', true);
			await expect(h.stage.locator('.readout')).toBeVisible();
			await expect.poll(svgH).toBeLessThan(legend);
			await expect.poll(fits).toBe(true);
			await h.set('cursorReadout', false);
			await expect.poll(svgH).toBe(legend);
			expect(await h.page.evaluate(() => (window as any).__roErrors)).toEqual([]);
		});

		test('fill height: after the table view and back, a readout that wraps is still measured', async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '360px'; el.style.padding = '0'; });
			const stage = (await h.stage.boundingBox())!;
			const names = ['Position of the piston', 'Velocity of the piston', 'Acceleration of the piston'];
			await h.mount('LineChart', base, { width: 260, props: { x, height: 'fill', series: names.map((name, k) => ({ name, values: load.map((v) => v + k) })), cursor: 4.5, cursorReadout: false, directLabels: false }, bind: ['cursorReadout'] });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await expect(svg(h)).toBeVisible();
			const before = Number(await svg(h).getAttribute('height'));
			await h.set('cursorReadout', true);
			expect((await h.stage.locator('.readout').boundingBox())!.height).toBeGreaterThan(40); // it wraps
			await expect.poll(async () => Number(await svg(h).getAttribute('height'))).toBeLessThan(before - 30);
			await expect.poll(async () => { const b = (await h.stage.locator('figure').boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(stage.y + stage.height + 1);
		});

		test('readout slots are sized from the widest texts the data can give, so they keep their width as the cursor moves', async ({ h }) => {
			await mount(h, { series: [{ name: 'Swing', values: x.map((v) => (v % 2 ? -1234.5 * v : v)) }], cursor: 2, cursorReadout: true }, { bind: ['cursor'], fns: { xFormat: '() => (v) => "angle " + v.toFixed(2) + "°"' } });
			const widths = async () => h.stage.locator('.readout').evaluate((r) => [r.querySelector('.rx')!.getBoundingClientRect().width, r.querySelector('.rv b')!.getBoundingClientRect().width]);
			const first = await widths();
			for (const c of [1, 1.37, 3.5, 7.91, 8]) {
				await h.set('cursor', c);
				expect(await widths()).toEqual(first);
			}
			// wider than the 8ch floor, from the data: "angle 1.00°" and "-8,641.5"
			const floor = await h.stage.locator('.readout').evaluate((r) => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;width:8ch'; r.append(s); const w = s.getBoundingClientRect().width; s.remove(); return w; });
			expect(first[0]).toBeGreaterThan(floor);
			expect(first[1]).toBeGreaterThan(floor);
			// the widest value, laid out in the slot's own font (tabular numbers), fits the measured slot
			const real = await h.stage.locator('.readout').evaluate((r) => { const b = document.createElement('b'); b.style.cssText = 'position:absolute;white-space:nowrap'; b.textContent = '-8,641.5'; r.querySelector('.rv')!.append(b); const w = b.getBoundingClientRect().width; b.remove(); return w; });
			expect(first[1]).toBeGreaterThanOrEqual(real - 0.5);
		});

		test('readout slots without a 2D canvas: no width measured, the 8ch floor stands', async ({ h }) => {
			await h.page.evaluate(() => { const p = HTMLCanvasElement.prototype as any; p.__getContext = p.getContext; p.getContext = () => null; });
			try {
				await mount(h, { cursor: 2, cursorReadout: true });
				expect(await h.stage.locator('.readout').evaluate((r: HTMLElement) => [r.style.getPropertyValue('--trc-rx-w'), r.style.getPropertyValue('--trc-rv-w')])).toEqual(['0px', '0px']);
				const [slot, floor] = await h.stage.locator('.readout').evaluate((r) => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;width:8ch'; r.append(s); const w = s.getBoundingClientRect().width; s.remove(); return [r.querySelector('.rx')!.getBoundingClientRect().width, w]; });
				expect(slot).toBeGreaterThanOrEqual(floor - 0.5);
				expect(h.errors).toEqual([]);
			} finally {
				await h.page.evaluate(() => { const p = HTMLCanvasElement.prototype as any; p.getContext = p.__getContext; delete p.__getContext; });
			}
		});

		test('Enter with onselect and no cursor falls through to the hover position', async ({ h }) => {
			await mount(h, { cursorInteractive: true }, { bind: ['cursor'], fns: { onselect: '(ev) => (d) => ev("select", d)' } });
			const p = await plot(h);
			const box = (await svg(h).boundingBox())!;
			await svg(h).focus();
			await h.page.mouse.move(box.x + p.X(3), box.y + p.top + 10); // hover only, no press: the cursor stays unset
			await expect(h.stage.locator('line.cross')).toHaveCount(1);
			expect(await h.val('cursor')).toBeUndefined();
			await svg(h).press('Enter');
			expect((await h.events('select')).map((e: any) => e.args[0])).toEqual([{ index: 2, x: 3, series: 'Load', value: 15 }]);
		});

		test('200k points (2 series × 100k) with the readout on: renders without errors, slots measured from a sample', async ({ h }) => {
			test.setTimeout(120_000);
			await h.page.evaluate(() => {
				const n = 100_000, xs = Array.from({ length: n }, (_, i) => i);
				(window as any).__big = { x: xs, series: [{ name: 'A', values: xs.map((i) => Math.sin(i / 500) * 1000) }, { name: 'B', values: xs.map((i) => (i % 997 ? i * 0.37 : null)) }] };
			});
			await h.mount('LineChart', base, { props: { cursor: 50_000.5, cursorReadout: true }, fns: { x: '() => window.__big.x', series: '() => window.__big.series' } });
			await expect(svg(h)).toBeVisible();
			await expect(h.stage.locator('g.cursor')).toHaveCount(1);
			const slots = await h.stage.locator('.readout').evaluate((r: HTMLElement) => [r.style.getPropertyValue('--trc-rx-w'), r.style.getPropertyValue('--trc-rv-w')]);
			expect(slots.map((v) => parseFloat(v))).toEqual([expect.any(Number), expect.any(Number)]);
			expect(parseFloat(slots[1])).toBeGreaterThan(0);
			expect(h.errors).toEqual([]);
		});

		test('readout slots are measured again when web fonts finish loading; the listener goes with the chart', async ({ h }) => {
			await h.page.evaluate(() => {
				const f = document.fonts as any, add = f.addEventListener.bind(f), rm = f.removeEventListener.bind(f);
				(window as any).__fontL = { added: 0, removed: 0 };
				f.addEventListener = (type: string, fn: any, o?: any) => { if (type === 'loadingdone') (window as any).__fontL.added++; return add(type, fn, o); };
				f.removeEventListener = (type: string, fn: any, o?: any) => { if (type === 'loadingdone') (window as any).__fontL.removed++; return rm(type, fn, o); };
			});
			await mount(h, { series: [{ name: 'Swing', values: x.map((v) => -1234.5 * v) }], cursor: 2, cursorReadout: true });
			const rv = () => h.stage.locator('.readout').evaluate((r: HTMLElement) => parseFloat(r.style.getPropertyValue('--trc-rv-w')));
			const before = await rv();
			expect(before).toBeGreaterThan(0);
			// a bigger font stands in for a web font that has just loaded: nothing changes until the font set says so
			// (with letter spacing and a narrower stretch, which the canvas takes from the probe too)
			await h.stage.locator('.readout').evaluate((r: HTMLElement) => { r.style.setProperty('font-size', '30px'); r.style.setProperty('letter-spacing', '1px'); r.style.setProperty('font-stretch', '75%'); });
			expect(await rv()).toBe(before);
			await h.page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
			await expect.poll(rv).toBeGreaterThan(before * 1.5);
			await mount(h, {}); // the readout goes: its listener is removed
			expect(await h.page.evaluate(() => (window as any).__fontL)).toEqual({ added: 1, removed: 1 });
		});

		test('fill height: a wrapper resize is measured in the same frame, without a ResizeObserver loop', async ({ h }) => {
			await h.page.evaluate(() => { (window as any).__roErrors = []; window.addEventListener('error', (e) => { if (/ResizeObserver loop/.test(e.message)) (window as any).__roErrors.push(e.message); }); });
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '360px'; el.style.padding = '0'; });
			await h.mount('LineChart', base, { props: { x, height: 'fill', series: two, cursor: 3, cursorReadout: true, directLabels: false } });
			await h.animations();
			const r = await h.page.evaluate(async () => {
				const stage = document.querySelector('#stage') as HTMLElement, plot = document.querySelector('#stage svg[role=group]')!;
				const before = Number(plot.getAttribute('height'));
				// a frame counter, and the frame each element is seen to resize in
				let n = 0, live = true;
				const tick = () => { n++; if (live) requestAnimationFrame(tick); };
				requestAnimationFrame(tick);
				const seen: Record<string, number> = {};
				const ro = new ResizeObserver((es) => { for (const e of es) seen[e.target === stage ? 'stage' : 'plot'] ??= n; });
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				ro.observe(stage);
				ro.observe(plot);
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				delete seen.stage; delete seen.plot; // the first delivery on observe
				stage.style.height = '460px';
				await new Promise((r) => setTimeout(r, 300));
				live = false;
				ro.disconnect();
				return { seen, before, after: Number(plot.getAttribute('height')) };
			});
			expect(r.after - r.before).toBeCloseTo(100, -1);
			expect(r.seen.plot).toBe(r.seen.stage); // the plot took its new height in the frame the wrapper resized in
			expect(await h.page.evaluate(() => (window as any).__roErrors)).toEqual([]);
		});

		test('cursorInteractive with touch: the cursor waits for a move (or the lift of a tap), so a scroll that cancels leaves it alone', async ({ h }) => {
			await mount(h, { cursorInteractive: true, cursor: 2 }, { bind: ['cursor'] });
			const p = await plot(h);
			const box = (await svg(h).boundingBox())!;
			const cdp = await h.page.context().newCDPSession(h.page);
			await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
			const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', px?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: px == null ? [] : [{ x: box.x + px, y: box.y + (p.top + p.bottom) / 2 }] });
			try {
				// press, then the browser takes the gesture for a scroll: pointercancel
				await touch('touchStart', p.X(6));
				expect(await h.val('cursor')).toBe(2);
				await touch('touchCancel');
				expect(await h.val('cursor')).toBe(2);
				// press and move: set on the move
				await touch('touchStart', p.X(6));
				await touch('touchMove', p.X(7));
				await expect.poll(() => h.val('cursor')).toBeCloseTo(7, 1);
				await touch('touchEnd');
				// a tap: set on the lift
				await touch('touchStart', p.X(3));
				expect(await h.val('cursor')).toBeCloseTo(7, 1);
				await touch('touchEnd');
				await expect.poll(() => h.val('cursor')).toBeCloseTo(3, 1);
			} finally {
				await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
				await cdp.detach();
			}
		});

		test('x reference labels at the plot edges stay inside the svg', async ({ h }) => {
			await mount(h, { referenceLines: [{ axis: 'x', value: 1, label: 'Top dead centre' }, { axis: 'x', value: 8, label: 'Bottom dead centre' }, { axis: 'x', value: 4.5, label: 'Mid' }] });
			const sb = (await svg(h).boundingBox())!;
			const p = await plot(h);
			const labels = h.stage.locator('text.xreflabel');
			for (const l of await labels.all()) {
				const b = (await l.boundingBox())!;
				expect(b.x).toBeGreaterThanOrEqual(sb.x - 0.5);
				expect(b.x + b.width).toBeLessThanOrEqual(sb.x + sb.width + 0.5);
			}
			expect(Number(await labels.nth(2).getAttribute('x'))).toBeCloseTo(p.X(4.5), 3); // room enough: centred on its line
			// a label wider than the svg is centred in it, never pushed off the left edge
			await mount(h, { referenceLines: [{ axis: 'x', value: 8, label: 'A very long reference label that is wider than the whole chart is' }] });
			await h.page.evaluate(() => ((document.querySelector('#stage') as HTMLElement).style.width = '240px'));
			await expect.poll(async () => Number(await svg(h).getAttribute('width'))).toBeLessThan(300);
			const wNow = Number(await svg(h).getAttribute('width'));
			expect(Number(await h.stage.locator('text.xreflabel').getAttribute('x'))).toBeCloseTo(wNow / 2, 0);
		});

		test('RTL: the plot keeps its axis, labels stay centred, the readout follows the inline direction', async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => (el.dir = 'rtl'));
			// the harness reset leaves the stage's dir alone: put it back, or the next test in this worker lays out right to left
			try {
				await mount(h, { series: two, xLabel: 'Angle', yLabel: 'Value', referenceLines: [{ axis: 'x', value: 4, label: 'Mid' }], cursor: 4.5, cursorReadout: true, cursorInteractive: true });
				const p = await plot(h);
				expect(await translateX(h)).toBeCloseTo(p.X(4.5), 3);
				const sb = (await svg(h).boundingBox())!;
				const lb = (await h.stage.locator('text.xreflabel').boundingBox())!;
				expect(lb.x + lb.width / 2).toBeCloseTo(sb.x + p.X(4), 0);
				const xb = (await h.stage.locator('text.xtitle').boundingBox())!;
				expect(xb.x + xb.width / 2).toBeCloseTo(sb.x + (p.left + p.right) / 2, 0);
				// the readout starts at the inline start (the right edge in RTL)
				const rb = (await h.stage.locator('.readout .rx').boundingBox())!;
				const ro = (await h.stage.locator('.readout').boundingBox())!;
				expect(ro.x + ro.width - (rb.x + rb.width)).toBeLessThan(2);
				expect(await h.axe()).toEqual([]);
			} finally { await h.stage.evaluate((el: HTMLElement) => el.removeAttribute('dir')); }
		});

		test('axe: everything on, light and dark', async ({ h }) => {
			await mount(h, { title: 'Kinematics', series: two, xLabel: 'Crank angle (°)', yLabel: 'mm', referenceLines: [{ axis: 'x', value: 4, label: 'Mid' }, { value: 20, label: 'Target' }], cursor: 4.5, cursorReadout: true, cursorInteractive: true });
			expect(await h.axe()).toEqual([]);
			await h.theme('dark');
			expect(await h.axe()).toEqual([]);
			expect(await h.audit()).toEqual([]);
		});
	});
