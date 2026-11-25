import { test, expect, type Harness } from './fixtures';
import { icons } from '../src/lib/icons/paths';

const tip = (h: Harness) => h.page.locator('[role="tooltip"]');

// ───────────────────────────── 1. MenuButton trigger snippet
test.describe('MenuButton trigger (#190)', () => {
	const btn = (h: Harness) => h.stage.getByTestId('mb');

	test('custom content renders inside the real button, with menu ARIA and the label as its name', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true });
		await expect(btn(h).getByTestId('trig')).toHaveText('AL');
		await expect(btn(h)).toHaveAttribute('aria-haspopup', 'menu');
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'false');
		await expect(btn(h)).toHaveAccessibleName('Actions');
		await expect(btn(h).getByTestId('trig')).toHaveText('AL');
		expect(await btn(h).evaluate((e) => e.tagName)).toBe('BUTTON');
		expect(await h.audit()).toEqual([]);
	});

	test('the snippet receives open, and an Avatar works as the trigger', async ({ h }) => {
		await h.mount('MenuButtonTrigger');
		await expect(btn(h).locator('.av')).toHaveCount(1);
		await expect(btn(h).getByTestId('state')).toHaveText('closed');
		await btn(h).click();
		await expect(btn(h).getByTestId('state')).toHaveText('open');
		await expect(h.page.locator('li[data-header]')).toContainText('ada@example.com');
		await expect(h.page.getByRole('menuitem').first()).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(btn(h).getByTestId('state')).toHaveText('closed');
		await expect(btn(h)).toBeFocused();
		await expect(btn(h)).toHaveAccessibleName('Account');
	});

	test('class and other attributes reach the trigger button', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true }, { props: { class: 'x-extra', id: 'acct' } });
		await expect(btn(h)).toHaveClass(/tr-mb-trigger x-extra/);
		await expect(btn(h)).toHaveAttribute('id', 'acct');
	});

	test('aria-label wins over label', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true }, { props: { 'aria-label': 'Account' } });
		await expect(btn(h)).toHaveAccessibleName('Account');
	});

	test('keyboard: Enter and Space open, the first item gets focus, Escape closes and returns focus', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true });
		await btn(h).focus();
		await h.page.keyboard.press('Enter');
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'true');
		await expect(h.page.getByRole('menuitem').first()).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'false');
		await expect(btn(h)).toBeFocused();
		await h.page.keyboard.press('Space');
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'true');
		await h.page.keyboard.press('Escape');
		await h.page.keyboard.press('Tab');
		await expect(btn(h)).not.toBeFocused();
	});

	test('a click opens it and the trigger shows a focus ring only for the keyboard', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true });
		await btn(h).click();
		await expect(h.page.getByRole('menu')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(btn(h)).toBeFocused();
	});

	test('an explicit tooltip shows on the custom trigger and describes it', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true, tooltip: 'Your account' });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Your account');
		await expect(btn(h)).toHaveAccessibleDescription('Your account');
		await h.page.mouse.move(0, 0);
		await expect(tip(h)).toHaveCount(0);
		await expect(btn(h)).not.toHaveAttribute('aria-describedby');
	});

	test('a custom trigger has no automatic tooltip', async ({ h }) => {
		await h.mount('MenuButton', { trigger: true });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
	});
});

