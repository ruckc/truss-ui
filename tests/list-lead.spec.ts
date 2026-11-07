import { test, expect } from './fixtures';

/** Resolve a CSS colour or length expression to its computed value in the page. */
const computedOf = (page: any, prop: string, value: string) =>
	page.evaluate(([p, v]: [string, string]) => {
		const probe = document.createElement('div');
		probe.style.setProperty(p, v);
		document.body.appendChild(probe);
		const out = getComputedStyle(probe).getPropertyValue(p);
		probe.remove();
		return out;
	}, [prop, value] as [string, string]);

const LONG_LEAD = 'A deliberately long lead-in phrase that has to wrap across several lines inside a narrow list without pushing past its edge';

// ───────────────────────────── List lead-in
test.describe('List lead-in', () => {
	test('lead renders one strong.lead inside its li, and each item stays one li', async ({ h }) => {
		await h.mount('List', { ordered: false, marker: 'disc', gap: 2, size: 'md', plain: false, lead: true });
		const list = h.stage.locator('ul');
		await expect(list.locator(':scope > li')).toHaveCount(3);
		await expect(h.stage.locator('strong.lead')).toHaveCount(1);
		const first = list.locator(':scope > li').first();
		await expect(first.locator(':scope > strong.lead')).toHaveText('Tight scope.');
		await expect(first).toContainText('One');
		expect(await h.audit()).toEqual([]);
	});

	test('font-weight is 600 by default, 500 for medium and 700 for bold', async ({ h }) => {
		const weightOf = () => h.stage.locator('strong.lead').evaluate((el) => getComputedStyle(el).fontWeight);
		await h.mount('List', { plain: false, lead: true });
		expect(await weightOf()).toBe('600');
		await h.mount('List', { plain: false, lead: true, leadWeight: 'medium' });
		expect(await weightOf()).toBe('500');
		await h.mount('List', { plain: false, lead: true, leadWeight: 'bold' });
		expect(await weightOf()).toBe('700');
		await h.mount('List', { plain: false, lead: true, leadWeight: 'semibold' });
		expect(await weightOf()).toBe('600');
	});

	test('lead colour equals --tr-on-surface in light and dark', async ({ h }) => {
		for (const theme of ['light', 'dark'] as const) {
			await h.theme(theme);
			await h.mount('List', { plain: false, lead: true });
			const color = await h.stage.locator('strong.lead').evaluate((el) => getComputedStyle(el).color);
			const onSurface = await computedOf(h.page, 'color', 'var(--tr-on-surface)');
			expect(color, `${theme} theme`).toBe(onSurface);
		}
	});

	test('body text starts after a gap of at least 4px', async ({ h }) => {
		await h.mount('List', { plain: false, lead: true });
		const gap = await h.stage.locator('ul > li').first().evaluate((li) => {
			const strong = li.querySelector('strong.lead')!.getBoundingClientRect();
			const body = Array.from(li.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes('One'))!;
			const range = document.createRange();
			range.selectNodeContents(body);
			return range.getBoundingClientRect().left - strong.right;
		});
		expect(gap).toBeGreaterThanOrEqual(4);
	});

	test('a long lead wraps inside the list width without overflowing', async ({ h }) => {
		await h.mount('List', { plain: false, lead: LONG_LEAD }, { width: 260 });
		const lead = h.stage.locator('strong.lead');
		const lines = await lead.evaluate((el) => el.getClientRects().length);
		expect(lines).toBeGreaterThan(1);
		const overflow = await h.stage.locator('ul').evaluate((el) => el.scrollWidth - el.clientWidth);
		expect(overflow).toBeLessThanOrEqual(0);
		const leadRight = await lead.evaluate((el) => el.getBoundingClientRect().right);
		const listRight = await h.stage.locator('ul').evaluate((el) => el.getBoundingClientRect().right);
		expect(leadRight).toBeLessThanOrEqual(listRight);
		expect(await h.audit()).toEqual([]);
	});

	test('without lead there is no .lead element', async ({ h }) => {
		await h.mount('List', { plain: false, lead: false });
		await expect(h.stage.locator('.lead')).toHaveCount(0);
		await expect(h.stage.locator('ul > li')).toHaveCount(3);
		await h.mount('List', { plain: true, lead: true });
		await expect(h.stage.locator('.lead')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});
});
