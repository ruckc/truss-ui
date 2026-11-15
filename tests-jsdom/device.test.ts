import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { DesktopOnly, device, configureDevice, resetDevice, configureBreakpoints, resetBreakpoints, toasts } from '#lib';

// #202: the device store is a desktop where there are no media queries (jsdom), reads and follows them where there are,
// and DesktopOnly never mounts its children while closed.

type MQ = { matches: boolean; listeners: Set<(e: { matches: boolean }) => void> };
let queries: Record<string, MQ> = {};
/** Installs a fake matchMedia: `on` lists the queries that match. */
function fakeMatchMedia(on: string[]) {
	queries = {};
	(globalThis as any).matchMedia = (q: string) => {
		const mq = (queries[q] ??= { matches: on.includes(q), listeners: new Set() });
		return { get matches() { return mq.matches; }, addEventListener: (_: string, f: any) => mq.listeners.add(f), removeEventListener: (_: string, f: any) => mq.listeners.delete(f) };
	};
}
const flip = (q: string, matches: boolean) => { queries[q].matches = matches; queries[q].listeners.forEach((f) => f({ matches })); };
const tick = () => new Promise<void>((r) => queueMicrotask(r));

const snip = (html: string) => createRawSnippet(() => ({ render: () => html }));
let inst: Record<string, unknown> | undefined;
const render = (props: Record<string, unknown>) => { inst = mount(DesktopOnly, { target: document.body, props }) as Record<string, unknown>; flushSync(); };

afterEach(() => {
	if (inst) unmount(inst);
	inst = undefined;
	document.body.innerHTML = '';
	delete (globalThis as any).matchMedia;
	delete (navigator as any).share;
	vi.restoreAllMocks();
	resetDevice();
	toasts.items = [];
});

describe('device without media queries (jsdom)', () => {
	it('is a desktop with a mouse and settles', async () => {
		expect(device.settled).toBe(false);
		expect(device.fine).toBe(true);
		await tick();
		expect(device.settled).toBe(true);
		expect([device.phone, device.narrow, device.coarse, device.touch, device.reducedMotion, device.compactEditing]).toEqual([false, false, false, false, false, false]);
		expect([device.fine, device.hover]).toEqual([true, true]);
	});
});

describe('device with media queries', () => {
	it('reads every flag and follows changes live', async () => {
		fakeMatchMedia(['(max-width: 640px)', '(pointer: coarse)', '(any-pointer: coarse)', '(max-width: 1023px)', '(prefers-reduced-motion: reduce)']);
		expect(device.phone).toBe(false); // the first read starts it; flags are a desktop until it has settled
		await tick();
		expect(device.settled).toBe(true);
		expect([device.phone, device.narrow, device.coarse, device.touch, device.reducedMotion, device.compactEditing]).toEqual([true, true, true, true, true, true]);
		expect([device.fine, device.hover]).toEqual([false, false]);
		flip('(max-width: 640px)', false);
		expect(device.phone).toBe(false);
		expect(device.compactEditing).toBe(true); // still coarse and under 1024px
		flip('(max-width: 1023px)', false);
		expect(device.compactEditing).toBe(false);
		flip('(pointer: fine)', true);
		expect(device.fine).toBe(true);
	});

	it('configureDevice replaces a query and re-reads, so it can agree with a Shell breakpoint', async () => {
		fakeMatchMedia(['(max-width: 767px)']);
		device.phone;
		await tick();
		expect(device.phone).toBe(false);
		configureDevice({ phone: '(max-width: 767px)' });
		expect(device.phone).toBe(true);
		expect(device.narrow).toBe(false); // the other queries are untouched
		expect(device.compactEditing).toBe(true);
		resetDevice();
		expect(device.phone).toBe(false);
	});

	it('configureBreakpoints moves the phone and narrow queries, which then re-read; a configureDevice override is kept (#217)', async () => {
		fakeMatchMedia(['(max-width: 768px)']);
		device.phone;
		await tick();
		expect(device.phone).toBe(false);
		configureBreakpoints({ narrow: 768 });
		expect(device.phone).toBe(true);
		expect(device.narrow).toBe(true);
		configureDevice({ narrow: '(max-width: 500px)' });
		expect(device.narrow).toBe(false);
		resetBreakpoints();
		expect(device.phone).toBe(false);
		expect(device.narrow).toBe(false); // still the override
		resetDevice();
		resetBreakpoints();
	});

	it('configureDevice before anything has read the store applies when it starts', async () => {
		fakeMatchMedia(['(max-width: 500px)']);
		configureDevice({ narrow: '(max-width: 500px)' });
		await tick();
		device.narrow;
		await tick();
		expect(device.narrow).toBe(true);
	});
});

