import { test, expect, type Harness } from './fixtures';

type Props = Record<string, unknown>;
const mount = async (h: Harness, combo: Props = {}, props?: Props, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'none', toolbar: true, ...combo }, { ...opts, props: { highlight: false, ...props } });
	await expect(h.stage.locator('.dv')).toBeVisible();
};
const press = (h: Harness, key: string) => h.page.keyboard.press(key);
const focusDiff = (h: Harness) => h.stage.locator('.dv').first().focus();
const call = (h: Harness, fn: string, ...a: unknown[]) => h.page.evaluate(([f, args]) => (window as any).__h.call(f, ...(args as unknown[])), [fn, a] as const);
const lines = (n: number, change: Record<number, string> = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? `l${i + 1}`).join('\n') + '\n';
const selected = (h: Harness) => h.stage.locator('tr.row[aria-selected="true"]');
const live = (h: Harness, text: string | RegExp) => h.stage.getByRole('status').filter({ hasText: text });
const num = (h: Harness, side: 'old' | 'new', n: number) => h.stage.getByRole('button', { name: `Select ${side} line ${n}`, exact: true });

/** Replaces the clipboard with a recorder (or one that always fails) for the length of `fn`, and puts the real one back. */
async function clipboard(h: Harness, fn: (read: () => Promise<string[]>) => Promise<void>, fail = false) {
	await h.page.evaluate((fail) => {
		(window as any).__clip = [];
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { if (fail) throw new Error('denied'); (window as any).__clip.push(t); } } });
	}, fail);
	try {
		await fn(() => h.page.evaluate(() => (window as any).__clip as string[]));
	} finally {
		await h.page.evaluate(() => { delete (navigator as any).clipboard; delete (window as any).__clip; });
	}
}

// 15 lines: alpha (3 lines) moves below the keep block; omega stays; the tail line is edited
const MOVE_OLD = ['alpha one', 'alpha two', 'alpha three', ...Array.from({ length: 12 }, (_, i) => `keep ${i + 1}`), 'tail'].join('\n') + '\n';
const MOVE_NEW = [...Array.from({ length: 12 }, (_, i) => `keep ${i + 1}`), 'alpha one', 'alpha two', 'alpha three', 'tail 2'].join('\n') + '\n';

