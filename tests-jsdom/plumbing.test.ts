import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { copyText, shareOrCopy, writeClipboard, toasts, urlState, readPrefs, writePrefs, applyPrefs, restorePrefs, prefsInitScript, registerIcons, registerIconAliases, unregisterIcons, resolveIcon } from '#lib';

// #208: the app plumbing helpers in a unit-test DOM.
afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
	localStorage.clear();
	history.replaceState(null, '', '/');
	document.documentElement.removeAttribute('data-theme');
	document.documentElement.removeAttribute('data-density');
	for (const t of [...toasts.items]) toasts.dismiss(t.id);
	delete (navigator as any).clipboard;
	delete (navigator as any).share;
	delete (document as any).execCommand;
});

describe('prefs', () => {
	it('reads, validates, merges and applies', () => {
		expect(readPrefs()).toEqual({});
		localStorage.setItem('truss:prefs', JSON.stringify({ theme: 'dark', density: 'huge' }));
		expect(readPrefs()).toEqual({ theme: 'dark' });
		localStorage.setItem('truss:prefs', '5');
		expect(readPrefs()).toEqual({});
		localStorage.setItem('truss:prefs', '{bad');
		expect(readPrefs()).toEqual({});
		expect(writePrefs({ theme: 'light' })).toBe(true);
		expect(writePrefs({ density: 'compact' })).toBe(true);
		expect(readPrefs()).toEqual({ theme: 'light', density: 'compact' });
		expect(restorePrefs()).toEqual({ theme: 'light', density: 'compact' });
		expect(document.documentElement.dataset.theme).toBe('light');
		applyPrefs({ theme: 'system' });
		expect(document.documentElement.dataset.theme).toBeUndefined();
		applyPrefs({});
	});
	it('survives broken storage', () => {
		vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('x'); });
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('x'); });
		expect(readPrefs('k')).toEqual({});
		expect(writePrefs({ theme: 'dark' }, 'k')).toBe(false);
	});
	it('the init script applies saved values and tolerates junk', () => {
		localStorage.setItem('k', JSON.stringify({ theme: 'dark', density: 'comfortable' }));
		new Function(prefsInitScript('k'))();
		expect(document.documentElement.dataset.theme).toBe('dark');
		expect(document.documentElement.dataset.density).toBe('comfortable');
		localStorage.setItem('k', '{bad');
		new Function(prefsInitScript('k'))();
		localStorage.setItem('k', 'null');
		new Function(prefsInitScript('k'))();
	});
});

describe('clipboard', () => {
	it('uses the async API', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
		expect(await writeClipboard('a')).toBe(true);
		expect(await copyText('b')).toBe(true);
		expect(writeText).toHaveBeenCalledWith('b');
		expect(toasts.items.at(-1)?.message).toBe('Copied to the clipboard');
		await copyText('c', { success: false });
		expect(toasts.items).toHaveLength(1);
	});
	it('falls back to execCommand, and to a toast showing the text', async () => {
		(document as any).execCommand = vi.fn(() => true);
		expect(await writeClipboard('x')).toBe(true);
		expect(document.querySelector('textarea')).toBeNull();
		(document as any).execCommand = vi.fn(() => { throw new Error('no'); });
		expect(await copyText('secret')).toBe(false);
		expect(toasts.items.at(-1)?.message).toContain('secret');
		expect(toasts.items.at(-1)?.timeout).toBe(0);
		const n = toasts.items.length;
		expect(await copyText('s', { failure: false })).toBe(false);
		expect(toasts.items).toHaveLength(n);
		expect(await copyText('s', { failure: 'Nope:' })).toBe(false);
		expect(toasts.items.at(-1)?.message).toBe('Nope: s');
	});
	it('shareOrCopy shares, reports cancel, and copies otherwise', async () => {
		(document as any).execCommand = vi.fn(() => true);
		expect(await shareOrCopy({ url: 'u' })).toBe('copied');
		expect(await shareOrCopy({ text: 't' })).toBe('copied');
		expect(await shareOrCopy({ title: 'ti' })).toBe('copied');
		expect(await shareOrCopy({})).toBe('copied');
		(navigator as any).share = vi.fn().mockResolvedValue(undefined);
		expect(await shareOrCopy({ url: 'u' })).toBe('shared');
		(navigator as any).share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
		expect(await shareOrCopy({ url: 'u' })).toBe('cancelled');
		(navigator as any).share = vi.fn().mockRejectedValue(null);
		expect(await shareOrCopy({ url: 'u' })).toBe('copied');
		(document as any).execCommand = vi.fn(() => false);
		expect(await shareOrCopy({ url: 'u' })).toBe('failed');
	});
});

