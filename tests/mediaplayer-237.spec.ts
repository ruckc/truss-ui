import type { Locator } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';
import { decodePng } from './png';

// MediaPlayer (#237). The media is a few seconds of silent WAV as a data: URL and the captions are data: VTT; nothing is fetched.

const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('MediaPlayer', { kind: 'video', tracks: 0, sources: 'single', poster: false, ...combo }, { props });
const root = (h: Harness) => h.stage.getByTestId('mp');
const media = (h: Harness) => root(h).locator('video, audio');
const play = (h: Harness) => root(h).getByRole('button', { name: 'Play' });
const pause = (h: Harness) => root(h).getByRole('button', { name: 'Pause' });
const seek = (h: Harness) => root(h).getByRole('slider', { name: 'Seek' });
const volume = (h: Harness) => root(h).getByRole('slider', { name: 'Volume' });
const prop = <T = any>(h: Harness, p: string) => media(h).evaluate((el, k) => (el as any)[k], p) as Promise<T>;
const duration = async (h: Harness) => { await expect.poll(() => prop<number>(h, 'duration')).toBeGreaterThan(0); };
const setRange = (l: Locator, v: number) => l.evaluate((el: HTMLInputElement, n) => { el.value = String(n); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const trackModes = (h: Harness) => media(h).evaluate((el: HTMLMediaElement) => [...el.textTracks].map((t) => t.mode));

test.describe('MediaPlayer', () => {
	test('swaps the native controls for its own once mounted, with named controls and no violations', async ({ h }) => {
		await mount(h, { tracks: 1, poster: true });
		await duration(h);
		expect(await prop(h, 'controls')).toBe(false);
		await expect(root(h)).toHaveAttribute('role', 'group');
		await expect(root(h)).toHaveAccessibleName('Tour');
		await expect(root(h).getByRole('group', { name: 'Media controls' })).toBeVisible();
		for (const name of ['Play', 'Mute', 'Captions', 'Fullscreen']) await expect(root(h).getByRole('button', { name })).toBeVisible();
		await expect(seek(h)).toHaveAttribute('aria-valuetext', '0:00 of 0:03');
		await expect(volume(h)).toHaveAttribute('aria-valuetext', '100%');
		expect(await prop(h, 'poster')).toContain('data:image/svg');
		expect(await h.audit()).toEqual([]);
		await h.theme('dark');
		expect(await h.audit()).toEqual([]);
	});

	test('play and pause follow the button and the label, and the seek slider tracks the time', async ({ h }) => {
		await mount(h);
		await duration(h);
		await play(h).click();
		await expect(pause(h)).toBeVisible();
		expect(await prop(h, 'paused')).toBe(false);
		await expect.poll(() => prop<number>(h, 'currentTime')).toBeGreaterThan(0.3);
		await expect(seek(h)).not.toHaveAttribute('aria-valuetext', '0:00 of 0:03');
		await pause(h).click();
		await expect(play(h)).toBeVisible();
		expect(await prop(h, 'paused')).toBe(true);
	});

	test('it returns to Play when the media ends', async ({ h }) => {
		await mount(h, {}, { seconds: 1 });
		await duration(h);
		await play(h).click();
		await expect(play(h)).toBeVisible({ timeout: 4000 });
		await expect(seek(h)).toHaveAttribute('aria-valuetext', '0:01 of 0:01');
	});

	test('the seek slider answers the keyboard', async ({ h }) => {
		await mount(h);
		await duration(h);
		await seek(h).focus();
		await seek(h).press('ArrowRight');
		expect(await prop(h, 'currentTime')).toBeCloseTo(1, 1);
		await expect(seek(h)).toHaveAttribute('aria-valuetext', '0:01 of 0:03');
		await seek(h).press('End');
		expect(await prop(h, 'currentTime')).toBeCloseTo(3, 1);
		await seek(h).press('Home');
		expect(await prop(h, 'currentTime')).toBe(0);
	});

	test('clicking the picture toggles playback for pointer users', async ({ h }) => {
		await mount(h);
		await duration(h);
		await media(h).click();
		await expect(pause(h)).toBeVisible();
		await media(h).click();
		await expect(play(h)).toBeVisible();
	});

	test('mute and the volume slider control the sound and the icon label', async ({ h }) => {
		await mount(h);
		await duration(h);
		await root(h).getByRole('button', { name: 'Mute' }).click();
		expect(await prop(h, 'muted')).toBe(true);
		await expect(volume(h)).toHaveAttribute('aria-valuetext', '0%');
		await root(h).getByRole('button', { name: 'Unmute' }).click();
		expect(await prop(h, 'muted')).toBe(false);
		await setRange(volume(h), 0.5);
		expect(await prop(h, 'volume')).toBeCloseTo(0.5, 2);
		await expect(volume(h)).toHaveAttribute('aria-valuetext', '50%');
		await setRange(volume(h), 0);
		expect(await prop(h, 'muted')).toBe(true);
		await expect(root(h).getByRole('button', { name: 'Unmute' })).toBeVisible();
		await setRange(volume(h), 0.8);
		expect(await prop(h, 'muted')).toBe(false);
	});

	test('muted starts silent', async ({ h }) => {
		await mount(h, { muted: true });
		await duration(h);
		await expect(root(h).getByRole('button', { name: 'Unmute' })).toBeVisible();
	});

	test('one caption track is a toggle button', async ({ h }) => {
		await mount(h, { tracks: 1 });
		await duration(h);
		const cc = root(h).getByRole('button', { name: 'Captions' });
		await expect(cc).toHaveAttribute('aria-pressed', 'false');
		expect(await trackModes(h)).toEqual(['disabled']);
		await cc.click();
		await expect(cc).toHaveAttribute('aria-pressed', 'true');
		expect(await trackModes(h)).toEqual(['showing']);
		await cc.click();
		await expect(cc).toHaveAttribute('aria-pressed', 'false');
		expect(await trackModes(h)).toEqual(['disabled']);
	});

	test('a default track starts showing', async ({ h }) => {
		await mount(h, { tracks: 1 }, { defaultTrack: true });
		await duration(h);
		await expect(root(h).getByRole('button', { name: 'Captions' })).toHaveAttribute('aria-pressed', 'true');
	});

	test('several tracks are a captions menu with an off choice', async ({ h }) => {
		await mount(h, { tracks: 2 });
		await duration(h);
		const menu = root(h).getByRole('combobox', { name: 'Captions' });
		await expect(menu.getByRole('option')).toHaveText(['Captions off', 'English', 'Francais']);
		await menu.selectOption({ label: 'Francais' });
		expect(await trackModes(h)).toEqual(['disabled', 'showing']);
		await menu.selectOption({ label: 'English' });
		expect(await trackModes(h)).toEqual(['showing', 'disabled']);
		await menu.selectOption({ label: 'Captions off' });
		expect(await trackModes(h)).toEqual(['disabled', 'disabled']);
		await expect(menu.locator('option:checked')).toHaveText('Captions off');
	});

	test('video goes fullscreen and back', async ({ h }) => {
		await mount(h);
		await duration(h);
		await root(h).getByRole('button', { name: 'Fullscreen' }).click();
		await expect(root(h)).toHaveAttribute('data-fullscreen', 'true');
		expect(await h.page.evaluate(() => document.fullscreenElement?.getAttribute('data-testid'))).toBe('mp');
		await root(h).getByRole('button', { name: 'Exit fullscreen' }).click();
		await expect(root(h)).toHaveAttribute('data-fullscreen', 'false');
		await expect(root(h).getByRole('button', { name: 'Fullscreen' })).toBeVisible();
	});

	test('fullscreen that the browser refuses leaves the player as it was', async ({ h }) => {
		await mount(h);
		await duration(h);
		await h.page.evaluate(() => { (HTMLElement.prototype as any).__rf = HTMLElement.prototype.requestFullscreen; HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('denied')); });
		try {
			await root(h).getByRole('button', { name: 'Fullscreen' }).click();
			await h.settle(100);
			await expect(root(h)).toHaveAttribute('data-fullscreen', 'false');
		} finally {
			await h.page.evaluate(() => { HTMLElement.prototype.requestFullscreen = (HTMLElement.prototype as any).__rf; delete (HTMLElement.prototype as any).__rf; });
		}
	});

	test('audio is the control bar alone: no picture, no fullscreen', async ({ h }) => {
		await mount(h, { kind: 'audio', poster: true });
		await duration(h);
		await expect(media(h)).toBeHidden();
		await expect(root(h).locator('audio')).toHaveCount(1);
		await expect(root(h).getByRole('button', { name: 'Fullscreen' })).toHaveCount(0);
		await play(h).click();
		await expect(pause(h)).toBeVisible();
		await media(h).evaluate((el: HTMLMediaElement) => el.pause());
		await expect(play(h)).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('clicking the surface does nothing for audio or native controls', async ({ h }) => {
		await mount(h, { kind: 'audio' });
		await duration(h);
		await root(h).locator('.surface').dispatchEvent('click');
		expect(await prop(h, 'paused')).toBe(true);
		await mount(h, { native: true });
		await root(h).locator('.surface').dispatchEvent('click');
		expect(await prop(h, 'paused')).toBe(true);
	});

	test('native keeps the browser controls and shows none of ours', async ({ h }) => {
		await mount(h, { native: true, tracks: 1 });
		expect(await prop(h, 'controls')).toBe(true);
		await expect(root(h).getByRole('group', { name: 'Media controls' })).toHaveCount(0);
		await expect(root(h).locator('input')).toHaveCount(0);
	});

	test('several formats: the browser falls through to the one it can play', async ({ h }) => {
		await mount(h, { sources: 'multiple', loop: true });
		await expect(seek(h)).toHaveAttribute('aria-valuetext', /of 0:03/);
		expect(await prop(h, 'loop')).toBe(true);
	});

	test('media that cannot play says so and disables the seek slider', async ({ h }) => {
		await mount(h, {}, { src: '/__missing__.wav' });
		await expect(root(h).getByRole('alert')).toHaveText('This media could not be played.');
		await expect(seek(h)).toBeDisabled();
		await play(h).click();
		await expect(root(h).getByRole('alert')).toHaveCount(1);
	});

	test('the controls are reachable in order with the keyboard', async ({ h }) => {
		await mount(h, { tracks: 1 });
		await duration(h);
		await play(h).focus();
		const order: string[] = [];
		for (let i = 0; i < 6; i++) {
			order.push(await h.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''));
			await h.page.keyboard.press('Tab');
		}
		expect(order).toEqual(['Play', 'Seek', 'Mute', 'Volume', 'Captions', 'Fullscreen']);
	});

	test('the slider fill runs from the start side: right to left in an RTL layout (#375, shared with PlaybackControls)', async ({ h }) => {
		/** The colour of the volume track 5px in from its left and its right end, at a quarter full. */
		const ends = async () => {
			await setRange(volume(h), 0.25);
			const png = decodePng(await volume(h).screenshot());
			const y = Math.floor(png.h / 2);
			const at = (x: number) => [...png.px.subarray((y * png.w + x) * png.bpp, (y * png.w + x) * png.bpp + 3)].join(',');
			return { left: at(5), right: at(png.w - 6) };
		};
		await mount(h, { kind: 'audio' });
		const ltr = await ends();
		expect(ltr.left).not.toBe(ltr.right);
		await mount(h, { kind: 'audio' }, { dir: 'rtl' });
		const rtl = await ends();
		expect(rtl).toEqual({ left: ltr.right, right: ltr.left });
	});
});
