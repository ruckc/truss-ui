import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * #290 nested themes are isolated: a `data-truss-theme` subtree inside another theme renders exactly as that theme does on its own.
 * For every ordered pair of shipped themes (classic inside each theme, each theme inside classic and inside every other theme), in
 * light, forced dark and OS dark, the inner subtree's tokens, hooks and component styles equal the inner theme rendered at the top
 * level. Then the same holds with a density on, around, between and inside the scopes, under reduced motion, forced colours, more
 * contrast and touch targets, compared with the same layout minus the outer theme.
 */

const THEMES = ['classic', 'architectural', 'tactile', 'expressive'] as const;
type Attrs = Record<string, string>;
/** html > … > outer > mid > inner > #stage > the mounted component */
type Layout = { html?: Attrs; outer?: Attrs; mid?: Attrs; inner?: Attrs; stage?: Attrs };
type Mode = 'light' | 'dark' | 'os-dark';

/** Every property the reset touches (hooks, restored base tokens, chart palettes, private theme tokens) and the re-derived ones. */
const RESET = readFileSync(new URL('../src/lib/styles/theme-reset.css', import.meta.url), 'utf8');
const PROPS = [
	...new Set([...RESET.matchAll(/^\s*(--trc?-[\w-]+):/gm)].map((m) => m[1]).filter((p) => !p.startsWith('--tr-classic-'))),
	'--tr-font-display', '--tr-elevation-1', '--tr-elevation-2', '--tr-elevation-3', '--tr-elevation-4', '--tr-focus-ring', '--tr-focus-ring-inset',
	'--tr-dur-move', '--tr-dur-move-fast', '--tr-motion-distance', '--tr-tab-h', '--tr-header-h', '--tr-badge-h', '--tr-text-input-min'
];
/** Computed styles compared on every element of the mounted component. */
const STYLES = ['border-top-left-radius', 'border-bottom-right-radius', 'background-color', 'background-image', 'box-shadow', 'color', 'border-top-color', 'border-top-width', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform', 'height', 'min-height', 'padding-left', 'transition-duration', 'animation-name', 'backdrop-filter'];

const MOUNTS: [string, Record<string, unknown>][] = [
	['Button', { variant: 'filled', intent: 'primary', size: 'md', label: true }],
	['Badge', { intent: 'success', status: 'Running', dot: true }],
	['Avatar', { size: 'lg', src: 'none', name: 'Ada Lovelace' }],
	['Input', { label: true, value: 'abc', size: 'md' }],
	['Switch', { checked: true, label: true }],
	['Tabs', { variant: 'line', count: 4, value: 'b' }],
	['Card', { padding: 'md', elevation: 0, kind: 'static', header: true, children: true }],
	['DataTable', { rows: 7, selectable: true }]
];

async function layout(page: Page, l: Layout) {
	await page.evaluate((l: Layout) => {
		const stage = document.getElementById('stage')!;
		document.querySelector('[data-nest="outer"]')?.replaceWith(stage);
		// tokens another spec left inline on <html> or <body> (e.g. a custom --trc-s1) would reach the top-level reference but not a
		// nested scope, by design: set them aside for these comparisons and put them back in unwrap()
		const w = window as any;
		if (!w.__nestInline) {
			w.__nestInline = [document.documentElement.getAttribute('style'), document.body.getAttribute('style')];
			document.documentElement.removeAttribute('style');
			document.body.removeAttribute('style');
		}
		for (const a of ['data-truss-theme', 'data-density', 'data-touch-targets']) { document.documentElement.removeAttribute(a); stage.removeAttribute(a); }
		for (const [k, v] of Object.entries(l.html ?? {})) document.documentElement.setAttribute(k, v);
		for (const [k, v] of Object.entries(l.stage ?? {})) stage.setAttribute(k, v);
		const wrap = (name: 'outer' | 'mid' | 'inner') => {
			const d = document.createElement('div');
			d.dataset.nest = name;
			for (const [k, v] of Object.entries(l[name] ?? {})) d.setAttribute(k, v);
			return d;
		};
		const [outer, mid, inner] = [wrap('outer'), wrap('mid'), wrap('inner')];
		stage.replaceWith(outer);
		outer.append(mid);
		mid.append(inner);
		inner.append(stage);
	}, l);
}

async function unwrap(page: Page) {
	await page.evaluate(() => {
		const stage = document.getElementById('stage')!;
		document.querySelector('[data-nest="outer"]')?.replaceWith(stage);
		for (const a of ['data-density', 'data-touch-targets', 'data-truss-theme']) { document.documentElement.removeAttribute(a); stage.removeAttribute(a); }
		const w = window as any;
		if (w.__nestInline) {
			const [html, body] = w.__nestInline as (string | null)[];
			if (html != null) document.documentElement.setAttribute('style', html);
			if (body != null) document.body.setAttribute('style', body);
			delete w.__nestInline;
		}
	});
}

async function mode(page: Page, m: Mode) {
	await page.emulateMedia({ colorScheme: m === 'os-dark' ? 'dark' : 'light' });
	await page.evaluate((dark) => { if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme; }, m === 'dark');
}

/** The tokens on #stage (inside the inner scope) and the styles of every element of what is mounted, with motion settled. */
async function snapshot(page: Page) {
	return page.evaluate(([props, styles]) => {
		for (const a of document.getAnimations()) {
			if (a.effect?.getComputedTiming().iterations === Infinity) { a.pause(); a.currentTime = 0; }
			else a.finish();
		}
		const stage = document.getElementById('stage')!;
		const cs = getComputedStyle(stage);
		const tokens = Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p).trim()]));
		const elements = [...stage.querySelectorAll('*')].map((e, i) => {
			const s = getComputedStyle(e);
			return `${i} <${e.tagName.toLowerCase()} class="${e.getAttribute('class') ?? ''}"> ${styles.map((p) => `${p}: ${s.getPropertyValue(p)}`).join('; ')}`;
		});
		return { tokens, elements };
	}, [PROPS, STYLES] as const);
}

