import { test, expect, type Harness } from './fixtures';

type Props = Record<string, unknown>;
const lines = (...a: string[]) => a.join('\n') + '\n';

const BASE = lines('a', 'b', 'c');
const OURS = lines('a', 'O', 'c');
const THEIRS = lines('a', 'T', 'c');

const mount = async (h: Harness, combo: Props = {}, props?: Props, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none', ...combo }, { ...opts, props });
	await expect(h.stage.locator('.mv')).toBeVisible();
};
/** One conflict (line b) with clean text around it. */
const one = (h: Harness, props: Props = {}, combo: Props = {}) => mount(h, combo, { base: BASE, ours: OURS, theirs: THEIRS, ...props });

const hunks = (h: Harness) => h.stage.locator('tr.hunk');
const status = (h: Harness) => h.stage.getByTestId('status');
const announce = (h: Harness) => h.stage.getByTestId('announce');
const btn = (h: Harness, name: string) => h.stage.getByRole('button', { name, exact: true });
const result = async (h: Harness) => (await h.val('result')) as string;
const resultRows = (h: Harness) => h.stage.locator('.res tr.row');
const press = (h: Harness, key: string) => h.page.keyboard.press(key);
const focusPanes = (h: Harness) => h.stage.getByRole('region', { name: 'Base, ours and theirs' }).focus();

