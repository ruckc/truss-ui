import { test, expect } from './fixtures';
import { mountMap } from './map-helpers';

/** #413: the Map passes rest attributes to its root `.trm` element, as the core components do; the aria naming attributes go to the map itself. */

test('data-testid, id, data-* and other attributes land on the root; class is added to trm', async ({ h }) => {
	await mountMap(h, { 'data-testid': 'entity-map', id: 'm413', 'data-kind': 'locations', title: 'Map of locations', class: 'mine', variant: 'bare' });
	const root = h.stage.getByTestId('entity-map');
	await expect(root).toHaveCount(1);
	await expect(root).toHaveAttribute('id', 'm413');
	await expect(root).toHaveAttribute('data-kind', 'locations');
	await expect(root).toHaveAttribute('title', 'Map of locations');
	await expect(root).toHaveClass(/\btrm\b/);
	await expect(root).toHaveClass(/\bmine\b/);
	// the map's own classes stay alongside the consumer's
	await expect(root).toHaveClass(/\bbare\b/);
	// the root is the map: its canvas and toolbar are inside it
	await expect(root.locator('.map[role="application"]')).toHaveCount(1);
	await expect(root.locator('.controls')).toHaveCount(1);
	// the SSR height rule still targets the root (data-sv is not overridden)
	expect(await root.getAttribute('data-sv')).toBeTruthy();
});

test('aria-label names the map application element instead of the built-in name; aria-describedby is passed with it', async ({ h }) => {
	await mountMap(h, {});
	const app = h.stage.locator('.trm .map[role="application"]');
	await expect(app).toHaveAttribute('aria-label', /Map/);
	await expect(h.stage.locator('.trm')).not.toHaveAttribute('aria-label', /.*/);

	await mountMap(h, { 'aria-label': 'Where the family lived', 'aria-describedby': 'hint413' });
	await expect(app).toHaveAttribute('aria-label', 'Where the family lived');
	await expect(app).toHaveAttribute('aria-describedby', 'hint413');
	// not duplicated on the root, which has no role to carry a name
	await expect(h.stage.locator('.trm')).not.toHaveAttribute('aria-label', /.*/);

	await mountMap(h, { 'aria-labelledby': 'heading413' });
	await expect(app).toHaveAttribute('aria-labelledby', 'heading413');
	await expect(app).not.toHaveAttribute('aria-label', /.*/);
});

test('event handlers in the rest go to the root', async ({ h }) => {
	await h.page.evaluate(() => { (window as any).__hits = 0; });
	await h.mount('Map', { basemap: 'none', markers: false, geojson: false, popup: false, toolbar: false, selected: null, fitOnLoad: false }, {
		props: { height: 300, 'data-testid': 'evt-map' },
		fns: { onready: "(ev) => (api) => { window.__api = api; }", onpointerenter: '() => () => { window.__hits++; }' }
	});
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.stage.getByTestId('evt-map').hover();
	await expect.poll(() => h.page.evaluate(() => (window as any).__hits)).toBeGreaterThan(0);
});
