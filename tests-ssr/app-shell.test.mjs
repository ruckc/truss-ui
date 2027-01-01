// #342: AppShell on the server: the sign-in link already carries the redirect when `currentPath` is given (so hydration keeps the same href),
// the bare href otherwise; the account menu trigger, the sign-out form and the Toaster / DialogHost are in the markup.
//   node --test tests-ssr/app-shell.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, render, K, createRawSnippet;
const snip = (s) => createRawSnippet(() => ({ render: () => s }));

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ createRawSnippet } = await vite.ssrLoadModule('svelte'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const body = (props) => render(K.AppShell, { props: { children: snip('<p>Page</p>'), ...props } }).body;
const signInHref = (html) => html.match(/<a[^>]*data-testid="sign-in"[^>]*>/)?.[0].match(/href="([^"]*)"/)?.[1];

describe('AppShell on the server', () => {
	test('signed out with currentPath: the sign-in href already has ?redirect=<path+search>', () => {
		const html = body({ user: null, signInHref: '/auth/google', currentPath: '/maps/42?layer=a&x=1', name: 'Ruck Maps' });
		assert.equal(signInHref(html), `/auth/google?redirect=${encodeURIComponent('/maps/42?layer=a&x=1')}`.replace(/&/g, '&amp;'));
		assert.match(html, /data-sveltekit-reload/);
		assert.match(html, />Sign in</);
		assert.doesNotMatch(html, /account-menu/);
	});

	test('signed out without currentPath: the bare href (the browser adds the redirect once mounted)', () => {
		const html = body({ user: null, signInHref: '/auth/google?prompt=select' });
		assert.equal(signInHref(html), '/auth/google?prompt=select');
	});

	test('signed in: the named avatar trigger, the hidden sign-out form, the brand, Toaster and the page in main', () => {
		const html = body({ user: { name: 'Jane Doe', email: 'jane@example.com' }, signOutAction: '/auth/logout', name: 'Ruck Tasks', brandHref: '/home', labels: { account: (n) => `Compte : ${n}` } });
		assert.match(html, /<button[^>]*aria-label="JD, Compte : Jane Doe"[^>]*data-testid="account-menu"|<button[^>]*data-testid="account-menu"[^>]*aria-label="JD, Compte : Jane Doe"/);
		assert.match(html, /<form method="POST" action="\/auth\/logout" hidden/);
		assert.match(html, /<a class="brand[^"]*" href="\/home">[\s\S]*Ruck Tasks/);
		assert.match(html, /<main id="tr-main"[^>]*>[\s\S]*<p>Page<\/p>/);
		assert.match(html, /data-toast-live="polite"/);
		assert.doesNotMatch(html, /data-testid="sign-in"/);
	});

	test('actions get narrow=false on the server; hosts=false leaves the Toaster out', () => {
		let seen;
		const actions = createRawSnippet((a) => ({ render: () => { seen = a().narrow; return '<span>cta</span>'; } }));
		const html = body({ user: null, actions, hosts: false });
		assert.equal(seen, false);
		assert.match(html, /<span>cta<\/span>/);
		assert.doesNotMatch(html, /data-toast-live/);
	});

	test('navToggle (#346): the toggle and its media rule are in the markup (the server cannot know the viewport), absent when off or without a sidebar', () => {
		const sidebar = snip('<nav>Side</nav>');
		const on = body({ user: null, name: 'Ruck', sidebar, navToggle: true, breakpoint: 700 });
		assert.match(on, /data-testid="nav-toggle"/);
		assert.match(on, /@media \(max-width:700px\)/);
		assert.ok(on.indexOf('nav-toggle') < on.indexOf('class="brand'));
		assert.doesNotMatch(body({ user: null, name: 'Ruck', sidebar }), /nav-toggle/);
		assert.doesNotMatch(body({ user: null, name: 'Ruck', navToggle: true }), /nav-toggle/);
	});

	test('navToggle="always" (#349): the toggle without the media rule, with the docked attributes; aria-controls names the sidebar region in the same markup', () => {
		const sidebar = snip('<nav>Side</nav>');
		const html = body({ user: null, name: 'Ruck', sidebar, navToggle: 'always', breakpoint: 700 });
		const btn = html.match(/<button[^>]*data-testid="nav-toggle"[^>]*>/)?.[0];
		assert.ok(btn);
		assert.doesNotMatch(html, /@media \(max-width:700px\)/);
		assert.match(html, /class="nav-toggle always/);
		assert.match(btn, /aria-label="Collapse navigation"/);
		assert.match(btn, /aria-expanded="true"/);
		const id = btn.match(/aria-controls="([^"]+)"/)?.[1];
		assert.ok(id);
		assert.match(html, new RegExp(`<div class="sb[^"]*" id="${id}"`));
		assert.ok(html.indexOf('nav-toggle') < html.indexOf('class="brand'));
		const collapsed = body({ user: null, name: 'Ruck', sidebar, navToggle: 'always', sidebarCollapsed: true }).match(/<button[^>]*data-testid="nav-toggle"[^>]*>/)?.[0];
		assert.match(collapsed, /aria-label="Expand navigation"/);
		assert.match(collapsed, /aria-expanded="false"/);
	});
});
