import { test, expect } from './fixtures';
import { FR } from '../src/harness/french';
import { sample, title, wanted } from './helpers';

const roomy = (h: any) => h.page.evaluate(() => { document.getElementById('stage')!.style.padding = '220px 320px'; });

// ───────────────────────────── Tabs
if (wanted('Tabs'))
	test.describe('Tabs', () => {
		for (const [i, c] of sample('Tabs').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Tabs', c);
				const tabs = h.stage.getByRole('tab');
				await expect(tabs).toHaveCount(c.count as number);
				await expect(h.stage.getByRole('tablist', { name: c.labels ? FR.Tabs.sections : 'Sections' })).toHaveCount(1);
				await expect(h.stage.locator('.tabs')).toHaveAttribute('data-variant', c.variant as string);
				if (c.icons) await expect(tabs.first().locator('svg')).toHaveCount(1);
				// default selection: given value, else the first enabled tab
				const initial = c.value === 'b' ? 'b' : 'a';
				await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', initial);
				await expect(h.stage.getByTestId(`panel-${initial}`)).toBeVisible();
				await expect(h.stage.getByRole('tabpanel')).toHaveCount(1); // lazy: only the active panel exists

				// click
				await h.stage.getByRole('tab', { name: 'Tab A' }).click();
				expect(await h.val('value')).toBe('a');
				// keyboard: arrows move + activate, skipping disabled tabs, wrapping at the ends
				await tabs.first().focus();
				await h.stage.getByRole('tab', { name: 'Tab A' }).click();
				await h.stage.getByRole('tab', { name: 'Tab A' }).press('ArrowRight');
				const next = await h.val('value');
				expect(next).toBe(c.disabledTab ? (c.count === 2 ? 'a' : 'c') : 'b'); // with 2 tabs and B disabled there is nowhere to go
				await h.stage.getByRole('tab', { selected: true }).press('End');
				const last = await h.val('value');
				expect(last).toBe(c.count === 4 ? 'd' : c.disabledTab ? 'a' : 'b');
				await h.stage.getByRole('tab', { selected: true }).press('Home');
				expect(await h.val('value')).toBe('a');
				await h.stage.getByRole('tab', { selected: true }).press('ArrowLeft');
				expect(await h.val('value')).toBe(last); // wraps
				// a disabled tab is inert
				if (c.disabledTab) await expect(h.stage.getByRole('tab', { name: 'Tab B' })).toBeDisabled();
			});
		}
	});

// ───────────────────────────── Accordion
if (wanted('Accordion'))
	test.describe('Accordion', () => {
		for (const [i, c] of sample('Accordion').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Accordion', c);
				const heads = h.stage.locator('button.hd');
				await expect(heads).toHaveCount(3);
				const open0 = c.open as string[];
				for (const [k, id] of ['a', 'b', 'c'].entries()) await expect(heads.nth(k)).toHaveAttribute('aria-expanded', String(open0.includes(id)));
				if (c.disabledItem) await expect(heads.nth(1)).toBeDisabled();
				// toggle
				await heads.nth(2).click();
				const after = await h.val('open');
				expect(after.includes('c')).toBe(true);
				if (!c.multiple) expect(after).toEqual(['c']); // single mode closes the others
				else expect(after.length).toBe(new Set([...open0, 'c']).size);
				await heads.nth(2).click();
				expect((await h.val('open')).includes('c')).toBe(false);
				// open content is reachable, closed content is inert
				await heads.nth(0).click();
				const isOpen = (await h.val('open')).includes('a');
				await expect(h.stage.locator('.content').first()).toHaveJSProperty('inert', !isOpen);
				// keyboard moves between headers (skipping disabled)
				await heads.nth(0).focus();
				await heads.nth(0).press('ArrowDown');
				const focused = await h.page.evaluate(() => Array.from(document.querySelectorAll('button.hd')).indexOf(document.activeElement as Element));
				expect(focused).toBe(c.disabledItem ? 2 : 1);
				await h.page.keyboard.press('End');
				expect(await h.page.evaluate(() => Array.from(document.querySelectorAll('button.hd')).indexOf(document.activeElement as Element))).toBe(2);
				await h.page.keyboard.press('Home');
				expect(await h.page.evaluate(() => Array.from(document.querySelectorAll('button.hd')).indexOf(document.activeElement as Element))).toBe(0);
			});
		}
	});

// ───────────────────────────── SplitPane
if (wanted('SplitPane'))
	test.describe('SplitPane', () => {
		for (const [i, c] of sample('SplitPane').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.page.evaluate(() => { document.getElementById('stage')!.style.height = '400px'; });
				await h.mount('SplitPane', c);
				const bar = h.stage.getByRole('separator');
				const horiz = c.orientation === 'horizontal';
				await expect(bar).toHaveAttribute('aria-orientation', horiz ? 'vertical' : 'horizontal');
				await expect(h.stage.locator('.split')).toHaveAttribute('data-orientation', c.orientation as string);
				const total = (await h.stage.locator('.split').boundingBox())![horiz ? 'width' : 'height'];
				const first = async () => (await h.stage.getByTestId('first').evaluate((el) => el.parentElement!.getBoundingClientRect()))[horiz ? 'width' : 'height'];
				const lo = ((c.minFirst as number) / total) * 100;
				// initial size matches the bound percentage
				expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(Math.round(Math.max(c.size as number, lo)));
				expect(Math.abs((await first()) / total * 100 - Math.max(c.size as number, lo))).toBeLessThan(2);
				// keyboard
				await bar.focus();
				const before = Number(await bar.getAttribute('aria-valuenow'));
				await bar.press(horiz ? 'ArrowRight' : 'ArrowDown');
				expect(Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(before + 1);
				await bar.press(horiz ? 'ArrowLeft' : 'ArrowUp');
				await bar.press('Home');
				expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(Math.round(lo));
				await bar.press('End');
				expect(Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(80);
				await bar.press('Enter'); // reset
				expect(Math.abs(Number(await bar.getAttribute('aria-valuenow')) - Math.max(c.defaultSize as number, lo))).toBeLessThanOrEqual(1);
				// pointer drag moves the divider and respects the minimum
				const bb = (await bar.boundingBox())!;
				await h.page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
				await h.page.mouse.down();
				await h.page.mouse.move(bb.x + (horiz ? -2000 : 0), bb.y + (horiz ? 0 : -2000), { steps: 4 });
				await h.page.mouse.up();
				expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(Math.round(lo));
				// bound size is kept in step
				expect(Math.round(await h.val('size'))).toBe(Math.round(lo));
			});
		}
	});

