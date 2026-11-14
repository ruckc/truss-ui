import { test, expect } from './fixtures';

// Branches the matrix and the feature specs leave untaken: props that change after mount, and urlState's decoding and write edge cases.

test.describe('reactive updates of TypeGlyph and CommandPaletteTrigger', () => {
	test('TypeGlyph switches between an image and a visible label', async ({ h }) => {
		await h.mount('TypeGlyph', { size: 16 }, { props: { kind: 'number', label: false }, bind: ['label', 'kind'] });
		const g = h.stage.locator('.tr-type-glyph');
		await expect(g).toHaveAttribute('role', 'img');
		await h.set('label', true);
		await expect(g).not.toHaveAttribute('role', 'img');
		await expect(g).not.toHaveAttribute('aria-label', /.*/);
		await expect(g).toHaveText('number');
		await h.set('kind', 'json');
		await expect(g).toHaveText('json');
		await h.set('label', false);
		await expect(g).toHaveAttribute('role', 'img');
		await expect(g).toHaveAttribute('aria-label', 'json');
	});

	test('CommandPaletteTrigger adds and removes its collapse hook and shortcut', async ({ h }) => {
		await h.mount('CommandPaletteTrigger', {}, { props: { collapseBelow: 0, shortcut: null }, bind: ['collapseBelow', 'shortcut'] });
		const b = h.stage.locator('button.tr-cpt');
		await expect(b).not.toHaveAttribute('data-collapse', /.*/);
		await expect(b).not.toHaveAttribute('aria-keyshortcuts', /.*/);
		await h.set('collapseBelow', 700);
		await h.set('shortcut', 'mod+k');
		await expect(b).toHaveAttribute('data-collapse', /.+/);
		await expect(b).toHaveAttribute('aria-keyshortcuts', /.+/);
		await h.set('collapseBelow', 0);
		await h.set('shortcut', null);
		await expect(b).not.toHaveAttribute('data-collapse', /.*/);
		await expect(b.locator('kbd')).toHaveCount(0);
	});
});

test('a null class (the default only covers undefined) renders no "null" class on TypeGlyph and CommandPaletteTrigger', async ({ h }) => {
	await h.mount('TypeGlyph', { size: 16 }, { props: { class: null } });
	await expect(h.stage.locator('.tr-type-glyph')).toHaveAttribute('class', /^tr-type-glyph\s+svelte-\w+$/);
	await h.mount('CommandPaletteTrigger', {}, { props: { class: null } });
	await expect(h.stage.locator('button.tr-cpt')).toHaveAttribute('class', /^tr-cpt\s+svelte-\w+$/);
});

test('urlState decodes malformed params to defaults and writes through the default replace', async ({ h }) => {
	const out = await h.page.evaluate(() => {
		const { urlState } = (window as any).__h.lib.urlStateMod;
		const at = (qs: string) => new URL('http://x/' + qs);
		const defaults = { n: 5, on: true, off: false, s: 'd', l: ['x'] };
		const read = (qs: string) => urlState(defaults, { url: () => at(qs), debounce: 0, replace: () => {} }).values;
		const r: Record<string, unknown> = {};
		r.junk = read('?n=abc&on=maybe&off=zzz');
		r.blank = read('?n=%20&l=a&l=b');
		r.truthy = read('?on=1&off=true&n=7');
		r.falsy = read('?on=false&off=0');
		r.none = read('');
		// the url callback may have no URL: nothing to read, nothing to write
		const writes: string[] = [];
		const none = urlState(defaults, { url: () => undefined, debounce: 0, replace: (u: URL) => writes.push(u.search) });
		r.noneValues = none.values;
		none.set({ n: 9 });
		r.noneWrites = writes;
		// function patch, unknown keys ignored, partial reset, an unchanged URL is not rewritten
		const seen: string[] = [];
		let cur = at('');
		const s = urlState(defaults, { url: () => cur, debounce: 0, replace: (u: URL) => { seen.push(u.search); cur = u; } });
		s.set((v: any) => ({ n: v.n + 1, bogus: 1 }));
		s.set({ s: 'd' });
		s.set({ l: [] });
		s.reset('n');
		r.seen = seen;
		r.keys = Object.keys(s.values);
		// the default replace is history.replaceState on the current location
		const before = location.search;
		history.replaceState(history.state, '', '/__harness?z=1');
		const d = urlState({ q: '' }, { debounce: 0 });
		d.set({ q: 'w' });
		r.history = location.search;
		history.replaceState(history.state, '', '/__harness' + before);
		// an environment without a history object: the write is skipped
		const real = Object.getOwnPropertyDescriptor(window, 'history');
		let skipped = 'not tested';
		if (real?.configurable) {
			Object.defineProperty(window, 'history', { value: undefined, configurable: true });
			try {
				const e = urlState({ q: '' }, { url: () => new URL('http://x/'), debounce: 0 });
				e.set({ q: 'v' });
				skipped = e.values.q;
			} finally {
				Object.defineProperty(window, 'history', real);
			}
		}
		r.skipped = skipped;
		return r;
	});
	h.warnings.length = 0; // SvelteKit warns about direct history calls; the test makes them on purpose
	expect(out.junk).toEqual({ n: 5, on: true, off: false, s: 'd', l: ['x'] });
	expect(out.blank).toEqual({ n: 5, on: true, off: false, s: 'd', l: ['a', 'b'] });
	expect(out.truthy).toEqual({ n: 7, on: true, off: true, s: 'd', l: ['x'] });
	expect(out.falsy).toEqual({ n: 5, on: false, off: false, s: 'd', l: ['x'] });
	expect(out.none).toEqual({ n: 5, on: true, off: false, s: 'd', l: ['x'] });
	expect(out.noneValues).toEqual({ n: 5, on: true, off: false, s: 'd', l: ['x'] });
	expect(out.noneWrites).toEqual([]);
	expect(out.seen).toEqual(['?n=6', '?n=6&l=', '?l=']);
	expect(out.keys).toEqual(['n', 'on', 'off', 's', 'l']);
	expect(out.history).toBe('?z=1&q=w');
	expect(out.skipped).toBe('v');
});
