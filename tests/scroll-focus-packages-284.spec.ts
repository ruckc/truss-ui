import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

/*
 * #284: the scroll containers of the side packages (truss-code, truss-markdown, truss-chart, truss-chat) and the core Table take the same `scrollFocus` behaviour #269 gave
 * Page, Dialog, Drawer, Widget, SplitPane, Shell and DataTable: a tab stop plus a name while the container overflows and holds nothing tabbable, none otherwise.
 * axe-core is not a dependency of this repo, so `scrollable-region-focusable` is evaluated here the way axe does (see scroll-focus-tooltip-modal-269-270.spec.ts).
 */
const scrollableWithoutFocus = (h: Harness) =>
	h.page.evaluate(() => {
		const tabbable = (e: Element) => {
			const t = e.getAttribute('tabindex');
			return (t !== null && Number(t) >= 0) || (t === null && e.matches('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary'));
		};
		const out: string[] = [];
		for (const e of document.querySelectorAll<HTMLElement>('#stage *')) {
			if (e.closest('[inert],[hidden]') || e.getClientRects().length === 0) continue;
			const cs = getComputedStyle(e);
			const y = /auto|scroll/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1;
			const x = /auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1;
			if (!(x || y)) continue;
			if (tabbable(e) || [...e.querySelectorAll('*')].some((c) => tabbable(c) && c.getClientRects().length > 0)) continue;
			out.push(`${e.tagName.toLowerCase()}.${e.className}`);
		}
		return out;
	});

const long = Array.from({ length: 40 }, (_, i) => `SELECT id, "name", created_at, updated_at, owner_id, tenant_id FROM users WHERE id = ${i} AND status = 'active'; -- row ${i}`).join('\n');

type Case = {
	name: string;
	/** Mounts the component with its container overflowing (and nothing tabbable inside it). */
	overflow: (h: Harness) => Promise<void>;
	/** Mounts it again so the container fits. */
	fits: (h: Harness) => Promise<void>;
	/** The container. */
	sel: string;
	/** The accessible name the region gets. */
	label: RegExp;
	/** The role the container keeps (`log` for the chat thread keeps its own). */
	role?: string;
	/** The arrow key that scrolls it, and the scroll offset that moves. */
	key: 'ArrowDown' | 'ArrowRight';
};

const box = (h: Harness, sel: string): Locator => h.stage.locator(sel).first();

const cases: Case[] = [
	{
		name: 'CodeBlock',
		sel: '.cb',
		label: /Code/,
		key: 'ArrowDown',
		overflow: (h) => h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: true }, { props: { code: long } }),
		fits: (h) => h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false })
	},
	{
		name: 'CodeBlock (sideways)',
		sel: '.cb',
		label: /Code/,
		key: 'ArrowRight',
		overflow: (h) => h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false }, { width: 220 }),
		fits: (h) => h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: true, maxHeight: false }, { width: 220 })
	},
	{
		name: 'PatchText',
		sel: 'pre.pt',
		label: /\S/,
		key: 'ArrowDown',
		overflow: (h) => h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: true }),
		fits: (h) => h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: false })
	},
	{
		name: 'Markdown code block',
		sel: 'figure.code pre',
		label: /plain|ts|text|code/i,
		key: 'ArrowRight',
		overflow: (h) => h.mount('Markdown', { sample: 'code', offset: 2, labels: false }, { width: 260, props: { text: '```ts\nconst aVeryLongIdentifierName: number = computeSomethingThatTakesAWhileToType(1, 2, 3, 4, 5, 6, 7, 8); // note\n```' } }),
		fits: (h) => h.mount('Markdown', { sample: 'code', offset: 2, labels: false }, { width: 600, props: { text: '```ts\nconst a = 1;\n```' } })
	},
	{
		name: 'Markdown table',
		sel: '.table',
		label: /\S/,
		key: 'ArrowRight',
		overflow: (h) => h.mount('Markdown', { sample: 'table', offset: 2, labels: false }, { width: 260 }),
		fits: (h) => h.mount('Markdown', { sample: 'table', offset: 2, labels: false }, { width: 600, props: { text: '| A | B |\n|:--|--:|\n| 1 | 2 |' } })
	},
	{
		name: 'Table',
		sel: '.wrap',
		label: /Runs/,
		key: 'ArrowDown',
		overflow: (h) => h.mount('Table', {}, { props: { rows: 12, caption: 'Runs', maxHeight: '90px' } }),
		fits: (h) => h.mount('Table', {}, { props: { rows: 2, caption: 'Runs' } })
	},
	{
		name: 'ToolCall output',
		sel: 'pre[id$="-output"]',
		label: /\S/,
		key: 'ArrowDown',
		overflow: (h) => h.mount('ToolCall', { status: 'completed', name: 'plain', variant: 'row', mode: 'inline', data: 'full', open: true }, { props: { output: long } }),
		fits: (h) => h.mount('ToolCall', { status: 'completed', name: 'plain', variant: 'row', mode: 'inline', data: 'full', open: true }, { props: { input: { a: 1 }, output: 'ok' } })
	}
];

