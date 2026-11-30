import { test, expect, Harness } from './fixtures';
import { MAP } from './map-helpers';

/** #325: `openPopup(..., { focus: false })` opens and announces the popup but leaves focus where it is. */

const FNS = { onready: '(ev) => (api) => { window.__api = api; }' };
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [] };
const mount = async (h: Harness) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: PROPS, fns: FNS });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** An outside input that has focus, then a popup opened with `o`; resolves after a few animation frames. */
const openWith = (h: Harness, o: Record<string, unknown>) =>
	h.page.evaluate(async (o) => {
		const input = document.createElement('input');
		input.id = 'outside325';
		document.body.appendChild(input);
		input.focus();
		const el = document.createElement('button');
		el.textContent = 'Inside';
		(window as any).__api.openPopup([0, 0], { content: el, label: 'Pop', ...o });
		for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
	}, o);
const activeId = (h: Harness) => h.page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);

test.describe('#325 openPopup focus option', () => {
	test('focus moves into the popup by default', async ({ h }) => {
		await mount(h);
		await openWith(h, {});
		await h.settle(100);
		expect(await h.page.evaluate(() => !!document.activeElement?.closest('.card.app'))).toBe(true);
		await expect(h.stage.locator('.card.app')).toBeVisible();
	});

	test('focus: false keeps the outside element focused, and the popup is visible', async ({ h }) => {
		await mount(h);
		await openWith(h, { focus: false });
		await h.settle(150);
		expect(await activeId(h)).toBe('outside325');
		await expect(h.stage.locator('.card.app')).toBeVisible();
		await expect(h.stage.locator('[role="dialog"]')).toHaveAttribute('aria-label', 'Pop');
	});
});
