import type { Browser, Page } from '@playwright/test';
import { test, expect, COVERAGE, coverageReport, v8Coverage } from './fixtures';

// #251: with `style-src 'self' 'nonce-…'` (no 'unsafe-inline') truss must raise no security-policy violation and still lay out correctly.
// /__csp is served by src/hooks.server.ts with that policy; it uses its own contexts, never the shared harness page.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

type Violation = { directive: string; file: string; line: number; sample: string };

async function open(browser: Browser, width: number, javaScriptEnabled = true) {
	const ctx = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled });
	const page = await ctx.newPage();
	const consoleCsp: string[] = [];
	page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) consoleCsp.push(m.text()); });
	await page.addInitScript(() => {
		(window as unknown as { __v: Violation[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, line: e.lineNumber, sample: e.sample }));
	});
	// the whole server document parsed (not only its first elements: the parser yields part-way on a busy machine), without waiting for
	// the images and the client code; the tests wait for hydration themselves
	const res = await page.goto(`${base}/__csp/`, { waitUntil: 'domcontentloaded' });
	const csp = (await res!.allHeaders())['content-security-policy'];
	await page.locator('[data-testid=cpt]').waitFor();
	return { ctx, page, csp, consoleCsp };
}

const violations = (page: Page) => page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);

/** Pauses the page's first request matching `urlPattern` (CDP wildcards); the returned function lets it go, once it was made. Chromium only. */
async function holdRequest(page: Page, urlPattern: string): Promise<() => Promise<void>> {
	const cdp = await page.context().newCDPSession(page);
	const paused = new Promise<string>((ok) => cdp.once('Fetch.requestPaused', (e) => ok(e.requestId)));
	await cdp.send('Fetch.enable', { patterns: [{ urlPattern, requestStage: 'Request' }] });
	return async () => {
		// a pattern that no longer matches (a query string, a production build path) fails here with a reason, not as the test's timeout
		let timer: ReturnType<typeof setTimeout> | undefined;
		const missed = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`holdRequest: no request matched ${urlPattern}`)), 15_000); });
		try {
			await cdp.send('Fetch.continueRequest', { requestId: await Promise.race([paused, missed]) });
			await cdp.send('Fetch.disable');
		} finally {
			clearTimeout(timer);
			await cdp.detach().catch(() => {});
		}
	};
}

/**
 * SvelteKit's own `#svelte-announcer` (live region) is created with a `style` attribute through `innerHTML` after hydration: one `style-src-attr`
 * report with no source file, outside truss. Everything else must be clean.
 */
