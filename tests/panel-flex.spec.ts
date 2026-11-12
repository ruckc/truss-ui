import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Panel in a scrolling flex column (#159)
if (wanted('Panel'))
	test.describe('Panel in a flex column', () => {
		test('keeps its content height and the column scrolls', async ({ h }) => {
			await h.mount('PanelFlex');
			const col = h.stage.getByTestId('col');
			const panels = h.stage.locator('section.pnl');
			await expect(panels).toHaveCount(2);
			const hs = await panels.evaluateAll((els) => els.map((e) => ({ h: e.getBoundingClientRect().height, shrink: getComputedStyle(e).flexShrink })));
			expect(hs[0].h).toBeGreaterThan(600); // header + 600px body, not squeezed into the 240px column
			expect(hs[1].h).toBeGreaterThan(100);
			expect(hs.every((x) => x.shrink === '0')).toBe(true);
			const m = await col.evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight }));
			expect(m.ch).toBeLessThanOrEqual(240);
			expect(m.sh).toBeGreaterThan(m.ch + 600);
			await expect(h.stage.getByTestId('tall')).toHaveCSS('height', '600px');
			await col.evaluate((e) => (e.scrollTop = e.scrollHeight));
			await expect(h.stage.getByTestId('second')).toBeInViewport();
		});
	});
