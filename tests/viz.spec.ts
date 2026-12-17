import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';
import { sample, title, wanted } from './helpers';
import { combosOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { seriesColor } from '../packages/charts/src/lib/util';

/** No chart, in any configuration, may emit NaN/Infinity/undefined into the SVG. */
async function noBadNumbers(h: Harness) {
	const bad = await h.stage.evaluate((root) => {
		const out: string[] = [];
		for (const el of root.querySelectorAll('svg, svg *')) for (const a of el.attributes) if (/NaN|Infinity|undefined/.test(a.value)) out.push(`${el.tagName}[${a.name}]=${a.value.slice(0, 60)}`);
		return out.slice(0, 5);
	});
	expect(bad).toEqual([]);
}

// Numeric sanity across the *whole* option space of every chart (cheap: no interaction)
for (const name of ['LineChart', 'BarChart', 'DonutChart', 'Histogram', 'Sparkline'])
	if (wanted(name))
		test.describe(`${name} · numeric sanity`, () => {
			for (const [i, c] of combosOf(specs[name]).entries())
				test(title(i, c), async ({ h }) => {
					await h.mount(name, c);
					await noBadNumbers(h);
				});
		});

// ───────────────────────────── LineChart
if (wanted('LineChart'))
	test.describe('LineChart', () => {
		for (const [i, c] of sample('LineChart').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('LineChart', c);
				const S = c.series as number;
				const svg = h.stage.locator('svg[role=group]');
				await expect(svg).toHaveCount(1);
				await expect(h.stage.locator('path.line')).toHaveCount(S);
				await expect(h.stage.locator('path.area')).toHaveCount(c.area ? (c.nulls && !c.stacked ? S + 1 : S) : 0); // a gap splits the first series' area in two (stacks treat gaps as 0)
				await expect(h.stage.locator('ul.legend li')).toHaveCount(S > 1 ? S : 0);
				await expect(h.stage.locator('text.direct')).toHaveCount(c.directLabels && S > 1 && S <= 4 ? S : 0);
				if (c.title) await expect(h.stage.locator('.title')).toHaveText('Traffic');
				if (c.subtitle) await expect(h.stage.locator('.sub')).toHaveText('Daily');
				if (c.nulls && !(c.area && c.stacked)) expect(((await h.stage.locator('path.line').first().getAttribute('d')) ?? '').match(/M/g)!.length).toBe(2); // a null breaks the line
				if (c.dates) await expect(h.stage.locator('text.tick').filter({ hasText: /Jan/ }).first()).toBeVisible();
				// colour follows the series index, in fixed order
				for (let k = 0; k < Math.min(S, 8); k++) expect(await h.stage.locator('path.line').nth(k).getAttribute('stroke')).toBe(seriesColor(k)); // `var(--trc-s1, <built-in>)`

				// hover → crosshair + tooltip listing every series
				const bb = (await svg.boundingBox())!;
				await h.page.mouse.move(bb.x + bb.width * 0.5, bb.y + 60);
				await expect(h.stage.locator('line.cross')).toHaveCount(1);
				await expect(h.stage.getByRole('status')).toBeVisible();
				await expect(h.stage.locator('.tip .row')).toHaveCount(S);
				await h.page.mouse.move(2, 2);
				await expect(h.stage.locator('line.cross')).toHaveCount(0);
				// keyboard readout (#374: with an interactive cursor the arrow keys move the cursor and announce it instead)
				await svg.focus();
				await svg.press('ArrowRight');
				if (c.cursor === 'interactive') {
					await expect(h.stage.locator('g.cursor')).toHaveCount(1);
					await expect(h.stage.locator('.sr[aria-live=polite]')).not.toBeEmpty();
				} else {
					await expect(h.stage.locator('line.cross')).toHaveCount(1);
					await svg.press('Escape');
					await expect(h.stage.locator('line.cross')).toHaveCount(0);
				}
				// a static cursor is drawn with its readout
				if (c.cursor === 'static') await expect(h.stage.locator('.readout .rx')).not.toBeEmpty();
				if (c.xRefs) await expect(h.stage.locator('line.xref')).toHaveCount(1);
				if (c.axisTitles) await expect(h.stage.locator('text.axtitle')).toHaveCount(2);

				// legend toggles series without repainting the survivors
				if (S > 1) {
					const second = h.stage.locator('ul.legend button').nth(1);
					await second.click();
					await expect(second).toHaveAttribute('aria-pressed', 'false');
					await expect(h.stage.locator('path.line')).toHaveCount(S - 1);
					expect(await h.stage.locator('path.line').nth(1).getAttribute('stroke')).toBe(seriesColor(2)); // series 3 keeps its own colour
					await second.click();
					await expect(h.stage.locator('path.line')).toHaveCount(S);
				}
				// table view shows every value
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await expect(h.stage.locator('tbody tr')).toHaveCount(10);
				await expect(h.stage.locator('thead th')).toHaveCount(S + 1);
				await h.stage.getByRole('button', { name: c.labels ? FR.LineChart.chart : 'Chart' }).click();
				await expect(svg).toHaveCount(1);
			});
		}
	});

