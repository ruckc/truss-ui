import type { Locator } from '@playwright/test';
import { test, expect, withFreshPage, originOf, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';

// ───────────────────────────── Table and DataTable: stacked rows below a container width (#449)
// TableStack: a `hostW` px host in the 1100px viewport, stackBelow 560. Columns: Name (title, sortable), Status and Owner (secondary,
// labelled), Updated (secondary, sortable), Notes (hidden), Actions (Edit icon button + ⋯ MenuButton: Duplicate, Share, divider, Delete).

type Combo = Record<string, unknown>;
const kinds = ['table', 'datatable'] as const;
const mount = async (h: Harness, combo: Combo = {}) => { await h.mount('TableStack', combo); await h.settle(50); };
const row = (h: Harness, i = 0) => h.stage.locator('table > tbody > tr').nth(i);
const cell = (h: Harness, i: number, header: string) => row(h, i).locator('td:not(.chk)').nth(['Name', 'Status', 'Owner', 'Updated', 'Notes', 'Actions'].indexOf(header));
const display = (l: Locator) => l.evaluate((e) => getComputedStyle(e).display);
const isStacked = async (h: Harness) => (await display(row(h))) === 'flex';
const setHost = (h: Harness, w: number) => h.stage.getByTestId('host').evaluate((e, v) => { (e as HTMLElement).style.width = `${v}px`; }, w);
const box = (l: Locator) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; });
const mid = (b: { top: number; bottom: number }) => (b.top + b.bottom) / 2;

/** The roles Chromium's own accessibility tree gives the table (CDP), not the ARIA attributes: what a screen reader gets. */
async function axRoles(h: Harness) {
	const cdp = await h.page.context().newCDPSession(h.page);
	try {
		const { nodes } = await cdp.send('Accessibility.getFullAXTree');
		const count: Record<string, number> = {};
		const names: Record<string, string[]> = {};
		for (const n of nodes as { ignored?: boolean; role?: { value?: string }; name?: { value?: string } }[]) {
			const r = n.role?.value ?? '';
			if (n.ignored || !['table', 'grid', 'row', 'cell', 'gridcell', 'columnheader', 'rowheader', 'rowgroup'].includes(r)) continue;
			count[r] = (count[r] ?? 0) + 1;
			(names[r] ??= []).push(n.name?.value ?? '');
		}
		return { count, names };
	} finally {
		await cdp.detach();
	}
}

/** Each body cell's `headers`, resolved to the text of the header cell it names. */
const headersOf = (h: Harness, i: number) =>
	row(h, i).locator('td:not(.chk)').evaluateAll((tds) => tds.filter((td) => getComputedStyle(td).display !== 'none').map((td) => document.getElementById(td.getAttribute('headers') ?? '')?.textContent?.trim() ?? null));

test.describe('stacked rows switch on the container width, not the viewport (#449)', () => {
	for (const kind of kinds)
		test(`${kind}: below stackBelow the rows stack; above it, every column shows; the viewport does not matter`, async ({ h }) => {
			await mount(h, { kind, hostW: 360 });
			expect(await isStacked(h), '360px host in a 1100px viewport').toBe(true);
			expect(await display(cell(h, 0, 'Notes')), 'the hidden column').toBe('none');
			expect(await display(h.stage.locator('thead th').first()), 'the header cells are out of sight but rendered').not.toBe('none');
			// visually hidden: the Table clips its whole header row, the DataTable each header cell (its select-all checkbox stays)
			expect((await box(h.stage.locator(kind === 'table' ? 'thead' : 'thead th').nth(kind === 'table' ? 0 : 1))).w, 'the header is visually hidden').toBeLessThanOrEqual(1);
			// the live switch: the host grows past the threshold and shrinks back below it, the viewport untouched
			await setHost(h, 700);
			await expect.poll(() => isStacked(h)).toBe(false);
			expect(await display(row(h))).toBe('table-row');
			expect(await display(cell(h, 0, 'Notes')), 'every column is back').toBe('table-cell');
			await setHost(h, 559);
			await expect.poll(() => isStacked(h)).toBe(true);
			await setHost(h, 560);
			await expect.poll(() => isStacked(h), 'exactly stackBelow wide is a table').toBe(false);
			// a narrow viewport with a wide host stays a table; a wide viewport with a narrow host stacks (above)
			await h.page.setViewportSize({ width: 420, height: 900 });
			await setHost(h, 900);
			await h.settle(50);
			expect(await isStacked(h), '900px host in a 420px viewport').toBe(false);
		});

	test('an invalid stackBelow (0, NaN, negative) never stacks', async ({ h }) => {
		for (const stackBelow of [0, Number.NaN, -10]) {
			await mount(h, { kind: 'datatable', hostW: 300, stackBelow });
			expect(await isStacked(h), String(stackBelow)).toBe(false);
			expect(await h.stage.locator('[data-stack-id]').count()).toBe(0);
			expect(await h.stage.locator('tbody tr[role]').count(), 'no roles without stacking').toBe(0);
		}
	});
});