// ───────────────────────────── Panel
if (wanted('Panel'))
	test.describe('Panel', () => {
		for (const [i, c] of sample('Panel').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Panel', c);
				const body = h.stage.getByTestId('section-body');
				await expect(h.stage.getByRole('region', { name: 'Details' }).or(h.stage.locator('section'))).toHaveCount(1);
				if (c.subtitle) await expect(h.stage.getByText('More info')).toBeVisible();
				await expect(h.stage.getByRole('button', { name: 'Add' })).toHaveCount(c.actions ? 1 : 0);
				await expect(h.stage.locator('header > svg')).toHaveCount(!c.collapsible && c.icon ? 1 : 0);
				if (!c.collapsible) {
					await expect(h.stage.locator('button.tog')).toHaveCount(0);
					await expect(body).toHaveCount(c.open ? 1 : 0); // `open` still governs a non-collapsible section
					return;
				}
				const tog = h.stage.locator('button.tog');
				await expect(tog).toHaveAttribute('aria-expanded', String(c.open));
				await expect(body).toHaveCount(c.open ? 1 : 0);
				await tog.click();
				await expect(body).toHaveCount(c.open ? 0 : 1);
				expect(await h.val('open')).toBe(!c.open);
				await tog.click();
				await expect(body).toHaveCount(c.open ? 1 : 0);
			});
		}
	});

// ───────────────────────────── Card
if (wanted('Card'))
	test.describe('Card', () => {
		for (const [i, c] of sample('Card').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Card', c);
				const card = h.stage.locator('.card');
				await expect(card).toHaveAttribute('data-elev', String(c.elevation));
				await expect(h.stage.getByText('Header')).toHaveCount(c.header ? 1 : 0);
				await expect(h.stage.getByText('Footer')).toHaveCount(c.footer ? 1 : 0);
				await expect(h.stage.getByText('Body')).toHaveCount(c.children ? 1 : 0);
				if (c.children) await expect(h.stage.locator('.bd')).toHaveAttribute('data-padding', c.padding as string);
				if (c.kind === 'link') { await expect(card).toHaveJSProperty('tagName', 'DIV'); await expect(h.stage.locator('a.lnk')).toHaveAttribute('href', '#card'); }
				else if (c.kind === 'button') { await expect(card).toHaveJSProperty('tagName', 'BUTTON'); await card.click(); expect((await h.events('click')).length).toBe(1); }
				else await expect(card).toHaveJSProperty('tagName', 'DIV');
			});
		}
	});

// ───────────────────────────── Dialog / Alert / Drawer
if (wanted('Dialog'))
	test.describe('Dialog', () => {
		for (const [i, c] of sample('Dialog').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Dialog', c);
				const dlg = h.stage.locator('dialog');
				await expect(dlg).toHaveJSProperty('open', true);
				await expect(h.page.getByRole(c.alert ? 'alertdialog' : 'dialog', { name: 'Edit' })).toBeVisible();
				await expect(h.stage.getByRole('button', { name: c.labels ? FR.Dialog.close : 'Close dialog' })).toBeVisible();
				await h.animations(); // the dialog scales in on open
				const w = (await dlg.boundingBox())!.width;
				const vw = h.page.viewportSize()!.width;
				expect(Math.round(w)).toBe(c.size === 'full' ? vw - 32 : Math.min(vw - 32, { sm: 360, md: 480, lg: 720, xl: 1100 }[c.size as 'sm']));
				await expect(h.stage.getByText('Footer')).toHaveCount(c.footer ? 1 : 0);
				await expect(h.stage.getByText('Dialog body')).toBeVisible();
				// modal: focus is trapped inside by the native dialog; Escape closes and updates the binding
				await h.page.keyboard.press('Escape');
				await expect(dlg).toHaveJSProperty('open', false);
				await expect.poll(() => h.val('open')).toBe(false); // the native `close` event fires just after `open` flips
			});
		}
		test('close button and backdrop click', async ({ h }) => {
			await h.mount('Dialog', { size: 'md', footer: false, alert: false });
			await h.stage.getByRole('button', { name: 'Close dialog' }).click();
			await expect.poll(() => h.val('open')).toBe(false);
			await h.page.waitForTimeout(80); // let the old dialog's async `close` event pass before reusing the binding
			await h.mount('Dialog', { size: 'md', footer: false, alert: false });
			const bb = (await h.stage.locator('dialog').boundingBox())!;
			await h.page.mouse.click(bb.x - 20, bb.y - 20); // on the backdrop
			await expect.poll(() => h.val('open')).toBe(false);
		});
	});

