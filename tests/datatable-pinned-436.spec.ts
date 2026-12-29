import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable: columns pinned to the start or end (#436)
// DataTablePinned: # (60, start) A Team Name (140, start, declared after A) B C Status (100, end) D E F Act (90, end) G H; the plain columns are
// 120px, so the 760px host scrolls sideways. Display order: [checkbox] # Name A Team B C D E F G H Status Act.

type Combo = Record<string, unknown>;
const mount = (h: Harness, combo: Combo = {}) => h.mount('DataTablePinned', combo);
const wrapOf = (h: Harness) => h.stage.locator('.tr-table-wrap');
const headRow = (h: Harness) => h.stage.locator('thead tr').first();
const exact = (t: string) => new RegExp('^\\s*' + t.replace(/[#.*+?^${}()|[\]\\]/g, (m) => '\\' + m) + '\\s*$');
const head = (h: Harness, name: string) => headRow(h).locator('th').filter({ has: h.page.locator('.head', { hasText: exact(name) }) });
const row = (h: Harness, i = 0) => h.stage.locator(`tbody tr[data-index="${i}"]`);
const cellOf = (h: Harness, i: number, text: string) => row(h, i).locator('td', { hasText: exact(text) });

type Box = { left: number; right: number; top: number; bottom: number };
const box = (l: Locator): Promise<Box> => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
/** The scroller's inner box (inside its border and its side padding, a theme's --tr-table-inset). */
const inner = (h: Harness): Promise<Box & { pad: number }> =>
	wrapOf(h).evaluate((e) => {
		const r = e.getBoundingClientRect(), s = getComputedStyle(e), pad = parseFloat(s.paddingLeft);
		const left = r.left + e.clientLeft;
		return { left, right: left + e.clientWidth, top: r.top + e.clientTop, bottom: r.top + e.clientTop + e.clientHeight, pad };
	});
const scrollX = (h: Harness, x: number) => wrapOf(h).evaluate((e, v) => { e.scrollLeft = v; e.dispatchEvent(new Event('scroll')); }, x);
const scrollY = (h: Harness, y: number) => wrapOf(h).evaluate((e, v) => { e.scrollTop = v; e.dispatchEvent(new Event('scroll')); }, y);
const maxX = (h: Harness) => wrapOf(h).evaluate((e) => e.scrollWidth - e.clientWidth);
const headTexts = (h: Harness) => headRow(h).locator('th').evaluateAll((els) => els.map((e) => (e.querySelector('.head')?.textContent ?? '').trim()));
const near = (a: number, b: number, msg?: string) => expect(Math.abs(a - b), msg ?? `${a} ≈ ${b}`).toBeLessThanOrEqual(1);
const shadow = (l: Locator) => l.evaluate((e) => getComputedStyle(e).boxShadow);
/** A visible edge shadow: the 5px offset part (the placeholders are 0px, transparent). */
const hasShadow = async (l: Locator) => /-?5px 0px 6px -5px/.test(await shadow(l));

/** The theme's selected-row edge, resolved in the table (a theme may set it to none). */
const selectedEdge = (h: Harness) =>
	h.stage.evaluate((st) => {
		const p = document.createElement('div');
		p.style.boxShadow = 'var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary))';
		st.querySelector('.tr-table-wrap')!.append(p);
		const v = getComputedStyle(p).boxShadow;
		p.remove();
		return v;
	});
/** Paints every scrolling (non-pinned) cell solid red, so a pinned cell that lets anything through shows red pixels. */
const paintUnpinnedRed = (h: Harness) =>
	h.page.evaluate(() => {
		const st = Object.assign(document.createElement('style'), { textContent: '#stage tbody td:not([data-pin]) { background: rgb(255, 0, 0) !important; }' });
		st.dataset.test = 'red';
		document.head.append(st);
	});
const unpaint = (h: Harness) => h.page.evaluate(() => document.querySelectorAll('style[data-test="red"]').forEach((e) => e.remove()));
/** Red pixels on screen inside an element's box (1px in from its edges): what the composited page shows there. */
async function redPixels(h: Harness, l: Locator) {
	const b = (await l.boundingBox())!;
	const png = await h.page.screenshot({ clip: { x: b.x + 1, y: b.y + 1, width: b.width - 2, height: b.height - 2 } });
	return h.page.evaluate(async (data) => {
		const img = new Image();
		img.src = 'data:image/png;base64,' + data;
		await img.decode();
		const c = document.createElement('canvas');
		c.width = img.width; c.height = img.height;
		const x = c.getContext('2d')!;
		x.drawImage(img, 0, 0);
		const d = x.getImageData(0, 0, c.width, c.height).data;
		let n = 0;
		for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) n++;
		return n;
	}, png.toString('base64'));
}
/**
 * Every non-pinned header cell can be brought into view between the sticking groups: scrolled to just after the start group, it lies
 * (at least 40px of it) between the start group's inner edge and the end group's.
 */
const allReachable = (grid: Locator) =>
	grid.evaluate((table) => {
		const wrap = table.closest('.tr-table-wrap') as HTMLElement;
		const ths = [...table.querySelector('thead tr')!.children] as HTMLElement[];
		const bad: string[] = [];
		for (const th of ths) {
			if (th.dataset.pin || th.classList.contains('chk')) continue;
			const start = ths.filter((t) => t.dataset.pin === 'start'), startW = start.reduce((a, t) => a + t.offsetWidth, 0);
			wrap.scrollLeft = th.offsetLeft - startW - (parseFloat(getComputedStyle(wrap).paddingLeft) || 0);
			const r = th.getBoundingClientRect(), w = wrap.getBoundingClientRect();
			const lo = Math.max(w.left, ...start.map((t) => t.getBoundingClientRect().right));
			const hi = Math.min(w.right, ...ths.filter((t) => t.dataset.pin === 'end').map((t) => t.getBoundingClientRect().left));
			if (Math.min(r.right, hi) - Math.max(r.left, lo) < 40) bad.push(th.textContent!.trim());
		}
		wrap.scrollLeft = 0;
		return bad;
	});

/** The start group sits flush from the inner edge (checkbox, then # and Name); the end group flush against the other edge. */
async function expectStuck(h: Harness, i: number, o: { selectable?: boolean; n?: number } = {}) {
	const n = o.n ?? i + 1;
	const w = await inner(h);
	const r = row(h, i);
	const tds = r.locator('td');
	const chk = o.selectable ? await box(tds.first()) : undefined;
	const id = await box(cellOf(h, i, String(n)));
	const name = await box(cellOf(h, i, `name-${n}`));
	const status = await box(r.locator('td[data-pin="end"]').first());
	const act = await box(r.locator('td[data-pin="end"]').last());
	// the groups stick to the scroller's inner edges, over a theme's --tr-table-inset gutter, once the rows scroll
	const x = Math.abs(await wrapOf(h).evaluate((e) => e.scrollLeft)), room = await maxX(h);
	const start = w.left + Math.max(0, w.pad - x), end = w.right - Math.max(0, w.pad - (room - x));
	if (chk) { near(chk.left, start, 'checkbox at the start edge'); near(id.left, chk.right, '# after the checkbox'); }
	else near(id.left, start, '# at the start edge');
	near(name.left, id.right, 'Name after #');
	near(act.right, end, 'Act at the end edge');
	near(status.right, act.left, 'Status before Act');
	return { id, name, status, act };
}

if (wanted('DataTablePinned') || wanted('DataTable'))
	test.describe('DataTable pinned columns (#436)', () => {
		test('pinned columns are grouped in declaration order: start group, the rest, end group', async ({ h }) => {
			await mount(h, { selectable: true });
			expect(await headTexts(h)).toEqual(['', '#', 'Name', 'A', 'Team', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Status', 'Act']);
			await expect(headRow(h).locator('th[data-pin="start"]')).toHaveCount(3); // the checkbox column sticks too
			await expect(headRow(h).locator('th[data-pin="end"]')).toHaveCount(2);
			await expect(row(h).locator('td[data-pin="start"]')).toHaveCount(3);
			await expect(head(h, 'Name')).toHaveAttribute('data-pin-edge', 'start');
			await expect(head(h, 'Status')).toHaveAttribute('data-pin-edge', 'end');
			await expect(head(h, '#')).not.toHaveAttribute('data-pin-edge');
			await expect(wrapOf(h)).toHaveAttribute('data-pinned');
		});

		test('without pinned columns nothing changes: declaration order, no sticky cells, no scroll state', async ({ h }) => {
			await mount(h, { pins: false, selectable: true });
			expect(await headTexts(h)).toEqual(['', '#', 'A', 'Team', 'Name', 'B', 'C', 'Status', 'D', 'E', 'F', 'Act', 'G', 'H']);
			await expect(h.stage.locator('[data-pin]')).toHaveCount(0);
			await scrollX(h, 200);
			await expect(wrapOf(h)).not.toHaveAttribute('data-pinned');
			await expect(wrapOf(h)).not.toHaveAttribute('data-under-start');
			await expect(wrapOf(h)).not.toHaveAttribute('data-under-end');
			expect(await row(h).locator('td').first().evaluate((e) => getComputedStyle(e).position)).toBe('static');
		});

		test('several start and end pins and the checkbox stay put while the rows scroll sideways; the rest scrolls under them', async ({ h }) => {
			await mount(h, { selectable: true });
			const a0 = await box(cellOf(h, 0, 'a1'));
			const { name } = await expectStuck(h, 0, { selectable: true });
			const max = await maxX(h);
			expect(max).toBeGreaterThan(600);
			for (const x of [150, 420, max]) {
				await scrollX(h, x);
				await expectStuck(h, 0, { selectable: true });
				await expectStuck(h, 5, { selectable: true });
				// a plain column moves by the scroll
				near((await box(cellOf(h, 0, 'a1'))).left, a0.left - x);
				// the header follows the body
				near((await box(head(h, 'Name'))).left, (await box(cellOf(h, 0, 'name-1'))).left);
				near((await box(head(h, 'Act'))).right, (await box(row(h).locator('td').last())).right);
			}
			// the pinned cell is on top where a scrolled cell runs under it (opaque: the point hits the pinned cell)
			await scrollX(h, 150);
			const hit = await h.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('td')?.textContent?.trim(), [name.left + 10, name.top + (name.bottom - name.top) / 2]);
			expect(hit).toBe('name-1');
		});

		test('layering: pinned header cells are above the header row and the body, pinned body cells above the scrolled body', async ({ h }) => {
			await mount(h, { selectable: true });
			const z = (l: Locator) => l.evaluate((e) => getComputedStyle(e).zIndex);
			expect(await z(head(h, 'Name'))).toBe('3');
			expect(await z(head(h, 'A'))).toBe('2');
			expect(await z(cellOf(h, 0, 'name-1'))).toBe('1');
			expect(await z(cellOf(h, 0, 'a1'))).toBe('auto');
			// scrolled both ways: a body row under the header, a plain header cell under the pinned header cell
			await scrollY(h, 100);
			await scrollX(h, 200);
			const nb = await box(head(h, 'Name'));
			const hit = (x: number, y: number) => h.page.evaluate(([px, py]) => { const e = document.elementFromPoint(px, py)?.closest('th, td'); return e ? `${e.tagName}:${e.textContent?.trim()}` : ''; }, [x, y]);
			expect(await hit(nb.left + 5, nb.top + 5)).toMatch(/^TH:Name/);
			const ab = await box(head(h, 'C'));
			expect(await hit(ab.left + 5, ab.top + 5)).toMatch(/^TH:C/);
		});

		test('the edge shadow shows only while rows are scrolled under the group', async ({ h }) => {
			await mount(h, { selectable: true });
			const W = wrapOf(h);
			await expect(W).not.toHaveAttribute('data-under-start');
			await expect(W).toHaveAttribute('data-under-end'); // the end group covers columns at the start
			expect(await hasShadow(head(h, 'Name'))).toBe(false);
			expect(await hasShadow(cellOf(h, 0, 'name-1'))).toBe(false);
			expect(await hasShadow(head(h, 'Status'))).toBe(true);
			await scrollX(h, 80);
			await expect(W).toHaveAttribute('data-under-start');
			expect(await hasShadow(head(h, 'Name'))).toBe(true);
			expect(await hasShadow(cellOf(h, 0, 'name-1'))).toBe(true);
			expect(await hasShadow(head(h, '#'))).toBe(false); // only the group's inner edge
			expect(await hasShadow(cellOf(h, 0, '1'))).toBe(false);
			await scrollX(h, await maxX(h));
			await expect(W).not.toHaveAttribute('data-under-end');
			expect(await hasShadow(head(h, 'Status'))).toBe(false);
			expect(await hasShadow(row(h).locator('td[data-pin="end"]').first())).toBe(false);
			await scrollX(h, 0);
			await expect(W).not.toHaveAttribute('data-under-start');
			// wide enough for every column: nothing is under either group
			await mount(h, { hostW: 1700 });
			await expect(W).toHaveAttribute('data-pinned');
			await expect(W).not.toHaveAttribute('data-under-end');
			expect(await hasShadow(head(h, 'Status'))).toBe(false);
		});

		test('resizing a pinned column moves the pinned columns after it, live', async ({ h }) => {
			await mount(h, { selectable: true, hostW: 900 }); // room for both groups to keep sticking as they widen
			await scrollX(h, 300);
			const grip = h.stage.getByRole('separator', { name: 'Resize # column' });
			await grip.focus();
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			await expect(cellOf(h, 0, 'name-1')).toHaveCSS('--pin', '124px');
			const { id } = await expectStuck(h, 0, { selectable: true });
			near(id.right - id.left, 84);
			// a pointer drag on Name, while scrolled
			const g = (await h.stage.getByRole('separator', { name: 'Resize Name column' }).boundingBox())!;
			await h.page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
			await h.page.mouse.down();
			await h.page.mouse.move(g.x + g.width / 2 + 30, g.y + g.height / 2, { steps: 4 });
			const mid = await expectStuck(h, 0, { selectable: true }); // during the drag
			near(mid.name.right - mid.name.left, 170);
			await h.page.mouse.up();
			expect(JSON.parse((await h.stage.getByTestId('widths').textContent())!)).toEqual({ id: 84, name: 170 });
			// an end column: the one before it follows
			await h.stage.getByRole('separator', { name: 'Resize Status column' }).focus();
			await h.page.keyboard.press('ArrowLeft');
			await expect(row(h).locator('td[data-pin="end"]').first()).toHaveCSS('--pin', '90px');
			await expectStuck(h, 0, { selectable: true });
		});

		test('width="fill": pinned columns keep their width and take no leftover unless they have flex', async ({ h }) => {
			const cw = () => h.stage.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));
			await mount(h, { fill: true, hostW: 1700, selectable: true });
			let w = await cw();
			expect([w[0], w[1], w[2], w[12], w[13]]).toEqual([40, 60, 140, 100, 90]);
			const inside = await wrapOf(h).evaluate((e) => { const s = getComputedStyle(e); return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
			expect(w.reduce((a, b) => a + b, 0)).toBe(inside);
			for (const x of w.slice(3, 12)) expect(x).toBeGreaterThan(120); // the plain columns share it
			await expectStuck(h, 0, { selectable: true });
			// Name has flex: it is the only one that grows
			await mount(h, { fill: true, hostW: 1700, flexName: true });
			w = await cw();
			expect(w[1]).toBeGreaterThan(140);
			expect(w.filter((_, i) => i !== 1)).toEqual([60, 120, 120, 120, 120, 120, 120, 120, 120, 120, 100, 90]);
			expect(w.reduce((a, b) => a + b, 0)).toBe(inside); // no checkbox column this time
			// only pinned columns left: as when every column was resized, the last one takes the leftover
			await mount(h, { fill: true, hostW: 1700, hide: ['a', 'team', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] });
			w = await cw();
			expect(w.slice(0, 3)).toEqual([60, 140, 100]);
			expect(w[3]).toBe(inside - 300);
		});

		test('the column chooser hides a pinned column; the others close the gap', async ({ h }) => {
			await mount(h, { selectable: true });
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			// the chooser lists the columns as they are shown
			expect(await h.stage.locator('.colmenu li').allTextContents().then((t) => t.map((x) => x.trim()))).toEqual(['#', 'Name', 'A', 'Team', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Status', 'Act']);
			await h.stage.getByRole('checkbox', { name: 'Name' }).click();
			await expect(head(h, 'Name')).toHaveCount(0);
			await h.page.keyboard.press('Escape');
			expect(await headTexts(h)).toEqual(['', '#', 'A', 'Team', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Status', 'Act']);
			await expect(head(h, '#')).toHaveAttribute('data-pin-edge', 'start');
			await scrollX(h, 250);
			const w = await inner(h);
			const id = await box(cellOf(h, 0, '1'));
			near(id.left, w.left + 40); // scrolled past a theme's gutter
			expect(await hasShadow(head(h, '#'))).toBe(true);
			// hide an end column: Status now sits at the end edge
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			await h.stage.getByRole('checkbox', { name: 'Act' }).click();
			await h.page.keyboard.press('Escape');
			await expect(head(h, 'Status')).toHaveAttribute('data-pin-edge', 'end');
			near((await box(head(h, 'Status'))).right, w.right);
		});

		test('virtual: rows rendered while scrolling down keep their pinned cells in place', async ({ h }) => {
			await mount(h, { virtual: true, count: 600, selectable: true });
			await scrollX(h, 400);
			for (const y of [3000, 9000]) {
				await scrollY(h, y);
				const first = Number(await h.stage.locator('tbody tr[data-index]').nth(2).getAttribute('data-index'));
				expect(first).toBeGreaterThan(50);
				await expectStuck(h, first, { selectable: true });
				await expectStuck(h, first + 3, { selectable: true });
			}
		});

		test('editable cells: a pinned cell edits in place, and a cell under a pinned column is scrolled out before it edits', async ({ h }) => {
			await mount(h, { edit: true });
			await row(h).focus();
			await h.page.keyboard.press('ArrowRight'); // into the cells: #
			await h.page.keyboard.press('ArrowRight'); // Name
			await expect(cellOf(h, 0, 'name-1')).toBeFocused();
			await h.page.keyboard.press('Enter');
			const ed = row(h).locator('td[data-editing] input');
			await expect(ed).toBeFocused();
			expect(await row(h).locator('td[data-editing]').getAttribute('data-pin')).toBe('start');
			// the editing cell stays opaque
			expect(await row(h).locator('td[data-editing]').evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/rgba\(.*, 0\)|transparent/);
			await ed.fill('Renamed');
			await h.page.keyboard.press('Enter');
			expect(await h.events('commit')).toEqual([{ name: 'commit', args: [1, 'name', 'Renamed'] }]);
			// scrolled so that B (ci 4) lies under the start group: F2 from the row edits it in view
			await scrollX(h, 300);
			const b = await box(cellOf(h, 0, 'b1'));
			const nm = await box(cellOf(h, 0, 'Renamed'));
			expect(b.left).toBeLessThan(nm.right); // covered
			await h.page.keyboard.press('Escape'); // back to the row
			await expect(row(h)).toBeFocused();
			await scrollX(h, 300);
			await h.page.keyboard.press('ArrowRight');
			for (let i = 0; i < 4; i++) await h.page.keyboard.press('ArrowRight');
			await expect(cellOf(h, 0, 'b1')).toBeFocused();
			const nb = await box(cellOf(h, 0, 'b1'));
			expect(nb.left).toBeGreaterThanOrEqual((await box(cellOf(h, 0, 'Renamed'))).right - 1);
			await scrollX(h, 300); // under the pins again: the editor opening scrolls it out
			await h.page.keyboard.press('F2');
			await expect(row(h).locator('td[data-editing] input')).toBeFocused();
			const eb = await box(row(h).locator('td[data-editing]'));
			expect(eb.left).toBeGreaterThanOrEqual((await box(cellOf(h, 0, 'Renamed'))).right - 1);
			await h.page.keyboard.press('Escape');
		});

		test('keyboard focus on a cell under either group scrolls it into view between the groups', async ({ h }) => {
			await mount(h, { edit: true, selectable: true });
			await row(h, 1).focus();
			await h.page.keyboard.press('ArrowRight');
			// walk to H, the last plain column, from the start: it would end up under Status and Act
			for (let i = 0; i < 10; i++) await h.page.keyboard.press('ArrowRight');
			await expect(cellOf(h, 1, 'h2')).toBeFocused();
			const st = await box(row(h, 1).locator('td[data-pin="end"]').first());
			const hb = await box(cellOf(h, 1, 'h2'));
			expect(hb.right).toBeLessThanOrEqual(st.left + 1);
			expect(hb.left).toBeGreaterThanOrEqual((await box(cellOf(h, 1, 'name-2'))).right - 1);
			// back to A: it would be under # and Name
			for (let i = 0; i < 8; i++) await h.page.keyboard.press('ArrowLeft');
			await expect(cellOf(h, 1, 'a2')).toBeFocused();
			const ab = await box(cellOf(h, 1, 'a2'));
			expect(ab.left).toBeGreaterThanOrEqual((await box(cellOf(h, 1, 'name-2'))).right - 1);
			// down a row keeps the column in view too
			await h.page.keyboard.press('ArrowDown');
			await expect(cellOf(h, 2, 'a3')).toBeFocused();
			// a pinned cell is never scrolled to
			const before = await wrapOf(h).evaluate((e) => e.scrollLeft);
			await h.page.keyboard.press('ArrowLeft');
			await expect(cellOf(h, 2, 'name-3')).toBeFocused();
			expect(await wrapOf(h).evaluate((e) => e.scrollLeft)).toBe(before);
		});

		test('right to left: the groups are mirrored, the shadow and the keyboard reveal follow', async ({ h }) => {
			await mount(h, { selectable: true, edit: true });
			await h.stage.evaluate((el) => ((el as HTMLElement).dir = 'rtl'));
			const w = await inner(h);
			const check = async () => {
				const x = Math.abs(await wrapOf(h).evaluate((e) => e.scrollLeft)), room = await maxX(h);
				const start = w.right - Math.max(0, w.pad - x), end = w.left + Math.max(0, w.pad - (room - x));
				const tds = row(h).locator('td');
				const chk = await box(tds.first());
				const id = await box(cellOf(h, 0, '1'));
				const name = await box(cellOf(h, 0, 'name-1'));
				const act = await box(tds.last());
				const status = await box(row(h).locator('td[data-pin="end"]').first());
				near(chk.right, start, 'checkbox at the right edge');
				near(id.right, chk.left);
				near(name.right, id.left);
				near(act.left, end, 'Act at the left edge');
				near(status.left, act.right);
			};
			await check();
			await expect(wrapOf(h)).toHaveAttribute('data-under-end');
			expect(await shadow(head(h, 'Status'))).toMatch(/\) 5px 0px 6px -5px/); // cast to the right, over the rows
			await scrollX(h, -300);
			await check();
			await expect(wrapOf(h)).toHaveAttribute('data-under-start');
			expect(await shadow(head(h, 'Name'))).toMatch(/\) -5px 0px 6px -5px/); // cast to the left
			await scrollX(h, -(await maxX(h)));
			await check();
			await expect(wrapOf(h)).not.toHaveAttribute('data-under-end');
			// the keyboard reveal: A, under the start group on the right
			await scrollX(h, -300);
			await row(h).focus();
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			await expect(cellOf(h, 0, 'a1')).toBeFocused();
			expect((await box(cellOf(h, 0, 'a1'))).right).toBeLessThanOrEqual((await box(cellOf(h, 0, 'name-1'))).left + 1);
		});

		test('pinned body cells are opaque in every row state: no pixel of a cell scrolled under them shows through', async ({ h }) => {
			await mount(h, { selectable: true, edit: true });
			await scrollX(h, 300); // A to C lie under the start group, D under the end group... all painted red
			await paintUnpinnedRed(h);
			const pinnedCells = (i: number) => row(h, i).locator('td[data-pin]');
			const clean = async (i: number, what: string) => {
				const n = await pinnedCells(i).count();
				expect(n).toBe(5);
				for (let k = 0; k < n; k++) expect(await redPixels(h, pinnedCells(i).nth(k)), `${what}: pinned cell ${k}`).toBe(0);
			};
			// the check can fail: a plain cell is red
			expect(await redPixels(h, cellOf(h, 0, 'e1'))).toBeGreaterThan(100);
			await h.page.mouse.move(0, 0);
			await clean(3, 'plain');
			await cellOf(h, 1, 'name-2').hover();
			await clean(1, 'hovered');
			await cellOf(h, 2, 'name-3').click();
			await expect(row(h, 2)).toHaveAttribute('data-active', 'true');
			await h.page.mouse.move(0, 0);
			await clean(2, 'selected');
			await row(h, 4).locator('td').first().getByRole('checkbox').check();
			await expect(row(h, 4)).toHaveAttribute('data-checked');
			await h.page.mouse.move(0, 0);
			await clean(4, 'checked');
			// a pinned cell being edited
			await row(h, 5).focus();
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('Enter');
			await expect(row(h, 5).locator('td[data-editing]')).toHaveAttribute('data-pin', 'start');
			await scrollX(h, 300);
			expect(await redPixels(h, row(h, 5).locator('td[data-editing]'))).toBe(0);
			await h.page.keyboard.press('Escape');
			await unpaint(h);
		});

		test('rounded row bands (a theme\'s --tr-row-radius) never round a pinned cell, so its corners hide the rows under it', async ({ h }) => {
			await mount(h, { selectable: true });
			await h.stage.evaluate((st) => st.style.setProperty('--tr-row-radius', '12px')); // as tactile does
			await scrollX(h, 300);
			await paintUnpinnedRed(h);
			for (const i of [1, 2]) {
				if (i === 1) await cellOf(h, 1, 'name-2').hover();
				else { await cellOf(h, 2, 'name-3').click(); await h.page.mouse.move(0, 0); }
				const first = row(h, i).locator('td').first(), last = row(h, i).locator('td').last();
				expect(await first.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('0px');
				expect(await last.evaluate((e) => getComputedStyle(e).borderTopRightRadius)).toBe('0px');
				expect(await redPixels(h, first), `row ${i} first`).toBe(0);
				expect(await redPixels(h, last), `row ${i} last`).toBe(0);
			}
			await unpaint(h);
			// without pinned columns the band keeps its rounded ends
			await mount(h, { pins: false });
			await h.stage.evaluate((st) => st.style.setProperty('--tr-row-radius', '12px'));
			await cellOf(h, 1, 'name-2').hover();
			expect(await row(h, 1).locator('td').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('12px');
		});

		test('the keyboard ring and the selected edge are drawn on pinned cells too', async ({ h }) => {
			await mount(h, {});
			await scrollX(h, 100);
			const layers = (l: Locator) => l.evaluate((e) => (getComputedStyle(e).backgroundImage.match(/linear-gradient/g) ?? []).length);
			expect(await layers(cellOf(h, 2, '3'))).toBe(2); // the placeholder and the row state
			await row(h, 2).focus();
			// a sticky cell covers its row's outline, so it paints the ring's part itself: top and bottom, plus the start side on the first cell
			expect(await layers(cellOf(h, 2, '3'))).toBe(4);
			expect(await layers(cellOf(h, 2, 'name-3'))).toBe(3);
			expect(await layers(row(h, 2).locator('td').last())).toBe(4); // Act, the last cell: the end side
			expect(await layers(cellOf(h, 2, 'a3'))).toBe(0); // a plain cell: the row's own outline shows over it
			await h.page.keyboard.press('Enter');
			await expect(row(h, 2)).toHaveAttribute('data-active', 'true');
			// the first cell keeps the theme's selected edge, whatever it is (a theme may set none): drawn by its ::before
			expect(await cellOf(h, 2, '3').evaluate((e) => getComputedStyle(e, '::before').boxShadow)).toBe(await selectedEdge(h));
			expect(await hasShadow(cellOf(h, 2, 'name-3'))).toBe(true); // the edge shadow, beside the ring
		});

		test('the selected row\'s first cell keeps both its edge shadow and the selected edge when it is the group\'s edge', async ({ h }) => {
			await mount(h, { hide: ['name'], edit: true }); // # is then both the first cell and the start group's edge
			await expect(head(h, '#')).toHaveAttribute('data-pin-edge', 'start');
			await scrollX(h, 150);
			await cellOf(h, 2, '3').click();
			await expect(row(h, 2)).toHaveAttribute('data-active', 'true');
			const id = cellOf(h, 2, '3');
			expect(await hasShadow(id)).toBe(true);
			expect(await id.evaluate((e) => getComputedStyle(e, '::before').boxShadow)).toBe(await selectedEdge(h));
			// the cell's own focus ring joins them
			await row(h, 2).focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(id).toBeFocused();
			expect(await shadow(id)).toMatch(/inset/);
			expect(await hasShadow(id)).toBe(true);
		});

		test('a narrow table: groups that would cover the other columns stop sticking, end group first', async ({ h }) => {
			// 360px: # and Name (200) fit in 60% of it, Status and Act (190) on top do not
			await mount(h, { hostW: 360, edit: true });
			await expect(headRow(h).locator('th[data-pin="start"]')).toHaveCount(2);
			await expect(headRow(h).locator('th[data-pin="end"]')).toHaveCount(0);
			await expect(row(h).locator('td[data-pin="end"]')).toHaveCount(0);
			expect(await headTexts(h)).toEqual(['#', 'Name', 'A', 'Team', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Status', 'Act']); // the order stays
			expect(await allReachable(h.stage.locator('table'))).toEqual([]);
			await scrollX(h, await maxX(h));
			const w = await inner(h);
			near((await box(row(h).locator('td').last())).right, w.right - w.pad); // Act scrolls to the end like any column (inside a theme's gutter)
			await expect(wrapOf(h)).not.toHaveAttribute('data-under-end');
			// the keyboard still moves through every cell
			await row(h).focus();
			await h.page.keyboard.press('ArrowRight');
			for (let i = 0; i < 12; i++) await h.page.keyboard.press('ArrowRight');
			await expect(row(h).locator('td').last()).toBeFocused();
			// with the checkbox column the start group (240) is too wide as well: nothing sticks
			await mount(h, { hostW: 360, selectable: true });
			await expect(h.stage.locator('[data-pin]')).toHaveCount(0);
			await expect(wrapOf(h)).not.toHaveAttribute('data-pinned');
			expect(await allReachable(h.stage.locator('table'))).toEqual([]);
			// the host grows: both groups stick again
			await h.page.locator('[data-testid="host"]').evaluate((e) => ((e as HTMLElement).style.width = '900px'));
			await expect(headRow(h).locator('th[data-pin="end"]')).toHaveCount(2);
			await expect(headRow(h).locator('th[data-pin="start"]')).toHaveCount(3);
			await expectStuck(h, 0, { selectable: true });
		});

		test('double-click editing leaves the scroll alone; keyboard editing scrolls the cell out', async ({ h }) => {
			await mount(h, { edit: true });
			await scrollX(h, 300); // B (ci 4) runs under Name, its end still shows
			const nm = await box(cellOf(h, 0, 'name-1'));
			const b = await box(cellOf(h, 0, 'b1'));
			expect(b.left).toBeLessThan(nm.right);
			await h.page.mouse.dblclick((nm.right + b.right) / 2, (b.top + b.bottom) / 2);
			await expect(row(h).locator('td[data-editing] input')).toBeFocused();
			expect(await wrapOf(h).evaluate((e) => e.scrollLeft)).toBe(300);
			await h.page.keyboard.press('Escape');
		});

		test('span mode with a function groupBy spans the first declared column, not a pinned one', async ({ h }) => {
			await mount(h, { group: 'span', groupFn: true, hide: ['id'] }); // first declared visible: A; first shown: Name (pinned)
			await expect(row(h, 1).locator('td[data-gspan]')).toHaveCount(1);
			expect(await row(h, 1).locator('td[data-gspan]').getAttribute('data-ci')).toBe('1'); // A, after Name
			await expect(cellOf(h, 1, 'name-2')).not.toHaveAttribute('data-gspan');
		});

		test('docs recipe at phone width: the name stays pinned, the end group lets go, and every column can be reached', async ({ browser }, info) => {
			test.setTimeout(240_000);
			const ctx = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 375, height: 800 } });
			const page = await ctx.newPage();
			await page.goto('/docs/data-table', { timeout: 200_000 });
			const grid = page.getByRole('grid', { name: 'Parcel attributes' });
			await grid.waitFor({ timeout: 120_000 });
			// once hydrated and measured: the checkbox and Name (160px) keep sticking, FID lets go
			await expect(grid.locator('thead th[data-pin="end"]')).toHaveCount(0, { timeout: 60_000 });
			await expect(grid.locator('thead th[data-pin="start"]')).toHaveCount(2, { timeout: 60_000 });
			expect(await allReachable(grid)).toEqual([]);
			await ctx.close();
		});

		test('grouped: header rows keep their label in view, span mode keeps its pinned cells', async ({ h }) => {
			await mount(h, { group: 'header' });
			const label = h.stage.locator('tbody tr.group').first().locator('.cell');
			const w = await inner(h);
			await scrollX(h, 400);
			near((await box(label)).left, w.left + w.pad + 8);
			await expectStuck(h, 1, { n: 1 }); // index 0 is the group header
			await expectStuck(h, 2, { n: 2 });
			await mount(h, { group: 'span' });
			await scrollX(h, 400);
			await expectStuck(h, 0);
			await expectStuck(h, 1);
		});

		test('paged: the footer pager and a page change keep the pins', async ({ h }) => {
			await mount(h, { pagination: true, filters: true, selectable: true });
			await scrollX(h, 300);
			await h.stage.getByRole('button', { name: /next/i }).click();
			await expect(row(h)).toContainText('name-11');
			await expectStuck(h, 0, { selectable: true, n: 11 });
			// the filter row's pinned cells stick too
			const f = h.stage.locator('thead tr.filters th[data-pin="start"]');
			await expect(f).toHaveCount(3);
			near((await box(f.nth(2))).left, (await box(head(h, 'Name'))).left);
		});

		test('axe: light and dark, scrolled with the shadows on', async ({ h }) => {
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				await mount(h, { selectable: true, edit: true });
				await scrollX(h, 200);
				await row(h, 1).hover();
				expect(await h.axe(), t).toEqual([]);
			}
		});
	});