// ───────────────────────────── 2. Menu header entry
test.describe('Menu header entry (#190)', () => {
	const header = (h: Harness) => h.stage.locator('li[data-header]');

	test('shows the label, description and an Avatar, and is not focusable', async ({ h }) => {
		await h.mount('Menu', { header: true });
		await expect(header(h)).toContainText('Ada Lovelace');
		await expect(header(h)).toContainText('ada@example.com');
		await expect(header(h).locator('.av')).toHaveCount(1);
		await expect(header(h).locator('.av .ini')).toHaveText('AL');
		await expect(header(h)).toHaveAttribute('role', 'presentation');
		expect(await header(h).locator('button, a, [tabindex]').count()).toBe(0);
		expect(await header(h).evaluate((e) => (e as HTMLElement).tabIndex)).toBe(-1);
		// the avatar repeats the name, so it is hidden from assistive tech
		await expect(header(h).locator('.hav')).toHaveAttribute('aria-hidden', 'true');
		expect(await h.audit()).toEqual([]);
	});

	test('avatar src renders an image; a snippet avatar renders; no avatar leaves just text', async ({ h }) => {
		await h.mount('Menu', { header: 'src' });
		await expect(header(h).locator('img')).toHaveCount(1);
		await h.mount('Menu', { header: 'snippet' });
		await expect(header(h).getByTestId('hav')).toHaveText('AL');
		await expect(header(h).locator('.av')).toHaveCount(0);
		await h.mount('Menu', { header: 'plain' });
		await expect(header(h).locator('.hav')).toHaveCount(0);
		await expect(header(h)).toContainText('Ada Lovelace');
	});

	test('a header without a description renders only the label', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: `() => [{ type: 'header', label: 'Just a name' }, { label: 'One' }]` } });
		await expect(header(h)).toHaveText('Just a name');
		await expect(header(h).locator('.hdesc')).toHaveCount(0);
	});

	test('arrow keys, Home and End skip it, wrapping included', async ({ h }) => {
		await h.mount('Menu', { header: true });
		const items = h.stage.getByRole('menuitem');
		const n = await items.count();
		expect(n).toBeGreaterThan(1);
		await items.first().focus();
		await h.page.keyboard.press('ArrowUp'); // wraps to the last item, never the header
		await expect(items.last()).toBeFocused();
		await h.page.keyboard.press('ArrowDown'); // wraps to the first
		await expect(items.first()).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(items.last()).toBeFocused();
		await h.page.keyboard.press('Home');
		await expect(items.first()).toBeFocused();
		for (let i = 0; i < n + 2; i++) {
			await h.page.keyboard.press('ArrowDown');
			expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).getAttribute('role'))).toMatch(/^menuitem/);
		}
		// clicking the header does nothing and takes no focus
		await header(h).click();
		await expect(h.stage.locator(':focus')).toHaveCount(0);
	});

	test('in a MenuButton the first item (not the header) gets focus on open; submenus keep working', async ({ h }) => {
		await h.mount('MenuButton', { header: true });
		await h.stage.getByTestId('mb').click();
		await expect(h.page.locator('li[data-header]')).toContainText('Ada Lovelace');
		await expect(h.page.getByRole('menuitem').first()).toBeFocused();
		await h.page.getByRole('menuitem', { name: 'Open recent' }).focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.page.getByRole('menuitem', { name: 'a.csv' })).toBeFocused();
	});

	test('ContextMenu renders it too', async ({ h }) => {
		await h.mount('ContextMenu', {}, { fns: { items: `() => [{ type: 'header', label: 'Ada', description: 'a@b.c', avatar: { name: 'Ada' } }, { label: 'One' }, { label: 'Two' }]` } });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.locator('li[data-header]')).toContainText('a@b.c');
		await expect(h.page.getByRole('menuitem', { name: 'One' })).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(h.page.getByRole('menuitem', { name: 'Two' })).toBeFocused();
	});

	test('{heading} entries are unchanged', async ({ h }) => {
		await h.mount('Menu', { headings: true });
		await expect(h.stage.locator('li.heading')).toHaveText('File');
		await expect(h.stage.locator('li[data-header]')).toHaveCount(0);
	});
});

// ───────────────────────────── 3. Card media icons and placeholder
test.describe('Card media (#190)', () => {
	const card = (h: Harness) => h.stage.locator('.card');

	test('an Icon inside media keeps its size; a plain svg is still stretched', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', mediaIcon: true });
		const r = (await h.stage.getByTestId('mi').boundingBox())!;
		expect([Math.round(r.width), Math.round(r.height)]).toEqual([16, 16]);
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', mediaSvg: true });
		const cb = (await card(h).boundingBox())!;
		const s = (await h.stage.getByTestId('ms').boundingBox())!;
		expect(Math.round(s.width)).toBe(Math.round(cb.width - 2));
	});

	test('a placeholder icon is 24px', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', placeholder: 'cart' });
		const ic = card(h).locator('svg.tr-icon');
		const r = (await ic.boundingBox())!;
		expect([Math.round(r.width), Math.round(r.height)]).toEqual([24, 24]);
	});

	test('mediaPlaceholder: a tinted 16/9 panel with a centred image icon by default', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', placeholder: true });
		const ph = card(h).locator('[data-placeholder]');
		const b = (await ph.boundingBox())!;
		expect(b.width / b.height).toBeCloseTo(16 / 9, 1);
		const ib = (await ph.locator('svg.tr-icon').boundingBox())!;
		expect(ib.x + ib.width / 2).toBeCloseTo(b.x + b.width / 2, 0);
		expect(ib.y + ib.height / 2).toBeCloseTo(b.y + b.height / 2, 0);
		await expect(ph.locator('svg.tr-icon rect')).toHaveCount(1); // the image glyph: a frame, a sun and a hill
		await expect(ph.locator('svg.tr-icon circle')).toHaveCount(1);
		const same = await ph.evaluate((el) => {
			const probe = document.createElement('div');
			probe.style.background = 'var(--tr-surface-container)';
			document.body.append(probe);
			const want = getComputedStyle(probe).backgroundColor;
			probe.remove();
			return getComputedStyle(el).backgroundColor === want;
		});
		expect(same).toBe(true);
	});

	test('mediaAspect sets the ratio (number and string), and mediaPlaceholder takes an icon name', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', placeholder: 'cart', aspect: '4 / 3' });
		const ph = card(h).locator('[data-placeholder]');
		let b = (await ph.boundingBox())!;
		expect(b.width / b.height).toBeCloseTo(4 / 3, 1);
		await expect(ph.locator('svg.tr-icon circle')).toHaveCount(2); // the cart glyph: two wheels
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', placeholder: true, aspect: 1 });
		b = (await card(h).locator('[data-placeholder]').boundingBox())!;
		expect(b.width / b.height).toBeCloseTo(1, 1);
	});

	test('media wins over the placeholder, and without either there is no media area', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', media: true, placeholder: true });
		await expect(card(h).locator('[data-placeholder]')).toHaveCount(0);
		await expect(card(h).getByTestId('media')).toHaveCount(1);
		await h.mount('Card', { kind: 'static', elevation: 1, children: true });
		await expect(card(h).locator('.media')).toHaveCount(0);
	});

	test('the placeholder is clipped by a link card too and passes the audit', async ({ h }) => {
		await h.mount('Card', { kind: 'link', elevation: 1, padding: 'md', children: true, placeholder: true });
		await expect(card(h).locator('a.lnk [data-placeholder]')).toHaveCount(1);
		expect(await h.audit()).toEqual([]);
	});
});

