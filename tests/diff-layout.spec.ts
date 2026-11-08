import { test, expect, type Harness } from './fixtures';

type Props = Record<string, unknown>;
const mount = async (h: Harness, combo: Props = {}, props?: Props, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'none', toolbar: true, ...combo }, { ...opts, props });
	await expect(h.stage.locator('.dv')).toBeVisible();
};
const files = async (h: Harness, combo: Props = {}, props?: Props, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true, ...combo }, { ...opts, props });
	await expect(h.stage.locator('.df')).toBeVisible();
};

const lines = (n: number, change: Record<number, string> = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? `l${i + 1}`).join('\n') + '\n';
const SENTENCE = 'The quick brown fox jumps over the lazy dog.';

// the sample of the harness: 40 lines, line 5 changed, line 30 changed and one inserted
const full = (n: number) => `const v${n} = ${n};`;
const OLD = Array.from({ length: 40 }, (_, i) => full(i + 1)).join('\n') + '\n';
const NEW = OLD.replace('const v5 = 5;', 'const v5 = 500;').replace('const v30 = 30;', 'const total = v1 + v2;\nconst v30 = 31;');
const PATCH = [
	'diff --git a/src/a.ts b/src/a.ts', '--- a/src/a.ts', '+++ b/src/a.ts',
	'@@ -3,5 +3,5 @@', ' const v3 = 3;', ' const v4 = 4;', '-const v5 = 5;', '+const v5 = 500;', ' const v6 = 6;', ' const v7 = 7;',
	'@@ -30 +30,2 @@', '-const v30 = 30;', '+const total = v1 + v2;', '+const v30 = 31;', ''
].join('\n');

/** The widths of the six cells of the first split row, and the pixel size of 1ch in them. */
const cells = (h: Harness) =>
	h.page.evaluate(() => {
		const row = document.querySelector('#stage tr.row.split')!;
		const tds = [...row.children] as HTMLElement[];
		const probe = document.createElement('i');
		probe.style.cssText = 'display:inline-block;width:1ch;height:1px';
		tds[2].appendChild(probe);
		const ch = probe.getBoundingClientRect().width;
		probe.remove();
		return { ch, w: tds.map((t) => t.getBoundingClientRect().width), table: row.closest('table')!.getBoundingClientRect().width, n: tds.length };
	});