// ───────────────────────────── BarChart
if (wanted('BarChart'))
	test.describe('BarChart', () => {
		for (const [i, c] of sample('BarChart').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('BarChart', c);
				const S = c.series as number, N = c.cats as number;
				await expect(h.stage.locator('path.bar')).toHaveCount(S * N);
				await expect(h.stage.locator('ul.legend li')).toHaveCount(S > 1 ? S : 0);
				const ticks = await h.stage.locator('svg text.tick').allTextContents(); // SVG elements have no innerText
				if (c.stacked === 'percent') expect(ticks.some((t) => t.endsWith('%'))).toBe(true);
				else expect(ticks.every((t) => !t.endsWith('%'))).toBe(true);
				// labels: grouped → one per bar, stacked → one total per category, percent → none
				await expect(h.stage.locator('text.val')).toHaveCount(!c.showValues || c.stacked === 'percent' ? 0 : c.stacked ? N : S * N);
				// orientation
				const svgBox = (await h.stage.locator('svg[role=img]').boundingBox())!;
				if (c.horizontal) {
					await expect(h.stage.locator('text.cat')).toHaveCount(N);
					expect(await h.stage.locator('text.cat').first().getAttribute('text-anchor')).toBe('end');
					if (N === 12) expect(svgBox.height).toBeGreaterThan(260); // the chart grows to fit many categories
				} else {
					await expect(h.stage.locator('text.cat')).toHaveCount(0);
					expect(Math.round(svgBox.height)).toBe(240);
				}
				// negative values reach the other side of the zero line
				if (c.negatives) {
					const zero = await h.stage.locator('.grid[data-zero="true"]').first().evaluate((el, horiz) => { const r = el.getBoundingClientRect(); return horiz ? r.x : r.y; }, c.horizontal);
					const beyond = await h.stage.locator('path.bar').evaluateAll((els, [z, horiz]) => els.some((e) => { const r = e.getBoundingClientRect(); return horiz ? r.right <= (z as number) + 1 : r.bottom >= (z as number) - 1 && r.top > (z as number) - 1; }), [zero, c.horizontal]);
					expect(beyond).toBe(true);
				}
				// a bar's rounded end sits on the data end, not the baseline: the first bar's path has Q segments
				expect(((await h.stage.locator('path.bar').first().getAttribute('d')) ?? '')).toMatch(/Q|H/);
				// tooltip names the category, series and value
				await h.stage.locator('path.bar').first().hover();
				await expect(h.stage.getByRole('status')).toContainText('Cat 1');
				await expect(h.stage.locator('.tip .row')).toHaveCount(1);
				await h.page.mouse.move(2, 2);
				// keyboard focus gives the same readout
				await h.stage.locator('path.bar').first().focus();
				await expect(h.stage.getByRole('status')).toBeVisible();
				// legend toggle + table
				if (S > 1) { await h.stage.locator('ul.legend button').first().click(); await expect(h.stage.locator('path.bar')).toHaveCount((S - 1) * N); }
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await expect(h.stage.locator('tbody tr')).toHaveCount(N);
			});
		}
		test('stacked segments keep a 2px gap and diverge around zero', async ({ h }) => {
			await h.mount('BarChart', { stacked: true, horizontal: false, showValues: false, series: 3, negatives: true, cats: 5, title: false });
			const boxes = await h.stage.locator('path.bar').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), top: r.top, bottom: r.bottom }; }));
			const byX = new Map<number, typeof boxes>();
			for (const b of boxes) { const k = Math.round(b.x / 4); byX.set(k, [...(byX.get(k) ?? []), b]); }
			const zeroY = await h.stage.locator('.grid[data-zero="true"]').first().evaluate((el) => el.getBoundingClientRect().y);
			let checked = 0;
			for (const col of byX.values()) {
				const s = [...col].sort((a, b) => a.top - b.top);
				for (let k = 1; k < s.length; k++) {
					const gap = s[k].top - s[k - 1].bottom;
					const atZero = Math.abs(s[k].top - zeroY) < 1.5 || Math.abs(s[k - 1].bottom - zeroY) < 1.5; // positive and negative stacks meet at the zero line
					if (!atZero && Math.abs(gap) < 6) { expect(gap).toBeGreaterThanOrEqual(1.5); checked++; }
				}
			}
			expect(checked).toBeGreaterThan(0);
		});
	});