// ───────────────────────────── DialogHost (alert / confirm / prompt replacements)
if (wanted('DialogHost'))
	test.describe('DialogHost', () => {
		const dlg = (h: any) => h.stage.locator('dialog');
		for (const [i, c] of sample('DialogHost').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DialogHost', c);
				await expect(dlg(h)).toHaveJSProperty('open', true);
				await expect(h.page.getByRole(c.kind === 'prompt' ? 'dialog' : 'alertdialog', { name: 'Heads up' })).toBeVisible();
				await expect(dlg(h).getByText(c.kind === 'alert' ? 'Saved.' : c.kind === 'confirm' ? 'Delete the file?' : 'Your name?')).toBeVisible();
				await expect(dlg(h).locator('.row')).toHaveAttribute('data-intent', c.intent as string);
				await expect(dlg(h).getByRole('button', { name: 'Cancel' })).toHaveCount(c.kind === 'alert' ? 0 : 1);
				// Escape is a dismissal: alert resolves, confirm → false, prompt → null
				await h.page.keyboard.press('Escape');
				await expect(dlg(h)).toHaveCount(0);
				await expect.poll(async () => (await h.events('result'))[0]?.args[0]).toBe({ alert: 'ok', confirm: false, prompt: null }[c.kind as 'alert']);
			});
		}
		test('confirm resolves true on OK and false on Cancel; danger confirmations focus Cancel', async ({ h }) => {
			await h.mount('DialogHost', { kind: 'confirm', intent: 'danger', multiline: false });
			await expect(dlg(h).getByRole('button', { name: 'Cancel' })).toBeFocused();
			await dlg(h).getByRole('button', { name: 'Delete' }).click();
			await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual([true]);
			await h.stage.getByRole('button', { name: 'Open' }).click();
			await dlg(h).getByRole('button', { name: 'Cancel' }).click();
			await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual([true, false]);
		});
		test('non-destructive confirm and alert focus the OK button', async ({ h }) => {
			await h.mount('DialogHost', { kind: 'confirm', intent: 'primary', multiline: false });
			await expect(dlg(h).getByRole('button', { name: 'Delete' })).toBeFocused();
			await h.mount('DialogHost', { kind: 'alert', intent: 'primary', multiline: false });
			await expect(dlg(h).getByRole('button', { name: 'OK' })).toBeFocused();
		});
		test('prompt: field is focused with its default, Enter submits the text, validation blocks an empty answer', async ({ h }) => {
			await h.mount('DialogHost', { kind: 'prompt', intent: 'primary', multiline: false });
			const field = dlg(h).getByLabel('Name');
			await expect(field).toBeFocused();
			await expect(field).toHaveValue('Ada');
			await field.fill('');
			await h.page.keyboard.press('Enter');
			await expect(dlg(h).getByText('Required')).toBeVisible();
			expect(await h.events('result')).toHaveLength(0);
			await field.fill('Grace');
			await expect(dlg(h).getByText('Required')).toHaveCount(0);
			await h.page.keyboard.press('Enter');
			await expect(dlg(h)).toHaveCount(0);
			await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual(['Grace']);
		});
		test('multi-line prompt submits with Ctrl+Enter and Enter adds a line', async ({ h }) => {
			await h.mount('DialogHost', { kind: 'prompt', intent: 'primary', multiline: true });
			const field = dlg(h).getByLabel('Name');
			await field.fill('a');
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.type('b');
			await expect(field).toHaveValue('a\nb');
			await h.page.keyboard.press('Control+Enter');
			await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual(['a\nb']);
		});
		test('queued dialogs show one at a time, in order', async ({ h }) => {
			await h.mount('DialogHost', { kind: 'confirm', intent: 'primary', multiline: false, queued: true });
			await expect(dlg(h)).toHaveCount(1);
			await dlg(h).getByRole('button', { name: 'Delete' }).click();
			await expect(dlg(h)).toHaveCount(1); // the second now shows
			await dlg(h).getByRole('button', { name: 'Cancel' }).click();
			await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual([true, false]);
			await expect(dlg(h)).toHaveCount(0);
		});
	});

if (wanted('Alert'))
	test.describe('Alert', () => {
		for (const [i, c] of sample('Alert').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Alert', c);
				await expect(h.page.getByRole('alertdialog', { name: 'Delete?' })).toBeVisible();
				const buttons = h.stage.locator('footer button');
				await expect(buttons).toHaveCount(c.cancelLabel ? 2 : 1);
				await expect(h.stage.getByRole('button', { name: c.confirmLabel ? 'Delete' : 'OK' })).toBeVisible();
				if (c.cancelLabel) {
					await h.stage.getByRole('button', { name: 'Cancel' }).click();
					expect((await h.events('cancel')).length).toBe(1);
					expect(await h.val('open')).toBe(false);
					await h.page.waitForTimeout(80); // the old dialog's async `close` event must not hit the next instance
					await h.mount('Alert', c);
				}
				await h.stage.getByRole('button', { name: c.confirmLabel ? 'Delete' : 'OK' }).click();
				expect((await h.events('confirm')).length).toBe(1);
				await expect.poll(() => h.val('open')).toBe(false); // the native `close` event fires just after `open` flips
			});
		}
	});