const mountIn = (page: Page, name: string, combo: Record<string, unknown>) => page.evaluate(([n, c]) => (window as any).__h.mount(n, c, {}), [name, combo] as const);

/** Mount each component under `nested` and under `reference`, and expect the same tokens and styles. */
async function expectSame(page: Page, nested: Layout, reference: Layout, label: string, mounts = MOUNTS) {
	for (const [name, combo] of mounts) {
		await layout(page, reference);
		await mountIn(page, name, combo);
		const want = await snapshot(page);
		await layout(page, nested);
		await mountIn(page, name, combo);
		const got = await snapshot(page);
		expect(got.tokens, `${label}: tokens inside ${name}`).toEqual(want.tokens);
		expect(got.elements, `${label}: ${name} styles`).toEqual(want.elements);
	}
}

const theme = (name: string): Attrs => ({ 'data-truss-theme': name });

test.describe('nested themes are isolated (#290)', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); });
	test.afterEach(async ({ h }) => {
		await unwrap(h.page);
		await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference' });
	});

	for (const outer of THEMES)
		for (const inner of THEMES.filter((t) => t !== outer))
			for (const m of ['light', 'dark', 'os-dark'] as const)
				test(`${inner} inside ${outer} renders as ${inner} at the top level (${m})`, async ({ h }) => {
					test.setTimeout(90_000);
					await mode(h.page, m);
					await expectSame(h.page, { outer: theme(outer), inner: theme(inner) }, { html: theme(inner) }, `${inner} in ${outer} (${m})`);
				});

	// a density set on, around, between or inside the scopes: the inner theme takes its own scale for the nearest density
	const PAIRS = [['tactile', 'classic'], ['expressive', 'tactile'], ['architectural', 'expressive'], ['classic', 'architectural'], ['architectural', 'tactile']] as const;
	const compact = { 'data-density': 'compact' };
	const DENSITY: [string, Layout][] = [
		['compact around both scopes', { html: compact }],
		['compact on the outer scope', { outer: compact }],
		['compact between the scopes', { mid: compact }],
		['compact on the inner scope', { inner: compact }],
		['compact inside the inner scope', { stage: compact }],
		['comfortable between the scopes, compact around them (the nearest wins)', { html: compact, mid: { 'data-density': 'comfortable' } }],
		['default inside the inner scope, compact around', { html: compact, stage: { 'data-density': 'default' } }]
	];
	const DENSITY_MOUNTS = MOUNTS.filter(([n]) => ['Button', 'Input', 'Tabs', 'DataTable'].includes(n));
	for (const [outer, inner] of PAIRS)
		test(`${inner} inside ${outer}: density on, around, between and inside the scopes`, async ({ h }) => {
			test.setTimeout(120_000);
			await mode(h.page, 'light');
			for (const [what, l] of DENSITY) {
				const reference: Layout = { ...l, inner: { ...l.inner, ...theme(inner) } };
				const nested: Layout = { ...reference, outer: { ...l.outer, ...theme(outer) } };
				await expectSame(h.page, nested, reference, `${inner} in ${outer}, ${what}`, DENSITY_MOUNTS);
			}
		});

	for (const [outer, inner] of PAIRS)
		test(`${inner} inside ${outer}: reduced motion, forced colours and more contrast`, async ({ h }) => {
			test.setTimeout(120_000);
			const media = [
				['reduced motion', { reducedMotion: 'reduce' }],
				['forced colours', { forcedColors: 'active' }],
				['more contrast', { contrast: 'more' }],
				['more contrast, dark', { contrast: 'more', colorScheme: 'dark' }]
			] as const;
			for (const [what, opts] of media) {
				await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference', ...opts });
				await expectSame(h.page, { outer: theme(outer), inner: theme(inner) }, { inner: theme(inner) }, `${inner} in ${outer}, ${what}`, MOUNTS.filter(([n]) => ['Button', 'Badge', 'Input', 'Card'].includes(n)));
			}
			// reduced motion still collapses travel inside the nested scope
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			await layout(h.page, { outer: theme(outer), inner: theme(inner) });
			expect(await h.stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-motion-distance').trim())).toBe('0');
		});

	test('touch targets win inside nested scopes, and the rest matches the inner theme on its own', async ({ browser }) => {
		test.setTimeout(120_000);
		const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 900, height: 900 } });
		const page = await ctx.newPage();
		await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__harness`);
		await page.locator('#stage[data-ready="true"]').waitFor();
		expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
		const touch = { 'data-touch-targets': '' };
		for (const [outer, inner] of PAIRS) {
			for (const extra of [{}, { mid: { 'data-density': 'compact' } }]) {
				await expectSame(page, { html: touch, ...extra, outer: theme(outer), inner: theme(inner) }, { html: touch, ...extra, inner: theme(inner) }, `${inner} in ${outer}, touch targets`, MOUNTS.filter(([n]) => ['Button', 'Input'].includes(n)));
				await layout(page, { html: touch, ...extra, outer: theme(outer), inner: theme(inner) });
				await mountIn(page, 'Button', MOUNTS[0][1]);
				expect(await page.locator('#stage .tr-btn').first().evaluate((e) => e.getBoundingClientRect().height)).toBe(44);
			}
		}
		await ctx.close();
	});

	test('the scoped density rules keep their weight: a theme takes its own compact and comfortable sizes on, around and inside', async ({ h }) => {
		await mode(h.page, 'light');
		// expressive states its comfortable scale only for a comfortable element inside it (no on/around block), so only those cases apply
		const sizes = { tactile: ['--tr-control-h', '30px', '40px', true], expressive: ['--tr-control-h', '30px', '40px', false], architectural: ['--tr-row-h', '28px', '48px', true] } as const;
		const at = (p: string) => h.stage.evaluate((el, x) => getComputedStyle(el).getPropertyValue(x).trim(), p);
		for (const [t, [prop, compactV, comfortableV, comfortableAround]] of Object.entries(sizes)) {
			for (const [d, want] of [['compact', compactV], ['comfortable', comfortableV]] as const) {
				const around: Layout[] = d === 'comfortable' && !comfortableAround ? [] : [{ html: { ...theme(t), 'data-density': d } }, { html: { 'data-density': d }, inner: theme(t) }];
				for (const l of [...around, { inner: theme(t), stage: { 'data-density': d } }, { outer: theme('classic'), mid: theme(t), stage: { 'data-density': d } }] as Layout[]) {
					await layout(h.page, l);
					expect(await at(prop), `${t} ${d} ${JSON.stringify(l)}`).toBe(want);
				}
			}
		}
	});

	test('the outer theme is untouched around a nested scope, and a theme nested in itself is still that theme', async ({ h }) => {
		await mode(h.page, 'light');
		for (const t of THEMES) {
			await expectSame(h.page, { outer: theme(t), inner: theme(t) }, { html: theme(t) }, `${t} in ${t}`, MOUNTS.slice(0, 4));
			// the outer scope's own tokens are its theme's, whatever is nested in it
			await layout(h.page, { outer: theme(t), inner: theme(t === 'classic' ? 'tactile' : 'classic') });
			const outerRadius = await h.page.evaluate(() => getComputedStyle(document.querySelector('[data-nest="outer"]')!).getPropertyValue('--tr-radius-sm').trim());
			expect(outerRadius).toBe({ classic: '4px', architectural: '2px', tactile: '10px', expressive: '8px' }[t]);
		}
	});
});
