import { test, expect } from './fixtures';

// Remaining branches and functions in the small components: Button's shortcut tooltip and link form, Accordion closing,
// ChipGroup without a value, CommandPalette pointer highlight and click, HoverCard focus exits, Navbar collapsed drawer,
// Shell narrow aside and resize grip, SplitPane zero-size and pointer paths, DialogRequest alert/prompt answers, Icon custom children.

// ───────────────────────────── Button shortcut tooltip and link form
test.describe('Button: shortcut tooltip and link form', () => {
	test('focus after hover keeps a single tooltip (the pending show finds one already mounted)', async ({ h }) => {
		await h.mount('Button', { label: true, shortcut: 'mod+s' });
		const btn = h.stage.getByRole('button');
		await btn.hover();
		await expect(h.page.getByRole('tooltip')).toHaveCount(1, { timeout: 2000 });
		await btn.focus();
		await h.settle(60);
		await expect(h.page.getByRole('tooltip')).toHaveCount(1);
	});

	test('keyboard focus shows the shortcut tooltip at once, and Escape hides it', async ({ h }) => {
		await h.mount('Button', { label: true, shortcut: 'mod+s' });
		const btn = h.stage.getByRole('button');
		await btn.focus();
		await expect(h.page.getByRole('tooltip')).toHaveCount(1, { timeout: 200 });
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
	});

	test('an existing aria-describedby is kept while the tooltip is shown and restored when it hides', async ({ h }) => {
		await h.mount('Button', { label: true, shortcut: 'mod+s', describedby: 'hint' });
		const btn = h.stage.getByRole('button');
		await expect(btn).toHaveAttribute('aria-describedby', 'hint');
		await btn.hover();
		await expect(h.page.getByRole('tooltip')).toHaveCount(1, { timeout: 2000 });
		await expect(btn).toHaveAttribute('aria-describedby', /^hint \S+-tip$/);
		await h.page.mouse.move(2, 2);
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
		await expect(btn).toHaveAttribute('aria-describedby', 'hint');
	});

	test('a link with a shortcut exposes aria-keyshortcuts; a link without one does not', async ({ h }) => {
		await h.mount('Button', { label: true, href: true, shortcut: 'mod+s' });
		await expect(h.stage.locator('a.tr-btn')).toHaveAttribute('aria-keyshortcuts', /.+/);
		await h.mount('Button', { label: true, href: true });
		await expect(h.stage.locator('a.tr-btn')).not.toHaveAttribute('aria-keyshortcuts');
	});
});