test.describe('DiffView: gutters sized from the line numbers', () => {
	test.beforeEach(async ({ h }) => { await h.page.setViewportSize({ width: 1500, height: 900 }); });

	for (const [name, count, at, figures] of [['3-digit', 120, 60, 3], ['5-digit', 12000, 11000, 5]] as const) {
		test(`split at 1440px, ${name} file: narrow gutters, code column over 40% of the half, a short sentence on one line`, async ({ h }) => {
			await mount(h, { layout: 'split' }, { old: lines(count, { [at]: SENTENCE }), new: lines(count, { [at]: SENTENCE.replace('.', '!') }) }, { width: 1440 });
			const m = await cells(h);
			expect(m.n).toBe(6);
			const [no, sym, code, no2, sym2, code2] = m.w.map((w) => w / m.ch);
			expect(no).toBeCloseTo(figures + 1, 0);
			expect(no2).toBeCloseTo(figures + 1, 0);
			expect(no).toBeLessThan(7);
			expect(sym).toBeCloseTo(2, 0);
			expect(sym2).toBeCloseTo(2, 0);
			// the code columns share the rest, each far more than 40% of its half
			expect(m.w[2] / (m.table / 2)).toBeGreaterThan(0.4);
			expect(m.w[5] / (m.table / 2)).toBeGreaterThan(0.4);
			expect(Math.abs(m.w[2] - m.w[5])).toBeLessThan(2);
			expect(code + code2 + no + no2 + sym + sym2).toBeCloseTo(m.table / m.ch, 0);
			// the changed pair holds the sentence on one line: as tall as any other row
			const changed = h.stage.locator('tr.row.split', { hasText: 'quick brown fox' }).first();
			await expect(changed).toContainText(SENTENCE.slice(0, -1));
			const heights = await h.stage.locator('tr.row.split').evaluateAll((trs) => trs.map((t) => t.getBoundingClientRect().height));
			expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
		});
	}

	test('the first row of a virtual split diff is a spacer, and the gutters are still sized by the columns', async ({ h }) => {
		await mount(h, { layout: 'split', virtualize: true }, { old: lines(300, { 150: SENTENCE }), new: lines(300, { 150: SENTENCE + ' ' }), collapse: false }, { width: 1440 });
		const m = await cells(h);
		expect(m.w[0] / m.ch).toBeCloseTo(4, 0);
		expect(m.w[2] / (m.table / 2)).toBeGreaterThan(0.4);
	});

	test('unified uses the same width for both number columns', async ({ h }) => {
		await mount(h, {}, { old: lines(12000, { 11000: 'x' }), new: lines(12000, { 11000: 'y' }) }, { width: 1440 });
		const w = await h.page.evaluate(() => {
			const tds = [...document.querySelectorAll('#stage tr.row')[0].children] as HTMLElement[];
			const probe = document.createElement('i');
			probe.style.cssText = 'display:inline-block;width:1ch;height:1px';
			tds[3].appendChild(probe);
			const ch = probe.getBoundingClientRect().width;
			probe.remove();
			return [tds[0], tds[1], tds[2]].map((t) => t.getBoundingClientRect().width / ch);
		});
		expect(w[0]).toBeCloseTo(6, 0);
		expect(w[1]).toBeCloseTo(6, 0);
		expect(w[2]).toBeCloseTo(2, 0);
	});
});

test.describe('DiffView: wrap', () => {
	const LONG = 'const long = "' + 'word '.repeat(80) + '";';
	const input = { old: lines(30, { 15: LONG }), new: lines(30, { 15: LONG + ' // changed' }) };

	test('by default long lines wrap and nothing scrolls sideways', async ({ h }) => {
		await mount(h, { layout: 'split' }, input);
		const o = await h.stage.locator('.scroll').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
		expect(o.sw).toBeLessThanOrEqual(o.cw + 1);
		const heights = await h.stage.locator('tr.row.split').evaluateAll((trs) => trs.map((t) => t.getBoundingClientRect().height));
		expect(Math.max(...heights)).toBeGreaterThan(Math.min(...heights) * 2);
	});

	for (const layout of ['split', 'unified']) {
		test(`wrap=false keeps every ${layout} row on one line and scrolls the diff sideways`, async ({ h }) => {
			await mount(h, { layout }, { ...input, wrap: false });
			const o = await h.stage.locator('.scroll').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
			expect(o.sw).toBeGreaterThan(o.cw * 1.5);
			const heights = await h.stage.locator('tr.row').evaluateAll((trs) => trs.map((t) => t.getBoundingClientRect().height));
			expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
			// the end of the long line is reachable by scrolling
			await h.stage.locator('.scroll').evaluate((e) => (e.scrollLeft = e.scrollWidth));
			await expect(h.stage.locator('tr.row.add .code, td.code.add').first()).toBeVisible();
		});
	}
});

test.describe('DiffView: attributes', () => {
	test('rest attributes, class and style go on the root; its own role and name stay', async ({ h }) => {
		await mount(h, {}, { 'data-testid': 'my-diff', class: 'mine', style: 'margin-top: 7px', id: 'dv-1', label: 'Mine', path: 'a.ts', role: 'region', tabindex: 3 });
		const root = h.stage.getByTestId('my-diff');
		await expect(root).toHaveClass(/dv/);
		await expect(root).toHaveClass(/mine/);
		await expect(root).toHaveAttribute('id', 'dv-1');
		await expect(root).toHaveAttribute('style', /margin-top: 7px/);
		await expect(root).toHaveAttribute('role', 'group');
		await expect(root).toHaveAttribute('aria-label', 'Mine: a.ts');
		expect(await root.evaluate((e) => getComputedStyle(e).marginTop)).toBe('7px');
	});
});