test.describe('DiffView: moved blocks', () => {
	test('a block removed here and added there is marked as moved, with labels, jump links and a count', async ({ h }) => {
		await mount(h, {}, { old: MOVE_OLD, new: MOVE_NEW, detectMoves: true });
		await expect(h.stage.getByTestId('moved-summary')).toHaveText('1 moved');
		const moved = h.stage.locator('tr.row.moved');
		await expect(moved).toHaveCount(6);
		await expect(h.stage.locator('tr.row.del.moved')).toHaveCount(3);
		await expect(h.stage.locator('tr.row.add.moved')).toHaveCount(3);
		// the first line of each block carries the label; the edited tail line is an ordinary replacement
		await expect(h.stage.locator('tr.row.del.moved .mv')).toHaveText('↪ Moved to line 13');
		await expect(h.stage.locator('tr.row.add.moved .mv')).toHaveText('↪ Moved from line 1');
		await expect(h.stage.locator('.mv')).toHaveCount(2);
		await expect(h.stage.locator('tr.row.del:not(.moved)')).toHaveCount(1);
		await expect(h.stage.locator('tr.row.add:not(.moved) .chg')).toHaveText('2');
		// not colour only: screen readers hear it, and the row has a pattern
		await expect(h.stage.locator('tr.row.del.moved .sym .vh').first()).toHaveText('moved away:');
		await expect(h.stage.locator('tr.row.add.moved .sym .vh').first()).toHaveText('moved here:');
		await expect(h.stage.locator('tr.row.del:not(.moved) .sym .vh')).toHaveText('removed:');
		expect(await moved.first().evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('repeating-linear-gradient');
		expect(await h.audit()).toEqual([]);
	});

	test('off by default; the label is a link that jumps to the other end, unfolding what hides it', async ({ h }) => {
		await mount(h, {}, { old: MOVE_OLD, new: MOVE_NEW });
		await expect(h.stage.locator('.moved, .mv')).toHaveCount(0);
		await expect(h.stage.getByTestId('moved-summary')).toHaveCount(0);
		// a move far from its origin, with the target inside a fold
		const o = ['a1', 'a2', 'a3', ...Array.from({ length: 60 }, (_, i) => `m${i}`), 'end'].join('\n') + '\n';
		const n = [...Array.from({ length: 60 }, (_, i) => `m${i}`), 'a1', 'a2', 'a3', 'end'].join('\n') + '\n';
		await mount(h, {}, { old: o, new: n, detectMoves: true });
		await h.stage.locator('tr.row.add.moved .mv').click();
		await expect(h.stage.locator('tr.row.del.moved').first()).toBeInViewport();
		await h.stage.locator('tr.row.del.moved .mv').click();
		await expect(h.stage.locator('tr.row.add.moved').first()).toBeInViewport();
		// the link works from the split and inline layouts too, and the move is still listed
		for (const layout of ['split', 'inline-word']) {
			await mount(h, { layout }, { old: MOVE_OLD, new: MOVE_NEW, detectMoves: true });
			await expect(h.stage.locator('.mv')).toHaveCount(2);
			await expect(h.stage.getByTestId('moved-summary')).toHaveText('1 moved');
		}
	});

	test('minimum size, whitespace and the split layout', async ({ h }) => {
		await mount(h, {}, { old: 'a1\na2\n' + lines(12), new: lines(12) + 'a1\na2\n', detectMoves: true });
		await expect(h.stage.locator('.moved')).toHaveCount(0); // two lines is below the default of three
		await mount(h, {}, { old: 'a1\na2\n' + lines(12), new: lines(12) + 'a1\na2\n', detectMoves: true, moveMinLines: 2 });
		await expect(h.stage.locator('tr.row.moved')).toHaveCount(4);
		const o = '  x1\n  x2\n  x3\n' + lines(12), n = lines(12) + '    x1\n\tx2\nx3\n';
		await mount(h, {}, { old: o, new: n, detectMoves: true });
		await expect(h.stage.locator('.moved')).toHaveCount(0);
		await mount(h, {}, { old: o, new: n, detectMoves: true, ignoreWhitespace: true });
		await expect(h.stage.locator('tr.row.moved')).toHaveCount(6);
		await mount(h, { layout: 'split' }, { old: MOVE_OLD, new: MOVE_NEW, detectMoves: true });
		await expect(h.stage.locator('td.code.moved')).toHaveCount(6);
		await expect(h.stage.locator('td.no.moved')).toHaveCount(6);
		await expect(h.stage.locator('td.sym.moved .vh').first()).toHaveText(/moved/);
	});

	test('the overview ruler has a lane for moved blocks and counts them in its text', async ({ h }) => {
		await mount(h, {}, { old: MOVE_OLD, new: MOVE_NEW, detectMoves: true, overview: true });
		await expect(h.stage.getByTestId('overview').locator('.mk.moved').first()).toBeAttached();
		await expect(h.stage.getByTestId('overview')).toHaveAttribute('aria-label', /1 moved block\./);
		await mount(h, { layout: 'split' }, { old: MOVE_OLD, new: MOVE_NEW, detectMoves: true, overview: true });
		await expect(h.stage.getByTestId('overview').locator('.mk.moved').first()).toBeAttached();
		await mount(h, {}, { old: MOVE_OLD, new: MOVE_NEW.replace('keep 1\n', 'keep 1\nx'), detectMoves: true, overview: true, moveMinLines: 3 });
		await expect(h.stage.getByTestId('overview')).toHaveAttribute('aria-label', /Overview of/);
	});

	test('moved lines are left out of the word-level pairing', async ({ h }) => {
		// "alpha" lines move; the changed line next to them still pairs with its replacement
		await mount(h, {}, { old: MOVE_OLD.replace('tail', 'the tail line'), new: MOVE_NEW.replace('tail 2', 'the tail 2 line'), detectMoves: true });
		await expect(h.stage.locator('tr.row.add:not(.moved) .chg')).toHaveText('2 ');
		await expect(h.stage.locator('tr.row.moved .chg')).toHaveCount(0);
	});
});

test.describe('DiffView: line selection', () => {
	test('clicking a line number selects it; Shift+click extends; the row says so', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await expect(h.stage.getByTestId('selection')).toHaveCount(0);
		await expect(selected(h)).toHaveCount(0);
		await expect(h.stage.locator('tr.row').first()).not.toHaveAttribute('aria-selected', /.*/);
		await num(h, 'new', 3).click();
		expect(await h.val('selection')).toEqual({ side: 'new', start: 3, end: 3 });
		await expect(selected(h)).toHaveCount(1);
		await expect(selected(h)).toContainText('const v3 = 3;');
		await expect(h.stage.getByTestId('selection')).toContainText('1 line selected (new, 3)');
		await num(h, 'new', 6).click({ modifiers: ['Shift'] });
		expect(await h.val('selection')).toEqual({ side: 'new', start: 3, end: 6 });
		await expect(selected(h)).toHaveCount(4);
		await expect(h.stage.getByTestId('selection')).toContainText('4 lines selected (new, 3–6)');
		await expect(h.stage.locator('tr.row[aria-selected="false"]').first()).toBeAttached();
		// shifting back above the anchor selects upwards
		await num(h, 'new', 1).click({ modifiers: ['Shift'] });
		expect(await h.val('selection')).toEqual({ side: 'new', start: 1, end: 3 });
		// the other side starts a new selection even with Shift
		await num(h, 'old', 8).click({ modifiers: ['Shift'] });
		expect(await h.val('selection')).toEqual({ side: 'old', start: 8, end: 8 });
		expect((await h.events('select')).length).toBe(4);
		expect((await h.events('select')).at(-1)!.args[0]).toEqual({ side: 'old', start: 8, end: 8 });
		await h.stage.getByRole('button', { name: 'Clear' }).click();
		expect(await h.val('selection')).toBeNull();
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		await expect(selected(h)).toHaveCount(0);
	});

	test('removed lines select on the old side, added lines on the new side', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await num(h, 'old', 5).click();
		await expect(selected(h)).toHaveCount(1);
		await expect(selected(h)).toHaveClass(/del/);
		await num(h, 'new', 5).click();
		await expect(selected(h)).toHaveClass(/add/);
		// a context line has both numbers: either selects it
		await num(h, 'old', 4).click();
		await expect(selected(h)).toContainText('const v4 = 4;');
	});

	test('a selection set from outside is drawn, and a stale anchor falls back to the range start', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await h.set('selection', { side: 'new', start: 10, end: 12 });
		await expect(selected(h)).toHaveCount(3);
		await num(h, 'new', 15).click({ modifiers: ['Shift'] }); // no click anchor: the range start is used
		expect(await h.val('selection')).toEqual({ side: 'new', start: 10, end: 15 });
		await h.set('selection', { side: 'old', start: 1, end: 2 });
		await expect(h.stage.getByTestId('selection')).toContainText('2 lines selected (old, 1–2)');
		await h.set('selection', null);
		await expect(h.stage.getByTestId('selection')).toHaveCount(0);
	});

	test('the keyboard: arrows move between rows, Space selects, Shift+arrows extend, Escape clears', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await focusDiff(h);
		await press(h, 'ArrowDown');
		await expect(h.stage.locator('tr.row').first()).toBeFocused();
		await press(h, 'ArrowDown');
		await press(h, 'ArrowDown');
		await expect(h.stage.locator('tr.row').nth(2)).toBeFocused();
		await expect(h.stage.locator('tr.row').nth(2)).toHaveAttribute('tabindex', '0');
		await press(h, 'ArrowUp');
		await expect(h.stage.locator('tr.row').nth(1)).toBeFocused();
		await press(h, ' ');
		expect(await h.val('selection')).toEqual({ side: 'new', start: 2, end: 2 });
		await press(h, ' '); // again: toggles off
		expect(await h.val('selection')).toBeNull();
		await press(h, ' ');
		await press(h, 'Shift+ArrowDown');
		await press(h, 'Shift+ArrowDown');
		expect(await h.val('selection')).toEqual({ side: 'new', start: 2, end: 4 });
		await expect(h.stage.locator('tr.row').nth(3)).toBeFocused();
		await press(h, 'Shift+ArrowUp');
		await press(h, 'Shift+ArrowUp');
		await press(h, 'Shift+ArrowUp'); // past the anchor: the range grows upwards
		expect(await h.val('selection')).toEqual({ side: 'new', start: 1, end: 2 });
		await press(h, 'Shift+ArrowUp'); // already at the first line
		expect(await h.val('selection')).toEqual({ side: 'new', start: 1, end: 2 });
		await press(h, 'Escape');
		expect(await h.val('selection')).toBeNull();
		await press(h, 'Escape'); // nothing to clear
		// Shift+Down with nothing selected starts a selection at the focused row
		await h.stage.locator('tr.row').nth(5).focus();
		await press(h, 'Shift+ArrowDown');
		expect(await h.val('selection')).toEqual({ side: 'new', start: 5, end: 6 });
		// down past the last row stays; space on a button inside a row is the button's business
		await call(h, 'goto', 'last');
		await h.stage.locator('tr.row').last().focus();
		await press(h, 'ArrowDown');
		await expect(h.stage.locator('tr.row').last()).toBeFocused();
		await press(h, 'Escape');
		await press(h, 'Shift+ArrowDown'); // selects the last row, and there is no line after it
		await expect(h.stage.locator('tr.row').last()).toBeFocused();
		expect((await h.val('selection')).end).toBe(41);
	});

	test('arrow keys skip folds and notes, and from the group they enter at the first row', async ({ h }) => {
		await mount(h, {}, {}, { bind: ['selection'] });
		await focusDiff(h);
		await press(h, 'ArrowUp'); // enters from outside the rows
		const first = h.stage.locator('tr.row').first();
		await expect(first).toBeFocused();
		await press(h, 'ArrowUp');
		await expect(first).toBeFocused(); // nothing above the first row
		for (let i = 0; i < 9; i++) await press(h, 'ArrowDown');
		await expect(h.stage.locator('tr.row:focus')).toContainText('const v27 = 27;'); // the fold between v8 and v27 is skipped, not focused
		// leaving and re-entering uses the last row
		await focusDiff(h);
		await press(h, 'ArrowDown');
		await expect(h.stage.locator('tr.row:focus')).toContainText('const v27 = 27;');
	});

	test('Space on a split row selects the new side, or the old side when only that exists', async ({ h }) => {
		await mount(h, { layout: 'split' }, { collapse: false }, { bind: ['selection'] });
		await focusDiff(h);
		await press(h, 'ArrowDown');
		await press(h, ' ');
		expect(await h.val('selection')).toEqual({ side: 'new', start: 1, end: 1 });
		await expect(h.stage.locator('td.code.sel')).toHaveCount(1);
		await expect(h.stage.locator('td.code.sel')).toHaveAttribute('data-side', 'new');
		// a removed line with no counterpart (old side only)
		await mount(h, { layout: 'split' }, { old: 'a\nb\nc\n', new: 'a\nc\n', collapse: false }, { bind: ['selection'] });
		await h.stage.locator('tr.row').nth(1).focus();
		await press(h, ' ');
		expect(await h.val('selection')).toEqual({ side: 'old', start: 2, end: 2 });
		await expect(h.stage.locator('td.code.sel')).toHaveAttribute('data-side', 'old');
		await expect(h.stage.locator('tr.row[aria-selected="true"]')).toHaveCount(1);
		// the old side selected: only the left pane lights up, even on a context row
		await h.stage.locator('tr.row').nth(0).focus();
		await press(h, ' ');
		expect(await h.val('selection')).toEqual({ side: 'old', start: 1, end: 1 });
		await expect(h.stage.locator('td.code.sel')).toHaveAttribute('data-side', 'old');
		await press(h, 'Shift+ArrowDown');
		expect(await h.val('selection')).toEqual({ side: 'old', start: 1, end: 2 });
		await h.stage.locator('tr.row').nth(1).focus();
		await num(h, 'new', 2).click(); // split rows have buttons on both panes
		expect(await h.val('selection')).toEqual({ side: 'new', start: 2, end: 2 });
	});

	test('a row with no line on the selected side is skipped when extending and cannot be toggled', async ({ h }) => {
		await mount(h, { layout: 'split' }, { old: 'a\nb\nc\n', new: 'a\nX\nY\nc\n', collapse: false }, { bind: ['selection'] });
		await h.set('selection', { side: 'old', start: 1, end: 1 });
		await h.stage.locator('tr.row').nth(0).focus();
		await press(h, 'Shift+ArrowDown');
		await press(h, 'Shift+ArrowDown');
		expect(await h.val('selection')).toEqual({ side: 'old', start: 1, end: 3 });
		// the filler row (old side empty) toggles onto the new side instead
		await h.stage.locator('tr.row').nth(2).focus();
		await h.set('selection', null);
		await press(h, ' ');
		expect(await h.val('selection')).toEqual({ side: 'new', start: 3, end: 3 });
		await h.set('selection', { side: 'old', start: 3, end: 3 });
		await press(h, ' '); // the row's old side has no line, and the selection is on the old side: fall back to what the row has
		expect((await h.val('selection')).side).toBe('new');
	});

	test('Copy lines puts the selected text on the clipboard and says so', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await clipboard(h, async (read) => {
			await num(h, 'new', 3).click();
			await num(h, 'new', 5).click({ modifiers: ['Shift'] });
			await h.stage.getByRole('button', { name: 'Copy lines' }).click();
			await expect(h.stage.getByTestId('copied')).toHaveText('Copied 3 lines');
			expect(await read()).toEqual(['const v3 = 3;\nconst v4 = 4;\nconst v5 = 500;']);
			await expect(h.stage.getByTestId('copied')).toHaveAttribute('role', 'status');
			await num(h, 'old', 5).click();
			await h.stage.getByRole('button', { name: 'Copy lines' }).click();
			expect((await read()).at(-1)).toBe('const v5 = 5;');
			await expect(h.stage.getByTestId('copied')).toHaveText('Copied 1 line');
			await h.page.waitForTimeout(2700);
			await expect(h.stage.getByTestId('copied')).toBeHidden();
		});
	});

	test('when the clipboard refuses, the message says the copy failed', async ({ h }) => {
		await mount(h, {}, { collapse: false }, { bind: ['selection'] });
		await clipboard(h, async () => {
			await num(h, 'new', 3).click();
			await h.stage.getByRole('button', { name: 'Copy lines' }).click();
			await expect(h.stage.getByTestId('copied')).toHaveText('Copy failed');
		}, true);
	});

	test('selection works in the inline layout, where merged rows hold both numbers', async ({ h }) => {
		await mount(h, { layout: 'inline-word' }, { collapse: false }, { bind: ['selection'] });
		await num(h, 'new', 5).click();
		await expect(selected(h)).toHaveCount(1);
		await expect(selected(h)).toHaveClass(/word/);
		await num(h, 'old', 5).click(); // the same merged row, other side
		expect(await h.val('selection')).toEqual({ side: 'old', start: 5, end: 5 });
		await expect(selected(h)).toHaveCount(1);
		await h.stage.locator('tr.row.word').first().focus();
		await press(h, ' '); // the old side of this row is already the whole selection: Space clears it
		expect(await h.val('selection')).toBeNull();
		await press(h, 'Shift+ArrowDown'); // starts at the new side of the row and extends
		expect(await h.val('selection')).toEqual({ side: 'new', start: 5, end: 6 });
	});
});