// ───────────────────────────── Accordion
test.describe('Accordion: closing items', () => {
	test('clicking an open item closes it; with multiple, the other open items stay open', async ({ h }) => {
		await h.mount('Accordion', { multiple: true, open: ['a', 'b'] });
		await h.stage.getByRole('button', { name: 'Alpha' }).click();
		await expect(h.stage.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-expanded', 'false');
		await expect(h.stage.getByRole('button', { name: 'Bravo' })).toHaveAttribute('aria-expanded', 'true');
		expect(await h.val('open')).toEqual(['b']);
	});

	test('without an open binding the component keeps its own state: nothing expanded, then a click expands', async ({ h }) => {
		await h.mount('Accordion', { unbound: true });
		await expect(h.stage.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-expanded', 'false');
		await h.stage.getByRole('button', { name: 'Alpha' }).click();
		await expect(h.stage.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-expanded', 'true');
	});

	test('without multiple, clicking the open item closes it and leaves nothing open', async ({ h }) => {
		await h.mount('Accordion', { multiple: false, open: ['a'] });
		await h.stage.getByRole('button', { name: 'Alpha' }).click();
		expect(await h.val('open')).toEqual([]);
	});
});

// ───────────────────────────── ChipGroup without a value
test.describe('ChipGroup: multiple without a value', () => {
	test('an undefined value in multiple mode is an empty selection; pressing a chip selects it', async ({ h }) => {
		await h.mount('ChipGroup', { multiple: true }, { props: { value: undefined } });
		const rust = h.stage.getByRole('button', { name: 'Rust' });
		await expect(rust).toHaveAttribute('aria-pressed', 'false');
		await rust.click();
		await expect(rust).toHaveAttribute('aria-pressed', 'true');
		expect(await h.events('change')).toEqual([{ name: 'change', args: [['rust']] }]);
	});
});

// ───────────────────────────── CommandPalette: pointer and click
test.describe('CommandPalette: pointer highlight and click', () => {
	const open = async (h: any, c: Record<string, unknown> = {}) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-lab-recents'));
		await h.mount('PaletteLab', c);
		await h.stage.getByTestId('open-palette').click();
		await expect(h.page.getByRole('combobox', { name: 'Command palette' })).toBeFocused();
	};

	test('moving the pointer onto another option moves the highlight; staying on the highlighted option changes nothing', async ({ h }) => {
		await open(h, {});
		const plain = h.page.getByRole('option', { name: /Plain command/ });
		const another = h.page.getByRole('option', { name: /Another/ });
		await expect(plain).toHaveAttribute('aria-selected', 'true');
		await another.hover();
		await expect(another).toHaveAttribute('aria-selected', 'true');
		await expect(plain).toHaveAttribute('aria-selected', 'false');
		const box = await another.boundingBox();
		await h.page.mouse.move(box!.x + box!.width / 2 + 1, box!.y + box!.height / 2);
		await expect(another).toHaveAttribute('aria-selected', 'true');
		await expect(plain).toHaveAttribute('aria-selected', 'false');
	});

	test('clicking an option runs its command and closes the palette', async ({ h }) => {
		await open(h, {});
		await h.page.getByRole('option', { name: /Plain command/ }).click();
		await expect(h.page.getByRole('combobox', { name: 'Command palette' })).toHaveCount(0);
		await expect.poll(async () => (await h.events('ran')).map((e: any) => e.args[0])).toEqual(['plain']);
	});

	test('a command that ran is listed under Recent the next time, ahead of the others', async ({ h }) => {
		await open(h, {});
		await h.page.getByRole('option', { name: /Plain command/ }).click();
		await expect(h.page.getByRole('combobox', { name: 'Command palette' })).toHaveCount(0);
		await h.stage.getByTestId('open-palette').click();
		await expect(h.page.getByRole('combobox', { name: 'Command palette' })).toBeFocused();
		await expect(h.page.getByRole('group', { name: 'Recent' }).getByRole('option').first()).toContainText('Plain command');
		await h.page.getByRole('option', { name: /Another/ }).click();
		await expect.poll(async () => (await h.events('ran')).map((e: any) => e.args[0])).toEqual(['plain', 'keyed']);
	});
});

// ───────────────────────────── HoverCard: focus leaving
test.describe('HoverCard: focus leaving the card', () => {
	test('focus moving to an element outside the card closes it', async ({ h }) => {
		await h.page.mouse.move(2, 2); // a pointer left over the trigger from an earlier test would keep the card open
		await h.mount('HoverCard', {});
		const trigger = h.stage.getByTestId('hc-trigger');
		await trigger.focus();
		await h.page.keyboard.press('Enter');
		const card = h.page.getByRole('dialog', { name: 'Record preview' });
		await expect(card).toBeVisible();
		await expect.poll(() => card.evaluate((c) => c.contains(document.activeElement))).toBe(true); // Enter moves focus into the card on the next frame
		await h.page.evaluate(() => {
			const b = document.createElement('button');
			b.id = 'outside-target';
			b.textContent = 'Outside';
			document.body.appendChild(b);
			b.focus();
		});
		await expect(card).toHaveCount(0);
		await h.page.evaluate(() => document.getElementById('outside-target')?.remove());
	});

	test('focus leaving to nowhere (the page body) closes the card after the next tick', async ({ h }) => {
		await h.page.mouse.move(2, 2); // a pointer left over the trigger from an earlier test would keep the card open
		await h.mount('HoverCard', {});
		const trigger = h.stage.getByTestId('hc-trigger');
		await trigger.focus();
		await h.page.keyboard.press('Enter');
		const card = h.page.getByRole('dialog', { name: 'Record preview' });
		await expect(card).toBeVisible();
		await expect.poll(() => card.evaluate((c) => c.contains(document.activeElement))).toBe(true);
		await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await expect(card).toHaveCount(0);
	});
});

// ───────────────────────────── Navbar: collapsed drawer
test.describe('Navbar: collapsed menu drawer', () => {
	test('a string collapseBelow is used as a CSS length and collapses the menu into a drawer', async ({ h }) => {
		await h.mount('Navbar', { menu: true, collapseBelow: '1200px' });
		await expect(h.stage.getByRole('button', { name: 'Menu' })).toBeVisible();
	});

	test('a plain click on a link in the drawer closes it; clicks on non-link content keep it open', async ({ h }) => {
		await h.mount('Navbar', { menu: true, collapseBelow: 1200 });
		await h.stage.getByRole('button', { name: 'Menu' }).click();
		const drawer = h.page.getByRole('dialog', { name: 'Menu' });
		await expect(drawer).toBeVisible();
		await h.page.locator('.drawer-menu').evaluate((el: HTMLElement) => el.click());
		await expect(drawer).toBeVisible();
		await drawer.getByRole('link', { name: 'Alpha' }).click();
		await expect(drawer).toHaveCount(0);
	});

	test('widening past the collapse point while the drawer is open closes it', async ({ h }) => {
		await h.mount('Navbar', { menu: true, collapseBelow: 1200 });
		await h.stage.getByRole('button', { name: 'Menu' }).click();
		const drawer = h.page.getByRole('dialog', { name: 'Menu' });
		await expect(drawer).toBeVisible();
		try {
			await h.page.setViewportSize({ width: 1400, height: 900 });
			await expect(drawer).toHaveCount(0);
			await expect(h.stage.getByRole('navigation', { name: 'Site' })).toBeVisible();
		} finally {
			await h.page.setViewportSize({ width: 1100, height: 900 });
		}
	});
});

// ───────────────────────────── Shell: narrow aside and resize grip
test.describe('Shell: aside drawer and resize grip', () => {
	test('on a narrow screen the aside is a bottom drawer; closing it turns asideOpen off', async ({ h }) => {
		await h.mount('Shell', { narrow: true, aside: true, asideOpen: true });
		await expect(h.page.getByTestId('aside-content')).toHaveCount(0); // narrow screens start with the aside closed
		await h.stage.getByTestId('open-aside').click();
		await expect(h.page.getByTestId('aside-content')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
	});

	test('on a narrow screen the sidebar is a drawer behind the header toggle', async ({ h }) => {
		await h.mount('Shell', { narrow: true, sidebar: true });
		const nav = h.page.getByRole('dialog', { name: 'Navigation' });
		await expect(nav).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		await expect(nav).toBeVisible();
		await expect(nav.getByText('Home')).toBeVisible();
		await expect(h.page.getByTestId('sb-api')).toHaveAttribute('data-narrow', 'true'); // the sidebar snippet receives the shell api
		await h.page.keyboard.press('Escape');
		await expect(nav).toHaveCount(0);
	});

	test('the grip resizes with arrow keys (other keys are ignored) and with a drag that stops on release', async ({ h }) => {
		await h.mount('Shell', {});
		await expect(h.stage.getByTestId('sb-api')).toHaveAttribute('data-narrow', 'false');
		const grip = h.page.getByRole('separator', { name: /Resize details panel/ });
		await expect(grip).toHaveAttribute('aria-valuenow', '320');
		await grip.focus();
		await h.page.keyboard.press('ArrowLeft');
		await expect(grip).toHaveAttribute('aria-valuenow', '336');
		await h.page.keyboard.press('x');
		await expect(grip).toHaveAttribute('aria-valuenow', '336');
		const box = (await grip.boundingBox())!;
		const x = box.x + box.width / 2, y = box.y + box.height / 2;
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x - 40, y, { steps: 4 });
		await h.page.mouse.up();
		const after = await grip.getAttribute('aria-valuenow');
		expect(Number(after)).toBeGreaterThan(336);
		await h.page.mouse.move(x - 120, y, { steps: 2 });
		await expect(grip).toHaveAttribute('aria-valuenow', after!);
	});

	test('a density set on the shell is removed from <html> when the shell unmounts', async ({ h }) => {
		await h.mount('Shell', { density: 'compact' });
		expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBe('compact');
		await h.clear();
		expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBeUndefined();
	});
});

// ───────────────────────────── Dialog: a close superseded by a reopen
test.describe('Dialog: stale close event', () => {
	test('closing and reopening before the native close event fires leaves the dialog open', async ({ h }) => {
		await h.mount('Dialog', { size: 'md', footer: false, alert: false });
		const dlg = h.stage.locator('dialog');
		await expect(dlg).toHaveJSProperty('open', true);
		await h.page.evaluate(async () => {
			const harness = (window as any).__h;
			const turns = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
			harness.set('open', false); // the effect calls close(); its `close` event is queued as a task
			await turns();
			harness.set('open', true); // reopened before that event runs
			await turns();
		});
		await h.page.waitForTimeout(80); // the stale `close` event has now run
		await expect(dlg).toHaveJSProperty('open', true);
		expect(await h.val('open')).toBe(true);
	});
});

// ───────────────────────────── SplitPane: zero-size, pointer and double-click paths
test.describe('SplitPane: zero-size, pointer and double-click', () => {
	test('in a zero-width container the keys move the divider by the raw step (nothing to clamp against)', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50 }, { width: 0 });
		const bar = h.stage.getByRole('separator');
		await bar.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect.poll(() => h.val('size')).toBe(52);
	});

	test('pointer movement without a press does not resize; other keys leave the divider alone', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50 });
		const bar = h.stage.getByRole('separator');
		await bar.hover();
		await bar.dispatchEvent('pointermove', { bubbles: true }); // Svelte delegates pointer events from the root, so the event must bubble
		await bar.dispatchEvent('pointermove', { bubbles: true });
		expect(await h.val('size')).toBe(50);
		await bar.focus();
		await h.page.keyboard.press('a');
		expect(await h.val('size')).toBe(50);
	});

	test('Shift+arrow moves the divider in larger steps', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50 });
		await h.stage.getByRole('separator').focus();
		await h.page.keyboard.press('Shift+ArrowLeft');
		await expect.poll(() => h.val('size')).toBe(40);
		await h.page.keyboard.press('Shift+ArrowRight');
		await expect.poll(() => h.val('size')).toBe(50);
	});

	test('double-clicking the divider restores defaultSize', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 30, defaultSize: 25 });
		await h.stage.getByRole('separator').dblclick();
		expect(await h.val('size')).toBe(25);
	});
});

