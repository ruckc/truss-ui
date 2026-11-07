import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── SkipLink
if (wanted('SkipLink'))
	test.describe('SkipLink', () => {
		for (const [i, c] of sample('SkipLink').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('SkipLink', c);
				const href = c.href === 'none' ? '#main' : (c.href as string);
				const link = h.stage.getByRole('link', { name: c.label ? 'Jump to main' : 'Skip to content' });
				await expect(link).toHaveAttribute('href', href);
				// visually hidden (off-screen) until focused
				const off = (await link.boundingBox())!;
				expect(off.y + off.height).toBeLessThanOrEqual(0);
				await link.focus();
				await expect.poll(async () => (await link.boundingBox())!.y).toBeGreaterThanOrEqual(0);
				// activating it moves focus to a target that has tabindex="-1"
				await h.page.evaluate((id) => { const m = document.createElement('main'); m.id = id; m.tabIndex = -1; m.textContent = 'Main'; document.getElementById('stage')!.append(m); }, href.slice(1));
				await h.page.keyboard.press('Enter');
				await expect(h.stage.locator(href)).toBeFocused();
				expect(await h.audit()).toEqual([]);
			});
		}
	});
