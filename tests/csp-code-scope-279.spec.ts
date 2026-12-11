import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #279: the Monaco CSP shim (#257) converts `style` only inside Monaco's own DOM. While an editor is mounted under
// `style-src 'self' 'nonce-…'`, style attributes that page code outside Monaco injects must still be blocked by the policy.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
type Violation = { directive: string; sample: string };

async function open(browser: Browser) {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	await page.addInitScript(() => {
		(window as unknown as { __v: Violation[] }).__v = [];
		document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, sample: e.sample }));
	});
	await page.goto(`${base}/__csp-code/`);
	// a fresh context loads the library and Monaco as unbundled dev modules (some 620 requests): 12-34 s on CI runners, so a fixed
	// 30 s wait failed whenever a runner was busy. The test's own timeout (90 s on CI) bounds the wait instead.
	await page.locator('.ce[data-ready=true]').waitFor({ timeout: 0 });
	await page.locator('.de[data-ready=true]').waitFor({ timeout: 0 });
	await page.locator('.ce .view-line').first().waitFor();
	return { ctx, page };
}
const count = (page: Page) => page.evaluate(() => (window as unknown as { __v: Violation[] }).__v.length);

/** Runs `body` (page code that is not Monaco) and reports the violations it caused and the computed colour of the probe element it returns. */
async function outside(page: Page, body: string) {
	const before = await count(page);
	const color = await page.evaluate(async (src) => {
		const el = (new Function('document', `return (${src})`)(document) as HTMLElement);
		const c = getComputedStyle(el).color;
		await new Promise((r) => setTimeout(r, 150)); // violation events are queued tasks
		el.remove();
		return c;
	}, body);
	return { violations: (await count(page)) - before, color };
}

