import { test, expect } from './fixtures';

const parse = (hex: string) => { const n = parseInt(hex.trim().slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = (c: number[]) => { const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const css = (loc: any, prop: string) => loc.evaluate((el: Element, p: string) => getComputedStyle(el).getPropertyValue(p), prop);

// ───────────── #187 accent role
test.describe('accent colour role (#187)', () => {
	test('tokens exist and every on-colour pair reaches 4.5:1, light and dark', async ({ h }) => {
		for (const t of ['light', 'dark'] as const) {
			await h.theme(t);
			await h.mount('Badge', { intent: 'accent', dot: true });
			const v = await h.stage.evaluate((el) => { const s = getComputedStyle(el); return ['accent', 'on-accent', 'accent-container', 'on-accent-container'].map((n) => s.getPropertyValue(`--tr-${n}`).trim()); });
			expect(v.every(Boolean)).toBe(true);
			expect(ratio(parse(v[1]), parse(v[0]))).toBeGreaterThanOrEqual(4.5);
			expect(ratio(parse(v[3]), parse(v[2]))).toBeGreaterThanOrEqual(4.5);
		}
	});
	test('intent="accent" uses the accent tokens on Button, Badge, Tag, ToggleChip and Callout', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'accent', size: 'md', label: true });
		const acc = await h.stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-accent').trim());
		const probe = (c: string) => h.stage.evaluate((el, col) => { const d = document.createElement('i'); d.style.color = col; el.appendChild(d); const r = getComputedStyle(d).color; d.remove(); return r; }, c);
		expect(await css(h.stage.locator('.tr-btn'), 'background-color')).toBe(await probe(acc));
		await h.mount('Badge', { intent: 'accent', dot: true });
		expect(await css(h.stage.locator('.dot'), 'background-color')).toBe(await probe(acc));
		await h.mount('Tag', { intent: 'accent', variant: 'outlined', size: 'md' });
		expect(await css(h.stage.locator('.tag'), 'color')).toBe(await probe(acc));
		await h.mount('ToggleChip', { intent: 'accent', size: 'md', pressed: true });
		await h.mount('Callout', { intent: 'accent', title: true, children: true });
		await expect(h.stage.locator('.co')).toHaveAttribute('data-intent', 'accent');
	});
	test('--tr-accent-text recolours an outlined accent Button', async ({ h }) => {
		await h.mount('Button', { variant: 'outlined', intent: 'accent', size: 'md', label: true });
		await h.stage.evaluate((el) => el.style.setProperty('--tr-accent-text', 'rgb(1, 2, 3)'));
		expect(await css(h.stage.locator('.tr-btn'), 'color')).toBe('rgb(1, 2, 3)');
	});
});

