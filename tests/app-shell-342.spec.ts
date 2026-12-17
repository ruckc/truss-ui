import { test, expect, formatAxe } from './fixtures';

// #342: AppShell, the signed-in app frame on Shell + Navbar: brand, account menu, sign in / out, install and actions.

const menuNames = async (h: { page: import('@playwright/test').Page }) =>
	h.page.locator('[role="menu"]').first().evaluate((m) =>
		[...m.querySelectorAll(':scope > li')].map((li) => {
			if (li.getAttribute('role') === 'separator' || li.querySelector('[role="separator"]')) return '---';
			const item = li.querySelector('[role^="menuitem"]');
			return item ? `item:${item.querySelector('.lbl, .label')?.textContent?.trim() ?? item.textContent!.trim()}` : `other:${li.textContent!.trim()}`;
		})
	);

test.describe('AppShell signed in', () => {
	test('brand home link with mark and name, the avatar trigger is named and carries the test id', async ({ h }) => {
		await h.mount('AppShell');
		const brand = h.stage.locator('header a.brand');
		await expect(brand).toHaveAttribute('href', '/');
		await expect(brand.getByTestId('mark')).toBeVisible();
		await expect(brand).toContainText('Ruck Tasks');
		const trigger = h.stage.getByTestId('account-menu');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe'); // the visible initials are part of the name (#395)
		await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
		await expect(trigger.locator('.tr-avatar')).toBeVisible();
		await expect(h.stage.getByTestId('sign-in')).toHaveCount(0);
		// the page is in Shell's main, which scrolls; the frame fills its box
		await expect(h.stage.locator('main#tr-main').getByTestId('content')).toBeVisible();
		// the hidden sign-out form
		await expect(h.stage.locator('form[method="POST"][action="/auth/logout"]')).toHaveCount(1);
	});

	test('the menu: header (not actionable), divider, accountItems, Install only when canInstall, divider, Sign out', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { install: false } });
		await h.stage.getByTestId('account-menu').click();
		const menu = h.page.getByRole('menu', { name: 'Account menu' });
		await expect(menu).toBeVisible();
		const items = menu.getByRole('menuitem');
		await expect(items).toHaveText(['Settings', 'Connected apps', 'Sign out']);
		// the header is a row of the menu, not an item, and focus starts on the first real item
		await expect(menu.locator(':scope > li').first()).toContainText('Jane Doe');
		await expect(menu.locator(':scope > li').first()).toContainText('jane@example.com');
		await expect(menu.getByRole('menuitem', { name: /Jane Doe/ })).toHaveCount(0);
		await expect(items.first()).toBeFocused();
		await expect(menu.getByRole('separator')).toHaveCount(2);
		const order = await menuNames(h);
		expect(order[0]).toMatch(/^other:.*Jane Doe/);
		expect(order.slice(1)).toEqual(['---', 'item:Settings', 'item:Connected apps', '---', 'item:Sign out']);
		// Escape returns focus to the trigger (MenuButton's focus management)
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByTestId('account-menu')).toBeFocused();
	});

	test('Install app appears while canInstall and runs install()', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { install: true } });
		await h.stage.getByTestId('account-menu').click();
		const menu = h.page.getByRole('menu', { name: 'Account menu' });
		await expect(menu.getByRole('menuitem')).toHaveText(['Settings', 'Connected apps', 'Install app', 'Sign out']);
		await menu.getByRole('menuitem', { name: 'Install app' }).click();
		expect(await h.events('install')).toHaveLength(1);
		await h.stage.getByTestId('account-menu').click();
		await expect(h.page.getByRole('menu', { name: 'Account menu' }).getByRole('menuitem')).toHaveText(['Settings', 'Connected apps', 'Sign out']);
	});

	test('without accountItems: header, one divider, Sign out (no empty group)', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { items: false } });
		await h.stage.getByTestId('account-menu').click();
		expect((await menuNames(h)).slice(1)).toEqual(['---', 'item:Sign out']);
	});

	test('without signOutAction and onsignout there is no Sign out and no form', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signOutAction: null, items: true } });
		await expect(h.stage.locator('form')).toHaveCount(0);
		await h.stage.getByTestId('account-menu').click();
		await expect(h.page.getByRole('menu', { name: 'Account menu' }).getByRole('menuitem')).toHaveText(['Settings', 'Connected apps']);
	});

	test('Sign out POSTs to signOutAction after onsignout resolves', async ({ h }) => {
		const posts: { method: string; at: number }[] = [];
		await h.page.route('**/auth/logout', async (route) => {
			posts.push({ method: route.request().method(), at: Date.now() });
			await route.fulfill({ status: 204 }); // no content: the harness page stays
		});
		await h.mount('AppShell', {}, { props: { onsignout: 'async' } });
		await h.stage.getByTestId('account-menu').click();
		await h.page.getByRole('menuitem', { name: 'Sign out' }).click();
		await expect.poll(async () => (await h.events('signout-start')).length).toBe(1);
		expect(posts).toHaveLength(0); // still waiting for onsignout
		await expect.poll(() => posts.length).toBe(1);
		expect(posts[0].method).toBe('POST');
		expect(await h.events('signout-done')).toHaveLength(1);
		await h.page.unroute('**/auth/logout');
	});

	test('a synchronous onsignout, and one without a form action (only the callback runs)', async ({ h }) => {
		const posts: string[] = [];
		await h.page.route('**/auth/logout', async (route) => { posts.push(route.request().method()); await route.fulfill({ status: 204 }); });
		await h.mount('AppShell', {}, { props: { onsignout: 'sync' } });
		await h.stage.getByTestId('account-menu').click();
		await h.page.getByRole('menuitem', { name: 'Sign out' }).click();
		await expect.poll(() => posts).toEqual(['POST']);
		await h.mount('AppShell', {}, { props: { onsignout: 'sync', signOutAction: null } });
		await h.stage.getByTestId('account-menu').click();
		await h.page.getByRole('menuitem', { name: 'Sign out' }).click();
		await expect.poll(async () => (await h.events('signout-done')).length).toBe(1);
		await h.settle(100);
		expect(posts).toEqual(['POST']);
		await h.page.unroute('**/auth/logout');
	});

	test('a failing onsignout is logged and signing out goes on', async ({ h }) => {
		const posts: string[] = [];
		await h.page.route('**/auth/logout', async (route) => { posts.push(route.request().method()); await route.fulfill({ status: 204 }); });
		await h.mount('AppShell', {}, { props: { onsignout: 'throw' } });
		await h.stage.getByTestId('account-menu').click();
		await h.page.getByRole('menuitem', { name: 'Sign out' }).click();
		await expect.poll(() => posts).toEqual(['POST']);
		expect(h.errors.join('\n')).toContain('onsignout failed');
		h.errors.length = 0;
		await h.page.unroute('**/auth/logout');
	});

	test('the account button is named with the initials only while it shows them, and labels.account controls the wording (#395)', async ({ h }) => {
		const trigger = h.stage.getByTestId('account-menu');
		await h.mount('AppShell', {}, { props: { avatar: true } }); // a picture: nothing visible to repeat
		await expect(trigger.locator('img')).toHaveCount(1);
		await expect(trigger).toHaveAccessibleName('Account: Jane Doe');
		await trigger.locator('img').dispatchEvent('error'); // it fails to load: the initials show
		await expect(trigger).toHaveText('JD');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe');
		await h.mount('AppShell', {}, { props: { accountText: 'initials-first' } });
		await expect(trigger).toHaveAccessibleName('JD, account menu for Jane Doe');
		await h.mount('AppShell', {}, { props: { accountText: 'name-only' } }); // a translation that ignores them is completed
		await expect(trigger).toHaveAccessibleName('JD, Compte : Jane Doe');
	});

	test('a picture that failed for one user does not hide the next user\'s picture (#395)', async ({ h }) => {
		const ok = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
		const trigger = h.stage.getByTestId('account-menu');
		await h.mount('AppShell', {}, { props: { avatarUrl: 'data:image/png;base64,AAAA' }, bind: ['avatarUrl'] });
		await expect(trigger).toHaveText('JD');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe');
		await h.set('avatarUrl', ok);
		await expect(trigger.locator('img')).toHaveAttribute('src', ok);
		await expect(trigger).toHaveAccessibleName('Account: Jane Doe');
		await h.mount('Avatar', { name: 'Jane Doe' }, { props: { src: 'data:image/png;base64,AAAA' }, bind: ['src'] });
		await expect(h.stage.locator('.ini')).toHaveCount(1);
		await h.set('src', ok);
		await expect(h.stage.locator('img')).toHaveCount(1);
	});

	test('a server-rendered picture that failed before hydration: the name contains the initials shown (#395, #373)', async ({ browser }) => {
		const page = await browser.newPage();
		// the client code is held back until the picture has failed, so no error event reaches the hydrated page
		await page.route('**/kit/src/runtime/client/entry.js', async (r) => { await new Promise((ok) => setTimeout(ok, 1000)); await r.continue(); });
		await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__ssr-account/`);
		expect(await page.evaluate(() => [...document.images].every((i) => i.complete) && !document.documentElement.dataset.hydrated)).toBe(true);
		await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
		const trigger = page.getByTestId('account-menu');
		await expect(trigger).toHaveText('JD');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe');
		await page.close();
	});

	test('an avatar image, a name snippet, no mark', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { avatar: true, name: 'snippet', mark: false } });
		await expect(h.stage.getByTestId('name-snippet')).toHaveText('Ruck Maps');
		await expect(h.stage.getByTestId('mark')).toHaveCount(0);
		await expect(h.stage.getByTestId('account-menu').locator('img')).toHaveCount(1);
		await h.mount('AppShell', {}, { props: { name: 'none' } });
		await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Ruck Tasks');
		await h.mount('AppShell', {}, { props: { name: 'none', mark: false } });
		await expect(h.stage.locator('header .brand')).toHaveCount(0);
	});
});

test.describe('AppShell signed out', () => {
	test('the sign-in link carries ?redirect= with the current path and search, once mounted', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signedIn: false } });
		const link = h.stage.getByTestId('sign-in');
		await expect(link).toHaveAccessibleName('Sign in');
		await expect(link).toHaveAttribute('data-sveltekit-reload');
		const here = await h.page.evaluate(() => location.pathname + location.search);
		await expect(link).toHaveAttribute('href', `/auth/google?redirect=${encodeURIComponent(here)}`);
		await expect(h.stage.getByTestId('account-menu')).toHaveCount(0);
	});

	test('the redirect follows history changes and is re-read as the link is followed', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signedIn: false, signInHref: '/auth/google?prompt=select' } });
		const link = h.stage.getByTestId('sign-in');
		const base = await h.page.evaluate(() => location.pathname);
		// a router that pushes state without a popstate: the href is refreshed on click
		await h.page.evaluate(() => History.prototype.replaceState.call(history, history.state, '', location.pathname + '?tab=b'));
		let followed = '';
		await h.page.route('**/auth/google**', async (route) => { followed = route.request().url(); await route.fulfill({ status: 204 }); });
		await link.click();
		await expect.poll(() => followed).toContain(`/auth/google?prompt=select&redirect=${encodeURIComponent(base + '?tab=b')}`);
		// a popstate re-reads it too
		await h.page.evaluate(() => { History.prototype.replaceState.call(history, history.state, '', location.pathname + '?tab=c'); dispatchEvent(new PopStateEvent('popstate')); });
		await expect(link).toHaveAttribute('href', `/auth/google?prompt=select&redirect=${encodeURIComponent(base + '?tab=c')}`);
		await h.page.evaluate(() => History.prototype.replaceState.call(history, history.state, '', location.pathname));
		await h.page.unroute('**/auth/google**');
	});

	test('with currentPath the href is that path, unchanged after mount and on click', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signedIn: false, currentPath: '/maps/42?layer=a' } });
		const link = h.stage.getByTestId('sign-in');
		const want = `/auth/google?redirect=${encodeURIComponent('/maps/42?layer=a')}`;
		await expect(link).toHaveAttribute('href', want);
		await h.settle(100);
		await h.page.evaluate(() => dispatchEvent(new PopStateEvent('popstate')));
		await expect(link).toHaveAttribute('href', want);
		let followed = '';
		await h.page.route('**/auth/google**', async (route) => { followed = route.request().url(); await route.fulfill({ status: 204 }); });
		await link.click();
		await expect.poll(() => followed).toContain(want);
		await h.page.unroute('**/auth/google**');
	});

	test('the signedOut snippet replaces the sign-in link; no signInHref means nothing', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signedIn: false, signedOut: true } });
		await expect(h.stage.getByTestId('custom-sign-in')).toHaveText('Join us');
		await expect(h.stage.getByTestId('sign-in')).toHaveCount(0);
		await h.mount('AppShell', {}, { props: { signedIn: false, signInHref: null, actions: false } });
		await expect(h.stage.locator('header .e').getByRole('link')).toHaveCount(0);
	});

	test('a signed-out visitor gets an Install button while canInstall', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { signedIn: false, install: true } });
		const btn = h.stage.getByTestId('install-app');
		await expect(btn).toHaveAccessibleName('Install app');
		await btn.click();
		expect(await h.events('install')).toHaveLength(1);
		await expect(btn).toHaveCount(0);
	});
});

test.describe('AppShell actions, hosts and labels', () => {
	test('actions render before the avatar; narrow is true below 640 px', async ({ h }) => {
		await h.mount('AppShell');
		const cta = h.stage.getByTestId('connect-link');
		await expect(cta).toHaveAttribute('data-narrow', 'false');
		const order = await h.stage.locator('header .e').evaluate((e) => {
			const a = e.querySelector('[data-testid="connect-link"]')!, b = e.querySelector('[data-testid="account-menu"]')!;
			return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 'before' : 'after';
		});
		expect(order).toBe('before');
		await h.page.setViewportSize({ width: 600, height: 900 });
		try {
			await expect(cta).toHaveAttribute('data-narrow', 'true');
			await expect(cta).toHaveAccessibleName('Connect an agent'); // label collapsed to the icon, name kept
		} finally {
			await h.page.setViewportSize({ width: 1100, height: 900 });
		}
		await expect(cta).toHaveAttribute('data-narrow', 'false');
	});

	test('Toaster and DialogHost are rendered once, and not at all with hosts=false', async ({ h }) => {
		await h.mount('AppShell');
		await h.stage.getByTestId('toast').click();
		await expect(h.page.locator('.toast').filter({ hasText: 'Saved' })).toHaveCount(1); // the visible toasts: the live region repeats the text for screen readers
		await expect(h.stage.locator('[data-toast-live="polite"]')).toHaveCount(1);
		await h.mount('AppShell', {}, { props: { hosts: false } });
		await expect(h.stage.locator('[data-toast-live="polite"]')).toHaveCount(0);
	});

	test('Shell state comes back out through the bindings (prefs, sidebar, aside)', async ({ h }) => {
		await h.page.evaluate(() => localStorage.setItem('truss:prefs', JSON.stringify({ theme: 'dark', density: 'compact' })));
		try {
			await h.mount('AppShell', {}, { props: { parts: true, persistPrefs: true } });
			const bound = h.stage.getByTestId('bound');
			await expect(bound).toHaveText('dark|compact|false|false|true');
			await expect(h.page.locator('html')).toHaveAttribute('data-theme', 'dark');
			await h.stage.getByTestId('toggle-sidebar').click();
			await expect(bound).toHaveText('dark|compact|true|false|true');
			await h.page.setViewportSize({ width: 600, height: 900 });
			await expect(bound).toHaveText('dark|compact|true|false|false'); // Shell's drawer mode closed the aside below its breakpoint
		} finally {
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await h.page.evaluate(() => { localStorage.removeItem('truss:prefs'); delete document.documentElement.dataset.density; });
		}
	});

	test('passes Shell slots through (footer)', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { footer: true } });
		await expect(h.stage.locator('footer').getByTestId('footer')).toBeVisible();
	});

	test('labels in French', async ({ h }) => {
		await h.mount('AppShell', { labels: true }, { props: { install: true } });
		await expect(h.stage.getByRole('button', { name: 'Compte : Jane Doe' })).toBeVisible();
		await h.stage.getByTestId('account-menu').click();
		const menu = h.page.getByRole('menu', { name: 'Menu du compte' });
		await expect(menu.getByRole('menuitem', { name: 'Installer l’application' })).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: 'Se déconnecter' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.mount('AppShell', { labels: true }, { props: { signedIn: false, install: true } });
		await expect(h.stage.getByTestId('sign-in')).toHaveAccessibleName('Se connecter');
		await expect(h.stage.getByTestId('install-app')).toHaveAccessibleName('Installer l’application');
	});

	for (const [label, props] of [
		['signed in, initials', {}],
		['signed in, install', { install: true, avatar: true }],
		['signed out', { signedIn: false, install: true }]
	] as const) {
		test(`axe clean: ${label}, menu closed and open`, async ({ h }) => {
			await h.mount('AppShell', {}, { props: { ...props } });
			// the initials avatar: see the AppShell entry in tests/axe-known.ts
			const allow = 'avatar' in props || (props as { signedIn?: boolean }).signedIn === false ? [] : ['label-content-name-mismatch'];
			let v = await h.axe({ allow });
			expect(v, formatAxe(v)).toEqual([]);
			if ((props as { signedIn?: boolean }).signedIn === false) return;
			await h.stage.getByTestId('account-menu').click();
			await expect(h.page.getByRole('menu')).toBeVisible();
			v = await h.axe({ allow });
			expect(v, formatAxe(v)).toEqual([]);
		});
	}
});