const ownByKit = (v: Violation) => v.directive === 'style-src-attr' && (v.file === '' || /node_modules\/\.vite\/deps\//.test(v.file));

async function layout(page: Page, narrow: boolean) {
	const g = (sel: string) => page.locator(sel).first();
	// Shell: the aside width variable arrives through the CSSOM (or the nonced first-paint rule)
	expect(await g('.shell').evaluate((e) => getComputedStyle(e).getPropertyValue('--aside-w').trim())).toBe('320px');
	// Textarea: resize comes from the stylesheet
	expect(await g('textarea').evaluate((e) => getComputedStyle(e).resize)).toBe('vertical');
	// SplitPane: the first pane is a half of the width (wide) and hidden at a phone width
	if (narrow) {
		await expect(page.getByText('First pane')).toBeHidden();
		await expect(page.getByText('Second pane')).toBeVisible();
		const cpt = (await g('[data-testid=cpt]').boundingBox())!;
		const ctl = await g('[data-testid=cpt]').evaluate((e) => parseFloat(getComputedStyle(e).height));
		expect(cpt.width).toBeLessThanOrEqual(ctl + 0.5);
		expect(await g('[data-testid=btn]').evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('0px');
		expect(await g('[role=tab]').evaluate((e) => e.querySelector('.lbl')!.getBoundingClientRect().width)).toBe(1);
	} else {
		const split = await page.locator('.sp .split').evaluate((e) => {
			const [a, b] = [...e.querySelectorAll(':scope > .pane')].map((p) => p.getBoundingClientRect().width);
			return { a, b, w: e.getBoundingClientRect().width };
		});
		expect(split.a / split.w).toBeGreaterThan(0.4);
		expect(split.a / split.w).toBeLessThan(0.6);
		await expect(page.getByText('First pane')).toBeVisible();
	}
	expect(await g('.sp .split').evaluate((e) => getComputedStyle(e).getPropertyValue('--size').trim())).toMatch(/^\d/);
	// Tabs maxTabWidth
	expect(await g('[role=tablist]').evaluate((e) => getComputedStyle(e.parentElement!).getPropertyValue('--tr-tab-max-width').trim() || getComputedStyle(e).getPropertyValue('--tr-tab-max-width').trim())).toBe('160px');
	// DataTable: column widths and the type colours
	const heads = await page.locator('[data-testid=dt] th').evaluateAll((t) => t.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().width)));
	expect(heads).toEqual([180, 100]);
	// Grid minimum, Stack gap, Cluster gap, Tag colour, Timeline column, GridLayout tiles, Table alignment, ProgressBar
	expect(await g('[data-testid=grid]').evaluate((e) => getComputedStyle(e).getPropertyValue('--_min').trim())).toBe('8rem');
	expect(await g('[data-testid=stack]').evaluate((e) => parseFloat(getComputedStyle(e).rowGap))).toBeGreaterThan(8);
	expect(await g('.tag[data-color]').evaluate((e) => getComputedStyle(e).getPropertyValue('--chip-c').trim())).toBe('#e11d48');
	expect(await g('.tl').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ')[0])).toBe('120px');
	const tiles = await page.locator('.gl .tile').evaluateAll((t) => t.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
	expect(tiles[1].x).toBeGreaterThan(tiles[0].x + 10);
	expect(tiles[1].h).toBeGreaterThan(tiles[0].h);
	expect(await g('.wrap td:first-child').evaluate((e) => getComputedStyle(e).textAlign)).toBe('end');
	expect(await g('.pb .fill').evaluate((e) => Math.round(e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width * 100))).toBe(60);
	expect(await g('.prose').evaluate((e) => getComputedStyle(e).maxWidth)).not.toBe('none');
	// Dashboard (grid width / tiles), ChatThread, ChatMessage, ToolCall render and lay out
	await expect(page.locator('.db .db, .db [role=group]').first()).toBeVisible();
	await expect(page.getByTestId('thread')).toBeVisible();
	await expect(page.getByText('Hi,')).toBeVisible();
	await expect(page.getByText('3 results')).toBeVisible();
	// Graph (truss-graph, fit=width): the node boxes and the box height come from the CSSOM / first-paint rule
	const node = await page.locator('.trg .node').first().evaluate((e) => ({ w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }));
	expect(node.w).toBeGreaterThan(50);
	expect(node.h).toBeGreaterThan(20);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const [name, width] of [['phone 390px', 390], ['desktop 1100px', 1100]] as const) {
	test.describe(`strict CSP (style-src 'self' 'nonce-…'), ${name}`, () => {
		test('the policy has no unsafe-inline; every <style> carries the nonce; nothing is reported', async ({ browser }) => {
			const { ctx, page, csp, consoleCsp } = await open(browser, width);
			expect(csp).toMatch(/style-src 'self' 'nonce-[0-9a-f]{32}'/);
			expect(csp).not.toContain('unsafe-inline');
			await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
			await page.waitForTimeout(300);
			const styles = await page.evaluate(() => [...document.querySelectorAll('style')].map((s) => ({ nonce: !!s.nonce, head: (s.textContent ?? '').slice(0, 60) })));
			expect(styles.filter((s) => !s.nonce)).toEqual([]);
			expect(styles.length).toBeGreaterThan(3); // the generated collapse / first-paint rules are there
			expect((await violations(page)).filter((v) => !ownByKit(v))).toEqual([]);
			expect(consoleCsp.length).toBe((await violations(page)).filter(ownByKit).length);
			await ctx.close();
		});

		test('lays out correctly after hydration', async ({ browser }) => {
			const { ctx, page } = await open(browser, width);
			await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
			await layout(page, width < 640);
			await ctx.close();
		});

		test('overlays and interaction raise no violation either', async ({ browser }) => {
			const { ctx, page } = await open(browser, width);
			await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
			await page.getByRole('button', { name: 'Dialog', exact: true }).click();
			const dlg = page.getByRole('dialog', { name: 'Hi' });
			await expect(dlg).toBeVisible();
			expect(await dlg.evaluate((e) => getComputedStyle(e).getPropertyValue('--w').trim())).toBe('30rem');
			await page.keyboard.press('Escape');
			await page.getByRole('button', { name: 'Drawer', exact: true }).click();
			await expect(page.getByRole('dialog', { name: 'Side' })).toBeVisible();
			await page.keyboard.press('Escape');
			await page.locator('[data-testid=dt] tbody tr').first().click({ button: 'right' });
			await page.keyboard.press('Escape');
			await page.getByRole('slider').first().focus();
			await page.keyboard.press('ArrowRight');
			expect((await violations(page)).filter((v) => !ownByKit(v))).toEqual([]);
			await ctx.close();
		});
	});
}

test('server-rendered markup carries no style attribute (the first paint works before and without JavaScript)', async ({ browser }) => {
	const { ctx, page } = await open(browser, 390, false);
	const html = await page.content();
	expect(html.match(/<[a-z][^>]*\sstyle="/g) ?? []).toEqual([]);
	// the nonced first-paint rules already lay it out: collapse at 390px and the split pane's second pane only
	await expect(page.getByText('First pane')).toBeHidden();
	await expect(page.getByText('Second pane')).toBeVisible();
	const ctl = await page.locator('[data-testid=cpt]').evaluate((e) => parseFloat(getComputedStyle(e).height));
	expect((await page.locator('[data-testid=cpt]').boundingBox())!.width).toBeLessThanOrEqual(ctl + 0.5);
	expect(await page.locator('.shell').evaluate((e) => getComputedStyle(e).getPropertyValue('--aside-w').trim())).toBe('320px');
	expect(await page.locator('[data-testid=dt] th').first().evaluate((e) => Math.round(e.getBoundingClientRect().width))).toBe(180);
	await ctx.close();
});

test("GeneratedStyle (#394): an app's own nested rule and range query apply before JavaScript, after hydration and when they change", async ({ browser }) => {
	const look = (page: Page) => page.getByTestId('app-banner').evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.querySelector('b')!).color, getComputedStyle(e).width]);
	const js = await open(browser, 1100, false);
	expect(await look(js.page)).toEqual(['rgb(1, 2, 3)', 'rgb(4, 5, 6)', '123px']);
	await js.ctx.close();
	const { ctx, page } = await open(browser, 1100);
	const warnings: string[] = [];
	page.on('console', (m) => { if (/hydration/i.test(m.text())) warnings.push(m.text()); });
	await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	expect(await look(page)).toEqual(['rgb(1, 2, 3)', 'rgb(4, 5, 6)', '123px']);
	await page.getByRole('button', { name: 'Late', exact: true }).click();
	await expect.poll(() => look(page)).toEqual(['rgb(9, 8, 7)', 'rgb(4, 5, 6)', '123px']);
	expect(await page.evaluate(() => [...document.querySelectorAll('style')].filter((s) => s.textContent!.includes('.app-banner')).length)).toBe(1);
	expect((await violations(page)).filter((v) => !ownByKit(v))).toEqual([]);
	expect(warnings).toEqual([]);
	await ctx.close();
});

test('with no context nonce the client reads <meta property="csp-nonce"> for <style> elements it creates later', async ({ browser }) => {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
	const page = await ctx.newPage();
	await page.addInitScript(() => {
		(window as unknown as { __v: Violation[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, line: e.lineNumber, sample: e.sample }));
	});
	await page.goto(`${base}/__csp/?meta`);
	await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	const before = (await violations(page)).filter((v) => v.directive === 'style-src-elem').length;
	await page.getByRole('button', { name: 'Late', exact: true }).click();
	const late = page.getByTestId('late');
	await late.waitFor();
	expect(await late.evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('0px'); // the collapse rule applied: its <style> was nonced from the meta tag
	expect((await violations(page)).filter((v) => v.directive === 'style-src-elem').length).toBe(before);
	await ctx.close();
});

test('without a nonce the generated rules are dropped by the policy but nothing but style-src-elem is reported (graceful)', async ({ browser }) => {
	// the same page, but the nonce is stripped from every <style> before the browser applies it, as a consumer who never configured one would see
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	await page.route('**/__csp/', async (route) => {
		const res = await route.fetch();
		await route.fulfill({ response: res, body: (await res.text()).replace(/<style nonce="[0-9a-f]+"/g, '<style') });
	});
	await page.addInitScript(() => {
		(window as unknown as { __v: string[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: string[] }).__v.push(e.effectiveDirective));
	});
	await page.goto(`${base}/__csp/`);
	await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	const dirs = await page.evaluate(() => (window as unknown as { __v: string[] }).__v);
	expect(dirs.filter((d) => d === 'style-src-elem').length).toBeGreaterThan(0);
	await ctx.close();
});

// #360: Shell's asideMaximized under the strict policy. The server render gets a nonced, breakpoint-gated rule (first paint);
// in the browser the layout is set through the CSSOM, so it holds even when no nonce reaches the <style>.
const maximized = async (page: Page) => {
	await expect(page.locator('.shell').first()).toHaveAttribute('data-aside-maximized', 'true');
	expect(await page.locator('main#tr-main').evaluate((m) => getComputedStyle(m).visibility)).toBe('hidden');
	const [as, main] = await Promise.all([page.locator('aside').first().boundingBox(), page.locator('main#tr-main').boundingBox()]);
	const sh = (await page.locator('.shell').first().boundingBox())!;
	expect(Math.abs(as!.x - main!.x)).toBeLessThanOrEqual(1);
	expect(Math.abs(as!.x + as!.width - (sh.x + sh.width))).toBeLessThanOrEqual(1);
};

test('asideMaximized (#360): first paint without JavaScript, then hydrated, with no violation', async ({ browser }) => {
	for (const js of [false, true]) {
		const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, javaScriptEnabled: js });
		const page = await ctx.newPage();
		await page.addInitScript(() => {
			(window as unknown as { __v: Violation[] }).__v = [];
			document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, line: e.lineNumber, sample: e.sample }));
		});
		await page.goto(`${base}/__csp/?max`);
		if (js) await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
		await maximized(page);
		if (js) expect((await violations(page)).filter((v) => !ownByKit(v))).toEqual([]);
		await ctx.close();
	}
	// on a phone the same server markup paints the usual layout (the rule is gated on the breakpoint)
	const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, javaScriptEnabled: false });
	const page = await ctx.newPage();
	await page.goto(`${base}/__csp/?max`);
	expect(await page.locator('main#tr-main').evaluate((m) => getComputedStyle(m).visibility)).toBe('visible');
	await ctx.close();
});