// ───────────── #204 type glyphs
const KINDS = ['string', 'number', 'boolean', 'datetime', 'geo', 'json', 'ref', 'vector', 'sensitive'];
test.describe('TypeGlyph and data types (#204)', () => {
	test('each kind has a glyph, an accessible name and a type colour that reaches 4.5:1 on every surface, light and dark', async ({ h }) => {
		for (const t of ['light', 'dark'] as const) {
			await h.theme(t);
			for (const k of KINDS) {
				await h.mount('TypeGlyph', { kind: k, size: 16 });
				const g = h.stage.locator('.tr-type-glyph');
				await expect(g).toHaveAttribute('role', 'img');
				await expect(g).toHaveAttribute('aria-label', k);
				await expect(g.locator('svg')).toHaveCount(1);
				const r = await h.stage.evaluate((el, kind) => {
					const s = getComputedStyle(el);
					const g = (n: string) => s.getPropertyValue(n).trim();
					return { fg: g(`--tr-type-${kind}`), bgs: ['surface', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest'].map((n) => g(`--tr-${n}`)) };
				}, k);
				for (const bg of r.bgs) expect(ratio(parse(r.fg), parse(bg)), `${t} ${k} on ${bg}`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
	test('type maps a raw name, label shows it, a string label wins, kind wins over type', async ({ h }) => {
		await h.mount('TypeGlyph', { type: 'timestamptz', label: true, size: 16 });
		const g = h.stage.locator('.tr-type-glyph');
		await expect(g).toHaveAttribute('data-kind', 'datetime');
		await expect(g).toHaveText('timestamptz');
		expect(await g.getAttribute('role')).toBeNull();
		await h.mount('TypeGlyph', { type: 'int[]', label: 'Custom', size: 20 });
		await expect(g).toHaveText('Custom');
		await expect(g).toHaveAttribute('data-kind', 'json');
		await h.mount('TypeGlyph', { kind: 'geo', type: 'int', size: 16 });
		await expect(g).toHaveAttribute('data-kind', 'geo');
		await expect(g).toHaveAttribute('aria-label', 'int');
		await h.mount('TypeGlyph', { size: 16 });
		await expect(g).toHaveAttribute('data-kind', 'string');
	});
	test('kindOfType and kindOfValue', async ({ h }) => {
		const kt = (s: string, m?: any) => h.lib<string>('datatypes.kindOfType', s, m);
		expect(await h.lib<string>('datatypes.kindColor', 'number')).toBe('var(--tr-type-number)');
		expect(await kt('varchar(255)')).toBe('string');
		expect(await kt('TIMESTAMP WITH TIME ZONE')).toBe('datetime');
		expect(await kt('timestamp without time zone')).toBe('datetime');
		expect(await kt('BIGINT UNSIGNED')).toBe('number');
		expect(await kt('double precision')).toBe('number');
		expect(await kt('int[]')).toBe('json');
		expect(await kt('vector[]')).toBe('vector');
		expect(await kt('vector(1536)')).toBe('vector');
		expect(await kt('boolean')).toBe('boolean');
		expect(await kt('geometry(Point,4326)')).toBe('geo');
		expect(await kt('mystery')).toBe('string');
		expect(await kt('numeric(10, 2)')).toBe('number');
		expect(await kt('mystery thing')).toBe('string');
		expect(await kt('decimal precision')).toBe('number');
		expect(await kt('Shortid', { shortid: 'ref' })).toBe('ref');
		expect(await kt('jsonb', { jsonb: 'string' })).toBe('string');
		const kv = (v: unknown) => h.page.evaluate((x) => (window as any).__h.lib.datatypes.kindOfValue(x), v);
		expect(await kv(1)).toBe('number');
		expect(await kv(true)).toBe('boolean');
		expect(await kv('2026-03-01')).toBe('datetime');
		expect(await kv('2026-03-01T10:00:00Z')).toBe('datetime');
		expect(await kv('hello')).toBe('string');
		expect(await kv([1, 2, 3])).toBe('vector');
		expect(await kv([])).toBe('json');
		expect(await kv(['a'])).toBe('json');
		expect(await kv({ a: 1 })).toBe('json');
		expect(await kv({ type: 'Point', coordinates: [1, 2] })).toBe('geo');
		expect(await kv(null)).toBeUndefined();
		const odd = await h.page.evaluate(() => { const l = (window as any).__h.lib.datatypes; return [l.kindOfValue(new Date()), l.kindOfValue(10n), l.kindOfValue(() => 1), l.kindOfValue(Symbol('s'))]; });
		expect(odd).toEqual(['datetime', 'number', 'string', 'string']);
	});
	test('DataTable Column.dataType: glyph in the header with the kind as description; icon wins; alignment', async ({ h }) => {
		await h.mount('DataTableHeader', { mode: 'types' });
		const heads = h.stage.locator('thead tr').first().locator('th');
		const name = heads.nth(0);
		await expect(name.locator('.hico')).toHaveAttribute('aria-hidden', 'true');
		await expect(name.locator('.hico')).toHaveAttribute('title', 'string');
		await expect(name).toHaveAttribute('aria-describedby', /.+/);
		await expect(name.locator('.hico')).toHaveAttribute('data-kind', 'string'); // the colour is the kind's token from the stylesheet, not an inline style (CSP, #251)
		expect(await name.locator('.hico').evaluate((el) => { const probe = document.createElement('span'); probe.style.color = 'var(--tr-type-string)'; document.body.append(probe); const want = getComputedStyle(probe).color; probe.remove(); return getComputedStyle(el).color === want; })).toBe(true);
		// an explicit icon wins and is not recoloured, and has no label
		const team = heads.nth(1);
		await expect(team.locator('.hico')).toHaveCount(1);
		await expect(team.locator('.hico')).not.toHaveAttribute('data-kind');
		await expect(team).not.toHaveAttribute('aria-describedby');
		// an explicit iconLabel wins over the kind
		await expect(heads.nth(2).locator('.hico')).toHaveAttribute('title', 'Count');
		await expect(heads.nth(2)).toHaveAttribute('data-align', 'end');
		await expect(heads.nth(3)).toHaveAttribute('data-align', 'end');
		await expect(name).toHaveAttribute('data-align', 'start');
		// the accessible name is unchanged by the glyph
		await expect(h.stage.getByRole('columnheader', { name: 'Name' })).toHaveCount(1);
	});
});

// ───────────── #205 small primitives
test.describe('small primitives (#205)', () => {
	test('Text mono and numeric', async ({ h }) => {
		await h.mount('Text', { size: 'md', tone: 'default', as: 'p', mono: true, numeric: true });
		const t = h.stage.locator('.tx');
		expect(await css(t, 'font-family')).toMatch(/mono|Menlo|monospace/i);
		expect(await css(t, 'font-variant-numeric')).toContain('tabular-nums');
		await h.mount('Text', { size: 'md', tone: 'default', as: 'span', mono: false, numeric: false });
		expect(await css(t, 'font-variant-numeric')).not.toContain('tabular-nums');
		await expect(t).not.toHaveAttribute('data-mono');
	});

	test('Badge status presets: intent, dot and word; intent and statusMap override', async ({ h }) => {
		const b = h.stage.locator('.tr-badge');
		const table: Record<string, string> = { passed: 'success', succeeded: 'success', merged: 'success', ready: 'success', live: 'success', failed: 'danger', pending: 'warning', building: 'warning', skipped: 'warning', open: 'primary', running: 'primary', closed: 'neutral', stopped: 'neutral', queued: 'neutral', unknown: 'neutral' };
		for (const [s, i] of Object.entries(table)) {
			expect(await h.lib<string>('status.intentOfStatus', s)).toBe(i);
		}
		await h.mount('Badge', { status: 'failed', dot: true, bare: true }, { omit: ['intent'] });
		await expect(b).toHaveAttribute('data-intent', 'danger');
		await expect(b).toContainText('failed');
		await expect(b.locator('.dot')).toHaveCount(1);
		await h.mount('Badge', { status: 'Running', dot: true, bare: true }, { omit: ['intent'] });
		await expect(b).toHaveText('Running');
		await expect(b).toHaveAttribute('data-intent', 'primary');
		await expect(b).toHaveAttribute('data-status', 'running');
		await h.mount('Badge', { status: 'failed', intent: 'success', dot: true });
		await expect(b).toHaveAttribute('data-intent', 'success');
		await h.mount('Badge', { dot: true }, { omit: ['intent'] });
		await expect(b).toHaveAttribute('data-intent', 'neutral');
		expect(await h.lib<string>('status.intentOfStatus', 'paused', { paused: 'warning' })).toBe('warning');
	});

	test('Button count: overlay, 99+ cap, hidden at 0, added to the accessible name', async ({ h }) => {
		await h.mount('Button', { variant: 'minimal', intent: 'neutral', size: 'md', icon: true, count: 3 });
		const b = h.stage.locator('button');
		await expect(b.locator('.count')).toHaveText('3');
		await expect(b).toHaveAttribute('aria-label', 'Action, 3');
		await h.mount('Button', { variant: 'minimal', intent: 'neutral', size: 'md', icon: true, count: 120 });
		await expect(b.locator('.count')).toHaveText('99+');
		await expect(b).toHaveAttribute('aria-label', 'Action, 99+');
		await h.mount('Button', { variant: 'minimal', intent: 'neutral', size: 'md', icon: true, count: 0 });
		await expect(b.locator('.count')).toHaveCount(0);
		await expect(b).toHaveAttribute('aria-label', 'Action');
		// with a visible label and no aria-label the count is hidden text in the name
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', icon: true, label: true, count: 7 });
		await expect(b.locator('.tr-visually-hidden')).toHaveText(', 7');
		await expect(b).not.toHaveAttribute('aria-label', /.+/);
		// collapsed label names the button, with the count
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', icon: true, label: true, collapse: 5000, count: 2 });
		await expect(b).toHaveAttribute('aria-label', 'Label, 2');
		// on a link button too
		await h.mount('Button', { variant: 'minimal', intent: 'neutral', size: 'md', icon: true, href: true, count: 4 });
		await expect(h.stage.locator('a')).toHaveAttribute('aria-label', 'Action, 4');
	});

	test('CommandPaletteTrigger: opens by click, shows the shortcut, collapses when narrow', async ({ h }) => {
		await h.mount('CommandPaletteTrigger', { placeholder: true, shortcut: 'mod+k', collapse: 'none' });
		const b = h.stage.getByTestId('cpt');
		await expect(b).toContainText('Find anything…');
		await expect(b.locator('kbd').first()).toBeVisible();
		await expect(b).toHaveAttribute('aria-haspopup', 'dialog');
		await expect(b).toHaveAttribute('aria-keyshortcuts', /.+/);
		await b.click();
		expect(await h.val('open')).toBe(true);
		await h.mount('CommandPaletteTrigger', { placeholder: false, shortcut: 'none', collapse: 'none' });
		await expect(b).toContainText('Search…');
		await expect(b.locator('kbd')).toHaveCount(0);
		await expect(b).not.toHaveAttribute('aria-keyshortcuts');
		// narrow: icon-only, still named by its text
		await h.mount('CommandPaletteTrigger', { placeholder: true, shortcut: 'mod+k', collapse: 'none' });
		const wide = (await b.boundingBox())!.width;
		await h.page.setViewportSize({ width: 500, height: 800 });
		expect((await b.boundingBox())!.width).toBeLessThan(wide / 2);
		await expect(h.stage.getByRole('button', { name: /Find anything/ })).toHaveCount(1);
		await h.page.setViewportSize({ width: 1100, height: 900 });
		await h.mount('CommandPaletteTrigger', { placeholder: true, shortcut: 'mod+k', collapse: 0 });
		await h.page.setViewportSize({ width: 500, height: 800 });
		expect((await b.boundingBox())!.width).toBeGreaterThanOrEqual(wide - 2);
		await h.page.setViewportSize({ width: 1100, height: 900 });
	});

	test('CommandPaletteTrigger: onclick runs first and preventDefault keeps the palette closed', async ({ h }) => {
		await h.mount('CommandPaletteTrigger', { placeholder: true, shortcut: 'mod+k', collapse: 'none' }, { fns: { onclick: '(ev) => (e) => { ev("clicked"); e.preventDefault(); }' } });
		await h.stage.getByTestId('cpt').click();
		expect((await h.events('clicked')).length).toBe(1);
		expect(await h.val('open')).toBe(false);
	});

	test('Combobox showDetail: description of the selection and an unknown-value flag', async ({ h }) => {
		await h.mount('Combobox', { label: true, allowCustom: true, showDetail: true, value: 'a' });
		const input = h.stage.getByRole('combobox');
		const detail = h.stage.locator('[id$="-detail"]');
		await expect(detail).toHaveText('First');
		expect(await input.getAttribute('aria-describedby')).toContain((await detail.getAttribute('id'))!);
		await expect(detail).not.toHaveAttribute('data-unknown');
		// a typed value that is not an option
		await input.fill('zzz');
		await input.press('Enter');
		await expect(detail).toHaveText('Not in the list');
		await expect(detail).toHaveAttribute('data-unknown', 'true');
		// no flag while typing
		await input.fill('zz');
		await expect(detail).toHaveCount(0);
		await input.press('Escape');
		// an option without a description shows no line; off by default
		await h.mount('Combobox', { label: true, allowCustom: true, showDetail: true, value: 'd' });
		await expect(detail).toHaveCount(0);
		await h.mount('Combobox', { label: true, allowCustom: true, showDetail: false, value: 'a' });
		await expect(detail).toHaveCount(0);
		// without allowCustom an unknown value is not flagged
		await h.mount('Combobox', { label: true, allowCustom: false, showDetail: true, value: 'a' });
		await expect(detail).toHaveText('First');
	});
	test('Combobox unknownText wording', async ({ h }) => {
		await h.mount('Combobox', { label: true, allowCustom: true, showDetail: true, value: 'a' }, { props: { unknownText: 'Custom model' } });
		const input = h.stage.getByRole('combobox');
		await input.fill('qq');
		await input.press('Enter');
		await expect(h.stage.locator('[id$="-detail"]')).toHaveText('Custom model');
	});
});
