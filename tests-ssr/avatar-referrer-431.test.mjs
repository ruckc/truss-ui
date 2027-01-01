// #431: Avatar's referrerpolicy and crossorigin are in the server markup, so the very first request for the picture already uses them (a host that
// refuses it for its Referer, like Google sign-in pictures, never sees one); absent when unset; no inline handler for a strict CSP (#373).
//   node --test tests-ssr/avatar-referrer-431.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, render, K, Comment, createRawSnippet;

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ createRawSnippet } = await vite.ssrLoadModule('svelte'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
	({ Comment } = await vite.ssrLoadModule('/packages/chat/src/lib/index.ts'));
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const body = (C, props) => render(C, { props }).body;
const imgs = (html) => html.match(/<img\b[^>]*>/g) ?? [];
const SRC = 'https://lh3.googleusercontent.com/a/pic=s96-c';

describe('Avatar referrerpolicy and crossorigin on the server', () => {
	test('both are written on the img', () => {
		const [img, ...more] = imgs(body(K.Avatar, { name: 'Jane Doe', src: SRC, referrerpolicy: 'no-referrer', crossorigin: 'anonymous' }));
		assert.equal(more.length, 0);
		assert.match(img, /referrerpolicy="no-referrer"/);
		assert.match(img, /crossorigin="anonymous"/);
		assert.match(img, /src="https:\/\/lh3\.googleusercontent\.com\/a\/pic=s96-c"/);
		assert.doesNotMatch(img, /\son\w+=|style=/);
	});

	test('absent by default', () => {
		const [img] = imgs(body(K.Avatar, { name: 'Jane Doe', src: SRC }));
		assert.doesNotMatch(img, /referrerpolicy|crossorigin/);
	});

	test('no picture, no img: the initials', () => {
		const html = body(K.Avatar, { name: 'Jane Doe', referrerpolicy: 'no-referrer' });
		assert.equal(imgs(html).length, 0);
		assert.match(html, />JD</);
	});

	test('a menu header avatar', () => {
		const items = [{ type: 'header', label: 'Jane Doe', avatar: { name: 'Jane Doe', src: SRC, referrerpolicy: 'no-referrer', crossorigin: 'use-credentials' } }, { label: 'One' }];
		const [img] = imgs(body(K.Menu, { items, label: 'Account' }));
		assert.match(img, /referrerpolicy="no-referrer"/);
		assert.match(img, /crossorigin="use-credentials"/);
		const [plain] = imgs(body(K.Menu, { items: [{ type: 'header', label: 'Jane Doe', avatar: { name: 'Jane Doe', src: SRC } }], label: 'Account' }));
		assert.doesNotMatch(plain, /referrerpolicy|crossorigin/);
	});

	test('AvatarGroup, per person', () => {
		const [a, b] = imgs(body(K.AvatarGroup, { people: [{ name: 'Ada', src: SRC, referrerpolicy: 'no-referrer' }, { name: 'Bob', src: SRC }] }));
		assert.match(a, /referrerpolicy="no-referrer"/);
		assert.doesNotMatch(b, /referrerpolicy/);
	});

	test('AppShell: the account trigger', () => {
		const user = { name: 'Jane Doe', email: 'jane@example.com', avatarUrl: SRC, avatarReferrerpolicy: 'no-referrer', avatarCrossorigin: 'anonymous' };
		const [img] = imgs(body(K.AppShell, { user, children: createRawSnippet(() => ({ render: () => '<p>Page</p>' })) }));
		assert.match(img, /referrerpolicy="no-referrer"/);
		assert.match(img, /crossorigin="anonymous"/);
	});

	test('chat Comment', () => {
		const [img] = imgs(body(Comment, { author: 'Jane Doe', avatar: SRC, avatarReferrerpolicy: 'no-referrer', avatarCrossorigin: 'anonymous' }));
		assert.match(img, /referrerpolicy="no-referrer"/);
		assert.match(img, /crossorigin="anonymous"/);
	});
});
