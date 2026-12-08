import { test, expect, type Harness } from './fixtures';

/** Syntax colours can come from Monaco once a test in this worker has loaded it: the first tokenization there is as slow as a Monaco load on a busy runner. */
const SYNTAX_MS = 15_000;

type Props = Record<string, unknown>;
const mount = async (h: Harness, combo: Props = {}, props?: Props, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'none', toolbar: true, ...combo }, { ...opts, props });
	await expect(h.stage.locator('.dv')).toBeVisible();
};
const files = async (h: Harness, combo: Props = {}, props?: Props) => {
	await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true, ...combo }, { props });
	await expect(h.stage.locator('.df')).toBeVisible();
};

const lines = (n: number, change: Record<number, string> = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? `l${i + 1}`).join('\n') + '\n';
const rows = (h: Harness) => h.stage.locator('tr.row');
const active = (h: Harness) => h.stage.locator('tr.row[data-active="true"] .code');
const live = (h: Harness) => h.stage.getByRole('status').filter({ hasText: /Change/ });
const press = (h: Harness, key: string) => h.page.keyboard.press(key);
/**
 * These tests read the built-in highlighter's colours. The page is shared by a worker's tests, and some (code-lite) register Monaco and leave it
 * registered, so a later test would tokenize through a slow Monaco load (late on CI): clear the loader to make the highlighting deterministic.
 */
const builtinHighlighter = (h: Harness) => h.page.evaluate(() => (window as any).__h.lib.codeMonaco.setMonacoLoader(undefined));
const focusDiff = (h: Harness) => h.stage.locator('.dv').first().focus();

