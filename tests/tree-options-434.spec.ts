import type { CDPSession } from '@playwright/test';
import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';
import { wanted } from './helpers';

// #434: Tree actionsVisibility, clickAction, nodeStatus and a tooltip for a cut label (knoxmap's grouped layer panel).

/** Emulates a touch screen (every pointer coarse, no hover) for the duration of `fn`. */
async function coarse(h: Harness, fn: () => Promise<void>) {
	const cdp: CDPSession = await h.page.context().newCDPSession(h.page);
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
	await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }, { name: 'any-hover', value: 'none' }] });
	try {
		await expect.poll(() => h.page.evaluate(() => matchMedia('(any-pointer: coarse)').matches)).toBe(true);
		await fn();
	} finally {
		await cdp.send('Emulation.setEmulatedMedia', { features: [] });
		await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
		await cdp.detach();
	}
}

const row = (h: Harness, id: string) => h.stage.locator(`li[data-id="${id}"]`);
const box = (h: Harness, id: string) => row(h, id).locator('.ck input');
const edit = (h: Harness, label: string) => h.stage.getByRole('button', { name: `Edit ${label}`, exact: true, includeHidden: true });
/** What a pointer at the centre of `el` would hit. */
const hitAt = (h: Harness, sel: string) =>
	h.page.evaluate((s) => {
		const el = document.querySelector(s)!;
		const r = el.getBoundingClientRect();
		const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
		return { onIt: !!top && el.contains(top), tag: top?.closest('li')?.getAttribute('data-id') ?? null };
	}, sel);
/** Drag the label of `from` onto `to` at fraction `f` of its height. */
async function drag(h: Harness, from: string, to: string, f: number) {
	const a = (await row(h, from).locator('.lbl').boundingBox())!, b = (await row(h, to).locator('.lbl').boundingBox())!;
	const rb = (await row(h, to).boundingBox())!;
	await h.page.mouse.move(a.x + 10, a.y + a.height / 2);
	await h.page.mouse.down();
	await h.page.mouse.move(a.x + 10, a.y + a.height / 2 + 12, { steps: 3 });
	await h.page.mouse.move(b.x + 10, rb.y + rb.height * f, { steps: 5 });
	await h.page.mouse.up();
}
const tabbables = (h: Harness) =>
	h.stage.locator('[role=tree]').evaluate((t) => [...t.querySelectorAll<HTMLElement>('li, button, input, [tabindex]')].filter((e) => e.tabIndex >= 0 && e.checkVisibility({ visibilityProperty: true })).map((e) => e.getAttribute('aria-label') ?? e.dataset.id));