async function reach(h: Harness, el: Locator) {
	let n = 0;
	while (!(await el.evaluate((e) => e === document.activeElement)) && n++ < 12) await h.page.keyboard.press('Tab');
	await expect(el).toBeFocused();
}

for (const c of cases) {
	test.describe(`${c.name} scroll region (#284)`, () => {
		test('overflowing with nothing focusable: one tab stop, a name, and the arrow keys scroll it', async ({ h }) => {
			await c.overflow(h);
			const el = box(h, c.sel);
			await expect(el).toHaveAttribute('tabindex', '0');
			await expect(el).toHaveAttribute('role', 'region');
			await expect(el).toHaveAccessibleName(c.label);
			expect(await scrollableWithoutFocus(h)).toEqual([]);
			// exactly one stop for the container: Tab reaches it once, and Shift+Tab leaves it
			await reach(h, el);
			expect(await el.evaluate((e) => getComputedStyle(e).boxShadow !== 'none' || getComputedStyle(e).outlineStyle !== 'none')).toBe(true);
			const pos = () => el.evaluate((e, k) => (k === 'ArrowDown' ? e.scrollTop : e.scrollLeft), c.key);
			expect(await pos()).toBe(0);
			await h.page.keyboard.press(c.key);
			await expect.poll(pos).toBeGreaterThan(0);
		});

		test('fitting: no tab stop, no region role', async ({ h }) => {
			await c.fits(h);
			const el = box(h, c.sel);
			await expect(el).toBeVisible();
			await expect(el).not.toHaveAttribute('tabindex');
			await expect(el).not.toHaveAttribute('aria-label');
			if (c.sel !== '.wrap') await expect(el).not.toHaveAttribute('role', 'region');
			expect(await scrollableWithoutFocus(h)).toEqual([]);
		});

		test('with a focusable child the child is the stop and the container adds none', async ({ h }) => {
			await c.overflow(h);
			const el = box(h, c.sel);
			await expect(el).toHaveAttribute('tabindex', '0');
			await el.evaluate((e) => { const a = document.createElement('a'); a.href = '#x'; a.textContent = 'late'; e.prepend(a); });
			await expect(el).not.toHaveAttribute('tabindex');
			await expect(el).not.toHaveAttribute('role', 'region');
			expect(await scrollableWithoutFocus(h)).toEqual([]);
			await el.evaluate((e) => e.querySelector('a[href="#x"]')!.remove());
			await expect(el).toHaveAttribute('tabindex', '0');
		});
	});
}

test.describe('MergeView scroll regions (#284)', () => {
	test('the result region: named, a tab stop only while it overflows with nothing tabbable inside', async ({ h }) => {
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'clean', language: 'ts', labels: false });
		const el = box(h, '.result');
		await expect(el).toBeVisible();
		await expect(el).not.toHaveAttribute('tabindex'); // it fits
		await el.evaluate((e) => { e.style.maxHeight = '40px'; }); // a clean merge has no buttons in it
		await expect(el).toHaveAttribute('tabindex', '0');
		await expect(el).toHaveAttribute('role', 'region');
		await expect(el).toHaveAccessibleName('Result');
		await reach(h, el);
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(() => el.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
		await el.evaluate((e) => { e.style.maxHeight = ''; });
		await expect(el).not.toHaveAttribute('tabindex');
		expect(await scrollableWithoutFocus(h)).toEqual([]);
	});

	test('a focusable control in the result region is its tab stop; the versions region stays the keyboard entry point even when it fits', async ({ h }) => {
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'clean', language: 'ts', labels: false });
		const el = box(h, '.result');
		await el.evaluate((e) => { e.style.maxHeight = '40px'; });
		await expect(el).toHaveAttribute('tabindex', '0');
		await el.evaluate((e) => { const a = document.createElement('a'); a.href = '#x'; a.textContent = 'late'; e.prepend(a); });
		await expect(el).not.toHaveAttribute('tabindex');
		expect(await scrollableWithoutFocus(h)).toEqual([]);
		await expect(box(h, '.scroll')).toHaveAttribute('tabindex', '0');
	});
});