test.describe('DiffView: unified', () => {
	test('summary, symbols and numbers: added and removed lines carry +/− text, not only colour', async ({ h }) => {
		await mount(h);
		await expect(h.stage.getByTestId('summary')).toHaveText(/2 changes\s*\+3\s*[−-]2/);
		await expect(h.stage.locator('tr.row.add')).toHaveCount(3);
		await expect(h.stage.locator('tr.row.del')).toHaveCount(2);
		const add = h.stage.locator('tr.row.add').first();
		await expect(add.locator('.sym')).toContainText('+');
		await expect(add.locator('.sym .vh')).toHaveText('added:');
		const del = h.stage.locator('tr.row.del').first();
		await expect(del.locator('.sym')).toContainText('−');
		await expect(del.locator('.sym .vh')).toHaveText('removed:');
		// numbers: a removal has only an old number, an addition only a new one
		expect(await del.locator('.no').allInnerTexts()).toEqual(['5', '']);
		expect(await add.locator('.no').allInnerTexts()).toEqual(['', '5']);
		await expect(h.stage.locator('tr.row.ctx').first().locator('.sym')).toHaveText('');
		expect(await h.audit()).toEqual([]);
	});

	test('one change reads "1 change"', async ({ h }) => {
		await mount(h, {}, { old: 'a\nb\n', new: 'a\nB\n' });
		await expect(h.stage.getByTestId('summary')).toHaveText(/^1 change\s*\+1\s*[−-]1$/);
	});

	test('the group and the table have names; the table lists every shown line', async ({ h }) => {
		await mount(h, {}, { path: 'src/a.ts', highlight: false, label: 'Review' });
		await expect(h.stage.getByRole('group', { name: 'Review: src/a.ts' })).toBeVisible();
		await expect(h.stage.getByRole('table', { name: 'Changes in src/a.ts' })).toBeVisible();
		await mount(h, {}, { path: undefined, highlight: false });
		await expect(h.stage.getByRole('group', { name: 'Diff' })).toBeVisible();
		await expect(h.stage.getByRole('table', { name: 'Changes' })).toBeVisible();
	});

	test('unchanged runs fold; Expand reveals them; collapse=false shows everything', async ({ h }) => {
		await mount(h);
		const folds = h.stage.locator('tr.fold');
		await expect(folds).toHaveCount(2);
		await expect(folds.nth(0)).toContainText('Expand 18 lines');
		await expect(folds.nth(1)).toContainText('Expand 7 lines');
		const before = await rows(h).count();
		await folds.nth(0).getByRole('button', { name: 'Expand 18 lines' }).click();
		await expect(folds).toHaveCount(1);
		expect(await rows(h).count()).toBe(before + 18);
		await mount(h, { collapse: false });
		await expect(h.stage.locator('tr.fold')).toHaveCount(0);
		await expect(rows(h)).toHaveCount(43);
	});

	test('a long fold offers 20 more lines from either edge, then the rest', async ({ h }) => {
		const oldT = lines(30), newT = lines(30, { 2: 'two', 26: 'twenty six' });
		await mount(h, {}, { old: oldT, new: newT, context: 1 });
		const fold = h.stage.locator('tr.fold').nth(0);
		await expect(fold).toContainText('Expand 21 lines');
		await fold.getByRole('button', { name: 'Show 20 more lines from above' }).click();
		await expect(h.stage.locator('tr.fold').nth(0)).toContainText('Expand 1 line');
		await expect(h.stage.locator('tr.fold').nth(0).getByRole('button', { name: /more lines/ })).toHaveCount(0); // under the 20-line threshold: only "Expand"
		await h.stage.locator('tr.fold').nth(0).getByRole('button', { name: 'Expand 1 line' }).click();
		await expect(h.stage.locator('tr.fold')).toHaveCount(1);
		// from below
		await mount(h, {}, { old: oldT, new: newT, context: 1 });
		await h.stage.locator('tr.fold').nth(0).getByRole('button', { name: 'Show 20 more lines from below' }).click();
		await expect(h.stage.locator('tr.fold').nth(0)).toContainText('Expand 1 line');
	});

	test('n and p move between changes and announce them; the ends report onedge', async ({ h }) => {
		await mount(h);
		await focusDiff(h);
		await press(h, 'n');
		await expect(live(h)).toHaveText('Change 1 of 2: 1 line removed, 1 line added');
		await expect(active(h)).toHaveText(['const v5 = 5;', 'const v5 = 500;']);
		await press(h, 'n');
		await expect(live(h)).toHaveText('Change 2 of 2: 1 line removed, 2 lines added');
		await expect(active(h)).toHaveCount(3);
		await press(h, 'n'); // past the last change
		expect(await h.events('edge')).toEqual([{ name: 'edge', args: ['next'] }]);
		await press(h, 'p');
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await press(h, 'p');
		expect((await h.events('edge')).map((e) => e.args[0])).toEqual(['next', 'prev']);
	});

	test('F7 and Shift+F7 work too; modified keys and typing in fields are ignored', async ({ h }) => {
		await mount(h);
		await focusDiff(h);
		await press(h, 'F7');
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await press(h, 'F7');
		await press(h, 'Shift+F7');
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await press(h, 'Control+n');
		await press(h, 'Alt+p');
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await h.stage.locator('.dv').evaluate((el) => { const i = document.createElement('input'); i.id = 'probe'; el.appendChild(i); });
		await h.stage.locator('#probe').focus();
		await press(h, 'n');
		await expect(live(h)).toHaveText(/Change 1 of 2/); // still change 1
		await h.stage.locator('#probe').evaluate((el) => el.remove());
	});

	test('the Previous and Next buttons navigate; with no changes they are disabled', async ({ h }) => {
		await mount(h);
		await h.stage.getByRole('button', { name: 'Next change' }).click();
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await h.stage.getByRole('button', { name: 'Previous change' }).click();
		expect((await h.events('edge')).map((e) => e.args[0])).toEqual(['prev']);
		await mount(h, {}, { old: 'same\n', new: 'same\n' });
		await expect(h.stage.getByRole('button', { name: 'Next change' })).toBeDisabled();
		await expect(h.stage.getByRole('button', { name: 'Previous change' })).toBeDisabled();
		await expect(h.stage.getByTestId('summary')).toHaveText('No changes');
		await expect(h.stage.getByRole('status').filter({ hasText: 'No differences.' })).toBeVisible();
	});

	test('navigation works without the toolbar, and the exported methods drive it', async ({ h }) => {
		await mount(h, { toolbar: false });
		await expect(h.stage.locator('.bar')).toHaveCount(0);
		await focusDiff(h);
		await press(h, 'n');
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', 'last'))).toBe(true);
		await expect(live(h)).toHaveText(/Change 2 of 2/);
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', 'first'))).toBe(true);
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', 99))).toBe(true);
		await expect(live(h)).toHaveText(/Change 2 of 2/);
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', -5))).toBe(true);
		await expect(live(h)).toHaveText(/Change 1 of 2/);
		await h.page.evaluate(() => { (window as any).__h.call('next'); (window as any).__h.call('prev'); (window as any).__h.call('focus'); });
		await mount(h, { toolbar: false }, { old: 'a\n', new: 'a\n' });
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', 'first'))).toBe(false);
	});

	test('a new diff starts with nothing expanded and no current change', async ({ h }) => {
		await mount(h, {}, { old: lines(40), new: lines(40, { 5: 'x' }) }, { bind: ['new'] });
		await focusDiff(h);
		await press(h, 'n');
		await expect(active(h)).toHaveCount(2);
		await h.stage.locator('tr.fold').first().getByRole('button').first().click();
		await h.page.evaluate((t) => (window as any).__h.set('new', t), lines(40, { 5: 'y' }));
		await expect(active(h)).toHaveCount(0);
		await expect(h.stage.locator('tr.fold').first()).toBeVisible();
	});
});