test.describe('the Monaco shim leaves page code alone (#279)', () => {
	test('while an editor is mounted, injected style attributes outside Monaco are blocked', async ({ browser }) => {
		const { ctx, page } = await open(browser);
		const plain = await page.evaluate(() => { const p = document.createElement('b'); document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
		const cases: Record<string, string> = {
			'innerHTML on an attached element': `(() => { const d = document.createElement('div'); document.body.append(d); d.innerHTML = '<b style="color:red">x</b>'; return d.firstElementChild; })()`,
			'innerHTML on a detached element, attached afterwards': `(() => { const d = document.createElement('div'); d.innerHTML = '<b style="color:red">x</b>'; document.body.append(d); return d.firstElementChild; })()`,
			'innerHTML on a template (what {@html} does)': `(() => { const t = document.createElement('template'); t.innerHTML = '<b style="color:red">x</b>'; const b = t.content.firstElementChild; document.body.append(b); return b; })()`,
			'insertAdjacentHTML beforeend': `(() => { const d = document.createElement('div'); document.body.append(d); d.insertAdjacentHTML('beforeend', '<b style="color:red">x</b>'); return d.firstElementChild; })()`,
			'insertAdjacentHTML afterend': `(() => { const d = document.createElement('div'); document.body.append(d); d.insertAdjacentHTML('afterend', '<b style="color:red">x</b>'); return d.nextElementSibling; })()`,
			'setAttribute': `(() => { const b = document.createElement('b'); b.textContent = 'x'; document.body.append(b); b.setAttribute('style', 'color:red'); return b; })()`,
			// Monaco-shaped markup does not help when a declaration is not one Monaco writes
			'Monaco-looking markup with a colour': `(() => { const d = document.createElement('div'); d.innerHTML = '<div style="top:0px;height:21px;color:red">x</div>'; document.body.append(d); return d.firstElementChild; })()`,
			// the HTML parser also takes `/` as an attribute separator: a string scan would count one style attribute here, the parser makes two
			'a slash-separated style beside Monaco-looking markup': `(() => { const d = document.createElement('div'); d.innerHTML = '<div style="top:0px">a</div><b/style="color:red">x</b>'; document.body.append(d); return d.querySelector('b'); })()`,
			'a slash-separated style after the SvelteKit announcer': `(() => { const d = document.createElement('div'); d.innerHTML = '<div id="svelte-announcer" aria-live="assertive" aria-atomic="true" style="position: absolute; left: 0; top: 0; clip: rect(0 0 0 0); clip-path: inset(50%); overflow: hidden; white-space: nowrap; width: 1px; height: 1px"></div><b/style="color:red">x</b>'; document.body.append(d); return d.querySelector('b'); })()`,
			'Monaco-looking markup with position': `(() => { const d = document.createElement('div'); d.innerHTML = '<div style="top:0px;position:fixed">x</div>'; document.body.append(d); return d.firstElementChild; })()`
		};
		for (const [name, body] of Object.entries(cases)) {
			const r = await outside(page, body);
			expect(r.violations, name).toBeGreaterThan(0);
			if (!name.includes('position')) expect(r.color, name).toBe(plain);
		}
		// the position case is judged by its computed position, not its colour
		const pos = await page.evaluate(async () => {
			const d = document.createElement('div');
			d.innerHTML = '<div style="top:0px;position:fixed">x</div>';
			document.body.append(d);
			const p = getComputedStyle(d.firstElementChild!).position;
			d.remove();
			return p;
		});
		expect(pos).toBe('static');
		await ctx.close();
	});

	test('the editor, its widgets and the diff editor still convert inside Monaco', async ({ browser }) => {
		const { ctx, page } = await open(browser);
		const before = await count(page);
		const ed = page.locator('.ce .monaco-editor').first();
		await ed.locator('.view-lines').click();
		await page.keyboard.press('Control+End');
		await page.keyboard.type('\nSELECT * FROM ', { delay: 20 });
		await page.keyboard.press('Control+Space');
		await expect(page.locator('.ce .suggest-widget.visible')).toBeVisible();
		await page.keyboard.press('Escape');
		const tops = await page.locator('.ce .view-lines .view-line').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.top));
		expect(new Set(tops).size).toBe(tops.length);
		expect(await count(page)).toBe(before);
		// a style set on an element inside Monaco's DOM takes the CSSOM path, one outside it does not
		const r = await page.evaluate(() => {
			const inside = document.querySelector('.ce .monaco-editor .view-lines')!;
			const d = document.createElement('div');
			inside.append(d);
			d.setAttribute('style', 'top:3px');
			const top = d.style.top;
			d.remove();
			return top;
		});
		expect(r).toBe('3px');
		expect(await count(page)).toBe(before);
		await ctx.close();
	});

	test('a detached scratch element is converted only for Monaco-shaped markup with Monaco declarations', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const m = (window as any).__h.lib.codeMonacoCsp;
			m.installMonacoCsp('n3');
			const raw = (e: Element | null) => /:[^ ]/.test(e!.getAttribute('style') ?? '');
			const detached = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return raw(d.querySelector('[style]')); };
			const attached = (html: string) => { const d = document.createElement('div'); document.body.append(d); d.innerHTML = html; const x = raw(d.querySelector('[style]')); d.remove(); return x; };
			const announcer = '<div id="svelte-announcer" aria-live="assertive" aria-atomic="true" style="position: absolute; left: 0; top: 0; clip: rect(0 0 0 0); clip-path: inset(50%); overflow: hidden; white-space: nowrap; width: 1px; height: 1px">';
			// the CSSOM rewrites `left: 0` to `left: 0px`, the native path keeps the text
			const kitRaw = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild!.getAttribute('style')!.includes('left: 0;'); };
			let orphan = '';
			try { document.createElement('i').insertAdjacentHTML('afterend', '<b style="color:red">x</b>'); } catch (e) { orphan = (e as Error).name; }
			const out = {
				single: detached(`<div style='top:1px;height:2px;'>x</div>`),
				doubleOk: detached('<div style="top:1px;height:2px;line-height:2px;left:-3px;width:10%;text-indent: -4px;display:inline-block;box-sizing:border-box;white-space:pre;unicode-bidi:isolate;;">x</div>'),
				noColon: detached('<div style="top:1px;oops">x</div>'),
				unquoted: detached('<div style=top:1px>x</div>'),
				secondUnsafe: detached('<div style="top:1px">a</div><i style="color:red">b</i>'),
				notMarkup: detached('<i style="top:1px">b</i>'),
				connectedElsewhere: attached('<div style="top:1px;height:2px">x</div>'),
				announcer: kitRaw(`${announcer}</div>`),
				announcerPlus: kitRaw(`${announcer}</div><i style="color:red">x</i>`),
				orphan,
				nullNode: m.isMonacoDom(null),
				textNode: m.isMonacoDom(document.createTextNode('t'))
			};
			m.uninstallMonacoCsp();
			return out;
		});
		expect(r).toEqual({
			single: true, doubleOk: false, noColon: true, unquoted: true, secondUnsafe: true, notMarkup: true,
			connectedElsewhere: true, announcer: false, announcerPlus: true, orphan: 'NoModificationAllowedError', nullNode: false, textNode: false
		});
	});

	test('uninstall and reinstall keep the scoping', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const m = (window as any).__h.lib.codeMonacoCsp;
			const probe = () => {
				const out = document.createElement('div');
				out.innerHTML = '<b style="color:red">x</b>';
				out.insertAdjacentHTML('beforeend', '<i style="color:red">y</i>');
				const root = document.createElement('div');
				root.className = 'monaco-editor';
				root.innerHTML = '<b style="color:red">x</b>';
				const sa = document.createElement('p');
				root.append(sa);
				sa.setAttribute('style', 'color:red');
				const line = document.createElement('div');
				line.innerHTML = '<div style="top:0px;height:21px;line-height:21px;" class="view-line">x</div>';
				const bad = document.createElement('div');
				bad.innerHTML = '<div style="top:0px;height:21px;display:none" class="view-line">x</div>';
				// the native path keeps the attribute text as written (`color:red`), the CSSOM path reserialises it (`color: red;`)
				const raw = (e: Element | null) => /:[^ ]/.test(e!.getAttribute('style') ?? '');
				return {
					outside: [...out.querySelectorAll('[style]')].filter(raw).length,
					inside: raw(root.firstElementChild),
					setAttr: raw(sa),
					scratch: raw(line.firstElementChild),
					scratchBad: raw(bad.firstElementChild)
				};
			};
			const native = probe();
			m.installMonacoCsp('n1');
			const first = probe();
			m.uninstallMonacoCsp();
			const gone = probe();
			m.installMonacoCsp('n2');
			const again = probe();
			m.uninstallMonacoCsp();
			return { native, first, gone, again };
		});
		expect(r.native).toEqual({ outside: 2, inside: true, setAttr: true, scratch: true, scratchBad: true });
		const scoped = { outside: 2, inside: false, setAttr: false, scratch: false, scratchBad: true };
		expect(r.first).toEqual(scoped);
		expect(r.gone).toEqual(r.native);
		expect(r.again).toEqual(scoped);
	});
});
