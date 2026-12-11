import type { Browser, Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #296: Monaco renders its view-overlay lines (selections, find and word highlights, bracket match, whitespace) into a detached scratch
// <div>. Two shapes in that markup failed the detached allowlist of the CSP shim (#257, #279), so the whole string took the native path
// and the policy blocked every style in it: `bottom:Npx` on a selection piece (`<div class="cslr …">`), and the whitespace <svg>
// (`style="bottom:0;position:absolute;width:…;height:…"`, the default `renderWhitespace: 'selection'` draws it inside a selection).
// Under `style-src 'self' 'nonce-…'` (/__csp-code, src/hooks.server.ts) each overlay must render with no violation, and `position`
// must still be blocked everywhere except that exact <svg> shape.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
type Violation = { directive: string; sample: string };

async function open(browser: Browser, query = '') {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	await page.addInitScript(() => {
		(window as unknown as { __v: Violation[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, sample: e.sample }));
	});
	await page.goto(`${base}/__csp-code/${query}`);
	// a fresh context loads the library and Monaco as unbundled dev modules (some 620 requests): 12-34 s on CI runners, so a fixed
	// 30 s wait failed whenever a runner was busy. The test's own timeout (90 s on CI) bounds the wait instead.
	await page.locator('.ce[data-ready=true]').waitFor({ timeout: 0 });
	await page.locator('.de[data-ready=true]').waitFor({ timeout: 0 });
	await page.locator('.ce .view-line').first().waitFor();
	return { ctx, page };
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);
// violation events are queued tasks; Monaco renders on an animation frame
const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 200))));

/**
 * At least `min` of the elements `loc` matches are laid out with a non-zero box, and every one that is not has that size from its own
 * applied style (Monaco writes `width:0px` for the selection piece of an empty last line); a blocked style leaves `style` empty.
 */
async function rendered(loc: Locator, min = 1) {
	await expect.poll(() => loc.count()).toBeGreaterThanOrEqual(min);
	const boxes = await loc.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, css: (e as HTMLElement).style.cssText }; }));
	expect(boxes.filter((b) => b.w > 0 && b.h > 0).length, JSON.stringify(boxes)).toBeGreaterThanOrEqual(min);
	for (const b of boxes) if (!(b.w > 0 && b.h > 0)) expect(b.css, JSON.stringify(boxes)).toMatch(/width: 0px/);
	return boxes.length;
}
const editor = (page: Page) => page.locator('.ce .monaco-editor').first();
const line = (page: Page, i: number) => editor(page).locator('.view-lines .view-line').nth(i);