test.describe('layout and content', () => {
	test('base, ours and theirs sit side by side in one scroll container, with the result below', async ({ h }) => {
		await mount(h);
		await expect(h.stage.getByRole('group', { name: 'Merge' })).toBeVisible();
		const heads = h.stage.locator('thead th');
		await expect(heads).toHaveText([/Base/, /Ours/, /Theirs/]);
		await expect(h.stage.locator('.scroll')).toHaveCount(1);
		// the three panes are cells of the same rows, so scrolling one scrolls all and the rows line up
		const row = h.stage.locator('tbody tr.row').first();
		await expect(row.locator('td.code')).toHaveCount(3);
		const tops = await row.locator('td.code').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
		expect(new Set(tops).size).toBe(1);
		const x = await h.stage.locator('thead th').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
		expect(x[0] < x[1] && x[1] < x[2]).toBe(true);
		const result = h.stage.getByRole('region', { name: 'Result' });
		await expect(result).toBeVisible();
		const [top, resTop] = await Promise.all([h.stage.locator('.scroll').boundingBox(), result.boundingBox()]);
		expect(resTop!.y).toBeGreaterThan(top!.y + top!.height - 1);
		expect(await h.audit()).toEqual([]);
	});

	test('the group and tables are named from the path, and each pane has a description for screen readers', async ({ h }) => {
		await one(h, { path: 'src/a.txt' });
		await expect(h.stage.getByRole('group', { name: 'Merge: src/a.txt' })).toBeVisible();
		await expect(h.stage.getByRole('table', { name: 'Versions of src/a.txt' })).toBeVisible();
		await expect(h.stage.getByRole('table', { name: 'Merged src/a.txt' })).toBeVisible();
		for (const [i, text] of [[0, /Base: the common ancestor, 3 lines/], [1, /Ours: 3 lines.*changed.*conflict/], [2, /Theirs: 3 lines/]] as const) {
			const th = h.stage.locator('thead th').nth(i);
			const id = await th.getAttribute('aria-describedby');
			await expect(h.stage.locator(`[id="${id}"]`)).toHaveText(text);
		}
		await mount(h);
		await expect(h.stage.getByRole('table', { name: 'Versions' })).toBeVisible();
		await expect(h.stage.getByRole('table', { name: 'Merged result' })).toBeVisible();
		// the key help is exposed as the description of the group
		const help = await h.stage.locator('.mv').getAttribute('aria-describedby');
		await expect(h.stage.locator(`[id="${help}"]`)).toContainText('Press n or F7');
	});

	test('a single line pane is described in the singular; labels rename the sides', async ({ h }) => {
		await mount(h, {}, { base: 'x\n', ours: 'y\n', theirs: 'z\n', labels: { base: 'Ancestor', ours: 'main', theirs: 'feature' } });
		await expect(h.stage.locator('thead th')).toHaveText([/Ancestor/, /main/, /feature/]);
		await expect(h.stage.locator('thead th').nth(1).locator('.vh')).toContainText('main: 1 line.');
		expect(await result(h)).toBe('<<<<<<< main\ny\n||||||| Ancestor\nx\n=======\nz\n>>>>>>> feature\n');
	});

	test('conflicts and merged changes carry symbols and text, not only colour', async ({ h }) => {
		await mount(h);
		const cf = h.stage.locator('tbody td.sym[data-s="!"]').first();
		await expect(cf).toContainText('!');
		await expect(cf.locator('.vh')).toHaveText('conflict:');
		const ch = h.stage.locator('tbody td.sym[data-s="~"]').first();
		await expect(ch).toContainText('~');
		await expect(ch.locator('.vh')).toHaveText('changed:');
		// the heading of an open conflict says so in words
		await expect(h.stage.getByTestId('hunk-state').first()).toContainText('Conflict 1 of 3: unresolved');
		// stable lines have no marker; a one-sided change marks only its own side
		await expect(h.stage.locator('tbody td.sym:not([data-s="!"]):not([data-s="~"])').first()).toHaveText('');
		await mount(h, {}, { base: 'a\nb\nc\nd\n', ours: 'a\nB\nc\nd\n', theirs: 'a\nb\nc\nD\n' });
		expect(await h.stage.locator('tbody td.sym[data-s="~"]').count()).toBe(2);
		const own = await h.stage.locator('tbody tr.row').nth(1).locator('td.sym').evaluateAll((els) => els.map((e) => e.getAttribute('data-s')));
		expect(own).toEqual(['', '~', '']);
		const rest = await h.stage.locator('tbody tr.row').nth(3).locator('td.sym').evaluateAll((els) => els.map((e) => e.getAttribute('data-s')));
		expect(rest).toEqual(['', '', '~']);
	});

	test('rows of the shorter side are padded with empty filler cells so the panes stay aligned', async ({ h }) => {
		await one(h, { ours: lines('a', 'O1', 'O2', 'O3', 'c') });
		const rows = h.stage.locator('.scroll tbody tr.row');
		await expect(rows).toHaveCount(5);
		await expect(h.stage.locator('.scroll td.code.filler')).toHaveCount(4); // base and theirs have one line where ours has three
		const filler = h.stage.locator('tr.row').nth(2).locator('td.code').first();
		await expect(filler).toHaveClass(/filler/);
		await expect(filler).toHaveText('');
	});

	test('line numbers are those of each document', async ({ h }) => {
		await one(h, { ours: lines('new', 'a', 'O', 'c'), theirs: lines('a', 'T', 'c') });
		const first = h.stage.locator('tbody tr.row').first();
		expect(await first.locator('td.no').allInnerTexts()).toEqual(['', '1', '']);
		const conflict = h.stage.locator('tbody tr.row[data-conflict="1"]').first();
		expect(await conflict.locator('td.no').allInnerTexts()).toEqual(['2', '3', '2']);
	});

	test('a missing final newline is shown on the line, in the panes and in the result', async ({ h }) => {
		await mount(h, {}, { base: 'a\nb', ours: 'a\nB', theirs: 'a\nb' });
		await expect(h.stage.locator('.scroll .eof')).toHaveCount(3); // base, ours and theirs all end without a line ending
		await expect(h.stage.locator('.res .eof')).toHaveCount(1);
		expect(await result(h)).toBe('a\nB');
	});

	test('an identical change on both sides is applied once and marked in the result as coming from both', async ({ h }) => {
		await mount(h, {}, { base: lines('a', 'b', 'c'), ours: lines('a', 'B', 'c'), theirs: lines('a', 'B', 'c') });
		await expect(status(h)).toHaveText('No conflicts');
		expect(await result(h)).toBe(lines('a', 'B', 'c'));
		await expect(h.stage.locator('.res tr[data-kind="auto"] .vh')).toHaveText('merged from both sides:');
		expect(await h.stage.locator('.scroll td.sym[data-s="~"]').count()).toBe(2);
	});

	test('no conflicts: the changes are merged, status says so and nothing can be navigated', async ({ h }) => {
		await mount(h, { sample: 'clean' });
		await expect(status(h)).toHaveText('No conflicts');
		await expect(hunks(h)).toHaveCount(0);
		await expect(btn(h, 'Next conflict')).toBeDisabled();
		await expect(btn(h, 'Previous conflict')).toBeDisabled();
		const r = await result(h);
		expect(r).toContain("'Hi'");
		expect(r).toContain('retries = 5');
		expect(r).not.toContain('<<<<<<<');
		expect(await h.val('conflicts')).toBe(0);
		await focusPanes(h);
		await press(h, 'n');
		await press(h, 'p');
		await expect(announce(h)).toHaveText('');
		expect(await h.page.evaluate(() => (window as any).__h.call('goto', 0))).toBe(false);
		expect(await h.audit()).toEqual([]);
	});

	test('empty files: nothing to show', async ({ h }) => {
		await mount(h, { sample: 'empty' });
		await expect(h.stage.getByText('The result is empty.')).toBeVisible();
		await expect(status(h)).toHaveText('No conflicts');
		expect(await result(h)).toBe('');
		await mount(h, {}, { base: '', ours: 'x\n', theirs: 'y\n' });
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		await expect(h.stage.locator('.scroll td.code.filler')).toHaveCount(1);
	});

	test('the result shows markers while conflicts remain and marks merged and resolved text', async ({ h }) => {
		await mount(h);
		expect(await h.val('conflicts')).toBe(3);
		const r = await result(h);
		expect(r.match(/^<<<<<<< Ours$/gm)).toHaveLength(3);
		expect(r).toContain('||||||| Base');
		expect(r).toContain('>>>>>>> Theirs');
		await expect(h.stage.locator('.res tr[data-kind="marker"]')).toHaveCount(12);
		await expect(h.stage.locator('.res tr[data-kind="marker"] .sym').first()).toContainText('!');
		await expect(h.stage.locator('.res tr[data-kind="marker"] .sym .vh').first()).toHaveText('conflict marker:');
		await expect(h.stage.locator('.res tr[data-kind="open"] .vh').first()).toHaveText('unresolved conflict:');
		await expect(h.stage.locator('.res tr[data-kind="auto"] .vh').first()).toHaveText(/merged from (ours|theirs):/);
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect(h.stage.locator('.res tr[data-kind="done"] .vh').first()).toHaveText('resolved with ours:');
	});
});