test.describe('DiffFiles: tree, extras and attributes', () => {
	const section = (h: Harness, path: string) => h.stage.locator(`section.file[data-path="${path}"]`);

	test('the tree shows only a status letter; the full status is in the tooltip and the accessible name', async ({ h }) => {
		await files(h);
		const tree = h.stage.getByRole('tree', { name: 'Changed files' });
		const item = tree.getByRole('treeitem', { name: 'a.ts modified' });
		await expect(item).toBeVisible();
		await expect(item.locator('.st')).toHaveText(/^M\s*modified$/);
		await expect(item.locator('.st [aria-hidden="true"]')).toHaveText('M');
		await expect(tree.locator('.desc')).toHaveCount(0);
		for (const [name, letter] of [['b.ts added', 'A'], ['README.md deleted', 'D'], ['c.ts renamed', 'R']]) {
			await expect(tree.getByRole('treeitem', { name }).locator('.st [aria-hidden="true"]')).toHaveText(letter);
		}
		// folders have no status
		await expect(tree.getByRole('treeitem', { name: /^src$/ }).locator('.st')).toHaveCount(0);
		await item.locator('.st').hover();
		await expect(h.page.getByRole('tooltip')).toHaveText('modified, 3 added, 2 removed');
		expect(await h.audit()).toEqual([]);
	});

	test('every file section has data-testid="diff-file-<path>" by default; fileAttrs adds more', async ({ h }) => {
		await files(h);
		for (const p of ['src/a.ts', 'src/lib/b.ts', 'README.md', 'src/c.ts']) await expect(h.stage.getByTestId(`diff-file-${p}`)).toHaveAttribute('data-path', p);
		await expect(h.stage.locator('[data-review]')).toHaveCount(0);
		await files(h, { attrs: true });
		await expect(h.stage.getByTestId('diff-file-src/a.ts')).toHaveAttribute('data-review', 'src/a.ts');
		await expect(h.stage.locator('[data-review]')).toHaveCount(4);
	});

	test('rest attributes and class go on the root', async ({ h }) => {
		await files(h, {}, { 'data-testid': 'my-files', class: 'mine', id: 'df-1', role: 'region' });
		const root = h.stage.getByTestId('my-files');
		await expect(root).toHaveClass(/df/);
		await expect(root).toHaveClass(/mine/);
		await expect(root).toHaveAttribute('id', 'df-1');
		await expect(root).toHaveAttribute('role', 'group');
	});

	test('fileExtra renders in each open file, above the diff by default and below with fileExtraPosition', async ({ h }) => {
		await files(h);
		await expect(h.stage.locator('[data-testid^="extra-"]')).toHaveCount(0);
		for (const pos of ['above', 'below'] as const) {
			await files(h, { extra: pos });
			await expect(section(h, 'src/a.ts').getByTestId('extra-src/a.ts')).toHaveText('Extra 0: modified');
			await expect(section(h, 'src/c.ts').getByTestId('extra-src/c.ts')).toHaveText('Extra 3: renamed');
			const extra = await section(h, 'src/a.ts').getByTestId('extra-src/a.ts').boundingBox();
			const diff = await section(h, 'src/a.ts').locator('.dv').boundingBox();
			if (pos === 'above') expect(extra!.y + extra!.height).toBeLessThanOrEqual(diff!.y + 1);
			else expect(extra!.y).toBeGreaterThanOrEqual(diff!.y + diff!.height - 1);
		}
		// a collapsed file shows neither the diff nor the extra
		await section(h, 'src/a.ts').getByRole('button', { name: 'Collapse src/a.ts' }).click();
		await expect(h.stage.getByTestId('extra-src/a.ts')).toHaveCount(0);
		await expect(h.stage.getByTestId('extra-src/c.ts')).toBeVisible();
	});
});