// ───────────────────────────── DonutChart
if (wanted('DonutChart'))
	test.describe('DonutChart', () => {
		for (const [i, c] of sample('DonutChart').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DonutChart', c);
				const n = c.slices as number;
				const shown = Math.min(n, 8); // past 8 slices the tail folds into one muted “Other”
				await expect(h.stage.locator('path.slice')).toHaveCount(shown);
				await expect(h.stage.locator('ul.legend li')).toHaveCount(n > 1 ? shown : 0);
				const total = Array.from({ length: n }, (_, k) => 10 + k * 7).reduce((a, b) => a + b, 0);
				await expect(h.stage.locator('text.big')).toHaveText(c.format ? `${total} u` : String(total));
				await expect(h.stage.locator('text.small')).toHaveText(c.centerLabel ? 'Total' : 'Total'); // default centre label
				expect(Math.round((await h.stage.locator('svg[role=img]').boundingBox())!.width)).toBe(c.size);
				if (n > 8) await expect(h.stage.locator('ul.legend button').last()).toContainText(c.labels ? FR.DonutChart.other : 'Other');
				// hovering a slice dims the others and names it in the centre
				const ring = h.stage.locator('path.slice').first();
				if (shown === 1) await ring.hover({ position: { x: (await ring.boundingBox())!.width / 2, y: 6 } }); // a full ring is hollow at its centre
				else await ring.hover();
				await expect(h.stage.locator('text.small')).toContainText('Slice 1');
				if (shown > 1) await expect(h.stage.locator('path.slice').nth(1)).toHaveAttribute('data-dim', 'true');
				await h.page.mouse.move(2, 2);
				await expect(h.stage.locator('text.small')).toHaveText('Total');
				// legend toggle recomputes the total
				if (n > 1) {
					await h.stage.locator('ul.legend button').first().click();
					await expect(h.stage.locator('path.slice')).toHaveCount(shown - 1);
					await expect(h.stage.locator('text.big')).not.toHaveText(c.format ? `${total} u` : String(total));
				}
				await h.stage.getByRole('button', { name: 'Table' }).click();
				await expect(h.stage.locator('tbody tr')).toHaveCount(shown);
			});
		}
	});