test.describe('the stacked block (#449)', () => {
	for (const kind of kinds)
		for (const dir of ['ltr', 'rtl'] as const)
			test(`${kind} ${dir}: title leads, actions end the title line, secondary cells flow under them with their labels`, async ({ h }) => {
				await mount(h, { kind, hostW: 360, dir });
				const r = await box(row(h));
				const title = await box(cell(h, 0, 'Name'));
				const acts = await box(cell(h, 0, 'Actions'));
				const status = await box(cell(h, 0, 'Status'));
				const owner = await box(cell(h, 0, 'Owner'));
				expect(Math.abs(mid(acts) - mid(title)), 'actions on the title line').toBeLessThanOrEqual(8);
				expect(status.top, 'secondary cells under the title').toBeGreaterThanOrEqual(title.bottom - 1);
				expect(Math.abs(status.top - owner.top), 'secondary cells flow on one line').toBeLessThanOrEqual(1);
				if (dir === 'ltr') {
					expect(title.left - r.left, 'title at the start').toBeLessThanOrEqual(kind === 'table' ? 13 : 13);
					expect(r.right - acts.right, 'actions at the inline end').toBeLessThanOrEqual(13);
					expect(owner.left).toBeGreaterThan(status.right);
				} else {
					expect(r.right - title.right, 'title at the start (right)').toBeLessThanOrEqual(13);
					expect(acts.left - r.left, 'actions at the inline end (left)').toBeLessThanOrEqual(13);
					expect(owner.right).toBeLessThan(status.left);
				}
				// the header as a label before a labelled secondary cell; not before an unlabelled one
				const label = kind === 'datatable'
					? await cell(h, 0, 'Status').locator('.slbl').evaluate((e) => ({ text: e.textContent, shown: getComputedStyle(e).display !== 'none', hidden: e.getAttribute('aria-hidden') }))
					: await cell(h, 0, 'Status').evaluate((e) => ({ text: getComputedStyle(e, '::before').content, shown: true, hidden: 'true' }));
				expect(label.text).toContain('Status');
				expect(label.shown).toBe(true);
				expect(label.hidden, 'the label is not read: the column header is').toBe('true');
				expect(await cell(h, 0, 'Status').innerText()).toContain('Live');
				if (kind === 'table') expect(await cell(h, 0, 'Updated').evaluate((e) => getComputedStyle(e, '::before').content)).toBe('none');
				else expect(await cell(h, 0, 'Updated').locator('.slbl').count()).toBe(0);
			});

	test('without a title column the first column leads; without stackLabel there are no labels', async ({ h }) => {
		for (const kind of kinds) {
			await mount(h, { kind, hostW: 360, noTitle: true, labelled: false });
			const title = await box(cell(h, 0, 'Name'));
			const status = await box(cell(h, 0, 'Status'));
			expect(status.top, kind).toBeGreaterThanOrEqual(title.bottom - 1);
			expect(await cell(h, 0, 'Name').evaluate((e) => getComputedStyle(e).fontWeight), kind).toBe('600');
			if (kind === 'table') expect(await cell(h, 0, 'Status').evaluate((e) => getComputedStyle(e, '::before').content)).toBe('none');
			else expect(await h.stage.locator('.slbl').count()).toBe(0);
		}
	});

	test('actions: the icon button works and the ⋯ menu lists Delete last, danger, after a divider', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360 });
		await h.stage.getByRole('button', { name: 'Edit Project B' }).click();
		expect((await h.events('edit')).map((e) => e.args)).toEqual([[2]]);
		await h.stage.getByRole('button', { name: 'More actions for Project B' }).click();
		const menu = h.page.getByRole('menu', { name: 'More actions for Project B' });
		await expect(menu).toBeVisible();
		// in order, by role: the menu items and separators; the destructive item is the last item, after a separator, and marked danger
		const seq = await menu.locator('[role="menuitem"], [role="separator"]').evaluateAll((els) => els.map((e) => ({ role: e.getAttribute('role'), name: e.textContent?.trim() ?? '', danger: e.getAttribute('data-danger') })));
		expect(seq.map((x) => (x.role === 'separator' ? '---' : x.name))).toEqual(['Duplicate', 'Share', '---', 'Delete']);
		expect(seq.at(-1)!.danger, 'Delete is marked danger').toBe('true');
		expect(seq.filter((x) => x.role === 'menuitem' && x.name !== 'Delete').every((x) => x.danger !== 'true'), 'only Delete is danger').toBe(true);
		await expect(menu.getByRole('menuitem').last()).toHaveAccessibleName('Delete');
		await menu.getByRole('menuitem', { name: 'Delete' }).click();
		expect((await h.events('menu')).map((e) => e.args)).toEqual([['delete', 2]]);
	});
});

