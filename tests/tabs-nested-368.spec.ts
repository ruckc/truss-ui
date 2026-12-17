import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * #368 a Tabs rendered in another Tabs' panel is the same component, so it carries the same svelte hash: the outer Tabs' variant rules
 * (pill: its list, menu-mode bar and tabs; document: its strip, #367; icon-only: its tabs' padding; collapseLabelBelow: its hidden labels)
 * must stop at the outer Tabs' own tabs. Every outer variant, with and without iconOnly, and a collapsed one, against every inner variant (line and pill in both overflow modes, document): the nested
 * copy computes exactly the styles it has on its own.
 */

const BASE = { count: 4, labels: true, icons: true, iconOnly: false, overflow: 'none', disabledTab: false, value: 'none', closable: false, dirty: false, long: 'none', maxw: 'none' };
const OUTER: { name: string; combo: Record<string, unknown> }[] = (['line', 'pill', 'document'] as const).flatMap((variant) =>
	[false, true].map((iconOnly) => ({ name: `${iconOnly ? 'icon-only ' : ''}${variant}`, combo: { ...BASE, variant, iconOnly, closable: variant === 'document' } }))
);
OUTER.push({ name: 'collapseLabelBelow', combo: { ...BASE, variant: 'line', collapse: 5000 } });
const INNER = [
	{ name: 'line', combo: { ...BASE, variant: 'line' } },
	{ name: 'line, overflow="menu"', combo: { ...BASE, variant: 'line', overflow: 'menu' } },
	{ name: 'pill', combo: { ...BASE, variant: 'pill' } },
	{ name: 'pill, overflow="menu"', combo: { ...BASE, variant: 'pill', overflow: 'menu' } },
	{ name: 'document', combo: { ...BASE, variant: 'document', closable: true, dirty: true } }
];

/** the styles the variant rules set, on the tab list, the menu-mode bar and every tab (and the selected tab's underline) */
const styles = (root: Locator) =>
	root.evaluate((r) => {
		const pick = (el: Element | null, pseudo?: string) => {
			if (!el) return null;
			const c = getComputedStyle(el, pseudo);
			return [c.display, c.height, c.padding, c.gap, c.borderRadius, c.backgroundColor, c.color, c.boxShadow, c.position];
		};
		const list = r.querySelector('[role="tablist"]');
		return {
			list: pick(list),
			bar: pick(r.querySelector(':scope > .bar')),
			labels: [...(list?.querySelectorAll('.lbl') ?? [])].map((t) => pick(t)),
			tabs: [...(list?.querySelectorAll('[role="tab"]') ?? [])].map((t) => pick(t)),
			underline: pick(list?.querySelector('[role="tab"][aria-selected="true"]') ?? null, '::after')
		};
	});

test.describe('Tabs in a Tabs panel keep their own styling (#368)', () => {
	for (const outer of OUTER)
		for (const inner of INNER)
			test(`a ${inner.name} Tabs in a ${outer.name} Tabs' panel`, async ({ h }) => {
				await h.mount('Tabs', inner.combo);
				await h.page.mouse.move(1, 1);
				await h.animations();
				const own = h.stage.locator('.tabs').first();
				const alone = await styles(own);
				// the same component renders both, so the nested copy carries the same svelte hash as the Tabs around it
				const html = await own.evaluate((el) => el.outerHTML);

				await h.mount('Tabs', outer.combo);
				await h.stage.locator('[role="tabpanel"]').first().evaluate((el, x) => { el.insertAdjacentHTML('beforeend', x); }, html);
				const nested = h.stage.locator('[role="tabpanel"] > .tabs').first();
				await expect(nested).toBeVisible();
				await h.animations();
				expect(await styles(nested)).toEqual(alone);
			});
});