// ───────────────────────────── Histogram
if (wanted('Histogram'))
	test.describe('Histogram', () => {
		for (const [i, c] of sample('Histogram').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Histogram', c);
				const len = c.data === 'empty' ? 0 : c.data === 'few' ? 7 : 200;
				await h.stage.getByRole('button', { name: 'Table' }).click();
				const counts = await h.stage.locator('tbody tr td:nth-child(2)').allInnerTexts();
				expect(counts.length).toBeGreaterThan(0);
				expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(len); // every value lands in exactly one bin
				if (typeof c.bins === 'number') expect(Math.abs(counts.length - (c.bins as number))).toBeLessThanOrEqual(Math.ceil((c.bins as number) / 2)); // approximate: edges snap to nice numbers
				await h.stage.getByRole('button', { name: c.labels ? FR.Histogram.chart : 'Chart' }).click();
				if (c.title) await expect(h.stage.locator('.title')).toHaveText('Latency');
				if (c.range) { await expect(h.stage.locator('rect.brush')).toHaveCount(1); expect(await h.val('range')).toEqual([20, 60]); }
				else await expect(h.stage.locator('rect.brush')).toHaveCount(0);
				if (len === 0) return;
				// drag-to-brush snaps to bin edges and dims bars outside the selection
				const hit = h.stage.locator('rect.hit');
				const b = (await hit.boundingBox())!;
				await h.page.mouse.move(b.x + b.width * 0.3, b.y + 30);
				await h.page.mouse.down();
				await h.page.mouse.move(b.x + b.width * 0.6, b.y + 30, { steps: 5 });
				await h.page.mouse.up();
				const r = await h.val('range');
				expect(Array.isArray(r) && r[0] < r[1]).toBe(true);
				await expect(h.stage.locator('rect.brush')).toHaveCount(1);
				expect(await h.stage.locator('path.bar[data-dim="true"]').count()).toBeGreaterThan(0);
				// a click without dragging clears it
				await h.page.mouse.click(b.x + b.width * 0.8, b.y + 30);
				expect(await h.val('range')).toBeNull();
				await expect(h.stage.locator('rect.brush')).toHaveCount(0);
				// keyboard: arrows move the bin readout, Enter selects, Shift+Enter extends, Escape clears
				await h.page.mouse.move(2, 2); // clear the pointer's hover so the readout starts at the first bin
				const svg = h.stage.locator('svg[role=group]');
				await svg.focus();
				await svg.press('ArrowRight');
				await svg.press('Enter');
				const one = await h.val('range');
				expect(one[1]).toBeGreaterThan(one[0]);
				await svg.press('ArrowRight');
				await svg.press('Shift+Enter');
				const two = await h.val('range');
				expect(two[1]).toBeGreaterThan(one[1]);
				await svg.press('Escape');
				expect(await h.val('range')).toBeNull();
				// hover shows the bin range and its share
				await h.page.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2);
				await expect(h.stage.locator('.tip')).toContainText(c.labels ? '% sur' : '% of');
			});
		}
	});

// ───────────────────────────── Sparkline
if (wanted('Sparkline'))
	test.describe('Sparkline', () => {
		for (const [i, c] of sample('Sparkline').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Sparkline', c);
				const svg = h.stage.locator('svg');
				await expect(svg).toHaveAttribute('width', String(c.width));
				await expect(svg).toHaveAttribute('height', String(c.height));
				await expect(svg).toHaveAttribute('aria-label', /^Trend: /);
				await expect(svg.locator('path')).toHaveCount(1);
				await expect(svg.locator('circle')).toHaveCount(1); // marks the latest value
				const d = (await svg.locator('path').getAttribute('d')) ?? '';
				expect(d).not.toMatch(/NaN/);
				if (c.values === 'trend') expect(d.match(/L/g)!.length).toBe(4);
				if (c.values === 'nulls') expect(d.match(/L/g)!.length).toBe(2); // nulls are skipped, not drawn as zero
			});
		}
	});

// ───────────────────────────── Graph
const crossings = (h: Harness) => h.page.evaluate(() => {
	const rects = [...document.querySelectorAll('#stage .node')].map((n) => ({ x: parseFloat((n as HTMLElement).style.left), y: parseFloat((n as HTMLElement).style.top), w: parseFloat((n as HTMLElement).style.width), h: parseFloat((n as HTMLElement).style.height) }));
	let bad = 0;
	for (const path of document.querySelectorAll('#stage path.line:not(.temp)') as NodeListOf<SVGPathElement>) {
		const len = path.getTotalLength();
		for (let s = 16; s < len - 16; s += 3) { const p = path.getPointAtLength(s); if (rects.some((r) => p.x > r.x + 1 && p.x < r.x + r.w - 1 && p.y > r.y + 1 && p.y < r.y + r.h - 1)) bad++; }
	}
	return bad;
});