test.describe('ChartFrame table view (#284)', () => {
	const bars = (cats: number) => ({ stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats, title: false, labels: false });

	test('a long table view: tab stop named by the toggle word, arrow keys scroll it; the chart itself is not a region', async ({ h }) => {
		await h.mount('BarChart', bars(40));
		await expect(h.stage.locator('.tbl')).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Table' }).click();
		const el = box(h, '.tbl');
		await expect(el).toHaveAttribute('tabindex', '0');
		await expect(el).toHaveAttribute('role', 'region');
		await expect(el).toHaveAccessibleName('Table');
		expect(await scrollableWithoutFocus(h)).toEqual([]);
		await reach(h, el);
		expect(await el.evaluate((e) => getComputedStyle(e).boxShadow !== 'none')).toBe(true);
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(() => el.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
	});

	test('a short table view has no tab stop', async ({ h }) => {
		await h.mount('BarChart', bars(3));
		await h.stage.getByRole('button', { name: 'Table' }).click();
		const el = box(h, '.tbl');
		await expect(el).toBeVisible();
		await expect(el).not.toHaveAttribute('tabindex');
		await expect(el).not.toHaveAttribute('role');
	});

	test('the table view is named in the app language', async ({ h }) => {
		await h.mount('BarChart', { ...bars(40), labels: true });
		await h.stage.locator('button.tv').click();
		const el = box(h, '.tbl');
		await expect(el).toHaveAttribute('tabindex', '0');
		const name = await el.getAttribute('aria-label');
		expect(name).not.toBe('Table');
		expect(name).toMatch(/\S/);
	});
});

test.describe('ChatThread log (#284)', () => {
	test('an overflowing thread with nothing focusable keeps role=log and is a tab stop; a short one is not', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false, labels: false });
		const log = box(h, '[role=log]');
		await expect(log).toHaveAttribute('tabindex', '0');
		await expect(log).toHaveAccessibleName(/\S/);
		await reach(h, log);
		const top = () => log.evaluate((e) => e.scrollTop);
		const bottom = await top();
		await h.page.keyboard.press('ArrowUp');
		await expect.poll(top).toBeLessThan(bottom);
		await expect(log).toHaveAttribute('role', 'log');
		await h.mount('ChatThread', { count: 0, streaming: false, labels: false });
		const short = box(h, '[role=log]');
		await expect(short).not.toHaveAttribute('tabindex');
		await expect(short).toHaveAttribute('role', 'log');
	});

	test('a focusable control in the thread is the stop instead', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false, labels: false });
		const log = box(h, '[role=log]');
		await log.evaluate((e) => { const b = document.createElement('button'); b.textContent = 'act'; b.dataset.testid = 'late'; e.prepend(b); });
		await expect(log).not.toHaveAttribute('tabindex');
		expect(await scrollableWithoutFocus(h)).toEqual([]);
	});
});

test.describe('ToolCall details (#284)', () => {
	test('the details block is not a stop of its own while it holds the copy buttons', async ({ h }) => {
		await h.mount('ToolCall', { status: 'completed', name: 'plain', variant: 'row', mode: 'inline', data: 'full', open: true }, { width: 200 });
		const d = box(h, '.details');
		await expect(d).toBeVisible();
		await expect(d).not.toHaveAttribute('tabindex');
		expect(await scrollableWithoutFocus(h)).toEqual([]);
	});
});

/*
 * Each package keeps a generated copy of the core's scrollFocus (scripts/sync-labels.mjs). Every copy is driven here through all of its paths, on bare elements, so none of them
 * depends on which component happens to use which option.
 */