describe('DesktopOnly', () => {
	it('closed: never mounts the children, shows the message, the summary and Copy link', () => {
		const spy = vi.fn();
		const children = createRawSnippet(() => ({ render: () => '<p data-t="editor">editor</p>', setup: spy }));
		render({ when: true, what: 'The graph editor', children, summary: snip('<pre data-t="sum">read only</pre>') });
		expect(document.body.textContent).toContain('The graph editor needs a larger screen');
		expect(document.querySelector('[data-t="sum"]')).not.toBeNull();
		expect(document.querySelector('[data-t="editor"]')).toBeNull();
		expect(spy).not.toHaveBeenCalled();
		expect([...document.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent!.trim())).toEqual(['Copy link']);
	});

	it('open: renders the children and no gate', () => {
		render({ when: false, children: snip('<p data-t="editor">editor</p>') });
		expect(document.querySelector('[data-t="editor"]')).not.toBeNull();
		expect(document.querySelector('[data-desktop-only]')).toBeNull();
	});

	it('unset: renders nothing until the device settles, then the children on a desktop', async () => {
		render({ children: snip('<p data-t="editor">editor</p>') });
		expect(document.querySelector('[data-t="editor"]')).toBeNull();
		expect(document.querySelector('[data-desktop-only]')).toBeNull();
		await tick();
		flushSync();
		expect(document.querySelector('[data-t="editor"]')).not.toBeNull();
	});

	it('unset on a phone: the gate, and the children never mount', async () => {
		fakeMatchMedia(['(max-width: 640px)']);
		const spy = vi.fn();
		render({ children: createRawSnippet(() => ({ render: () => '<p data-t="editor">editor</p>', setup: spy })), title: 'Needs a desktop', description: 'Sorry.' });
		await tick();
		flushSync();
		expect(document.body.textContent).toContain('Needs a desktop');
		expect(document.body.textContent).toContain('Sorry.');
		expect(spy).not.toHaveBeenCalled();
	});

	it('Copy link copies and toasts; a refusal toasts the URL', async () => {
		render({ when: true, children: snip('<p></p>') });
		const copy = () => document.querySelector('button') as HTMLButtonElement;
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
		copy().click();
		await vi.waitFor(() => expect(toasts.items.map((t) => t.message)).toContain('Link copied'));
		expect(writeText).toHaveBeenCalledWith(location.href);
		writeText.mockRejectedValue(new Error('denied'));
		copy().click();
		await vi.waitFor(() => expect(toasts.items.map((t) => t.message)).toContain(`Copy this link: ${location.href}`));
	});

	it('Share shows only with navigator.share, and a cancelled sheet is ignored', async () => {
		const share = vi.fn().mockRejectedValue(new DOMException('x', 'AbortError'));
		Object.defineProperty(navigator, 'share', { value: share, configurable: true });
		render({ when: true, children: snip('<p></p>') });
		flushSync();
		const btn = [...document.querySelectorAll('button')].find((b) => b.textContent!.includes('Share')) as HTMLButtonElement;
		expect(btn).toBeDefined();
		expect(btn.closest('[hidden]')).toBeNull();
		btn.click();
		await vi.waitFor(() => expect(share).toHaveBeenCalledWith({ title: document.title, url: location.href }));
	});
});