test.describe('DiffView: split', () => {
	test('old on the left, new on the right, with aligned fillers', async ({ h }) => {
		await mount(h, { layout: 'split' });
		const table = h.stage.locator('table.tbl');
		await expect(table).toHaveAttribute('data-layout', 'split');
		const r = rows(h);
		const first = r.filter({ has: h.page.locator('td.del') }).first();
		await expect(first.locator('td.code').nth(0)).toHaveText('const v5 = 5;');
		await expect(first.locator('td.code').nth(1)).toHaveText('const v5 = 500;');
		// one removal against two additions: the second right-hand row has a filler on the left
		const second = r.filter({ hasText: 'const v30 = 31;' });
		await expect(second.locator('td.filler')).toHaveCount(3);
		await expect(second.locator('td.code').nth(1)).toHaveText('const v30 = 31;');
		// every row has two panes of three cells
		for (const row of await r.all()) expect(await row.locator(':scope > td').count()).toBe(6);
		// both panes live in one scroll container, so they scroll together
		await expect(h.stage.locator('.scroll')).toHaveCount(1);
		expect(await h.audit()).toEqual([]);
	});

	test('the layout switch changes layout, reports it, and navigation highlights both sides', async ({ h }) => {
		await mount(h);
		await h.stage.getByRole('radio', { name: 'Split' }).click();
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'split');
		expect(await h.val('layout')).toBe('split');
		expect((await h.events('layout')).map((e) => e.args[0])).toEqual(['split']);
		await focusDiff(h);
		await press(h, 'n');
		await expect(h.stage.locator('tr.row[data-active="true"]')).toHaveCount(1);
		await press(h, 'n');
		await expect(h.stage.locator('tr.row[data-active="true"]')).toHaveCount(2);
		await h.stage.getByRole('radio', { name: 'Unified' }).click();
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'unified');
		expect((await h.events('layout')).map((e) => e.args[0])).toEqual(['split', 'unified']);
	});

	test('folds work in the split layout, and additions or removals alone pair with fillers', async ({ h }) => {
		await mount(h, { layout: 'split' });
		await h.stage.locator('tr.fold').first().getByRole('button', { name: /Expand/ }).click();
		await expect(h.stage.locator('tr.fold')).toHaveCount(1);
		await mount(h, { layout: 'split' }, { old: 'a\nb\n', new: 'a\nb\nc\n', collapse: false });
		await expect(h.stage.locator('tr.row').last().locator('td.filler')).toHaveCount(3);
		await mount(h, { layout: 'split' }, { old: 'a\nb\n', new: 'a\n', collapse: false });
		await expect(h.stage.locator('tr.row').last().locator('td.code').nth(0)).toHaveText('b');
		await expect(h.stage.locator('tr.row').last().locator('td.filler')).toHaveCount(3);
	});
});

test.describe('DiffView: layout persistence', () => {
	test('persist remembers the chosen layout', async ({ h }) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:t1'));
		await mount(h, {}, { persist: 't1' });
		await h.stage.getByRole('radio', { name: 'Split' }).click();
		expect(await h.page.evaluate(() => localStorage.getItem('truss-code:diff-layout:t1'))).toBe('split');
		await mount(h, {}, { persist: 't1' });
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'split');
		await h.page.evaluate(() => localStorage.setItem('truss-code:diff-layout:t1', 'bogus'));
		await mount(h, {}, { persist: 't1' });
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'unified'); // ignores junk
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:t1'));
	});

	test('blocked storage does not break the switch', async ({ h }) => {
		await h.page.evaluate(() => {
			(window as any).__gi = Storage.prototype.getItem; (window as any).__si = Storage.prototype.setItem;
			Storage.prototype.getItem = () => { throw new Error('blocked'); };
			Storage.prototype.setItem = () => { throw new Error('blocked'); };
		});
		try {
			await mount(h, {}, { persist: 't2' });
			await h.stage.getByRole('radio', { name: 'Split' }).click();
			await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'split');
		} finally {
			await h.page.evaluate(() => { Storage.prototype.getItem = (window as any).__gi; Storage.prototype.setItem = (window as any).__si; });
		}
	});
});