// ───────────────────────────── DialogRequest: alert OK and prompt cancel
test.describe('DialogHost: answers to alert and prompt', () => {
	test('OK on an alert resolves it with ok', async ({ h }) => {
		await h.mount('DialogHost', { kind: 'alert', intent: 'primary', multiline: false });
		await h.page.getByRole('alertdialog', { name: 'Heads up' }).getByRole('button', { name: 'OK' }).click();
		await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual(['ok']);
	});

	test('Cancel on a prompt resolves it with null', async ({ h }) => {
		await h.mount('DialogHost', { kind: 'prompt', intent: 'primary', multiline: false });
		await h.page.getByRole('dialog', { name: 'Heads up' }).getByRole('button', { name: 'Cancel' }).click();
		await expect.poll(async () => (await h.events('result')).map((e: any) => e.args[0])).toEqual([null]);
	});
});

// ───────────────────────────── Icon: custom children with and without a title
test.describe('Icon: custom snippet', () => {
	test('a custom icon with a title is exposed as an image; without one it is hidden', async ({ h }) => {
		await h.mount('Icon', { kind: 'snippet', title: true });
		await expect(h.stage.locator('.tr-icon-custom')).toHaveAttribute('role', 'img');
		await expect(h.stage.locator('.tr-icon-custom')).toHaveAttribute('aria-label', 'Icon title');
		await h.mount('Icon', { kind: 'snippet' });
		await expect(h.stage.locator('.tr-icon-custom')).toHaveAttribute('aria-hidden', 'true');
		await expect(h.stage.locator('.tr-icon-custom')).not.toHaveAttribute('role');
	});
});