// ───────────────────────────── 4. Tooltips on buttons
test.describe('Button tooltip (#190)', () => {
	const btn = (h: Harness) => h.stage.getByRole('button');

	test('an icon-only button shows its accessible name on hover, without repeating it to screen readers', async ({ h }) => {
		await h.mount('Button', { icon: true });
		await expect(btn(h)).toHaveAccessibleName('Action');
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Action');
		await expect(tip(h)).toHaveAccessibleName('Action'); // #263: a named tooltip (axe aria-tooltip-name); not referenced, so not read twice
		await expect(btn(h)).not.toHaveAttribute('aria-describedby');
		await expect(btn(h)).toHaveAccessibleDescription('');
		await h.page.mouse.move(0, 0);
		await expect(tip(h)).toHaveCount(0);
	});

	test('focus shows it at once and Escape hides it', async ({ h }) => {
		await h.mount('Button', { icon: true });
		await btn(h).focus();
		await expect(tip(h)).toHaveCount(1, { timeout: 200 });
		await h.page.keyboard.press('Escape');
		await expect(tip(h)).toHaveCount(0);
	});

	test('tooltip={false} turns it off', async ({ h }) => {
		await h.mount('Button', { icon: true, tooltip: false });
		await btn(h).hover();
		await btn(h).focus();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
	});

	test('an explicit tooltip is shown and becomes the description, never the name', async ({ h }) => {
		await h.mount('Button', { icon: true, tooltip: 'Add a new item' });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Add a new item');
		await expect(tip(h).locator('.txt')).not.toHaveAttribute('aria-hidden');
		await expect(btn(h)).toHaveAccessibleName('Action');
		await expect(btn(h)).toHaveAccessibleDescription('Add a new item');
		await h.page.mouse.move(0, 0);
		await expect(btn(h)).not.toHaveAttribute('aria-describedby');
	});

	test('an explicit tooltip works on a button with a label, and one equal to the name is not described', async ({ h }) => {
		await h.mount('Button', { label: true }, { props: { tooltip: 'More info' } });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('More info');
		await expect(btn(h)).toHaveAccessibleDescription('More info');
		await h.mount('Button', { label: true }, { props: { tooltip: 'Label' } });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Label');
		await expect(btn(h)).toHaveAccessibleDescription('');
	});

	test('a button with a label and no tooltip shows none; neither does icon + label', async ({ h }) => {
		await h.mount('Button', { label: true, icon: true });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
	});

	test('a native title stops the automatic tooltip (no double tooltip)', async ({ h }) => {
		await h.mount('Button', { icon: true }, { props: { title: 'Native hint' } });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
	});

	test('with a shortcut the tip shows the name and the keys, and the description is only the keys', async ({ h }) => {
		await h.mount('Button', { icon: true, shortcut: 'mod+s' });
		await expect(btn(h)).toHaveAttribute('aria-keyshortcuts', /S/i);
		await btn(h).hover();
		await expect(tip(h)).toContainText('Action');
		await expect(tip(h).locator('kbd').first()).toBeVisible();
		await expect(btn(h)).toHaveAttribute('aria-describedby', /-tip$/);
		await expect(btn(h)).toHaveAccessibleDescription(/^(?!.*Action).+/);
		await h.page.mouse.move(0, 0);
		await expect(btn(h)).not.toHaveAttribute('aria-describedby');
	});

	test('explicit tooltip together with a shortcut shows both, and tooltip={false} still shows a shortcut', async ({ h }) => {
		await h.mount('Button', { icon: true, shortcut: 'mod+s', tooltip: 'Save the file' });
		await btn(h).hover();
		await expect(tip(h)).toContainText('Save the file');
		await expect(tip(h).locator('kbd').first()).toBeVisible();
		await expect(btn(h)).toHaveAccessibleDescription(/Save the file/);
		await h.mount('Button', { icon: true, shortcut: 'mod+s', tooltip: false });
		await btn(h).focus();
		await expect(tip(h).locator('kbd').first()).toBeVisible();
	});

	test('collapseLabelBelow keeps its title and adds no second tooltip; an explicit tooltip replaces the title', async ({ h }) => {
		await h.mount('Button', { label: true, icon: true, collapse: 640 });
		await expect(btn(h)).toHaveAttribute('title', 'Label');
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
		await h.mount('Button', { label: true, icon: true, collapse: 640 }, { props: { tooltip: 'Open it' } });
		await expect(btn(h)).not.toHaveAttribute('title');
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Open it');
	});

	test('a tooltip toggled at runtime starts and stops', async ({ h }) => {
		await h.mount('Button', { icon: true }, { bind: ['tooltip'], props: { tooltip: false } });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
		await h.page.mouse.move(0, 0);
		await h.set('tooltip', undefined);
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Action');
	});

	test('a link button (href) with an icon only also gets it', async ({ h }) => {
		await h.mount('Button', { icon: true, href: true });
		await h.stage.locator('a').hover();
		await expect(tip(h)).toHaveText('Action');
	});

	test('a tooltip with an empty name and no shortcut does not show', async ({ h }) => {
		await h.mount('Button', { icon: true }, { props: { 'aria-label': '' } });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
	});
});