test.describe('DiffView: inputs', () => {
	test('a patch shows only its own lines; the gaps between hunks say how many lines are missing and cannot be expanded', async ({ h }) => {
		await mount(h, { source: 'patch' });
		const folds = h.stage.locator('tr.fold');
		await expect(folds).toHaveCount(2);
		await expect(folds.nth(0)).toHaveText('2 unchanged lines not in this patch');
		await expect(folds.nth(1)).toHaveText('22 unchanged lines not in this patch');
		await expect(h.stage.locator('tr.fold button')).toHaveCount(0);
		await expect(h.stage.locator('tr.row.add .chg').first()).toBeVisible(); // intra-line marks work on patch lines too
		await expect(h.stage.getByTestId('summary')).toHaveText(/2 changes\s*\+3\s*[−-]2/);
	});

	test('a one-line gap and an unknown gap read sensibly', async ({ h }) => {
		await mount(h, { source: 'patch' }, { patch: '--- a\n+++ b\n@@ -2 +2 @@\n-x\n+y\n', old: undefined, new: undefined });
		await expect(h.stage.locator('tr.fold')).toHaveText('1 unchanged line not in this patch');
		const file = { status: 'modified', oldPath: 'a', newPath: 'a', binary: false, additions: 1, deletions: 1, hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [{ type: 'del', oldNo: 1, text: 'x' }, { type: 'add', newNo: 1, text: 'y' }, { type: 'gap', text: '' }] }] };
		await mount(h, { source: 'patch' }, { file, patch: undefined, old: undefined, new: undefined });
		await expect(h.stage.locator('tr.fold')).toHaveText('Lines not in this patch');
		await expect(h.stage.locator('tr.row.add .code')).toHaveText('y');
	});

	test('a parsed file is used as it is, and the diff does not change it', async ({ h }) => {
		const file = { status: 'modified', oldPath: 'a.txt', newPath: 'a.txt', binary: false, additions: 1, deletions: 1, hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [{ type: 'del', oldNo: 1, text: 'alpha beta' }, { type: 'add', newNo: 1, text: 'alpha gamma' }] }] };
		await mount(h, {}, { file, old: undefined, new: undefined, granularity: 'word' });
		await expect(h.stage.getByRole('group', { name: 'Diff: a.txt' })).toBeVisible();
		await expect(h.stage.locator('tr.row.add .chg')).toHaveText('gamma');
		await mount(h, {}, { file, old: undefined, new: undefined, granularity: 'line' });
		await expect(h.stage.locator('.chg')).toHaveCount(0); // the earlier marks were on a copy
	});

	test('binary files and empty patches get placeholders', async ({ h }) => {
		await mount(h, {}, { patch: 'diff --git a/x.png b/x.png\nBinary files a/x.png and b/x.png differ\n', old: undefined, new: undefined });
		await expect(h.stage.getByText('Binary file not shown.')).toBeVisible();
		await expect(h.stage.getByTestId('summary')).toHaveText('Binary file');
		await mount(h, {}, { patch: '', old: undefined, new: undefined });
		await expect(h.stage.getByRole('status').filter({ hasText: 'No differences.' })).toBeVisible();
	});

	test('a very large diff waits behind "Show anyway"', async ({ h }) => {
		await mount(h, {}, { maxLines: 10 });
		await expect(h.stage.getByText(/This diff is large \(\d+ lines\)/)).toBeVisible();
		await expect(h.stage.getByTestId('summary')).toHaveText('Large diff');
		await expect(h.stage.locator('table.tbl')).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Show anyway' }).click();
		await expect(h.stage.locator('table.tbl')).toBeVisible();
	});

	test('ignoreWhitespace and ignoreCase hide those differences', async ({ h }) => {
		await mount(h, {}, { old: 'a  b\nHello\n', new: 'a b\nhello\n' });
		await expect(h.stage.locator('tr.row.add')).toHaveCount(2);
		await mount(h, {}, { old: 'a  b\nHello\n', new: 'a b\nhello\n', ignoreWhitespace: true });
		await expect(h.stage.locator('tr.row.add')).toHaveCount(1);
		await mount(h, {}, { old: 'a  b\nHello\n', new: 'a b\nhello\n', ignoreWhitespace: true, ignoreCase: true });
		await expect(h.stage.getByRole('status').filter({ hasText: 'No differences.' })).toBeVisible();
	});

	test('granularity: none, words or single characters', async ({ h }) => {
		await mount(h, { granularity: 'line' });
		await expect(h.stage.locator('.chg')).toHaveCount(0);
		await mount(h, { granularity: 'word' });
		await expect(h.stage.locator('tr.row.add .chg').first()).toHaveText('500');
		await mount(h, { granularity: 'char' });
		await expect(h.stage.locator('tr.row.add .chg').first()).toHaveText('00');
	});

	test('missing final newlines are marked; CRLF and unicode show as text', async ({ h }) => {
		await mount(h, {}, { old: 'a\nb', new: 'a\nB', collapse: false });
		await expect(h.stage.locator('.eof')).toHaveCount(2);
		await expect(h.stage.locator('.eof').first()).toContainText('No newline at end of file');
		await mount(h, {}, { old: 'a\r\nb\r\n', new: 'a\r\nB\r\n', collapse: false });
		expect(await h.stage.locator('tr.row.del .code').innerText()).toBe('b');
		await mount(h, {}, { old: '日本語 😀\n', new: '日本 😀\n' });
		await expect(h.stage.locator('tr.row.add .code')).toHaveText('日本 😀');
	});
});