test.describe('load: full text for patches', () => {
	const stub = (body: string) => ({ load: `(ev) => { let n = 0; const TEXT = ${JSON.stringify(NEW)}; return async (path, side) => { ev('load', path, side); n++; ${body} return TEXT; }; }` });
	const lineNos = (h: Harness) => h.stage.locator('tr.row.ctx, tr.row.add, tr.row.del').evaluateAll((trs) => trs.map((t) => (t.querySelectorAll('.ln')[1]?.textContent ?? '') + ':' + (t.querySelector('.code')?.textContent ?? '')));

	test('without load a patch gap cannot be expanded', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, old: undefined, new: undefined });
		await expect(h.stage.locator('tr.fold button')).toHaveCount(0);
	});

	test('Expand fetches the new text once, fills the gaps with the real lines and re-folds around the hunks', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: stub('') });
		const folds = h.stage.locator('tr.fold');
		await expect(folds).toHaveCount(2);
		await expect(folds.nth(0).getByRole('button')).toHaveText('Expand 2 lines');
		await folds.nth(1).getByRole('button', { name: 'Expand 22 lines' }).click();
		// the gap between the hunks is now real lines 8 to 29
		await expect(h.stage.locator('tr.row.ctx .code', { hasText: /^const v29 = 29;$/ })).toBeVisible();
		const all = await lineNos(h);
		for (let n = 8; n <= 29; n++) expect(all).toContain(`${n}:${full(n)}`);
		expect((await h.events('load')).map((e) => e.args)).toEqual([['src/a.ts', 'new']]);
		// the leading gap was filled too (it is short, so shown), and the lines after the last hunk are now a fold that expands
		expect(all.slice(0, 2)).toEqual([`1:${full(1)}`, `2:${full(2)}`]);
		const rest = h.stage.locator('tr.fold');
		await expect(rest).toHaveCount(1);
		await expect(rest.getByRole('button', { name: 'Expand 7 lines' })).toBeVisible();
		await rest.getByRole('button', { name: 'Expand 7 lines' }).click();
		const after = await lineNos(h);
		expect(after.length).toBe(43); // the 41 lines of the new file and the 2 removed ones
		// the lines of the new side are exactly the lines of the full new file
		const newSide = await h.stage.locator('tr.row:not(.del) .code').allTextContents();
		expect(newSide).toEqual(NEW.trimEnd().split('\n'));
		expect((await h.events('load')).length).toBe(1);
		expect(await h.audit()).toEqual([]);
	});

	test('the first gap fills and opens too; hunk headers still sit above their own hunk', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: stub('') });
		await h.stage.locator('tr.fold').nth(0).getByRole('button', { name: 'Expand 2 lines' }).click();
		await expect(h.stage.locator('tr.row.ctx .code', { hasText: /^const v1 = 1;$/ })).toBeVisible();
		await expect(h.stage.locator('tr.hunk')).toHaveCount(2);
		const order = await h.stage.locator('tr.hunk, tr.row.del').evaluateAll((trs) => trs.map((t) => t.className.split(' ')[0] + ':' + (t.querySelector('.code')?.textContent ?? t.querySelector('.hh')?.textContent)));
		expect(order).toEqual(['hunk:@@ -3,5 +3,5 @@', 'row:const v5 = 5;', 'hunk:@@ -30 +30,2 @@', 'row:const v30 = 30;']);
	});

	test('the button shows a loading state while the text is fetched', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: stub('await new Promise((r) => setTimeout(r, 500));') });
		const btn = h.stage.locator('tr.fold').nth(1).getByRole('button', { name: 'Expand 22 lines' });
		await btn.click();
		await expect(btn).toHaveAttribute('aria-busy', 'true');
		await expect(btn).toBeDisabled();
		await expect(h.stage.locator('tr.fold')).toHaveCount(1, { timeout: 5000 });
		await expect(btn).toHaveCount(0);
	});

	test('a rejected load shows the error and a Retry button; retrying fetches again and then expands', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: stub("if (n === 1) throw new Error('network down');") });
		const fold = h.stage.locator('tr.fold').nth(1);
		await fold.getByRole('button', { name: 'Expand 22 lines' }).click();
		await expect(fold.getByRole('alert')).toHaveText('Could not load the file: network down');
		await expect(h.stage.locator('tr.fold')).toHaveCount(2); // nothing expanded
		const retry = fold.getByRole('button', { name: 'Retry' });
		await expect(retry).toBeEnabled();
		// the other gap has no error of its own
		await expect(h.stage.locator('tr.fold').nth(0).getByRole('button')).toHaveText('Expand 2 lines');
		await expect(h.stage.locator('tr.fold').nth(0).getByRole('alert')).toHaveCount(0);
		await retry.click();
		await expect(h.stage.locator('tr.row.ctx .code', { hasText: /^const v15 = 15;$/ })).toBeVisible();
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		expect((await h.events('load')).length).toBe(2);
	});

	test('a rejection that is not an Error is shown as text', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: { load: '(ev) => () => Promise.reject("quota exceeded")' } });
		await h.stage.locator('tr.fold').nth(1).getByRole('button', { name: 'Expand 22 lines' }).click();
		await expect(h.stage.getByRole('alert')).toHaveText('Could not load the file: quota exceeded');
	});

	test('a text shorter than the patch does not invent lines', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: PATCH, path: 'src/a.ts', old: undefined, new: undefined }, { fns: { load: '(ev) => async () => "a\\r\\nb\\n"' } });
		await h.stage.locator('tr.fold').nth(0).getByRole('button', { name: 'Expand 2 lines' }).click();
		await expect(h.stage.locator('tr.row.ctx .code', { hasText: /^a$/ })).toBeVisible();
		await expect(h.stage.locator('tr.row.ctx .code', { hasText: /^b$/ })).toBeVisible();
	});

	test('DiffFiles passes load to patch files only, and caches per path across collapsing and reopening', async ({ h }) => {
		await files(h, { source: 'patch', tree: false }, undefined, { fns: stub('') });
		const sec = h.stage.locator('section.file[data-path="src/a.ts"]');
		await sec.locator('tr.fold').nth(1).getByRole('button', { name: 'Expand 22 lines' }).click();
		await expect(sec.locator('tr.row.ctx .code', { hasText: /^const v15 = 15;$/ })).toBeVisible();
		await sec.getByRole('button', { name: 'Collapse src/a.ts' }).click();
		await sec.getByRole('button', { name: 'Expand src/a.ts' }).click();
		// a fresh view of the same patch: the gaps are back, and expanding again reuses the fetched text
		await expect(sec.locator('tr.fold')).toHaveCount(2);
		await sec.locator('tr.fold').nth(1).getByRole('button', { name: 'Expand 22 lines' }).click();
		await expect(sec.locator('tr.row.ctx .code', { hasText: /^const v15 = 15;$/ })).toBeVisible();
		expect((await h.events('load')).map((e) => e.args)).toEqual([['src/a.ts', 'new']]);
		// the rejected fetch of one file is retried, not cached
		await files(h, { source: 'patch', tree: false }, undefined, { fns: stub("if (n === 1) throw new Error('flaky');") });
		const again = h.stage.locator('section.file[data-path="src/a.ts"]');
		await again.locator('tr.fold').nth(1).getByRole('button', { name: 'Expand 22 lines' }).click();
		await again.getByRole('button', { name: 'Retry' }).click();
		await expect(again.locator('tr.row.ctx .code', { hasText: /^const v15 = 15;$/ })).toBeVisible();
		expect((await h.events('load')).length).toBe(2);
	});

	test('files with old and new text never call load', async ({ h }) => {
		await files(h, {}, undefined, { fns: stub('') });
		await h.stage.locator('section.file[data-path="src/a.ts"] tr.fold').first().getByRole('button', { name: /^Expand/ }).click();
		expect(await h.events('load')).toEqual([]);
	});
});
