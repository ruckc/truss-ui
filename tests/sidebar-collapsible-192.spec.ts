import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #192: Sidebar `collapsible={false}` hides the collapse button; inside Shell's narrow-layout drawer it is hidden automatically.
const toggle = (h: any) => h.page.getByRole('button', { name: /(Collapse|Expand) sidebar/ });

if (wanted('Sidebar'))
	test.describe('Sidebar: collapsible', () => {
		test('the collapse button shows by default and toggles the rail', async ({ h }) => {
			await h.mount('Sidebar', { collapsed: false });
			await expect(toggle(h)).toHaveCount(1);
			await toggle(h).click();
			expect(await h.val('collapsed')).toBe(true);
		});

		test('collapsible={false} removes the button, expanded or collapsed, and the items stay', async ({ h }) => {
			await h.mount('Sidebar', { collapsed: false }, { props: { collapsible: false } });
			await expect(toggle(h)).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Alpha' })).toBeVisible();
			await h.mount('Sidebar', { collapsed: true }, { props: { collapsible: false } });
			await expect(toggle(h)).toHaveCount(0);
			await expect(h.stage.locator('nav.sb')).toHaveAttribute('data-collapsed', 'true');
		});

		test('Shell: the wide sidebar keeps its collapse button, the narrow drawer hides it', async ({ h }) => {
			await h.mount('Shell', { narrow: false, aside: false });
			await expect(toggle(h)).toHaveCount(1);
			await h.mount('Shell', { narrow: true, aside: false });
			await expect(toggle(h)).toHaveCount(0);
			await h.page.getByRole('button', { name: 'Toggle navigation' }).click();
			const drawer = h.page.getByRole('dialog');
			await expect(drawer.getByRole('navigation', { name: 'Primary' })).toBeVisible();
			await expect(drawer.getByRole('button', { name: /sidebar/ })).toHaveCount(0);
			await expect(drawer.locator('nav.sb')).toHaveAttribute('data-collapsed', 'false');
		});

		test('Shell: crossing the breakpoint brings the button back when the sidebar is in the wide layout again', async ({ h }) => {
			await h.mount('Shell', { aside: false, breakpoint: 700 });
			await expect(toggle(h)).toHaveCount(1); // 1100px viewport: wide
			await h.page.setViewportSize({ width: 600, height: 900 });
			await expect(toggle(h)).toHaveCount(0);
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await expect(toggle(h)).toHaveCount(1);
		});
	});