test.describe('DiffView: review hooks', () => {
	test('annotations sit under their line, on the side they name', async ({ h }) => {
		await mount(h, { annotations: true });
		const notes = h.stage.locator('tr.note-row');
		await expect(notes).toHaveCount(2);
		// new line 5 is the added line; old line 5 is the removed one
		await expect(h.stage.locator('tr.row.del + tr.note-row')).toContainText('Was 5');
		await expect(h.stage.locator('tr.row.add + tr.note-row')).toContainText('Why 500?');
		await mount(h, { annotations: true, layout: 'split' });
		await expect(h.stage.locator('tr.note-row')).toHaveCount(2);
		await expect(h.stage.locator('tr.note-row td').first()).toHaveAttribute('colspan', '6');
		// no snippet: the row is still there, empty
		await mount(h, { annotations: true }, { annotation: undefined });
		await expect(h.stage.locator('tr.note-row')).toHaveCount(2);
	});

	test('a note on a context line shows once, even in the split layout where it has two cells', async ({ h }) => {
		await mount(h, { layout: 'split' }, { annotations: [{ line: 3, text: 'on context' }], annotation: undefined });
		await expect(h.stage.locator('tr.note-row')).toHaveCount(1);
		await mount(h, {}, { annotations: [{ line: 99, text: 'nowhere' }] });
		await expect(h.stage.locator('tr.note-row')).toHaveCount(0);
	});

	test('lineActions render next to each line number and know the side and number', async ({ h }) => {
		await mount(h, { actions: true });
		const btn = (name: string) => h.stage.getByRole('button', { name, exact: true });
		await expect(btn('Comment on old line 5')).toHaveCount(1);
		await expect(btn('Comment on new line 5')).toHaveCount(1); // added lines get a new-side action, removed lines an old-side one, unchanged lines the old-side one
		await mount(h, { actions: true, layout: 'split' });
		await expect(btn('Comment on old line 5')).toHaveCount(1);
		await expect(btn('Comment on new line 5')).toHaveCount(1);
	});
});

test.describe('DiffView: syntax and theme', () => {
	test('code is coloured by the built-in tokenizer, and tokenized as whole documents', async ({ h }) => {
		await builtinHighlighter(h);
		await mount(h, { language: 'ts' });
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('const', { timeout: SYNTAX_MS });
		await expect(h.stage.locator('.s-number').first()).toBeVisible();
		await mount(h, { language: 'ts' }, { old: '/*\n one\n*/\nlet a = 1;\n', new: '/*\n two\n*/\nlet a = 1;\n', collapse: false });
		// the middle line is inside a block comment: only whole-document tokenizing knows that
		await expect(h.stage.locator('tr.row.add .s-comment')).toHaveCount(1);
		await mount(h, { language: 'ts' }, { highlight: false });
		await h.settle(300);
		await expect(h.stage.locator('[class^="s-"]')).toHaveCount(0);
		await mount(h, { language: 'none' }, { path: 'x.zzz', highlight: true });
		await h.settle(300);
		await expect(h.stage.locator('[class^="s-"]')).toHaveCount(0);
	});

	test('colours reach 4.5:1 on added, removed and neutral rows in light and dark', async ({ h }) => {
		await builtinHighlighter(h);
		await mount(h, { language: 'ts' });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible({ timeout: SYNTAX_MS });
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			await h.page.waitForTimeout(150);
			const worst = await h.page.evaluate(() => {
				const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
				const lum = ([r, g, b]: number[]) => { const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
				const bgOf = (el: Element | null): number[] => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] === 1)) return c.slice(0, 3); } return [255, 255, 255]; };
				let min = 99;
				for (const s of document.querySelectorAll('#stage .code span')) {
					const fg = rgb(getComputedStyle(s).color).slice(0, 3);
					const [x, y] = [lum(fg), lum(bgOf(s))].sort((p, q) => q - p);
					min = Math.min(min, (x + 0.05) / (y + 0.05));
				}
				return min;
			});
			expect(worst, mode).toBeGreaterThanOrEqual(4.5);
		}
	});

	test('follows the theme and density live', async ({ h }) => {
		await mount(h, { language: 'ts' });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible({ timeout: SYNTAX_MS });
		const bg = () => h.stage.locator('.dv').evaluate((el) => getComputedStyle(el).backgroundColor);
		await h.theme('light');
		await expect.poll(bg).toBe('rgb(251, 251, 254)');
		await h.theme('dark');
		await expect.poll(bg).toBe('rgb(17, 19, 24)');
		await h.page.evaluate(() => (document.documentElement.dataset.density = 'compact'));
		await expect.poll(() => h.stage.locator('.dv').evaluate((el) => el.style.getPropertyValue('--dv-font'))).toBe('13px');
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
	});

	test('keyboard focus shows the focus ring', async ({ h }) => {
		await mount(h);
		await h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await press(h, 'Tab');
		await h.stage.locator('.dv').focus();
		expect(await h.stage.locator('.dv').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
	});

	test('a diff removed before the tokenizer answers is dropped', async ({ h }) => {
		await mount(h, { language: 'ts' });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible({ timeout: SYNTAX_MS });
		await h.page.evaluate(async () => { const p = (window as any).__h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'ts', toolbar: true }); (window as any).__h.clear(); await p; });
		await h.settle(300);
		await expect(h.stage.locator('.dv')).toHaveCount(0);
	});
});