test.describe('row actions: unique names and a loading action keeps focus (#449)', () => {
	for (const kind of kinds)
		test(`${kind}: every action's name carries its row's title and is unique in the table`, async ({ h }) => {
			await mount(h, { kind, hostW: 360, count: 4 });
			const names = await h.stage.locator('table tbody').getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim() ?? ''));
			expect(names.length, 'two actions a row').toBe(8);
			expect(new Set(names).size, `unique: ${names.join(', ')}`).toBe(names.length);
			for (let i = 0; i < 4; i++) {
				const title = (await cell(h, i, 'Name').innerText()).trim();
				const own = await cell(h, i, 'Actions').getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
				expect(own).toEqual([`Edit ${title}`, `More actions for ${title}`]);
			}
		});

	for (const kind of kinds)
		test(`${kind}: focus the action, it starts loading, focus stays on it (soft disabled)`, async ({ h }) => {
			await mount(h, { kind, hostW: 360 });
			const edit = h.stage.getByRole('button', { name: 'Edit Project B' });
			await edit.focus();
			await h.page.keyboard.press('Enter');
			await expect(edit).toHaveAttribute('aria-busy', 'true');
			await expect(edit).toHaveAttribute('aria-disabled', 'true');
			await expect(edit).not.toHaveAttribute('disabled', /.*/);
			await expect(edit).toBeFocused();
			expect(await h.page.evaluate(() => document.activeElement === document.body)).toBe(false);
			// soft disabled: a second press does nothing
			await h.page.keyboard.press('Enter');
			expect((await h.events('edit')).map((e) => e.args)).toEqual([[2]]);
		});
});

test.describe('screen readers still get a table when stacked (#449)', () => {
	for (const kind of kinds)
		test(`${kind}: rows, cells and column headers in the accessibility tree, each cell tied to its header`, async ({ h }) => {
			await mount(h, { kind, hostW: 360, count: 3 });
			expect(await isStacked(h)).toBe(true);
			const { count, names } = await axRoles(h);
			const cellRole = kind === 'table' ? 'cell' : 'gridcell';
			expect(count[kind === 'table' ? 'table' : 'grid'], 'one table').toBe(1);
			expect(count.row, 'the header row and three body rows').toBe(4);
			// five column headers: Notes is hidden while stacked, from screen readers as well
			expect(names.columnheader).toEqual(['Name', 'Status', 'Owner', 'Updated', 'Actions']);
			expect(count[cellRole], 'five cells a row').toBe(15);
			expect(names[cellRole]).not.toContain('note 1');
			// the same through Playwright's ARIA snapshot
			const snap = await h.stage.locator('table').ariaSnapshot();
			expect(snap).toContain(`${kind === 'table' ? 'table' : 'grid'} "Projects"`);
			expect(snap).toContain(`${cellRole} "Project A"`);
			expect(snap).toContain('columnheader "Status"');
			expect(snap).not.toContain('Notes');
			// each visible cell names its header cell
			for (let i = 0; i < 3; i++) expect(await headersOf(h, i)).toEqual(['Name', 'Status', 'Owner', 'Updated', 'Actions']);
			// the roles are explicit, so no browser can drop them when display changes
			expect(await row(h).getAttribute('role')).toBe('row');
			expect(await cell(h, 0, 'Name').getAttribute('role')).toBe(cellRole);
			expect(await h.stage.locator('thead th').first().getAttribute('role')).toBe('columnheader');
			// above the threshold: the same tree with the Notes column too
			await setHost(h, 900);
			await expect.poll(() => isStacked(h)).toBe(false);
			// (a DataTable header's name also carries its resize handle's value, "Name 100")
			expect((await axRoles(h)).names.columnheader.map((n) => n.replace(/ \d+$/, ''))).toEqual(['Name', 'Status', 'Owner', 'Updated', 'Notes', 'Actions']);
		});

	test('Table: rows the app adds later get the roles and headers too', async ({ h }) => {
		await mount(h, { kind: 'table', hostW: 360, count: 2 });
		await h.stage.locator('tbody').evaluate((tb) => {
			const tr = document.createElement('tr');
			tr.innerHTML = '<td>Late</td><td>Live</td><td>Ada</td><td>2026-01-01</td><td>n</td><td></td>';
			tb.append(tr);
		});
		await expect.poll(() => row(h, 2).getAttribute('role')).toBe('row');
		expect(await headersOf(h, 2)).toEqual(['Name', 'Status', 'Owner', 'Updated', 'Actions']);
		// a role or headers the app wrote itself is kept
		await h.stage.locator('tbody').evaluate((tb) => {
			const tr = document.createElement('tr');
			tr.setAttribute('role', 'row');
			tr.innerHTML = '<td role="gridcell">Own</td><td headers="elsewhere">x</td>';
			tb.append(tr);
		});
		await expect.poll(() => row(h, 3).locator('td').nth(1).getAttribute('role')).toBe('cell');
		expect(await row(h, 3).locator('td').first().getAttribute('role')).toBe('gridcell');
		expect(await row(h, 3).locator('td').nth(1).getAttribute('headers')).toBe('elsewhere');
	});

	test('Table: a row header (<th scope="row">) is a rowheader, and the stacked rows follow a header snippet too', async ({ h }) => {
		await h.mount('Table', {}, { props: { matrix: true, rows: 2, stackBelow: 2000 } });
		await h.settle(50);
		const first = h.stage.locator('tbody tr').first();
		expect(await first.evaluate((e) => getComputedStyle(e).display)).toBe('flex');
		expect(await first.locator('th').getAttribute('role')).toBe('rowheader');
		expect(await first.locator('td').first().getAttribute('headers')).toMatch(/-h1$/);
		expect((await axRoles(h)).count.rowheader).toBe(2);
	});
});

