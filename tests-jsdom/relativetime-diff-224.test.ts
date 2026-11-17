import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { RelativeTime, TextDiff, diffWords, relativeTime, absoluteTime } from '#lib';
import { relativeRefresh, timeOf } from '../src/lib/relativetime.js';

// #224: relativeTime(), diffWords(), RelativeTime, TextDiff and the chip colour helper.
const NOW = Date.UTC(2026, 10, 17, 12, 0, 0);
const ago = (s: number) => NOW - s * 1000;
const rt = (s: number, o = {}) => relativeTime(ago(s), { now: NOW, locale: 'en-US', ...o });

afterEach(() => { document.body.innerHTML = ''; vi.useRealTimers(); });

describe('relativeTime', () => {
	it('chooses the unit by size and truncates toward zero', () => {
		expect(rt(0)).toBe('now');
		expect(rt(5)).toBe('5 seconds ago');
		expect(rt(59)).toBe('59 seconds ago');
		expect(rt(60)).toBe('1 minute ago');
		expect(rt(59 * 60 + 59)).toBe('59 minutes ago');
		expect(rt(3 * 3600)).toBe('3 hours ago');
		expect(rt(86400, { numeric: 'always' })).toBe('1 day ago');
		expect(rt(86400)).toBe('yesterday');
		expect(rt(3 * 86400)).toBe('3 days ago');
		expect(rt(14 * 86400)).toBe('2 weeks ago');
		expect(rt(60 * 86400)).toBe('2 months ago');
		expect(rt(800 * 86400)).toBe('2 years ago');
	});
	it('reads the future, accepts Date, ISO and number values and a locale', () => {
		expect(rt(-2 * 3600)).toBe('in 2 hours');
		expect(relativeTime(new Date(ago(300)), { now: new Date(NOW), locale: 'en-US' })).toBe('5 minutes ago');
		expect(relativeTime(new Date(ago(300)).toISOString(), { now: NOW, locale: 'en-US' })).toBe('5 minutes ago');
		expect(relativeTime(ago(3 * 86400), { now: NOW, locale: 'fr' })).toBe('il y a 3 jours');
	});
	it('defaults now to the clock, and an invalid value or now is an empty string', () => {
		expect(relativeTime(Date.now() - 3 * 3600 * 1000, { locale: 'en-US' })).toBe('3 hours ago');
		expect(relativeTime('nope')).toBe('');
		expect(relativeTime(NOW, { now: NaN })).toBe('');
		expect(timeOf(null)).toBeNaN();
	});
	it('absoluteTime pins UTC for the stable text and is empty for an invalid value', () => {
		expect(absoluteTime(NOW, undefined, true)).toBe('Nov 17, 2026, 12:00 PM UTC');
		expect(absoluteTime(NOW, 'en-US')).toContain('2026');
		expect(absoluteTime('x')).toBe('');
	});
	it('relativeRefresh sizes the timer to the unit', () => {
		expect(relativeRefresh(ago(10), NOW)).toBe(1000);
		expect(relativeRefresh(ago(600), NOW)).toBe(30_000);
		expect(relativeRefresh(ago(7200), NOW)).toBe(60_000);
		expect(relativeRefresh(ago(3 * 86400), NOW)).toBe(3_600_000);
		expect(relativeRefresh(ago(10))).toBeGreaterThan(0);
	});
});