test.describe('DiffFiles', () => {
	const section = (h: Harness, path: string) => h.stage.locator(`section.file[data-path="${path}"]`);

	test('lists every file with status, old path for renames, and +/− stats', async ({ h }) => {
		await files(h);
		await expect(h.stage.getByTestId('files-summary')).toHaveText(/4 files changed\s*\+5\s*[−-]4/);
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('0 of 4 viewed');
		await expect(section(h, 'src/a.ts').locator('.fh .stats')).toHaveText(/\+3\s*[−-]2/);
		for (const [p, s] of [['src/a.ts', 'modified'], ['src/lib/b.ts', 'added'], ['README.md', 'deleted'], ['src/c.ts', 'renamed']]) {
			await expect(section(h, p).locator('.fh').getByText(s, { exact: true })).toBeVisible();
			await expect(section(h, p)).toHaveAttribute('data-status', s);
		}
		await expect(section(h, 'src/c.ts').locator('.path .old')).toHaveText('src/old-c.ts');
		await expect(section(h, 'src/a.ts').locator('.dv')).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('per-file collapse hides the diff and updates aria-expanded', async ({ h }) => {
		await files(h, {}, { highlight: false });
		const btn = section(h, 'src/a.ts').getByRole('button', { name: 'Collapse src/a.ts' });
		await expect(btn).toHaveAttribute('aria-expanded', 'true');
		await btn.click();
		await expect(section(h, 'src/a.ts').locator('.dv')).toHaveCount(0);
		await expect(section(h, 'src/a.ts').getByRole('button', { name: 'Expand src/a.ts' })).toHaveAttribute('aria-expanded', 'false');
		expect(await h.val('collapsed')).toEqual(['src/a.ts']);
		await section(h, 'src/a.ts').getByRole('button', { name: 'Expand src/a.ts' }).click();
		await expect(section(h, 'src/a.ts').locator('.dv')).toBeVisible();
		expect(await h.val('collapsed')).toEqual([]);
	});

	test('"Viewed" collapses the file and counts it; unticking opens it again', async ({ h }) => {
		await files(h);
		const box = section(h, 'src/a.ts').getByRole('checkbox', { name: 'Viewed src/a.ts' });
		await box.check();
		await expect(section(h, 'src/a.ts').locator('.dv')).toHaveCount(0);
		await expect(section(h, 'src/a.ts')).toHaveAttribute('data-viewed', 'true');
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('1 of 4 viewed');
		expect(await h.val('viewed')).toEqual(['src/a.ts']);
		expect((await h.events('viewed')).map((e) => e.args)).toEqual([['src/a.ts', true]]);
		await box.uncheck();
		await expect(section(h, 'src/a.ts').locator('.dv')).toBeVisible();
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('0 of 4 viewed');
		expect((await h.events('viewed')).map((e) => e.args)).toEqual([['src/a.ts', true], ['src/a.ts', false]]);
		// viewed paths that are not in the list do not count
		await h.set('viewed', ['nope.txt']);
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('0 of 4 viewed');
	});

	test('the file tree shows folders and files with status letters; picking a file selects and reveals it', async ({ h }) => {
		await files(h);
		const tree = h.stage.getByRole('tree', { name: 'Changed files' });
		await expect(tree.getByRole('treeitem', { name: /^src/ }).first()).toBeVisible();
		for (const t of ['b.ts', 'README.md', 'a.ts', 'c.ts']) await expect(tree.getByRole('treeitem', { name: new RegExp(t.replace('.', '\\.')) })).toBeVisible();
		await section(h, 'src/lib/b.ts').getByRole('button', { name: /Collapse/ }).click();
		await tree.getByRole('treeitem', { name: /b\.ts/ }).click();
		expect(await h.val('selected')).toBe('src/lib/b.ts');
		await expect(section(h, 'src/lib/b.ts').locator('.dv')).toBeVisible(); // reopened
		// a folder is not a file: selecting it opens nothing
		await tree.getByRole('treeitem', { name: /^lib/ }).click();
		expect(await h.val('selected')).toBe('src/lib/b.ts');
	});

	test('a single file, an unpersisted layout switch back and forth, and other keys on the list', async ({ h }) => {
		await files(h, {}, { files: [{ path: 'only.txt', old: 'a\n', new: 'b\n' }], highlight: false });
		await expect(h.stage.getByTestId('files-summary')).toHaveText(/^1 file changed/);
		await h.stage.getByRole('radio', { name: 'Split' }).click();
		await h.stage.getByRole('radio', { name: 'Unified' }).click();
		await expect(h.stage.locator('table.tbl[data-layout="unified"]')).toHaveCount(1);
		await h.stage.getByRole('radio', { name: 'Unified' }).focus();
		await press(h, 'x');
		await press(h, 'Control+p');
		expect(await h.page.evaluate(() => !!document.activeElement?.closest('.dv'))).toBe(false);
		// picking a file that is already open just selects it
		await h.stage.getByRole('tree', { name: 'Changed files' }).getByRole('treeitem', { name: /only\.txt/ }).click();
		expect(await h.val('selected')).toBe('only.txt');
	});

	test('viewed and collapsed are optional: checking several files keeps their own state', async ({ h }) => {
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: false }, { omit: ['viewed', 'collapsed'], props: { highlight: false } });
		await section(h, 'src/a.ts').getByRole('checkbox', { name: 'Viewed src/a.ts' }).check();
		await section(h, 'README.md').getByRole('checkbox', { name: 'Viewed README.md' }).check();
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('2 of 4 viewed');
		await section(h, 'src/a.ts').getByRole('checkbox', { name: 'Viewed src/a.ts' }).uncheck();
		await expect(h.stage.getByTestId('viewed-count')).toHaveText('1 of 4 viewed');
		await expect(section(h, 'README.md').locator('.dv')).toHaveCount(0);
		await section(h, 'src/c.ts').getByRole('button', { name: /Collapse/ }).click();
		await section(h, 'src/lib/b.ts').getByRole('button', { name: /Collapse/ }).click();
		await section(h, 'src/c.ts').getByRole('button', { name: /Expand/ }).click();
		await expect(section(h, 'src/c.ts').locator('.dv')).toBeVisible();
	});

	test('tree=false hides the tree; an empty list says so', async ({ h }) => {
		await files(h, { tree: false });
		await expect(h.stage.getByRole('tree')).toHaveCount(0);
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true }, { props: { files: [] } });
		await expect(h.stage.getByText('No files changed.')).toBeVisible();
		await expect(h.stage.getByRole('tree')).toHaveCount(0);
	});

	test('the layout switch applies to every file and persists', async ({ h }) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:fx'));
		await files(h, {}, { persist: 'fx' });
		await h.stage.getByRole('radio', { name: 'Split' }).click();
		await expect(h.stage.locator('table.tbl[data-layout="split"]')).toHaveCount(4);
		expect(await h.page.evaluate(() => localStorage.getItem('truss-code:diff-layout:fx'))).toBe('split');
		await files(h, {}, { persist: 'fx' });
		await expect(h.stage.locator('table.tbl[data-layout="split"]')).toHaveCount(4);
		await h.page.evaluate(() => localStorage.setItem('truss-code:diff-layout:fx', 'junk'));
		await files(h, {}, { persist: 'fx' });
		await expect(h.stage.locator('table.tbl[data-layout="unified"]')).toHaveCount(4);
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:fx'));
	});

	test('blocked storage does not break the file list', async ({ h }) => {
		await h.page.evaluate(() => {
			(window as any).__gi = Storage.prototype.getItem; (window as any).__si = Storage.prototype.setItem;
			Storage.prototype.getItem = () => { throw new Error('blocked'); };
			Storage.prototype.setItem = () => { throw new Error('blocked'); };
		});
		try {
			await files(h, {}, { persist: 'fz' });
			await h.stage.getByRole('radio', { name: 'Split' }).click();
			await expect(h.stage.locator('table.tbl[data-layout="split"]')).toHaveCount(4);
		} finally {
			await h.page.evaluate(() => { Storage.prototype.getItem = (window as any).__gi; Storage.prototype.setItem = (window as any).__si; });
		}
	});

	test('n and p walk through the changes of every file, skipping collapsed and unchanged ones', async ({ h }) => {
		await files(h, {}, { files: [
			{ path: 'a.txt', old: 'a\nb\n', new: 'a\nB\n' },
			{ path: 'same.txt', old: 'x\n', new: 'x\n' },
			{ path: 'hidden.txt', old: 'h\n', new: 'H\n' },
			{ path: 'z.txt', old: 'z\n', new: 'Z\nZZ\n' }
		], highlight: false });
		await section(h, 'hidden.txt').getByRole('button', { name: /Collapse/ }).click();
		const inFile = (p: string) => h.page.evaluate((path) => !!document.activeElement?.closest(`section.file[data-path="${path}"]`), p);
		await section(h, 'a.txt').locator('.dv').focus();
		await press(h, 'n');
		await expect(section(h, 'a.txt').locator('tr.row[data-active="true"]')).toHaveCount(2);
		await press(h, 'n'); // past a's only change: on to z.txt, skipping the unchanged and collapsed files
		await expect.poll(() => inFile('z.txt')).toBe(true);
		expect(await h.val('selected')).toBe('z.txt');
		await expect(section(h, 'z.txt').locator('.vh[role="status"]')).toHaveText(/Change 1 of 1/);
		await press(h, 'n'); // nothing after the last change
		await expect.poll(() => inFile('z.txt')).toBe(true);
		await press(h, 'p'); // the only change of z, so back to a
		await expect.poll(() => inFile('a.txt')).toBe(true);
		await press(h, 'p'); // before the first change of the first file: stays
		await expect.poll(() => inFile('a.txt')).toBe(true);
	});

	test('n and p from the header or the tree jump to the first or last change', async ({ h }) => {
		await files(h, {}, { highlight: false });
		await h.stage.getByRole('radio', { name: 'Unified' }).focus();
		await press(h, 'n');
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('section.file[data-path="src/a.ts"] .dv'))).toBe(true);
		await h.stage.getByRole('radio', { name: 'Unified' }).focus();
		await press(h, 'p');
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('section.file[data-path="src/c.ts"] .dv'))).toBe(true);
		// modified keys and typing in a field are not navigation
		await h.stage.getByRole('radio', { name: 'Unified' }).focus();
		await press(h, 'Control+n');
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('.dv'))).toBe(false);
	});

	test('a whole git diff is listed file by file, with binary files and copies', async ({ h }) => {
		await files(h, { source: 'patch' });
		await expect(h.stage.getByTestId('files-summary')).toHaveText(/2 files changed\s*\+3\s*[−-]2/);
		await expect(section(h, 'src/a.ts').locator('.dv')).toBeVisible();
		await expect(section(h, 'img.png').getByText('Binary file not shown.')).toBeVisible();
		await expect(section(h, 'img.png')).toHaveAttribute('data-status', 'modified');
	});

	test('files can carry their own patch, or be binary', async ({ h }) => {
		await files(h, {}, { files: [
			{ path: 'p.txt', patch: '--- a/p.txt\n+++ b/p.txt\n@@ -1 +1 @@\n-x\n+y\n' },
			{ path: 'q.bin', binary: true },
			{ path: 'r.bin', patch: 'diff --git a/r.bin b/r.bin\nBinary files a/r.bin and b/r.bin differ\n' },
			{ path: 'empty.txt', patch: '' }
		], highlight: false });
		await expect(h.stage.getByTestId('files-summary')).toHaveText(/4 files changed\s*\+1\s*[−-]1/);
		await expect(section(h, 'q.bin').getByText('No differences.')).toBeVisible();
		await expect(section(h, 'r.bin').getByText('Binary file not shown.')).toBeVisible();
	});

	test('the files tree handles paths with no folder and deep nesting', async ({ h }) => {
		await files(h, {}, { files: [{ path: 'top.txt', old: 'a\n', new: 'b\n' }, { path: 'a/b/c/deep.txt', old: 'a\n', new: 'b\n' }, { path: 'a/b/other.txt', old: 'a\n', new: 'b\n' }], highlight: false });
		const tree = h.stage.getByRole('tree', { name: 'Changed files' });
		await expect(tree.getByRole('treeitem', { name: /deep\.txt/ })).toBeVisible(); // folders start open
		await expect(tree.getByRole('treeitem', { name: /top\.txt/ })).toBeVisible();
	});
});

