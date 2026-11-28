import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import type { Locator } from '@playwright/test';
import { wanted } from './helpers';
import { parseColor as parse, contrast as ratio, over, resolvedIn } from './color-util';

// DataTable selectable: checked rows have a visual state; Checkbox checked vs unchecked contrast (#228).
// Theme-agnostic (#294): colours go through a CSS Color 4 parser (themes compute oklch()/color-mix()), and the accent bar is
// whatever --tr-row-selected-edge resolves to (a theme may set it to none and mark the selected row by its fill alone).

const css = (l: Locator, prop: string) => l.evaluate((e, p) => getComputedStyle(e as HTMLElement).getPropertyValue(p), prop);
const token = (h: Harness, name: string) => h.stage.evaluate((el, n) => { const d = document.createElement('i'); d.style.color = `var(${n})`; el.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }, name);

const themes: [string, 'light' | 'dark', Record<string, string>][] = [
	['light', 'light', {}],
	['dark', 'dark', {}],
	['dark with a light primary', 'dark', { '--tr-primary': '#7d9ad6' }]
];

if (wanted('DataTableGroup'))
	for (const [name, scheme, vars] of themes)
		test(`checked rows and checkboxes are distinct: ${name} (#228)`, async ({ h }) => {
			await h.page.emulateMedia({ colorScheme: scheme });
			await h.mount('DataTableGroup', { mode: 'header', detail: 'none' });
			await h.stage.evaluate((el: HTMLElement, v: Record<string, string>) => { for (const [k, x] of Object.entries(v)) el.style.setProperty(k, x); }, vars);
			const rows = h.stage.locator('tbody tr[data-index]:not(.group):not(.detail)');
			const first = rows.first(), second = rows.nth(1);
			// a row state is painted on the row's cells (#288: so a theme can round the band)
			const bg = (l: Locator) => css(l.locator('td[data-ci="1"]'), 'background-color');
			const surface = parse(await token(h, '--tr-surface'));
			const box = (r: Locator) => r.locator('.box');
			const colors = async (l: Locator) => ({ bg: await css(l, 'background-color'), border: await css(l, 'border-top-color') });

			await h.page.mouse.move(0, 0);
			const rowBefore = await bg(first);
			const unchecked = await colors(box(first));
			await first.getByRole('checkbox').check();
			await h.page.mouse.move(0, 0);
			await expect(first).toHaveAttribute('data-checked', 'true');
			await expect(first).toHaveAttribute('aria-selected', 'true');
			await expect(second).not.toHaveAttribute('data-checked', /.*/);
			await expect(second).toHaveAttribute('aria-selected', 'false');
			await expect.poll(() => bg(first)).not.toBe(rowBefore);
			// the row background transitions in: poll until the settled tint keeps 4.5:1 (row composited over the surface)
			const textRatio = async () => ratio(parse(await css(first.locator('td[data-ci="1"]'), 'color')), over(parse(await bg(first)), surface));
			await expect.poll(textRatio).toBeGreaterThanOrEqual(4.5);
			const rowAfter = await bg(first);
			expect(rowAfter).not.toBe(await bg(second));
			// hover and focus combine with the checked state
			await first.hover();
			await expect(first).toHaveAttribute('data-checked', 'true');
			await first.focus();
			await h.page.keyboard.press('Shift'); // keyboard modality so :focus-visible matches
			expect(await css(first, 'outline-style')).toBe('solid');
			// the selected (active) row also has the accent bar, which a checked row lacks: classic's inset bar unless the theme's
			// --tr-row-selected-edge says otherwise (computed in the cell's own context, so the theme and density wrappers apply)
			const lead = second.locator('td').first();
			const edge = await resolvedIn(lead, 'box-shadow', 'var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary))');
			if (!(await css(lead, '--tr-row-selected-edge')).trim()) expect(edge, 'classic draws an inset accent bar').toMatch(/inset/);
			expect(await css(first.locator('td').first(), 'box-shadow')).toBe('none');
			await second.locator('td[data-ci="1"]').click();
			await expect(second).toHaveAttribute('aria-selected', 'true');
			expect(await css(lead, 'box-shadow')).toBe(edge);
			await h.page.mouse.move(0, 0);
			await expect.poll(() => bg(second)).not.toBe(rowAfter);

			// Checkbox: checked vs unchecked differ and each box reads at 3:1 against the surface
			const checked = await colors(box(first));
			expect(checked).not.toEqual(unchecked);
			const plain = await colors(box(rows.nth(2)));
			expect(ratio(parse(plain.border), surface)).toBeGreaterThanOrEqual(3);
			expect(ratio(parse(checked.bg), surface)).toBeGreaterThanOrEqual(3);
			expect(ratio(parse(checked.bg), parse(plain.bg))).toBeGreaterThanOrEqual(3);
			expect(ratio(parse(await css(box(first), 'color')), parse(checked.bg))).toBeGreaterThanOrEqual(3);

			await first.getByRole('checkbox').uncheck();
			await expect(first).not.toHaveAttribute('data-checked', /.*/);
			await h.page.emulateMedia({ colorScheme: 'light' });
		});