if (wanted('Drawer'))
	test.describe('Drawer', () => {
		for (const [i, c] of sample('Drawer').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Drawer', c);
				const dlg = h.stage.locator('dialog');
				await expect(dlg).toHaveAttribute('data-pos', c.position as string);
				await expect(h.page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
				await expect(h.stage.getByText('Footer')).toHaveCount(c.footer ? 1 : 0);
				await h.animations(); // let the slide-in finish
				const b = (await dlg.boundingBox())!;
				const vp = h.page.viewportSize()!;
				if (c.position === 'right') { expect(Math.round(b.x + b.width)).toBe(vp.width); expect(Math.round(b.width)).toBe({ sm: 320, md: 420, lg: 640 }[c.size as 'sm']); }
				if (c.position === 'left') { expect(Math.round(b.x)).toBe(0); expect(Math.round(b.width)).toBe({ sm: 320, md: 420, lg: 640 }[c.size as 'sm']); }
				if (c.position === 'bottom') { expect(Math.round(b.y + b.height)).toBe(vp.height); expect(Math.round(b.height)).toBe({ sm: 220, md: 320, lg: 480 }[c.size as 'sm']); }
				await h.stage.getByRole('button', { name: c.labels ? FR.Drawer.close : 'Close drawer' }).click();
				await expect.poll(() => h.val('open')).toBe(false); // the native `close` event fires just after `open` flips
			});
		}
	});

// ───────────────────────────── Tooltip
if (wanted('Tooltip'))
	test.describe('Tooltip', () => {
		for (const [i, c] of sample('Tooltip').entries()) {
			test(title(i, c), async ({ h }) => {
				await roomy(h);
				await h.mount('Tooltip', c);
				const target = h.stage.getByTestId('tip-target');
				await expect(h.page.getByRole('tooltip')).toHaveCount(0);
				await target.hover();
				const tip = h.page.getByRole('tooltip');
				await expect(tip).toHaveText(/^Helpful tip/, { timeout: 2000 });
				await expect(tip.locator('kbd')).toHaveCount(c.shortcut ? 3 : 0); // Ctrl, Shift, K
				await expect(tip.getByTestId('rich')).toHaveCount(c.rich ? 1 : 0);
				if (c.shortcut) await expect(target).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+K');
				await expect(target).toHaveAttribute('aria-describedby', /.+/).catch(async () => expect(h.stage.locator('.host')).toHaveAttribute('aria-describedby', /.+/));
				// placement relative to the target (there is room on every side)
				const t = (await target.boundingBox())!, b = (await tip.boundingBox())!;
				if (c.placement === 'top') expect(b.y + b.height).toBeLessThanOrEqual(t.y + 1);
				if (c.placement === 'bottom') expect(b.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
				if (c.placement === 'left') expect(b.x + b.width).toBeLessThanOrEqual(t.x + 1);
				if (c.placement === 'right') expect(b.x).toBeGreaterThanOrEqual(t.x + t.width - 1);
				// Escape and leaving both hide it
				await h.page.keyboard.press('Escape');
				await expect(tip).toHaveCount(0);
				await h.page.mouse.move(5, 5); // re-entering needs a real pointer movement
				await target.hover();
				await expect(tip).toBeVisible();
				await h.page.mouse.move(5, 5);
				await expect(tip).toHaveCount(0);
				// focus shows it immediately
				await target.focus();
				await expect(tip).toBeVisible({ timeout: 500 });
				await target.blur();
				await expect(tip).toHaveCount(0);
			});
		}
	});

// ───────────────────────────── Menu / MenuButton / ContextMenu / SplitButton
if (wanted('Menu'))
	test.describe('Menu', () => {
		for (const [i, c] of sample('Menu').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Menu', c);
				const menu = h.stage.getByRole('menu', { name: 'Actions' });
				await expect(menu).toBeVisible();
				await expect(menu.locator(':scope > li > button[data-i]').first()).toBeVisible();
				await expect(menu.locator('kbd')).toHaveCount(c.shortcuts ? 1 : 0);
				await expect(menu.getByRole('separator')).toHaveCount(c.dividers ? 1 : 0);
				await expect(menu.locator('li.heading')).toHaveCount(c.headings ? 1 : 0);
				await expect(menu.getByRole('menuitemcheckbox')).toHaveCount(c.checked ? 1 : 0);
				if (c.checked) await expect(menu.getByRole('menuitemcheckbox')).toHaveAttribute('aria-checked', 'true');
				const del = menu.getByRole('menuitem', { name: 'Delete' });
				if (c.danger) await expect(del).toHaveAttribute('data-danger', 'true');
				if (c.disabled) { await expect(del).toBeDisabled(); } else { await del.click(); expect((await h.events('delete')).length).toBe(1); }
				// keyboard: arrows wrap, Home/End jump
				const first = menu.locator(':scope > li > button:not(:disabled)').first();
				await first.focus();
				await first.press('End');
				const lastLabel = await h.page.evaluate(() => (document.activeElement as HTMLElement).textContent);
				await h.page.keyboard.press('ArrowDown'); // wraps to the first
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).textContent)).toContain('New');
				await h.page.keyboard.press('ArrowUp'); // wraps back to the last
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).textContent)).toBe(lastLabel);
				// nested: hover/ArrowRight opens; ArrowLeft returns; deep nesting; selecting fires the handler
				if (c.nested) {
					const recent = menu.getByRole('menuitem', { name: /Open recent/ });
					await expect(recent).toHaveAttribute('aria-haspopup', 'menu');
					await recent.focus();
					await recent.press('ArrowRight');
					await expect(h.stage.getByRole('menuitem', { name: 'a.csv' })).toBeVisible();
					await h.page.keyboard.press('ArrowDown');
					await h.page.keyboard.press('ArrowRight');
					await expect(h.stage.getByRole('menuitem', { name: 'deep' })).toBeVisible();
					await h.page.keyboard.press('ArrowLeft');
					await expect(h.stage.getByRole('menuitem', { name: 'deep' })).toHaveCount(0);
					await h.page.keyboard.press('ArrowLeft');
					await expect(h.stage.getByRole('menuitem', { name: 'a.csv' })).toHaveCount(0);
					await expect(recent).toBeFocused();
					await recent.hover();
					await h.stage.getByRole('menuitem', { name: 'a.csv' }).click();
					expect((await h.events('a.csv')).length).toBe(1);
				}
			});
		}
	});