test.describe('DiffView: copy hunk', () => {
	test('each hunk has a header row with copy actions', async ({ h }) => {
		await mount(h, {}, { path: 'src/a.ts' });
		const hunks = h.stage.locator('tr.hunk');
		await expect(hunks).toHaveCount(2);
		await expect(hunks.nth(0)).toContainText('@@ -2,7 +2,7 @@');
		await expect(hunks.nth(1)).toContainText('@@ -27,7 +27,8 @@');
		await clipboard(h, async (read) => {
			await h.stage.getByRole('button', { name: 'Copy hunk 1 as a patch' }).click();
			await expect(h.stage.getByTestId('copied')).toHaveText('Copied hunk 1');
			const [patch] = await read();
			expect(patch.startsWith('--- a/src/a.ts\n+++ b/src/a.ts\n@@ -2,7 +2,7 @@\n const v2 = 2;')).toBe(true);
			expect(patch).toContain('-const v5 = 5;\n+const v5 = 500;\n');
			expect(patch.endsWith('\n')).toBe(true);
			await h.stage.getByRole('button', { name: 'Copy the new text of hunk 2' }).click();
			await expect(h.stage.getByTestId('copied')).toHaveText('Copied new text of hunk 2');
			const newText = (await read())[1];
			expect(newText).toContain('const total = v1 + v2;\nconst v30 = 31;');
			expect(newText).not.toContain('const v30 = 30;');
			await h.stage.getByRole('button', { name: 'Copy the old text of hunk 2' }).click();
			const oldText = (await read())[2];
			expect(oldText).toContain('const v30 = 30;');
			expect(oldText).not.toContain('total');
		});
	});

	test('the copied patch applies as a git patch: no file header without a name, and patch input uses its own hunks', async ({ h }) => {
		await mount(h, {}, { path: undefined });
		await clipboard(h, async (read) => {
			await h.stage.getByRole('button', { name: 'Copy hunk 1 as a patch' }).click();
			expect((await read())[0].startsWith('@@ -2,7 +2,7 @@\n')).toBe(true);
		});
		await mount(h, { source: 'patch' });
		await expect(h.stage.locator('tr.hunk')).toHaveCount(2);
		await expect(h.stage.locator('tr.hunk').first()).toContainText('@@ -3,5 +3,5 @@ function f() {');
		await clipboard(h, async (read) => {
			await h.stage.getByRole('button', { name: 'Copy hunk 1 as a patch' }).click();
			const [p] = await read();
			expect(p).toContain('@@ -3,5 +3,5 @@ function f() {\n const v3 = 3;');
			await h.stage.getByRole('button', { name: 'Copy the old text of hunk 2' }).click();
			expect((await read())[1]).toBe('const v30 = 30;');
		});
		// the gaps between the hunks are not lines: a hunk header sits right after each
		await expect(h.stage.locator('tr.fold + tr.hunk')).toHaveCount(2);
	});

	test('hunkActions=false removes the headers; hunks work in every layout', async ({ h }) => {
		await mount(h, {}, { hunkActions: false });
		await expect(h.stage.locator('tr.hunk')).toHaveCount(0);
		for (const layout of ['split', 'inline-word']) {
			await mount(h, { layout });
			await expect(h.stage.locator('tr.hunk')).toHaveCount(2);
			await expect(h.stage.locator('tr.hunk td').first()).toHaveAttribute('colspan', layout === 'split' ? '6' : '4');
		}
		// a hunk that starts with an added line, and a file that starts with a change
		await mount(h, { layout: 'split' }, { old: 'b\n', new: 'a\nb\n' });
		await expect(h.stage.locator('tr.hunk')).toHaveCount(1);
		await mount(h, {}, { old: lines(12), new: lines(12, { 1: 'first' }) + 'tail\n', collapse: false });
		await expect(h.stage.locator('tr.hunk')).toHaveCount(2);
	});
});

