import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── ImageCompare
if (wanted('ImageCompare'))
	test.describe('ImageCompare', () => {
		const mountIc = (h: any, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}) =>
			h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', mode: 'split', fit: 'contain', rest: { 'data-testid': 'ic' }, ...c }, { width: 600, props });
		const slider = (h: any) => h.stage.getByRole('slider');
		const frame = (h: any) => h.stage.locator('.frame').first();

		for (const [i, c] of sample('ImageCompare').entries()) {
			test(title(i, c), async ({ h }) => {
				await mountIc(h, c);
				const ic = h.stage.getByTestId('ic');
				await expect(ic).toHaveAttribute('data-mode', c.mode as string);
				await expect(ic).toHaveAttribute('data-orientation', c.orientation as string);
				await expect(slider(h)).toHaveCount(c.mode === 'split' ? 1 : 0);
				await expect(h.stage.getByRole('radiogroup')).toHaveCount(c.toolbar ? 1 : 0);
				// every shown side is named
				const names = c.mode === 'before' ? ['Before'] : c.mode === 'after' ? ['After'] : ['Before', 'After'];
				for (const n of names) await expect(c.source === 'url' ? h.stage.getByRole('img', { name: n }) : h.stage.getByRole('group', { name: n })).toHaveCount(1);
				await expect(h.stage.locator('.pane[data-checker="true"]')).toHaveCount(c.checkerboard ? names.length : 0);
				if (c.mode === 'side-by-side') {
					const [a, b] = await Promise.all([0, 1].map((k) => h.stage.locator('.frame').nth(k).boundingBox()));
					if (c.orientation === 'horizontal') expect(Math.abs(a!.y - b!.y)).toBeLessThan(1);
					else expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1);
				}
				expect(await h.audit()).toEqual([]);
			});
		}

		test('slider semantics, clipping and custom labels', async ({ h }) => {
			await mountIc(h, {}, { beforeLabel: 'Source', afterLabel: 'Traced', label: 'Compare source and trace' });
			const s = slider(h);
			await expect(s).toHaveAttribute('aria-valuenow', '50');
			await expect(s).toHaveAttribute('aria-valuemin', '0');
			await expect(s).toHaveAttribute('aria-valuemax', '100');
			await expect(s).toHaveAttribute('aria-valuetext', '50% Source, 50% Traced');
			await expect(s).toHaveAttribute('aria-orientation', 'horizontal');
			await expect(h.stage.getByRole('slider', { name: 'Compare source and trace' })).toHaveCount(1);
			await expect(h.stage.getByRole('img', { name: 'Source' })).toHaveCount(1);
			expect(await h.stage.getByRole('img', { name: 'Source' }).evaluate((n: HTMLElement) => (n.parentElement as HTMLElement).style.clipPath)).toBe('inset(0px 50% 0px 0px)');
		});

		test('keyboard: arrows, page keys, home and end', async ({ h }) => {
			await mountIc(h);
			await slider(h).focus();
			const press = async (k: string) => { await h.page.keyboard.press(k); return h.val('position'); };
			expect(await press('ArrowRight')).toBe(51);
			expect(await press('ArrowDown')).toBe(52);
			expect(await press('ArrowLeft')).toBe(51);
			expect(await press('ArrowUp')).toBe(50);
			expect(await press('PageDown')).toBe(60);
			expect(await press('PageUp')).toBe(50);
			expect(await press('Home')).toBe(0);
			expect(await press('ArrowLeft')).toBe(0);
			expect(await press('End')).toBe(100);
			expect(await press('ArrowRight')).toBe(100);
			await expect(slider(h)).toHaveAttribute('aria-valuenow', '100');
			// other keys are left alone
			expect(await press('a')).toBe(100);
			expect(await press('Tab')).toBe(100);
		});

		test('pointer drag on the frame (horizontal)', async ({ h }) => {
			await mountIc(h);
			const f = (await frame(h).boundingBox())!;
			await h.page.mouse.move(f.x + f.width * 0.25, f.y + f.height / 2);
			await h.page.mouse.down();
			expect(Math.round(await h.val('position'))).toBe(25);
			await expect(slider(h)).toBeFocused();
			await expect(frame(h)).toHaveAttribute('data-dragging', 'true');
			await h.page.mouse.move(f.x + f.width * 0.75, f.y + f.height / 2);
			expect(Math.round(await h.val('position'))).toBe(75);
			// pointer capture keeps tracking outside the frame, clamped to the ends
			await h.page.mouse.move(f.x + f.width + 200, f.y - 100);
			expect(await h.val('position')).toBe(100);
			await h.page.mouse.up();
			await expect(frame(h)).toHaveAttribute('data-dragging', 'false');
			await h.page.mouse.move(f.x + 10, f.y + 10);
			expect(await h.val('position')).toBe(100);
			// hover without a press does nothing
			await expect(slider(h)).toHaveAttribute('aria-valuenow', '100');
		});

		test('pointer drag (vertical)', async ({ h }) => {
			await mountIc(h, { orientation: 'vertical' });
			await expect(slider(h)).toHaveAttribute('aria-orientation', 'vertical');
			const f = (await frame(h).boundingBox())!;
			await h.page.mouse.move(f.x + f.width / 2, f.y + f.height * 0.4);
			await h.page.mouse.down();
			expect(Math.round(await h.val('position'))).toBe(40);
			await h.page.mouse.move(f.x + f.width / 2, f.y - 50);
			expect(await h.val('position')).toBe(0);
			await h.page.mouse.up();
			const top = await slider(h).evaluate((n: HTMLElement) => n.style.top);
			expect(top).toBe('0%');
		});

		test('position out of range is clamped for display', async ({ h }) => {
			await mountIc(h);
			await h.set('position', 150);
			await expect(slider(h)).toHaveAttribute('aria-valuenow', '100');
			await h.set('position', -20);
			await expect(slider(h)).toHaveAttribute('aria-valuenow', '0');
		});

		test('toolbar switches modes and binds mode', async ({ h }) => {
			await mountIc(h, { toolbar: true }, {});
			const bar = h.stage.getByRole('radiogroup', { name: 'Comparison mode' });
			await expect(bar.getByRole('radio', { name: 'Split' })).toHaveAttribute('aria-checked', 'true');
			await bar.getByRole('radio', { name: 'Side by side' }).click();
			await expect(h.stage.getByTestId('ic')).toHaveAttribute('data-mode', 'side-by-side');
			await expect(h.stage.getByRole('img')).toHaveCount(2);
			await bar.getByRole('radio', { name: 'After' }).click();
			await expect(h.stage.getByRole('img')).toHaveCount(1);
			await expect(h.stage.getByRole('img', { name: 'After' })).toHaveCount(1);
			await bar.getByRole('radio', { name: 'Before' }).click();
			await expect(h.stage.getByRole('img', { name: 'Before' })).toHaveCount(1);
			await bar.getByRole('radio', { name: 'Split' }).click();
			await expect(slider(h)).toHaveCount(1);
		});

		test('checkerboard uses theme tokens in light and dark', async ({ h }) => {
			await mountIc(h, { checkerboard: true });
			const bg = () => h.stage.locator('.pane').first().evaluate((n: HTMLElement) => { const s = getComputedStyle(n); return s.backgroundColor + '|' + s.backgroundImage; });
			await h.theme('light');
			const light = await bg();
			expect(light).toContain('conic-gradient');
			await h.theme('dark');
			expect(await bg()).not.toBe(light);
		});

		test('ratio and fit, class and rest forwarding', async ({ h }) => {
			await mountIc(h, { fit: 'cover', ratio: '2/1', rest: { 'data-testid': 'ic', class: 'extra', 'aria-label': 'Trace' } });
			await expect(h.stage.getByTestId('ic')).toHaveClass(/extra/);
			await expect(h.stage.getByTestId('ic')).toHaveAttribute('aria-label', 'Trace');
			await expect(h.stage.locator('img').first()).toHaveAttribute('data-fit', 'cover');
			const f = (await frame(h).boundingBox())!;
			expect(Math.round(f.width / f.height)).toBe(2);
		});
	});
