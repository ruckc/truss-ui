import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

/**
 * #403 (from wtgc.us): `--trm-inset-top`, set on the map or an ancestor, moves what hangs from the map's top edge (the control toolbar,
 * the locate notice, and the standalone controls placed top-left or top-right) down by its value, clear of an app bar floating over
 * the map. Unset, nothing moves; bottom-anchored chrome (legend, attribution, scale line) never moves.
 */

const mount = async (h: Harness, props: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], ...props }, fns: READY });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** px from the top of `host` to the top of `sel` (both inside the stage). */
const topIn = (h: Harness, host: string, sel: string) =>
	h.stage.locator(host).first().evaluate((el, sel) => el.querySelector(sel)!.getBoundingClientRect().top - el.getBoundingClientRect().top, sel);
const setInset = (h: Harness, host: string, v: string | null) =>
	h.stage.locator(host).first().evaluate((el, v) => (v === null ? (el as HTMLElement).style.removeProperty('--trm-inset-top') : (el as HTMLElement).style.setProperty('--trm-inset-top', v)), v);

test.describe('#403 --trm-inset-top', () => {
	test('the control toolbar and the locate notice move down by the inset; bottom-anchored chrome stays put', async ({ h }) => {
		await h.page.context().clearPermissions();
		await mount(h, { controls: { locate: true } });
		await h.stage.getByTestId('trm-locate').click();
		await expect(h.stage.locator('.notice[role="alert"]')).toContainText('Location access was denied');
		const attrBottom = () => h.stage.locator('.trm').evaluate((el) => el.getBoundingClientRect().bottom - el.querySelector('.ol-attribution')!.getBoundingClientRect().bottom);
		const before = { controls: await topIn(h, '.trm', '.controls'), notice: await topIn(h, '.trm', '.notice'), attr: await attrBottom() };
		// unset: the classic 8px from the map's top edge (the map's own 1px border included)
		expect(before.controls).toBeCloseTo(9, 0);
		expect(before.notice).toBeCloseTo(9, 0);

		// on the map itself
		await setInset(h, '.trm', '58px');
		expect(await topIn(h, '.trm', '.controls')).toBeCloseTo(before.controls + 58, 1);
		expect(await topIn(h, '.trm', '.notice')).toBeCloseTo(before.notice + 58, 1);
		expect(await attrBottom()).toBeCloseTo(before.attr, 1);
		await setInset(h, '.trm', null);
		expect(await topIn(h, '.trm', '.controls')).toBeCloseTo(before.controls, 1);

		// inherited from an ancestor, and any CSS length (here a calc() of a token, as an app would write it)
		await h.stage.evaluate((el) => el.style.setProperty('--trm-inset-top', 'calc(var(--tr-navbar-h) + 10px)'));
		expect(await topIn(h, '.trm', '.controls')).toBeCloseTo(before.controls + 58, 1);
		expect(await topIn(h, '.trm', '.notice')).toBeCloseTo(before.notice + 58, 1);
		await h.stage.evaluate((el) => el.style.removeProperty('--trm-inset-top'));
		expect(h.errors).toEqual([]);
	});

	test('the standalone ZoomControl and Compass move down by the inset at the top corners', async ({ h }) => {
		await h.mount('MapControls', { which: 'all' });
		await h.page.waitForFunction(() => !!(window as any).__olmap);
		await h.settle(150);
		const zoom = await topIn(h, '.host', '.zc'), compass = await topIn(h, '.host', '.cp');
		expect(zoom).toBeCloseTo(9, 0);
		expect(compass).toBeCloseTo(9, 0);
		await setInset(h, '.host', '40px');
		expect(await topIn(h, '.host', '.zc')).toBeCloseTo(zoom + 40, 1);
		expect(await topIn(h, '.host', '.cp')).toBeCloseTo(compass + 40, 1);
		expect(h.errors).toEqual([]);
	});
});