test.describe('DiffView: go to line', () => {
	test('the toolbar field jumps to a line, selecting it and unfolding what hides it', async ({ h }) => {
		await mount(h, {}, { old: lines(200), new: lines(200, { 5: 'five', 150: 'one fifty' }) }, { bind: ['selection'] });
		const input = h.stage.getByRole('textbox', { name: 'Go to line' });
		await input.fill('100');
		await input.press('Enter');
		await expect(selected(h)).toContainText('l100');
		await expect(selected(h)).toBeInViewport();
		expect(await h.val('selection')).toEqual({ side: 'new', start: 100, end: 100 });
		await expect(live(h, 'Line 100')).toBeVisible();
		await input.fill('old 5');
		await input.press('Enter');
		expect(await h.val('selection')).toEqual({ side: 'old', start: 5, end: 5 });
		await expect(selected(h)).toContainText('l5');
		await input.fill('n:150');
		await input.press('Enter');
		await expect(selected(h)).toContainText('one fifty');
		await input.fill('9999');
		await input.press('Enter');
		await expect(live(h, 'No line 9999')).toBeVisible();
		await input.fill('banana');
		await input.press('Enter');
		await expect(live(h, 'Type a line number, such as 42 or old 42')).toBeVisible();
		await input.fill('3');
		await input.press('a'); // other keys do nothing special
		expect(await h.val('selection')).toEqual({ side: 'new', start: 150, end: 150 });
	});

	test('Ctrl+G and Cmd+G focus the field while the diff has focus; the browser keeps it otherwise', async ({ h }) => {
		await mount(h);
		await focusDiff(h);
		await press(h, 'Control+g');
		await expect(h.stage.getByRole('textbox', { name: 'Go to line' })).toBeFocused();
		await h.stage.getByRole('textbox', { name: 'Go to line' }).fill('5');
		await focusDiff(h);
		await press(h, 'Meta+g');
		await expect(h.stage.getByRole('textbox', { name: 'Go to line' })).toBeFocused();
		await expect(h.stage.getByRole('textbox', { name: 'Go to line' })).toHaveAttribute('aria-keyshortcuts', 'Control+G Meta+G');
		await mount(h, { toolbar: false });
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
		await focusDiff(h);
		await press(h, 'Control+g'); // no field: nothing to focus, and no error
		await expect(h.stage.locator('.dv')).toBeFocused();
		// no field when there is nothing to go to
		await mount(h, {}, { old: 'a\n', new: 'a\n' });
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
	});

	test('goto(line, side) and gotoLine drive it from code', async ({ h }) => {
		await mount(h, {}, { old: lines(200), new: lines(200, { 5: 'five' }) }, { bind: ['selection'] });
		expect(await call(h, 'goto', 120, 'new')).toBe(true);
		await expect(selected(h)).toContainText('l120');
		expect(await call(h, 'goto', 5, 'old')).toBe(true);
		await expect(selected(h)).toContainText('l5');
		expect(await call(h, 'goto', 777, 'new')).toBe(false);
		expect(await call(h, 'gotoLine', 7)).toBe(true);
		await expect(selected(h)).toContainText('l7');
		expect(await call(h, 'gotoLine', 8, 'old')).toBe(true);
		expect(await call(h, 'goto', 1)).toBe(true); // without a side it is still a change number
	});
});

