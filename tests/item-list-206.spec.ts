import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── ItemList (#206)
if (wanted('ItemList'))
	test.describe('ItemList', () => {
		const full = { href: 'all', rich: true, meta: true, actions: true, bordered: true };

		test('link rows: an anchor per row with the badge inside, actions outside, nothing nested', async ({ h }) => {
			await h.mount('ItemList', full);
			const rows = h.stage.locator('li');
			await expect(rows).toHaveCount(3);
			const link = rows.nth(0).locator('a.main');
			await expect(link).toHaveAttribute('href', '#r1');
			await expect(link.getByTestId('item-r1')).toContainText('passed');
			await expect(link.getByTestId('meta-r1')).toBeVisible();
			await expect(link.locator('button, a')).toHaveCount(0);
			await expect(rows.nth(0).locator('.acts a.main, a.main .acts')).toHaveCount(0);
			await expect(rows.nth(0).getByRole('button', { name: 'Open Review 1' })).toBeVisible();
			expect(await h.audit()).toEqual([]);
		});

		test('keyboard: Tab visits the link, then its action; Enter on the link navigates', async ({ h }) => {
			await h.mount('ItemList', full);
			await h.page.keyboard.press('Tab');
			await expect(h.stage.locator('li').nth(0).locator('a.main')).toBeFocused();
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByTestId('act-r1')).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect((await h.events('action')).length).toBe(1);
			await h.page.keyboard.press('Tab');
			await expect(h.stage.locator('li').nth(1).locator('a.main')).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect(await h.page.evaluate(() => location.hash)).toBe('#r2');
		});

		test('the link covers the whole row but the action stays clickable on its own', async ({ h }) => {
			await h.mount('ItemList', full);
			await h.stage.getByTestId('act-r2').click();
			expect(await h.page.evaluate(() => location.hash)).not.toBe('#r2');
			expect((await h.events('action')).map((e) => e.args[0])).toEqual(['r2']);
			// clicking empty row space follows the link
			const li = (await h.stage.locator('li').nth(2).boundingBox())!;
			await h.page.mouse.click(li.x + li.width / 2, li.y + 3);
			expect(await h.page.evaluate(() => location.hash)).toBe('#r3');
		});

		test('a row whose href is undefined is static', async ({ h }) => {
			await h.mount('ItemList', { href: 'some' });
			await expect(h.stage.locator('li a.main')).toHaveCount(2);
			await expect(h.stage.locator('li').nth(1).locator('a, button')).toHaveCount(0);
			await expect(h.stage.locator('li').nth(1)).toHaveAttribute('data-interactive', 'false');
		});

		test('onselect makes button rows; with href it is also called on click', async ({ h }) => {
			await h.mount('ItemList', { onselect: true });
			const b = h.stage.locator('li').nth(1).locator('button.main');
			await b.focus();
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('Space');
			expect((await h.events('select')).map((e) => e.args[0])).toEqual(['r2', 'r2']);
			await h.mount('ItemList', { onselect: true, href: 'all' });
			await h.stage.locator('li').nth(0).locator('a.main').click();
			expect((await h.events('select')).map((e) => e.args[0])).toEqual(['r1']);
		});

		test('static rows have no interactive elements; default label is the title', async ({ h }) => {
			await h.mount('ItemList', {});
			await expect(h.stage.locator('li').first()).toHaveText('Review 1');
			await expect(h.stage.locator('a, button')).toHaveCount(0);
			await expect(h.stage.getByRole('list', { name: 'Reviews' })).toBeVisible();
		});

		test('bordered draws the outline and dividers; dense rows are --tr-row-h tall', async ({ h }) => {
			await h.mount('ItemList', { bordered: true, dense: true });
			await expect(h.stage.locator('ul')).toHaveCSS('border-top-width', '1px');
			await expect(h.stage.locator('li').nth(1)).toHaveCSS('border-top-width', '1px');
			const rowH = await h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tr-row-h')));
			expect(Math.round((await h.stage.locator('li').first().boundingBox())!.height)).toBe(Math.round(rowH));
			await h.mount('ItemList', {});
			await expect(h.stage.locator('ul')).toHaveCSS('border-top-width', '0px');
			await expect(h.stage.locator('li').nth(1)).toHaveCSS('border-top-width', '0px');
		});

		test('narrow width: meta wraps under the content without overflowing', async ({ h }) => {
			await h.mount('ItemList', { ...full, bordered: true }, { width: 240 });
			const lbl = (await h.stage.getByTestId('item-r1').boundingBox())!;
			const meta = (await h.stage.getByTestId('meta-r1').boundingBox())!;
			expect(meta.y).toBeGreaterThanOrEqual(lbl.y + lbl.height - 1);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		});

		test('defaults: keys and labels come from id, label, title, name or the item itself; class goes to the list and the empty text', async ({ h }) => {
			await h.mount('ItemList', {}, { props: { items: ['plain', { id: 'a', label: 'L' }, { id: 'b', title: 'T' }, { id: 'c', name: 'N' }, { id: 'only-id' }], class: 'extra' } });
			await expect(h.stage.locator('li')).toHaveText(['plain', 'L', 'T', 'N', 'only-id']);
			await expect(h.stage.locator('ul.extra')).toHaveCount(1);
			await h.mount('ItemList', { count: 0, empty: 'text' }, { props: { class: 'extra' } });
			await expect(h.stage.locator('p.empty.extra')).toHaveCount(1);
		});

		test('rows update in place when an item changes, in link, button and static modes', async ({ h }) => {
			for (const combo of [{ href: 'all', actions: true }, { onselect: true, actions: true }, {}]) {
				await h.mount('ItemList', combo, { props: { items: [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }] }, bind: ['items'] });
				await expect(h.stage.locator('li').first()).toContainText('One');
				await h.set('items', [{ id: 'a', label: 'Uno' }, { id: 'b', label: 'Two' }]);
				await expect(h.stage.locator('li').first()).toContainText('Uno');
				await h.set('items', [{ id: 'b', label: 'Two' }]);
				await expect(h.stage.locator('li')).toHaveCount(1);
			}
		});

		test('item, meta and actions snippets get the row index in every mode', async ({ h }) => {
			for (const combo of [{ href: 'all' }, { onselect: true }, {}]) {
				await h.mount('ItemList', { ...combo, rich: true, meta: true, actions: true });
				await expect(h.stage.getByTestId('item-r2')).toBeVisible();
				await expect(h.stage.getByTestId('act-r3')).toHaveAttribute('data-index', '2');
			}
		});

		test('a null class renders no class text', async ({ h }) => {
			await h.mount('ItemList', {}, { props: { class: null } });
			await expect(h.stage.locator('ul')).toHaveClass(/^il /);
			await h.mount('ItemList', { count: 0, empty: 'text' }, { props: { class: null } });
			await expect(h.stage.locator('p.empty')).toHaveCount(1);
		});

		test('empty: text or snippet replaces the list; rows win when present', async ({ h }) => {
			await h.mount('ItemList', { count: 0, empty: 'text', bordered: true });
			await expect(h.stage.getByText('Nothing open.')).toBeVisible();
			await expect(h.stage.locator('ul')).toHaveCount(0);
			await h.mount('ItemList', { count: 0, empty: 'snippet' });
			await expect(h.stage.getByTestId('empty')).toBeVisible();
			await h.mount('ItemList', { count: 0 });
			await expect(h.stage.locator('ul')).toHaveCount(1);
			await h.mount('ItemList', { count: 2, empty: 'text' });
			await expect(h.stage.getByText('Nothing open.')).toHaveCount(0);
		});
	});