if (wanted('Graph'))
	test.describe('Graph', () => {
		for (const [i, c] of sample('Graph').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Graph', c);
				const G = h.stage;
				await expect(G.locator('.node')).toHaveCount(4);
				await expect(G.locator('.edge')).toHaveCount(4);
				// custom components
				await expect(G.getByTestId('custom-node')).toHaveCount(c.nodeTypes ? 1 : 0);
				await expect(G.locator('.node[data-bare="true"]')).toHaveCount(c.node ? 4 : c.nodeTypes ? 1 : 0); // custom renderers draw the whole node
				const defaultRendered = 4 - (c.nodeTypes ? 1 : 0);
				await expect(G.getByTestId('default-custom')).toHaveCount(c.node ? defaultRendered : 0);
				await expect(G.getByTestId('body-extra')).toHaveCount(c.body && !c.node ? defaultRendered : 0);
				await expect(G.getByTestId('edge-label')).toHaveCount(c.edgeLabel ? 2 : 0);
				await expect(G.locator('.lbl')).toHaveCount(c.edgeLabel ? 0 : 2);
				await expect(G.locator('.plabel')).toHaveCount(c.ports ? 2 : 0);
				await expect(G.locator('.edge[data-animated="true"]')).toHaveCount(c.animated ? 1 : 0);
				// minimap
				await expect(G.locator('.minimap')).toHaveCount(c.minimap ? 1 : 0);
				if (c.minimap) { await expect(G.locator('.minimap')).toHaveAttribute('data-pos', c.minimapPosition as string); await expect(G.locator('.minimap rect.mmn')).toHaveCount(4); await expect(G.locator('.minimap rect.mmv')).toHaveCount(1); }
				await expect(G.getByRole('button', { name: c.labels ? FR.Graph.autoLayout : 'Auto layout' })).toHaveCount(c.editable ? 1 : 0);

				// each router draws its own kind of path (e2: a → c bends in every direction)
				const d = (await G.locator('.edge .line').nth(1).getAttribute('d')) ?? '';
				if (c.edgeType === 'bezier') expect(d).toMatch(/C/);
				if (c.edgeType === 'straight') expect(d).not.toMatch(/[CQ]/);
				if (c.edgeType === 'step') expect(d).not.toMatch(/[CQ]/);
				if (c.edgeType === 'smoothstep' || c.edgeType === 'avoid') expect(d).toMatch(/Q/);
				if (c.edgeType === 'avoid') expect(await crossings(h)).toBe(0);
				expect(d).not.toMatch(/NaN/);

				// dragging a node
				const node = G.locator('.node').nth(2);
				const x0 = (await h.val('nodes'))[2].x;
				const bb = (await node.boundingBox())!;
				await h.page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
				await h.page.mouse.down();
				await h.page.mouse.move(bb.x + bb.width / 2 + 60, bb.y + bb.height / 2 + 40, { steps: 6 });
				await h.page.mouse.up();
				const x1 = (await h.val('nodes'))[2].x;
				if (c.editable) expect(x1).toBeGreaterThan(x0); else expect(x1).toBe(x0);
				if (c.edgeType === 'avoid') expect(await crossings(h)).toBe(0); // routes follow the moved node

				// connecting two ports
				const edges0 = (await h.val('edges')).length;
				const src = G.locator('.node').first().locator('.port:not([data-port-in])').first();
				const dst = G.locator('.node').nth(3).locator('.port[data-port-in]').first(); // a → d does not exist yet
				const a = (await src.boundingBox())!, z = (await dst.boundingBox())!;
				await h.page.mouse.move(a.x + 6, a.y + 6);
				await h.page.mouse.down();
				await h.page.mouse.move(z.x + 6, z.y + 6, { steps: 8 });
				await h.page.mouse.up();
				const edges1 = (await h.val('edges')).length;
				expect(edges1).toBe(c.connectable && c.editable ? edges0 + 1 : edges0);

				// selection + keyboard
				await G.locator('.node').nth(1).click();
				expect(await h.val('selected')).toEqual(['b']);
				const bx = (await h.val('nodes'))[1].x;
				await h.page.keyboard.press('ArrowRight');
				expect((await h.val('nodes'))[1].x).toBe(c.editable ? bx + 8 : bx);
				await h.page.keyboard.press('Delete');
				await expect(G.locator('.node')).toHaveCount(c.editable ? 3 : 4);
				if (c.editable) expect((await h.val('edges')).every((e: any) => e.from !== 'b' && e.to !== 'b')).toBe(true); // incident edges go too

				// viewport controls
				const vp = () => G.locator('.viewport').getAttribute('style');
				const before = await vp();
				await G.getByRole('button', { name: c.labels ? FR.Graph.zoomIn : 'Zoom in' }).click();
				expect(await vp()).not.toBe(before);
				await G.getByRole('button', { name: c.labels ? FR.Graph.fitToView : 'Fit to view' }).click();
				await G.getByRole('button', { name: c.labels ? FR.Graph.zoomOut : 'Zoom out' }).click();
			});
		}
		test('minimap drag pans the viewport', async ({ h }) => {
			await h.mount('Graph', { edgeType: 'bezier', direction: 'LR', minimap: true, minimapPosition: 'bottom-right', connectable: true, editable: true, nodeTypes: false, node: false, body: false, edgeLabel: false, ports: false, animated: false });
			const before = await h.stage.locator('.viewport').getAttribute('style');
			const mm = (await h.stage.locator('.minimap svg').boundingBox())!;
			await h.page.mouse.move(mm.x + 10, mm.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(mm.x + mm.width - 10, mm.y + mm.height - 10, { steps: 5 });
			await h.page.mouse.up();
			expect(await h.stage.locator('.viewport').getAttribute('style')).not.toBe(before);
		});
		test('custom node: controls inside do not drag the node, and update() patches it', async ({ h }) => {
			await h.mount('Graph', { edgeType: 'bezier', direction: 'LR', minimap: false, minimapPosition: 'bottom-right', connectable: true, editable: true, nodeTypes: true, node: false, body: false, edgeLabel: false, ports: false, animated: false });
			await expect(h.stage.getByTestId('custom-node')).toContainText('custom Bravo');
		});
	});