test.describe('DiffView: inline-word layout', () => {
	test('each changed line is shown once with removed words struck through and added words marked', async ({ h }) => {
		await mount(h, { layout: 'inline-word' }, { old: 'the quick brown fox\nkeep\n', new: 'the slow brown dog\nkeep\n', collapse: false });
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'inline-word');
		const row = h.stage.locator('tr.row.word');
		await expect(row).toHaveCount(1);
		await expect(row.locator('.code')).toHaveText('the quickslow brown foxdog');
		await expect(row.locator('del.wd')).toHaveText(['quick', 'fox']);
		await expect(row.locator('ins.wi')).toHaveText(['slow', 'dog']);
		expect(await row.locator('del.wd').first().evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('line-through');
		expect(await row.locator('ins.wi').first().evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('underline');
		expect(await row.locator('.no').allInnerTexts()).toEqual(['1', '1']);
		await expect(row.locator('.sym .vh')).toHaveText('changed:');
		await expect(h.stage.locator('tr.row')).toHaveCount(2); // the changed line once, and the context line
		expect(await h.audit()).toEqual([]);
	});

	test('unpaired removals and additions are rows of their own; dissimilar lines are not merged', async ({ h }) => {
		await mount(h, { layout: 'inline-word' }, { old: 'a one\nb two\nc three\n', new: 'a one\nB TWO\n', collapse: false });
		await expect(h.stage.locator('tr.row.word')).toHaveCount(0); // too little in common
		await expect(h.stage.locator('tr.row.del')).toHaveCount(2);
		await expect(h.stage.locator('tr.row.add')).toHaveCount(1);
		await mount(h, { layout: 'inline-word' }, { old: 'x same words here\ngone\n', new: 'x same words there\nnew line\nmore\n', collapse: false });
		await expect(h.stage.locator('tr.row.word')).toHaveCount(1);
		await expect(h.stage.locator('tr.row.del')).toHaveCount(1); // "gone" has nothing similar to pair with... but is paired by position
	});

	test('the layout switch has an Inline choice, reports it and remembers it', async ({ h }) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:iw'));
		await mount(h, {}, { persist: 'iw' });
		await h.stage.getByRole('radio', { name: 'Inline' }).click();
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'inline-word');
		expect((await h.events('layout')).map((e) => e.args[0])).toEqual(['inline-word']);
		expect(await h.page.evaluate(() => localStorage.getItem('truss-code:diff-layout:iw'))).toBe('inline-word');
		await mount(h, {}, { persist: 'iw' });
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', 'inline-word');
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:iw'));
	});

	test('navigation, folds, annotations and highlights work in the inline layout', async ({ h }) => {
		await mount(h, { layout: 'inline-word', annotations: true });
		await focusDiff(h);
		await press(h, 'n');
		await expect(live(h, 'Change 1 of 2')).toBeVisible();
		await expect(h.stage.locator('tr.row[data-active="true"]')).toHaveCount(1);
		await expect(h.stage.locator('tr.row.word[data-active="true"]')).toContainText('500');
		await press(h, 'n');
		await expect(h.stage.locator('tr.row[data-active="true"]')).toHaveCount(2); // one merged row and one added line
		await expect(h.stage.locator('tr.fold')).toHaveCount(2);
		await expect(h.stage.locator('tr.note-row')).toHaveCount(2);
		await expect(h.stage.locator('tr.note-row td').first()).toHaveAttribute('colspan', '4');
	});

	test('granularity=char merges by character, and "line" never merges', async ({ h }) => {
		await mount(h, { layout: 'inline-word', granularity: 'char' }, { old: 'abcd\n', new: 'abXd\n' });
		await expect(h.stage.locator('tr.row.word .code')).toHaveText('abcXd');
		await expect(h.stage.locator('del.wd')).toHaveText('c');
		await mount(h, { layout: 'inline-word', granularity: 'line' }, { old: 'abcd\n', new: 'abXd\n' });
		await expect(h.stage.locator('tr.row.word')).toHaveCount(0);
		await expect(h.stage.locator('tr.row.del, tr.row.add')).toHaveCount(2);
	});

	test('a missing final newline is marked on a merged row too', async ({ h }) => {
		await mount(h, { layout: 'inline-word' }, { old: 'one two', new: 'one three', collapse: false });
		await expect(h.stage.locator('tr.row.word .eof')).toContainText('No newline at end of file');
	});

	test('patches work in the inline layout', async ({ h }) => {
		await mount(h, { source: 'patch', layout: 'inline-word' });
		await expect(h.stage.locator('tr.row.word')).toHaveCount(2);
		await expect(h.stage.locator('tr.fold')).toHaveCount(2);
		await expect(h.stage.locator('tr.hunk')).toHaveCount(2);
	});
});

