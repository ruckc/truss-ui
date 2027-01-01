import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #450: Sidebar's link items follow the URL the browser reached, not the click. The harness component (src/harness/SidebarRouteHarness.svelte)
// links to ?sb450=… on the harness route, so the clicks are real SvelteKit client navigations, and arms a beforeNavigate guard on request.

const nav = (h: Harness) => h.stage.getByRole('navigation', { name: 'Primary' });
const current = (h: Harness) => nav(h).locator('[aria-current="page"]');
const link = (h: Harness, name: string) => nav(h).getByRole('link', { name, exact: true });
const button = (h: Harness, name: string) => nav(h).getByRole('button', { name, exact: true });
/** The URL shown, with the trailing slash the site adds (trailingSlash: 'always') dropped. */
const here = (h: Harness) => h.page.evaluate(() => location.pathname.replace(/\/$/, '') + location.search + location.hash);
const goto = (h: Harness, url: string, opts: Record<string, unknown> = {}) => h.page.evaluate(([u, o]) => (window as any).__sb450.goto(u, o).catch(() => {}), [url, opts] as const);
const block = (h: Harness, v: boolean) => h.page.evaluate((x) => (window as any).__sb450.block(x), v);
/** Two frames: whatever the URL watch or an effect would do after an event has happened by then. */
const frames = (h: Harness) => h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Moves the page's clock 11 s on for two frames: the 10 s watch after a link click runs out without waiting for it. */
const pastWatch = (h: Harness) => h.page.evaluate(async () => {
	const real = performance.now.bind(performance);
	performance.now = () => real() + 11_000;
	try { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } finally { delete (performance as any).now; }
});
/** A path written as its segments: spelled out, a route path reads as a visit to that page to scripts/impacted-tests.mjs. */
const path = (...seg: string[]) => ['', ...seg, ''].join('/');
/** The current item: its label, and the bound `active`. */
async function expectCurrent(h: Harness, id: string | undefined, label?: string) {
	await expect.poll(() => h.val('active')).toBe(id);
	if (label) await expect(current(h)).toHaveText(label);
	else await expect(current(h)).toHaveCount(0);
}