test.describe('DiffView: stable expand ids', () => {
	test('the Expand buttons carry test ids and the fold key and line count', async ({ h }) => {
		const oldT = lines(30), newT = lines(30, { 2: 'two', 26: 'twenty six' });
		await mount(h, {}, { old: oldT, new: newT, context: 1 });
		const all = h.stage.getByTestId('diff-expand');
		await expect(all).toHaveCount(2);
		await expect(all.first()).toHaveAttribute('data-lines', '21');
		await expect(all.first()).toHaveAttribute('data-fold', /^\d+$/);
		await expect(h.stage.getByTestId('diff-expand-above')).toHaveCount(1);
		await expect(h.stage.getByTestId('diff-expand-below')).toHaveCount(1);
		await expect(h.stage.getByTestId('diff-expand-below')).toHaveAttribute('data-fold', (await all.first().getAttribute('data-fold')) as string);
		await all.first().click();
		await expect(all).toHaveCount(1);
	});

	test('every fold has its own id next to the shared test id (#154)', async ({ h }) => {
		await mount(h, {}, { old: lines(30), new: lines(30, { 2: 'two', 26: 'twenty six' }), context: 1 });
		const ids = await h.stage.getByTestId('diff-expand').evaluateAll((els) => els.map((e) => [e.getAttribute('data-fold'), e.getAttribute('data-fold-id')]));
		expect(ids).toHaveLength(2);
		for (const [fold, id] of ids) expect(id).toBe(`diff-expand-${fold}`);
		expect(new Set(ids.map(([, id]) => id)).size).toBe(2);
		const first = h.stage.locator(`[data-fold-id="${ids[0][1]}"]`);
		await expect(first).toHaveCount(1);
		await expect(h.stage.getByTestId('diff-expand-above')).toHaveAttribute('data-fold-id', /^diff-expand-above-\d+$/);
		await expect(h.stage.getByTestId('diff-expand-below')).toHaveAttribute('data-fold-id', /^diff-expand-below-\d+$/);
	});
});