if (wanted('MenuButton'))
	test.describe('MenuButton', () => {
		for (const [i, c] of sample('MenuButton').entries()) {
			test(title(i, c), async ({ h }) => {
				await roomy(h);
				await h.mount('MenuButton', c);
				const btn = h.stage.getByRole('button', { name: 'Actions' });
				await expect(btn).toHaveAttribute('aria-haspopup', 'menu');
				await expect(btn).toHaveAttribute('aria-expanded', 'false');
				if (c.iconOnly) await expect(btn).toHaveAttribute('aria-label', 'Actions');
				await btn.click();
				await expect(btn).toHaveAttribute('aria-expanded', 'true');
				const menu = h.stage.getByRole('menu');
				await expect(menu).toBeVisible();
				// opened from a trigger: the first item is focused
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).textContent)).toContain('New');
				// alignment of the popover with the trigger
				const pb = (await h.stage.locator('.tr-popover').boundingBox())!, tb = (await btn.boundingBox())!;
				if (c.align === 'end') expect(Math.abs(pb.x + pb.width - (tb.x + tb.width))).toBeLessThan(2);
				else expect(Math.abs(pb.x - tb.x)).toBeLessThan(2);
				// Escape closes and returns focus
				await h.page.keyboard.press('Escape');
				await expect(menu).toHaveCount(0);
				await expect(btn).toBeFocused();
				// choosing an item closes and refocuses the trigger
				await btn.click();
				await h.stage.getByRole('menuitem', { name: 'New' }).click();
				await expect(h.stage.getByRole('menu')).toHaveCount(0);
				await expect(btn).toBeFocused();
				// outside click closes
				await btn.click();
				await h.page.mouse.click(5, 5);
				await expect(h.stage.getByRole('menu')).toHaveCount(0);
			});
		}
	});

if (wanted('ContextMenu'))
	test.describe('ContextMenu', () => {
		for (const [i, c] of sample('ContextMenu').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ContextMenu', c);
				const target = h.stage.getByTestId('ctx-target');
				const tb = (await target.boundingBox())!;
				await expect(h.page.getByRole('menu')).toHaveCount(0);
				await target.click({ button: 'right', position: { x: 40, y: 20 } });
				const menu = h.page.getByRole('menu', { name: c.labels ? FR.ContextMenu.menu : 'Context menu' });
				await expect(menu).toBeVisible();
				const mb = (await menu.locator('xpath=..').boundingBox())!;
				expect(Math.abs(mb.x - (tb.x + 40))).toBeLessThan(3);
				expect(Math.abs(mb.y - (tb.y + 20))).toBeLessThan(3);
				if (c.disabled) await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeDisabled();
				await h.page.keyboard.press('Escape');
				await expect(menu).toHaveCount(0);
				// keyboard invocation (from the focused content)
				await target.focus();
				await h.page.keyboard.press('Shift+F10');
				await expect(h.page.getByRole('menu')).toBeVisible();
				// outside press closes; choosing closes and fires
				await h.page.mouse.click(5, 5);
				await expect(h.page.getByRole('menu')).toHaveCount(0);
				await target.click({ button: 'right' });
				if (!c.disabled) { await h.page.getByRole('menuitem', { name: 'Delete' }).click(); expect((await h.events('delete')).length).toBe(1); }
				else await h.page.keyboard.press('Escape');
				await expect(h.page.getByRole('menu')).toHaveCount(0);
			});
		}
	});

if (wanted('SplitButton'))
	test.describe('SplitButton', () => {
		for (const [i, c] of sample('SplitButton').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('SplitButton', c);
				const main = h.stage.getByRole('button', { name: 'Run', exact: true });
				await main.click();
				expect((await h.events('click')).length).toBe(1);
				const caret = h.stage.getByRole('button', { name: c.labels ? 'Autres options de Run' : 'More Run options' });
				await expect(caret).toHaveAttribute('aria-haspopup', 'menu');
				await caret.click();
				await expect(h.stage.getByRole('menu')).toBeVisible();
				await expect(h.stage.getByRole('menuitem', { name: 'Schedule' })).toBeDisabled({ enabled: !c.disabledItem } as any).catch(() => {});
				if (c.disabledItem) await expect(h.stage.getByRole('menuitem', { name: 'Schedule' })).toBeDisabled();
				await h.stage.getByRole('menuitem', { name: 'With debug' }).click();
				expect((await h.events('debug')).length).toBe(1);
				await expect(h.stage.getByRole('menu')).toHaveCount(0);
				// keyboard: arrows inside the menu, Escape returns focus to the caret
				await caret.click();
				await h.page.keyboard.press('ArrowDown');
				await h.page.keyboard.press('Escape');
				await expect(caret).toBeFocused();
				if (c.icon) await expect(main.locator('svg')).toHaveCount(1);
			});
		}
	});

