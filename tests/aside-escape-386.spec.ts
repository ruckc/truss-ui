import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #386: Escape closes the docked aside and focus returns to what opened it, both opt-in. (The layers inside the aside: escape-topmost-121.spec.ts.)

const WIDE = { width: 1200, height: 800 };
const esc = (h: Harness) => h.page.keyboard.press('Escape');
const aside = (h: Harness) => h.stage.locator('aside.as');
const opener = (h: Harness) => h.stage.getByTestId('main-toggle-aside');
const mount = async (h: Harness, props: Record<string, unknown> = {}, size = WIDE) => {
	await h.page.setViewportSize(size);
	await h.mount('AppShell', {}, { props: { parts: true, asideFlush: true, asideStart: false, asideCloseOnEscape: true, asideReturnFocus: true, ...props } });
};
const openWithKeyboard = async (h: Harness) => {
	await opener(h).focus();
	await h.page.keyboard.press('Enter');
	await expect(h.stage.getByTestId('composer')).toBeVisible();
};

test.describe('AppShell aside: Escape and focus return (#386)', () => {
	test('nothing changes unless asked for: Escape leaves the docked aside open, and closing it returns no focus', async ({ h }) => {
		await mount(h, { asideCloseOnEscape: undefined, asideReturnFocus: undefined });
		await openWithKeyboard(h);
		await h.stage.getByTestId('composer').focus();
		await esc(h);
		await expect(aside(h)).toBeVisible();
		await h.stage.getByTestId('close-aside').click();
		await expect(aside(h)).toHaveCount(0);
		await expect(opener(h)).not.toBeFocused();
	});

	test('Escape inside the aside closes it and focus goes back to the opener', async ({ h }) => {
		await mount(h);
		await openWithKeyboard(h);
		await h.stage.getByTestId('composer').focus();
		await esc(h);
		await expect(aside(h)).toHaveCount(0);
		await expect(opener(h)).toBeFocused();
		await h.page.keyboard.press('Enter'); // and again
		await h.stage.getByTestId('close-aside').focus();
		await h.page.keyboard.press('Enter'); // a close button in the aside does the same
		await expect(aside(h)).toHaveCount(0);
		await expect(opener(h)).toBeFocused();
	});

	test('Escape outside the aside, a prevented one and one that cancels an IME composition leave it open', async ({ h }) => {
		await mount(h);
		await openWithKeyboard(h);
		await esc(h); // focus is still on the opener, in main
		const composer = h.stage.getByTestId('composer');
		await composer.focus();
		await composer.evaluate((el) => el.addEventListener('keydown', (e) => e.preventDefault(), { once: true }));
		await esc(h);
		await composer.evaluate((el) => {
			el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true }));
			el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, keyCode: 229 } as KeyboardEventInit)); // Safari
		});
		await h.settle(50);
		await expect(aside(h)).toBeVisible();
		await esc(h);
		await expect(aside(h)).toHaveCount(0);
	});

	test('focus elsewhere on the page stays there when the app closes the aside', async ({ h }) => {
		await mount(h);
		await openWithKeyboard(h);
		await h.stage.getByTestId('toggle-sidebar').focus();
		await opener(h).evaluate((b) => (b as HTMLElement).click()); // no focus change
		await expect(aside(h)).toHaveCount(0);
		await expect(h.stage.getByTestId('toggle-sidebar')).toBeFocused();
	});

	test('a function names the target; an aside open from the start, or no target, falls back to main', async ({ h }) => {
		await mount(h, { asideStart: true, asideReturnFocus: 'function' });
		await h.stage.getByTestId('composer').focus();
		await esc(h);
		await expect(h.stage.getByTestId('connect-link')).toBeFocused();
		for (const asideReturnFocus of [true, 'nothing']) {
			await mount(h, { asideStart: true, asideReturnFocus });
			await h.stage.getByTestId('composer').focus();
			await esc(h);
			await expect(h.stage.locator('main#tr-main')).toBeFocused();
		}
	});

	test('maximized: main and the opener in it are hidden until the aside closes, then focus returns there', async ({ h }) => {
		await mount(h);
		await openWithKeyboard(h);
		await h.stage.getByTestId('maximize').click();
		await expect(opener(h)).toBeHidden();
		await h.stage.getByTestId('composer').focus();
		await esc(h);
		await expect(aside(h)).toHaveCount(0);
		await expect(opener(h)).toBeFocused();
	});

	test('opened from a dialog, a menu or the command palette, which close: focus returns where theirs went', async ({ h }) => {
		await mount(h, { openers: true });
		const back = async (id: string) => {
			await expect(h.stage.getByTestId('composer')).toBeVisible();
			await h.settle(50);
			await h.stage.getByTestId('composer').focus();
			await esc(h);
			await expect(aside(h)).toHaveCount(0);
			await expect(h.stage.getByTestId(id), id).toBeFocused();
		};
		await h.stage.getByTestId('open-dialog').focus();
		await h.page.keyboard.press('Enter');
		await h.page.getByTestId('dialog-show').focus();
		await h.page.keyboard.press('Enter');
		await back('open-dialog');
		await h.stage.getByTestId('open-menu').focus();
		await h.page.keyboard.press('Enter');
		await expect(h.page.getByRole('menuitem', { name: 'Show chat' })).toBeFocused();
		await h.page.keyboard.press('Enter');
		await back('open-menu');
		await h.stage.getByTestId('open-palette').focus();
		await h.page.keyboard.press('Enter');
		await expect(h.page.getByRole('combobox')).toBeFocused();
		await h.page.keyboard.type('show');
		await h.page.keyboard.press('Enter');
		await back('open-palette');
	});

	for (const asideNarrow of ['drawer', 'panel', 'sheet'] as const)
		test(`narrow ${asideNarrow}: Escape closes it and focus returns, as when docked`, async ({ h }) => {
			await mount(h, { asideNarrow }, { width: 600, height: 800 });
			await openWithKeyboard(h);
			await h.stage.getByTestId('composer').focus();
			await esc(h);
			await expect(h.stage.getByTestId('bound')).toHaveText(/\|false$/);
			await expect(opener(h)).toBeFocused();
		});
});