test.describe('DataTable in stacked mode (#449)', () => {
	test('sorting: a keyboard-reachable Sort by control lists each sortable column both ways; header sort buttons leave the Tab order', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360 });
		const ctl = h.stage.getByRole('combobox', { name: 'Sort by' });
		await expect(ctl).toBeVisible();
		expect(await h.stage.locator('thead button.head').evaluateAll((bs) => bs.map((b) => b.getAttribute('tabindex')))).toEqual(['-1', '-1']);
		await ctl.focus();
		await h.page.keyboard.press('Enter');
		const options = h.page.getByRole('option');
		await expect(options).toHaveText(['Unsorted', 'Name, ascending', 'Name, descending', 'Updated, ascending', 'Updated, descending']);
		await h.page.keyboard.press('End');
		await h.page.keyboard.press('Enter');
		await expect(h.stage.getByTestId('sort')).toHaveText('{"key":"updated","dir":-1}');
		await expect(cell(h, 0, 'Name')).toHaveText('Project D');
		await expect(ctl).toContainText('Updated, descending');
		// the header's sort (set in the table) shows in the control too
		await setHost(h, 900);
		await expect.poll(() => isStacked(h)).toBe(false);
		await expect(ctl).toBeHidden();
		expect(await h.stage.locator('thead button.head').first().getAttribute('tabindex')).toBeNull();
		await h.stage.locator('thead button.head', { hasText: 'Name' }).click();
		await setHost(h, 360);
		await expect(ctl).toContainText('Name, ascending');
		await ctl.click();
		await h.page.getByRole('option', { name: 'Unsorted' }).click();
		await expect(h.stage.getByTestId('sort')).toHaveText('unsorted');
	});

	test('French labels for the sort control', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, labels: true });
		const ctl = h.stage.getByRole('combobox', { name: 'Trier par' });
		await ctl.click();
		await expect(h.page.getByRole('option', { name: 'Name, décroissant' })).toBeVisible();
		await expect(h.page.getByRole('option', { name: 'Sans tri' })).toBeVisible();
		await h.page.keyboard.press('Escape');
	});

	test('no sort control without sortable columns being stackable, and none while the table is wide', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 900 });
		await expect(h.stage.getByRole('combobox', { name: 'Sort by' })).toBeHidden();
	});

	test('selection: each block starts with its checkbox and the select-all checkbox stays in view', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, selectable: true });
		const chk = await box(row(h).locator('td.chk'));
		const title = await box(cell(h, 0, 'Name'));
		expect(chk.right, 'checkbox before the title').toBeLessThanOrEqual(title.left + 1);
		expect(Math.abs(mid(chk) - mid(title))).toBeLessThanOrEqual(8);
		const all = h.stage.getByRole('checkbox', { name: 'Select all rows' });
		await expect(all).toBeVisible();
		await all.check();
		await expect(h.stage.getByTestId('checked')).toHaveText('["1","2","3","4"]');
		await row(h, 1).getByRole('checkbox').uncheck();
		await expect(h.stage.getByTestId('checked')).toHaveText('["1","3","4"]');
	});

	test('pinned columns do not stick while stacked, and stick again above the threshold', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, pinned: true });
		expect(await cell(h, 0, 'Name').evaluate((e) => getComputedStyle(e).position)).toBe('static');
		expect(await h.stage.locator('.tr-table-wrap').getAttribute('data-pinned')).toBeNull();
		await setHost(h, 900);
		await expect.poll(() => cell(h, 0, 'Name').evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
	});

	test('grouping: header rows are full-width blocks; in span mode every block shows its group value', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, group: 'header' });
		const g = h.stage.locator('tbody tr.group').first();
		const gb = await box(g.locator('td'));
		const rb = await box(g);
		expect(gb.w, 'the group cell fills its block').toBeGreaterThan(rb.w - 30);
		await g.click();
		await expect(g).toHaveAttribute('aria-expanded', 'false');
		// span mode (a Team column after Name): the second Core row shows "Core" too, where the table shows it on the first row only
		await mount(h, { kind: 'datatable', hostW: 360, group: 'span' });
		const rest = row(h, 1).locator('td[data-gspan="rest"] .tr-visually-hidden');
		await expect(rest).toHaveText('Core');
		expect((await box(rest)).w, 'shown in the block').toBeGreaterThan(10);
		await setHost(h, 900);
		await expect.poll(async () => (await box(rest)).w, 'hidden text in the table').toBeLessThanOrEqual(1);
	});

	test('inline editing works on a stacked block', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, edit: true });
		await cell(h, 0, 'Name').dblclick();
		const input = cell(h, 0, 'Name').getByRole('textbox', { name: 'Name' });
		await expect(input).toBeFocused();
		await input.fill('Renamed');
		await h.page.keyboard.press('Enter');
		expect((await h.events('commit')).map((e) => e.args)).toEqual([[1, 'name', 'Renamed']]);
		await expect(cell(h, 0, 'Name')).toContainText('Renamed');
	});

	test('virtual and filterable are not supported while stacked: they warn in development', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, virtual: true });
		expect(await isStacked(h), 'a virtual table never stacks').toBe(false);
		expect(await h.stage.locator('[data-stack-id]').count()).toBe(0);
		expect(h.warnings.join('\n')).toMatch(/virtual table never stacks/);
		h.warnings.length = 0;
		await mount(h, { kind: 'datatable', hostW: 360, filterable: true });
		expect(await isStacked(h)).toBe(true);
		expect(await display(h.stage.locator('thead tr.filters')), 'the filter row is hidden while stacked').toBe('none');
		expect(h.warnings.join('\n')).toMatch(/filter row and the heading menus are hidden/);
		h.warnings.length = 0;
		await setHost(h, 900);
		await expect.poll(() => display(h.stage.locator('thead tr.filters'))).toBe('table-row');
	});

	test('keyboard: rows stay focusable blocks and Arrow keys move between them; no focusable control is out of sight', async ({ h }) => {
		await mount(h, { kind: 'datatable', hostW: 360, selectable: true });
		await row(h, 0).focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(row(h, 1)).toBeFocused();
		// every element in the Tab order inside the table has a visible box
		const hiddenFocusables = await h.stage.locator('.tr-table').evaluate((root) =>
			[...root.querySelectorAll<HTMLElement>('button, input, [tabindex]')]
				.filter((e) => e.tabIndex >= 0 && !(e as HTMLButtonElement).disabled && getComputedStyle(e).display !== 'none' && e.getClientRects().length)
				.filter((e) => { const r = e.getBoundingClientRect(); let p: HTMLElement | null = e; while (p) { if (getComputedStyle(p).clipPath === 'inset(50%)') return true; p = p.parentElement; } return r.width <= 1 || r.height <= 1; })
				.map((e) => e.outerHTML.slice(0, 80)));
		expect(hiddenFocusables).toEqual([]);
	});
});