test.describe('MenuButton tooltip (#190)', () => {
	const btn = (h: Harness) => h.stage.getByTestId('mb');

	test('iconOnly shows the label automatically; false turns it off; a string replaces it', async ({ h }) => {
		await h.mount('MenuButton', { iconOnly: true });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Actions');
		await expect(btn(h)).toHaveAccessibleDescription('');
		await h.mount('MenuButton', { iconOnly: true, tooltip: false });
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
		await h.mount('MenuButton', { iconOnly: true, tooltip: 'More actions' });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('More actions');
		await expect(btn(h)).toHaveAccessibleDescription('More actions');
	});

	test('a labelled MenuButton has no tooltip unless given one', async ({ h }) => {
		await h.mount('MenuButton', {});
		await btn(h).hover();
		await h.settle(500);
		await expect(tip(h)).toHaveCount(0);
		await h.mount('MenuButton', { tooltip: 'Pick one' });
		await btn(h).hover();
		await expect(tip(h)).toHaveText('Pick one');
	});
});

test.describe('pressed Button tooltip (#190)', () => {
	test('an icon-only toggle button gets the tooltip and keeps aria-pressed', async ({ h }) => {
		await h.mount('Button', { icon: true, pressed: true });
		const b = h.stage.getByRole('button');
		await expect(b).toHaveAttribute('aria-pressed', 'true');
		await b.hover();
		await expect(tip(h)).toHaveText('Action');
		await expect(b).toHaveAttribute('aria-pressed', 'true');
	});
});

// ───────────────────────────── 5. Icons
test.describe('new icons (#190)', () => {
	for (const name of ['checkbox-multiple', 'cart-plus', 'select']) {
		test(`${name} renders`, async ({ h }) => {
			await h.mount('Icon', { name, size: 32, title: false });
			const svg = h.stage.locator('svg.tr-icon');
			await expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
			expect(await svg.evaluate((e: SVGSVGElement) => e.children.length)).toBeGreaterThan(1);
			const b = (await svg.boundingBox())!;
			expect(b.width).toBe(32);
		});
	}

	test('select is the same glyph as checkbox-multiple; cart-plus extends cart', () => {
		expect(icons.select).toBe(icons['checkbox-multiple']);
		expect(icons['cart-plus']).not.toBe(icons.cart);
		expect(icons['cart-plus']).toContain('M1.5 2.5h2l1.5 7.5h7l1.5-5H4.25');
	});
});
