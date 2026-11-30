import { test, expect } from './fixtures';

// #304: MenuItem target / rel on every menu that renders links (Menu, MenuButton, ContextMenu, SplitButton).

test.describe('MenuItem target / rel (#304)', () => {
	test('Menu: a new-tab link gets noopener noreferrer, an icon and the hint in its name; an explicit rel wins', async ({ h }) => {
		await h.mount('Menu', { links: 'rel' });
		const docs = h.stage.getByRole('menuitem', { name: 'Docs (opens in new tab)' });
		await expect(docs).toHaveAttribute('target', '_blank');
		await expect(docs).toHaveAttribute('rel', 'noopener noreferrer');
		await expect(docs.locator('.nt svg')).toHaveCount(1);
		const same = h.stage.getByRole('menuitem', { name: 'Same tab', exact: true });
		await expect(same).toHaveAttribute('target', '_self');
		await expect(same).toHaveAttribute('rel', 'external');
		expect(await h.axe()).toEqual([]);
		await h.mount('Menu', { links: true });
		const plain = h.stage.getByRole('menuitem', { name: 'Same tab', exact: true });
		await expect(plain).not.toHaveAttribute('target');
		await expect(plain).not.toHaveAttribute('rel');
	});

	test('Menu: the hint is translatable and stays in the name of an item with a description', async ({ h }) => {
		await h.mount('Menu', { links: true, descriptions: true }, { props: { labels: { newTab: '(nouvel onglet)' } } });
		await expect(h.stage.getByRole('menuitem', { name: 'Docs (nouvel onglet)' })).toHaveCount(1);
	});

	test('MenuButton and ContextMenu render target / rel', async ({ h }) => {
		await h.mount('MenuButton', { links: true });
		await h.stage.getByTestId('mb').click();
		await expect(h.page.getByRole('menuitem', { name: 'Docs (opens in new tab)' })).toHaveAttribute('rel', 'noopener noreferrer');
		await h.page.keyboard.press('Escape');
		await h.mount('ContextMenu', { links: true });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.getByRole('menuitem', { name: 'Docs (opens in new tab)' })).toHaveAttribute('target', '_blank');
	});

	test('SplitButton: link items, keyboard reach, a plain click with onselect stays in the page', async ({ h }) => {
		await h.mount('SplitButton', { links: 'select' });
		await h.stage.locator('[data-trigger]').click();
		const docs = h.page.getByRole('menuitem', { name: 'Docs (opens in new tab)' });
		await expect(docs).toHaveAttribute('rel', 'noopener noreferrer');
		await expect(docs).toHaveAttribute('target', '_blank');
		await h.page.keyboard.press('End');
		await expect(h.page.getByRole('menuitem', { name: 'Changelog' })).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(docs).toBeFocused();
		expect(await h.axe({ include: 'page' })).toEqual([]);
		// a modified click keeps the native link behaviour (stopped here at the window) and does not run onselect
		await h.page.getByRole('menuitem', { name: 'Changelog' }).evaluate((a) => {
			const stop = (e: Event) => e.preventDefault();
			window.addEventListener('click', stop);
			a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }));
			window.removeEventListener('click', stop);
		});
		await expect(h.page.getByRole('menuitem', { name: 'Changelog' })).toHaveCount(0);
		expect((await h.events('changelog')).length).toBe(0);
		await h.stage.locator('[data-trigger]').click();
		await h.page.getByRole('menuitem', { name: 'Changelog' }).click();
		expect((await h.events('changelog')).length).toBe(1);
		await expect(h.page.getByRole('menuitem', { name: 'Changelog' })).toHaveCount(0);
		expect(await h.page.evaluate(() => location.hash)).toBe('');
		// without onselect the link is followed
		await h.mount('SplitButton', { links: true, labels: true });
		await h.stage.locator('[data-trigger]').click();
		await expect(h.page.getByRole('menuitem', { name: 'Docs (s’ouvre dans un nouvel onglet)' })).toHaveCount(1);
		await h.page.getByRole('menuitem', { name: 'Changelog' }).click({ modifiers: [] });
		await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#changelog');
		await h.page.evaluate(() => { location.hash = ''; });
	});
});

test.describe('named link targets (#317)', () => {
	test('Menu: a named target gets the new-tab icon and hint, and no default rel', async ({ h }) => {
		await h.mount('Menu', { links: 'named' });
		const docs = h.page.getByRole('menuitem', { name: 'Docs (opens in new tab)' });
		await expect(docs).toHaveAttribute('target', 'google-maps');
		await expect(docs).not.toHaveAttribute('rel', /./);
		await expect(h.page.getByRole('menuitem', { name: 'Same tab', exact: true })).toBeVisible();
	});
	test('SplitButton: a named target gets the hint, and no default rel', async ({ h }) => {
		await h.mount('SplitButton', { links: 'named' });
		await h.stage.locator('[data-trigger]').click();
		const docs = h.page.getByRole('menuitem', { name: 'Docs (opens in new tab)' });
		await expect(docs).toHaveAttribute('target', 'google-maps');
		await expect(docs).not.toHaveAttribute('rel', /./);
	});
});
