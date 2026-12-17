import { test, expect } from './fixtures';
import { colours, contrast } from './color-util';

const LONG = 'A very long conversation title that cannot possibly fit inside a three hundred and twenty pixel wide menu';
const items = [
	{ label: LONG, meta: 'just now', shortcut: 'mod+k', description: LONG + ' (description)' },
	{ label: 'Only meta', meta: '3h ago' },
	{ label: 'Only description', description: 'A second line' },
	{ label: 'Plain' }
];

test.describe('MenuItem meta and description (#131)', () => {
	test('at 320px a long label truncates and the meta and shortcut stay fully visible', async ({ h }) => {
		await h.mount('Menu', {}, { width: 320, props: { items } });
		const row = h.stage.getByRole('menuitem', { name: LONG });
		const box = (await row.boundingBox())!;
		expect(box.width).toBeLessThanOrEqual(320);
		const lbl = row.locator('.lbl');
		expect(await lbl.evaluate((n) => n.scrollWidth > n.clientWidth && getComputedStyle(n).textOverflow === 'ellipsis')).toBe(true);
		const desc = row.locator('.desc');
		expect(await desc.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true);
		const meta = row.locator('.meta');
		const m = (await meta.boundingBox())!;
		expect(m.x).toBeGreaterThanOrEqual(box.x);
		expect(m.x + m.width).toBeLessThanOrEqual(box.x + box.width);
		expect(await meta.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		const kbd = (await row.locator('.tr-kbd').boundingBox())!;
		expect(kbd.x + kbd.width).toBeLessThanOrEqual(box.x + box.width);
		expect(m.x + m.width).toBeLessThanOrEqual(kbd.x); // meta first, then the shortcut
	});

	test('meta is plain text, never keys', async ({ h }) => {
		await h.mount('Menu', {}, { props: { items: [{ label: 'Chat', meta: 'just now' }] } });
		const meta = h.stage.locator('.meta');
		await expect(meta).toHaveText('just now');
		await expect(h.stage.locator('kbd')).toHaveCount(0);
		await expect(h.stage.getByText('then')).toHaveCount(0);
	});

	test('description is a second line below the label', async ({ h }) => {
		await h.mount('Menu', {}, { props: { items } });
		const row = h.stage.getByRole('menuitem', { name: 'Only description' });
		const l = (await row.locator('.lbl').boundingBox())!;
		const d = (await row.locator('.desc').boundingBox())!;
		expect(d.y).toBeGreaterThanOrEqual(l.y + l.height - 1);
		const plain = (await h.stage.getByRole('menuitem', { name: 'Plain' }).boundingBox())!;
		expect((await row.boundingBox())!.height).toBeGreaterThan(plain.height);
	});

	test('the accessible name holds everything the row shows, in order (#396)', async ({ h }) => {
		await h.mount('Menu', {}, { props: { items } });
		const rows = h.stage.getByRole('menuitem');
		await expect(rows.nth(0)).toHaveAccessibleName(new RegExp(`^${LONG} ${LONG} \\(description\\) just now (Ctrl |⌘)K$`));
		await expect(rows.nth(1)).toHaveAccessibleName('Only meta 3h ago');
		await expect(rows.nth(2)).toHaveAccessibleName('Only description A second line');
		for (const i of [0, 1, 2]) await expect(rows.nth(i)).toHaveAccessibleDescription(''); // not read twice
		await h.axe().then((v) => expect(v.filter((x) => x.id === 'label-content-name-mismatch')).toEqual([]));
		const plain = h.stage.getByRole('menuitem', { name: 'Plain', exact: true });
		await expect(plain).toHaveAccessibleDescription('');
		await expect(plain).not.toHaveAttribute('aria-labelledby');
	});

	test('links carry meta and description too', async ({ h }) => {
		await h.mount('Menu', {}, { props: { items: [{ label: 'Docs', href: '#docs', meta: 'new', description: 'Read more' }] } });
		await expect(h.stage.getByRole('menuitem')).toHaveAccessibleName('Docs Read more new');
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`muted text keeps 4.5:1 contrast (${theme})`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('Menu', {}, { props: { items: [{ label: 'Chat', meta: 'just now', description: 'A second line' }] } });
			for (const sel of ['.meta', '.desc']) {
				const { fg, bg } = await colours(h.stage.locator(sel));
				expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
			}
		});
	}

	test('MenuButton, ContextMenu and SplitButton render meta and description', async ({ h }) => {
		await h.mount('MenuButton', { meta: true, descriptions: true });
		await h.stage.getByRole('button', { name: 'Actions' }).click();
		await expect(h.page.locator('.meta').first()).toHaveText('just now');
		await expect(h.page.locator('.desc').first()).toHaveText('Create a file');
		await h.page.keyboard.press('Escape');

		await h.mount('ContextMenu', { meta: true, descriptions: true });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.locator('.meta').first()).toHaveText('just now');
		await expect(h.page.locator('.desc').first()).toHaveText('Create a file');
		await h.page.keyboard.press('Escape');

		await h.mount('SplitButton', { meta: true, descriptions: true });
		await h.stage.getByRole('button', { name: /More Run options/ }).click();
		const item = h.page.getByRole('menuitem', { name: 'With debug Run with the debugger just now', exact: true });
		await expect(item).toHaveAccessibleDescription('');
		await expect(item.locator('.meta')).toHaveText('just now');
	});

	test('SplitButton truncates a long label and keeps meta visible', async ({ h }) => {
		await h.mount('SplitButton', {}, { props: { items: [{ label: LONG, meta: 'now' }] } });
		await h.stage.getByRole('button', { name: /More Run options/ }).click();
		const item = h.page.getByRole('menuitem', { name: `${LONG} now`, exact: true });
		const box = (await item.boundingBox())!;
		const m = (await item.locator('.meta').boundingBox())!;
		expect(box.width).toBeLessThanOrEqual(321);
		expect(m.x + m.width).toBeLessThanOrEqual(box.x + box.width);
		expect(await item.locator('.lbl').evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true);
	});

	test('changing an item re-renders its label, description, meta and shortcut', async ({ h }) => {
		await h.mount('Menu', {}, { bind: ['items'], props: { items: [{ label: 'One', description: 'd1', meta: 'm1', shortcut: 'mod+a' }] } });
		await expect(h.stage.getByRole('menuitem')).toHaveAccessibleName(/^One d1 m1 (Ctrl |⌘)A$/);
		await h.set('items', [{ label: 'Two', description: 'd2', meta: 'm2', shortcut: 'mod+b' }]);
		await expect(h.stage.getByRole('menuitem')).toHaveAccessibleName(/^Two d2 m2 (Ctrl |⌘)B$/);
		await expect(h.stage.locator('.tr-kbd')).toContainText('B');
		await h.set('items', [{ label: 'Two', description: 'd2', meta: 'm2', shortcut: 'mod+b' }]); // new object, same values
		await h.set('items', [{ label: 'Two', description: 'd3' }]);
		await expect(h.stage.locator('.meta')).toHaveCount(0);
		await expect(h.stage.locator('kbd')).toHaveCount(0);
	});
});