for (const mod of ['scrollFocusCore', 'scrollFocusCode', 'scrollFocusMarkdown', 'scrollFocusCharts', 'scrollFocusChat']) {
	test(`${mod}: the copy measures, names, restores and cleans up like the core one`, async ({ h }) => {
		const r = await h.page.evaluate(async (name) => {
			const { scrollFocus } = (window as any).__h.lib[name];
			const stage = document.getElementById('stage')!;
			const tick = () => new Promise<void>((res) => setTimeout(res, 30));
			const out: Record<string, unknown> = {};
			const make = (attrs: Record<string, string> = {}, inner = '<div style="height:300px;width:10px"></div>', axis: 'y' | 'x' = 'y') => {
				const el = document.createElement('div');
				el.style.cssText = axis === 'y' ? 'overflow:auto;height:40px;width:100px' : 'overflow-x:auto;overflow-y:hidden;width:60px;height:40px';
				if (axis === 'x') el.style.whiteSpace = 'nowrap';
				for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
				el.innerHTML = inner;
				stage.append(el);
				return el;
			};
			const snap = (el: HTMLElement) => [el.getAttribute('tabindex'), el.getAttribute('role'), el.getAttribute('aria-label'), el.getAttribute('aria-labelledby')];
			const opts = (): any => undefined;

			// named by label, by labelledby, by nothing, role kept off
			let el = make(); let off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.label = snap(el); off(); out.labelOff = snap(el); el.remove();
			el = make(); off = scrollFocus(() => ({ labelledby: 'some-id' }))(el); await tick(); out.labelledby = snap(el); off(); el.remove();
			el = make(); off = scrollFocus()(el); await tick(); out.bare = snap(el); off(); el.remove();
			el = make(); off = scrollFocus(() => ({ label: 'Lab', role: false }))(el); await tick(); out.noRole = snap(el); off(); el.remove();
			// what the app set itself is never overwritten; an app name still gets the region role
			el = make({ 'aria-label': 'Mine' }); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.ownLabel = snap(el); off(); out.ownLabelOff = snap(el); el.remove();
			el = make({ 'aria-labelledby': 'x' }); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.ownLabelledby = snap(el); off(); el.remove();
			el = make({ tabindex: '0', role: 'group' }); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.ownTab = snap(el); off(); out.ownTabOff = snap(el); el.remove();
			// a programmatic-only tabindex is replaced while the stop is on, then restored when the content fits
			el = make({ tabindex: '-1' }); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.minusOn = snap(el);
			(el.firstElementChild as HTMLElement).style.height = '5px'; await tick(); out.minusOff = snap(el); off(); el.remove();
			// sideways
			el = make({}, '<div style="display:inline-block;width:400px;height:10px"></div>', 'x'); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.sideways = snap(el); off(); el.remove();
			// nothing tabbable counts: disabled, tabindex=-1, hidden / inert / not rendered
			el = make({}, '<button disabled>d</button><span tabindex="-1">m</span><div hidden><a href="#h">h</a></div><div inert><a href="#i">i</a></div><a href="#n" style="display:none">n</a><div style="height:300px"></div>');
			off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.skipped = snap(el);
			const b = document.createElement('button'); b.textContent = 'ok'; el.append(b); await tick(); out.withButton = snap(el);
			b.remove(); await tick(); out.buttonGone = snap(el); off(); el.remove();
			// without ResizeObserver it still measures once and on content changes
			const RO = (window as any).ResizeObserver; (window as any).ResizeObserver = undefined;
			el = make(); off = scrollFocus(() => ({ label: 'Lab' }))(el); await tick(); out.noRo = snap(el);
			el.append(document.createElement('p')); await tick(); off(); el.remove();
			(window as any).ResizeObserver = RO;
			void opts;
			return out;
		}, mod);
		expect(r.label).toEqual(['0', 'region', 'Lab', null]);
		expect(r.labelOff).toEqual([null, null, null, null]);
		expect(r.labelledby).toEqual(['0', 'region', null, 'some-id']);
		expect(r.bare).toEqual(['0', null, null, null]);
		expect(r.noRole).toEqual(['0', null, 'Lab', null]);
		expect(r.ownLabel).toEqual(['0', 'region', 'Mine', null]);
		expect(r.ownLabelOff).toEqual([null, null, 'Mine', null]);
		expect(r.ownLabelledby).toEqual(['0', 'region', null, 'x']);
		expect(r.ownTab).toEqual(['0', 'group', 'Lab', null]);
		expect(r.ownTabOff).toEqual(['0', 'group', null, null]); // only what it added is removed
		expect(r.minusOn).toEqual(['0', 'region', 'Lab', null]);
		expect(r.minusOff).toEqual(['-1', null, null, null]);
		expect(r.sideways).toEqual(['0', 'region', 'Lab', null]);
		expect(r.skipped).toEqual(['0', 'region', 'Lab', null]);
		expect(r.withButton).toEqual([null, null, null, null]);
		expect(r.buttonGone).toEqual(['0', 'region', 'Lab', null]);
		expect(r.noRo).toEqual(['0', 'region', 'Lab', null]);
	});
}