// ───────────────────────────── ProgressBar: determinate, indeterminate, labels and clamping
test.describe('ProgressBar: value, label and clamping', () => {
	test('no value is indeterminate: no aria-valuenow, no fill width, the accessible name is Progress', async ({ h }) => {
		await h.mount('ProgressBar', {});
		const bar = h.stage.getByRole('progressbar', { name: 'Progress' });
		await expect(bar).not.toHaveAttribute('aria-valuenow');
		await expect(bar.locator('.fill')).toHaveAttribute('data-indeterminate', 'true');
		expect(await bar.locator('.fill').evaluate((el) => (el as HTMLElement).style.width)).toBe('');
	});

	test('values are clamped to 0..100 and drive the fill width', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { value: 150 } });
		const bar = h.stage.getByRole('progressbar', { name: 'Progress' });
		await expect(bar).toHaveAttribute('aria-valuenow', '100');
		await expect(bar.locator('.fill')).toHaveAttribute('data-indeterminate', 'false');
		await h.mount('ProgressBar', {}, { props: { value: -5 } });
		await expect(h.stage.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
	});

	test('a label names the bar and showValue prints the rounded percentage', async ({ h }) => {
		await h.mount('ProgressBar', { label: true, showValue: true }, { props: { value: 42.6 } });
		const bar = h.stage.getByRole('progressbar', { name: 'Uploading' });
		await expect(bar).not.toHaveAttribute('aria-label');
		await expect(h.stage.locator('.num')).toHaveText('43%');
	});

	test('showValue without a value prints nothing; a label alone makes no percentage', async ({ h }) => {
		await h.mount('ProgressBar', { label: true, showValue: true });
		await expect(h.stage.locator('.meta')).toBeVisible();
		await expect(h.stage.locator('.num')).toHaveCount(0);
		await h.mount('ProgressBar', { label: true }, { props: { value: 10 } });
		await expect(h.stage.locator('.meta')).toBeVisible();
		await expect(h.stage.locator('.num')).toHaveCount(0);
	});

	test('indeterminate is explicit: aria-busy, no aria-valuenow, and it wins over a value; null works too', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { value: 40, indeterminate: true } });
		const bar = h.stage.getByRole('progressbar');
		await expect(bar).toHaveAttribute('aria-busy', 'true');
		await expect(bar).not.toHaveAttribute('aria-valuenow');
		await h.mount('ProgressBar', {}, { props: { value: null } });
		await expect(h.stage.getByRole('progressbar')).toHaveAttribute('aria-busy', 'true');
		await h.mount('ProgressBar', {}, { props: { value: 40 } });
		await expect(h.stage.getByRole('progressbar')).not.toHaveAttribute('aria-busy');
	});

	test('indeterminate slides inside the bar normally and stays visible under reduced motion', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { indeterminate: true } });
		const fill = h.stage.locator('.fill');
		expect(await fill.evaluate((el) => getComputedStyle(el).animationName)).toContain('slide');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await fill.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
		const [bar, f] = await Promise.all([h.stage.locator('.bar').boundingBox(), fill.boundingBox()]);
		expect(f!.width).toBeGreaterThan(bar!.width * 0.9);
		expect(f!.x).toBeGreaterThanOrEqual(bar!.x - 1);
		expect(f!.x + f!.width).toBeLessThanOrEqual(bar!.x + bar!.width + 1);
		expect(Number(await fill.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.2);
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
	});
});
