import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// #431: Avatar's referrerpolicy and crossorigin, and every avatar object rendered through it (MenuHeader.avatar, AvatarGroup's people,
// AppShellUser, the chat Comment). Google sign-in pictures can answer 403 depending on the Referer, so apps render them with no-referrer.

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const GIF = Buffer.from(PIXEL.split(',')[1], 'base64');
const PICKY = '/__avatar-431/picky.gif';
/** A URL of its own per use: the browser's memory cache would otherwise hand a picture that loaded in an earlier test (same page) to the next one. */
let n = 0;
const picky = () => `${PICKY}?u=${process.pid}-${Date.now()}-${n++}`;

/** A host like lh3.googleusercontent.com: 403 for a request that carries a Referer, the picture otherwise. */
async function pickyHost(page: Page) {
	const seen: (string | undefined)[] = [];
	await page.route(`**${PICKY}*`, (r) => {
		const referer = r.request().headers()['referer'];
		seen.push(referer);
		return referer ? r.fulfill({ status: 403, body: 'no' }) : r.fulfill({ status: 200, contentType: 'image/gif', body: GIF });
	});
	return seen;
}

const attrs = (img: import('@playwright/test').Locator) => img.evaluate((i) => [i.getAttribute('referrerpolicy'), i.getAttribute('crossorigin')]);

test.describe('Avatar referrerpolicy and crossorigin (#431)', () => {
	test('absent by default', async ({ h }) => {
		await h.mount('Avatar', { name: 'Jane Doe', src: 'inline' });
		await expect(h.stage.locator('img')).toHaveCount(1);
		expect(await attrs(h.stage.locator('img'))).toEqual([null, null]);
	});

	test('given to the img', async ({ h }) => {
		await h.mount('Avatar', { name: 'Jane Doe', src: 'inline' }, { props: { referrerpolicy: 'no-referrer', crossorigin: 'anonymous' } });
		expect(await attrs(h.stage.locator('img'))).toEqual(['no-referrer', 'anonymous']);
		await h.mount('Avatar', { name: 'Jane Doe', src: 'inline' }, { props: { referrerpolicy: 'origin', crossorigin: 'use-credentials' } });
		expect(await attrs(h.stage.locator('img'))).toEqual(['origin', 'use-credentials']);
	});

	test('a picture refused for its Referer loads once no-referrer is set: the failure does not stick', async ({ h }) => {
		const seen = await pickyHost(h.page);
		await h.mount('Avatar', { name: 'Jane Doe' }, { props: { src: picky() }, bind: ['src', 'referrerpolicy'] });
		await expect(h.stage.locator('.ini')).toHaveText('JD');
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.every(Boolean)).toBe(true);
		await h.set('referrerpolicy', 'no-referrer');
		const img = h.stage.locator('img');
		await expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
		await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);
		await expect(h.stage.locator('.ini')).toHaveCount(0);
		expect(seen.at(-1)).toBeUndefined();
	});

	test('another crossorigin is another attempt too', async ({ h }) => {
		await h.mount('Avatar', { name: 'Jane Doe', src: 'broken' }, { bind: ['crossorigin', 'src'] });
		await expect(h.stage.locator('.ini')).toHaveText('JD');
		await h.set('crossorigin', 'anonymous');
		// a new img is tried, with the attribute, and it fails as well
		await expect(h.stage.locator('.ini')).toHaveText('JD');
		await h.set('src', PIXEL);
		await expect(h.stage.locator('img')).toHaveAttribute('crossorigin', 'anonymous');
	});

	test('the menu header avatar passes them on, and has none by default', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: `() => [{ type: 'header', label: 'Ada', avatar: { name: 'Ada', src: '${PIXEL}', referrerpolicy: 'no-referrer', crossorigin: 'anonymous' } }, { label: 'One' }]` } });
		const img = h.stage.locator('li[data-header] img');
		await expect(img).toHaveCount(1);
		expect(await attrs(img)).toEqual(['no-referrer', 'anonymous']);
		await h.mount('Menu', { header: 'src' });
		await expect(img).toHaveCount(1);
		expect(await attrs(img)).toEqual([null, null]);
	});

	test('AvatarGroup passes them on per person', async ({ h }) => {
		await h.mount('AvatarGroup', { count: 1 }, { props: { people: [{ name: 'Ada', src: PIXEL, referrerpolicy: 'no-referrer', crossorigin: 'anonymous' }, { name: 'Bob', src: PIXEL }] } });
		const imgs = h.stage.locator('img');
		await expect(imgs).toHaveCount(2);
		expect(await attrs(imgs.nth(0))).toEqual(['no-referrer', 'anonymous']);
		expect(await attrs(imgs.nth(1))).toEqual([null, null]);
	});

	test('AppShell: avatarReferrerpolicy and avatarCrossorigin reach the trigger and the menu header', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { avatar: true, avatarReferrerpolicy: 'no-referrer', avatarCrossorigin: 'anonymous' } });
		const trigger = h.stage.getByTestId('account-menu');
		expect(await attrs(trigger.locator('img'))).toEqual(['no-referrer', 'anonymous']);
		await trigger.click();
		const header = h.page.locator('li[data-header] img');
		await expect(header).toHaveCount(1);
		expect(await attrs(header)).toEqual(['no-referrer', 'anonymous']);
		await h.page.keyboard.press('Escape');
		await h.mount('AppShell', {}, { props: { avatar: true } });
		expect(await attrs(trigger.locator('img'))).toEqual([null, null]);
		await trigger.click();
		expect(await attrs(header)).toEqual([null, null]);
	});

	test('AppShell: the account name follows a retry with no-referrer, and a later failure', async ({ h }) => {
		await pickyHost(h.page);
		const trigger = h.stage.getByTestId('account-menu');
		await h.mount('AppShell', {}, { props: { avatarUrl: picky() }, bind: ['avatarReferrerpolicy', 'avatarUrl'] });
		await expect(trigger).toHaveText('JD');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe');
		await h.set('avatarReferrerpolicy', 'no-referrer');
		await expect(trigger.locator('img')).toHaveAttribute('referrerpolicy', 'no-referrer');
		await expect(trigger).toHaveAccessibleName('Account: Jane Doe');
		// a picture that loaded, then one that does not: the initials are named again
		await h.set('avatarUrl', 'http://127.0.0.1:1/none.png');
		await expect(trigger).toHaveText('JD');
		await expect(trigger).toHaveAccessibleName('JD, Account: Jane Doe');
	});

	test('chat Comment: avatarReferrerpolicy and avatarCrossorigin', async ({ h }) => {
		await h.mount('CommentThread', {}, { props: { avatarSrc: PIXEL, avatarReferrerpolicy: 'no-referrer', avatarCrossorigin: 'anonymous' } });
		const img = h.stage.getByTestId('c1').locator('img');
		await expect(img).toHaveCount(1);
		expect(await attrs(img)).toEqual(['no-referrer', 'anonymous']);
		await h.mount('CommentThread', {}, { props: { avatarSrc: PIXEL } });
		expect(await attrs(img)).toEqual([null, null]);
	});
});