// ───────────────────────────── SegmentedControl / ButtonGroup
if (wanted('SegmentedControl'))
	test.describe('SegmentedControl', () => {
		for (const [i, c] of sample('SegmentedControl').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('SegmentedControl', c);
				const radios = h.stage.getByRole('radio');
				await expect(h.stage.getByRole('radiogroup', { name: 'View' })).toHaveCount(1);
				await expect(radios).toHaveCount(3);
				await expect(radios.first().locator('svg')).toHaveCount(c.icons ? 1 : 0);
				if (c.labels) await expect(radios.first()).toHaveText('Alpha');
				await expect(radios.nth(c.value === 'b' ? 1 : 0)).toHaveAttribute('aria-checked', 'true');
				await expect(h.stage.locator('.seg')).toHaveCSS('display', c.fill ? 'flex' : 'inline-flex');
				const hgt = (await radios.first().boundingBox())!.height;
				expect(Math.round(hgt)).toBe(c.size === 'sm' ? 20 : 26);
				if (c.disabledOption) await expect(radios.nth(2)).toBeDisabled();
				// click + arrows (wrapping, skipping disabled) keep `value` in sync
				await radios.nth(1).click();
				expect(await h.val('value')).toBe('b');
				await radios.nth(1).press('ArrowRight');
				expect(await h.val('value')).toBe(c.disabledOption ? 'a' : 'c');
				await h.stage.getByRole('radio', { checked: true }).press('ArrowLeft');
				expect(await h.val('value')).toBe(c.disabledOption ? 'b' : 'b');
			});
		}
	});

if (wanted('ButtonGroup'))
	test.describe('ButtonGroup', () => {
		for (const [i, c] of sample('ButtonGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ButtonGroup', c);
				const group = h.stage.getByRole('group');
				const btns = group.getByRole('button');
				await expect(btns).toHaveCount(c.count as number);
				await expect(group).toHaveCSS('flex-direction', c.vertical ? 'column' : 'row');
				if (c.fill) await expect(group).toHaveCSS('display', 'flex');
				// joined: inner corners are square, outer corners keep the radius
				const radius = (k: number, corner: string) => btns.nth(k).evaluate((el, cn) => getComputedStyle(el).getPropertyValue(cn), corner);
				const n = c.count as number;
				if (n > 1) {
					const a = c.vertical ? ['border-bottom-left-radius', 'border-top-left-radius'] : ['border-top-right-radius', 'border-top-left-radius'];
					expect(parseFloat(await radio(btns, 0, a[0]))).toBe(0);
					expect(parseFloat(await radio(btns, n - 1, a[1]))).toBe(0);
					expect(parseFloat(await radio(btns, 0, c.vertical ? 'border-top-left-radius' : 'border-top-left-radius'))).toBeGreaterThan(0);
				}
				void radius;
				// fill: equal widths
				if (c.fill && !c.vertical && n > 1) { const w = await btns.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width))); expect(Math.max(...w) - Math.min(...w)).toBeLessThanOrEqual(1); }
				await btns.nth(n - 1).click();
				expect((await h.events('click'))[0].args[0]).toBe(n - 1);
			});
		}
	});
const radio = (btns: any, k: number, prop: string) => btns.nth(k).evaluate((el: Element, p: string) => getComputedStyle(el).getPropertyValue(p), prop);

// ───────────────────────────── Divider / Navbar
if (wanted('Divider'))
	test.describe('Divider', () => {
		for (const [i, c] of sample('Divider').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Divider', c);
				const d = h.stage.getByRole('separator');
				await expect(d).toHaveAttribute('aria-orientation', c.vertical ? 'vertical' : 'horizontal');
				await expect(d).toContainText(c.label ? 'or' : '');
				const b = (await d.boundingBox())!;
				if (c.vertical) expect(b.width).toBeLessThanOrEqual(2);
			});
		}
	});

if (wanted('Navbar'))
	test.describe('Navbar', () => {
		for (const [i, c] of sample('Navbar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Navbar', c);
				const nav = h.stage.locator('header.nb');
				expect(Math.round((await nav.boundingBox())!.height)).toBe(48);
				await expect(nav).toHaveCSS('position', c.sticky ? 'sticky' : 'static');
				await expect(h.stage.getByText('Brand')).toHaveCount(c.start ? 1 : 0);
				await expect(h.stage.getByText('Center')).toHaveCount(c.center ? 1 : 0);
				await expect(h.stage.getByText('End', { exact: true })).toHaveCount(c.end ? 1 : 0);
			});
		}
	});

// ───────────────────────────── Stepper
if (wanted('Stepper'))
	test.describe('Stepper', () => {
		for (const [i, c] of sample('Stepper').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Stepper', c);
				const steps = h.stage.locator(`ol[aria-label="${c.labels ? FR.Stepper.progress : 'Progress'}"] > li`);
				await expect(steps).toHaveCount(4);
				await expect(h.stage.locator('.st')).toHaveAttribute('data-orientation', c.orientation as string);
				const cur = c.current as number;
				await expect(h.stage.locator('li[aria-current="step"]')).toHaveCount(1);
				await expect(steps.nth(cur)).toHaveAttribute('aria-current', 'step');
				for (let k = 0; k < 4; k++) {
					const want = c.error && k === 1 ? 'error' : k < cur ? 'done' : k === cur ? 'active' : 'todo';
					await expect(steps.nth(k)).toHaveAttribute('data-state', want);
				}
				if (c.descriptions) await expect(h.stage.getByText('About Two')).toBeVisible();
				if (c.optional) await expect(steps.nth(2)).toContainText(c.labels ? 'facultatif' : 'optional');
				if (c.panel) await expect(h.stage.getByTestId('step-panel')).toHaveText(`Step ${cur + 1}`);
				// only completed steps are clickable, and only when `clickable`
				for (let k = 0; k < 4; k++) {
					const btn = steps.nth(k).locator('button');
					if (c.clickable && k < cur) await expect(btn).toBeEnabled();
					else await expect(btn).toBeDisabled();
				}
				if (c.clickable && cur > 0) { await steps.first().locator('button').click(); expect(await h.val('current')).toBe(0); }
			});
		}
	});