describe('icon registry', () => {
	it('resolves registered, aliased, built-in and unknown names', () => {
		registerIcons({ dataset: { path: '<path d="M0 0"/>' }, home: { path: 'over' } });
		registerIconAliases({ tbl: 'dataset', cyc: 'cyc2', cyc2: 'cyc', alt: 'cog' });
		expect(resolveIcon('dataset').path).toBe('<path d="M0 0"/>');
		expect(resolveIcon('tbl').path).toBe('<path d="M0 0"/>');
		expect(resolveIcon('home').path).toBe('over');
		expect(resolveIcon('alt').path).toContain('<');
		expect(resolveIcon('cyc').path).toBe('');
		expect(resolveIcon('nope').path).toBe('');
		unregisterIcons('dataset', 'home', 'tbl', 'cyc', 'cyc2', 'alt');
		expect(resolveIcon('dataset').path).toBe('');
		expect(resolveIcon('home').path).toContain('<');
	});
});

describe('urlState', () => {
	const defaults = { q: '', n: 1, on: false, sel: [] as string[], tags: ['a'] };
	it('decodes typed values from the URL, falling back to defaults', () => {
		history.replaceState(null, '', '/?q=hi&n=x&on=1&sel=a&sel=b&tags=');
		const s = urlState(defaults);
		expect(s.values).toEqual({ q: 'hi', n: 1, on: true, sel: ['a', 'b'], tags: [] });
		history.replaceState(null, '', '/?n=7&on=false');
		s.reload();
		expect(s.values).toMatchObject({ n: 7, on: false });
		history.replaceState(null, '', '/?n=&on=maybe');
		s.reload();
		expect(s.values).toMatchObject({ n: 1, on: false });
		expect(Object.isFrozen(s.values)).toBe(true);
	});
	it('debounces writes, omits defaults, keeps foreign params, flushes and resets', () => {
		vi.useFakeTimers();
		history.replaceState(null, '', '/p?keep=1');
		const replace = vi.fn((u: URL) => history.replaceState(null, '', u));
		const s = urlState(defaults, { replace });
		s.set({ q: 'a' });
		s.set((v) => ({ q: v.q + 'b', nope: 1 } as any));
		expect(replace).not.toHaveBeenCalled();
		vi.advanceTimersByTime(150);
		expect(replace).toHaveBeenCalledTimes(1);
		expect(location.search).toBe('?keep=1&q=ab');
		s.set({ sel: ['x', 'y'], tags: [], on: true, n: 2 });
		s.flush();
		expect(location.search).toBe('?keep=1&q=ab&n=2&on=true&sel=x&sel=y&tags=');
		s.flush();
		s.set({ q: 'ab' });
		s.flush();
		expect(replace).toHaveBeenCalledTimes(2);
		s.reset('q');
		s.flush();
		expect(location.search).not.toContain('q=');
		s.reset();
		s.flush();
		expect(location.search).toBe('?keep=1');
		s.set({ q: 'zzz' });
		s.reload();
		vi.advanceTimersByTime(500);
		expect(location.search).toBe('?keep=1');
	});
	it('writes with history.replaceState by default and with debounce 0', () => {
		const spy = vi.spyOn(history, 'replaceState');
		const s = urlState({ q: '' }, { debounce: 0 });
		s.set({ q: 'v' });
		expect(spy).toHaveBeenCalled();
		expect(location.search).toBe('?q=v');
	});
	it('reads a given url and does nothing when there is none', () => {
		const s = urlState({ q: '' }, { url: () => new URL('http://x/?q=given'), replace: () => {} });
		expect(s.values.q).toBe('given');
		const none = urlState({ q: 'd' }, { url: () => undefined, debounce: 0 });
		expect(none.values.q).toBe('d');
		none.set({ q: 'e' });
		expect(none.values.q).toBe('e');
		flushSync();
	});
});
