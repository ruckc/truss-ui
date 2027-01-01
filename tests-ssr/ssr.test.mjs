// Server-render tests: every component is compiled for the server through Vite's SSR module loader (same transforms and
// source maps as the dev server) and rendered with `svelte/server`. There is no DOM here, so this exercises the branches a
// browser never takes (`typeof window === 'undefined'`, effects that do not run) and catches components that crash or emit
// broken markup on the server.
//
//   node --test tests-ssr/            (COVERAGE=1 also writes V8 coverage to coverage/raw/ssr/raw for scripts/coverage-report.mjs)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render, K, builders, specs, combosOf, sizeOf;
const results = {};

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	// load svelte/server through Vite too, so it shares one copy of Svelte's server runtime with the components
	({ render } = await vite.ssrLoadModule('svelte/server'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
	({ builders } = await vite.ssrLoadModule('/src/harness/components.ts'));
	({ specs } = await vite.ssrLoadModule('/src/harness/specs.ts'));
	({ combosOf } = await vite.ssrLoadModule('/src/harness/combos.ts'));
});

after(async () => {
	await vite?.close();
	await stopCoverage();
});

const BAD = [/\bundefined\b/, /\[object Object\]/, /\bNaN\b/, /\bnull\b/];
/** Server markup must not leak JS values into text or attributes. */
function assertSane(html, label) {
	assert.equal(typeof html, 'string', label);
	for (const re of BAD) {
		const m = re.exec(html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, ''));
		assert.ok(!m, `${label}: server HTML contains "${m?.[0]}" near: ${m && html.slice(Math.max(0, m.index - 80), m.index + 60)}`);
	}
}
const ssr = (Component, props = {}) => render(Component, { props });

/** The first generated combination for a component (its spec's first value for every option), with extra overrides. */
const first = (name, over = {}) => ({ ...(specs[name] ? combosOf(specs[name])[0] : {}), labels: false, ...over }); // pairwise picks are random: English unless the test asks for `labels`
const mk = (name, over) => ssr(builders[name].component, builders[name].props(first(name, over))).body;

describe('smoke: every harness builder renders on the server', () => {
	const names = () => Object.keys(builders);
	test('the harness covers the exported components', () => {
		assert.ok(names().length > 90, `only ${names().length} builders`);
	});
	// A representative slice per component: all combinations when small, otherwise a capped pairwise sample.
	test('each builder renders a representative set of combinations', () => {
		let rendered = 0;
		const failures = [];
		for (const name of names()) {
			const b = builders[name];
			const combos = specs[name] ? combosOf(specs[name]) : [{}];
			const step = Math.max(1, Math.ceil(combos.length / 60));
			for (let i = 0; i < combos.length; i += step) {
				const c = combos[i];
				// the Link builder reads `location.origin` to build an absolute same-origin URL: not meaningful without a DOM
				if (name === 'Link' && c.href === 'origin') continue;
				try {
					const { body } = ssr(b.component, b.props(c));
					assertSane(body, `${name} ${JSON.stringify(c)}`);
					rendered++;
				} catch (e) {
					failures.push(`${name} ${JSON.stringify(c)}: ${e?.message ?? e}`.slice(0, 300));
				}
			}
		}
		assert.deepEqual(failures, [], `${failures.length} server render failure(s):\n${failures.join('\n')}`);
		assert.ok(rendered > 500, `rendered ${rendered}`);
	});
	test('every builder renders with its first combination', () => {
		for (const name of names()) {
			if (name === 'Link') continue;
			assertSane(mk(name), name);
		}
	});
});

describe('server-only guards', () => {
	describe('Link (no `location`)', () => {
		test('an absolute http(s) URL is external on the server', () => {
			const html = ssr(K.Link, { href: 'https://example.com/x' }).body;
			assert.match(html, /<a [^>]*href="https:\/\/example.com\/x"/);
			assert.match(html, /data-external="true"/);
			assert.match(html, /target="_blank"/);
			assert.match(html, /rel="noopener noreferrer"/);
			assert.match(html, /opens in new tab/);
		});
		test('protocol-relative URLs are external too', () => {
			assert.match(ssr(K.Link, { href: '//cdn.example.com/a.js' }).body, /data-external="true"/);
		});
		test('relative, hash and missing hrefs are internal', () => {
			for (const href of ['/docs', '#top', 'page.html', undefined, '']) {
				const html = ssr(K.Link, { href }).body;
				assert.match(html, /data-external="false"/, String(href));
				assert.doesNotMatch(html, /target="_blank"|opens in new tab/, String(href));
			}
		});
		test('the `external` prop overrides detection', () => {
			assert.match(ssr(K.Link, { href: '/docs', external: true }).body, /data-external="true"/);
			assert.match(ssr(K.Link, { href: 'https://example.com', external: false }).body, /data-external="false"/);
		});
	});

	describe('keys (no `navigator`)', () => {
		// Node 21+ defines a global `navigator`; edge runtimes and older Node do not, so remove it to take that branch for real.
		const withoutNavigator = (fn) => {
			const d = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
			delete globalThis.navigator;
			try { return fn(); } finally { if (d) Object.defineProperty(globalThis, 'navigator', d); }
		};
		test('isApple is false without a navigator', async () => {
			const keys = await vite.ssrLoadModule('/src/lib/keys.ts');
			withoutNavigator(() => {
				assert.equal(typeof navigator, 'undefined');
				assert.equal(keys.isApple(), false);
			});
		});
		test('isApple reads the platform when a navigator exists', async () => {
			const keys = await vite.ssrLoadModule('/src/lib/keys.ts');
			assert.equal(keys.isApple(), false); // Node reports "Node.js/<version>"
		});
		test('Kbd renders without a navigator', () => {
			withoutNavigator(() => {
				const html = ssr(K.Kbd, { keys: 'mod+k' }).body;
				assert.match(html, /Ctrl/);
			});
		});
		test('Kbd renders shortcut text for a non-Apple platform', () => {
			const html = ssr(K.Kbd, { keys: 'mod+shift+p' }).body;
			assert.match(html, /<kbd/);
			assert.match(html, /Ctrl/);
			assert.match(html, /Shift/);
			assert.doesNotMatch(html, /⌘/);
		});
	});

	describe('hotkeys (no `window`)', () => {
		test('register works without installing a listener and unregisters cleanly', async () => {
			assert.equal(typeof window, 'undefined');
			const { hotkeys } = K;
			const before = hotkeys.bindings.length;
			const off = hotkeys.register('mod+k', () => {}, { description: 'Search' });
			assert.equal(hotkeys.bindings.length, before + 1);
			assert.equal(hotkeys.described.at(-1).description, 'Search');
			off();
			assert.equal(hotkeys.bindings.length, before);
			const popScope = hotkeys.pushScope('modal');
			assert.equal(hotkeys.scope, 'modal');
			popScope();
			assert.equal(hotkeys.scope, 'global');
		});
		test('an invalid shortcut still throws', () => {
			assert.throws(() => K.hotkeys.register('', () => {}), /Invalid shortcut/);
		});
	});

	describe('ColorPicker (no `window`)', () => {
		test('renders without the screen-dropper button', () => {
			const html = ssr(K.ColorPicker, { value: '#1f5fbf', label: 'Color' }).body;
			assert.match(html, /Open Color color picker/);
			assert.match(html, /1f5fbf/i);
			assert.doesNotMatch(html, /Pick color from screen/);
		});
	});
});