describe('RelativeTime', () => {
	const make = (props: Record<string, unknown>) => {
		const c = mount(RelativeTime as any, { target: document.body, props });
		flushSync();
		return c;
	};
	it('with now renders the relative text from the first render and sets datetime and title', () => {
		make({ value: ago(3 * 86400), now: NOW, locale: 'en-US' });
		const t = document.querySelector('time')!;
		expect(t.textContent).toBe('3 days ago');
		expect(t.getAttribute('datetime')).toBe(new Date(ago(3 * 86400)).toISOString());
		expect(t.title).toContain('2026');
	});
	it('without now shows the relative text after mount, and a title the caller can override', () => {
		make({ value: Date.now() - 3 * 3600 * 1000, locale: 'en-US', title: 'mine', class: 'x' });
		const t = document.querySelector('time')!;
		expect(t.textContent).toBe('3 hours ago');
		expect(t.title).toBe('mine');
		expect(t.className).toBe('x');
	});
	it('an invalid value renders an empty time without datetime or title', () => {
		make({ value: 'garbage' });
		const t = document.querySelector('time')!;
		expect(t.textContent).toBe('');
		expect(t.hasAttribute('datetime')).toBe(false);
		expect(t.hasAttribute('title')).toBe(false);
	});
	it('live re-renders on a timer sized to the unit and stops on unmount', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
		const c = make({ value: ago(10), live: true, locale: 'en-US' });
		const t = document.querySelector('time')!;
		expect(t.textContent).toBe('10 seconds ago');
		await vi.advanceTimersByTimeAsync(5000);
		flushSync();
		expect(t.textContent).toBe('15 seconds ago');
		unmount(c);
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('diffWords', () => {
	const join = (t: ReturnType<typeof diffWords>, keep: string[]) => t.filter((x) => keep.includes(x.type)).map((x) => x.text).join('');
	it('is one eq token for equal text, and empty for two empty strings', () => {
		expect(diffWords('a b', 'a b')).toEqual([{ type: 'eq', text: 'a b' }]);
		expect(diffWords('', '')).toEqual([]);
	});
	it('marks an inserted word and a deleted word', () => {
		expect(diffWords('the cat sat', 'the big cat sat')).toEqual([
			{ type: 'eq', text: 'the ' },
			{ type: 'ins', text: 'big ' },
			{ type: 'eq', text: 'cat sat' }
		]);
		expect(diffWords('the big cat', 'the cat')).toEqual([
			{ type: 'eq', text: 'the ' },
			{ type: 'del', text: 'big ' },
			{ type: 'eq', text: 'cat' }
		]);
	});
	it('puts a replaced run as del then ins', () => {
		expect(diffWords('hello world', 'hello there')).toEqual([
			{ type: 'eq', text: 'hello ' },
			{ type: 'del', text: 'world' },
			{ type: 'ins', text: 'there' }
		]);
	});
	it('handles all-new and all-gone text', () => {
		expect(diffWords('', 'new text')).toEqual([{ type: 'ins', text: 'new text' }]);
		expect(diffWords('old text', '')).toEqual([{ type: 'del', text: 'old text' }]);
	});
	it('rejoins to both inputs for arbitrary text', () => {
		const pairs: [string, string][] = [['a b  c\nd', 'b c d e'], ['one two three four', 'four three two one'], ['  lead', 'lead  '], ['x', 'y']];
		for (const [a, b] of pairs) {
			const d = diffWords(a, b);
			expect(join(d, ['eq', 'del'])).toBe(a);
			expect(join(d, ['eq', 'ins'])).toBe(b);
		}
	});
});

describe('TextDiff', () => {
	it('renders ins and del elements with text cues from old and new', () => {
		mount(TextDiff as any, { target: document.body, props: { old: 'a b c', new: 'a x c', class: 'k', 'data-testid': 'd' } });
		flushSync();
		const root = document.querySelector('.tr-text-diff')!;
		expect(root.classList.contains('k')).toBe(true);
		expect(root.querySelector('del')!.textContent).toBe('b');
		expect(root.querySelector('ins')!.textContent).toBe('x');
		expect(root.textContent).toContain('deleted:');
		expect(root.textContent).toContain('inserted:');
		expect(root.innerHTML).not.toContain('&lt;');
	});
	it('uses precomputed tokens over old and new, and never injects markup', () => {
		mount(TextDiff as any, { target: document.body, props: { old: 'ignored', new: 'ignored', tokens: [{ type: 'eq', text: 'same ' }, { type: 'ins', text: '<b>x</b>' }] } });
		flushSync();
		const root = document.querySelector('.tr-text-diff')!;
		expect(root.querySelector('b')).toBeNull();
		expect(root.querySelector('ins')!.textContent).toBe('<b>x</b>');
		expect(root.textContent).not.toContain('ignored');
	});
	it('defaults to an empty diff', () => {
		mount(TextDiff as any, { target: document.body, props: {} });
		expect(document.querySelector('.tr-text-diff')!.textContent).toBe('');
	});
});