test.describe('DiffView: rows and tables', () => {
	test('every row of the table has its place in aria-rowindex, folds and hunk headers included', async ({ h }) => {
		await mount(h);
		const total = +(await h.stage.locator('table.tbl').getAttribute('aria-rowcount'))!;
		const idx = await h.stage.locator('tbody tr:not(.pad)').evaluateAll((trs) => trs.map((t) => +t.getAttribute('aria-rowindex')!));
		expect(idx).toEqual(Array.from({ length: total }, (_, i) => i + 1));
	});

	test('rows draw nothing wrapped when virtual and everything when not; pads exist only when virtual', async ({ h }) => {
		await mount(h);
		await expect(h.stage.locator('tr.pad')).toHaveCount(0);
		await mount(h, {}, { virtualize: true });
		await expect(h.stage.locator('tr.pad')).toHaveCount(2);
		await expect(h.stage.locator('tr.pad').first()).toHaveAttribute('aria-hidden', 'true');
		expect(await h.audit()).toEqual([]);
	});

	test('a new diff scrolls back to the top and forgets the find', async ({ h }) => {
		const a = Array.from({ length: 3000 }, (_, i) => `row ${i}`).join('\n') + '\n';
		await mount(h, {}, { old: a, new: a.replace('row 2000\n', 'two thousand\n'), collapse: false, virtualize: true }, { bind: ['new'] });
		await call(h, 'goto', 'last');
		await expect(h.stage.locator('tr.row[data-active="true"]').first()).toBeInViewport();
		expect(await h.stage.locator('.scroll').evaluate((el) => el.scrollTop)).toBeGreaterThan(1000);
		await h.set('new', a.replace('row 10\n', 'ten\n'));
		await expect.poll(() => h.stage.locator('.scroll').evaluate((el) => el.scrollTop)).toBe(0);
	});

	test('a change taller than the view still shows its start', async ({ h }) => {
		const o = Array.from({ length: 400 }, (_, i) => `row ${i}`).join('\n') + '\n';
		const n = Array.from({ length: 400 }, (_, i) => `new ${i}`).join('\n') + '\n';
		await mount(h, {}, { old: lines(300) + o + lines(300), new: lines(300) + n + lines(300), virtualize: true, collapse: false, height: 300 });
		await call(h, 'goto', 'first');
		await expect(h.stage.locator('tr.row[data-active="true"]').first()).toBeInViewport();
	});

	test('the group stays usable at phone width with the toolbar wrapping', async ({ h }) => {
		await mount(h, {}, {}, { width: 360 });
		await expect(h.stage.getByRole('textbox', { name: 'Go to line' })).toBeVisible();
		await expect(h.stage.getByRole('radio', { name: 'Inline' })).toBeVisible();
		expect(await h.stage.locator('.dv').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});
});

test.describe('DiffFiles: the new options', () => {
	test('the layout switch offers Inline, and detectMoves and virtualize reach every file', async ({ h }) => {
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true }, { props: {
			highlight: false, detectMoves: true, virtualize: true,
			files: [{ path: 'm.txt', old: MOVE_OLD, new: MOVE_NEW }, { path: 'b.txt', old: 'a\n', new: 'b\n' }]
		} });
		await expect(h.stage.locator('.df')).toBeVisible();
		await expect(h.stage.locator('section.file[data-path="m.txt"] tr.row.moved')).toHaveCount(6);
		await expect(h.stage.locator('.scroll[data-virtual="true"]')).toHaveCount(2);
		await h.stage.getByRole('radio', { name: 'Inline' }).click();
		await expect(h.stage.locator('table.tbl[data-layout="inline-word"]')).toHaveCount(2);
		await h.page.evaluate(() => localStorage.setItem('truss-code:diff-layout:dfi', 'inline-word'));
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true }, { props: { persist: 'dfi', highlight: false } });
		await expect(h.stage.locator('table.tbl[data-layout="inline-word"]').first()).toBeVisible();
		await h.page.evaluate(() => localStorage.removeItem('truss-code:diff-layout:dfi'));
	});
});
