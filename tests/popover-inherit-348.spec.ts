import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// #348: a top-layer surface stays a DOM descendant of its anchor, so it must reset the text styles it would inherit from it.

const OPEN: Record<string, (h: Harness) => Promise<Locator>> = {
	Popover: async (h) => { await h.page.getByRole('button', { name: 'Toggle' }).click(); return h.page.locator('.tr-popover'); },
	ConfirmPopover: async (h) => { await h.page.getByRole('button', { name: 'Remove' }).click(); return h.page.locator('.tr-popover'); },
	Tooltip: async (h) => { await h.page.getByRole('button', { name: 'Hover me' }).hover(); const t = h.page.getByRole('tooltip'); await expect(t).toHaveAttribute('data-ready', 'true'); return t; },
	MenuButton: async (h) => { await h.page.getByRole('button', { name: 'Actions' }).click(); return h.page.locator('.tr-popover'); },
	Combobox: async (h) => { await h.page.getByRole('combobox', { name: 'Person' }).click(); return h.page.locator('.tr-popover'); },
	DatePicker: async (h) => { await h.page.getByRole('button', { name: 'Choose date', exact: true }).click(); return h.page.locator('.tr-popover'); },
	ContextMenu: async (h) => { await h.page.getByTestId('ctx').click({ button: 'right' }); return h.page.getByRole('menu'); }
};

for (const comp of Object.keys(OPEN)) {
	test(`${comp}: resets inherited text styles and wraps inside its box`, async ({ h }) => {
		await h.mount('InheritLab', { comp });
		const el = await OPEN[comp](h);
		await expect(el.first()).toBeVisible();
		await h.settle(150);
		const root = h.page.locator('[data-tr-popover]:visible').first();
		const cs = await root.evaluate((e) => {
			const s = getComputedStyle(e);
			return { ws: s.whiteSpace, ta: s.textAlign, tt: s.textTransform, ls: s.letterSpacing, wsp: s.wordSpacing, ti: s.textIndent, fw: s.fontWeight, fs: s.fontStyle, fv: s.fontVariantCaps, tsh: s.textShadow, cur: s.cursor, vis: s.visibility, w: e.scrollWidth, c: e.clientWidth, cw: Math.round((e.firstElementChild ?? e).getBoundingClientRect().width) };
		});
		expect(cs.ws).toBe('normal');
		expect(['start', 'left']).toContain(cs.ta);
		expect(cs.tt).toBe('none');
		expect(cs.ls).toBe('normal');
		expect(cs.wsp).toBe('0px');
		expect(cs.ti).toBe('0px');
		expect(cs.fs).toBe('normal');
		expect(cs.fv).toBe('normal');
		expect(cs.tsh).toBe('none');
		expect(cs.cur).toBe('auto');
		expect(cs.vis).toBe('visible');
		if (comp !== 'Tooltip') expect(['400', 'normal']).toContain(cs.fw);
		expect(cs.w).toBeLessThanOrEqual(cs.c);
		if (comp === 'ConfirmPopover') expect(cs.cw).toBeLessThanOrEqual(280);
	});
}
