import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { colours, contrast, resolvedIn } from './color-util';

if (wanted('Stat'))
	test.describe('Stat', () => {
		for (const [i, c] of sample('Stat').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Stat', c);
				const stat = h.stage.getByTestId('lp');
				// a plain div, no role, value first and the label after it
				await expect(stat).toHaveJSProperty('tagName', 'DIV');
				await expect(stat).not.toHaveAttribute('role', /.*/);
				const kids = stat.locator(':scope > div');
				await expect(kids).toHaveCount(2);
				await expect(kids.nth(0)).toHaveText('2,300+');
				await expect(kids.nth(1)).toHaveText('songs built in');
				if (c.content === 'snippet') await expect(kids.nth(0).locator('sup')).toHaveText('+');
				await expect(stat).toHaveCSS('text-align', c.align === 'center' ? 'center' : 'start');
				// value: display font at 2xl / 3xl
				const size = await resolvedIn(stat, 'font-size', c.size === 'lg' ? 'var(--tr-text-3xl)' : 'var(--tr-text-2xl)');
				expect(parseFloat(await kids.nth(0).evaluate((n) => getComputedStyle(n).fontSize))).toBeCloseTo(parseFloat(size), 1);
				expect(await kids.nth(0).evaluate((n) => getComputedStyle(n).fontFamily)).toBe(await resolvedIn(stat, 'font-family', 'var(--tr-font-display)'));
				// colours: value by tone, label muted, both readable on the surface
				const valueColour = await resolvedIn(stat, 'color', c.tone === 'primary' ? 'var(--tr-primary-text, var(--tr-primary))' : 'var(--tr-on-surface)');
				await expect(kids.nth(0)).toHaveCSS('color', valueColour);
				await expect(kids.nth(1)).toHaveCSS('color', await resolvedIn(stat, 'color', 'var(--tr-on-surface-variant)'));
				for (const part of [kids.nth(0), kids.nth(1)]) {
					const { fg, bg } = await colours(part);
					expect(contrast(fg, bg), `${c.theme} contrast`).toBeGreaterThanOrEqual(4.5);
				}
				expect(await h.audit()).toEqual([]);
			});
		}

		test('fits a 375px phone and wraps long labels instead of overflowing', async ({ h }) => {
			await h.mount('Stat', { narrow: true, size: 'lg', align: 'center' }, { width: 375, props: { label: 'songs built in, with a very long caption that must wrap onto more lines'.repeat(2) } });
			const stat = h.stage.getByTestId('lp');
			expect(await stat.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
			expect((await stat.boundingBox())!.width).toBeLessThanOrEqual(375);
		});

		test('no value or label renders empty regions, and class and rest props are forwarded', async ({ h }) => {
			await h.mount('Stat', {}, { props: { value: '', label: '', class: 'extra', 'aria-describedby': 'x' } });
			const stat = h.stage.getByTestId('lp');
			await expect(stat).toHaveClass(/extra/);
			await expect(stat).toHaveAttribute('aria-describedby', 'x');
			await expect(stat.locator(':scope > div')).toHaveText(['', '']);
		});

		test('a null class is tolerated', async ({ h }) => {
			await h.mount('Stat', {}, { props: { class: null } });
			await expect(h.stage.getByTestId('lp')).toHaveClass(/stat/);
		});

		test('children replace the label', async ({ h }) => {
			await h.mount('Stat', { content: 'snippet' }, { props: { label: 'ignored' } });
			const label = h.stage.getByTestId('lp').locator(':scope > div').nth(1);
			await expect(label).toContainText('songs built in');
			await expect(label).not.toContainText('ignored');
		});
	});