if (wanted('Sidebar'))
	test.describe('Sidebar: the current link item follows the route (#450)', () => {
		// the links move the shared harness page to ?sb450=…: put it back on /__harness (a client navigation, the same document)
		test.afterEach(async ({ h }) => {
			await h.page.evaluate(async () => {
				const t = (window as any).__sb450;
				(window as any).__sbNavBack?.(); // the no-Navigation-API test's shadow, if it failed part-way
				if (!t) return;
				t.block(false);
				if (location.pathname.replace(/\/$/, '') + location.search + location.hash !== '/__harness') await t.goto('/__harness', { replace: true });
			});
		});

		test('a completed click marks the reached item; a navigation the app cancels keeps the current one', async ({ h }) => {
			await h.mount('SidebarRoute');
			await expectCurrent(h, undefined);
			await link(h, 'One').click();
			await expect.poll(() => here(h)).toBe('/__harness?sb450=one');
			await expectCurrent(h, 'one', 'One');

			await block(h, true);
			await link(h, 'Two').click();
			await goto(h, '/__harness?sb450=two');
			await button(h, 'Group').click();
			await link(h, 'Kid').click();
			await frames(h);
			expect(await here(h)).toBe('/__harness?sb450=one');
			await expectCurrent(h, 'one', 'One');
			await expect(link(h, 'Two')).not.toHaveAttribute('aria-current');

			await block(h, false);
			await link(h, 'Two').click();
			await expect.poll(() => here(h)).toBe('/__harness?sb450=two');
			await expectCurrent(h, 'two', 'Two');
			await link(h, 'Kid').click();
			await expectCurrent(h, 'kid', 'Kid');
		});

		test('back, forward and a programmatic goto move it; a parent path, a #hash, and a URL no link matches', async ({ h }) => {
			await h.mount('SidebarRoute');
			await link(h, 'One').click();
			await expectCurrent(h, 'one', 'One');
			await link(h, 'Two').click();
			await expectCurrent(h, 'two', 'Two');
			await h.page.goBack();
			await expect.poll(() => here(h)).toBe('/__harness?sb450=one');
			await expectCurrent(h, 'one', 'One');
			await h.page.goForward();
			await expectCurrent(h, 'two', 'Two');
			// a child link reached by goto opens its group
			await goto(h, '/__harness?sb450=kid');
			await expectCurrent(h, 'kid', 'Kid');
			await expect(button(h, 'Group')).toHaveAttribute('aria-expanded', 'true');
			// shallow entries (the harness stays, nothing loads; SvelteKit needs a route that exists): a path below a link's marks it, and its own path too
			// (the paths are joined: written out, they would read as visits to those pages to scripts/impacted-tests.mjs)
			await goto(h, path('docs', 'button'), { shallow: true });
			await expectCurrent(h, 'deep', 'Deep');
			await goto(h, '/__harness?sb450=two', { shallow: true });
			await expectCurrent(h, 'two', 'Two');
			await goto(h, path('docs'), { shallow: true });
			await expectCurrent(h, 'deep', 'Deep');
			// a URL that no link matches (`/` is nobody's parent, the external link is another origin) leaves the current item alone
			await goto(h, '/__harness');
			await expect.poll(() => here(h)).toBe('/__harness');
			await frames(h);
			await expectCurrent(h, 'deep', 'Deep');
			// an in-page #hash link
			await link(h, 'Hash').click();
			await expect.poll(() => here(h)).toBe('/__harness#sb450-hash');
			await expectCurrent(h, 'hash', 'Hash');
		});

		test('of two links to the same URL the clicked one wins; otherwise the current item, else the first', async ({ h }) => {
			await h.mount('SidebarRoute');
			await link(h, 'One again').click();
			await expectCurrent(h, 'one-again', 'One again');
			await link(h, 'Two').click();
			await expectCurrent(h, 'two', 'Two');
			await h.page.goBack();
			await expectCurrent(h, 'one', 'One');
			// mounted on that URL with the twin current: it stays
			await h.mount('SidebarRoute', { active: 'one-again' });
			await frames(h);
			await expectCurrent(h, 'one-again', 'One again');
			// mounted with no item current: the URL picks the first
			await h.mount('SidebarRoute');
			await expectCurrent(h, 'one', 'One');
		});

		test('button items are unchanged: a click makes them current at once, with no navigation', async ({ h }) => {
			await h.mount('SidebarRoute', { active: 'btn' });
			await frames(h);
			await expectCurrent(h, 'btn', 'Button');
			await link(h, 'One').click();
			await expectCurrent(h, 'one', 'One');
			await button(h, 'Button').click();
			expect(await h.val('active')).toBe('btn');
			await expect(current(h)).toHaveText('Button');
			expect(await here(h)).toBe('/__harness?sb450=one');
			// the parent rebuilds its items (a new array, same links): the URL still matches One, which is not applied over the button again
			await h.page.evaluate(() => (window as any).__sb450.items());
			await frames(h);
			await expectCurrent(h, 'btn', 'Button');
			// items whose best match is another link: that one is applied
			await h.page.evaluate(() => (window as any).__sb450.items(['one']));
			await expectCurrent(h, 'one-again', 'One again');
			await button(h, 'Button').click();
			await button(h, 'Group').click();
			await button(h, 'Kid button').click();
			expect(await h.val('active')).toBe('kidbtn');
			await expect(current(h)).toHaveText('Kid button');
			// a cancelled guard never touches a button
			await block(h, true);
			await button(h, 'Button').click();
			expect(await h.val('active')).toBe('btn');
			// nor does the URL once it is reached: it moves again only on the next navigation
			await block(h, false);
			await frames(h);
			await expectCurrent(h, 'btn', 'Button');
			// back to /__harness, which no link matches: still the button
			await h.page.goBack();
			await expect.poll(() => here(h)).toBe('/__harness');
			await frames(h);
			await expectCurrent(h, 'btn', 'Button');
		});

		test('without the Navigation API: popstate, hashchange and the URL after a link click', async ({ h }) => {
			// the browsers without it: Sidebar reads `navigation` when it mounts, so shadow it first. `navigation` is the window's own property
			// (Window is the global): deleting the shadow would remove the API from the shared page for good, so the original goes back instead
			await h.page.evaluate(() => {
				const w = window as any, own = Object.getOwnPropertyDescriptor(window, 'navigation')!;
				Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
				w.__sbNavBack = () => { Object.defineProperty(window, 'navigation', own); delete w.__sbNavBack; };
			});
			await h.mount('SidebarRoute');
			await link(h, 'One').click();
			await expectCurrent(h, 'one', 'One');
			await link(h, 'Two').click();
			await expectCurrent(h, 'two', 'Two');
			await h.page.goBack();
			await expectCurrent(h, 'one', 'One');
			await link(h, 'Hash').click();
			await expectCurrent(h, 'hash', 'Hash');

			// a cancelled click: the URL never changes, and the watch gives up after 10 s (the clock moved on instead of waiting)
			await block(h, true);
			await link(h, 'Two').click();
			await frames(h);
			await pastWatch(h);
			await expectCurrent(h, 'hash', 'Hash');
			// unmounted while a watch runs: it stops (on /__harness, which the afterEach cannot restore once the harness component is gone)
			await block(h, false);
			await goto(h, '/__harness');
			await expect.poll(() => here(h)).toBe('/__harness');
			await block(h, true);
			await link(h, 'Two').click();
			// count the frames the watch cancels, then the ones it still asks for after the unmount (none)
			await h.page.evaluate(() => {
				const w = window as any;
				w.__sbCancels = 0; w.__sbFrames = 0;
				const cancel = window.cancelAnimationFrame, raf = window.requestAnimationFrame;
				w.cancelAnimationFrame = (id: number) => { w.__sbCancels++; return cancel.call(window, id); };
				w.requestAnimationFrame = (cb: FrameRequestCallback) => raf.call(window, (t) => { w.__sbFrames++; cb(t); });
				w.__sbRestore = () => { w.cancelAnimationFrame = cancel; w.requestAnimationFrame = raf; };
			});
			try {
				await h.clear();
				expect(await h.page.evaluate(() => (window as any).__sbCancels)).toBeGreaterThan(0);
				await h.page.evaluate(() => { (window as any).__sbFrames = 0; });
				await h.page.waitForTimeout(200);
				expect(await h.page.evaluate(() => (window as any).__sbFrames)).toBe(0);
			} finally {
				await h.page.evaluate(() => { (window as any).__sbRestore(); (window as any).__sbNavBack(); });
			}
		});

		test('a link\'s query parameters must all be in the URL, in any order, among others', async ({ h }) => {
			await h.mount('SidebarRoute');
			await link(h, 'Two').click();
			await expectCurrent(h, 'two', 'Two');
			// one of Multi's two parameters is missing: no match, Two stays
			await goto(h, '/__harness?sb450=multi');
			await expect.poll(() => here(h)).toBe('/__harness?sb450=multi');
			await frames(h);
			await expectCurrent(h, 'two', 'Two');
			// both, in another order, with one more
			await goto(h, '/__harness?c=3&sb450=multi&b=2');
			await expectCurrent(h, 'multi', 'Multi');
		});

		test('clicking a link to the URL already shown makes it current: the clicked one of twin links', async ({ h }) => {
			await h.mount('SidebarRoute');
			await link(h, 'One').click();
			await expectCurrent(h, 'one', 'One');
			await link(h, 'One again').click();
			await expectCurrent(h, 'one-again', 'One again');
			await link(h, 'One').click();
			await expectCurrent(h, 'one', 'One');
			expect(await here(h)).toBe('/__harness?sb450=one');
		});

		test('a cancelled click is dropped when the watch runs out: it does not pick between twin links later', async ({ h }) => {
			await h.mount('SidebarRoute');
			await link(h, 'Two').click();
			await expectCurrent(h, 'two', 'Two');
			await block(h, true);
			await link(h, 'One again').click();
			await frames(h);
			await pastWatch(h);
			await block(h, false);
			// One and One again match equally; nothing was clicked since, Two is not among them: the first
			await goto(h, '/__harness?sb450=one');
			await expectCurrent(h, 'one', 'One');
		});

		test('followRoute={false}: active is the app\'s alone; a link click still does not set it', async ({ h }) => {
			await h.mount('SidebarRoute', { followRoute: false, active: 'two' });
			await link(h, 'One').click();
			await expect.poll(() => here(h)).toBe('/__harness?sb450=one');
			await frames(h);
			await expectCurrent(h, 'two', 'Two');
			await link(h, 'One').click(); // the URL already shown: still not set
			await goto(h, '/__harness?sb450=kid');
			await expect.poll(() => here(h)).toBe('/__harness?sb450=kid');
			await frames(h);
			await expectCurrent(h, 'two', 'Two');
			await h.set('active', 'one');
			await expectCurrent(h, 'one', 'One');
			await button(h, 'Button').click();
			await expectCurrent(h, 'btn', 'Button');
			// with followRoute (the default) a value the app sets holds until the next navigation, where the URL wins
			await h.mount('SidebarRoute');
			await expectCurrent(h, 'kid', 'Kid');
			await h.set('active', 'two');
			await frames(h);
			await expectCurrent(h, 'two', 'Two');
			await goto(h, '/__harness?sb450=one');
			await expectCurrent(h, 'one', 'One');
		});

		test('an app under a base path: its home link is nobody\'s parent', async ({ h }) => {
			// the links all sit under /docs/ (standing in for an app served under /app/), reached by shallow entries
			await h.mount('SidebarRoute', { variant: 'app' });
			await goto(h, path('docs'), { shallow: true });
			await expectCurrent(h, 'home', 'Home');
			await goto(h, path('docs', 'theming'), { shallow: true });
			await expectCurrent(h, 'theming', 'Theming');
			// a page under home that no link names: home is not made current
			await goto(h, path('docs', 'button'), { shallow: true });
			await expect.poll(() => here(h)).toBe(path('docs', 'button').replace(/\/$/, ''));
			await frames(h);
			await expectCurrent(h, 'theming', 'Theming');
			await h.mount('SidebarRoute', { variant: 'app' });
			await frames(h);
			await expectCurrent(h, undefined);
		});

		test('hrefs resolve against the document base URL; percent-escapes compare in any case', async ({ h }) => {
			await h.page.evaluate((b) => { const e = document.createElement('base'); e.href = b; e.id = 'base-450'; document.head.prepend(e); }, path('docs'));
			try {
				await h.mount('SidebarRoute', { variant: 'relative' });
				await goto(h, path('docs', 'theming'), { shallow: true });
				await expectCurrent(h, 'theming', 'Theming');
				await goto(h, path('docs', 'caf%C3%A9'), { shallow: true });
				await expectCurrent(h, 'cafe', 'Café');
			} finally {
				await h.page.evaluate(() => document.getElementById('base-450')?.remove());
			}
		});
	});
