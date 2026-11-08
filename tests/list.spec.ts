import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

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

/** Relative luminance of an `rgb(...)` / `rgba(...)` string. */
const luminance = (rgb: string) => {
	const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
		const c = Number(v) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

// ───────────────────────────── List
if (wanted('List'))
	test.describe('List', () => {
		for (const [i, c] of sample('List').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('List', c);
				const tag = c.ordered ? 'ol' : 'ul';
				const list = h.stage.locator(tag);
				await expect(list).toHaveCount(1);
				await expect(h.stage.locator('ul, ol')).toHaveCount(1);
				await expect(list.locator(':scope > li')).toHaveCount(3);
				// ordered lists always number their items; only `none` removes the numbers
				const effective = c.ordered ? (c.marker === 'none' ? 'none' : 'decimal') : (c.marker as string);
				await expect(list).toHaveAttribute('data-marker', effective);

				// role="list" exactly when the effective marker is custom or removed
				const custom = effective === 'check' || effective === 'dash' || effective === 'none';
				if (custom) await expect(list).toHaveAttribute('role', 'list');
				else await expect(list).not.toHaveAttribute('role');

				// gap maps to the matching space token (margin between items)
				const second = list.locator(':scope > li').nth(1);
				const margin = await second.evaluate((el) => parseFloat(getComputedStyle(el).marginTop));
				expect(margin).toBeCloseTo(parseFloat(await computedOf(h.page, 'margin-top', `var(--tr-space-${c.gap})`)), 1);

				// size selects the text token
				const fs = await list.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
				expect(fs).toBeCloseTo(parseFloat(await computedOf(h.page, 'font-size', c.size === 'sm' ? 'var(--tr-text-sm)' : 'var(--tr-text-md)')), 1);

				// markers and indent: the default indent token is honoured; with no marker the default is 0
				const indent = await list.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
				const indentToken = effective === 'none' ? 'var(--tr-list-indent, 0)' : 'var(--tr-list-indent, 1.25rem)';
				expect(indent).toBeCloseTo(parseFloat(await computedOf(h.page, 'padding-left', indentToken)), 1);

				// a plain li and a ListItem both render as list items
				await expect(list.locator(':scope > li.item')).toHaveCount(c.plain ? 0 : 3);

				// audit
				expect(await h.audit()).toEqual([]);
			});
		}

		test('marker colour token is honoured', async ({ h }) => {
			await h.mount('List', { ordered: false, marker: 'disc', gap: 2, size: 'md', plain: false });
			const list = h.stage.locator('ul');
			await list.evaluate((el) => el.style.setProperty('--tr-list-marker-color', 'rgb(255, 0, 0)'));
			const color = await list.locator(':scope > li').first().evaluate((el) => getComputedStyle(el, '::marker').color);
			expect(color).toBe('rgb(255, 0, 0)');
		});

		test('check and dash markers use the marker colour token', async ({ h }) => {
			for (const marker of ['check', 'dash'] as const) {
				await h.mount('List', { ordered: false, marker, gap: 2, size: 'md', plain: false });
				const list = h.stage.locator('ul');
				await list.evaluate((el) => el.style.setProperty('--tr-list-marker-color', 'rgb(0, 128, 0)'));
				const bg = await list.locator(':scope > li').first().evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
				expect(bg).toBe('rgb(0, 128, 0)');
			}
		});

		// issue #87: marker="none" must not reserve the marker indent
		test('marker="none" has no indent: text starts at the list edge', async ({ h }) => {
			await h.mount('List', { ordered: false, marker: 'none', gap: 2, size: 'md', plain: false });
			const list = h.stage.locator('ul');
			expect(await list.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe('0px');
			const gap = await list.evaluate((el) => {
				const edge = el.getBoundingClientRect().left;
				const range = document.createRange();
				range.selectNodeContents(el.querySelector(':scope > li')!);
				return range.getBoundingClientRect().left - edge;
			});
			expect(gap).toBeCloseTo(0, 1);
		});

		test('marker="none" with --tr-list-indent set by an ancestor keeps the override', async ({ h }) => {
			await h.mount('List', { ordered: false, marker: 'none', gap: 2, size: 'md', plain: false });
			await h.stage.evaluate((el) => el.style.setProperty('--tr-list-indent', '12px'));
			await expect(h.stage.locator('ul')).toHaveCSS('padding-left', '12px');
		});

		test('marker indents are unchanged for disc, check, dash and ordered lists', async ({ h }) => {
			const cases = [
				{ ordered: false, marker: 'disc' },
				{ ordered: false, marker: 'check' },
				{ ordered: false, marker: 'dash' },
				{ ordered: true, marker: 'disc' },
			] as const;
			for (const c of cases) {
				await h.mount('List', { ...c, gap: 2, size: 'md', plain: false });
				const tag = c.ordered ? 'ol' : 'ul';
				await expect(h.stage.locator(tag)).toHaveCSS('padding-left', '20px');
			}
		});

		test('default marker colour reaches 3:1 on the surface in light and dark', async ({ h }) => {
			for (const theme of ['light', 'dark'] as const) {
				await h.theme(theme);
				await h.mount('List', { ordered: false, marker: 'disc', gap: 2, size: 'md', plain: false });
				const marker = await h.stage.locator('ul > li').first().evaluate((el) => getComputedStyle(el, '::marker').color);
				const surface = await computedOf(h.page, 'background-color', 'var(--tr-surface)');
				expect(contrast(marker, surface), `${theme} theme`).toBeGreaterThanOrEqual(3);
			}
		});
	});
