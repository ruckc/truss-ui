import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── ImageCompare
if (wanted('ImageCompare'))
	test.describe('ImageCompare', () => {
		const mountIc = (h: any, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}) =>
			h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', mode: 'split', fit: 'contain', rest: { 'data-testid': 'ic' }, ...c, labels: false }, { width: 600, props });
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

// ───────────────────────────── FloatingPanel
if (wanted('FloatingPanel'))
	test.describe('FloatingPanel', () => {
		const mountFp = (h: any, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}, bind: string[] = []) =>
			h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1, ...c }, { width: 700, props, bind });
		const canvas = (h: any) => h.stage.getByTestId('canvas');
		const panel = (h: any, i = 0) => h.stage.getByTestId(`fp-${i}`);
		const box = async (l: any) => (await l.boundingBox())!;
		const opacity = (l: any) => l.evaluate((n: HTMLElement) => getComputedStyle(n).opacity);
		const invisible = (h: any, i = 0) => expect.poll(() => opacity(panel(h, i))).toBe('0');
		const visible = (h: any, i = 0) => expect.poll(() => opacity(panel(h, i))).toBe('1');
		/** Mouse to a point relative to the canvas. */
		const at = async (h: any, x: number, y: number) => { const b = await box(canvas(h)); await h.page.mouse.move(b.x + x, b.y + y); };

		for (const [i, c] of sample('FloatingPanel').entries()) {
			test(title(i, c), async ({ h }) => {
				await mountFp(h, c);
				const p = panel(h);
				const cb = await box(canvas(h));
				const pb = await box(p);
				if ((c.anchor as string).startsWith('top')) expect(Math.round(pb.y - cb.y)).toBe(12);
				else expect(Math.round(cb.y + cb.height - (pb.y + pb.height))).toBe(12);
				if ((c.anchor as string).endsWith('left')) expect(Math.round(pb.x - cb.x)).toBe(12);
				else expect(Math.round(cb.x + cb.width - (pb.x + pb.width))).toBe(12);
				const section = h.stage.locator('section');
				await expect(section).toBeAttached();
				await expect(section).toHaveJSProperty('hidden', !c.open);
				if (c.title) await expect(h.stage.getByRole('region', { name: 'Panel 1', includeHidden: true })).toHaveCount(1);
				else await expect(h.stage.getByRole('region', { name: 'Floating 1', includeHidden: true })).toHaveCount(1);
				await expect(h.stage.getByRole('button', { name: 'Act', includeHidden: true })).toHaveCount(c.title && c.withActions && c.shape !== 'pill' ? 1 : 0); // a pill has no header (#438)
				const tog = h.stage.locator('.tog');
				await expect(tog).toHaveCount(c.toggle === 'never' ? 0 : 1);
				if (c.toggle === 'always') await expect(tog).toBeVisible();
				if (c.toggle === 'touch') await expect(tog).toBeHidden();
				expect(await h.audit()).toEqual([]);
			});
		}

		test('translucent surface with a blur, falling back to opaque', async ({ h }) => {
			await mountFp(h);
			const cs = await h.stage.locator('.surface').evaluate((n: HTMLElement) => { const s = getComputedStyle(n); return { f: s.backdropFilter, bg: s.backgroundColor }; });
			expect(cs.f).toContain('blur');
			expect(cs.bg).toMatch(/color\(|rgba|, 0\.\d+\)|\//);
		});

		test('stack offsets panels by their measured heights', async ({ h }) => {
			await mountFp(h, { stack: true, count: 3 });
			const hs = await Promise.all([0, 1, 2].map(async (i) => box(panel(h, i))));
			expect(Math.round(hs[1].y - (hs[0].y + hs[0].height))).toBe(8);
			expect(Math.round(hs[2].y - (hs[1].y + hs[1].height))).toBe(8);
			// growing the first panel pushes the others
			const before = hs[1].y;
			await h.stage.getByTestId('fp-0').evaluate((n: HTMLElement) => { const d = document.createElement('div'); d.style.height = '40px'; n.querySelector('.body')!.appendChild(d); });
			await expect.poll(async () => (await box(panel(h, 1))).y).toBeGreaterThan(before + 30);
		});

		test('stack at a bottom anchor grows upwards; panels without stack overlap', async ({ h }) => {
			await mountFp(h, { stack: true, count: 2, anchor: 'bottom-right' });
			const [a, b] = await Promise.all([0, 1].map((i) => box(panel(h, i))));
			expect(Math.round(a.y - (b.y + b.height))).toBe(8);
			await mountFp(h, { count: 2 });
			const [c, d] = await Promise.all([0, 1].map((i) => box(panel(h, i))));
			expect(c.y).toBe(d.y);
		});

		test('stack offsets reset when a panel goes away', async ({ h }) => {
			await mountFp(h, { stack: true, count: 2 });
			await h.stage.getByTestId('fp-0').evaluate((n: HTMLElement) => n.remove());
			// removing the DOM node does not unmount; unmounting does
			await h.clear();
			await mountFp(h, { stack: true, count: 1 });
			expect(Math.round((await box(panel(h))).y - (await box(canvas(h))).y)).toBe(12);
		});

		test('autohide fades in the central region and returns near an edge', async ({ h }) => {
			await mountFp(h, { autohide: true, edge: 10 });
			await at(h, 300, 300);
			await invisible(h);
			expect(await panel(h).evaluate((n: HTMLElement) => getComputedStyle(n).pointerEvents)).toBe('none');
			await at(h, 300, 4);
			await visible(h);
			await at(h, 300, 300);
			await invisible(h);
			// leaving the canvas shows it again
			await h.page.mouse.move(2, 2);
			await visible(h);
		});

		test('autohide keeps a panel while the pointer is over it', async ({ h }) => {
			await mountFp(h, { autohide: true, edge: 10 });
			await at(h, 300, 300);
			await invisible(h);
			await at(h, 60, 40);
			await visible(h);
			await at(h, 300, 300);
			await invisible(h);
		});

		test('autohide keeps a panel during a drag that started inside', async ({ h }) => {
			await mountFp(h, { autohide: true, edge: 10 });
			await at(h, 60, 24);
			await h.page.mouse.down();
			await at(h, 300, 300);
			await visible(h);
			await h.page.mouse.up();
			await at(h, 310, 310);
			await invisible(h);
			// a press that starts on the canvas does not retain it (clear the text selection the first drag made, or the browser starts a native drag)
			await h.page.evaluate(() => getSelection()!.removeAllRanges());
			await h.page.mouse.down();
			await at(h, 320, 320);
			await invisible(h);
			await h.page.mouse.up();
		});

		test('autohide keeps a panel while focus is within', async ({ h }) => {
			await mountFp(h, { autohide: true, edge: 10, toggle: 'always' });
			await h.stage.getByTestId('fp-btn-0').focus();
			await at(h, 300, 300);
			await visible(h);
			// focus moving inside the panel keeps it
			await h.page.keyboard.press('Shift+Tab');
			await expect(h.stage.locator('.tog')).toBeFocused();
			await at(h, 310, 310);
			await visible(h);
			// focus leaving it lets it fade
			await h.stage.getByTestId('outside').focus();
			await at(h, 320, 320);
			await invisible(h);
			await h.stage.getByTestId('outside').blur();
		});

		test('autohide ignores touch pointers', async ({ h }) => {
			await mountFp(h, { autohide: true, edge: 10 });
			await canvas(h).evaluate((n: HTMLElement) => {
				const r = n.getBoundingClientRect();
				n.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: r.x + 300, clientY: r.y + 300, bubbles: true }));
			});
			await visible(h);
		});

		test('without autohide the panel never fades', async ({ h }) => {
			await mountFp(h, { edge: 10 });
			await at(h, 300, 300);
			await h.settle(300);
			expect(await opacity(panel(h))).toBe('1');
		});

		test('toggle tucks and shows the panel and binds open', async ({ h }) => {
			await mountFp(h, { toggle: 'always' }, {}, ['open']);
			const tog = h.stage.getByRole('button', { name: 'Hide Panel 1' });
			await expect(tog).toHaveAttribute('aria-expanded', 'true');
			await tog.click();
			await expect(h.stage.getByRole('button', { name: 'Show Panel 1' })).toHaveAttribute('aria-expanded', 'false');
			await expect(h.stage.locator('section')).toBeHidden();
			expect(await h.val('open')).toBe(false);
			await h.stage.getByRole('button', { name: 'Show Panel 1' }).click();
			await expect(h.stage.locator('section')).toBeVisible();
			expect(await h.val('open')).toBe(true);
			// writing the bound value tucks it
			await h.set('open', false);
			await expect(h.stage.locator('section')).toBeHidden();
		});

		test('a tucked panel is not auto-hidden and the toggle stays reachable', async ({ h }) => {
			await mountFp(h, { toggle: 'always', autohide: true, edge: 10, open: false });
			await at(h, 300, 300);
			await visible(h);
			await expect(h.stage.getByRole('button', { name: 'Show Panel 1' })).toBeVisible();
		});

		test('the toggle appears on touch devices by default', async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
			const page = await ctx.newPage();
			const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
			await page.goto(`${base}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate(() => (window as any).__h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'touch', open: true, count: 1 }, {}));
			await expect(page.locator('.tog')).toBeVisible();
			await ctx.close();
		});

		test('falls back to a generic name without title or label', async ({ h }) => {
			await mountFp(h, { title: false, toggle: 'always' }, { label: null }); // `undefined` would omit the override and keep the harness's own label
			await expect(h.stage.getByRole('region', { name: 'Panel' })).toHaveCount(1);
			await expect(h.stage.getByRole('button', { name: 'Hide Panel' })).toHaveCount(1);
		});

		test('position fixed, class and rest forwarding', async ({ h }) => {
			await mountFp(h, { rest: { class: 'extra', 'aria-describedby': 'x' }, position: 'fixed' });
			await expect(panel(h)).toHaveClass(/extra/);
			await expect(panel(h)).toHaveAttribute('aria-describedby', 'x');
			expect(await panel(h).evaluate((n: HTMLElement) => getComputedStyle(n).position)).toBe('fixed');
		});
	});