test.describe('44px touch targets in stacked mode on a coarse pointer (#449)', () => {
	for (const kind of kinds)
		test(`${kind}: the action buttons and checkboxes are at least 44px; a fine pointer keeps the density`, async ({ h, browser }) => {
			await withFreshPage(browser, originOf(h), async (p) => {
				await mount(p, { kind, hostW: 360, selectable: true });
				for (const name of ['Edit Project A', 'More actions for Project A']) {
					const b = await box(p.stage.getByRole('button', { name }));
					expect(b.w, `${name} width`).toBeGreaterThanOrEqual(44);
					expect(b.h, `${name} height`).toBeGreaterThanOrEqual(44);
				}
				expect((await box(row(p))).h).toBeGreaterThanOrEqual(44);
				if (kind === 'datatable') {
					const cb = await box(row(p).locator('td.chk label'));
					expect(Math.min(cb.w, cb.h), 'the checkbox label').toBeGreaterThanOrEqual(44);
					const input = await box(row(p).locator('td.chk input'));
					expect(Math.min(input.w, input.h), 'the native checkbox covers the label').toBeGreaterThanOrEqual(44);
					await row(p, 1).locator('td.chk label').click({ position: { x: 40, y: 40 } });
					await expect(p.stage.getByTestId('checked')).toHaveText('["2"]');
				}
				// the wide table keeps its density even on a coarse pointer (touch targets there are the app's data-touch-targets choice)
				await setHost(p, 900);
				await expect.poll(() => isStacked(p)).toBe(false);
				expect((await box(p.stage.getByRole('button', { name: 'Edit Project A' }))).h).toBeLessThan(44);
			}, { hasTouch: true, viewport: { width: 800, height: 900 } });
			await mount(h, { kind, hostW: 360 });
			expect((await box(h.stage.getByRole('button', { name: 'Edit Project A' }))).h, 'fine pointer').toBeLessThan(44);
		});
});