// a test of its own, so its page load and hydration get their own time budget
test('asideMaximized (#360) hydrated on a phone: narrow settles without the takeover ever having applied, so nothing grabs focus on load', async ({ browser }) => {
	const ctx2 = await browser.newContext({ viewport: { width: 390, height: 900 } });
	const page2 = await ctx2.newPage();
	await page2.goto(`${base}/__csp/?max`);
	await page2.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	await expect(page2.locator('.shell').first()).toHaveAttribute('data-narrow', 'true');
	await expect(page2.locator('.shell').first()).toHaveAttribute('data-aside-maximized', 'false');
	expect(await page2.locator('main#tr-main').evaluate((m) => getComputedStyle(m).visibility)).toBe('visible');
	expect(await page2.evaluate(() => document.activeElement === document.body)).toBe(true);
	await ctx2.close();
});

test('asideMaximized (#360) without a nonce: the server rule is dropped, but once hydrated the CSSOM layout applies', async ({ browser }) => {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	await page.route((u) => u.pathname === '/__csp/', async (route) => {
		const res = await route.fetch();
		await route.fulfill({ response: res, body: (await res.text()).replace(/<style nonce="[0-9a-f]+"/g, '<style') });
	});
	await page.goto(`${base}/__csp/?max`);
	await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	await maximized(page);
	await ctx.close();
});