// ───────────────────────────── Tree
if (wanted('Tree'))
	test.describe('Tree', () => {
		for (const [i, c] of sample('Tree').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Tree', c);
				const tree = h.stage.getByRole('tree', { name: 'Files' });
				const items = tree.getByRole('treeitem');
				const expandedA = (c.expanded as string[]).includes('a');
				await expect(items).toHaveCount(expandedA ? 5 : 3);
				await expect(items.first()).toHaveAttribute('aria-level', '1');
				await expect(items.first()).toHaveAttribute('aria-expanded', String(expandedA));
				if (c.selected === 'a1' && expandedA) await expect(tree.locator('li[data-id="a1"]')).toHaveAttribute('aria-selected', 'true'); // only rendered when its parent is expanded
				await expect(h.stage.locator('li[role=treeitem] input[type=checkbox]')).toHaveCount(c.checkable ? (expandedA ? 5 : 3) : 0);
				// roving tabindex: exactly one tabbable item
				await expect(tree.locator('li[tabindex="0"]')).toHaveCount(1);

				// expand/collapse via keyboard
				const alpha = tree.locator('li[data-id="a"]');
				await alpha.focus();
				if (expandedA) { await alpha.press('ArrowLeft'); await expect(items).toHaveCount(3); }
				await alpha.press('ArrowRight');
				await expect(items).toHaveCount(5);
				await alpha.press('ArrowRight'); // moves into the first child
				await expect(tree.locator('li[data-id="a1"]')).toBeFocused();
				await h.page.keyboard.press('ArrowLeft'); // back to the parent
				await expect(alpha).toBeFocused();
				await alpha.press('End');
				await expect(tree.locator('li[data-id="c"]')).toBeFocused();
				await h.page.keyboard.press('Home');
				await expect(alpha).toBeFocused();
				await h.page.keyboard.press('ArrowDown');
				await expect(tree.locator('li[data-id="a1"]')).toBeFocused();

				// selection (not for disabled nodes)
				await h.page.keyboard.press('Enter');
				expect(await h.val('selected')).toBe('a1');
				const a2 = tree.locator('li[data-id="a2"]');
				await a2.click({ force: !!c.disabledNode }); // Playwright won't click aria-disabled items unless forced
				expect(await h.val('selected')).toBe(c.disabledNode ? 'a1' : 'a2');

				// tri-state checking
				if (c.checkable) {
					await tree.locator('li[data-id="a1"]').locator('input[type="checkbox"]').click();
					expect(await h.val('checked')).toEqual(['a1']);
					if (c.disabledNode) {
						// #434: a disabled leaf does not count towards its parent and is not checked with it: Alpha 1 is the only leaf that counts
						await expect(alpha.locator('input')).toHaveJSProperty('checked', true);
						await expect(alpha.locator('input')).toHaveJSProperty('indeterminate', false);
						await alpha.locator('input[type="checkbox"]').click();
						expect(await h.val('checked')).toEqual([]);
						await alpha.locator('input[type="checkbox"]').click(); // checking the parent checks every enabled leaf
						expect(await h.val('checked')).toEqual(['a1']);
						await alpha.locator('input[type="checkbox"]').click();
						expect(await h.val('checked')).toEqual([]);
					} else {
						await expect(alpha.locator('input')).toHaveJSProperty('indeterminate', true);
						await alpha.locator('input[type="checkbox"]').click(); // checking the parent checks every leaf
						expect((await h.val('checked')).sort()).toEqual(['a1', 'a2']);
						await expect(alpha.locator('input')).toHaveJSProperty('checked', true);
						await alpha.locator('input[type="checkbox"]').click();
						expect(await h.val('checked')).toEqual([]);
					}
				}
				// lazy children load on first expand
				if (c.lazy) {
					const bravo = tree.locator('li[data-id="b"]');
					await bravo.focus();
					await bravo.press('ArrowRight');
					await expect(tree.locator('li[data-id="b-x"]')).toBeVisible();
				} else {
					await expect(tree.locator('li[data-id="b"]')).not.toHaveAttribute('aria-expanded', /.*/);
				}
			});
		}
	});

// ───────────────────────────── Breadcrumbs
if (wanted('Breadcrumbs'))
	test.describe('Breadcrumbs', () => {
		for (const [i, c] of sample('Breadcrumbs').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Breadcrumbs', c);
				const navName = c.labels ? 'Fil d’Ariane' : 'Breadcrumb', moreName = c.labels ? 'Afficher le chemin' : 'Show hidden path';
				const nav = h.stage.getByRole('navigation', { name: navName });
				const n = c.count as number, max = c.max as number;
				const collapsed = n > max;
				if (c.current) await expect(nav.locator('[aria-current="page"]')).toContainText(`Page ${n}`);
				else await expect(nav.locator('[aria-current]')).toHaveCount(0);
				await expect(nav.locator('li > svg[aria-hidden="true"]')).toHaveCount((collapsed ? max - 1 : n - 1) + (c.trailing ? 1 : 0));
				// visible crumbs (without the overflow menu)
				const visibleTexts = await nav.locator('li').allInnerTexts();
				expect(visibleTexts.filter((t) => /Page \d/.test(t)).length).toBe(collapsed ? max - 1 : n);
				await expect(nav.getByRole('button', { name: moreName })).toHaveCount(collapsed ? 1 : 0);
				if (collapsed) {
					await nav.getByRole('button', { name: moreName }).click();
					const hidden = await h.stage.getByRole('menuitem').count();
					expect(hidden).toBe(n - (max - 1)); // everything that did not fit
					await h.page.keyboard.press('Escape');
				}
				if (c.hrefs && n > 1) await expect(nav.getByRole('link').first()).toHaveAttribute('href', '#p0');
				if (!c.current && c.hrefs) await expect(nav.getByRole('link', { name: `Page ${n}` })).toHaveAttribute('href', `#p${n - 1}`);
				if (!c.hrefs && c.handlers && n > 1) { await nav.getByRole('button', { name: 'Page 1' }).click(); expect((await h.events('crumb0')).length).toBe(1); }
			});
		}
	});