test.describe('themes, dark mode and axe (#449)', () => {
	test.describe.configure({ timeout: 240_000 });
	for (const kind of kinds)
		test(`${kind}: stacked in every theme, light and dark, LTR and RTL: no axe violations`, async ({ h }) => {
			for (const theme of [null, 'architectural', 'tactile', 'expressive'])
				for (const scheme of ['light', 'dark'] as const) {
					await h.trussTheme(theme);
					await h.theme(scheme);
					for (const dir of ['ltr', 'rtl'] as const) {
						await mount(h, { kind, hostW: 360, selectable: kind === 'datatable', dir, group: kind === 'datatable' && dir === 'rtl' ? 'header' : 'none' });
						expect(await isStacked(h), `${theme} ${scheme} ${dir}`).toBe(true);
						await expectNoAxeViolations(h);
					}
				}
		});
});

// ───────────────────────────── review follow-ups (#449)
test.describe('review follow-ups (#449)', () => {
	const sortTab = (h: Harness) => h.stage.locator('thead button.head').first().getAttribute('tabindex');
	test('DataTable: "stacked" follows the container query exactly, with a padded root, at the threshold and half a pixel either side, at a fractional zoom', async ({ h }) => {
		for (const zoom of ['1', '1.25'])
			for (const content of [540, 559.5, 560, 560.5, 580]) {
				await h.page.evaluate((z) => { document.documentElement.style.zoom = z; }, zoom);
				// 16px padding each side: the host is 32px wider than the content box the query measures
				await mount(h, { kind: 'datatable', hostW: content + 32, pad: true, pinned: true });
				await h.settle(50);
				const css = await isStacked(h);
				expect(css, `zoom ${zoom}, content ${content}: the query`).toBe(content < 560);
				await expect.poll(() => sortTab(h), `zoom ${zoom}, content ${content}: header sort buttons follow the layout`).toBe(css ? '-1' : null);
				expect(await h.stage.locator('.tr-table-wrap').getAttribute('data-pinned'), `zoom ${zoom}, content ${content}: pins`).toBe(css ? null : 'true');
			}
		await h.page.evaluate(() => { document.documentElement.style.zoom = ''; });
	});

	test('DataTable without stackBelow observes no size of its root and renders no probe', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as unknown as { __roTargets: Element[] };
			w.__roTargets = [];
			const orig = ResizeObserver.prototype.observe;
			(ResizeObserver.prototype as unknown as { __orig: typeof orig }).__orig = orig;
			ResizeObserver.prototype.observe = function (t: Element, o?: ResizeObserverOptions) { w.__roTargets.push(t); return orig.call(this, t, o); };
		});
		try {
			await mount(h, { kind: 'datatable', hostW: 360, stackBelow: 0 });
			expect(await h.stage.locator('.stackprobe').count()).toBe(0);
			expect(await h.page.evaluate(() => (window as unknown as { __roTargets: Element[] }).__roTargets.filter((t) => t.matches('.tr-table, .stackprobe')).length)).toBe(0);
			await mount(h, { kind: 'datatable', hostW: 360 });
			expect(await h.page.evaluate(() => (window as unknown as { __roTargets: Element[] }).__roTargets.filter((t) => t.matches('.stackprobe')).length), 'with stackBelow: the probe only').toBe(1);
			expect(await h.page.evaluate(() => (window as unknown as { __roTargets: Element[] }).__roTargets.filter((t) => t.matches('.tr-table')).length)).toBe(0);
		} finally {
			await h.page.evaluate(() => { const p = ResizeObserver.prototype as unknown as { __orig: ResizeObserver['observe'] }; ResizeObserver.prototype.observe = p.__orig; });
		}
	});

	test('Table: removing stackBelow removes the roles and headers it wrote; fewer columns drop the stale headers', async ({ h }) => {
		await h.mount('TableStack', { kind: 'table', hostW: 360 }, { bind: ['stackBelow', 'fewCols'] });
		await h.settle(50);
		expect(await cell(h, 0, 'Updated').getAttribute('headers')).toMatch(/-h3$/);
		await h.set('fewCols', true);
		await expect.poll(() => cell(h, 0, 'Updated').getAttribute('headers'), 'no header for a cell past the columns').toBeNull();
		expect(await cell(h, 0, 'Owner').getAttribute('headers')).toMatch(/-h2$/);
		expect(await cell(h, 0, 'Owner').getAttribute('role')).toBe('cell');
		await h.set('fewCols', false);
		await expect.poll(() => cell(h, 0, 'Updated').getAttribute('headers')).toMatch(/-h3$/);
		await h.set('stackBelow', 0); // (undefined would bring back the harness default, 560)
		await expect.poll(() => row(h).getAttribute('role')).toBeNull();
		expect(await h.stage.locator('tbody [role], tbody [headers], [role="table"]').count(), 'nothing left behind').toBe(0);
	});

	test('Table: a change inside a cell does not rescan; a rowspan counts toward the columns of the rows under it', async ({ h }) => {
		await mount(h, { kind: 'table', hostW: 360 });
		await cell(h, 1, 'Status').evaluate((e) => e.removeAttribute('role'));
		await cell(h, 0, 'Status').evaluate((e) => { e.innerHTML = '<b>Changed</b>'; });
		await h.settle(50);
		expect(await cell(h, 1, 'Status').getAttribute('role'), 'a cell edit did not rescan the table').toBeNull();
		await h.stage.locator('tbody').evaluate((tb) => {
			const a = document.createElement('tr');
			a.innerHTML = '<td rowspan="2">Span</td><td>s1</td><td>o1</td>';
			const b = document.createElement('tr');
			b.innerHTML = '<td>s2</td><td>o2</td>';
			tb.append(a, b);
		});
		await expect.poll(() => row(h, 5).locator('td').first().getAttribute('headers')).toMatch(/-h1$/);
		expect(await row(h, 5).locator('td').nth(1).getAttribute('headers')).toMatch(/-h2$/);
		expect(await row(h, 4).locator('td').nth(1).getAttribute('headers')).toMatch(/-h1$/);
	});

	test('Table keeps an explicit role from the app, and warns when it is not a table role', async ({ h }) => {
		await mount(h, { kind: 'table', hostW: 360, role: 'grid' });
		expect(await h.stage.locator('table').getAttribute('role')).toBe('grid');
		expect(h.warnings).toEqual([]);
		await mount(h, { kind: 'table', hostW: 360, role: 'presentation' });
		expect(await h.stage.locator('table').getAttribute('role')).toBe('presentation');
		expect(h.warnings.join('\n')).toMatch(/role="presentation" stackBelow/);
		h.warnings.length = 0;
	});

	test('Sort by never shows an unknown value: a sort on an unlisted column or key is its own choice', async ({ h }) => {
		for (const [initialSort, text] of [[{ key: 'notes', dir: 1 }, 'Notes, ascending'], [{ key: 'zzz', dir: -1 }, 'Custom sort']] as const) {
			await mount(h, { kind: 'datatable', hostW: 360, initialSort });
			const ctl = h.stage.getByRole('combobox', { name: 'Sort by' });
			await expect(ctl).toContainText(text);
			await ctl.click();
			await expect(h.page.getByRole('option', { name: text })).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('Escape');
		}
	});

	test('the active block\'s edge is on the inline start in RTL too', async ({ h }) => {
		for (const dir of ['ltr', 'rtl'] as const) {
			await mount(h, { kind: 'datatable', hostW: 360, dir });
			await cell(h, 1, 'Status').click();
			await expect(row(h, 1)).toHaveAttribute('data-active', 'true');
			const shadow = await row(h, 1).evaluate((e) => getComputedStyle(e).boxShadow);
			expect(shadow, dir).toMatch(dir === 'ltr' ? /(^|\s)3px 0px 0px 0px inset/ : /-3px 0px 0px 0px inset/);
		}
	});
});