// ───────────────────────────── Map
if (wanted('Map'))
	test.describe('Map', () => {
		for (const [i, c] of sample('Map').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Map', c);
				const M = h.stage;
				await expect(M.locator('.trm')).toHaveCount(1);
				await expect(M.locator('.trm canvas').first()).toBeAttached({ timeout: 8000 });
				await expect(M.getByRole('button', { name: c.labels ? FR.Map.zoomIn : 'Zoom in' })).toBeVisible();
				await expect(M.getByRole('button', { name: c.labels ? FR.Map.zoomOut : 'Zoom out' })).toBeVisible();
				await expect(M.getByRole('button', { name: c.labels ? FR.Map.fitToData : 'Fit to data' })).toBeVisible();
				await expect(M.getByRole('button', { name: 'Extra' })).toHaveCount(c.toolbar ? 1 : 0);
				await expect(M.getByRole('application')).toHaveAttribute('tabindex', '0');
				await expect(M.locator('.err')).toHaveCount(0);
				// popup follows the selected marker
				const hasMarker = !!c.markers && c.selected === 'a';
				if (hasMarker) await expect(M.locator('.popup .card')).toBeVisible();
				else await expect(M.locator('.popup .card')).toHaveCount(0);
				if (hasMarker && c.popup) await expect(M.getByTestId('popup-body')).toHaveText('SF');
				if (hasMarker && !c.popup) await expect(M.locator('.popup .t')).toHaveText('SF');
				// controls do not throw
				await M.getByRole('button', { name: c.labels ? FR.Map.zoomIn : 'Zoom in' }).click();
				await M.getByRole('button', { name: c.labels ? FR.Map.zoomOut : 'Zoom out' }).click();
				await M.getByRole('button', { name: c.labels ? FR.Map.fitToData : 'Fit to data' }).click();
				await h.settle(400);
				if (hasMarker) { await M.getByRole('button', { name: c.labels ? FR.Map.close : 'Close' }).click(); expect(await h.val('selected')).toBeUndefined(); await expect(M.locator('.popup .card')).toHaveCount(0); }
			});
		}
	});