// #373: ImageCropper, Image and Avatar watch their <img> from the client. The server markup has no inline event handler (a strict `script-src-attr`
// blocks one), and a picture that loaded or failed before hydration is still noticed: once with the client code held back until the images settled.
test('images: no inline onload / onerror in the server markup (#373)', async ({ browser }) => {
	const plain = await open(browser, 1100, false);
	const html = await plain.page.content();
	expect(html.match(/<img\b[^>]*>/g)!.length).toBeGreaterThanOrEqual(8);
	expect(html.match(/<[a-z][^>]*\son[a-z]+=/g) ?? []).toEqual([]);
	await plain.ctx.close();
});

/**
 * A page of its own (not the harness), so with COVERAGE=1 it records its own library coverage: the hydration paths are only taken here. That is
 * written at teardown, outside the test's time budget, as the harness's worker fixture does: reading back and writing a whole page's ~550 library
 * modules takes tens of seconds on a busy runner, which on top of a fresh page's hydration timed the test out after every check had passed (#444).
 */
const ownPage = test.extend<{ ownPage: Page }>({
	ownPage: [async ({ browser }, use) => {
		const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
		const page = await ctx.newPage();
		const cover = COVERAGE ? await v8Coverage(page) : undefined;
		try {
			await use(page);
			if (cover) {
				const mcr = coverageReport(`csp373-${process.env.COVERAGE_SHARD ?? 'local'}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
				await mcr.add(await cover());
				await mcr.generate();
			}
		} finally {
			await ctx.close();
		}
	}, { timeout: 120_000 }]
});

// one test per case, so each page load and hydration gets its own time budget
for (const late of [false, true]) {
	ownPage(`images: loaded and failed pictures are noticed ${late ? 'when they settled before hydration' : 'as they settle'} (#373)`, async ({ ownPage: page }) => {
		await page.addInitScript(() => {
			(window as unknown as { __v: Violation[] }).__v = [];
			document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, line: e.lineNumber, sample: e.sample }));
		});
		// late: SvelteKit's client entry is held until the page has loaded (so every image settled) and that was checked, then let go. Only that
		// one request is paused (Fetch with a URL pattern): page.route would intercept all ~700 dev modules of the page and slow its hydration.
		const hold = late ? await holdRequest(page, '*/kit/src/runtime/client/entry.js') : undefined;
		await page.goto(`${base}/__csp/`);
		if (hold) {
			expect(await page.evaluate(() => [...document.images].every((i) => i.complete) && !document.documentElement.dataset.hydrated)).toBe(true);
			await hold();
		}
		await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
		// the cropper sized its box from the loaded picture; the missing one says so
		await expect(page.getByTestId('crop').locator('.stage')).toHaveAttribute('data-ready', 'true');
		await expect(page.getByTestId('crop').getByRole('alert')).toHaveCount(0);
		await expect(page.getByTestId('crop-missing').getByRole('alert')).toBeVisible();
		// Image: the states, and the consumer's onload exactly once (heard again after hydration when it came before, see Image.svelte)
		await expect(page.locator('.im', { has: page.getByTestId('pic') })).toHaveAttribute('data-state', 'loaded');
		await expect(page.locator('.im', { has: page.getByTestId('pic-missing') })).toHaveAttribute('data-state', 'error');
		await expect(page.getByTestId('pic-loads')).toHaveText('1');
		// Avatar: the picture, and initials for the missing one
		await expect(page.getByRole('img', { name: 'Ada Lovelace' }).locator('img')).toHaveCount(1);
		await expect(page.getByRole('img', { name: 'Grace Hopper' }).locator('img')).toHaveCount(0);
		await expect(page.getByRole('img', { name: 'Grace Hopper' })).toHaveText('GH');
		await page.waitForTimeout(200);
		await expect(page.getByTestId('pic-loads')).toHaveText('1');
		expect((await violations(page)).filter((v) => !ownByKit(v))).toEqual([]);
	});
}