describe('server output shape', () => {
	test('the harness builders produce interactive markup that is well formed', () => {
		const html = mk('Button', { label: true, href: false });
		assert.match(html, /<button/);
		assert.match(html, /Label/);
	});
	test('ProviderButton renders a link or a button with the exact wording, the logo and an auto-theme rule', () => {
		const out = (over) => { const r = ssr(builders.ProviderButton.component, builders.ProviderButton.props(first('ProviderButton', { provider: 'google', loading: false, disabled: false, ...over }))); return r.head + r.body; };
		const link = out({ href: true, text: 'continue', theme: 'auto' });
		assert.match(link, /<a[^>]*href="#go"/);
		assert.match(link, /Continue with Google/);
		assert.match(link, /<svg[^>]*aria-hidden="true"/);
		assert.match(link, /prefers-color-scheme: dark/);
		const btn = out({ href: false, text: 'signup', theme: 'dark', iconOnly: true });
		assert.match(btn, /<button[^>]*aria-label="Sign up with Google"/);
		assert.doesNotMatch(btn, /prefers-color-scheme/);
		assert.match(out({ loading: true, href: false }), /aria-busy="true"/);
	});
	test('ProviderButton renders every built-in provider with its wording, logo and colours', () => {
		const out = (over) => { const r = ssr(builders.ProviderButton.component, builders.ProviderButton.props(first('ProviderButton', { loading: false, disabled: false, href: false, ...over }))); return r.head + r.body; };
		const want = { microsoft: ['Sign in with Microsoft', '#f25022', '--pb-fill:#FFFFFF'], apple: ['Sign up with Apple', 'M12.2337427', '--pb-fill:#FFFFFF'], facebook: ['Continue with Facebook', 'M 600 350', '--pb-fill:#1877F2'], github: ['Sign up with GitHub', 'M41.4395 69.3848', '--pb-fill:#FFFFFF'] };
		for (const [provider, [wording, logo, fill]] of Object.entries(want)) {
			const html = out({ provider, text: 'signup', theme: 'light' });
			assert.match(html, new RegExp('<button[^>]*data-provider="' + provider + '"'));
			assert.ok(html.includes(wording), provider + ' wording');
			assert.ok(html.includes(logo), provider + ' logo');
			assert.ok(html.includes(fill), provider + ' colours');
			assert.match(html, /<svg[^>]*aria-hidden="true"/);
			const link = out({ provider, href: true, iconOnly: true });
			assert.match(link, /<a[^>]*href="#go"/);
			assert.match(link, /aria-label="[^"]+"/);
		}
		// Apple's auto is black in a light scheme and plain white in a dark one, and the rule is scoped to this button
		const auto = out({ provider: 'apple', theme: 'auto' });
		assert.match(auto, /\.tr-pb\[data-pb="[^"]+"\]\{--pb-fill:#000000[^}]*\}@media \(prefers-color-scheme: dark\)/);
		assert.match(auto, /prefers-color-scheme: dark\)\{[^}]*--pb-fill:#FFFFFF/);
		assert.match(out({ provider: 'microsoft', shape: 'pill' }), /data-shape="rectangular"/);
	});
	test('ProviderButton accepts a custom spec, a registered id and a snippet logo', () => {
		const out = (over) => { const r = ssr(builders.ProviderButton.component, builders.ProviderButton.props(first('ProviderButton', { loading: false, disabled: false, href: false, ...over }))); return r.head + r.body; };
		const acme = out({ provider: 'acme', text: 'signin', theme: 'dark' });
		assert.match(acme, /Log in with Acme SSO/);
		assert.match(acme, /class="acme-logo"/);
		assert.match(acme, /--pb-fill:#431407/);
		assert.match(acme, /--pb-h:36px/);
		const okta = out({ provider: 'okta', text: 'continue' });
		assert.match(okta, /data-provider="okta"/);
		assert.match(okta, /Sign in with Okta/);
		assert.match(out({ provider: 'unregistered-id' }), /Sign in with unregistered-id/);
		assert.doesNotMatch(out({ provider: 'unregistered-id' }), /<svg/);
	});
	test('Button count renders data-digits for its CSS width, 3 for the 99+ cap (#442)', () => {
		const out = (count) => ssr(K.Button, { icon: 'bell', count, 'aria-label': 'Notifications' }).body;
		assert.match(out(3), /<span class="count[^"]*" data-digits="1" aria-hidden="true">3<\/span>/);
		assert.match(out(12), /data-digits="2"[^>]*>12</);
		assert.match(out(250), /data-digits="3"[^>]*>99\+</);
		assert.match(out(3), /aria-label="Notifications, 3"/);
		assert.doesNotMatch(out(0), /data-digits|class="count/);
		assert.doesNotMatch(out(0.5), /data-digits|class="count|, 0/); // a fraction below 1 is hidden like 0
		assert.match(out(1.7), /data-digits="1"[^>]*>1</);
		// the collapsed-label rule places it like an icon-only badge
		const collapsed = ssr(builders.Button.component, builders.Button.props(first('Button', { loading: false, label: true, icon: true, collapse: 640 })));
		assert.match(collapsed.head, /\.count \{ top: var\(--_icon-top\); inset-inline-start: var\(--_icon-start\); inset-inline-end: auto; \}/);
	});
	test('Button countMax caps the badge and the name at ${countMax}+, floored and kept between 1 and 999 (#448)', () => {
		const out = (count, countMax) => ssr(K.Button, { icon: 'bell', count, countMax, 'aria-label': 'Notifications' }).body;
		assert.match(out(12, 9), /<span class="count[^"]*" data-digits="2" aria-hidden="true">9\+<\/span>/);
		assert.match(out(12, 9), /aria-label="Notifications, 9\+"/);
		assert.match(out(9, 9), /data-digits="1"[^>]*>9</); // at the cap, the number itself
		assert.match(out(250, undefined), /data-digits="3"[^>]*>99\+</); // the default stays 99
		assert.match(out(1500, 999), /data-digits="4"[^>]*>999\+</);
		assert.match(out(12, 9.7), />9\+</); // floored
		for (const bad of [0, 0.5, -3, NaN]) assert.match(out(5, bad), /data-digits="2"[^>]*>1\+</, String(bad)); // at least 1
		assert.match(out(1, 0), /data-digits="1"[^>]*>1</);
		assert.match(out(1e9, Infinity), /data-digits="4"[^>]*>999\+</); // at most 4 characters, the widths the CSS knows
		assert.match(out(1e9, 99999), /data-digits="4"[^>]*>999\+</);
		assert.match(out(1e9, 1000), /aria-label="Notifications, 999\+"/);
		// the count is floored before the cap: 9.5 is 9, at the cap, not over it
		assert.match(out(9.5, 9), /data-digits="1"[^>]*>9</);
		assert.match(out(9.5, 9), /aria-label="Notifications, 9"/);
		assert.match(out(99.9, undefined), />99</);
		assert.match(out(10.2, 9), />9\+</);
		assert.doesNotMatch(out(0, 9), /class="count/);
		// without an aria-label the capped text is the hidden name text
		assert.match(ssr(K.Button, { icon: 'bell', count: 40, countMax: 9, children: undefined }).body, /<span class="tr-visually-hidden">, 9\+<\/span>/);
	});
	test('Button countDisplay="dot" draws an empty dot and keeps the count in the name; no dot below 1 (#448)', () => {
		const out = (props) => ssr(K.Button, { icon: 'bell', countDisplay: 'dot', 'aria-label': 'Notifications', ...props }).body;
		const dot = out({ count: 3 });
		assert.match(dot, /<span class="count[^"]*" data-dot="" aria-hidden="true"><\/span>/);
		assert.doesNotMatch(dot, /data-digits/);
		assert.match(dot, /aria-label="Notifications, 3"/);
		assert.match(out({ count: 250 }), /aria-label="Notifications, 99\+"/);
		assert.match(out({ count: 12, countMax: 9 }), /aria-label="Notifications, 9\+"/);
		for (const count of [0, 0.5, -1, undefined]) {
			assert.doesNotMatch(out({ count }), /data-dot|class="count/, String(count));
			assert.match(out({ count }), /aria-label="Notifications"/);
		}
		// no aria-label: the count is hidden text in the content
		assert.match(ssr(K.Button, { icon: 'bell', count: 4, countDisplay: 'dot' }).body, /data-dot=""[^>]*><\/span>(<!--[^>]*-->)*<span class="tr-visually-hidden">, 4<\/span>/);
		assert.match(out({ count: 3, countDisplay: 'number' }), /data-digits="1"[^>]*>3</);
	});
	test('Button collapseLabelBelow emits a scoped media rule only with an icon and a label', () => {
		const out = (over) => { const r = ssr(builders.Button.component, builders.Button.props(first('Button', { loading: false, ...over }))); return r.head + r.body; };
		const on = out({ label: true, icon: true, collapse: 640 });
		assert.match(on, /@media \(max-width: 639px\)/);
		assert.match(on, /data-collapse="/);
		assert.match(on, /<style>@media[^<]*\.label \{/); // plain text in the style element: nothing HTML-escaped inside the rule
		assert.doesNotMatch(on, /&gt;|&quot;|&amp;/);
		assert.match(out({ label: true, icon: true, collapse: true }), /@media \(max-width: 639px\)/); // true = the 640px default
		const menu = ssr(builders.MenuButton.component, builders.MenuButton.props(first('MenuButton', { icon: true, collapse: 500 })));
		assert.match(menu.head, /@media \(max-width: 499px\)/);
		const split = ssr(builders.SplitButton.component, builders.SplitButton.props(first('SplitButton', { icon: true, collapse: 500 })));
		assert.match(split.head, /@media \(max-width: 499px\)/);
		assert.doesNotMatch(out({ label: true, icon: false, collapse: 640 }), /@media|data-collapse/);
		assert.doesNotMatch(out({ label: false, icon: true, collapse: 640 }), /@media|data-collapse/);
	});
	test('Input keeps its label association and value', () => {
		const html = mk('Input', { label: true, value: 'abc', error: true });
		assert.match(html, /<label[^>]*for="([^"]+)"/);
		assert.match(html, /value="abc"/);
		assert.match(html, /Bad value/);
	});
	test('DataTable renders its header and rows on the server', () => {
		const html = mk('DataTable', { rows: 7, pagination: false, virtual: false, infinite: false, remote: false });
		assert.match(html, /Name/);
		assert.match(html, /row-1/);
		assert.match(html, /row-7/);
	});
	test('DataTable maxHeight="viewport" renders a data attribute and no style, and no max-height rule (#427)', () => {
		const props = (over) => ({ ...builders.DataTable.props(first('DataTable', { rows: 7, pagination: false, virtual: false, infinite: false, remote: false })), ...over });
		const { body, head } = ssr(builders.DataTable.component, props({ maxHeight: 'viewport' }));
		assert.match(body, /class="tr-table[^"]*"[^>]*data-viewport/);
		assert.doesNotMatch(body + head, /max-height:viewport/);
		assert.doesNotMatch(body, /<div[^>]*class="tr-table[^"]*"[^>]*style=/);
		// a length still caps the root through the nonced first-paint rule; height="fill" ignores "viewport"
		assert.match(ssr(builders.DataTable.component, props({ maxHeight: '300px' })).body + ssr(builders.DataTable.component, props({ maxHeight: '300px' })).head, /max-height:300px/);
		assert.doesNotMatch(ssr(builders.DataTable.component, props({ maxHeight: 'viewport', height: 'fill' })).body, /data-viewport/);
	});
	test('FloatingPanel minWidth and shape="pill" render data attributes and no inline style; a pill has no header but keeps its name (#438)', () => {
		const props = (over) => ({ ...builders.FloatingPanel.props(first('FloatingPanel', { anchor: 'top-right', title: true, toggle: 'never', open: true, count: 1, padding: undefined })), ...over });
		// the panel's own elements (the harness content inside sets its own inline sizes)
		const panel = (html) => { const all = html.match(/<div[^>]*class="fp[^"]*"[^>]*>[\s\S]*?<\/section>/)[0]; return { all, own: [/<div[^>]*class="fp[^"]*"[^>]*>/, /<section[^>]*>/, /<div[^>]*class="body[^"]*"[^>]*>/].map((re) => all.match(re)[0]).join('') }; };
		const pill = panel(ssr(builders.FloatingPanel.component, props({ shape: 'pill', minWidth: '0' })).body);
		assertSane(pill.all, 'pill');
		assert.match(pill.own, /data-shape="pill"/);
		assert.doesNotMatch(pill.own, /style=/);
		assert.doesNotMatch(pill.all, /<header/);
		assert.match(pill.own, /<section[^>]*aria-label="Panel 1"/);
		assert.doesNotMatch(pill.own, /aria-labelledby/);
		assert.match(pill.own, /data-padding="sm"/);
		// a card is unchanged: no shape attribute, the header names it, md padding
		const card = panel(ssr(builders.FloatingPanel.component, props({ shape: 'card', minWidth: '20rem' })).body);
		assert.doesNotMatch(card.own, /data-shape|style=/);
		assert.match(card.all, /<header/);
		assert.match(card.own, /aria-labelledby=/);
		assert.match(card.own, /data-padding="md"/);
	});
	test('FloatingPanel surface="bare" renders a data attribute and no inline style; the default surface renders exactly as without the prop (#441)', () => {
		const props = (over) => ({ ...builders.FloatingPanel.props(first('FloatingPanel', { anchor: 'top-right', title: false, toggle: 'never', open: true, count: 1, padding: undefined })), ...over });
		const html = (over) => ssr(builders.FloatingPanel.component, props(over)).body;
		const own = (h) => [/<div[^>]*class="fp[^"]*"[^>]*>/, /<section[^>]*>/, /<div[^>]*class="body[^"]*"[^>]*>/].map((re) => h.match(re)[0]).join('');
		for (const shape of ['pill', 'card']) {
			const bare = html({ shape, surface: 'bare', padding: 'none' });
			assertSane(bare, `bare ${shape}`);
			assert.match(own(bare), /data-surface="bare"/);
			assert.doesNotMatch(own(bare), /style=/);
			assert.match(own(bare), /<section[^>]*aria-label="Floating 1"/);
			// the default surface (given or not) adds nothing: byte-identical to the panel without the prop
			assert.equal(html({ shape, surface: 'default' }), html({ shape }));
			assert.doesNotMatch(html({ shape }), /data-surface/);
			// only the attribute differs from the default render
			assert.equal(bare.replace(' data-surface="bare"', ''), html({ shape, padding: 'none' }));
		}
	});
	test('DataTable maxHeight="viewport" paints short before it measures its top: the unmeasured fallback is 17rem, not 0 (#427)', async () => {
		const { compile } = await import('svelte/compiler');
		const { readFileSync } = await import('node:fs');
		const { css } = compile(readFileSync('src/lib/components/DataTable.svelte', 'utf8'), { generate: 'server', css: 'external', filename: 'DataTable.svelte' });
		const rule = /\.tr-table[^{,]*\[data-viewport\][^{]*\{([^}]*)\}/.exec(css.code)?.[1] ?? '';
		assert.match(rule, /max-height:\s*max\(240px,\s*calc\(100vh - var\(--vt,\s*17rem\) - 16px\)\)/);
		assert.match(rule, /max-height:\s*max\(240px,\s*calc\(100dvh - var\(--vt,\s*17rem\) - 16px\)\)/);
		assert.doesNotMatch(rule, /var\(--vt,\s*0(px)?\)/);
	});
	test('DataTable renders group headers and detail rows on the server', () => {
		const html = mk('DataTableGroup', { mode: 'header', detail: 'always', virtual: false, byFn: false, custom: false, count: 12 });
		assert.match(html, /class="group[^"]*"/);
		assert.match(html, /aria-expanded="true"/);
		assert.match(html, /Oslo/);
		assert.match(html, /notes for item-00/);
		assert.match(mk('DataTableGroup', { mode: 'span', detail: 'expand', virtual: false, byFn: true, custom: false, count: 6 }), /data-gspan="first"/);
	});
	test('DataTable width="fill" renders min-width 100% on the server; EditableText renders its affordance', () => {
		const html = mk('DataTableResize', { host: 'plain', virtual: false, count: 5, wide: false, pagination: false, fill: true, flex: 'ratio' });
		assert.match(html, / table\{[^}]*min-width:100%/); // a nonced first-paint rule: a server-rendered style attribute would be blocked by a strict CSP (#251)
		assert.match(html, /data-fill/);
		assert.doesNotMatch(mk('DataTableResize', { host: 'plain', count: 5, fill: false }), /data-fill/);
		assert.match(mk('EditableText', { value: 'abc', affordance: 'icon' }), /data-affordance="icon"/);
		assert.doesNotMatch(mk('EditableText', { value: 'abc', affordance: 'underline' }), /<svg/);
	});
	test('DataTable pinned columns render sticky cells and their offsets as a first-paint rule, never as inline style (#436)', () => {
		const html = mk('DataTablePinned', { selectable: true, virtual: false, pagination: false, edit: false, fill: false, group: 'none', filters: true, count: 3 });
		const table = html.slice(html.indexOf('class="tr-table'));
		assert.doesNotMatch(table, /\sstyle="/); // a strict CSP blocks style attributes (#251): offsets come from the CSSOM and the nonced rule
		assert.match(table, /data-pinned/);
		// display order: checkbox, # and Name (start), the rest, Status and Act (end)
		const heads = [...table.slice(0, table.indexOf('</tr>')).matchAll(/<th\b[^>]*>/g)].map((m) => m[0]);
		assert.equal(heads.length, 14);
		assert.match(heads[0], /data-pin="start"/);
		assert.match(heads[1], /data-pin="start"/);
		assert.match(heads[2], /data-pin="start"[^>]*data-pin-edge="start"|data-pin-edge="start"[^>]*data-pin="start"/);
		assert.doesNotMatch(heads[3], /data-pin/);
		assert.match(heads[12], /data-pin="end"/);
		assert.match(heads[12], /data-pin-edge="end"/);
		assert.match(heads[13], /data-pin="end"/);
		// the offsets: # after the 40px checkbox, Name after # (60px); Act at the end, Status before Act (90px)
		assert.match(html, /> \.tr-table-wrap > table > \* > tr > \[data-pin\]:nth-child\(2\)\{--pin:40px\}/);
		assert.match(html, /:nth-child\(3\)\{--pin:100px\}/);
		assert.match(html, /:nth-child\(13\)\{--pin:90px\}/);
		assert.match(html, /:nth-child\(14\)\{--pin:0px\}/);
		// without pinned columns: no sticky cells, no offset rules
		const plain = mk('DataTablePinned', { pins: false, selectable: true, count: 3 });
		assert.doesNotMatch(plain, /data-pin|--pin/);
	});
	test('stacked rows (#449): the container query and the explicit table roles render on the server, never as inline style', () => {
		const stack = (over) => mk('TableStack', { kind: 'datatable', hostW: 360, selectable: true, labelled: true, group: 'none', pinned: false, noTitle: false, dir: 'ltr', labels: false, ...over });
		const dt = stack({});
		const root = dt.slice(dt.indexOf('class="tr-table'));
		assert.doesNotMatch(root, /\sstyle="/);
		const id = /data-stack-id="([^"]+)"/.exec(root)[1];
		// the stylesheet: the container on the root, the stacked rules inside `not (min-width: 560px)`, the 44px targets on coarse pointers
		assert.ok(dt.includes(`:is([data-stack-id="${id}"], #\\#) { container: tr-stack-${id} / inline-size; }`), 'the container');
		assert.ok(dt.includes(`@container tr-stack-${id} not (min-width: 560px) {`), 'the query');
		assert.match(dt, /@media \(any-pointer: coarse\) \{[^}]*--tr-control-h: 44px/);
		assert.match(dt, /\[data-stack="hidden"\][^{]*\{ display: none; \}/);
		// roles and headers: a grid of rows, gridcells and column headers, each cell naming its header
		assert.match(root, /<thead[^>]*role="rowgroup"/);
		assert.match(root, /<tbody[^>]*role="rowgroup"/);
		assert.equal((root.match(/<th [^>]*role="columnheader"/g) ?? []).length, 7); // the checkbox and six columns
		assert.match(root, new RegExp(`<th [^>]*id="${id}-h0"[^>]*role="columnheader"[^>]*data-stack="title"`));
		assert.match(root, new RegExp(`<td [^>]*role="gridcell"[^>]*headers="${id}-h4"[^>]*data-stack="hidden"`));
		assert.match(root, new RegExp(`<td [^>]*role="gridcell"[^>]*headers="${id}-h5"[^>]*data-stack="action"`));
		assert.equal((root.match(/<tr [^>]*role="row"/g) ?? []).length, 5);
		// the labels (aria-hidden) and the sort control
		assert.match(root, /<span class="slbl[^"]*" aria-hidden="true">Status<\/span>/);
		assert.doesNotMatch(root, /aria-hidden="true">Updated<\/span>/);
		assert.match(root, /<div class="stackbar[^"]*">/);
		assert.match(root, /aria-hidden="true">Sort by<\/span>/);
		assert.match(root, /aria-label="Sort by"/);
		// French
		assert.match(stack({ labels: true }), /aria-label="Trier par"/);
		// a virtual table never stacks: no roles, no stylesheet, no sort control
		const virt = ssr(builders.TableStack.component, { kind: 'datatable', virtual: true }).body;
		assert.doesNotMatch(virt, /data-stack|@container|stackbar|role="row"/);
		// Table: the same stylesheet keyed on the columns' positions, the labels as generated content that is not read
		const t = stack({ kind: 'table', selectable: false });
		const tid = /data-stack-id="([^"]+)"/.exec(t)[1];
		assert.ok(t.includes(`@container tr-stack-${tid} not (min-width: 560px) {`));
		assert.match(t, /<table[^>]*role="table"/);
		assert.match(t, new RegExp(`<th scope="col" id="${tid}-h1" role="columnheader"`));
		assert.ok(t.includes('> table > tbody > tr > :nth-child(2)::before { content: "Status" / "";'), 'the Status label');
		assert.ok(t.includes('> table > tbody > tr > :nth-child(6) { order: 1;') || /:nth-child\(6\) \{ order: 1;/.test(t), 'Actions ends the title line');
		assert.doesNotMatch(t.slice(t.indexOf('class="wrap')), /\sstyle="/);
		// the row group the Table renders carries its role on the server; app rows get theirs on hydration (documented)
		assert.match(t, /<tbody role="rowgroup"[^>]*>/);
		assert.match(t, /<thead role="rowgroup"[^>]*><tr role="row">/);
		// DataTable body cells: role and headers in the server markup, before any script runs
		assert.equal((root.match(/<td [^>]*role="gridcell"[^>]*headers="[^"]+"/g) ?? []).length, 24);
		assert.equal((root.match(/<td class="chk[^"]*" role="gridcell"/g) ?? []).length, 4);
		// an explicit role from the app is kept
		assert.match(ssr(K.Table, { columns: ['A'], stackBelow: 300, role: 'grid' }).body, /<table role="grid"/);
		assert.match(ssr(K.Table, { columns: ['A'], stackBelow: 300 }).body, /<table role="table"/);
		// the probe that reports the query to the script exists only with stackBelow
		assert.match(root, /<span class="stackprobe[^"]*" aria-hidden="true">/);
		assert.doesNotMatch(virt, /stackprobe/);
		// an invalid threshold renders nothing of it
		for (const stackBelow of [0, -5, Number.NaN, Infinity]) assert.doesNotMatch(ssr(K.Table, { columns: ['A'], stackBelow }).body, /data-stack-id|@container|role="table"/, String(stackBelow));
		// a header is escaped as a CSS string
		const q = ssr(K.Table, { columns: [{ header: 'Name' }, { header: 'Say "hi" \\ \nnow', stackLabel: true }], stackBelow: 400.4 }).body;
		assert.ok(q.includes('content: "Say \\"hi\\" \\\\  now" / "";'), q.slice(q.indexOf('::before'), q.indexOf('::before') + 80));
		assert.ok(q.includes('not (min-width: 400px)'));
		// no columns: the first cell leads
		assert.match(ssr(K.Table, { stackBelow: 300 }).body, /> table > tbody > tr > :first-child \{ order: 0;/);
	});
	test('stacked rows (#449): the roles of the columns, the threshold and the stylesheet helpers', async () => {
		const S = await vite.ssrLoadModule('/src/lib/table-stack.ts');
		assert.deepEqual(S.stackRoles([{ stack: 'action' }, {}, { stack: 'secondary' }]), ['action', 'title', 'secondary']);
		assert.deepEqual(S.stackRoles([{ stack: 'hidden' }, { stack: 'secondary' }]), ['hidden', 'title']);
		assert.deepEqual(S.stackRoles([{ stack: 'secondary' }, { stack: 'title' }]), ['secondary', 'title']);
		assert.deepEqual(S.stackRoles([{ stack: 'action' }, { stack: 'hidden' }]), ['action', 'hidden'], 'no column can lead: none does');
		assert.deepEqual([0.4, 1, 480.6, '480', null, Infinity].map(S.stackWidth), [undefined, 1, 481, undefined, undefined, undefined]);
		assert.equal(S.cssString('a"b\\c\r\nd'), '"a\\"b\\\\c d"');
		const css = S.stackCss({ id: 'x:1', below: 500, table: '> table', cells: { title: [':nth-child(1)'], secondary: [], action: [], hidden: [] } });
		assert.match(css, /container: tr-stack-x1 \/ inline-size/);
		assert.doesNotMatch(css, /order: 1;|order: 3;|display: none;/, 'no rule for a role without cells');
	});
	test('a file browser (Tree + DataTable with drag and drop) renders on the server; the dnd helpers are inert without a DOM', () => {
		const html = mk('Dnd', {});
		assert.match(html, /role="tree"/);
		assert.match(html, /a\.txt/);
		assert.doesNotMatch(html, /data-drop|data-dragging|data-tr-drag-ghost/);
		assert.doesNotThrow(() => K.announceDrop('nothing to announce on the server'));
		assert.equal(K.peekCut(), null);
		K.cutPayload({ type: 't', items: [], label: 'x' }, {});
		assert.equal(K.peekCut().payload.label, 'x');
		K.clearCut();
		assert.equal(K.peekCut(), null);
	});
	test('chart packages render svg on the server', () => {
		for (const n of ['LineChart', 'BarChart', 'DonutChart', 'Sparkline', 'ScatterChart', 'Histogram']) {
			assert.match(mk(n), /<svg/, n);
		}
	});
	test('ScatterChart: a server-rendered point carries a class, its colour is one rule per group', () => {
		const points = Array.from({ length: 50 }, (_, i) => ({ x: i, y: i % 7, group: i % 2 ? 'a' : 'b' }));
		const body = ssr(builders.ScatterChart.component, { points }).body;
		const circles = body.match(/<circle class="pt[^>]*>/g) ?? [];
		assert.equal(circles.length, 50);
		for (const c of circles) { assert.doesNotMatch(c, /fill=|light-dark/); assert.match(c, /class="pt c[01][ "]/); }
		const sv = body.match(/<svg[^>]*data-sv="([^"]+)"/)?.[1];
		assert.ok(sv);
		assert.match(body, new RegExp(`<style>\\[data-sv="${sv}"\\] \\.c0\\{fill:var\\(--trc-s1, light-dark\\([^)]*\\)\\)\\}\\[data-sv="${sv}"\\] \\.c1\\{fill:var\\(--trc-s2`));
	});
	test('charts with onselect render their interactive marks on the server (#241)', () => {
		const onselect = () => {};
		const bar = ssr(builders.BarChart.component, { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }], onselect }).body;
		assert.match(bar, /<path[^>]*class="bar[^"]*act[^>]*role="button"|<path[^>]*role="button"[^>]*class="bar[^"]*act/);
		assert.match(ssr(builders.BarChart.component, { categories: ['a'], series: [{ name: 's', values: [1] }] }).body, /role="img"[^>]*data-cat|data-cat[^>]*role="img"/);
		assert.match(ssr(builders.DonutChart.component, { slices: [{ name: 'a', value: 1 }], onselect }).body, /role="button"/);
		assert.match(ssr(builders.LineChart.component, { x: [1, 2], series: [{ name: 'a', values: [1, 2] }], onselect }).body, /<svg[^>]*class="[^"]*act/);
		assert.match(ssr(builders.ScatterChart.component, { points: [{ x: 1, y: 1 }], onselect }).body, /<svg[^>]*class="[^"]*act/);
		assert.match(ssr(builders.Histogram.component, { values: [1, 2, 3], onselect }).body, /<rect[^>]*class="hit[^"]*act/);
	});
	test('LineChart cursor, x reference lines and axis titles render on the server (#374)', () => {
		const html = ssr(builders.LineChart.component, {
			x: [0, 90, 180, 270, 360], series: [{ name: 'v', values: [0, 1, 0, -1, 0] }], xLabel: 'Angle (°)', yLabel: 'Velocity (m/s)',
			referenceLines: [{ axis: 'x', value: 180, label: 'BDC' }], cursor: 45, cursorReadout: true, cursorInteractive: true
		}).body;
		assertSane(html, 'LineChart #374');
		assert.match(html, /<g class="cursor[^"]*" transform="translate\([\d.]+ 0\)">/);
		assert.match(html, /<circle class="cdot /);
		assert.match(html, /<desc id="(s\d+)-axes">X axis: Angle \(°\)\. Y axis: Velocity \(m\/s\)\.<\/desc>/);
		assert.match(html, /aria-describedby="s\d+-axes"/);
		assert.equal(html.match(/<!--\$s\d+-->/g)?.length, 1, 'the id is the frame\'s: LineChart takes none');
		assert.match(html, /class="reflabel xreflabel[^"]*"[^>]*>BDC</);
		assert.match(html, /class="readout[\s\S]*>0\.5</);
		assert.match(html, /aria-live="polite"/);
		// unset: none of it, and no extra hydration id (a `$props.id()` in LineChart would add a second <!--$sN--> marker and shift the frame's)
		const plain = ssr(builders.LineChart.component, { x: [1, 2], series: [{ name: 'a', values: [1, 2] }] }).body;
		assert.doesNotMatch(plain, /class="cursor|<desc|readout|aria-live|aria-describ|xref|axtitle|\bid=/);
		assert.equal(plain.match(/<!--\$s\d+-->/g)?.length, 1, 'only ChartFrame takes an id');
		assert.doesNotMatch(plain, /<\/svg>(<!--[^>]*-->)*\s/, 'no new text node after the svg');
		assert.doesNotMatch(plain, /\s(<!--[^>]*-->)*<svg/, 'no new text node before the svg');
	});
	test('log scales and axis formatters render on the server', () => {
		const pts = [{ x: 0.1, y: 0.5 }, { x: 10, y: 400 }, { x: 1000, y: 90000 }, { x: -1, y: 5 }, { x: 5, y: 0 }];
		const scatter = ssr(builders.ScatterChart.component, { points: pts, xScale: 'log', yScale: 'log', yFormat: (n) => `${n}u`, xFormat: (n) => `${n}x` }).body;
		assert.match(scatter, />10000u</);
		assert.match(scatter, /<text class="tick[^>]*>1000x</);
		assert.match(scatter, /3 points/);
		assert.match(ssr(builders.ScatterChart.component, { points: [{ x: -1, y: -1 }], xScale: 'log', yScale: 'log' }).body, /0 points/);
		assert.match(ssr(builders.LineChart.component, { x: [1, 2, 3], series: [{ name: 'a', values: [1, 10, 100] }], yScale: 'log', yFormat: (n) => `${n}h` }).body, />100h</);
		assert.match(ssr(builders.BarChart.component, { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }], yFormat: (n) => `${n}h` }).body, /<text class="tick[^>]*>2h</);
	});
	test('DensityChart renders its canvas shell on the server without touching the browser', () => {
		const html = mk('DensityChart', { points: 500, typed: true , labels: false});
		assert.match(html, /<canvas/);
		assert.match(html, /500 points/);
	});
	test('CodeEditor renders a named skeleton placeholder and the Tab hint, and never loads Monaco on the server', () => {
		const html = mk('CodeEditor', { language: 'sql' , labels: false});
		assert.match(html, /role="group"[^>]*aria-label="Code editor"/);
		assert.match(html, /data-ready="false"/);
		assert.match(html, /Loading editor/);
		assert.match(html, /Control plus M/);
		assert.doesNotMatch(html, /monaco-editor/);
	});
	test('CodeBlock renders its text on the server, unhighlighted but complete', () => {
		const html = mk('CodeBlock', { language: 'sql', lineNumbers: true , labels: false});
		assert.doesNotMatch(html, /<pre[^>]*(role="region"|tabindex)/); // #284: the region role and tab stop are added in the browser, once it is known the block scrolls
		assert.match(html, /SELECT id/);
		assert.match(html, /class="no /);
	});
	test('CodeBlock with copy renders the Copy button and a live region on the server; without it neither', () => {
		const html = mk('CodeBlock', { language: 'sql', copy: true , labels: false});
		assert.match(html, /aria-label="Copy code"/);
		assert.match(html, /role="status"/);
		assert.match(html, /SELECT id/);
		assert.doesNotMatch(mk('CodeBlock', { language: 'sql' , labels: false}), /Copy code/);
	});
	test('DiffView renders the whole diff on the server: symbols, numbers and the collapsed regions', () => {
		const html = mk('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'none', toolbar: true , labels: false});
		assert.match(html, /2 changes/);
		assert.match(html, />added:</);
		assert.match(html, />removed:</);
		assert.match(html, /Expand 18 lines/);
		assert.match(html, />500</);
		const split = mk('DiffView', { source: 'text', layout: 'split', granularity: 'char', collapse: false, language: 'none', toolbar: false , labels: false});
		assert.match(split, /data-layout="split"/);
	});
	test('DiffFiles renders every file, the tree and the stats on the server', () => {
		const html = mk('DiffFiles', { source: 'files', layout: 'unified', tree: true , labels: false});
		assert.match(html, /4 files changed/);
		assert.match(html, /role="tree"/);
		assert.match(html, /src\/old-c\.ts/);
		assert.match(html, /0 of 4 viewed/);
	});
	test('MergeView renders the three panes, the conflict actions and the result on the server', () => {
		const html = mk('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'ts', labels: false });
		assert.match(html, /0 of 3 conflicts resolved/);
		assert.match(html, /aria-label="Accept ours \(conflict 1\)"/);
		assert.match(html, /aria-label="Accept base \(conflict 3\)"/);
		assert.match(html, />conflict:</);
		assert.match(html, /&lt;&lt;&lt;&lt;&lt;&lt;&lt; Ours/);
		assert.match(html, /aria-label="Merged src\/greet\.ts"/);
		assert.doesNotMatch(html, /Merge pane/); // the narrow layout needs a measured width, which only the browser has
		const clean = mk('MergeView', { theme: 'dark', narrow: true, sample: 'clean', language: 'none', labels: false });
		assert.match(clean, /No conflicts/);
	});
	test('DiffEditor renders its placeholder on the server', () => {
		const html = mk('DiffEditor', { sideBySide: true, readonly: false, language: 'sql' , labels: false});
		assert.match(html, /aria-label="Diff editor"/);
		assert.match(html, /Loading editor/);
	});
	test('Markdown renders on the server and escapes markup, unsafe links and code', () => {
		const html = mk('Markdown', { sample: 'xss', offset: 2 , labels: false});
		assert.doesNotMatch(html, /<script|<img|href="javascript/i);
		assert.match(html, /&lt;script>/);
		assert.match(html, /href="https:\/\/example\.com"/);
		const code = mk('Markdown', { sample: 'code', offset: 2 , labels: false});
		assert.match(code, /tok-keyword/);
		assert.doesNotMatch(code, /<pre[^>]*(aria-label|tabindex)/);
	});
	test('LogView (#298) renders lines, levels, ANSI classes, the tail and a window of a long log on the server', () => {
		const ansi = ssr(K.LogView, { text: '\u001b[32mok\u001b[0m\n\u001b[31merror: boom\u001b[0m\nwarn: slow\n', lineNumbers: true, maxHeight: 200 }).body;
		assertSane(ansi, 'LogView');
		assert.doesNotMatch(ansi, /\u001b/);
		assert.match(ansi, /class="fg2[^"]*">ok</);
		assert.match(ansi, /data-level="error"/);
		assert.match(ansi, /Error: <\/span>/);
		assert.match(ansi, /Warning: <\/span>/);
		assert.match(ansi, /--tr-log-max:200px/); // first-paint height without a style attribute
		assert.doesNotMatch(ansi, /\sstyle="/);
		assert.match(ansi, /aria-label="Copy log"/);
		const tail = ssr(K.LogView, { text: Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n'), tail: 5, title: 'Build' }).body;
		assert.match(tail, /Show 5 more/);
		assert.match(tail, /25 earlier lines hidden/);
		assert.equal((tail.match(/class="line svelte/g) ?? []).length, 5);
		const long = ssr(K.LogView, { text: Array.from({ length: 5000 }, (_, i) => `line ${i + 1}`).join('\n') }).body;
		assert.match(long, /aria-setsize="5000"/);
		assert.ok((long.match(/class="line svelte/g) ?? []).length < 60, 'only a window of a long log is rendered');
		const fence = ssr(builders.Markdown.component, { text: '```log\nerror: x\n```\n\n```\nplain\n```', plainFences: 'log' }).body;
		assert.equal((fence.match(/class="tr-log/g) ?? []).length, 2);
		assert.doesNotMatch(fence, /<figure class="code/);
	});
	test('Math (#376) renders native MathML on the server: no style attribute, an error state, a label, LTR', () => {
		const inline = mk('Math', { sample: 'kinematics', display: false, label: false, labels: false });
		assertSane(inline, 'Math');
		// outside Markdown, the formula resets the equation counter itself (eqn-root)
		assert.match(inline, /<span class="math eqn-root svelte-[^"]*" dir="ltr">/);
		assert.match(inline, /<math><!--\[--><!--\[-1--><!----><mrow>/);
		assert.match(inline, /<mn class="tml-med-pad">/);
		assert.doesNotMatch(inline, /\sstyle=|\{@html|<span class="tml/);
		const block = mk('Math', { sample: 'aligned', display: true, label: true, labels: false });
		assert.match(block, /class="math block eqn-root svelte-[^"]*"/);
		assert.match(block, /<math display="block" class="tml-display" aria-label="Position after t seconds">/);
		// Temml's fixed styles are scoped classes, so the server's first paint already has them
		assert.match(block, /<mtd class="tml-right tml-s-padding-left-0em tml-s-padding-right-0em">/);
		assert.match(block, /class="tml-s-padding-3pt tml-s-border-1px-solid"/);
		assert.doesNotMatch(block, /\sstyle=|tabindex|role=/); // the scroll region is decided in the browser
		const colored = ssr(builders.Math.component, { tex: '\\color{red}{v} \\colorbox{yellow}{a}' }).body;
		assert.match(colored, /mathcolor="#ff0000"/);
		assert.match(colored, /mathbackground="#ffff00"/i);
		assert.doesNotMatch(colored, /\sstyle=/);
		const bad = mk('Math', { sample: 'invalid', display: false, label: false, labels: true });
		assert.match(bad, /<span class="math error svelte-[^"]*" dir="ltr" title="Unexpected end of input[^"]*">/);
		assert.match(bad, /<span class="tr-visually-hidden">TeX invalide <\/span><code class="svelte-[^"]*">\\frac\{1\}\{<\/code>/);
		assert.doesNotMatch(bad, /<math/);
		// script in the TeX is text, never markup
		const xss = ssr(builders.Math.component, { tex: '\\text{<img src=x onerror=alert(1)>} </mi><script>x</script>' }).body;
		assert.doesNotMatch(xss, /<img|<script|<[^>]*onerror/);
		assert.match(xss, /&lt;img.src=x.onerror=alert\(1\)>/); // shown as text (Temml turns the spaces of \\text into no-break spaces)
		// \label sets no id; automatic numbers are a class the stylesheet counts; \raisebox's length waits for the CSSOM
		const numbered = ssr(builders.Math.component, { tex: '\\begin{equation}x\\label{body}\\end{equation} \\raisebox{0.5em}{y}', display: true }).body;
		assert.doesNotMatch(numbered, /\sid=|\sstyle=|href/);
		assert.match(numbered, /<mtext class="tml-eqn">/);
	});
	test('Markdown math (#376): opt-in $…$ and $$…$$ on the server; the default output is unchanged', () => {
		const on = mk('MarkdownMath', { sample: 'kinematics', math: true });
		assertSane(on, 'MarkdownMath');
		assert.equal((on.match(/<math[ >]/g) ?? []).length, 8);
		assert.equal((on.match(/class="math block md-math/g) ?? []).length, 2);
		assert.doesNotMatch(on, /\sstyle=|<figure class="code|eqn-root/); // in Markdown, the message root counts the equations
		const off = mk('MarkdownMath', { sample: 'kinematics', math: false });
		assert.doesNotMatch(off, /<math/);
		assert.match(off, /A cart starts at \$x_0\$ with speed/);
		const plain = ssr(builders.Markdown.component, { text: 'Price $5 and $10, $x$ \\$' }).body;
		assert.match(plain, /Price \$5 and \$10, \$x\$ \\\$/); // without `math`, dollars and `\$` are text, as before
		const currency = mk('MarkdownMath', { sample: 'currency', math: true });
		assert.equal((currency.match(/<math[ >]/g) ?? []).length, 1);
		assert.match(currency, /Parts cost \$5 and \$10, or \$15 together; /);
	});
	test('CommentThread renders on the server with absolute times, Markdown and no raw HTML', () => {
		const html = mk('CommentThread', { reply: true, events: true, role: true, plain: false, format: 'long', timed: true, avatar: false, slot: false });
		assert.match(html, /<section[^>]*aria-label="Issue 42"/);
		assert.match(html, /<ol class="list/);
		assert.match(html, /<article[^>]*aria-labelledby="[^"]+-a [^"]+-t"/);
		assert.match(html, /<strong>[^]*?export[^]*?<\/strong>/);
		assert.doesNotMatch(html, /<script/);
		assert.match(html, /<time[^>]*title="[^"]*UTC[^"]*"[^>]*datetime="20\d\d-/);
		assert.match(html, /data-intent="success"/);
		assert.match(html, /textarea/);
		const bare = mk('CommentThread', { reply: false, events: false, role: false, plain: true, format: 'narrow', timed: false, avatar: true, slot: true });
		assert.match(bare, /class="plain/);
		assert.doesNotMatch(bare, /<time|textarea/);
	});
	test('ProposalCard renders on the server: a named article with Markdown and its actions', () => {
		const html = mk('ProposalCard', { title: true, busy: false, editable: true, discard: true, actions: true, host: 'none', labels: false });
		assert.match(html, /<article[^>]*aria-labelledby="[^"]+-t"/);
		assert.doesNotMatch(html, /<article[^>]*aria-busy/); // the Post button carries aria-busy, not the card
		assert.match(html, /<strong[^>]*>[^]*?times out[^]*?<\/strong>/);
		for (const name of ['Post', 'Edit', 'Discard', 'Copy']) assert.match(html, new RegExp(`>${name}<`));
		const busy = mk('ProposalCard', { title: false, busy: true, editable: false, discard: false, actions: false, host: 'none', labels: true });
		assert.match(busy, /<article[^>]*aria-label="Action proposée"[^>]*data-busy="true"/);
		assert.match(busy, /<button[^>]*aria-busy="true"[^>]*data-proposal-post/);
		assert.match(busy, /class="spinner/);
		assert.doesNotMatch(busy, />Modifier</);
		assert.doesNotMatch(busy, / disabled=""/); // busy buttons stay focusable
		const listed = mk('ProposalCard', { title: true, busy: false, editable: true, discard: true, actions: false, host: 'comments', labels: false });
		assert.match(listed, /<li class="pc-item[^"]*"><article[^>]*data-tr-proposal-card/);
	});
	test('chat components render on the server', () => {
		const msg = mk('ChatMessage', { role: 'assistant', text: 'rich', streaming: true, typing: true, markdown: undefined, plain: false , labels: false});
		assert.match(msg, /<strong>[^]*?bold[^]*?<\/strong>/);
		assert.match(msg, /aria-busy="true"/);
		assert.match(mk('ChatStatus', { variant: 'error', label: true }), /role="alert"/);
		assert.match(mk('ToolCall', { status: 'failed', name: 'mcp', format: true, details: false, open: false }), /create issue/);
		assert.match(mk('QuestionForm', { set: 'mixed', allowOther: true, skip: true, tabs: false , labels: false}), /Question 1 of 3/);
		assert.match(mk('QuestionForm', { set: 'mixed', allowOther: true, skip: true, tabs: true , labels: false}), /role="tablist"/);
		const multi = mk('QuestionForm', { set: 'batch', allowOther: true, skip: false, tabs: false, labels: false });
		assert.match(multi, /<h3[^>]*>Fix these 3 pull requests\?<\/h3>/);
		assert.match(multi, /<p[^>]*>#12 Add retry<\/p>/);
		assert.match(multi, /<ul[^>]*>[^]*<li>Own branch each<\/li><li>No auto-merge<\/li>/);
		assert.doesNotMatch(multi, / style="/);
		assert.match(mk('ChatComposer', { sendOn: 'enter', busy: false, value: '', actions: false, maxRows: 8, disabled: false }), /textarea/);
		assert.match(mk('ChatThread', { count: 2, streaming: false , labels: false}), /role="log"/);
		const tool = mk('ToolCall', { status: 'awaiting', summary: true, name: 'plain', format: false, details: false, open: false, variant: 'row' });
		assert.match(tool, /Awaiting confirmation/);
		assert.match(tool, /class="summary[^"]*" title="3 rows">3 rows/);
		const skipped = mk('ToolCall', { status: 'skipped', summary: true, name: 'plain', format: false, details: false, open: false, variant: 'row' });
		assert.match(skipped, /Not run/);
		assert.match(skipped, /title="depends on a denied change"/);
		assert.match(mk('MarkdownOverrides', { via: 'thread' }), /data-testid="custom-link"/);
		const split = mk('MarkdownEditor', { preview: 'split', hint: true });
		assert.match(split, /<textarea[^>]*name="body"[^>]*>## Opening hours/);
		assert.match(split, /role="toolbar" aria-label="Formatting, Body"/);
		assert.match(split, /<a href="\/map">/);
		assert.doesNotMatch(split, / style="/);
		const tabbed = mk('MarkdownEditor', { preview: 'tabs', view: 'preview' });
		assert.match(tabbed, /<textarea[^>]*name="body"/);
		assert.match(tabbed, /<h4[^>]*>.*Opening hours/);
		const list = mk('ChatSessions', { archived: true, empty: false, titleRow: true , labels: false});
		assert.match(list, /aria-current="true"/);
		assert.match(list, /Show archived/);
		assert.doesNotMatch(list, /Old experiment/);
		assert.match(list, /Fix the login bug/);
		const timed = mk('ChatSessions', { archived: false, empty: false, titleRow: false, timed: true , labels: false});
		assert.match(timed, /<time[^>]*datetime="[^"]+"[^>]*>[A-Z][a-z]{2} \d+, \d{4}, [^<]+ UTC<\/time>/);
		assert.doesNotMatch(list, /<time/);
		assert.match(mk('ChatSessions', { archived: false, empty: true, titleRow: false , labels: false}), /No conversations/);
	});
});

describe('Accordion native mode', () => {
	test('renders <details><summary> with the open attribute for open ids, a shared name when exclusive, and no region/button markup', () => {
		const html = mk('Accordion', { native: true, multiple: false, open: ['b'] });
		assertSane(html, 'Accordion native');
		assert.equal((html.match(/<details/g) ?? []).length, 3);
		assert.equal((html.match(/<summary/g) ?? []).length, 3);
		assert.equal((html.match(/<details[^>]*\sopen(?=[\s>=])/g) ?? []).length, 1, 'only the open item carries `open`');
		assert.match(html, /<details[^>]*open[^>]*>\s*<summary[^>]*>[\s\S]*?Bravo/);
		const names = [...html.matchAll(/<details[^>]*\bname="([^"]+)"/g)].map((m) => m[1]);
		assert.equal(names.length, 3);
		assert.equal(new Set(names).size, 1);
		assert.ok(!/role="region"|<button/.test(html));
		assert.match(html, /Body a/, 'closed content is in the markup, so find-in-page can reach it');
	});
	test('multiple has no name; a custom name and a rich title snippet are honoured', () => {
		assert.ok(!/<details[^>]*\bname=/.test(mk('Accordion', { native: true, multiple: true, open: [] })));
		assert.match(mk('Accordion', { native: true, multiple: false, open: [], groupName: 'faq' }), /<details[^>]*name="faq"/);
		assert.match(mk('Accordion', { native: true, richTitle: true, open: [] }), /<summary[^>]*>[\s\S]*?<em data-testid="rt-a">Rich a<\/em>/);
	});
	test('disabled items are marked aria-disabled and removed from the tab order', () => {
		assert.match(mk('Accordion', { native: true, multiple: true, open: [], disabledItem: true }), /<summary[^>]*aria-disabled="true"[^>]*tabindex="-1"|<summary[^>]*tabindex="-1"[^>]*aria-disabled="true"/);
	});
});

describe('GridLayout colWidth on the server (#265)', () => {
	const grid = (over) => ssr(builders.GridLayout.component, { ...builders.GridLayout.props(first('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false })), ...over }).body;
	test('a fixed width renders the canvas width as a nonced rule, in its own scroll area, with no style attribute', () => {
		const html = grid({ colWidth: 100, guides: 'edit' });
		assert.match(html, /class="glx[^"]*" data-fixed="true"/);
		assert.match(html, /data-fixed="true"/);
		assert.match(html, /--_cw:calc\(12 \* 100px \+ 11 \* var\(--_gap\)\)/);
		assert.match(html, /--_colw:100px/);
		assert.doesNotMatch(html, /<div class="(glx|gl|tile|probe) [^>]*style=/); // the harness tiles bring their own markup
	});
	test('without colWidth, or when breakpoints leave fewer columns, the grid is fluid', () => {
		assert.match(grid({}), /class="glx[^"]*" data-fixed="false"/);
		assert.doesNotMatch(grid({}), /--_cw/);
		assert.doesNotMatch(grid({ colWidth: 100, breakpoints: { 0: 3 } }), /--_cw/);
	});
});

describe('GridLayout overflow and rest attributes on the server (#280, #281)', () => {
	const grid = (over) => ssr(builders.GridLayout.component, { ...builders.GridLayout.props(first('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false })), ...over }).body;
	test('overflow is a data attribute on the root, with no style attribute', () => {
		const html = grid({ colWidth: 100, overflow: 'container' });
		assert.match(html, /data-overflow="container"/);
		assert.match(grid({ colWidth: 100, overflow: undefined }), /data-overflow="self"/);
		assert.doesNotMatch(html, /<div class="glx[^>]*style=/);
	});
	test('rest attributes land on the outermost element, class merges and the built-in name stays', () => {
		const html = grid({ 'data-testid': 'g', id: 'gid', class: 'extra' });
		assert.match(html, /<div[^>]*class="glx extra[^"]*"/);
		assert.match(html, /<div[^>]*data-testid="g"/);
		assert.match(html, /<div[^>]*id="gid"/);
		assert.match(grid({}), /<div[^>]*aria-label="Dashboard layout"/);
		assert.match(grid({ 'aria-label': 'Mine' }), /aria-label="Mine"/);
		assert.match(grid({ 'aria-label': 'Mine', label: 'Wins' }), /aria-label="Wins"/);
		assert.doesNotMatch(grid({ 'aria-label': 'Mine', label: 'Wins' }), /aria-label="Mine"/);
	});
	test('Dashboard rest props go to its root and gridAttrs to the grid', () => {
		const html = ssr(builders.Dashboard.component, { ...builders.Dashboard.props(first('Dashboard', { mode: 'slots', editing: false, state: 'ok', persist: false })), 'data-testid': 'root', class: 'dbx', gridAttrs: { 'data-testid': 'grid', class: 'gx' }, overflow: 'container', colWidth: 120 }).body;
		assert.match(html, /<div[^>]*class="db dbx[^"]*"[^>]*>/);
		assert.match(html, /<div[^>]*data-testid="root"/);
		assert.match(html, /<div[^>]*class="glx gx[^"]*"/);
		assert.match(html, /<div[^>]*data-testid="grid"/);
	});
});

describe('Scroller, Stat and Prose on the server', () => {
	const base = { theme: 'light', density: 'default', narrow: false };
	test('Scroller renders a named, unfocusable region and no buttons (overflow is only known in the browser)', () => {
		const html = mk('Scroller', { ...base, snap: 'center', controls: true, fade: true, itemWidth: '160px', gap: 4, count: 5, wrapped: false });
		assert.match(html, /role="region"/);
		assert.match(html, /aria-label="Screenshots"/);
		assert.doesNotMatch(html, /tabindex/);
		assert.doesNotMatch(html, /<button/);
		assert.match(html, /data-snap="center"/);
		assert.match(html, /data-overflow="false"/);
		assert.match(html, /\{--_item:160px\}/);
		assert.match(html, /data-gap="4"/);
		assert.equal((html.match(/<img/g) ?? []).length, 5);
	});
	test('Scroller without itemWidth leaves the items at their natural width', () => {
		const html = mk('Scroller', { ...base, theme: 'dark', density: 'compact', narrow: true, snap: 'none', controls: false, fade: false, itemWidth: 'none', gap: 1, count: 1, wrapped: true });
		assert.doesNotMatch(html, /--_item/);
		assert.doesNotMatch(html, /data-fixed/);
		assert.match(html, /<figure/);
	});
	test('Stat renders the value then the label in a plain div without a role', () => {
		const html = mk('Stat', { ...base, content: 'string', tone: 'primary', size: 'lg', align: 'center' });
		assert.match(html, /<div[^>]*class="stat[^"]*"[^>]*data-tone="primary"[^>]*data-size="lg"[^>]*data-align="center"/);
		assert.doesNotMatch(html, /role=/);
		assert.ok(html.indexOf('2,300+') < html.indexOf('songs built in'));
	});
	test('Stat renders a snippet value and children', () => {
		const html = mk('Stat', { ...base, content: 'snippet', tone: 'default', size: 'md', align: 'start' });
		assert.match(html, /2,300<sup>\+<\/sup>/);
		assert.match(html, /songs built in/);
	});
	test('Prose renders its element, size, wrap and max width, and passes children through', () => {
		const html = mk('Prose', { ...base, as: 'article', size: 'lg', maxWidth: '40ch', wrap: true });
		assert.match(html, /<article[^>]*class="prose[^"]*"[^>]*data-size="lg"[^>]*data-wrap="true"[^>]*data-sv="[^"]+"/);
			assert.match(html, /\{max-width:40ch\}/);
		assert.match(html, /<h1>Title<\/h1>/);
		assert.match(html, /<table[ >]/);
		const plain = mk('Prose', { ...base, as: 'div', size: 'md', maxWidth: 'none', wrap: false });
		assert.doesNotMatch(plain, /\{max-width:/);
	});
});

describe('Graph static mode on the server', () => {
	const nodes = [
		{ id: 'a', label: 'Supply-chain review of everything', subtitle: 'Verify it all', x: 0, y: 0, width: 136 },
		{ id: 'b', label: 'Done', x: 0, y: 200, width: 136 }
	];
	const render1 = (props) => ssr(builders.Graph.component, { nodes, edges: [{ id: 'e', from: 'a', to: 'b' }], ...props }).body;
	test('interactive={false} with fit="width" renders the fitted box, no controls and no minimap, before any script runs', () => {
		const html = render1({ interactive: false, fit: 'width', minimap: true });
		assertSane(html, 'static graph');
		assert.match(html, /data-static="true"/);
		assert.doesNotMatch(html, /class="controls[ "]|class="minimap[ "]/);
		// the box height comes from the content (wrapped card included), not the 480px default
		const h = Number(/\[data-sv="[^"]+"\]\{height:(\d+)px/.exec(html)?.[1]);
		assert.ok(h > 200 && h < 480, `height ${h}`);
		assert.match(html, /\.viewport\{transform:translate\(16px, 16px\) scale\(1\)/);  // before measuring, the content is left-aligned: no jump off a narrow screen
	});
	test('the default stays interactive with controls, and a wrapped card carries its taller height', () => {
		const html = render1({});
		assert.match(html, /class="controls[ "]/);
		assert.match(html, /data-static="false"/);
		assert.match(html, /\.node:nth-child\(2\)\{[^}]*height:(?!56px)\d+px/);
	});
	test('a card that the wrapped one above it would cover is already moved, and nothing else is (#387)', () => {
		const top = (html, i) => Number(new RegExp(`\\.node:nth-child\\(${i + 2}\\)\\{[^}]*top:([\\d.]+)px`).exec(html)[1]);
		const tall = Number(/\.node:nth-child\(2\)\{[^}]*height:(\d+)px/.exec(render1({}))[1]);
		const html = render1({ nodes: [nodes[0], { ...nodes[1], y: tall - 4 }] });
		assert.equal(top(html, 1), tall + (tall - 4 - 56)); // the gap that was left below a 56px card
		assert.equal(html, render1({ nodes: [nodes[0], { ...nodes[1], y: tall - 4 }] }), 'the same every time');
		assert.equal(top(render1({ nodes: [nodes[0], { ...nodes[1], y: tall }] }), 1), tall); // touching, not covered
	});
	test('edge kinds of your own and coloured categories have their colours in the first paint (#409)', () => {
		const html = render1({
			nodes: [{ ...nodes[0], category: 0 }, { ...nodes[1], category: 1 }],
			edges: [{ id: 'e', from: 'a', to: 'b', kind: 'parent_of' }, { id: 'f', from: 'b', to: 'a', kind: 'danger' }, { id: 'g', from: 'a', to: 'b', kind: 'zzz' }],
			edgeKinds: { parent_of: { label: 'Parent of', color: 'rgb(1, 2, 3)' } },
			categories: [{ label: 'Person', color: 'rgb(4, 5, 6)' }, 'Place'],
			legend: true
		});
		assert.match(html, /\.edges > g\.edge:nth-of-type\(1\)\{--c:rgb\(1, 2, 3\)\}/);
		assert.doesNotMatch(html, /\.edges > g\.edge:nth-of-type\(2\)\{/); // an intent is coloured by the stylesheet
		assert.match(html, /\.edges > g\.edge:nth-of-type\(3\)\{--c:var\(--trg-s2\)\}/); // the next palette slot after the listed kind
		assert.match(html, /\.node:nth-child\(2\)\{[^}]*--c:rgb\(4, 5, 6\)/);
		// legend: no node-kind rows (every node is coloured), so Person and Place are rows 1 and 2, then the edge kinds
		assert.match(html, /\.legend > \.lg-item:nth-child\(1\) > span\{--c:rgb\(4, 5, 6\)\}/);
		assert.match(html, /\.legend > \.lg-item:nth-child\(2\) > span\{--c:var\(--trg-s2\)\}/);
		assert.match(html, /\.legend > \.lg-item:nth-child\(3\) > span\{--c:rgb\(1, 2, 3\)\}/);
		assert.match(html, />Parent of<\/button>|Parent of\s*<\/button>/);
	});
});

describe('colours from app data cannot restyle the page through the server-rendered stylesheet', () => {
	const EVIL = ['red}body{display:none}x{', 'url(https://example.invalid/leak)', 'rgb(0,0,0);background:url(https://example.invalid/b)', 'var(--x, red}a{b)', 'expression(alert(1))', '#000</style><script>alert(1)</script>'];
	/** the text of every <style> in the output */
	const styles = (html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
	const clean = (html, label) => {
		const css = styles(html);
		assert.doesNotMatch(css, /display:none|example\.invalid|expression|alert|\}body|\}a\{/, `${label}: ${css.slice(0, 400)}`);
		assert.doesNotMatch(html, /<script>alert/, label);
	};
	test('safeColor accepts the colour forms and refuses everything that could end a rule or load a resource', () => {
		for (const c of ['#abc', '#abcd', '#aabbcc', '#aabbcc80', 'rebeccapurple', 'currentColor', 'transparent', 'Canvas', 'rgb(1 2 3)', 'rgba(1, 2, 3, .5)', 'hsl(120deg 50% 50% / 0.4)', 'hsla(1,2%,3%,.4)', 'hwb(0 0% 0%)', 'lab(50% 20 30)', 'lch(50% 20 30)', 'oklab(0.5 0.1 0.1)', 'oklch(60% 0.1 200)', 'color(display-p3 1 0 0)', 'color-mix(in oklch, var(--a) 40%, white)', 'light-dark(#fff, #000)', 'var(--x)', 'var(--tr-primary, #06c)', 'var(--a, var(--b, red))', 'var(--x,)', 'var(--x, )', 'rgb(calc(255 * .5) 0 0)', 'oklch(calc(60% * 1.1) 0.1 200)'])
			assert.equal(K.safeColor(c), c, c);
		assert.equal(K.safeColor('  #abc '), '#abc');
		for (const c of [...EVIL, '#ggg', 'notacolour', 'rgb(1) x(2)', 'rgb(1', 'rgb(1 2 3))', 'red !important', '"red"', "'red'", '@import x', 'image-set(a 1x)', 'rgb(\\75rl(x))', 'var(x)', 'var(--x, red}', 'rgb(1 2 3]', 'rgb([1 2 3)]', 'var(--x, rgb(1 2 3]))', 'rgb(1/*x*/2 3)', '', '  ', null, 42, {}])
			assert.equal(K.safeColor(c), undefined, String(c));
		assert.equal(K.isSafeCssValue('linear-gradient(to right, #fff, #06c)'), true);
		for (const v of ['linear-gradient(red, blue)}a{', 'url(x)', 'linear-gradient(red, blue', 'a;b', 'repeat([a', 'repeat(2, [a b)]', 'a]', '[a)']) assert.equal(K.isSafeCssValue(v), false, v);
		for (const v of ['repeat(2, [a] 1fr [b])', '[full-start] minmax(0, 1fr) [full-end]', 'calc(100% * 2 / 3)']) assert.equal(K.isSafeCssValue(v), true, v);
	});
	test('Graph: node colours, category colours and edge-kind colours (#409)', () => {
		for (const evil of EVIL) {
			const html = ssr(builders.Graph.component, {
				nodes: [{ id: 'a', label: 'A', x: 0, y: 0, color: evil }, { id: 'b', label: 'B', x: 0, y: 200, category: 0 }, { id: 'c', label: 'C', x: 200, y: 200, category: 1, color: evil }],
				edges: [{ id: 'e', from: 'a', to: 'b', kind: 'parent_of' }, { id: 'f', from: 'b', to: 'c', kind: 'owns' }],
				edgeKinds: { parent_of: { label: 'Parent of', color: evil }, owns: { color: 'rgb(1, 2, 3)' } },
				categories: [{ label: 'Person', color: evil }, 'Place'],
				legend: true
			}).body;
			clean(html, `Graph ${evil}`);
			// refused colours count as none: the palette slots and the valid colour take their places
			assert.match(html, /\.edges > g\.edge:nth-of-type\(1\)\{--c:var\(--trg-s1\)\}/);
			assert.match(html, /\.edges > g\.edge:nth-of-type\(2\)\{--c:rgb\(1, 2, 3\)\}/);
			assert.match(html, /\.node:nth-child\(3\)\{[^}]*--c:var\(--trg-s1\)/);
			assert.match(html, /\.node:nth-child\(4\)\{[^}]*--c:var\(--trg-s2\)/);
			assert.doesNotMatch(html, /\.node:nth-child\(2\)\{[^}]*--c:/);
		}
	});
	test('charts: series colours, band colours, ColorScale stops and gradient', () => {
		for (const evil of EVIL) {
			const bar = ssr(builders.BarChart.component, { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2], color: evil }, { name: 't', values: [2, 1], color: 'rgb(1, 2, 3)' }] }).body;
			clean(bar, `BarChart ${evil}`);
			assert.match(styles(bar), /li:nth-child\(1\) \.key\{background:var\(--trc-s1/);
			assert.match(styles(bar), /li:nth-child\(2\) \.key\{background:rgb\(1, 2, 3\)\}/);
			clean(ssr(builders.LineChart.component, { x: [1, 2], series: [{ name: 'a', values: [1, 2], color: evil }, { name: 'b', values: [2, 1] }], band: { lo: [0, 1], hi: [2, 3], color: evil } }).body, `LineChart ${evil}`);
			const donut = ssr(builders.DonutChart.component, { slices: [{ name: 'a', value: 1, color: evil }, { name: 'b', value: 2, color: 'rgb(1, 2, 3)' }] }).body;
			clean(donut, `DonutChart ${evil}`);
			assert.match(donut, /rgb\(1, 2, 3\)/);
			assert.match(donut, /var\(--trc-s1/);
			clean(ssr(builders.ColorScale.component, { low: '0', high: '1', stops: ['#fff', evil, '#000'] }).body, `ColorScale stops ${evil}`);
			clean(ssr(builders.ColorScale.component, { low: '0', high: '1', gradient: `linear-gradient(to right, #fff, ${evil})` }).body, `ColorScale gradient ${evil}`);
		}
		assert.match(ssr(builders.ColorScale.component, { low: '0', high: '1', stops: ['#fff', 'url(x)', '#000'] }).body, /background:linear-gradient\(to right, #fff, #000\)/);
		assert.match(ssr(builders.ColorScale.component, { low: '0', high: '1', gradient: 'linear-gradient(to right, #fff, #06c)' }).body, /background:linear-gradient\(to right, #fff, #06c\)/);
	});
	test('ColorPicker value and a custom ProviderButton palette', () => {
		for (const evil of EVIL) {
			clean(ssr(K.ColorPicker, { value: evil, label: 'Colour' }).body, `ColorPicker ${evil}`);
			const provider = { name: 'Acme', label: 'Sign in with Acme', themes: { light: { bg: evil, fg: evil, border: evil, logo: evil }, dark: { bg: '#000', fg: '#fff' } } };
			for (const theme of ['light', 'auto']) { const r = ssr(K.ProviderButton, { provider, theme }); clean(r.head + r.body, `ProviderButton ${theme} ${evil}`); }
		}
		assert.match(styles(ssr(K.ColorPicker, { value: '#1f5fbf', label: 'Colour' }).body), /\.sw \.col\{background:#1f5fbf\}/);
		const r = ssr(K.ProviderButton, { provider: { name: 'Acme', label: 'Acme', themes: { light: { bg: '#123456', fg: 'url(x)' }, dark: { bg: '#000', fg: '#fff' } } }, theme: 'light' });
		assert.match(styles(r.head + r.body), /--pb-fill:#123456;--pb-stroke:transparent;--pb-text:var\(--tr-on-surface\)/);
	});
	test('a custom ProviderButton font and metrics from configuration: hostile values fall back to the defaults', () => {
		const themes = { light: { bg: '#fff', fg: '#000' }, dark: { bg: '#000', fg: '#fff' } };
		for (const evil of [...EVIL, '1px}body{display:none']) {
			const provider = { name: 'Acme', label: 'Acme', themes, font: evil, radius: evil, gap: evil, padding: [evil, evil], height: evil, logoSize: [evil, evil], iconLogoSize: evil };
			for (const iconOnly of [false, true]) {
				const r = ssr(K.ProviderButton, { provider, iconOnly });
				clean(r.head + r.body, `ProviderButton metrics ${evil}`);
				assert.match(styles(r.head + r.body), /--pb-h:40px;--pb-r:4px;--pb-ps:12px;--pb-pe:12px;--pb-gap:10px;--pb-lw:20px;--pb-lh:20px;--pb-font:500 14px\/20px var\(--tr-font-sans\)/);
			}
		}
		// numbers given as strings (JSON) are not numbers
		assert.match(styles(ssr(K.ProviderButton, { provider: { name: 'Acme', label: 'Acme', themes, height: '44', radius: 'NaN', gap: '8' } }).body), /--pb-h:40px;--pb-r:4px;[^}]*--pb-gap:10px;/);
		for (const n of [Infinity, NaN]) assert.match(styles(ssr(K.ProviderButton, { provider: { name: 'Acme', label: 'Acme', themes, height: n } }).body), /--pb-h:40px;/);
		// valid values, quoted family names included, are kept
		const ok = ssr(K.ProviderButton, { provider: { name: 'Acme', label: 'Acme', themes, font: "600 15px/20px 'Segoe UI Web (West European)', sans-serif", height: 44, radius: 6, gap: 8, padding: [10, 14], logoSize: [24, 30] } });
		assert.match(styles(ok.head + ok.body), /--pb-h:44px;--pb-r:6px;--pb-ps:10px;--pb-pe:14px;--pb-gap:8px;--pb-lw:24px;--pb-lh:30px;--pb-font:600 15px\/20px 'Segoe UI Web \(West European\)', sans-serif/);
		// the built-in providers keep their fonts
		assert.match(styles(ssr(K.ProviderButton, { provider: 'microsoft' }).body), /--pb-font:600 15px\/20px 'Segoe UI', 'Segoe UI Web \(West European\)'/);
		assert.match(styles(ssr(K.ProviderButton, { provider: 'google' }).body), /--pb-font:500 14px\/20px Roboto, 'Helvetica Neue', Arial, var\(--tr-font-sans\)/);
	});
});

describe('FormDialog with derive and rows on the server (#176)', () => {
	const fields = [
		{ name: 'name', type: 'text', label: 'Name' },
		{ name: 'slug', type: 'text', label: 'Slug', derive: (v) => String(v.name ?? '').toLowerCase().replace(/\s+/g, '-') },
		{ name: 'members', type: 'rows', label: 'Members', min: 1, fields: [
			{ name: 'user', type: 'text', label: 'User' },
			{ name: 'handle', type: 'text', label: 'Handle', derive: (r) => `@${r.user ?? ''}` },
			{ name: 'level', type: 'select', label: 'Level', options: [{ value: 'dev', label: 'Developer' }, { value: 'own', label: 'Owner' }] },
			{ name: 'who', type: 'combobox', label: 'Who', options: [{ value: 'a', label: 'Ann' }] }
		] },
		{ name: 'visibility', type: 'select', label: 'Visibility', options: [{ value: 'private', label: 'Private' }] },
		{ name: 'tags', type: 'multiselect', label: 'Tags', options: [{ value: 't', label: 'T' }] },
		{ name: 'archived', type: 'switch', label: 'Archived' },
		{ name: 'when', type: 'date', label: 'When' }
	];
	test('renders closed and open without throwing', () => {
		for (const open of [false, true]) {
			const html = ssr(K.FormDialog, { open, title: 'New project', fields }).body;
			assert.equal(typeof html, 'string');
		}
	});
});

describe('BottomNav and Navbar menuHiddenBelow (#181)', () => {
	const items = [{ label: 'Home', href: '/', icon: 'home', current: true }, { label: 'Cart', href: '/cart', icon: 'cart' }];
	test('BottomNav renders the landmark, aria-current and the media rule on the server', () => {
		const html = ssr(K.BottomNav, { items }).body;
		assert.match(html, /<nav[^>]*aria-label="Primary"/);
		assert.equal((html.match(/aria-current/g) ?? []).length, 1);
		assert.match(html, /@media \(max-width:640px\)/);
		assert.match(html, /--tr-bottomnav-h:calc\(56px \+ env\(safe-area-inset-bottom/);
		assert.match(html, /@media print/);
	});
	test('showBelow accepts a number or a CSS length, and cannot break out of the rule', () => {
		assert.match(ssr(K.BottomNav, { items, showBelow: 480 }).body, /max-width:480px/);
		assert.match(ssr(K.BottomNav, { items, showBelow: '48rem' }).body, /max-width:48rem/);
		assert.doesNotMatch(ssr(K.BottomNav, { items, showBelow: '1px){}body{x:y' }).body, /\}body\{x/);
	});
	test('NARROW_BREAKPOINT is 640 and exported', () => assert.equal(K.NARROW_BREAKPOINT, 640));
	test('Navbar menuHiddenBelow renders the menu and a hide rule (true means 640)', async () => {
		const { createRawSnippet } = await vite.ssrLoadModule('svelte');
		const menu = createRawSnippet(() => ({ render: () => '<nav aria-label="Site"><a href="#a">A</a></nav>' }));
		const html = ssr(K.Navbar, { menu, menuHiddenBelow: true }).body;
		assert.match(html, /<a href="#a">A<\/a>/);
		assert.match(html, /@media \(max-width:640px\)\{header\[data-nb="[^"]+"\] \.tr-nb-xm,/);
	});
});

describe('SplitPane narrow layout on the server (#191)', () => {
	const pane = async (props) => {
		const { createRawSnippet } = await vite.ssrLoadModule('svelte');
		const s = (t) => createRawSnippet(() => ({ render: () => `<div>${t}</div>` }));
		return ssr(K.SplitPane, { first: s('A'), second: s('B'), ...props }).body;
	};
	test('without `narrow` there is no media rule', async () => {
		const html = await pane({});
		assert.doesNotMatch(html, /@media/);
		assert.doesNotMatch(html, /data-sp=/);
	});
	test('stack, first and second emit a media rule at NARROW_BREAKPOINT by default, in the first paint', async () => {
		const stack = await pane({ narrow: 'stack' });
		// the attribute is repeated to out-rank the scoped .split rule whatever the stylesheet order (#247)
		assert.match(stack, /@media \(max-width:640px\)\{\.split(\[data-sp="[^"]+"\])+\{display:flex;flex-direction:column/);
		assert.match(stack, /class="split[^"]*"[^>]*data-sp="/);
		assert.match(await pane({ narrow: 'first' }), /\.pane\.second\{display:none\}/);
		assert.match(await pane({ narrow: 'second' }), /\.pane\.first\{display:none\}/);
	});
	test('stack gives each pane a min-height and narrowSize sets the first pane height, sanitised', async () => {
		const stack = await pane({ narrow: 'stack' });
		assert.match(stack, /\.pane\{flex:1 0 auto;min-height:12rem/);
		assert.doesNotMatch(stack, /\.pane\.first\{/);
		assert.match(await pane({ narrow: 'stack', narrowSize: '60dvh' }), /\.pane\.first\{flex:none;height:60dvh;overflow:auto\}/);
		assert.match(await pane({ narrow: 'stack', narrowSize: 300 }), /height:300px/);
		assert.doesNotMatch(await pane({ narrow: 'stack', narrowSize: '1px;}body{x:y' }), /\}body\{x/);
		assert.doesNotMatch(await pane({ narrow: 'stack', narrowSize: '' }), /\.pane\.first\{/);
	});
	test('breakpoint takes a number or a CSS length and cannot break out of the rule', async () => {
		assert.match(await pane({ narrow: 'stack', breakpoint: 500 }), /max-width:500px/);
		assert.match(await pane({ narrow: 'stack', breakpoint: '40rem' }), /max-width:40rem/);
		assert.doesNotMatch(await pane({ narrow: 'stack', breakpoint: '1px){}body{x:y' }), /\}body\{x/);
	});
});

describe('SplitPane only on the server (#334)', () => {
	const pane = async (props) => {
		const { createRawSnippet } = await vite.ssrLoadModule('svelte');
		const s = (t) => createRawSnippet(() => ({ render: () => `<div>${t}</div>` }));
		return ssr(K.SplitPane, { first: s('A'), second: s('B'), ...props }).body;
	};
	test('only marks the split in the first paint, keeps both panes, and drops the divider, bar and toggle', async () => {
		for (const only of ['first', 'second']) {
			const html = await pane({ only, collapsible: 'first', collapsed: true, collapsedSize: 28 });
			assert.match(html, new RegExp(`class="split[^"]*"[^>]*data-only="${only}"`));
			assert.match(html, />A</);
			assert.match(html, />B</);
			assert.doesNotMatch(html, /role="separator"|class="divider|class="rail|class="toggle|data-collapsed|data-rail/);
			assert.match(html, only === 'first' ? /class="pane second[^"]*"[^>]*inert/ : /class="pane first[^"]*"[^>]*inert/);
		}
	});
	test('only wins over narrow (no media rule) and without it nothing changes', async () => {
		assert.doesNotMatch(await pane({ only: 'first', narrow: 'second' }), /@media|data-sp=/);
		const html = await pane({});
		assert.doesNotMatch(html, /data-only/);
		assert.match(html, /role="separator"/);
	});
});

describe('app-wide narrow breakpoint and SplitPane sizeFrom on the server (#217)', () => {
	const items = [{ label: 'Home', href: '/', icon: 'home', current: true }];
	const s = async (t) => (await vite.ssrLoadModule('svelte')).createRawSnippet(() => ({ render: () => `<div>${t}</div>` }));
	test('configureBreakpoints changes the rendered default of every component, a prop still overrides it, and reset restores 640', async () => {
		try {
			K.configureBreakpoints({ narrow: 768 });
			assert.match(ssr(K.BottomNav, { items }).body, /@media \(max-width:768px\)/);
			assert.match(ssr(K.BottomNav, { items, showBelow: 500 }).body, /max-width:500px/);
			assert.match(ssr(K.SplitPane, { first: await s('A'), second: await s('B'), narrow: 'stack' }).body, /@media \(max-width:768px\)/);
			const menu = (await vite.ssrLoadModule('svelte')).createRawSnippet(() => ({ render: () => '<nav><a href="#a">A</a></nav>' }));
			assert.match(ssr(K.Navbar, { menu, menuHiddenBelow: true }).body, /@media \(max-width:768px\)/);
			const b = ssr(builders.Button.component, builders.Button.props(first('Button', { loading: false, label: true, icon: true, collapse: true })));
			assert.match(b.head + b.body, /@media \(max-width: 767px\)/);
			assert.equal(K.NARROW_BREAKPOINT, 640);
		} finally { K.resetBreakpoints(); }
		assert.match(ssr(K.BottomNav, { items }).body, /@media \(max-width:640px\)/);
	});
	test('configureBreakpoints ignores invalid widths', () => {
		K.configureBreakpoints({ narrow: -1 });
		K.configureBreakpoints({ narrow: NaN });
		K.configureBreakpoints({});
		assert.match(ssr(K.BottomNav, { items }).body, /@media \(max-width:640px\)/);
	});
	test('sizeFrom="second" sizes the second pane by CSS in the server markup', async () => {
		const html = ssr(K.SplitPane, { first: await s('A'), second: await s('B'), sizeFrom: 'second', size: '280px' }).body;
		assert.match(html, /data-sized="second"/);
		assert.match(html, /--size:280px/);
		assert.match(ssr(K.SplitPane, { first: await s('A'), second: await s('B') }).body, /data-sized="first"/);
	});
	test('with no size, defaultSize is the first paint (no 50% flash), in both modes (#219)', async () => {
		for (const sizeFrom of ['second', 'first']) {
			const html = ssr(K.SplitPane, { first: await s('A'), second: await s('B'), sizeFrom, defaultSize: '420px', persist: 'k' }).body;
			assert.match(html, /--size:420px/);
			assert.doesNotMatch(html, /--size:50%/);
		}
		assert.match(ssr(K.SplitPane, { first: await s('A'), second: await s('B') }).body, /--size:50%/);
	});
});

describe('Sidebar collapsible on the server (#192)', () => {
	const items = [{ id: 'a', label: 'Alpha', icon: 'home' }];
	test('the collapse button renders by default and is absent with collapsible={false}', () => {
		assert.match(ssr(K.Sidebar, { items }).body, /aria-label="Collapse sidebar"/);
		assert.doesNotMatch(ssr(K.Sidebar, { items, collapsible: false }).body, /sidebar"/);
		assert.match(ssr(K.Sidebar, { items, collapsible: false }).body, /Alpha/);
	});
});

describe('device store and DesktopOnly on the server (#202)', () => {
	const snip = async (html) => {
		const { createRawSnippet } = await vite.ssrLoadModule('svelte');
		return createRawSnippet(() => ({ render: () => html }));
	};
	test('the store is a desktop with a mouse and never settles on the server', () => {
		assert.equal(K.device.phone, false);
		assert.equal(K.device.narrow, false);
		assert.equal(K.device.coarse, false);
		assert.equal(K.device.touch, false);
		assert.equal(K.device.reducedMotion, false);
		assert.equal(K.device.compactEditing, false);
		assert.equal(K.device.fine, true);
		assert.equal(K.device.hover, true);
		assert.equal(K.device.settled, false);
		K.configureDevice({ phone: '(max-width: 1px)' });
		K.resetDevice();
	});
	test('DesktopOnly with no `when` renders neither the children nor the gate, so a phone never receives the editor markup', async () => {
		const html = ssr(K.DesktopOnly, { children: await snip('<p>EDITOR</p>') }).body;
		assert.doesNotMatch(html, /EDITOR/);
		assert.doesNotMatch(html, /needs a larger screen/);
	});
	test('when={true} renders the message, Copy link and the summary, but not the children, and keeps Share hidden', async () => {
		const html = ssr(K.DesktopOnly, { when: true, what: 'The SQL workbench', children: await snip('<p>EDITOR</p>'), summary: await snip('<pre>select 1</pre>') }).body;
		assert.match(html, /The SQL workbench needs a larger screen/);
		assert.match(html, /Copy link/);
		assert.match(html, /select 1/);
		assert.doesNotMatch(html, /EDITOR/);
		assert.match(html, /<span hidden="">[^]*Share/); // Share is in the markup but hidden until the browser says it can share
	});
	test('a custom title and description replace the wording, and with no summary only the message renders', async () => {
		const html = ssr(K.DesktopOnly, { when: true, title: 'Use a laptop', description: 'Sorry.', children: await snip('<p>EDITOR</p>') }).body;
		assert.match(html, /Use a laptop/);
		assert.match(html, /Sorry\./);
		assert.doesNotMatch(html, /summary|needs a larger screen/);
	});
	test('when={false} renders the children', async () => {
		assert.match(ssr(K.DesktopOnly, { when: false, children: await snip('<p>EDITOR</p>') }).body, /EDITOR/);
	});
});

describe('form() field spreads and issues on the server (#183)', () => {
	const issues = [{ message: 'First problem.' }, { message: 'Second.' }];
	const body = (C, props) => ssr(C, props).body;
	const opts = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
	const hidden = (html, name, value) =>
		assert.match(html, new RegExp(`<input[^>]*type="hidden"[^>]*name="${name}"[^>]*value="${value}"|<input[^>]*name="${name}"[^>]*type="hidden"[^>]*value="${value}"|<input[^>]*name="${name}"[^>]*value="${value}"[^>]*type="hidden"`));

	test('Input and Textarea: spread name/value/type, merged aria-invalid, issue text, no defaultValue attribute', () => {
		for (const [C, tag] of [[K.Input, 'input'], [K.Textarea, 'textarea']]) {
			const html = body(C, { label: 'T', name: 'title', value: 'Hi', defaultValue: 'Hi', 'aria-invalid': 'true' });
			assert.match(html, /name="title"/);
			assert.match(html, /aria-invalid="true"/);
			assert.doesNotMatch(html, /defaultvalue/i);
			const withIssues = body(C, { label: 'T', name: 'title', value: 'Hi', issues });
			assert.match(withIssues, /First problem\. Second\./);
			assert.match(withIssues, /aria-invalid="true"/);
			assert.match(withIssues, new RegExp(`<${tag}[^>]*aria-describedby="[^"]+-msg"`));
			assert.doesNotMatch(body(C, { label: 'T', name: 'title', value: 'Hi' }), /aria-invalid/);
		}
	});
	test('Input renders a numeric spread value', () => {
		const html = body(K.Input, { label: 'N', name: 'n', type: 'number', value: 4 });
		assert.match(html, /type="number"/);
		assert.match(html, /value="4"/);
	});
	test('Checkbox and Switch: spread checked/name, issues', () => {
		for (const C of [K.Checkbox, K.Switch]) {
			const html = body(C, { label: 'Agree', name: 'agree', checked: true, defaultChecked: true, issues });
			assert.match(html, /name="agree"/);
			assert.match(html, /checked/);
			assert.match(html, /aria-invalid="true"/);
			assert.match(html, /First problem\. Second\./);
			assert.doesNotMatch(html, /defaultchecked/i);
		}
	});
	test('Select submits through a hidden input, not the trigger', () => {
		const html = body(K.Select, { options: opts, label: 'R', name: 'role', value: 'b', issues });
		hidden(html, 'role', 'b');
		assert.doesNotMatch(html, /<button[^>]*name="role"/);
		assert.match(html, /aria-invalid="true"/);
		assert.match(html, /First problem\./);
		hidden(body(K.Select, { options: opts, name: 'role' }), 'role', '');
	});
	test('MultiSelect posts one hidden input per value', () => {
		const html = body(K.MultiSelect, { options: opts, label: 'S', name: 'scopes', value: ['a', 'b'], issues });
		hidden(html, 'scopes', 'a');
		hidden(html, 'scopes', 'b');
		assert.match(html, /aria-invalid="true"/);
	});
	test('Combobox hidden input carries the value, the visible input has no name', () => {
		const html = body(K.Combobox, { options: opts, label: 'B', name: 'branch', value: 'a', issues });
		hidden(html, 'branch', 'a');
		assert.match(html, /aria-invalid="true"/);
		assert.equal((html.match(/name="branch"/g) ?? []).length, 1);
	});
	test('grouped options (#253) render server-side and submit the option value through the hidden input', () => {
		const grouped = [{ value: 'n', label: 'None' }, { group: 'Acme', options: opts }, { label: 'Other', options: [{ value: 'c', label: 'Gamma' }] }];
		for (const [C, extra] of [[K.Select, { value: 'c' }], [K.Combobox, { value: 'c' }], [K.MultiSelect, { value: ['a', 'c'] }]]) {
			const html = body(C, { options: grouped, label: 'G', name: 'f', ...extra });
			hidden(html, 'f', Array.isArray(extra.value) ? 'a' : 'c');
			assert.doesNotMatch(html, /\[object Object\]|undefined/);
		}
	});
	test('CheckboxGroup and RadioGroup carry the name on every native input and show issues', () => {
		const cg = body(K.CheckboxGroup, { options: opts, name: 'tags', value: ['a'], issues });
		assert.equal((cg.match(/name="tags"/g) ?? []).length, 2);
		assert.match(cg, /First problem\./);
		const rg = body(K.RadioGroup, { options: opts, name: 'plan', value: 'b', issues });
		assert.equal((rg.match(/name="plan"/g) ?? []).length, 2);
		assert.match(rg, /First problem\./);
		assert.match(rg, /aria-invalid="true"/);
	});
	test('NumberInput, DatePicker, TimePicker, DateTimePicker: hidden input with the committed value and issue text', () => {
		hidden(body(K.NumberInput, { name: 'qty', value: '1234', type: 'number' }), 'qty', '1234');
		hidden(body(K.DatePicker, { name: 'due', value: '2026-03-04', issues }), 'due', '2026-03-04');
		hidden(body(K.TimePicker, { name: 'time', value: '07:08', issues }), 'time', '07:08');
		hidden(body(K.DateTimePicker, { name: 'at', value: '2026-03-04T05:06', issues }), 'at', '2026-03-04T05:06');
		for (const C of [K.NumberInput, K.DatePicker, K.TimePicker, K.DateTimePicker]) {
			assert.match(body(C, { name: 'x', issues }), /First problem\./);
		}
	});
});

describe('MenuButton trigger, Menu header, Card placeholder, tooltips and icons on the server (#190)', () => {
	test('MenuButton trigger renders inside a real button with menu ARIA and the label as its name', () => {
		const html = mk('MenuButton', { trigger: true });
		assert.match(html, /<button[^>]*class="tr-mb-trigger[^"]*"[^>]*>/);
		assert.match(html, /aria-haspopup="menu"/);
		assert.match(html, /aria-expanded="false"/);
		assert.match(html, /aria-label="Actions"/);
		assert.match(html, /data-testid="trig"/);
		assert.doesNotMatch(html, /tr-btn/);
	});
	test('Menu header renders a presentation row with the avatar, label and description, and no focusable element', () => {
		const html = mk('Menu', { header: true });
		const row = /<li[^>]*data-header[^>]*>[\s\S]*?<\/li>/.exec(html)?.[0] ?? '';
		assert.match(row, /role="presentation"/);
		assert.match(row, /Ada Lovelace/);
		assert.match(row, /ada@example\.com/);
		assert.match(row, /class="av/);
		assert.doesNotMatch(row, /<button|<a |tabindex/);
		assert.match(mk('Menu', { header: 'snippet' }), /data-testid="hav"/);
		assert.doesNotMatch(mk('Menu', { header: 'plain' }), /class="hav/);
		assert.doesNotMatch(mk('Menu', {}), /data-header/);
	});
	test('Card mediaPlaceholder renders a sized panel with the image icon; media wins', () => {
		const html = mk('Card', { kind: 'static', placeholder: true });
		assert.match(html, /data-placeholder/);
		assert.match(html, /aspect-ratio:16 \/ 9/);
		assert.match(html, /class="tr-icon /);
		assert.match(mk('Card', { kind: 'static', placeholder: 'cart', aspect: '4 / 3' }), /aspect-ratio:4 \/ 3/);
		assert.doesNotMatch(mk('Card', { kind: 'static', placeholder: true, media: true }), /data-placeholder/);
		assert.doesNotMatch(mk('Card', { kind: 'static' }), /data-placeholder/);
	});
	test('an icon-only Button server-renders its name and no tooltip markup', () => {
		const html = mk('Button', { icon: true, label: false, count: 'none' });
		assert.match(html, /aria-label="Action"/);
		assert.doesNotMatch(html, /role="tooltip"|aria-describedby|title=/);
		assert.match(mk('Button', { icon: true, label: false, tooltip: 'Add', count: 'none' }), /aria-label="Action"/);
	});
	test('the new icons render, and select is the same glyph as checkbox-multiple', () => {
		const body = (name) => ssr(K.Icon, { name }).body;
		for (const n of ['checkbox-multiple', 'cart-plus', 'select']) assert.match(body(n), /<svg[^>]*viewBox="0 0 16 16"/);
		assert.equal(body('select'), body('checkbox-multiple'));
		assert.notEqual(body('cart-plus'), body('cart'));
	});
});

// #208: app plumbing is inert on the server.
describe('app plumbing on the server (#208)', () => {
	test('prefs and urlState fall back to defaults without a window', async () => {
		assert.deepEqual(K.readPrefs(), {});
		assert.equal(K.writePrefs({ theme: 'dark' }), false);
		K.applyPrefs({ theme: 'dark' });
		assert.deepEqual(K.restorePrefs(), {});
		assert.match(K.prefsInitScript('k'), /localStorage\.getItem\("k"\)/);
		const s = K.urlState({ q: 'd', n: 1 });
		assert.equal(s.values.q, 'd');
		s.set({ q: 'e' });
		s.flush();
		s.reset();
		s.reload();
		const g = K.urlState({ q: '', sel: [] }, { url: () => new URL('http://x/?q=a&sel=1&sel=2'), debounce: 0, replace: () => {} });
		assert.deepEqual(g.values, { q: 'a', sel: ['1', '2'] });
		g.set({ q: 'b', sel: [] });
		assert.deepEqual(g.values, { q: 'b', sel: [] });
		// with a url but neither a replace callback nor a history, a write is a no-op
		const h = K.urlState({ q: '' }, { url: () => new URL('http://x/'), debounce: 0 });
		h.set({ q: 'z' });
		assert.equal(h.values.q, 'z');
	});
	test('the clipboard helpers return false and an unknown icon name renders an empty svg', async () => {
		assert.equal(await K.writeClipboard('x'), false);
		assert.equal(await K.shareOrCopy({ url: 'u' }), 'failed');
		K.registerIcons({ ssrdataset: { path: '<path d="M0 0"/>' } });
		assert.match(ssr(K.Icon, { name: 'ssrdataset' }).body, /<path d="M0 0"\/>/);
		K.unregisterIcons('ssrdataset');
		assert.match(ssr(K.Icon, { name: 'ssrdataset' }).body, /<svg/);
	});
	test('Shell with persistPrefs and touchTargets renders', () => {
		assert.match(mk('Shell', { persistPrefs: true, touchTargets: true }), /<main/);
	});
});

describe('Page, PageHeader, IconTile and ItemList on the server (#203, #206)', () => {
	test('Page renders the header, heading with data-testid and a body; fill is reflected', () => {
		const html = mk('Page', { icon: true, subtitle: true, meta: true, actions: true, toolbar: true, compact: false, fill: false, level: 'none', inset: 'none' });
		assert.match(html, /<header[^>]*class="ph[^"]*"/);
		assert.match(html, /<h1[^>]*data-testid="page-title"[^>]*>Datasets(<!---->)?<\/h1>/);
		assert.match(html, /class="tile/);
		assert.match(html, /acme \/ main/);
		assert.match(html, /data-fill="false"/);
		assert.match(mk('Page', { fill: true }), /data-fill="true"/);
		assert.match(mk('Page', { level: 2 }), /<h2/);
	});
	test('compact PageHeader drops the subtitle and uses the small tile', () => {
		const html = mk('PageHeader', { compact: true, icon: true, subtitle: true, toolbar: true });
		assert.doesNotMatch(html, /class="sub[ "]/);
		assert.match(html, /data-size="sm"/);
		assert.match(html, /data-compact="true"/);
	});
	test('ItemList link rows keep actions outside the link and nest nothing', () => {
		const html = mk('ItemList', { href: 'all', onselect: false, rich: true, meta: true, actions: true, count: 3, empty: 'none' });
		const rows = html.match(/<li[\s\S]*?<\/li>/g);
		assert.equal(rows.length, 3);
		for (const r of rows) {
			const a = /<a[\s\S]*?<\/a>/.exec(r)[0];
			assert.doesNotMatch(a.slice(2), /<a |<button/);
			assert.match(r, /<span class="acts[^"]*"[\s\S]*<button/);
		}
	});
	test('headerAttrs / bodyAttrs, rowAttrs / linkAttrs, DesktopOnly attrs and Input mono render on the server (#211)', () => {
		const page = mk('Page', { attrs: true });
		assert.match(page, /<header[^>]*data-testid="hdr"/);
		assert.match(page, /<div data-testid="bdy" class="body extra/);
		assert.match(mk('PageHeader', { attrs: true }), /<header[^>]*class="ph extra/);
		const list = mk('ItemList', { href: 'all', onselect: false, count: 3, attrs: true });
		assert.match(list, /<li[^>]*data-testid="row-r1"/);
		assert.match(list, /<a[^>]*data-testid="link-r1"/);
		assert.doesNotMatch(list, /row-r3/);
		assert.match(mk('DesktopOnly', { gate: 'on', attrs: true }), /data-testid="gate"[\s\S]*data-testid="copy"[\s\S]*data-testid="share"/);
		assert.match(ssr(K.Input, { mono: true, 'aria-label': 'x' }).body, /<input spellcheck="false"[^>]*class="[^"]*\bmono\b[^"]*"/);
		assert.doesNotMatch(ssr(K.Input, { 'aria-label': 'x' }).body, /class="[^"]*\bmono\b[^"]*"/);
	});
	test('ItemList: button rows, static rows, undefined href and the empty states', () => {
		assert.match(mk('ItemList', { href: false, onselect: true, count: 2, empty: 'none' }), /<button[^>]*class="main/);
		const stat = mk('ItemList', { href: false, onselect: false, count: 2, empty: 'none' });
		assert.doesNotMatch(stat, /<a |<button/);
		assert.match(stat, /data-interactive="false"/);
		const some = mk('ItemList', { href: 'some', onselect: false, count: 3, empty: 'none' });
		assert.equal((some.match(/<a /g) ?? []).length, 2);
		assert.match(mk('ItemList', { count: 0, empty: 'text' }), /<p class="empty[^"]*"[^>]*>(<!--\[0-->)?Nothing open\./);
		assert.match(mk('ItemList', { count: 0, empty: 'snippet' }), /data-testid="empty"/);
		assert.doesNotMatch(mk('ItemList', { count: 0, empty: 'none' }), /class="empty/);
	});
	test('IconTile is decorative', () => {
		assert.match(mk('IconTile', { size: 'sm' }), /aria-hidden="true"/);
	});
});

describe('accent, data types and small primitives (#187, #204, #205)', () => {
	test('intent="accent" is carried to the markup', () => {
		assert.match(mk('Badge', { intent: 'accent', dot: true }), /data-intent="accent"/);
		assert.match(mk('Button', { intent: 'accent', variant: 'filled', label: true }), /data-intent="accent"/);
		assert.match(mk('Callout', { intent: 'accent' }), /data-intent="accent"/);
	});
	test('Badge status maps the word to an intent and is its own label', () => {
		const html = mk('Badge', { status: 'failed', intent: 'none', dot: true, bare: true });
		assert.match(html, /data-intent="danger"/);
		assert.match(html, /class="dot[ "]/);
		assert.match(html, />failed</);
		assert.match(mk('Badge', { status: 'whatever', intent: 'none', dot: true }), /data-intent="neutral"/);
	});
	test('Text mono and numeric', () => {
		const html = mk('Text', { mono: true, numeric: true });
		assert.match(html, /data-mono/);
		assert.match(html, /data-numeric/);
		assert.doesNotMatch(mk('Text', { mono: false, numeric: false }), /data-mono|data-numeric/);
	});
	test('Text wrap anywhere and Breadcrumbs labels', () => {
		assert.match(mk('Text', { wrap: 'anywhere' }), /data-wrap="anywhere"/);
		assert.doesNotMatch(mk('Text', { wrap: 'normal' }), /data-wrap/);
		const bc = mk('Breadcrumbs', { count: 7, max: 3, labels: true });
		assert.match(bc, /<nav aria-label="Fil d’Ariane"/);
		assert.match(bc, /Afficher le chemin/);
		assert.match(mk('Breadcrumbs', { count: 7, max: 3, labels: false }), /<nav aria-label="Breadcrumb"[\s\S]*Show hidden path/);
	});
	test('Breadcrumbs current and trailing (#276)', () => {
		assert.match(mk('Breadcrumbs', { count: 3, max: 5, hrefs: true }), /aria-current="page"/);
		const anc = mk('Breadcrumbs', { count: 3, max: 5, hrefs: true, current: false });
		assert.doesNotMatch(anc, /aria-current/);
		assert.doesNotMatch(anc, /class="cur"/);
		assert.equal((anc.match(/<a /g) ?? []).length, 3);
		const trail = mk('Breadcrumbs', { count: 2, max: 5, hrefs: true, current: false, trailing: true });
		assert.match(trail, /<a href="#p1"[^>]*>Page 2<\/a>(<!--[^>]*-->)*<svg[^>]*aria-hidden="true"/);
		assert.doesNotMatch(trail, /<a [^>]*>[^<]*<svg/);
	});
	test('Button count is part of the accessible name', () => {
		assert.match(mk('Button', { icon: true, label: false, count: 120 }), /aria-label="Action, 99\+"/);
		assert.match(mk('Button', { icon: true, label: false, count: 3 }), /class="count[ "][^>]*>3</);
		assert.doesNotMatch(mk('Button', { icon: true, label: false, count: 0 }), /class="count[ "]/);
		assert.match(mk('Button', { icon: true, label: true, count: 2 }), /tr-visually-hidden[^>]*>, 2</);
	});
	test('TypeGlyph and kinds', () => {
		const html = mk('TypeGlyph', { kind: 'number', type: 'none', label: 'none', size: 16 });
		assert.match(html, /role="img"/);
		assert.match(html, /aria-label="number"/);
		assert.match(html, /data-kind="number"/); // the colour is the kind's token from the scoped stylesheet
		assert.match(mk('TypeGlyph', { type: 'timestamptz', label: true, size: 16 }), /data-kind="datetime"[^>]*>.*timestamptz/s);
		assert.equal(K.kindOfType('varchar(20)'), 'string');
		assert.equal(K.kindColor('number'), 'var(--tr-type-number)');
		assert.equal(K.kindOfValue(null), undefined);
		assert.equal(K.kindOfValue([1, 2]), 'vector');
	});
	test('CommandPaletteTrigger renders the placeholder and shortcut', () => {
		const html = mk('CommandPaletteTrigger', { placeholder: true, shortcut: 'mod+k' });
		assert.match(html, /Find anything/);
		assert.match(html, /aria-haspopup="dialog"/);
		assert.match(html, /<kbd/);
		assert.doesNotMatch(mk('CommandPaletteTrigger', { shortcut: 'none' }), /<kbd/);
	});
	test('Combobox showDetail shows the selected option description and the unknown flag', () => {
		assert.match(mk('Combobox', { showDetail: true, value: 'a', label: true }), /id="[^"]*-detail"[^>]*>First</);
		assert.doesNotMatch(mk('Combobox', { showDetail: false, value: 'a', label: true }), /-detail/);
		assert.match(ssr(K.Combobox, { options: [{ value: 'a', label: 'A' }], value: 'zz', allowCustom: true, showDetail: true }).body, /data-unknown[^>]*>Not in the list</);
	});
	test('DataTable header shows the data-type glyph', () => {
		const html = mk('DataTableHeader', { mode: 'types' });
		assert.match(html, /class="hico[^"]*"[^>]*title="string"/);
	});
});

describe('BottomSheet and useVisualViewport (#215)', () => {
	let children;
	before(async () => { children = (await vite.ssrLoadModule('/src/harness/kit.ts')).html('<p>Body</p>'); });
	test('renders at the initial snap without JavaScript, with the handle wired up', () => {
		const html = ssr(K.BottomSheet, { children, snap: 1, label: 'Chat' }).body;
		assert.match(html, /<section[^>]*aria-label="Chat"/);
		assert.match(html, /--h:\s*calc\(var\(--avail\) \* 0\.5\)/);
		assert.match(html, /<button[^>]*aria-expanded="true"[^>]*aria-controls="[^"]+-body"/);
		assert.match(html, /<div class="body[^"]*" id="[^"]+-body">/);
		assertSane(html, 'BottomSheet');
	});
	test('the peek is px, an out-of-range snap clamps, and the handle is collapsed at the first snap', () => {
		assert.match(ssr(K.BottomSheet, { children, snap: 0 }).body, /--h:\s*min\(120px, var\(--avail\)\)/);
		assert.match(ssr(K.BottomSheet, { children, snap: 0 }).body, /aria-expanded="false"/);
		assert.match(ssr(K.BottomSheet, { children, snaps: [80, '30%'], snap: 5 }).body, /--h:\s*calc\(var\(--avail\) \* 0\.3\)/);
	});
	test('useVisualViewport does nothing on the server', () => {
		const release = K.useVisualViewport();
		release();
		release.destroy();
	});
});

describe('ResponsivePanel and MenuItem links on the server (#304)', () => {
	let children;
	before(async () => { children = (await vite.ssrLoadModule('/src/harness/kit.ts')).html('<p>Body</p>'); });
	test('renders the side panel with the sheet media rule and the snap height, so the first paint is right on any device', () => {
		const html = ssr(K.ResponsivePanel, { children, snap: 1, snaps: [76, '50%', '90%'], label: 'Layers' }).body;
		assert.match(html, /<section[^>]*aria-label="Layers"/);
		assert.match(html, /<section[^>]*data-side="left"/);
		assert.match(html, /--w:360px/);
		assert.match(html, /--h:calc\(var\(--avail\) \* 0\.5\)/);
		assert.match(html, /@media \(max-width:640px\)\{\[data-sv="[^"]+"\]\[data-sv="[^"]+"\]\{position:fixed/);
		assert.match(html, />\.handle\{display:block\}/);
		assert.match(html, /<button[^>]*aria-expanded="true"[^>]*aria-controls="[^"]+-body"/);
		assert.doesNotMatch(html, /style="/);
		assertSane(html, 'ResponsivePanel');
	});
	test('sheetBelow, side, width and the default labels; a hostile length cannot end the rule', () => {
		assert.match(ssr(K.ResponsivePanel, { children, sheetBelow: 900 }).body, /max-width:900px/);
		assert.match(ssr(K.ResponsivePanel, { children, sheetBelow: '48rem' }).body, /max-width:48rem/);
		assert.doesNotMatch(ssr(K.ResponsivePanel, { children, sheetBelow: '1px){}body{x:y' }).body, /\}body\{x/);
		const html = ssr(K.ResponsivePanel, { children, side: 'right', width: '22rem', snap: 9 }).body;
		assert.match(html, /data-side="right"/);
		assert.match(html, /--w:22rem/);
		assert.match(html, /--h:calc\(var\(--avail\) \* 1\)/);
		assert.match(html, /aria-label="Panel"/);
		assert.match(html, /aria-label="Resize panel"/);
	});
	test('resizable (#437): a separator gated to the side panel by the complement of the sheet query, no inline style; without it the markup is as before', () => {
		const plain = ssr(K.ResponsivePanel, { children, width: '320px' }).body;
		assert.doesNotMatch(plain, /role="separator"|data-resizing|not all and|class="edge/);
		const html = ssr(K.ResponsivePanel, { children, resizable: true, width: 300, minWidth: '10rem', persist: 'k', label: 'Layers' }).body;
		assert.match(html, /--w:300px/);
		const sep = html.match(/<div[^>]*role="separator"[^>]*>/)?.[0];
		assert.ok(sep, 'a separator');
		assert.match(sep, /aria-orientation="vertical"/);
		assert.doesNotMatch(sep, /tabindex/); // focusable once it is measured, after mount
		assert.match(sep, /aria-label="Resize panel"/);
		assert.doesNotMatch(sep, /aria-valuenow/); // measured after mount
		assert.match(html, /@media not all and \(max-width:640px\)\{\[data-sv="[^"]+"\]\[data-sv="[^"]+"\]\{overflow:visible\}[^}]*\[data-side="left"\]\{border-right:0;border-inline-end:1px solid var\(--tr-outline-variant\)\}[^}]*>\.edge\{display:block\}\}/);
		assert.match(html, /@media \(max-width:640px\)\{/); // the sheet rule is still there, unchanged
		assert.doesNotMatch(html, /style="/);
		assert.doesNotMatch(html, /data-resizing/);
		assertSane(html, 'ResponsivePanel resizable');
		const right = ssr(K.ResponsivePanel, { children, resizable: true, side: 'right', handleLabel: 'Resize layers', labels: { resize: 'x' } }).body;
		assert.match(right, /\[data-side="right"\]\{border-left:0;border-inline-start:1px solid/);
		assert.match(right, /role="separator"[^>]*aria-label="Resize layers"/);
		// a breakpoint that is not a length: no sheet, so the separator's rule is not gated by it
		const odd = ssr(K.ResponsivePanel, { children, resizable: true, sheetBelow: 'wide' }).body;
		assert.match(odd, /<style[^>]*>\[data-sv="[^"]+"\]\[data-sv="[^"]+"\]\{overflow:visible\}/);
		assert.doesNotMatch(odd, /not all and/);
	});
	test('a Menu link item renders target, the default rel and the new-tab hint', () => {
		const html = ssr(K.Menu, { items: [{ label: 'Directions', href: 'https://maps.example/dir', target: '_blank' }, { label: 'Help', href: '/help', rel: 'help' }] }).body;
		assert.match(html, /<a href="https:\/\/maps\.example\/dir" target="_blank" rel="noopener noreferrer"/);
		assert.match(html, /Directions(<!--[^>]*-->)?<span class="tr-visually-hidden[^"]*"> \(opens in new tab\)<\/span>/);
		assert.match(html, /<a href="\/help" rel="help"/);
		assert.doesNotMatch(html, /<a href="\/help"[^>]*target=/);
	});
	test('a ContextMenu with no children renders nothing (#307)', () => {
		const html = ssr(K.ContextMenu, { items: [{ label: 'One' }], longPress: true }).body;
		assert.doesNotMatch(html, /class="cm"/);
		assert.doesNotMatch(html, /role="menu"/);
	});
	test('a ContextMenu renders only its content until opened', () => {
		const html = ssr(K.ContextMenu, { children, items: [{ label: 'One' }], longPress: true }).body;
		assert.match(html, /<p>Body<\/p>/);
		assert.doesNotMatch(html, /role="menu"/);
	});
});

describe('Timeline timeWidth on the server (#218)', () => {
	test('timeWidth becomes the column variable: a length, px for a number, fit-content for auto, none by default', () => {
		assert.match(mk('Timeline', { count: 2, timeWidth: '140px' }), /\{--tl-time:140px\}/);
		assert.match(mk('Timeline', { count: 2, timeWidth: 120 }), /--tl-time:120px/);
		assert.match(mk('Timeline', { count: 2, timeWidth: 'auto' }), /--tl-time:fit-content\(50%\)/);
		assert.doesNotMatch(mk('Timeline', { count: 2, timeWidth: 'none' }), /--tl-time/);
	});
});

describe('PageHeader inset on the server (#218)', () => {
	test('inset is reflected on the header and passed through Page', () => {
		assert.match(mk('PageHeader', { inset: 'zero' }), /<header[^>]*data-inset="none"/);
		assert.match(mk('PageHeader', { inset: 'sm' }), /data-inset="sm"/);
		assert.match(mk('PageHeader', { inset: 'none' }), /data-inset="md"/);
		assert.match(mk('Page', { inset: 'zero' }), /<header[^>]*data-inset="none"/);
	});
});

describe('Tabs icon-only and overflow menu on the server (#218)', () => {
	test('iconOnly hides the label of icon tabs only; collapseLabelBelow adds a media rule; menu renders every tab and a hidden More button', () => {
		const icon = mk('Tabs', { variant: 'line', icons: true, iconOnly: true, count: 2 });
		assert.match(icon, /<span class="lbl tr-visually-hidden[^"]*">Tab A<\/span>/);
		assert.match(icon, /data-icon-only="true"/);
		assert.doesNotMatch(mk('Tabs', { variant: 'line', icons: false, iconOnly: true, overflow: 'none', count: 2 }), /lbl tr-visually-hidden/);
		const t = ssr(builders.Tabs.component, builders.Tabs.props(first('Tabs', { variant: 'line', icons: true, collapse: true, overflow: 'none', count: 2 })));
		assert.match(t.head, /@media \(max-width: 639px\)/);
		assert.match(t.body, /data-collapse=/);
		const menu = mk('Tabs', { variant: 'pill', overflow: 'menu', count: 4, labels: false });
		assert.match(menu, /class="bar/);
		assert.match(menu, /<div class="more[^"]*" hidden/);
		assert.equal((menu.match(/role="tab"/g) ?? []).length, 4);
		assert.match(menu, /aria-label="More tabs"/);
		assert.doesNotMatch(mk('Tabs', { variant: 'document', overflow: 'menu', count: 2 }), /More tabs/);
	});
});

describe('Toolbar overflow on the server (#218)', () => {
	test('wrap renders no menu; scroll and menu are reflected, menu has a hidden More button and all items', () => {
		assert.match(mk('Toolbar', { overflow: 'wrap', many: true }), /data-overflow="wrap"/);
		assert.doesNotMatch(mk('Toolbar', { overflow: 'wrap', many: true }), /More actions/);
		assert.match(mk('Toolbar', { overflow: 'scroll' }), /data-overflow="scroll"/);
		const html = mk('Toolbar', { overflow: 'menu', many: true });
		assert.match(html, /data-overflow="menu"/);
		assert.match(html, /<div class="more[^"]*" hidden[^>]*>/);
		assert.match(html, /aria-label="More actions"/);
		assert.match(html, /Pinned/);
		assert.match(html, /data-menu-label="Toggle bold"/);
		assert.match(mk('Toolbar', { overflow: 'menu', orientation: 'vertical' }), /data-overflow="wrap"/);
	});
});

describe('custom chip colours (#224)', () => {
	test('Tag, ToggleChip and ChipGroup render the colour as inline variables on the server', () => {
		const tag = mk('Tag', { color: '#e11d48' });
		assert.match(tag, /<span[^>]*data-color/);
			assert.match(tag, /\{--chip-c:#e11d48;--chip-tint:light-dark\(#[0-9a-f]{6},#[0-9a-f]{6}\)/);
		assert.match(mk('ToggleChip', { color: '#0ea5e9', pressed: true }), /\{--chip-c:#0ea5e9;[^}]*--chip-on:#000000/);
		const group = mk('ChipGroup', { color: '#7c3aed', optionColor: '#e11d48' });
		assert.match(group, /--chip-c:#e11d48/);
		assert.match(group, /--chip-c:#7c3aed/);
		assertSane(tag, 'Tag colour');
	});
	test('anything that is not a hex colour renders no style and no data-color', () => {
		for (const color of ['red', 'url(x)', '#fff;background:red', '#12']) {
			const html = mk('Tag', { color });
			assert.doesNotMatch(html, /data-color|--chip-/);
		}
	});
});

describe('Heading size, Tag actions and soft disabled Button (#252, #254, #248)', () => {
	test('Heading levels 3 to 6 default to compact sizes, an explicit size wins', () => {
		const sizes = [1, 2, 3, 4, 5, 6].map((level) => /data-size="(\w+)"/.exec(mk('Heading', { level, size: 'none' }))[1]);
		assert.deepEqual(sizes, ['4xl', '3xl', 'xl', 'lg', 'md', 'sm']);
		assert.match(mk('Heading', { level: 3, size: 'sm' }), /<h3[^>]*data-size="sm"/);
	});
	test('Tag renders actions as labelled sibling buttons next to a link or button', () => {
		for (const over of [{ href: true }, { clickable: true }, {}]) {
			const html = mk('Tag', { actions: 'pressed', removable: true, ...over });
			assert.match(html, /aria-labelledby="[^"]+-a0 [^"]+-t"/);
			assert.match(html, /aria-pressed="true"/);
			assert.match(html, /<button[^>]*aria-label="Add"[^>]*disabled|<button[^>]*disabled[^>]*aria-label="Add"/);
			assert.doesNotMatch(html, /<(a|button)[^>]*class="main[^>]*>(?:(?!<\/(a|button)>).)*<button/s);
			assertSane(html, 'Tag actions');
		}
		assert.match(mk('Tag', { href: true }), /<a[^>]*class="main[^>]*href="#tag"/);
	});
	test('a soft disabled Button renders aria-disabled and no disabled attribute, a link has no href', () => {
		const props = { href: false, count: 'none', anchor: 'none', label: true };
		const btn = mk('Button', { ...props, disabled: true, reason: 'Busy' });
		assert.match(btn, /<button[^>]*aria-disabled="true"/);
		assert.doesNotMatch(btn.replace(/<style[\s\S]*?<\/style>/g, ''), /<button[^>]* disabled[ >=]/);
		assert.match(mk('Button', { ...props, disabled: true, focusable: true }), /aria-disabled="true"/);
		assert.doesNotMatch(mk('Button', { ...props, disabled: true }), /aria-disabled/);
		const link = mk('Button', { ...props, href: true, disabled: true, reason: 'No' });
		assert.match(link, /<a[^>]*role="link"[^>]*tabindex="0"|<a[^>]*tabindex="0"[^>]*role="link"/);
		assert.doesNotMatch(link, /<a[^>]*href=/);
		assertSane(link, 'soft link');
		for (const mode of ['form', 'tooltip', 'link']) assertSane(mk('SoftButton', { mode }), mode);
	});
});

describe('Button variant fab (#224)', () => {
	test('renders a round icon-only button without its children and keeps the accessible name', () => {
		const html = mk('Button', { variant: 'fab', icon: true, label: false, href: false, count: 'none', anchor: 'none' });
		assert.match(html, /<button[^>]*data-variant="fab"[^>]*data-icon-only="true"/);
		assert.match(html, /aria-label="Action"/);
		const withKids = mk('Button', { variant: 'fab', icon: true, label: true, href: false, count: 'none', anchor: 'none' });
		assert.doesNotMatch(withKids, /class="label"/);
		assertSane(html, 'fab');
	});
});

describe('RelativeTime and TextDiff (#224)', () => {
	const T = Date.UTC(2026, 10, 14, 9, 30), NOW = Date.UTC(2026, 10, 17, 9, 30);
	test('with now, the server renders the relative text, datetime and a stable UTC title', () => {
		const html = ssr(K.RelativeTime, { value: T, now: NOW, locale: 'en-US' }).body;
		assert.match(html, /<time[^>]*title="Nov 14, 2026, 09:30 AM UTC"[^>]*datetime="2026-11-14T09:30:00\.000Z"[^>]*>3 days ago<\/time>/);
		assertSane(html, 'RelativeTime');
	});
	test('without now, the server text is the stable absolute time and does not depend on the clock', () => {
		const realNow = Date.now;
		try {
			Date.now = () => NOW;
			const a = ssr(K.RelativeTime, { value: T }).body;
			Date.now = () => NOW + 365 * 86400_000;
			const b = ssr(K.RelativeTime, { value: T }).body;
			assert.equal(a, b);
			assert.match(a, />Nov 14, 2026, 09:30 AM UTC<\/time>/);
			assert.match(a, /title="Nov 14, 2026, 09:30 AM UTC"/);
		} finally {
			Date.now = realNow;
		}
	});
	test('live does not start a timer on the server, and an invalid value renders an empty time', () => {
		assert.match(ssr(K.RelativeTime, { value: T, now: NOW, live: true, locale: 'en-US' }).body, />3 days ago</);
		const bad = ssr(K.RelativeTime, { value: 'nope' }).body;
		assert.doesNotMatch(bad, /datetime|title/);
	});
	test('narrow (#243): with now the server renders the compact text, without now the stable absolute time', () => {
		assert.match(ssr(K.RelativeTime, { value: T, now: NOW, locale: 'en-US', format: 'narrow' }).body, /title="Nov 14, 2026, 09:30 AM UTC"[^>]*datetime="2026-11-14T09:30:00\.000Z"[^>]*>3d<\/time>/);
		assert.match(ssr(K.RelativeTime, { value: T, format: 'narrow' }).body, />Nov 14, 2026, 09:30 AM UTC<\/time>/);
	});
	test('TextDiff renders ins and del with hidden cues and escapes text', () => {
		const html = ssr(K.TextDiff, { old: 'a <b>x</b> c', new: 'a y c' }).body;
		assert.match(html, /<del[^>]*>&lt;b>x&lt;\/b><\/del>/);
		assert.match(html, /<ins[^>]*>y<\/ins>/);
		assert.match(html, /tr-visually-hidden[^>]*> deleted: /);
		assert.match(html, /tr-visually-hidden[^>]*> inserted: /);
		assertSane(html, 'TextDiff');
		assert.match(ssr(K.TextDiff, { tokens: [{ type: 'ins', text: 'z' }] }).body, /<ins[^>]*>z<\/ins>/);
	});
	test('diffWords is exported', () => {
		assert.deepEqual(K.diffWords('a b', 'a c'), [{ type: 'eq', text: 'a ' }, { type: 'del', text: 'b' }, { type: 'ins', text: 'c' }]);
		assert.equal(K.relativeTime(T, { now: NOW, locale: 'en-US' }), '3 days ago');
	});
});

describe('SchemaForm on the server (#229)', () => {
	const schema = {
		type: 'object', required: ['name'],
		properties: {
			name: { type: 'string', title: 'Name' }, kind: { enum: ['a', 'b'] },
			config: { type: 'object', title: 'Connection', properties: { url: { type: 'string' } } },
			steps: { type: 'array', items: { type: 'object', properties: { op: { type: 'string' } } } },
			payload: { anyOf: [{ type: 'string' }, { type: 'object' }], title: 'Payload' }
		}
	};
	test('renders the sections, the rows and a monospace textarea for the JSON fallback', () => {
		const html = ssr(K.SchemaForm, { open: true, title: 'Review', schema, value: { name: 'x', payload: { a: 1 } } }).body;
		assert.match(html, /Connection/);
		assert.match(html, /data-section="Connection"/);
		assert.match(html, /data-json="textarea"/);
		assert.match(html, /Add row/);
	});
	test('renders closed', () => {
		assert.equal(typeof ssr(K.SchemaForm, { open: false, title: 'Review', schema }).body, 'string');
	});
	test('SchemaFieldset renders its values, errors and rows; JsonControl its text (#382)', () => {
		const html = ssr(K.SchemaFieldset, { schema, value: { name: 'Orders', steps: [{ op: 'copy' }], payload: { a: 1 } }, errors: { 'config.url': 'Unreachable' } }).body;
		assert.match(html, /value="Orders"/);
		assert.match(html, /value="copy"/);
		assert.match(html, /data-section="Connection"/);
		assert.match(html, /Unreachable/);
		assert.match(html, /&quot;a&quot;: 1|"a": 1/);
		assert.doesNotMatch(html, /<form|<dialog/);
		assert.match(ssr(K.JsonControl, { label: 'Doc', value: { b: 2 } }).body, /"b": 2/);
	});
	test('SchemaFieldset with listSeparators and x-truss-separators renders the list values whole (#428)', () => {
		const lists = { type: 'object', properties: { places: { type: 'array', items: { type: 'string' } }, tags: { type: 'array', items: { type: 'string' }, 'x-truss-separators': [','] } } };
		const html = ssr(K.SchemaFieldset, { schema: lists, listSeparators: ['Enter'], value: { places: ['Augusta, Georgia 1806-1821'], tags: ['a'] } }).body;
		assertSane(html, 'SchemaFieldset listSeparators');
		assert.match(html, /Augusta, Georgia 1806-1821/);
		assert.equal(ssr(K.TagInput, { separators: [';'], ariaLabel: 'Tags', value: ['a,b'] }).body.includes('a,b'), true);
		assert.deepEqual(K.schemaToFields(lists, { listSeparators: ['Enter'] }).fields.map((f) => f.separators), [['Enter'], [',']]);
	});
	test('schemaToFields runs without a DOM', () => {
		const { fields, toValue } = K.schemaToFields(schema);
		assert.deepEqual(fields.map((f) => f.name), ['name', 'kind', 'steps', 'payload', 'config.url']);
		assert.deepEqual(toValue({ name: 'n' }), { name: 'n' });
	});
});

describe('small primitives on the server (#232)', () => {
	test('Pagination renders the pages, the summary and the current page', () => {
		const html = ssr(K.Pagination, { total: 250, page: 5, pageSizes: [10, 25], label: 'Rows' }).body;
		assert.match(html, /aria-label="Rows"/);
		assert.match(html, /41–50 of 250/);
		assert.match(html, /aria-current="page"/);
		assert.match(html, /aria-label="Page 25"/);
		assert.doesNotMatch(ssr(K.Pagination, { total: 250, compact: true, pageSizes: [10, 25] }).body, /<ol/);
	});
	test('SearchField and PasswordInput render the field and its buttons', () => {
		assert.match(ssr(K.SearchField, { value: 'abc', landmark: true }).body, /role="search"/);
		assert.match(ssr(K.SearchField, { value: 'abc' }).body, /aria-label="Clear search"/);
		const pw = ssr(K.PasswordInput, { value: 'abc', strength: true }).body;
		assert.match(pw, /type="password"/);
		assert.match(pw, /aria-label="Show password"/);
		assert.match(pw, /role="meter"/);
	});
	test('CopyButton, ShowMore and ConfirmPopover render closed and without a toggle', () => {
		assert.match(ssr(K.CopyButton, { text: 'x', iconOnly: true }).body, /aria-label="Copy"/);
		const sm = ssr(K.ShowMore, { text: 'long text', lines: 2 }).body;
		assert.match(sm, /long text/);
		assert.doesNotMatch(sm, /<button/);
		const cp = ssr(builders.ConfirmPopover.component, builders.ConfirmPopover.props({})).body;
		assert.match(cp, /aria-haspopup="dialog"/);
		assert.doesNotMatch(cp, /role="dialog"/);
		assert.match(ssr(builders.ConfirmPopover.component, builders.ConfirmPopover.props({ open: true })).body, /Delete this file\?/);
	});
	test('the pure helpers run on the server', () => {
		assert.deepEqual(K.pageItems(1, 3), [1, 2, 3]);
		assert.equal(K.passwordStrength('').label, 'Too weak');
	});
});

describe('Dashboard and Widget on the server', () => {
	const dash = (over) => mk('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true, ...over });
	test('a unit grid renders every widget as a named region in view mode, with no edit controls', () => {
		const html = dash({});
		assert.equal((html.match(/<section[^>]*class="w[ "]/g) ?? []).length, 3);
		assert.match(html, /aria-label="Dashboard"/);
		assert.match(html, /<h3[^>]*>Active users(<!---->)?<\/h3>/);
		assert.match(html, /aria-pressed="false"/);
		assert.doesNotMatch(html, /data-widget-handle/);
		assert.doesNotMatch(html, /Add widget/);
		assert.doesNotMatch(html, /tabindex/);
		assert.match(html, /data-cols="60"/); // the container is unmeasured on the server: 960px of 16px units
		assert.doesNotMatch(html, /data-phone/);
	});
	test('edit mode adds the handles, the add menu, remove and the grid guides', () => {
		const html = dash({ editing: true });
		assert.equal((html.match(/data-widget-handle/g) ?? []).length, 3);
		assert.match(html, /Add widget/);
		assert.match(html, /aria-label="Remove"/);
		assert.match(html, /data-guides="drag"/);
		assert.match(html, /tabindex="0"/);
	});
	test('preset slots use their own columns and shapes', () => {
		const html = dash({ mode: 'slots', editing: true });
		assert.match(html, /data-guides="edit"/);
		assert.match(html, /data-cols="2"/); // unmeasured: the smallest breakpoint
		assert.match(html, /data-w="2" data-h="1"/);
	});
	test('body states render on the server', () => {
		assert.match(dash({ state: 'loading' }), /role="progressbar"[^>]*aria-label="Loading Signups"/);
		assert.match(dash({ state: 'error' }), /role="alert"/);
		assert.match(dash({ state: 'empty' }), /No signups yet\./);
	});
	test('Widget renders its region, actions and body', () => {
		const html = mk('Widget', { icon: true, subtitle: true, editing: true, collapsible: true, expandable: true, settings: 'drawer', help: 'text', removable: true, actions: true, state: 'ok', narrow: false });
		assert.match(html, /<section[^>]*aria-labelledby="[^"]+"/);
		for (const n of ['Help', 'Settings', 'Fullscreen', 'Collapse', 'Remove', 'Ping']) assert.match(html, new RegExp(`aria-label="${n}"`));
		assert.match(html, /data-widget-handle/);
		assert.match(html, /Body/);
	});
	test('a collapsed or loading Widget hides or replaces its body', () => {
		assert.match(ssr(K.Widget, { title: 'T', collapsed: true, collapsible: true }).body, /data-collapsed/);
		assert.match(mk('Widget', { state: 'loading', icon: false, subtitle: false, editing: false, collapsible: false, expandable: false, settings: 'none', help: 'none', removable: false, actions: false, narrow: false }), /aria-busy="true"/);
	});
});

describe('KanbanBoard and EventCalendar on the server (#236)', () => {
	const columns = [
		{ id: 'todo', title: 'To do', items: [{ id: 'a', title: 'Write' }, { id: 'b', title: 'Review' }] },
		{ id: 'doing', title: 'Doing', limit: 1, items: [{ id: 'c', title: 'Build' }, { id: 'd', title: 'Fix' }] },
		{ id: 'done', title: 'Done', items: [] }
	];
	test('the board renders its columns, WIP counts, one tab stop and an empty column', () => {
		const html = ssr(K.KanbanBoard, { columns, collapsed: ['done'] }).body;
		assert.match(html, /data-col="todo"/);
		assert.match(html, /over the limit/);
		assert.match(html, /data-wip="over"/);
		assert.equal((html.match(/tabindex="0"/g) ?? []).length, 1);
		assert.match(html, /data-collapsed="true"/);
		assert.ok(!/No cards/.test(html), 'a collapsed column renders no body');
		assert.match(ssr(K.KanbanBoard, { columns, draggable: false, collapsible: false }).body, /No cards/);
	});
	test('the calendar renders each view without a today marker or a client-only value', () => {
		const events = [{ id: 'm', title: 'Meet', start: '2026-03-11T09:00', end: '2026-03-11T10:00' }, { id: 'h', title: 'Away', start: '2026-03-12', allDay: true }];
		const month = ssr(K.EventCalendar, { events, date: '2026-03-11' }).body;
		assert.match(month, /March 2026/);
		assert.match(month, /role="grid"/);
		assert.ok(!/data-today="true"/.test(month));
		const week = ssr(K.EventCalendar, { events, date: '2026-03-11', view: 'week', locale: 'de-DE' }).body;
		assert.match(week, /data-timed/);
		assert.match(week, /Meet/);
		const agenda = ssr(K.EventCalendar, { events, date: '2026-03-11', view: 'agenda' }).body;
		assert.match(agenda, /Wednesday, March 11/);
		assert.match(ssr(K.EventCalendar, { events: [], date: '2026-03-11', view: 'agenda' }).body, /No events this month/);
		assert.equal(ssr(K.EventCalendar, { date: '2026-03-11' }).body, ssr(K.EventCalendar, { date: '2026-03-11' }).body, 'the markup is deterministic for a given date');
	});
	test('the pure helpers run without a DOM', () => {
		assert.equal(K.wipState(2, 2), 'full');
		assert.equal(K.moveCard(columns, 'a', 'done', 0, (i) => i.id).move.to, 'done');
		assert.equal(K.shiftEvent({ id: 'x', title: 'X', start: '2026-03-11T23:00' }, 0, 90).start, '2026-03-12T00:30');
		assert.deepEqual(K.layoutDay([{ id: 'a', from: 0, to: 60 }, { id: 'b', from: 30, to: 90 }]).map((p) => p.col), [0, 1]);
	});
});

describe('TableOfContents, Wizard, PinInput and Rating on the server (#233)', () => {
	test('TableOfContents renders given items with plain hrefs and nothing when it has to collect them', () => {
		const items = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta', level: 2 }];
		const html = ssr(K.TableOfContents, { items, title: 'Contents' }).body;
		assert.match(html, /aria-labelledby/);
		assert.match(html, /href="#a"/);
		assert.match(html, /data-lv="1"/);
		assert.doesNotMatch(html, /aria-current/);
		assert.doesNotMatch(ssr(K.TableOfContents, {}).body, /<nav/);
		assert.doesNotMatch(ssr(K.TableOfContents, { items, minItems: 3 }).body, /<nav/);
	});
	test('Wizard renders the first step with its Stepper and a Next button, no Back', () => {
		const fields = [
			{ name: 'a', type: 'text', label: 'Alpha', required: true, default: 'x' },
			{ name: 'b', type: 'select', label: 'Beta', options: [{ value: 'o', label: 'O' }] },
			{ name: 'c', type: 'switch', label: 'Gamma' }
		];
		const steps = [{ title: 'One', fields: ['a'] }, { title: 'Two', fields: ['b', 'c'] }];
		const html = ssr(K.Wizard, { fields, steps, initial: { a: 'given' }, current: 0 }).body;
		assert.match(html, /<legend[^>]*>One<\/legend>/);
		assert.match(html, /Alpha/);
		assert.match(html, /value="given"/);
		assert.doesNotMatch(html, /Beta/);
		assert.match(html, /aria-current="step"/);
		assert.match(html, /wizard-next/);
		assert.doesNotMatch(html, /wizard-back/);
		const last = ssr(K.Wizard, { fields, steps, current: 5 }).body;
		assert.match(last, /<legend[^>]*>Two<\/legend>/);
		assert.match(last, /wizard-submit/);
		assert.match(last, /wizard-back/);
	});
	test('PinInput renders every box with the value and the one-time-code attributes', () => {
		const html = ssr(K.PinInput, { value: '12', length: 4, label: 'Code', name: 'otp', hint: 'help' }).body;
		assert.equal((html.match(/class="box/g) ?? []).length, 4);
		assert.match(html, /autocomplete="one-time-code"/);
		assert.match(html, /value="1"/);
		assert.match(html, /name="otp"/);
		assert.match(html, /role="group"/);
		assert.match(ssr(K.PinInput, {}).body, /aria-label="Code"/);
	});
	test('Rating renders a slider, a read-only image, and the hidden input', () => {
		const html = ssr(K.Rating, { value: 3.5, half: true, name: 'r' }).body;
		assert.match(html, /role="slider"/);
		assert.match(html, /aria-valuenow="3.5"/);
		assert.match(html, /width:50%/);
		assert.match(html, /name="r"/);
		const ro = ssr(K.Rating, { value: 4.3, readonly: true }).body;
		assert.match(ro, /role="img"/);
		assert.match(ro, /Rating: 4.3 of 5/);
	});
});

describe('Lightbox, Gallery, Carousel, ImageCropper and MediaPlayer on the server (#237)', () => {
	const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
	const items = [{ src: gif, alt: 'One', caption: 'First' }, { src: gif, alt: 'Two' }];
	test('Lightbox renders a named, empty dialog: nothing is loaded while it is closed', () => {
		const html = ssr(K.Lightbox, { items, open: false }).body;
		assert.match(html, /<dialog/);
		assert.match(html, /aria-label="Image viewer"/);
		assert.doesNotMatch(html, /<img/);
	});
	test('Lightbox opened on the server still renders the picture and caption', () => {
		const html = ssr(K.Lightbox, { items, open: true, index: 0 }).body;
		assert.match(html, /<img[^>]*alt="One"/);
		assert.match(html, /First/);
		assert.match(html, /Image 1 of 2: First/);
		assert.match(ssr(K.Lightbox, { items, open: true, index: 1, zoomable: false }).body, /alt="Two"/);
		assert.doesNotMatch(ssr(K.Lightbox, { items, open: true, zoomable: false }).body, /Zoom in/);
		assert.equal(typeof ssr(K.Lightbox, { items: [], open: true }).body, 'string');
	});
	test('Gallery renders a named list of thumbnail buttons and a closed viewer', () => {
		const html = ssr(K.Gallery, { items, label: 'Trip', captions: true }).body;
		assert.match(html, /<ul[^>]*aria-label="Trip"/);
		assert.equal((html.match(/aria-haspopup="dialog"/g) ?? []).length, 2);
		assert.match(html, /aria-label="One"/);
		assert.match(html, /aria-label="Two"/);
		assert.match(html, /First/);
		assert.match(ssr(K.Gallery, { items: [{ src: gif }], label: 'Trip' }).body, /aria-label="Image 1"/);
	});
	const act = async (word) => (await vite.ssrLoadModule('svelte')).createRawSnippet((item, i) => ({ render: () => `<button type="button" class="act">${word} ${item().alt} at ${i()}</button>` }));
	test('Lightbox actions render in the bar, before zoom and close, for the shown picture; none while closed (#433)', async () => {
		const actions = await act('Delete');
		const html = ssr(K.Lightbox, { items, open: true, index: 1, actions }).body;
		assertSane(html, 'Lightbox actions');
		assert.match(html, /<div class="acts[^"]*"><button type="button" class="act">Delete Two at 1<\/button>/);
		assert.ok(html.indexOf('Delete Two') < html.indexOf('Zoom out') && html.indexOf('Zoom out') < html.indexOf('Close viewer'));
		// an index past the end shows (and acts on) the last picture
		assert.match(ssr(K.Lightbox, { items, open: true, index: 9, actions }).body, /Delete Two at 1/);
		assert.doesNotMatch(ssr(K.Lightbox, { items, open: false, actions }).body, /Delete/);
		assert.doesNotMatch(ssr(K.Lightbox, { items, open: true }).body, /class="acts/);
	});
	test('Gallery item actions sit beside each thumbnail button, not inside it; lightboxActions stay unrendered while closed (#433)', async () => {
		const withIds = items.map((it, i) => ({ ...it, id: i + 1 }));
		const html = ssr(K.Gallery, { items: withIds, label: 'Trip', itemActions: await act('Remove'), lightboxActions: await act('Delete') }).body;
		assertSane(html, 'Gallery actions');
		assert.equal((html.match(/<div class="ia[^"]*">/g) ?? []).length, 2);
		assert.match(html, /<\/button>\s*(<!--[^>]*-->)*\s*<div class="ia[^"]*"><button type="button" class="act">Remove One at 0<\/button>/);
		assert.match(html, /Remove Two at 1/);
		// no interactive content nested in a thumbnail button
		for (const b of html.match(/<button[^>]*class="th[\s\S]*?<\/button>/g) ?? []) assert.doesNotMatch(b.slice(1), /<button|<a /);
		assert.doesNotMatch(html, /Delete/);
		assert.doesNotMatch(ssr(K.Gallery, { items: withIds, label: 'Trip' }).body, /class="ia/);
	});
	test('Gallery thumbnails stay li > button.th with no wrapper; equal ids and 1 versus "1" render without a duplicate-key error (#433)', () => {
		const plain = ssr(K.Gallery, { items, label: 'Trip' }).body;
		assert.equal((plain.match(/<li[^>]*>\s*(<!--[^>]*-->)*\s*<button type="button" class="th/g) ?? []).length, 2);
		assert.doesNotMatch(plain, /class="tw/);
		const dupe = ssr(K.Gallery, { items: [{ src: gif, alt: 'A', id: 'x' }, { src: gif, alt: 'B', id: 'x' }], label: 'Trip' }).body;
		assert.equal((dupe.match(/class="th/g) ?? []).length, 2);
		const typed = ssr(K.Gallery, { items: [{ src: gif, alt: 'A', id: 1 }, { src: gif, alt: 'B', id: '1' }, { src: gif, alt: 'C' }], label: 'Trip' }).body;
		assert.equal((typed.match(/class="th/g) ?? []).length, 3);
	});
	test('Carousel renders the carousel region, numbered slides, only the first interactive, and the controls', () => {
		const html = mk('Carousel', { count: 3, dots: true, arrows: true, loop: true, autoplay: true, linked: true, ratio: 2 });
		assert.match(html, /aria-roledescription="carousel"/);
		assert.match(html, /aria-label="1 of 3"/);
		assert.match(html, /aria-label="3 of 3"/);
		assert.equal((html.match(/inert/g) ?? []).length, 2);
		assert.match(html, /aria-current="true"/);
		assert.match(html, /Go to slide 3/);
		assert.match(html, /Next slide/);
		// reduced motion is only known in the browser: the server shows the rotation control and a live region that is off
		assert.match(html, /Stop automatic slide show/);
		assert.match(html, /aria-live="off"/);
		assert.match(html, /aspect-ratio/);
	});
	test('Carousel with one slide has no dots or buttons', () => {
		const html = mk('Carousel', { count: 1, dots: true, arrows: true, loop: false, autoplay: false, linked: false });
		assert.doesNotMatch(html, /Go to slide/);
		assert.doesNotMatch(html, /Next slide/);
	});
	test('ImageCropper renders the picture and the presets but no crop box (its size is only known once loaded)', () => {
		const html = mk('ImageCropper', { source: 'ok', aspects: 'default', aspect: 'none', actions: true, tools: 'none' });
		assert.match(html, /<img/);
		assert.match(html, /role="radiogroup"/);
		assert.doesNotMatch(html, /aria-roledescription/);
		assert.match(html, /Crop/);
		assert.match(html, /disabled/);
		assert.doesNotMatch(html, /redact/i);
		assert.doesNotMatch(mk('ImageCropper', { source: 'ok', aspects: 'none', aspect: 1, actions: false, tools: 'none' }), /radiogroup|Reset/);
	});
	test('ImageCropper with the redact tool alone renders its buttons, disabled until the picture loads, and no rectangles (#372)', () => {
		const html = mk('ImageCropper', { source: 'ok', aspects: 'default', aspect: 'none', actions: true, tools: 'redact' });
		assert.match(html, /Add redaction/);
		assert.match(html, /Remove redaction/);
		assert.match(html, /Done/);
		assert.doesNotMatch(html, /role="radiogroup"|Reset|aria-roledescription/);
		assert.match(mk('ImageCropper', { source: 'ok', aspects: 'default', aspect: 'none', actions: true, tools: 'both' }), /aria-label="Tool"/);
	});
	test('MediaPlayer renders the media element with its native controls, sources and tracks, and none of its own', () => {
		const html = mk('MediaPlayer', { kind: 'video', tracks: 2, sources: 'multiple', poster: true, loop: true, muted: false, native: false });
		assert.match(html, /<video/);
		assert.match(html, / controls/);
		assert.match(html, /<source/);
		assert.equal((html.match(/<track/g) ?? []).length, 2);
		assert.doesNotMatch(html, /Media controls/);
		const audio = mk('MediaPlayer', { kind: 'audio', tracks: 0, sources: 'single', poster: false, loop: false, muted: true, native: true });
		assert.match(audio, /<audio/);
		assert.match(audio, / controls/);
	});
	test('PlaybackControls (#375) renders its toolbar, slider, ticks and first-paint fill on the server, without a style attribute, and never plays', () => {
		const steps = ssr(K.PlaybackControls, { steps: ['Base', 'Axle', 'Wheels', 'Roof'], value: 2, ticks: 'labels', label: 'Assembly', autoplay: true }).body;
		assertSane(steps, 'PlaybackControls');
		assert.match(steps, /role="group"[^>]*aria-label="Assembly"[^>]*aria-keyshortcuts="Space K/);
		assert.match(steps, /aria-label="Previous step"/);
		assert.match(steps, /aria-label="Play"/);
		assert.doesNotMatch(steps, /aria-label="Pause"/); // autoplay waits for the browser (and its reduced-motion setting)
		assert.match(steps, /aria-valuetext="Step 3 of 4: Wheels"/);
		assert.equal((steps.match(/class="tick svelte/g) ?? []).length, 4);
		assert.match(steps, />Roof</);
		assert.match(steps, /--_p:66\.\d+%/); // the fill up to the thumb, as a nonced first-paint rule
		assert.doesNotMatch(steps, /\sstyle="/);
		const time = ssr(K.PlaybackControls, { value: 0.5, duration: 8, labels: { time: (c, t) => `${c} / ${t}` } }).body;
		assertSane(time, 'PlaybackControls continuous');
		assert.match(time, /aria-label="Playback controls"/);
		assert.match(time, /aria-label="Skip forward"/);
		assert.match(time, /aria-valuetext="0:04.0 \/ 0:08.0"/); // tenths under 10 s
		assert.match(time, /--_p:50%/);
		assert.doesNotMatch(time, /class="tick/);
	});
	test('the media helpers run without a DOM', async () => {
		const M = await vite.ssrLoadModule('/src/lib/media.ts');
		assert.equal(M.formatTime(65), '1:05');
		assert.equal(M.stepIndex(2, 1, 3, true), 0);
		assert.deepEqual(M.initialCrop(200, 100, 1), { x: 60, y: 10, width: 80, height: 80 });
	});
});

describe('VirtualList, InfiniteScroll and Masonry on the server (#235)', () => {
	test('VirtualList renders the first screenful with ARIA position and no measuring', () => {
		const html = ssr(builders.VirtualList.component, builders.VirtualList.props({ count: 1000, itemHeight: 32, overscan: 2, role: 'list', buttons: true })).body;
		assert.match(html, /role="list"/);
		assert.match(html, /aria-setsize="1000"/);
		assert.match(html, /aria-posinset="1"/);
		assert.match(html, /Row 0/);
		assert.doesNotMatch(html, /Row 400\b/);
		const rows = html.match(/class="tr-vrow/g).length;
		assert.ok(rows > 5 && rows < 20, `${rows} rows`);
	});
	test('VirtualList variable height and listbox roles', () => {
		const html = ssr(builders.VirtualList.component, builders.VirtualList.props({ count: 200, variable: true, role: 'listbox', buttons: false, height: 'none', maxHeight: 200 })).body;
		assert.match(html, /role="listbox"/);
		assert.match(html, /role="option"/);
		assert.match(html, /data-variable="true"/);
	});
	test('List with items windows past the threshold and renders plain li below it', () => {
		const big = ssr(builders.ListItems.component, builders.ListItems.props({ count: 500, ordered: true })).body;
		assert.match(big, /tr-vlist/);
		assert.match(big, /counter-set: list-item 1/);
		const small = ssr(builders.ListItems.component, builders.ListItems.props({ count: 3 })).body;
		assert.match(small, /<li>/);
		assert.doesNotMatch(small, /tr-vlist/);
	});
	test('large Select, Combobox and MultiSelect render closed on the server', () => {
		for (const kind of ['select', 'combobox', 'multiselect']) assert.equal(typeof ssr(builders.LargeChoice.component, builders.LargeChoice.props({ kind, count: 500 })).body, 'string');
	});
	test('InfiniteScroll server-renders the Load more button and an empty live region', () => {
		const html = ssr(builders.InfiniteScroll.component, builders.InfiniteScroll.props({ pageSize: 10, max: 30, button: 'fallback', failTimes: 0 })).body;
		assert.match(html, /Load more/);
		assert.match(html, /role="status"/);
		const link = ssr(K.InfiniteScroll, { onload() {}, href: '?page=2' }).body;
		assert.match(link, /href="\?page=2"/);
		const end = ssr(K.InfiniteScroll, { onload() {}, hasMore: false }).body;
		assert.match(end, /No more items/);
		assert.doesNotMatch(end, /Load more/);
	});
	test('Masonry server-renders CSS multi-columns in source order', () => {
		const html = ssr(builders.Masonry.component, builders.Masonry.props({ count: 6, columns: 3, minColumnWidth: 200, gap: 3 })).body;
		assert.match(html, /data-mode="columns"/);
		assert.match(html, /--cc:3/);
		assert.ok(html.indexOf('Card 0') < html.indexOf('Card 5'));
		const fit = ssr(builders.Masonry.component, builders.Masonry.props({ count: 2, minColumnWidth: 240, gap: 3 })).body;
		assert.match(fit, /--mw:240px/);
	});
	test('the pure helpers run without a DOM', () => {
		assert.deepEqual(K.visibleRange(K.prefixOffsets(100, () => 10), 100, 50, 1), { start: 9, end: 17 });
		assert.equal(K.placeMasonry([10, 20], 2, 0).height, 20);
		assert.equal(K.columnCount(500, 100, 0), 5);
	});
});

describe('formatted inputs, TreeSelect and TransferList on the server (#234)', () => {
	const body = (C, props) => ssr(C, props).body;
	const hiddenValue = (html, name, value) => assert.match(html, new RegExp(`<input[^>]*name="${name}"[^>]*type="hidden"[^>]*value="${value}"|<input[^>]*type="hidden"[^>]*name="${name}"[^>]*value="${value}"`));
	const nodes = [{ id: 'eu', label: 'Europe', children: [{ id: 'fr', label: 'France', children: [{ id: 'paris', label: 'Paris' }] }] }, { id: 'aq', label: 'Antarctica' }];

	test('PhoneInput renders the formatted number and posts the E.164 value', () => {
		const html = body(K.PhoneInput, { value: '+15551234567', name: 'tel', label: 'Phone' });
		assert.match(html, /value="\(555\) 123-4567"/);
		assert.match(html, /type="tel"/);
		hiddenValue(html, 'tel', '\\+15551234567');
		assert.match(body(K.PhoneInput, { value: '+442071838750', country: '44' }), /value="207 183 875 0"/);
		assert.match(body(K.PhoneInput, { value: '' }), /placeholder="\(555\) 123-4567"/);
	});
	test('CurrencyInput renders the Intl format of the locale and the plain number', () => {
		assert.match(body(K.CurrencyInput, { value: 1234.5, name: 'p' }), /value="\$1,234.50"/);
		hiddenValue(body(K.CurrencyInput, { value: 1234.5, name: 'p' }), 'p', '1234.5');
		assert.match(body(K.CurrencyInput, { value: '12.5', locale: 'de-DE', currency: 'EUR' }), /value="12,50\s?€"/);
		assert.match(body(K.CurrencyInput, { value: null }), /placeholder="\$0.00"/);
	});
	test('CardInput groups the digits and names the brand', () => {
		const html = body(K.CardInput, { value: '378282246310005', name: 'card', label: 'Card' });
		assert.match(html, /value="3782 822463 10005"/);
		assert.match(html, /American Express/);
		assert.match(html, /autocomplete="cc-number"/);
		hiddenValue(html, 'card', '378282246310005');
		assert.doesNotMatch(body(K.CardInput, { value: '' }), /data-brand/);
	});
	test('TreeSelect renders a combobox trigger with the path, and a hidden input per value', () => {
		const one = body(K.TreeSelect, { nodes, value: 'paris', name: 'place', label: 'Place' });
		assert.match(one, /role="combobox"/);
		assert.match(one, /aria-haspopup="tree"/);
		assert.match(one, /Europe \/ France \/ Paris/);
		hiddenValue(one, 'place', 'paris');
		hiddenValue(body(K.TreeSelect, { nodes, name: 'place' }), 'place', '');
		const many = body(K.TreeSelect, { nodes, value: ['paris', 'aq'], multiple: true, name: 'where', ariaLabel: 'Where' });
		assert.equal((many.match(/name="where"/g) ?? []).length, 2);
		assert.match(many, /Paris, Antarctica/);
		assert.match(body(K.TreeSelect, { nodes, placeholder: 'Pick', ariaLabel: 'x' }), /Pick/);
	});
	test('TransferList renders both lists with the chosen items in the target', () => {
		const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
		const html = body(K.TransferList, { options, value: ['b'], name: 'r', label: 'Roles', hint: 'Pick', error: 'Bad' });
		assert.equal((html.match(/role="listbox"/g) ?? []).length, 2);
		assert.match(html, /Move all to Selected/);
		hiddenValue(html, 'r', 'b');
		assert.match(html, /Pick/);
		assert.match(html, /aria-invalid="true"/);
	});
	test('the helpers run without a DOM', () => {
		assert.equal(K.applyMask('5551234567', '(999) 999-9999').text, '(555) 123-4567');
		assert.equal(K.formatCard('4242424242424242'), '4242 4242 4242 4242');
		assert.equal(K.detectCardBrand('4242'), 'visa');
		assert.equal(K.phoneText('+15551234567'), '(555) 123-4567');
		assert.equal(K.formatCurrency(5, 'en-US', 'USD'), '$5.00');
	});
});

describe('GanttChart on the server (#239)', () => {
	const tasks = [
		{ id: 's', name: 'Design', start: '2026-11-02', end: '2026-11-13' },
		{ id: 'a', name: 'Spec', start: '2026-11-02', end: '2026-11-06', progress: 100, parent: 's' },
		{ id: 'b', name: 'Mockups', start: '2026-11-09', end: '2026-11-13', progress: 60, parent: 's', dependencies: [{ id: 'a', type: 'FS' }] },
		{ id: 'm', name: 'Launch', start: '2026-12-03', end: '2026-12-03', milestone: true, dependencies: [{ id: 'b' }] }
	];
	test('renders the grid, the header, the bars and the arrows without JavaScript', () => {
		const html = ssr(K.GanttChart, { tasks, today: '2026-11-18' }).body;
		assert.match(html, /role="treegrid"/);
		assert.match(html, /Mockups/);
		assert.match(html, /data-kind="milestone"/);
		assert.match(html, /data-kind="summary"/);
		assert.match(html, /data-dep="a&gt;b"|data-dep="a>b"/);
		assert.match(html, /class="today/);
		assert.match(html, /Nov 2026/);
	});
	test('has no today marker without a date, and renders an empty plan and the other zooms', () => {
		assert.doesNotMatch(ssr(K.GanttChart, { tasks }).body, /class="today/);
		for (const zoom of ['day', 'week', 'month', 'quarter']) assert.match(ssr(K.GanttChart, { tasks, zoom, collapsed: ['s'] }).body, /role="treegrid"/);
		assert.match(ssr(K.GanttChart, { tasks: [], toolbar: false }).body, /role="treegrid"/);
	});
	test('the helpers run without a DOM', () => {
		assert.equal(K.ganttRows(tasks).rows.length, 4);
		assert.deepEqual([...K.ganttReschedule(tasks).keys()], []);
		assert.deepEqual([...K.ganttReschedule([tasks[1], { ...tasks[2], start: '2026-11-02' }]).keys()], ['b']);
		assert.deepEqual(K.GANTT_ZOOMS, ['day', 'week', 'month', 'quarter']);
	});
});

describe('Button and MenuButton label truncation on the server (#244)', () => {
	test('the label is its own span inside the button, with the chevron beside it, and no tooltip markup', () => {
		const html = mk('Truncate', { width: 390 });
		assert.match(html, /<button[^>]*aria-haspopup="menu"[^>]*>[\s\S]*?<span class="label[^"]*"[^>]*>(?:<!---->)?[\s\S]*?A very long conversation title[\s\S]*?<\/span>[\s\S]*?<svg/);
		assert.match(html, /data-testid="btn"[\s\S]*?<span class="label/);
		assert.doesNotMatch(html, /role="tooltip"/);
	});
});

describe('MenuItem action on the server (#242)', () => {
	test('a row action renders as a sibling menu item named by its label and the row label; none on a disabled item or a submenu', () => {
		const html = mk('MenuAction', {});
		const lis = html.match(/<li role="none"[\s\S]*?<\/li>/g) ?? [];
		const danger = lis.find((l) => l.includes('Danger')) ?? '';
		assert.match(danger, /class="act[^"]*" role="menuitem" tabindex="-1" data-act="3" data-danger="true" aria-label="Remove, Danger"/);
		assert.match(danger, /data-has-act/);
		assert.equal((html.match(/class="act/g) ?? []).length, 1);
		assert.doesNotMatch(lis.find((l) => l.includes('Locked')) ?? '', /class="act/);
		assert.doesNotMatch(lis.find((l) => l.includes('More')) ?? '', /class="act/);
	});
});

describe('FormDialog and Wizard with grouped options on the server (#255)', () => {
	const options = [
		{ value: 'none', label: 'No repository' },
		{ group: 'enzarb', options: [{ value: 'e/web', label: 'web' }] },
		{ label: 'ruckc', options: [{ value: 'r/truss', label: 'truss' }] }
	];
	const fields = [
		{ name: 'a', type: 'select', label: 'Alpha', options, default: 'e/web' },
		{ name: 'b', type: 'combobox', label: 'Beta', options },
		{ name: 'c', type: 'multiselect', label: 'Gamma', options, default: ['r/truss'] }
	];
	test('FormDialog renders grouped fields without throwing', () => {
		const html = ssr(K.FormDialog, { open: true, title: 'Add project', fields }).body;
		assert.match(html, /Alpha/);
		assert.match(html, /Gamma/);
	});
	test('Wizard renders grouped fields on the first step', () => {
		const html = ssr(K.Wizard, { fields, steps: [{ title: 'One', fields: ['a', 'b', 'c'] }], current: 0 }).body;
		assert.match(html, /Beta/);
		// the field wrappers render on the server; the controls' data-testid is set after mount
		for (const n of ['a', 'b', 'c']) assert.match(html, new RegExp(`data-field="${n}"`));
	});
});

describe('FormDialog content, columns, when and function labels on the server (#419)', () => {
	const fields = [
		{ name: 'kind', type: 'select', label: 'Kind', searchable: false, options: [{ value: 'a', label: 'A' }] },
		{ name: 'intro', type: 'content', text: (all) => `Intro ${all.kind ?? 'none'}` },
		{ name: 'who', type: 'combobox', label: (all) => `Owner of ${all.kind ?? 'nothing'}`, placeholder: () => 'Search people', options: [], showDetail: true, resolveLabels: async () => [] },
		{ name: 'period', type: 'columns', label: 'Period', fields: [{ name: 'since', type: 'date', label: 'Since' }, { name: 'gap', type: 'content', text: 'to' }, { name: 'until', type: 'date', label: 'Until' }] },
		{ name: 'gone', type: 'text', label: 'Job title', when: () => false },
		{ name: 'off', type: 'columns', when: () => false, fields: [{ name: 'share', type: 'number', label: 'Share' }] },
		{ name: 'pick', type: 'custom', label: 'Pick', hideLabel: true }
	];
	test('renders the content, the labelled group and the read labels; leaves out what `when` takes out', async () => {
		const { createRawSnippet } = await vite.ssrLoadModule('svelte');
		const custom = createRawSnippet((ctx) => ({ render: () => `<input data-custom aria-label="${ctx().label}">` }));
		const html = ssr(K.FormDialog, { open: true, title: 'Rich', fields, custom }).body.replace(/<!--.*?-->/g, '');
		assert.match(html, /data-content="intro"[^>]*>\s*<p[^>]*>Intro none<\/p>/);
		assert.match(html, /<div[^>]*data-columns="period"[^>]*role="group"[^>]*aria-labelledby="([^"]+)"/);
		assert.match(html, /Owner of nothing/);
		assert.match(html, /placeholder="Search people"/);
		for (const n of ['since', 'until']) assert.match(html, new RegExp(`data-field="${n}"`));
		assert.match(html, /data-content="gap"/);
		assert.doesNotMatch(html, /Job title|data-field="gone"|data-columns="off"|data-field="share"/);
		// hideLabel: no label of the dialog's own, the snippet names the control with the context's label
		assert.match(html, /<input data-custom aria-label="Pick">/);
		assert.doesNotMatch(html, />Pick<\/label>/);
	});
	test('closed, it renders without throwing', () => {
		assert.equal(typeof ssr(K.FormDialog, { open: false, title: 'Rich', fields }).body, 'string');
	});
});

describe("tooltip long-press (#264) and tooltip naming (#263) on the server", () => {
	test("a Tooltip and an icon-only Button server-render no tip and no long-press state", () => {
		for (const html of [mk("Tooltip", { delay: 0 }), mk("Button", { icon: true, label: false, count: "none" })]) assert.doesNotMatch(html, /role="tooltip"|data-tr-pressing/);
	});
});

describe('picker inputs (#266)', () => {
	for (const [name, props] of [['DatePicker', {}], ['TimePicker', {}], ['DurationInput', { value: 5400 }]]) {
		test(`${name} server markup is a closed combobox with a dialog popup and no aria-controls`, () => {
			const html = ssr(K[name], { label: 'x', ...props }).body;
			assert.match(html, /<input[^>]*role="combobox"/);
			assert.match(html, /aria-haspopup="dialog"/);
			assert.match(html, /aria-expanded="false"/);
			assert.doesNotMatch(html, /aria-controls/);
		});
	}
});

describe('Tree row options on the server (#434)', () => {
	test('status and always-visible actions render, a check-on-click tree keeps the owner selection, and nothing uses a style attribute', () => {
		const html = mk('TreeOptions', { clickAction: 'check', actionsVisibility: 'always', status: true, statusTip: false, actions: true, checkable: true, selected0: 'units', longLabel: true, multiple: false, draggable: false });
		assert.match(html, /role="tree"/);
		assert.match(html, /<div class="wrap[^"]*" data-sv="[^"]+" data-actions="always"/);
		assert.match(html, /<span class="stat[^"]*"[^>]*>(?:<!--[^>]*-->)*<span class="dot[^"]*" role="img" aria-label="Unsaved changes"/);
		assert.match(html, /<span class="acts[^"]*">(?:<!--[^>]*-->)*<button[^>]*aria-label="Edit Units"/);
		assert.match(html, /<li[^>]*data-id="units"[^>]*aria-selected="true"|<li[^>]*aria-selected="true"[^>]*data-id="units"/);
		assert.ok(html.indexOf('class="stat') < html.indexOf('class="acts'), 'the status comes before the actions');
		// checked state and the row's name on the server too; with clickAction 'check' only the selected row carries aria-selected
		assert.match(html, /<li[^>]*data-id="routes"[^>]*aria-checked="false"/);
		assert.doesNotMatch(html, /<li[^>]*aria-labelledby/); // named from its content, as before
		assert.match(html, /<li[^>]*data-id="routes"[^>]*aria-describedby="s\d+-d-routes"/);
		assert.match(html, /<li[^>]*data-id="base"[^>]*aria-checked="true"/); // its only enabled leaf is checked (the disabled one does not count)
		assert.match(html, /<span class="lbl[^"]*">Hydrography[^<]*(?:<!--[^>]*-->)*<span class="desc[^"]*" id="s\d+-d-routes" aria-hidden="true">Updated hourly<\/span>/); // real text, hidden from the name: the accessible description
		assert.doesNotMatch(html, /aria-selected="false"/);
		assert.match(html, /Hydrography and drainage basins/);
		assert.doesNotMatch(html, /\sstyle="|\stitle="Hydrography/);
		const hover = mk('TreeOptions', { actions: true, status: false });
		assert.doesNotMatch(hover, /data-actions=|class="stat/);
	});
});

describe('FileUpload variant="button" on the server (#435)', () => {
	test('one labelled button, described by the hint as hidden text from the first paint, no tooltip, no zone', () => {
		const html = ssr(K.FileUpload, { variant: 'button', size: 'sm', buttonVariant: 'tonal', hint: 'PNG or PDF, up to 5 MB', accept: 'image/png,.pdf' }).body;
		assertSane(html, 'FileUpload button');
		assert.doesNotMatch(html, /class="zone|role="tooltip"|\sstyle=/);
		const button = html.match(/<button[^>]*>/g);
		assert.equal(button.length, 1);
		assert.match(button[0], /data-variant="tonal"/);
		assert.match(button[0], /data-size="sm"/);
		const id = button[0].match(/aria-describedby="([^"]+)"/)[1];
		assert.match(html, new RegExp(`<span id="${id}" class="tr-visually-hidden[^"]*">PNG or PDF, up to 5 MB</span>`));
		assert.match(html, />Upload files</);
		assert.match(html, /<input[^>]*type="file"[^>]*accept="image\/png,.pdf"/);
	});
	test('defaults (md, outlined), the generated hint, the label as text, and no description without a hint', () => {
		const html = ssr(K.FileUpload, { variant: 'button', accept: '.csv', maxSize: 2048, label: 'Add photos' }).body;
		assert.match(html, /data-variant="outlined"/);
		assert.match(html, /data-size="md"/);
		assert.match(html, /Accepted: \.csv · Max 2\.0 KB<\/span>/);
		assert.match(html, />Add photos</);
		assert.doesNotMatch(ssr(K.FileUpload, { variant: 'button' }).body, /aria-describedby/);
	});
	test('the zone stays the default', () => {
		const html = ssr(K.FileUpload, { hint: 'Drop CSVs' }).body;
		assert.match(html, /class="zone/);
		assert.match(html, /<div class="hint[^"]*">Drop CSVs<\/div>/);
		assert.doesNotMatch(html, /<button/);
	});
});