if (wanted('TreeOptions') || wanted('Tree'))
	test.describe('Tree options (#434)', () => {
		test.describe('actionsVisibility', () => {
			test("'hover' (default): hidden on other rows and never a click target, shown on hover and focus", async ({ h }) => {
				await h.mount('TreeOptions', { actions: true });
				await h.page.mouse.move(0, 0);
				await expect(edit(h, 'Units')).toBeHidden();
				const hidden = await hitAt(h, 'li[data-id="units"] .acts button');
				expect(hidden.onIt).toBe(false); // a pointer over the hidden actions hits the row, not the button
				expect(hidden.tag).toBe('units');
				await expect(row(h, 'units').locator('.acts')).toHaveCSS('pointer-events', 'none');
				await row(h, 'units').hover();
				await expect(edit(h, 'Units')).toBeVisible();
				await edit(h, 'Units').click();
				expect((await h.events('action')).map((e) => e.args)).toEqual([['edit', 'units']]);
				expect(await h.val('selected')).toBeUndefined();
				await row(h, 'zones').focus();
				await expect(edit(h, 'Zones')).toBeVisible();
			});

			test("'always': every row shows its actions, but only the tab stop row's are in the Tab order", async ({ h }) => {
				await h.mount('TreeOptions', { actions: true, actionsVisibility: 'always' });
				await h.page.mouse.move(0, 0);
				for (const l of ['Base layers', 'Streets', 'Units', 'Notes']) await expect(edit(h, l)).toBeVisible();
				await expect(edit(h, 'Imagery')).toHaveCount(0); // a disabled node has none
				expect(await tabbables(h)).toEqual(['base', 'Edit Base layers', 'More actions for Base layers']);
				await row(h, 'units').focus();
				expect(await tabbables(h)).toEqual(['units', 'Edit Units', 'More actions for Units']);
				await h.page.keyboard.press('Tab');
				await expect(edit(h, 'Units')).toBeFocused();
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByRole('button', { name: 'More actions for Units' })).toBeFocused();
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByTestId('after')).toBeFocused(); // out of the tree: other rows' actions are not stops
				await h.page.keyboard.press('Shift+Tab');
				await expect(h.stage.getByRole('button', { name: 'More actions for Units' })).toBeFocused();
				// a click on another row's action works, moves the tab stop there, and does not select
				await edit(h, 'Notes').click();
				expect((await h.events('action')).map((e) => e.args)).toEqual([['edit', 'notes']]);
				expect(await h.val('selected')).toBeUndefined();
				await expect(h.stage.locator('li[tabindex="0"]')).toHaveAttribute('data-id', 'notes');
				expect(await tabbables(h)).toEqual(['notes', 'Edit Notes', 'More actions for Notes']);
				// the menu's destructive item works from any row
				await h.stage.getByRole('button', { name: 'More actions for Streets' }).click();
				await h.page.getByRole('menuitem', { name: 'Remove' }).click();
				expect((await h.events('action')).at(-1)!.args).toEqual(['remove', 'streets']);
			});

			test("'hover' on a touch screen (coarse pointer, no hover) shows the actions on every row", async ({ h }) => {
				await h.mount('TreeOptions', { actions: true, status: true });
				await coarse(h, async () => {
					for (const l of ['Streets', 'Units', 'Zones']) await expect(edit(h, l)).toBeVisible();
					expect((await hitAt(h, 'li[data-id="zones"] .acts button')).onIt).toBe(true);
					expect(await tabbables(h)).toEqual(['base', 'Edit Base layers', 'More actions for Base layers']);
					await edit(h, 'Zones').click();
					expect((await h.events('action')).map((e) => e.args)).toEqual([['edit', 'zones']]);
					expect(await tabbables(h)).toEqual(['zones', 'Edit Zones', 'More actions for Zones']);
					for (const t of ['light', 'dark'] as const) {
						await h.theme(t);
						await expectNoAxeViolations(h);
					}
				});
			});

			test('axe in light and dark: the layer panel with always-visible actions, status and tooltip triggers', async ({ h }) => {
				await h.mount('TreeOptions', { actions: true, actionsVisibility: 'always', status: true, statusTip: true, clickAction: 'check', selected0: 'units', longLabel: true, width: 260 });
				for (const t of ['light', 'dark'] as const) {
					await h.theme(t);
					await expectNoAxeViolations(h);
				}
			});
		});

		test.describe('clickAction', () => {
			test("'check': a row click toggles its box, a group toggles all its leaves (tri-state), the selection is untouched", async ({ h }) => {
				await h.mount('TreeOptions', { clickAction: 'check' });
				await row(h, 'units').locator('.lbl').click();
				expect(await h.val('checked')).toEqual(['streets', 'units']);
				await expect(box(h, 'units')).toBeChecked();
				await expect(box(h, 'ops')).toHaveJSProperty('indeterminate', true);
				await row(h, 'ops').locator('.lbl').click(); // some -> all
				expect([...(await h.val('checked'))].sort()).toEqual(['routes', 'streets', 'units', 'zones']);
				await expect(box(h, 'ops')).toBeChecked();
				await row(h, 'ops').locator('.lbl').click(); // all -> none
				expect(await h.val('checked')).toEqual(['streets']);
				await row(h, 'imagery').locator('.lbl').click({ force: true }); // disabled: nothing
				expect(await h.val('checked')).toEqual(['streets']);
				await row(h, 'streets').click({ position: { x: 200, y: 10 } });
				expect(await h.val('checked')).toEqual([]);
				expect(await h.val('selected')).toBeUndefined();
				expect(await h.events('select')).toEqual([]);
				await expect(h.stage.locator('li[aria-selected="true"]')).toHaveCount(0);
				await expect(row(h, 'streets')).toBeFocused(); // the click still moves the tab stop
				await expect(h.stage.locator('li[tabindex="0"]')).toHaveAttribute('data-id', 'streets');
				// the box and the toggle keep their own behaviour
				await box(h, 'zones').click();
				expect(await h.val('checked')).toEqual(['zones']);
				await row(h, 'ops').locator('button.tw').click();
				await expect(row(h, 'ops')).toHaveAttribute('aria-expanded', 'false');
				expect(await h.val('checked')).toEqual(['zones']);
			});

			test("'check' and 'none' keep a selected set by the owner highlighted and exposed", async ({ h }) => {
				for (const clickAction of ['check', 'none']) {
					await h.mount('TreeOptions', { clickAction, selected0: 'units', menu: true });
					await expect(row(h, 'units')).toHaveAttribute('aria-selected', 'true');
					await expect(row(h, 'units')).toHaveAttribute('data-selected', 'true');
					await row(h, 'zones').locator('.lbl').click();
					await row(h, 'zones').click({ button: 'right' }); // the context menu does not select either
					await expect(h.page.getByRole('menu')).toBeVisible();
					await h.page.keyboard.press('Escape');
					expect(await h.val('selected')).toBe('units');
					await expect(row(h, 'units')).toHaveAttribute('aria-selected', 'true');
					await expect(row(h, 'zones')).toHaveAttribute('aria-selected', 'false');
				}
			});

			test("'none': a click changes nothing; the box still checks, the toggle still expands", async ({ h }) => {
				await h.mount('TreeOptions', { clickAction: 'none' });
				await row(h, 'units').locator('.lbl').click();
				await row(h, 'base').locator('.lbl').click();
				expect(await h.val('checked')).toEqual(['streets']);
				expect(await h.val('selected')).toBeUndefined();
				await expect(row(h, 'base')).toBeFocused();
				await box(h, 'units').click();
				expect(await h.val('checked')).toEqual(['streets', 'units']);
				await row(h, 'base').locator('button.tw').click();
				await expect(row(h, 'base')).toHaveAttribute('aria-expanded', 'false');
			});

			test("'check' without checkable selects nothing and checks nothing", async ({ h }) => {
				await h.mount('TreeOptions', { clickAction: 'check', checkable: false });
				await row(h, 'units').click();
				await h.page.keyboard.press('Enter');
				await h.page.keyboard.press(' ');
				expect(await h.val('selected')).toBeUndefined();
				expect(await h.val('checked')).toEqual(['streets']);
			});

			test('keys follow the choice: Space checks, Enter does what a click does unless there is onactivate', async ({ h }) => {
				// 'check': Space and Enter toggle the box
				await h.mount('TreeOptions', { clickAction: 'check' });
				await row(h, 'units').focus();
				await h.page.keyboard.press(' ');
				expect(await h.val('checked')).toEqual(['streets', 'units']);
				await h.page.keyboard.press('Enter');
				expect(await h.val('checked')).toEqual(['streets']);
				await h.page.keyboard.press('ArrowUp');
				await expect(row(h, 'ops')).toBeFocused();
				await h.page.keyboard.press('Enter'); // a group toggles its leaves
				expect([...(await h.val('checked'))].sort()).toEqual(['routes', 'streets', 'units', 'zones']);
				expect(await h.val('selected')).toBeUndefined();

				// 'check' + onactivate: Enter activates and leaves the box alone
				await h.mount('TreeOptions', { clickAction: 'check', activate: true });
				await row(h, 'units').focus();
				await h.page.keyboard.press('Enter');
				expect((await h.events('activate')).map((e) => e.args[0])).toEqual(['units']);
				expect(await h.val('checked')).toEqual(['streets']);
				expect(await h.val('selected')).toBeUndefined();
				await row(h, 'zones').dblclick(); // two clicks toggle twice, then activate
				expect(await h.val('checked')).toEqual(['streets']);
				expect((await h.events('activate')).map((e) => e.args[0])).toEqual(['units', 'zones']);

				// 'none': Space still checks (the keyboard way to the box), Enter alone does nothing
				await h.mount('TreeOptions', { clickAction: 'none' });
				await row(h, 'zones').focus();
				await h.page.keyboard.press('Enter');
				expect(await h.val('checked')).toEqual(['streets']);
				await h.page.keyboard.press(' ');
				expect(await h.val('checked')).toEqual(['streets', 'zones']);
				expect(await h.val('selected')).toBeUndefined();
				await row(h, 'imagery').focus();
				await h.page.keyboard.press(' '); // a disabled node's box does not change by key either
				expect(await h.val('checked')).toEqual(['streets', 'zones']);

				// 'none' without checkable: Space does nothing; 'none' + onactivate: Enter activates
				await h.mount('TreeOptions', { clickAction: 'none', checkable: false, activate: true });
				await row(h, 'zones').focus();
				await h.page.keyboard.press(' ');
				await h.page.keyboard.press('Enter');
				expect(await h.val('selected')).toBeUndefined();
				expect((await h.events('activate')).map((e) => e.args[0])).toEqual(['zones']);

				// 'select' (default) is unchanged: Space checks when checkable, Enter selects and activates
				await h.mount('TreeOptions', { activate: true });
				await row(h, 'zones').focus();
				await h.page.keyboard.press(' ');
				expect(await h.val('checked')).toEqual(['streets', 'zones']);
				expect(await h.val('selected')).toBeUndefined();
				await h.page.keyboard.press('Enter');
				expect(await h.val('selected')).toBe('zones');
				expect((await h.events('activate')).map((e) => e.args[0])).toEqual(['zones']);
				await row(h, 'units').click();
				expect(await h.val('selected')).toBe('units');
				expect(await h.val('checked')).toEqual(['streets', 'zones']);
			});

			test("with multiple, 'check' leaves Shift+Arrow and Ctrl+A alone; 'select' still uses them", async ({ h }) => {
				await h.mount('TreeOptions', { clickAction: 'check', multiple: true });
				await row(h, 'units').focus();
				await h.page.keyboard.press('Shift+ArrowDown');
				await expect(row(h, 'routes')).toBeFocused();
				await h.page.keyboard.press('ControlOrMeta+a');
				await row(h, 'zones').locator('.lbl').click({ modifiers: ['Shift'] });
				expect(await h.val('selectedIds')).toEqual([]);
				expect(await h.val('checked')).toEqual(['streets', 'zones']);
				await h.mount('TreeOptions', { clickAction: 'select', multiple: true });
				await row(h, 'units').focus();
				await h.page.keyboard.press('Shift+ArrowDown');
				expect(await h.val('selectedIds')).toEqual(['units', 'routes']);
				await h.page.keyboard.press('ControlOrMeta+a');
				expect((await h.val('selectedIds')).length).toBe(7); // imagery is disabled
			});

			test('clicks on the status and the actions keep their own behaviour', async ({ h }) => {
				await h.mount('TreeOptions', { clickAction: 'check', status: true, statusTip: true, actions: true, actionsVisibility: 'always' });
				await h.stage.getByTestId('dot-units').click();
				await edit(h, 'Units').click();
				await row(h, 'units').locator('.st').dblclick();
				expect((await h.events('action')).map((e) => e.args)).toEqual([['status', 'units'], ['edit', 'units'], ['status', 'units'], ['status', 'units']]);
				expect(await h.val('checked')).toEqual(['streets']);
			});

			test('drag and drop works with each choice, and the drop does not also click', async ({ h }) => {
				for (const clickAction of ['select', 'check', 'none']) {
					await h.mount('TreeOptions', { clickAction, draggable: true });
					await drag(h, 'units', 'notes', 0.5);
					expect((await h.events('drop')).map((e) => e.args), clickAction).toEqual([[['units'], 'notes', 'inside']]);
					await drag(h, 'zones', 'streets', 0.95);
					expect((await h.events('drop')).at(-1)!.args, clickAction).toEqual([['zones'], 'streets', 'after']);
					expect(await h.val('checked'), clickAction).toEqual(['streets']);
					expect(await h.val('selected'), clickAction).toBeUndefined();
				}
			});
		});

		test.describe('nodeStatus', () => {
			test('renders before the actions, stays visible on every row, and is not focusable by default', async ({ h }) => {
				await h.mount('TreeOptions', { status: true, actions: true, draggable: true });
				await h.page.mouse.move(0, 0);
				const order = await row(h, 'units').evaluate((li) => [...li.children].map((c) => (c.getAttribute('class') ?? '').split(' ').find((x) => ['lbl', 'st', 'acts'].includes(x))).filter(Boolean));
				expect(order).toEqual(['lbl', 'st', 'acts']);
				await expect(h.stage.getByTestId('dot-units')).toBeVisible();
				await expect(h.stage.getByTestId('dot-notes')).toBeVisible();
				await expect(edit(h, 'Units')).toBeHidden();
				// the status is announced with the row
				await expect(row(h, 'units')).toHaveAccessibleName(/Units.*Unsaved changes/);
				await row(h, 'units').focus();
				await h.page.keyboard.press('Tab');
				await expect(edit(h, 'Units')).toBeFocused(); // Tab skips the plain status
				// a click or a press on it neither selects nor drags
				await h.stage.getByTestId('dot-notes').click();
				const d = (await h.stage.getByTestId('dot-notes').boundingBox())!, t = (await row(h, 'streets').boundingBox())!;
				await h.page.mouse.move(d.x + 4, d.y + 4);
				await h.page.mouse.down();
				await h.page.mouse.move(t.x + 80, t.y + t.height / 2, { steps: 6 });
				await h.page.mouse.up();
				expect(await h.events('drop')).toEqual([]);
				expect(await h.val('selected')).toBeUndefined();
			});

			test('a tooltip trigger in the status is reachable from its row and keeps one tab stop and the arrow keys', async ({ h }) => {
				await h.mount('TreeOptions', { status: true, statusTip: true, actions: true });
				expect(await tabbables(h)).toEqual(['base']); // no status trigger on the first row; others are out of the Tab order
				await expect(h.stage.getByTestId('dot-units')).toHaveAttribute('tabindex', '-1');
				await row(h, 'units').focus();
				await expect(h.stage.getByTestId('dot-units')).not.toHaveAttribute('tabindex', /./);
				await expect(h.stage.getByTestId('dot-notes')).toHaveAttribute('tabindex', '-1');
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByTestId('dot-units')).toBeFocused();
				await expect(h.page.locator('[role=tooltip]').filter({ hasText: 'Unsaved changes' })).toBeVisible();
				await h.page.keyboard.press('Tab');
				await expect(edit(h, 'Units')).toBeFocused();
				await h.page.keyboard.press('Shift+Tab');
				await h.page.keyboard.press('Shift+Tab');
				await expect(row(h, 'units')).toBeFocused();
				await h.page.keyboard.press('ArrowDown'); // roving focus is intact
				await expect(row(h, 'routes')).toBeFocused();
				await expect(h.stage.locator('li[tabindex="0"]')).toHaveCount(1);
				await expect(h.stage.getByTestId('dot-units')).toHaveAttribute('tabindex', '-1');
				await h.page.keyboard.press('End');
				await expect(row(h, 'notes')).toBeFocused();
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByTestId('dot-notes')).toBeFocused();
				// keys on the trigger stay with it (no tree navigation)
				await h.page.keyboard.press('ArrowUp');
				await expect(h.stage.getByTestId('dot-notes')).toBeFocused();
				// hover shows the tip on any row
				await h.page.mouse.move(0, 0);
				await h.stage.getByTestId('dot-units').hover();
				await expect(h.page.locator('[role=tooltip]').filter({ hasText: 'Unsaved changes' })).toBeVisible();
			});

			test('a control the snippet renders later is kept out of the Tab order too', async ({ h }) => {
				await h.mount('TreeOptions', { status: true, statusTip: true, virtual: true });
				await expect(h.stage.getByTestId('dot-notes')).toHaveAttribute('tabindex', '-1');
				// an own tabindex is kept and restored
				await h.stage.getByTestId('dot-notes').evaluate((b) => { b.removeAttribute('data-tr-tab'); b.setAttribute('tabindex', '0'); });
				await h.stage.locator('[role=tree]').evaluate((t) => t.append(document.createElement('span'))); // any DOM change re-checks
				await expect(h.stage.getByTestId('dot-notes')).toHaveAttribute('tabindex', '-1');
				await expect(h.stage.getByTestId('dot-notes')).toHaveAttribute('data-tr-tab', '0');
				await row(h, 'notes').focus();
				await expect(h.stage.getByTestId('dot-notes')).toHaveAttribute('tabindex', '0');
			});
		});

		test.describe('cut labels', () => {
			test('a label cut by the ellipsis gets its full text as a tooltip, hidden from assistive tech; a whole one gets none', async ({ h }) => {
				await h.mount('TreeOptions', { longLabel: true, width: 260, actions: true, actionsVisibility: 'always', status: true });
				const lbl = row(h, 'routes').locator('.lbl');
				expect(await lbl.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
				await expect(lbl).not.toHaveAttribute('title', /./);
				await h.page.mouse.move(0, 0);
				await lbl.hover();
				const tip = h.page.locator('.tr-tip, [role=tooltip]');
				await expect(tip).toContainText('Hydrography and drainage basins of the upper river valley (2026 survey) \u2014 Updated hourly');
				await expect(row(h, 'routes')).not.toHaveAttribute('aria-describedby', /-tip/); // it repeats the row's name: no description
				await expect(lbl).not.toHaveAttribute('aria-describedby', /./);
				await h.page.mouse.move(0, 0);
				await expect(tip).toHaveCount(0);
				await row(h, 'units').locator('.lbl').hover();
				await h.page.waitForTimeout(500);
				await expect(tip).toHaveCount(0);
				await expectNoAxeViolations(h);
			});

			test('on a touch screen a long-press on a cut label shows it', async ({ h }) => {
				await h.mount('TreeOptions', { longLabel: true, width: 260 });
				await coarse(h, async () => {
					const b = (await row(h, 'routes').locator('.lbl').boundingBox())!;
					const cdp = await h.page.context().newCDPSession(h.page);
					const pt = [{ x: b.x + 20, y: b.y + b.height / 2 }];
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
					await expect(h.page.locator('.tr-tip, [role=tooltip]')).toContainText('Hydrography', { timeout: 3000 });
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
					await cdp.detach();
				});
			});
		});
	});