test.describe('Monaco view overlays under a strict style-src (#296)', () => {
	test('a single-line and a multi-line selection render with rounded corners and the whitespace marks (default options)', async ({ browser }) => {
		const { ctx, page } = await open(browser);
		await line(page, 0).click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('Home');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Shift+End');
		await settle(page);
		const ov = editor(page).locator('.view-overlays');
		await rendered(ov.locator('.cslr.selected-text'));
		await rendered(ov.locator('.cslr.selected-text.top-left-radius'));
		// renderWhitespace: 'selection' (Monaco's default) draws the spaces inside the selection as an <svg>
		await rendered(ov.locator('svg'));
		expect(await ov.locator('svg').first().evaluate((e) => getComputedStyle(e).position)).toBe('absolute');
		// from the start of the first line to the end of the second
		await page.keyboard.press('Control+Home');
		await page.keyboard.press('Shift+ArrowDown');
		await page.keyboard.press('Shift+End');
		await settle(page);
		const tops = await ov.locator('.cslr.selected-text').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
		expect(tops).toBeGreaterThan(1);
		await rendered(ov.locator('.cslr.selected-text'), 2);
		expect(await violations(page)).toEqual([]);
		await ctx.close();
	});

	test('the overlays of the other editing features render with no violation (whitespace drawn on every line)', async ({ browser }) => {
		const { ctx, page } = await open(browser, '?overlays');
		const ov = editor(page).locator('.view-overlays');
		await settle(page);
		await rendered(ov.locator('svg'), 2);
		expect(await violations(page), 'load').toEqual([]);

		// multi-cursor: two cursors added below (Monaco's Linux binding is Shift+Alt+Down), then a selection on each line
		await line(page, 0).click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('Home');
		await page.keyboard.press('Shift+Alt+ArrowDown');
		await page.keyboard.press('Shift+Alt+ArrowDown');
		await page.keyboard.press('Shift+End');
		await settle(page);
		await rendered(editor(page).locator('.cursors-layer .cursor'), 3);
		const lines = await ov.locator('.cslr.selected-text').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
		expect(lines).toBeGreaterThanOrEqual(3);
		expect(await violations(page), 'multi-cursor').toEqual([]);
		await page.keyboard.press('Escape');

		// word highlight: the cursor on `name` marks the other occurrences
		await line(page, 1).click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('Home');
		for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
		await settle(page);
		await rendered(ov.locator('.wordHighlight, .wordHighlightStrong, .wordHighlightText'), 2);
		expect(await violations(page), 'word highlight').toEqual([]);

		// bracket match: the cursor right after `(`
		await page.keyboard.press('Home');
		for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
		await settle(page);
		await rendered(ov.locator('.bracket-match'), 2);
		expect(await violations(page), 'bracket match').toEqual([]);

		// find: every match highlighted, the current one selected and marked
		await page.keyboard.press('Control+f');
		await expect(page.locator('.ce .find-widget.visible')).toBeVisible();
		await page.keyboard.type('name', { delay: 20 });
		await page.keyboard.press('Enter');
		await settle(page);
		await rendered(ov.locator('.findMatch'), 2);
		await rendered(ov.locator('.currentFindMatch'));
		await rendered(ov.locator('.cslr.selected-text'));
		// the current match's line also gets Monaco's range highlight (`left:0;width:100%`)
		await rendered(ov.locator('.rangeHighlight'));
		expect(await violations(page), 'find').toEqual([]);
		await page.keyboard.press('Escape');
		await ctx.close();
	});

	test("the diff editor's character highlights and a selection in it render with no violation", async ({ browser }) => {
		const { ctx, page } = await open(browser);
		const de = page.locator('.de');
		await rendered(de.locator('.char-insert, .char-delete'));
		await de.locator('.monaco-editor .view-lines').last().click();
		await page.keyboard.press('Control+a');
		await settle(page);
		await rendered(de.locator('.view-overlays .cslr.selected-text'), 2);
		expect(await violations(page)).toEqual([]);
		await ctx.close();
	});

	test('with an editor mounted, position stays blocked outside the whitespace <svg> shape', async ({ browser }) => {
		const { ctx, page } = await open(browser);
		const before = (await violations(page)).length;
		// page code, not Monaco: each string is written into a detached element, which is attached afterwards; `#p` is the probe
		const cases: Record<string, string> = {
			'position:absolute on a plain div': '<div id="p" style="top:0px;position:absolute">x</div>',
			'position:fixed on a plain div': '<div id="p" style="top:0px;height:21px;position:fixed">x</div>',
			'the svg as a top-level element': '<div style="top:0px;height:21px"></div><svg id="p" style="bottom:0;position:absolute;width:10px;height:10px"></svg>',
			'the svg one level deeper': '<div style="top:0px;height:21px"><span><svg id="p" style="bottom:0;position:absolute;width:10px;height:10px"></svg></span></div>',
			'the svg in a div that is not a line': '<div style="top:0px;height:21px"></div><div><svg id="p" style="bottom:0;position:absolute;width:10px;height:10px"></svg></div>',
			'the svg holding more than paths': '<div style="top:0px;height:21px"><svg id="p" style="bottom:0;position:absolute;width:10px;height:10px"><text>x</text></svg></div>',
			'the svg moved off its line': '<div style="top:0px;height:21px"><svg id="p" style="bottom:-500px;position:absolute;width:10px;height:10px"></svg></div>',
			'the svg placed by top/left': '<div style="top:0px;height:21px"><svg id="p" style="top:-500px;left:0px;position:absolute;width:10px;height:10px"></svg></div>',
			'bottom with a colour': '<div id="p" style="top:0px;bottom:0px;color:red">x</div>',
			'position:absolute and a background on the svg shape': '<div style="top:0px;height:21px"><svg id="p" style="bottom:0;position:absolute;width:10px;height:10px;background:red"></svg></div>',
			'position:fixed on the svg shape': '<div style="top:0px;height:21px"><svg id="p" style="bottom:0;position:fixed;width:10px;height:10px"></svg></div>',
			'the svg shape taller than a line (a page-covering box)': '<div style="top:0px;height:21px"><svg id="p" style="bottom:0;position:absolute;width:2000px;height:1200px"></svg></div>'
		};
		const results = await page.evaluate(async (cases) => {
			const out: Record<string, { position: string; color: string; background: string; bottom: string }> = {};
			const plain = document.createElement('b');
			document.body.append(plain);
			const ref = getComputedStyle(plain).color;
			plain.remove();
			for (const [name, html] of Object.entries(cases)) {
				for (const how of ['innerHTML', 'insertAdjacentHTML']) {
					const d = document.createElement('div');
					if (how === 'innerHTML') d.innerHTML = html;
					else d.insertAdjacentHTML('beforeend', html);
					document.body.append(d);
					const p = d.querySelector('#p')!;
					const cs = getComputedStyle(p);
					out[`${name} (${how})`] = { position: cs.position, color: cs.color === ref ? 'plain' : cs.color, background: cs.backgroundColor, bottom: (p as HTMLElement).style.bottom };
					d.remove();
				}
			}
			await new Promise((r) => setTimeout(r, 150));
			return out;
		}, cases);
		for (const [name, r] of Object.entries(results)) expect(r, name).toEqual({ position: 'static', color: 'plain', background: 'rgba(0, 0, 0, 0)', bottom: '' });
		// at least one violation per injected string (each takes the browser's own path)
		expect((await violations(page)).length - before).toBeGreaterThanOrEqual(Object.keys(results).length);
		await ctx.close();
	});

	test('the detached allowlist: bottom as a length, position only on the whitespace <svg> of an overlay line', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const m = (window as any).__h.lib.codeMonacoCsp;
			m.installMonacoCsp('n4');
			// true: the native path kept the attribute text (`a:b`), false: the CSSOM reserialised it (`a: b;`)
			const raw = (e: Element | null) => /:[^ ]/.test(e!.getAttribute('style') ?? '');
			const detached = (html: string, sel = '[style]') => { const d = document.createElement('div'); d.innerHTML = html; return raw(d.querySelector(sel)); };
			const svg = (style = 'bottom:0;position:absolute;width:58px;height:21px', inner = '<path d="M 0 0 Z" />') => `<svg style="${style}" viewBox="0 0 58 21" xmlns="http://www.w3.org/2000/svg" fill="#c3c7d3">${inner}</svg>`;
			const lineOf = (body: string, style = 'top:21px;height:21px;line-height:21px;') => `<div style="${style}">${body}</div>`;
			const out = {
				// what Monaco writes
				selection: detached(lineOf('<div class="cslr selected-text top-left-radius" style="top:0px;bottom:0px;left:53px;width:316px;"></div>')),
				whitespace: detached(lineOf(`<div class="current-line" style="width:1030px;"></div>${svg()}`), 'svg'),
				whitespaceEmpty: detached(lineOf(svg(undefined, '')), 'svg'),
				bothLines: detached(lineOf(svg()) + lineOf(`<div class="cslr selected-text" style="top:0px;bottom:1px;left:0px;width:5px;"></div>${svg()}`, 'top:42px;height:21px;line-height:21px;'), 'svg'),
				// not Monaco's
				bottomEm: detached(lineOf('<div class="cslr" style="top:0px;bottom:1em;left:0px;width:5px;"></div>')),
				svgOwnTop: detached(lineOf(svg('top:0px;position:absolute;width:5px;height:5px')), 'svg'),
				svgBottomOff: detached(lineOf(svg('bottom:3px;position:absolute;width:5px;height:5px')), 'svg'),
				svgTopLevel: detached(`${lineOf('')}${svg()}`, 'svg'),
				svgInSpan: detached(lineOf(`<span>${svg()}</span>`), 'svg'),
				svgLineNoStyle: detached(`${lineOf('')}<div>${svg()}</div>`, 'svg'),
				svgLineNotTop: detached(`${lineOf('')}<div style="width:5px">${svg()}</div>`, 'svg'),
				svgLineNotDiv: detached(`${lineOf('')}<p style="top:0px">${svg()}</p>`, 'svg'),
				svgText: detached(lineOf(svg(undefined, '<text>x</text>')), 'svg'),
				svgNestedPath: detached(lineOf(svg(undefined, '<g><path d="M 0 0 Z" /></g>')), 'svg'),
				// an Object.prototype member is no allowlist entry (it used to throw: `Object.test` is not a function)
				protoKey: detached('<div style="top:0px;constructor:x;__proto__:y">x</div>'),
				positionOnDiv: detached('<div style="top:0px;position:absolute">x</div>'),
				positionOnLine: detached(`<div style="top:0px;position:absolute">${svg()}</div>`)
			};
			m.uninstallMonacoCsp();
			return out;
		});
		expect(r).toEqual({
			selection: false, whitespace: false, whitespaceEmpty: false, bothLines: false,
			bottomEm: true, svgOwnTop: true, svgBottomOff: true, svgTopLevel: true, svgInSpan: true, svgLineNoStyle: true, svgLineNotTop: true,
			svgLineNotDiv: true, svgText: true, svgNestedPath: true, protoKey: true, positionOnDiv: true, positionOnLine: true
		});
	});
});