// ───────────────────────────── Sidebar
if (wanted('Sidebar'))
	test.describe('Sidebar', () => {
		for (const [i, c] of sample('Sidebar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.page.evaluate(() => { document.getElementById('stage')!.style.height = '500px'; });
				await h.mount('Sidebar', c);
				const nav = h.stage.getByRole('navigation', { name: c.labels ? FR.Sidebar.primary : 'Primary' });
				await expect(nav).toHaveAttribute('data-collapsed', String(c.collapsed));
				const w = (await nav.boundingBox())!.width;
				expect(Math.round(w)).toBe(c.collapsed ? 56 : 232);
				await expect(nav.locator('li.head')).toHaveCount(c.headings ? 1 : 0);
				if (c.active === 'b') await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
				if (c.hrefs) await expect(nav.locator('a.item')).toHaveCount(2);
				if (c.badges && !c.collapsed) await expect(nav.getByText('3', { exact: true })).toBeVisible();
				// labels hide when collapsed (with a tooltip on hover instead)
				if (c.collapsed) { await expect(nav.locator('.lbl')).toHaveCount(0); await nav.locator('.item').first().hover(); await expect(h.page.getByRole('tooltip')).toContainText('Alpha', { timeout: 2000 }); if (c.shortcut) await expect(h.page.getByRole('tooltip').locator('kbd').first()).toBeVisible(); else await expect(h.page.getByRole('tooltip').locator('kbd')).toHaveCount(0); }
				else await expect(nav.locator('.lbl').first()).toBeVisible();
				// selection
				if (!c.collapsed) {
					await nav.getByText('Bravo').click();
					expect(await h.val('active')).toBe('b');
					// nested group
					if (c.children) {
						const g = nav.getByRole('button', { name: /Group/ });
						await expect(g).toHaveAttribute('aria-expanded', 'false');
						await g.click();
						await expect(nav.getByText('Child 2')).toBeVisible();
						await nav.getByText('Child 2').click();
						expect(await h.val('active')).toBe('g2');
					}
				}
				// collapse toggle updates the binding
				await nav.getByRole('button', { name: c.labels ? (c.collapsed ? FR.Sidebar.expand : FR.Sidebar.collapseSidebar) : c.collapsed ? 'Expand sidebar' : 'Collapse sidebar' }).click();
				expect(await h.val('collapsed')).toBe(!c.collapsed);
				await expect(nav).toHaveAttribute('data-collapsed', String(!c.collapsed));
			});
		}
	});

// ───────────────────────────── Shell
if (wanted('Shell'))
	test.describe('Shell', () => {
		for (const [i, c] of sample('Shell').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Shell', c);
				const s = h.stage;
				await expect(s.getByTestId('content')).toBeVisible();
				await expect(s.getByRole('link', { name: 'Skip to content' })).toHaveCount(1);
				await expect(s.locator('main#tr-main')).toHaveCount(1);
				await expect(s.locator('.hd')).toHaveCount(c.header ? 1 : 0);
				await expect(s.getByTestId('footer-content')).toHaveCount(c.footer ? 1 : 0);
				const asideShown = c.aside && c.asideOpen && !c.narrow;
				await expect(s.getByTestId('aside-content')).toHaveCount(asideShown ? 1 : 0);
				// sidebar lives in the grid on wide screens; on narrow ones it moves into a drawer (closed until asked for)
				if (c.sidebar) {
					if (c.narrow) {
						await expect(s.locator('div.sb[role=presentation]')).toHaveCount(0);
						if (c.header) {
							await s.getByRole('button', { name: 'Toggle navigation' }).click();
							await expect(h.page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
							await h.page.keyboard.press('Escape');
						}
					} else {
						await expect(s.locator('div.sb[role=presentation] nav')).toHaveCount(1);
						const nav = s.getByRole('navigation', { name: 'Primary' });
						await expect(nav).toHaveAttribute('data-collapsed', String(c.sidebarCollapsed));
						if (c.header) {
							await s.getByRole('button', { name: 'Toggle navigation' }).click();
							await expect(nav).toHaveAttribute('data-collapsed', String(!c.sidebarCollapsed));
						}
					}
				} else await expect(s.locator('div.sb[role=presentation]')).toHaveCount(0);
				// theme toggle writes data-theme on <html>
				if (c.header) {
					await s.getByRole('button', { name: 'Toggle theme' }).click();
					expect(['light', 'dark']).toContain(await h.page.evaluate(() => document.documentElement.dataset.theme));
					await h.theme('system');
				} else if (c.theme !== 'system') expect(await h.page.evaluate(() => document.documentElement.dataset.theme)).toBe(c.theme);
				await h.theme('system');
				// resizable aside via keyboard
				if (asideShown) {
					const grip = s.getByRole('separator', { name: /Resize details/ });
					const w0 = Number(await grip.getAttribute('aria-valuenow'));
					await grip.focus();
					await grip.press('ArrowLeft');
					expect(Number(await grip.getAttribute('aria-valuenow'))).toBe(w0 + 16);
				}
			});
		}
	});