test.describe('resolving', () => {
	test('each conflict has the five actions, Edit and a number in every name', async ({ h }) => {
		await mount(h);
		await expect(hunks(h)).toHaveCount(3);
		for (const n of [1, 2, 3]) {
			for (const a of ['Accept ours', 'Accept theirs', 'Accept both (ours then theirs)', 'Accept both (theirs then ours)', 'Accept base', 'Edit']) {
				await expect(btn(h, `${a} (conflict ${n})`)).toBeVisible();
			}
			await expect(h.stage.getByRole('group', { name: `Actions for conflict ${n}` })).toBeVisible();
		}
		await expect(btn(h, 'Reset (conflict 1)')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});

	for (const [name, choice, expected] of [
		['Accept ours', 'ours', lines('a', 'O', 'c')],
		['Accept theirs', 'theirs', lines('a', 'T', 'c')],
		['Accept both (ours then theirs)', 'both (ours then theirs)', lines('a', 'O', 'T', 'c')],
		['Accept both (theirs then ours)', 'both (theirs then ours)', lines('a', 'T', 'O', 'c')],
		['Accept base', 'base', lines('a', 'b', 'c')]
	] as const) {
		test(`${name} puts the right lines into the result and says which choice was taken`, async ({ h }) => {
			await one(h);
			expect(await result(h)).toContain('<<<<<<< Ours');
			await btn(h, `${name} (conflict 1)`).click();
			expect(await result(h)).toBe(expected);
			await expect(status(h)).toHaveText('1 of 1 conflict resolved');
			await expect(status(h)).toHaveAttribute('data-done', 'true');
			await expect(h.stage.getByTestId('hunk-state')).toHaveText(new RegExp(`✓ Conflict 1 of 1: resolved with ${choice.replace(/[()]/g, '\\$&')}`));
			await expect(btn(h, `${name} (conflict 1)`)).toHaveAttribute('aria-pressed', 'true');
			await expect(btn(h, 'Edit (conflict 1)')).toHaveAttribute('aria-pressed', 'false');
			await expect(announce(h)).toHaveText(`Conflict 1 resolved with ${choice}. All 1 conflict resolved.`);
			expect(await h.val('conflicts')).toBe(1);
		});
	}

	test('onresolve reports the result and the counts on every change; Reset puts the conflict back', async ({ h }) => {
		await mount(h);
		const last = async () => (await h.events('resolve')).at(-1)!.args[0] as { result: string; resolved: number; conflicts: number };
		expect(await last()).toMatchObject({ resolved: 0, conflicts: 3 });
		await btn(h, 'Accept theirs (conflict 2)').click();
		await expect(status(h)).toHaveText('1 of 3 conflicts resolved');
		expect(await last()).toMatchObject({ resolved: 1, conflicts: 3 });
		expect((await last()).result).toBe(await result(h));
		await btn(h, 'Accept ours (conflict 1)').click();
		await btn(h, 'Accept base (conflict 3)').click();
		await expect(status(h)).toHaveText('3 of 3 conflicts resolved');
		expect(await last()).toMatchObject({ resolved: 3, conflicts: 3 });
		expect(await result(h)).not.toContain('<<<<<<<');
		await btn(h, 'Reset (conflict 2)').click();
		await expect(status(h)).toHaveText('2 of 3 conflicts resolved');
		await expect(announce(h)).toHaveText('Conflict 2 reset. 2 of 3 conflicts resolved.');
		expect(await last()).toMatchObject({ resolved: 2, conflicts: 3 });
		expect(await result(h)).toContain('<<<<<<< Ours');
		await expect(btn(h, 'Reset (conflict 2)')).toHaveCount(0);
		await expect(h.stage.getByTestId('hunk-state').nth(1)).toContainText('unresolved');
	});

	test('changing a choice replaces the earlier one', async ({ h }) => {
		await one(h);
		await btn(h, 'Accept ours (conflict 1)').click();
		await btn(h, 'Accept theirs (conflict 1)').click();
		expect(await result(h)).toBe(lines('a', 'T', 'c'));
		await expect(btn(h, 'Accept ours (conflict 1)')).toHaveAttribute('aria-pressed', 'false');
		await expect(status(h)).toHaveText('1 of 1 conflict resolved');
	});

	test('choices are kept while the inputs stay, and dropped when they change', async ({ h }) => {
		await mount(h, {}, { base: BASE, ours: OURS, theirs: THEIRS }, { bind: ['ours'] });
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect(status(h)).toHaveText('1 of 1 conflict resolved');
		await h.set('ours', lines('a', 'O2', 'c'));
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		expect(await result(h)).toContain('O2');
		await expect(announce(h)).toHaveText('');
	});

	test('the keyboard operates every action', async ({ h }) => {
		await one(h);
		const b = btn(h, 'Accept both (theirs then ours) (conflict 1)');
		await b.focus();
		await press(h, 'Enter');
		expect(await result(h)).toBe(lines('a', 'T', 'O', 'c'));
		await btn(h, 'Reset (conflict 1)').focus();
		await press(h, 'Space');
		expect(await result(h)).toContain('<<<<<<<');
	});
});

test.describe('editing a conflict', () => {
	const box = (h: Harness, n = 1) => h.stage.getByRole('textbox', { name: `Custom resolution for conflict ${n}` });

	test('Edit opens a textarea with our version; Apply uses the text as the resolution', async ({ h }) => {
		await one(h);
		await btn(h, 'Edit (conflict 1)').click();
		await expect(box(h)).toBeFocused();
		await expect(box(h)).toHaveValue('O');
		await box(h).fill('custom one\ncustom two');
		await btn(h, 'Apply (conflict 1)').click();
		await expect(box(h)).toHaveCount(0);
		expect(await result(h)).toBe(lines('a', 'custom one', 'custom two', 'c'));
		await expect(h.stage.getByTestId('hunk-state')).toContainText('resolved with a custom edit');
		await expect(btn(h, 'Edit (conflict 1)')).toHaveAttribute('aria-pressed', 'true');
		await expect(status(h)).toHaveText('1 of 1 conflict resolved');
		expect(await h.audit()).toEqual([]);
	});

	test('editing a resolved conflict starts from its current text; an empty text deletes the lines', async ({ h }) => {
		await one(h);
		await btn(h, 'Accept both (ours then theirs) (conflict 1)').click();
		await btn(h, 'Edit (conflict 1)').click();
		await expect(box(h)).toHaveValue('O\nT');
		await box(h).fill('');
		await btn(h, 'Apply (conflict 1)').click();
		expect(await result(h)).toBe(lines('a', 'c'));
	});

	test('Cancel and Escape close the editor without a change; Escape returns focus to Edit', async ({ h }) => {
		await one(h);
		await btn(h, 'Edit (conflict 1)').click();
		await box(h).fill('discarded');
		await btn(h, 'Cancel edit (conflict 1)').click();
		await expect(box(h)).toHaveCount(0);
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		await btn(h, 'Edit (conflict 1)').click();
		await expect(box(h)).toHaveValue('O');
		await press(h, 'Escape');
		await expect(box(h)).toHaveCount(0);
		await expect(btn(h, 'Edit (conflict 1)')).toBeFocused();
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		// any other key stays in the textarea
		await btn(h, 'Edit (conflict 1)').click();
		await press(h, 'x');
		await expect(box(h)).toHaveValue('Ox');
	});

	test('typing n or p in the textarea does not move between conflicts', async ({ h }) => {
		await mount(h);
		await btn(h, 'Edit (conflict 1)').click();
		await box(h).fill('');
		await press(h, 'n');
		await press(h, 'p');
		await expect(box(h)).toHaveValue('np');
		await expect(announce(h)).toHaveText('');
	});

	test('the textarea grows with its text and custom text follows the CRLF of the file', async ({ h }) => {
		const c = (s: string) => s.replace(/\n/g, '\r\n');
		await mount(h, {}, { base: c(BASE), ours: c(OURS), theirs: c(THEIRS) });
		expect(await result(h)).toContain('<<<<<<< Ours\r\n');
		await btn(h, 'Edit (conflict 1)').click();
		await box(h).fill('1\n2\n3\n4\n5\n6');
		expect(await box(h).getAttribute('rows')).toBe('6');
		await btn(h, 'Apply (conflict 1)').click();
		expect(await result(h)).toBe(c(lines('a', '1', '2', '3', '4', '5', '6', 'c')));
		// a text that already ends in a line ending is kept as it is
		await btn(h, 'Edit (conflict 1)').click();
		await box(h).fill('x\n');
		await btn(h, 'Apply (conflict 1)').click();
		expect(await result(h)).toBe(c(lines('a', 'x', 'c')));
	});
});

test.describe('navigation', () => {
	test('n and p move between conflicts, F7 and Shift+F7 do the same, and it wraps around', async ({ h }) => {
		await mount(h);
		await focusPanes(h);
		const active = h.stage.locator('tr.hunk[data-active="true"]');
		await expect(active).toHaveCount(0);
		await press(h, 'n');
		await expect(active).toHaveAttribute('data-conflict', '1');
		await expect(announce(h)).toHaveText(/^Conflict 1 of 3: unresolved\. Ours has \d+ lines?, Theirs has \d+ lines?\.$/);
		await press(h, 'F7');
		await expect(active).toHaveAttribute('data-conflict', '2');
		await press(h, 'n');
		await expect(active).toHaveAttribute('data-conflict', '3');
		await press(h, 'n');
		await expect(active).toHaveAttribute('data-conflict', '1');
		await press(h, 'p');
		await expect(active).toHaveAttribute('data-conflict', '3');
		await press(h, 'Shift+F7');
		await expect(active).toHaveAttribute('data-conflict', '2');
		await press(h, 'p');
		await press(h, 'p');
		await expect(active).toHaveAttribute('data-conflict', '3');
		// the rows of the active conflict are marked, in the result too
		await expect(h.stage.locator('tbody tr.row[data-active="true"]').first()).toHaveAttribute('data-conflict', '3');
		await expect(h.stage.locator('.res tr[data-active="true"]').first()).toBeVisible();
	});

	test('p before any navigation goes to the last conflict; the buttons work too', async ({ h }) => {
		await mount(h);
		await btn(h, 'Previous conflict').click();
		await expect(announce(h)).toContainText('Conflict 3 of 3');
		await btn(h, 'Next conflict').click();
		await expect(announce(h)).toContainText('Conflict 1 of 3');
		await btn(h, 'Next conflict').click();
		await expect(announce(h)).toContainText('Conflict 2 of 3');
	});

	test('keys work from the buttons inside, are ignored with modifiers, and the active conflict is scrolled into view', async ({ h }) => {
		await mount(h, {}, { base: lines(...Array.from({ length: 80 }, (_, i) => `l${i}`)), ours: lines(...Array.from({ length: 80 }, (_, i) => (i === 70 ? 'ours70' : `l${i}`))), theirs: lines(...Array.from({ length: 80 }, (_, i) => (i === 70 ? 'theirs70' : `l${i}`))) });
		await btn(h, 'Accept base (conflict 1)').focus();
		await press(h, 'Control+n');
		await expect(announce(h)).toHaveText('');
		await press(h, 'n');
		await expect(announce(h)).toContainText('Conflict 1 of 1');
		await expect.poll(() => h.stage.locator('tr.hunk').evaluate((el) => { const s = el.closest('.scroll')!.getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.top >= s.top - 1 && r.bottom <= s.bottom + 1; })).toBe(true);
		// the conflict text of a resolved conflict is announced as resolved
		await btn(h, 'Accept theirs (conflict 1)').click();
		await press(h, 'p');
		await expect(announce(h)).toContainText('Conflict 1 of 1: resolved with theirs.');
	});

	test('the exported methods next, prev and goto', async ({ h }) => {
		await mount(h);
		const call = (m: string, ...a: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [m, a] as const);
		const active = h.stage.locator('tr.hunk[data-active="true"]');
		await call('next');
		await expect(active).toHaveAttribute('data-conflict', '1');
		await call('prev');
		await expect(active).toHaveAttribute('data-conflict', '3');
		expect(await call('goto', 'first')).toBe(true);
		await expect(active).toHaveAttribute('data-conflict', '1');
		expect(await call('goto', 'last')).toBe(true);
		await expect(active).toHaveAttribute('data-conflict', '3');
		expect(await call('goto', 1)).toBe(true);
		await expect(active).toHaveAttribute('data-conflict', '2');
		await call('goto', 99);
		await expect(active).toHaveAttribute('data-conflict', '3');
		await call('goto', -4);
		await expect(active).toHaveAttribute('data-conflict', '1');
	});

	test('the status is a live region and announcements are polite', async ({ h }) => {
		await one(h);
		await expect(status(h)).toHaveAttribute('role', 'status');
		await expect(announce(h)).toHaveAttribute('aria-live', 'polite');
	});
});

test.describe('narrow screens and themes', () => {
	test('narrow: one pane at a time with a pane switch, and a Result pane', async ({ h }) => {
		await mount(h, { narrow: true });
		const tabs = h.stage.getByRole('radiogroup', { name: 'Merge pane' });
		await expect(tabs).toBeVisible();
		const table = h.stage.getByRole('table', { name: 'Versions' });
		await expect(table).toHaveAttribute('data-show', 'ours');
		await expect(h.stage.locator('td.code[data-col="ours"]').first()).toBeVisible();
		await expect(h.stage.locator('td.code[data-col="theirs"]').first()).toBeHidden();
		await expect(h.stage.locator('td.code[data-col="base"]').first()).toBeHidden();
		await expect(h.stage.getByRole('region', { name: 'Result' })).toHaveCount(0);
		// the conflict actions stay available in every pane
		await expect(btn(h, 'Accept ours (conflict 1)')).toBeVisible();
		await tabs.getByText('Theirs').click();
		await expect(table).toHaveAttribute('data-show', 'theirs');
		await expect(h.stage.locator('td.code[data-col="theirs"]').first()).toBeVisible();
		await tabs.getByText('Base').click();
		await expect(table).toHaveAttribute('data-show', 'base');
		await expect(h.stage.locator('td.code[data-col="base"]').first()).toBeVisible();
		await tabs.getByText('Result').click();
		await expect(h.stage.getByRole('region', { name: 'Result' })).toBeVisible();
		await expect(table).toHaveCount(0);
		await expect(h.stage.locator('.res')).toContainText('<<<<<<< Ours');
		expect(await h.stage.evaluate((el) => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		expect(await h.audit()).toEqual([]);
	});

	test('narrow: moving to a conflict leaves the Result pane for the panes', async ({ h }) => {
		await mount(h, { narrow: true });
		await h.stage.getByRole('radiogroup', { name: 'Merge pane' }).getByText('Result').click();
		await btn(h, 'Next conflict').click();
		await expect(h.stage.getByRole('table', { name: 'Versions' })).toHaveAttribute('data-show', 'ours');
		await expect(announce(h)).toContainText('Conflict 1 of 3');
	});

	test('the layout follows the width of the component', async ({ h }) => {
		await mount(h);
		await expect(h.stage.locator('.mv')).toHaveAttribute('data-narrow', 'false');
		await h.stage.evaluate((el) => { (el.firstElementChild as HTMLElement).style.width = '400px'; });
		await expect(h.stage.locator('.mv')).toHaveAttribute('data-narrow', 'true');
		await expect(h.stage.getByRole('radiogroup', { name: 'Merge pane' })).toBeVisible();
		await h.stage.evaluate((el) => { (el.firstElementChild as HTMLElement).style.width = '960px'; });
		await expect(h.stage.locator('.mv')).toHaveAttribute('data-narrow', 'false');
		await expect(h.stage.getByRole('radiogroup', { name: 'Merge pane' })).toHaveCount(0);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`${theme} theme: conflict and merged rows are tinted and the text keeps its contrast`, async ({ h }) => {
			await mount(h, { theme, language: 'ts' });
			const bg = (sel: string) => h.stage.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
			const plain = await bg('.mv'); // unmarked cells are transparent: the component's own background shows
			const conflict = await bg('td.code[data-s="!"]');
			const changed = await bg('td.code[data-s="~"]');
			expect(new Set([plain, conflict, changed]).size).toBe(3);
			// computed colours may come back as color(srgb ...) or oklab(...): let a canvas turn them into pixels
			const rgb = (c: string) => h.page.evaluate((css) => { const x = document.createElement('canvas').getContext('2d')!; x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }, c);
			const lum = async (c: string) => { const [r, g, b] = (await rgb(c)).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
			const fg = await h.stage.locator('td.code[data-s="!"]').first().evaluate((el) => getComputedStyle(el).color);
			for (const b of [conflict, changed, plain]) {
				const [a, c] = [await lum(fg), await lum(b)].sort((x, y) => y - x);
				expect((a + 0.05) / (c + 0.05)).toBeGreaterThanOrEqual(4.5);
			}
			expect(await h.audit()).toEqual([]);
		});
	}
});

test.describe('syntax colours', () => {
	test('known languages are coloured in the panes and the result, and stay plain without', async ({ h }) => {
		await mount(h, { language: 'ts' });
		await expect(h.stage.locator('tbody td.code .s-keyword').first()).toBeVisible({ timeout: 15000 });
		await expect(h.stage.locator('.res td.code .s-keyword').first()).toBeVisible();
		// the result is coloured again after a change
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect(h.stage.locator('.res td.code .s-keyword').first()).toBeVisible();
		await mount(h, { language: 'none' });
		await h.settle(400);
		await expect(h.stage.locator('td.code [class^="s-"]')).toHaveCount(0);
		await mount(h, {}, { path: 'a.ts', highlight: false, language: undefined });
		await h.settle(400);
		await expect(h.stage.locator('td.code [class^="s-"]')).toHaveCount(0);
	});

	test('an explicit language wins over the path; plaintext stays uncoloured', async ({ h }) => {
		await mount(h, { language: 'none' }, { path: 'notes.txt', language: 'plaintext', base: 'const a = 1;\n', ours: 'const a = 2;\n', theirs: 'const a = 3;\n' });
		await h.settle(300);
		await expect(h.stage.locator('td.code [class^="s-"]')).toHaveCount(0);
		await mount(h, { language: 'none' }, { path: 'notes.txt', language: 'typescript', base: 'const a = 1;\n', ours: 'const a = 2;\n', theirs: 'const a = 3;\n' });
		await expect(h.stage.locator('tbody td.code .s-keyword').first()).toBeVisible({ timeout: 15000 });
	});
});

test.describe('load', () => {
	const TEXTS = `{ base: 'a\\nb\\nc\\n', ours: 'a\\nO\\nc\\n', theirs: 'a\\nT\\nc\\n' }`;
	const mountLoad = async (h: Harness, load: string, props: Props = {}) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__gate = {};
			w.calls = [];
			w.gate = (k: string) => new Promise((resolve, reject) => { w.__gate[k] = { resolve, reject }; });
		});
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none' }, { props: { base: undefined, ours: undefined, theirs: undefined, ...props }, fns: { load } });
		await expect(h.stage.locator('.mv')).toBeVisible();
	};
	const gateLoad = `() => (side) => { window.calls.push(side); return window.gate(side); }`;
	const release = (h: Harness, key: string, how: 'ok' | 'fail', v?: unknown) =>
		h.page.evaluate(([k, w, x]) => (window as any).__gate[k][w === 'ok' ? 'resolve' : 'reject'](x), [key, how, v] as const);

	test('missing sides are fetched together, the view is busy until they arrive, then it merges', async ({ h }) => {
		await mountLoad(h, gateLoad);
		await expect(status(h)).toHaveText('Loading...');
		await expect(h.stage.locator('.mv')).toHaveAttribute('aria-busy', 'true');
		expect(await h.page.evaluate(() => (window as any).calls)).toEqual(['base', 'ours', 'theirs']);
		await release(h, 'base', 'ok', BASE);
		await release(h, 'ours', 'ok', OURS);
		await expect(status(h)).toHaveText('Loading...');
		await release(h, 'theirs', 'ok', THEIRS);
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		await expect(h.stage.locator('.mv')).not.toHaveAttribute('aria-busy');
		await expect(hunks(h)).toHaveCount(1);
		expect(await h.events('resolve')).toHaveLength(1);
	});

	test('a side passed as a prop is not fetched', async ({ h }) => {
		await mountLoad(h, `() => async (side) => { window.calls.push(side); return (${TEXTS})[side]; }`, { base: BASE });
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		expect(await h.page.evaluate(() => (window as any).calls)).toEqual(['ours', 'theirs']);
	});

	test('with every side given load is never called', async ({ h }) => {
		await mountLoad(h, gateLoad, { base: BASE, ours: OURS, theirs: THEIRS });
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		expect(await h.page.evaluate(() => (window as any).calls)).toEqual([]);
	});

	test('a rejection shows the error; Retry loads again', async ({ h }) => {
		await mountLoad(h, gateLoad);
		await release(h, 'base', 'fail', new Error('no base'));
		await release(h, 'ours', 'ok', OURS);
		await release(h, 'theirs', 'ok', THEIRS);
		await expect(h.stage.getByTestId('load-error')).toContainText('Could not load the files: no base');
		await h.page.evaluate(() => { (window as any).calls = []; });
		await h.stage.getByTestId('load-retry').click();
		await expect(h.stage.getByTestId('load-error')).toHaveCount(0);
		await expect(status(h)).toHaveText('Loading...');
		await release(h, 'base', 'ok', BASE);
		await release(h, 'ours', 'ok', OURS);
		await release(h, 'theirs', 'ok', THEIRS);
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
	});

	test('a non-Error rejection is shown as text', async ({ h }) => {
		await mountLoad(h, `() => async () => { throw 'denied'; }`);
		await expect(h.stage.getByTestId('load-error')).toContainText('denied');
	});

	test('conflicts can be resolved in a loaded merge', async ({ h }) => {
		await mountLoad(h, `() => async (side) => (${TEXTS})[side]`);
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect.poll(() => result(h)).toBe(OURS);
	});
});

test.describe('loadAll (#153)', () => {
	const mountAll = async (h: Harness, fn: string, props: Props = {}) => {
		await h.page.evaluate(() => { (window as any).calls = 0; });
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none' }, { props: { base: undefined, ours: undefined, theirs: undefined, ...props }, fns: { loadAll: fn } });
		await expect(h.stage.locator('.mv')).toBeVisible();
	};
	const ALL = `() => async () => { window.calls++; return { base: 'a\\nb\\nc\\n', ours: 'a\\nO\\nc\\n', theirs: 'a\\nT\\nc\\n' }; }`;

	test('one request fetches all three sides', async ({ h }) => {
		await mountAll(h, ALL);
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		expect(await h.page.evaluate(() => (window as any).calls)).toBe(1);
		await btn(h, 'Accept theirs (conflict 1)').click();
		await expect.poll(() => result(h)).toBe(THEIRS);
	});

	test('a side passed as a prop wins over the loaded one; a rejection can be retried', async ({ h }) => {
		await mountAll(h, ALL, { ours: lines('a', 'mine', 'c') });
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect.poll(() => result(h)).toBe(lines('a', 'mine', 'c'));
		await mountAll(h, `() => async () => { window.calls++; throw new Error('boom'); }`);
		await expect(h.stage.getByTestId('load-error')).toContainText('boom');
		await h.stage.getByTestId('load-retry').click();
		await expect.poll(() => h.page.evaluate(() => (window as any).calls)).toBe(2);
	});

	test('loadAll wins over load', async ({ h }) => {
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none' }, { props: { base: undefined, ours: undefined, theirs: undefined }, fns: { loadAll: ALL, load: `() => async () => { throw new Error('per-side'); }` } });
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
	});
});

test.describe('height, rest attributes, allResolved, delete and binary (#153)', () => {
	type State = { result: string; resolved: number; conflicts: number; allResolved: boolean; resolution?: { kind: string; text?: string; side?: string } };
	const last = async (h: Harness) => (await h.events('resolve')).at(-1)!.args[0] as State;
	const big = lines(...Array.from({ length: 80 }, (_, i) => `line ${i}`));
	const heights = (h: Harness) => h.stage.evaluate((st) => {
		const q = (s: string) => st.querySelector<HTMLElement>(s)!;
		return { root: q('.mv').getBoundingClientRect().height, scroll: q('.scroll').getBoundingClientRect().height, scrollFull: q('.scroll').scrollHeight, result: q('.result').getBoundingClientRect().height, resultFull: q('.result').scrollHeight };
	});

	test('by default the panes are capped (28rem and 20rem) and scroll', async ({ h }) => {
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n' });
		const d = await heights(h);
		expect(d.scroll).toBeLessThanOrEqual(448 + 1);
		expect(d.result).toBeLessThanOrEqual(320 + 1);
		expect(d.scrollFull).toBeGreaterThan(d.scroll);
		await expect(h.stage.locator('.mv')).toHaveAttribute('data-height', 'capped');
	});

	test('height="auto" grows with the content: no pane scrolls', async ({ h }) => {
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', height: 'auto' });
		const d = await heights(h);
		expect(d.scroll).toBeGreaterThan(449);
		expect(d.scrollFull).toBeLessThanOrEqual(d.scroll + 1);
		expect(d.result).toBeGreaterThan(321);
		expect(d.resultFull).toBeLessThanOrEqual(d.result + 1);
	});

	test('a length (string or pixels) fixes the height; the panes scroll inside it', async ({ h }) => {
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', height: '600px' });
		const d = await heights(h);
		expect(Math.round(d.root)).toBe(600);
		expect(d.scrollFull).toBeGreaterThan(d.scroll);
		expect(d.scroll + d.result).toBeLessThanOrEqual(600);
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', height: 300 });
		expect(Math.round((await heights(h)).root)).toBe(300);
	});

	test('height="fill" takes the height of its parent', async ({ h }) => {
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', height: 'fill', boxHeight: '700px' });
		const d = await heights(h);
		// the wrapper is 700px tall with 8px padding
		expect(Math.round(d.root)).toBe(684);
		expect(d.scroll + d.result).toBeGreaterThan(550);
		expect(d.scroll + d.result).toBeLessThanOrEqual(684);
	});

	test('rest attributes, class and style reach the root', async ({ h }) => {
		await one(h, { 'data-testid': 'merge', class: 'extra', style: 'outline: 1px solid red', id: 'mv1' });
		const root = h.stage.getByTestId('merge');
		await expect(root).toHaveClass(/mv/);
		await expect(root).toHaveClass(/extra/);
		await expect(root).toHaveAttribute('id', 'mv1');
		await expect(root).toHaveCSS('outline-style', 'solid');
		await expect(root).toHaveAttribute('role', 'group');
	});

	test('onresolve reports allResolved and the text resolution', async ({ h }) => {
		await one(h);
		expect(await last(h)).toMatchObject({ allResolved: false, resolution: { kind: 'text' }, conflicts: 1, resolved: 0 });
		await btn(h, 'Accept ours (conflict 1)').click();
		await expect.poll(async () => (await last(h)).allResolved).toBe(true);
		expect((await last(h)).resolution).toEqual({ kind: 'text', text: OURS });
		await btn(h, 'Reset (conflict 1)').click();
		await expect.poll(async () => (await last(h)).allResolved).toBe(false);
		await mount(h, {}, { base: BASE, ours: BASE, theirs: THEIRS });
		expect(await last(h)).toMatchObject({ allResolved: true, conflicts: 0 });
	});

	test('deletable: Delete file resolves the file to a deletion, and toggles back', async ({ h }) => {
		await one(h, { deletable: true });
		const del = h.stage.getByTestId('delete-file');
		await expect(del).toHaveAttribute('aria-pressed', 'false');
		await del.click();
		await expect(del).toHaveAttribute('aria-pressed', 'true');
		await expect(status(h)).toHaveText('The file will be deleted');
		await expect(status(h)).toHaveAttribute('data-done', 'true');
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'delete' });
		expect((await last(h)).allResolved).toBe(true);
		await del.click();
		await expect(status(h)).toHaveText('0 of 1 conflict resolved');
		expect((await last(h)).resolution).toMatchObject({ kind: 'text' });
		await one(h);
		await expect(h.stage.getByTestId('delete-file')).toHaveCount(0);
	});

	test('binary: keep ours, keep theirs or delete; no diff is drawn', async ({ h }) => {
		await mount(h, {}, { base: 'h0', ours: 'h1', theirs: 'h2', binary: true });
		await expect(h.stage.getByTestId('binary')).toBeVisible();
		await expect(h.stage.locator('table')).toHaveCount(0);
		await expect(status(h)).toHaveText('Binary file: choose a version');
		expect(await last(h)).toEqual({ result: '', resolved: 0, conflicts: 1, allResolved: false, resolution: undefined });
		await h.stage.getByTestId('keep-ours').click();
		await expect(status(h)).toHaveText('Keeping ours');
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'keep', side: 'ours' });
		expect((await last(h)).allResolved).toBe(true);
		await h.stage.getByTestId('keep-theirs').click();
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'keep', side: 'theirs' });
		await h.stage.getByTestId('delete-file').click();
		await expect(status(h)).toHaveText('The file will be deleted');
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'delete' });
		await h.stage.getByTestId('delete-file').click();
		await expect.poll(async () => (await last(h)).allResolved).toBe(false);
		expect(await h.audit()).toEqual([]);
	});

	test('height="auto" is not squeezed by a clipping flex column parent', async ({ h }) => {
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', height: 'auto', boxHeight: '300px', flexColumn: true });
		await expect(h.stage.locator('.mv')).toHaveCSS('flex-shrink', '0');
		const d = await heights(h);
		expect(d.root).toBeGreaterThan(500);
		expect(Math.round(d.scroll)).toBe(Math.round(d.scrollFull));
		// the other modes keep shrinking (they fill or cap themselves)
		await mount(h, {}, { base: big, ours: big + 'x\n', theirs: big + 'y\n', boxHeight: '300px', flexColumn: true });
		await expect(h.stage.locator('.mv')).toHaveCSS('flex-shrink', '1');
	});

	test('binary: deletable={false} hides Delete file', async ({ h }) => {
		await mount(h, {}, { base: 'h0', ours: 'h1', theirs: 'h2', binary: true, deletable: false });
		await expect(h.stage.getByTestId('keep-ours')).toBeVisible();
		await expect(h.stage.getByTestId('delete-file')).toHaveCount(0);
		await h.stage.getByTestId('keep-theirs').click();
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'keep', side: 'theirs' });
	});

	test('deleted: a modify/delete conflict offers only Keep modified and Delete file', async ({ h }) => {
		await mount(h, {}, { base: BASE, ours: OURS, theirs: '', deleted: 'theirs' });
		await expect(h.stage.getByTestId('modify-delete')).toBeVisible();
		await expect(h.stage.locator('table')).toHaveCount(0);
		await expect(h.stage.locator('tr.hunk')).toHaveCount(0);
		await expect(h.stage.locator('.bin').getByRole('button')).toHaveText(['Keep modified', 'Delete file']);
		await expect(h.stage.locator('.bin-note')).toHaveText('Theirs deleted this file and ours modified it. Keep the modified file or delete it.');
		await expect(status(h)).toHaveText('Modified and deleted: choose');
		expect(await last(h)).toEqual({ result: '', resolved: 0, conflicts: 1, allResolved: false, resolution: undefined });
		await h.stage.getByTestId('keep-modified').click();
		await expect(status(h)).toHaveText('Keeping ours');
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'keep', side: 'ours' });
		expect((await last(h)).allResolved).toBe(true);
		await h.stage.getByTestId('delete-file').click();
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'delete' });
		await h.stage.getByTestId('delete-file').click();
		await expect.poll(async () => (await last(h)).allResolved).toBe(false);
		expect(await h.audit()).toEqual([]);
	});

	test('deleted by ours keeps theirs; labels are used; deletable={false} leaves only Keep modified; load is not called', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).calls = 0; });
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none' }, { props: { base: undefined, ours: undefined, theirs: undefined, deleted: 'ours', deletable: false, labels: { ours: 'Mine', theirs: 'Yours' } }, fns: { loadAll: `() => async () => { window.calls++; return { base: '', ours: '', theirs: '' }; }` } });
		await expect(h.stage.locator('.bin-note')).toHaveText('Mine deleted this file and yours modified it. Keep the modified file or delete it.');
		await expect(h.stage.locator('.bin').getByRole('button')).toHaveText(['Keep modified']);
		await h.stage.getByTestId('keep-modified').click();
		await expect(status(h)).toHaveText('Keeping yours');
		await expect.poll(async () => (await last(h)).resolution).toEqual({ kind: 'keep', side: 'theirs' });
		expect(await h.page.evaluate(() => (window as any).calls)).toBe(0);
	});

	test('binary uses the labels and never calls load', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).calls = 0; });
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none' }, { props: { base: undefined, ours: undefined, theirs: undefined, binary: true, labels: { ours: 'Mine', theirs: 'Yours' } }, fns: { loadAll: `() => async () => { window.calls++; return { base: '', ours: '', theirs: '' }; }` } });
		await expect(h.stage.getByTestId('keep-ours')).toHaveText('Keep mine');
		await expect(h.stage.getByTestId('keep-theirs')).toHaveText('Keep yours');
		expect(await h.page.evaluate(() => (window as any).calls)).toBe(0);
	});
});
