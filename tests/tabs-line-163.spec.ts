import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Tabs line variant: the selected underline must not overflow the list (#163)
if (wanted('Tabs'))
	test.describe('Tabs line underline (#163)', () => {
		const list = (h: { stage: import('@playwright/test').Locator }) => h.stage.locator('[role="tablist"]');

		// the stage has 24px padding: 216 leaves a 168px container, 188 leaves 140px (just over the 134px the two tabs need)
		for (const width of [900, 216, 188]) {
			test(`line tabs do not overflow in a ${width}px stage`, async ({ h }) => {
				await h.mount('Tabs', { variant: 'line', count: 2, value: 'none' }, { width });
				const m = await list(h).evaluate((l) => {
					const sel = l.querySelector('[aria-selected="true"]')!;
					const u = getComputedStyle(sel, '::after');
					return {
						sh: l.scrollHeight, ch: l.clientHeight, sw: l.scrollWidth, cw: l.clientWidth, h: l.getBoundingClientRect().height,
						gap: sel.getBoundingClientRect().bottom - parseFloat(u.bottom) - l.getBoundingClientRect().bottom
					};
				});
				expect(m.sh).toBeLessThanOrEqual(m.ch); // no vertical scrollbar
				expect(m.sw).toBeLessThanOrEqual(m.cw); // none horizontally either
				expect(Math.abs(m.gap)).toBeLessThanOrEqual(1); // the underline's bottom edge is the list's bottom edge
				expect(m.h).toBe(37); // unchanged: 36px tabs + the 1px rule
			});
		}

		test('the rule is still drawn; pill and document are unchanged', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 2, value: 'none' });
			expect(await list(h).evaluate((l) => getComputedStyle(l).boxShadow)).toContain('inset');
			await h.mount('Tabs', { variant: 'pill', count: 2, value: 'none' });
			const pill = await list(h).evaluate((l) => ({ s: getComputedStyle(l).boxShadow, pb: getComputedStyle(l).paddingBottom, bb: getComputedStyle(l).borderBottomWidth }));
			expect(pill).toEqual({ s: 'none', pb: '0px', bb: '0px' });
			await h.mount('Tabs', { variant: 'document', count: 2, value: 'none' });
			const doc = await list(h).evaluate((l) => ({ s: getComputedStyle(l).boxShadow, pb: getComputedStyle(l).paddingBottom, bb: getComputedStyle(l).borderBottomWidth }));
			expect(doc).toEqual({ s: 'none', pb: '0px', bb: '0px' });
		});

		for (const theme of ['light', 'dark'] as const)
			test(`line tabs keep the same geometry and rule colour in ${theme}`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Tabs', { variant: 'line', count: 3, value: 'none' }, { width: 400 });
				const px = await list(h).evaluate((l) => {
					const r = l.getBoundingClientRect();
					const sel = l.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
					const probe = document.createElement('i');
					probe.style.color = 'var(--tr-outline-variant)';
					l.appendChild(probe);
					const col = getComputedStyle(probe).color;
					probe.remove();
					return { rule: getComputedStyle(l).boxShadow, col, h: r.height, selBottom: sel.bottom - r.top };
				});
				expect(px.h).toBe(37);
				expect(px.selBottom).toBe(36); // the tab is 36px; its underline overhangs onto the rule row, as before
				expect(px.rule).toBe(`${px.col} 0px -1px 0px 0px inset`);
			});
	});