test.describe('compact density (#449)', () => {
	for (const kind of kinds)
		test(`${kind}: small action buttons stay at least 24px, as a table and as blocks, and the row holds them`, async ({ h }) => {
			await h.page.evaluate(() => document.documentElement.setAttribute('data-density', 'compact'));
			try {
				for (const hostW of [360, 900]) {
					await mount(h, { kind, hostW });
					for (const name of ['Edit Project A', 'More actions for Project A']) {
						const b = await box(h.stage.getByRole('button', { name }));
						expect(Math.min(b.w, b.h), `${kind} ${hostW} ${name}`).toBeGreaterThanOrEqual(24);
						const c = await box(cell(h, 0, 'Actions'));
						expect(b.top, 'inside its cell').toBeGreaterThanOrEqual(c.top - 0.5);
						expect(b.bottom, 'inside its cell').toBeLessThanOrEqual(c.bottom + 0.5);
					}
					// only the action cells: other small controls keep the compact size
					if (kind === 'datatable' && hostW === 360) expect((await box(h.stage.getByRole('combobox', { name: 'Sort by' }))).h).toBeLessThan(24);
					await expectNoAxeViolations(h);
				}
			} finally {
				await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
			}
		});
});

test.describe('Table semantics for app rows: more structures (#449)', () => {
	test('a moved row, a row group added later and a footer: roles and headers stay right', async ({ h }) => {
		await mount(h, { kind: 'table', hostW: 360 });
		const table = h.stage.locator('table');
		// a keyed reorder moves a row (removed, then added): it is marked again, with the same attributes
		await table.evaluate((t) => { const tb = (t as HTMLTableElement).tBodies[0]; tb.append(tb.rows[0]); });
		await h.settle(30);
		expect(await row(h, 3).locator('td').evaluateAll((tds) => tds.map((td) => td.getAttribute('headers')?.replace(/^.*-/, '')))).toEqual(['h0', 'h1', 'h2', 'h3', 'h4', 'h5']);
		// a second row group, added with its rows, and a footer (not a row group the stacked rows use: left alone)
		await table.evaluate((t) => {
			const tb = document.createElement('tbody');
			tb.innerHTML = '<tr><td>More</td><td>Live</td></tr>';
			const tf = document.createElement('tfoot');
			tf.innerHTML = '<tr><td>Total</td></tr>';
			t.append(tb, tf);
		});
		const extra = table.locator('tbody').nth(1);
		await expect.poll(() => extra.getAttribute('role')).toBe('rowgroup');
		expect(await extra.locator('tr').getAttribute('role')).toBe('row');
		expect(await extra.locator('td').nth(1).getAttribute('headers')).toMatch(/-h1$/);
		expect(await table.locator('tfoot tr').getAttribute('role')).toBeNull();
		// rows added to that group later are marked too
		await extra.evaluate((tb) => { const tr = document.createElement('tr'); tr.innerHTML = '<td>Later</td>'; tb.append(tr, document.createTextNode(' ')); });
		await expect.poll(() => extra.locator('tr').nth(1).getAttribute('role')).toBe('row');
	});

	test('the first column that is not an action or hidden leads, an explicit secondary included; without one, nothing leads', async ({ h }) => {
		await h.mount('Table', {}, { props: { columns: [{ header: 'A', stack: 'action' }, { header: 'B', stack: 'secondary' }, { header: 'C' }], stackBelow: 2000 } });
		await h.settle(30);
		const cells = h.stage.locator('tbody tr').first().locator('td');
		expect(await cells.nth(1).evaluate((e) => getComputedStyle(e).fontWeight)).toBe('600');
		expect(await cells.nth(2).evaluate((e) => getComputedStyle(e).order)).toBe('3');
		// stackLabel shows only a string header on a shown cell: not on an empty header, nor on a hidden column
		await h.mount('Table', {}, { props: { columns: [{ header: 'A', stackLabel: true }, { header: '', stackLabel: true }, { header: 'C', stack: 'hidden', stackLabel: true }], stackBelow: 2000 } });
		await h.settle(30);
		const lab = h.stage.locator('tbody tr').first().locator('td');
		expect(await lab.evaluateAll((tds) => tds.map((td) => getComputedStyle(td, '::before').content))).toEqual(['"A" / ""', 'none', 'none'].map((x) => x));
		await h.mount('Table', {}, { props: { columns: [{ header: 'A', stack: 'action' }, { header: 'B', stack: 'hidden' }, { header: 'C', stack: 'action' }], stackBelow: 2000 } });
		await h.settle(30);
		const c2 = h.stage.locator('tbody tr').first().locator('td');
		expect(await c2.evaluateAll((tds) => tds.map((td) => getComputedStyle(td).order))).toEqual(['1', '0', '1']);
		expect(await c2.nth(1).evaluate((e) => getComputedStyle(e).display)).toBe('none');
	});
});