test.describe('Avatar review follow-ups (#431)', () => {
	test('mounted on the client with no-referrer from the start: the request carries no Referer and the picture loads', async ({ h }) => {
		const seen = await pickyHost(h.page);
		await h.mount('Avatar', { name: 'Jane Doe' }, { props: { src: picky(), referrerpolicy: 'no-referrer' } });
		const img = h.stage.locator('img');
		await expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
		await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);
		await expect(h.stage.locator('.ini')).toHaveCount(0);
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.every((r) => r === undefined)).toBe(true);
	});

	test('a loaded picture whose src changes (a rotating pre-signed URL) keeps its img: no flash of the bare background', async ({ h }) => {
		await pickyHost(h.page);
		await h.mount('Avatar', { name: 'Jane Doe' }, { props: { src: picky(), referrerpolicy: 'no-referrer' }, bind: ['src'] });
		const img = h.stage.locator('img');
		await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);
		await img.evaluate((i) => { (i as any).__tag = 'first'; });
		// any removal of the img during the change, however brief, is seen
		await h.page.evaluate(() => {
			const w = window as any;
			w.__removed = 0;
			w.__mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.removedNodes) if (n.nodeName === 'IMG') w.__removed++; });
			w.__mo.observe(document.querySelector('#stage .tr-avatar')!, { childList: true, subtree: true });
		});
		const next = picky();
		await h.set('src', next);
		await expect(img).toHaveAttribute('src', next);
		await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);
		expect(await img.evaluate((i) => (i as any).__tag)).toBe('first');
		expect(await h.page.evaluate(() => { const w = window as any; w.__mo.disconnect(); return w.__removed; })).toBe(0);
		await expect(h.stage.locator('.ini')).toHaveCount(0);
		// the same img that then fails falls back to the initials, and another src is tried afresh
		await h.set('src', 'http://127.0.0.1:1/none.png');
		await expect(h.stage.locator('.ini')).toHaveText('JD');
		await h.set('src', PIXEL);
		await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);
		await expect(h.stage.locator('.ini')).toHaveCount(0);
	});
});
