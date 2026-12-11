import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #257: Monaco (CodeEditor, DiffEditor, and the highlighting of MergeView / CodeBlock) must raise no security-policy violation under
// `style-src 'self' 'nonce-…'` with no 'unsafe-inline'. /__csp-code is served with that policy by src/hooks.server.ts.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
type Violation = { directive: string; file: string; line: number; sample: string };

async function open(browser: Browser, query = '') {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	await page.addInitScript(() => {
		(window as unknown as { __v: Violation[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, line: e.lineNumber, sample: e.sample }));
	});
	await page.goto(`${base}/__csp-code/${query}`);
	// a fresh context loads the library and Monaco as unbundled dev modules (some 620 requests): 12-34 s on CI runners, so a fixed
	// 30 s wait failed whenever a runner was busy. The test's own timeout (90 s on CI) bounds the wait instead.
	await page.locator('.ce[data-ready=true]').waitFor({ timeout: 0 });
	await page.locator('.de[data-ready=true]').waitFor({ timeout: 0 });
	return { ctx, page };
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);
async function exercise(page: Page) {
	const ed = page.locator('.ce .monaco-editor').first();
	await ed.locator('.view-lines').click();
	await page.keyboard.press('Control+End');
	await page.keyboard.type('\nSELECT * FROM ', { delay: 20 });
	await page.keyboard.press('Control+Space'); // suggest widget
	await expect(page.locator('.ce .suggest-widget.visible')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.keyboard.press('Control+f'); // find widget
	await expect(page.locator('.ce .find-widget.visible')).toBeVisible();
	await page.keyboard.press('Escape');
	await ed.locator('.view-line').first().hover({ position: { x: 20, y: 5 } }); // hover
	await page.waitForTimeout(800);
	// the diff editor: click into it, type
	await page.locator('.de .monaco-editor .view-lines').last().click();
	await page.keyboard.type('x');
}

test.describe('Monaco under a strict style-src (#257)', () => {
	for (const q of ['', '?meta']) {
		test(`no violations and a laid-out editor (${q || 'context nonce'})`, async ({ browser }) => {
			const { ctx, page } = await open(browser, q);
			await exercise(page);
			// lines are positioned through the CSSOM (style="top:…" strings were blocked): distinct tops
			const tops = await page.locator('.ce .view-lines .view-line').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.top));
			expect(tops.length).toBeGreaterThan(1);
			expect(new Set(tops).size).toBe(tops.length);
			const v = await violations(page);
			expect(v).toEqual([]);
			// the diff editor rendered its changes
			await expect(page.locator('.de .view-lines').first()).toBeVisible();
			await ctx.close();
		});
	}
});

test('the wrappers are a no-op without a nonce and reversible with one', async ({ h }) => {
	const r = await h.page.evaluate(() => {
		const m = (window as any).__h.lib.codeMonacoCsp;
		const pick = () => [document.createElement, Element.prototype.setAttribute, Element.prototype.insertAdjacentHTML, Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!.set];
		const before = pick();
		m.installMonacoCsp(undefined);
		const same = !m.monacoCspInstalled();
		const div = document.createElement('div');
		div.setAttribute('style', 'top:3px');
		div.innerHTML = '<i style="left:2px"></i>';
		const kept = [div.getAttribute('style'), div.firstElementChild!.getAttribute('style')];
		m.installMonacoCsp('abc');
		const st = document.createElement('STYLE') as HTMLStyleElement;
		// the conversions apply inside a Monaco root only (#279)
		const root = document.createElement('div');
		root.className = 'monaco-editor';
		const el = document.createElement('p');
		root.append(el);
		el.setAttribute('style', 'top:4px');
		el.innerHTML = '<b style="width:5px"></b><b>x</b>';
		el.insertAdjacentHTML('beforeend', '<u style="width:6px"></u>');
		el.insertAdjacentHTML('afterbegin', '<s style="width:7px"></s>');
		el.insertAdjacentHTML('beforebegin', '<i style="width:1px"></i>');
		el.insertAdjacentHTML('afterend', '<i style="width:1px"></i>');
		el.insertAdjacentHTML('beforeend', '<em>plain</em>');
		// a <template> gets the converted nodes in its content; an element without a style property (XML) keeps the attribute path
		const tpl = document.createElement('template');
		tpl.innerHTML = '<b style="width:8px"></b>';
		const tplHtml = (tpl.content.firstElementChild as HTMLElement).style.width;
		const xml = document.createElementNS('urn:x', 'x:item');
		xml.setAttribute('style', 'a');
		const xmlStyle = xml.getAttribute('style');
		m.installMonacoCsp('def');
		const st2 = document.createElement('style') as HTMLStyleElement;
		const still = m.monacoCspInstalled();
		m.uninstallMonacoCsp();
		m.uninstallMonacoCsp();
		const after = pick();
		return { same, kept, tplHtml, xmlStyle, still, nonces: [st.nonce, st2.nonce], html: el.outerHTML, restored: before.every((f, i) => f === after[i]) };
	});
	expect(r.same).toBe(true);
	expect(r.kept).toEqual(['top:3px', 'left:2px']);
	expect(r.nonces).toEqual(['abc', 'def']);
	expect(r.html).toContain('width: 5px');
	expect(r.html).toContain('<em>plain</em>');
	expect(r.restored).toBe(true);
	expect(r.tplHtml).toBe('8px');
	expect(r.xmlStyle).toBe('a');
	expect(r.still).toBe(true);
});
