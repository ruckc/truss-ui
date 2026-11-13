import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { Dialog, Drawer } from '#lib';
import { acquireViewport, trackOverlay } from '../src/lib/viewport.js';
import { getVisualViewport } from '../src/lib/env.js';

// #188: the viewport helper is a no-op where visualViewport is missing (jsdom) and tracks it where it exists.

const root = document.documentElement;
const body = createRawSnippet(() => ({ render: () => `<p>hi</p>` }));
const fakeVV = (height = 500, offsetTop = 0) => {
	const vv: any = new EventTarget();
	vv.height = height; vv.offsetTop = offsetTop;
	Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
	return vv;
};
afterEach(() => {
	delete (window as any).visualViewport;
	root.style.removeProperty('--tr-vvh');
	root.style.removeProperty('--tr-vv-top');
	document.body.innerHTML = '';
	vi.useRealTimers();
});

describe('without visualViewport (jsdom)', () => {
	it('is absent, and acquiring or tracking does nothing', () => {
		expect(getVisualViewport()).toBeNull();
		const release = acquireViewport();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('');
		release();
		const el = document.createElement('div');
		const off = trackOverlay(el);
		el.dispatchEvent(new FocusEvent('focusin'));
		off();
	});

	it('Dialog and modal Drawer open and close without it', () => {
		for (const C of [Dialog, Drawer] as any[]) {
			const inst = mount(C, { target: document.body, props: { open: true, title: 'T', children: body } });
			flushSync();
			unmount(inst);
		}
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('');
	});
});

describe('with a visualViewport', () => {
	it('sets the variables, follows resize and scroll, and clears on the last release', () => {
		const vv = fakeVV(500, 0);
		const a = acquireViewport();
		const b = acquireViewport();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('500px');
		expect(root.style.getPropertyValue('--tr-vv-top')).toBe('0px');
		vv.height = 300; vv.offsetTop = 40;
		vv.dispatchEvent(new Event('resize'));
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('300px');
		vv.offsetTop = 60;
		vv.dispatchEvent(new Event('scroll'));
		expect(root.style.getPropertyValue('--tr-vv-top')).toBe('60px');
		a(); a();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('300px');
		b();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('');
		vv.dispatchEvent(new Event('resize'));
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('');
	});

	it('Dialog sets the variables while open and clears them when closed', () => {
		fakeVV(420, 0);
		const inst = mount(Dialog, { target: document.body, props: { open: true, title: 'T', children: body } });
		flushSync();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('420px');
		unmount(inst);
		flushSync();
		expect(root.style.getPropertyValue('--tr-vvh')).toBe('');
	});

	it('focusin scrolls the control into view after the next resize or, failing that, a timeout', () => {
		vi.useFakeTimers();
		const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
		const vv = fakeVV();
		const el = document.createElement('div');
		const input = document.createElement('input');
		el.append(input);
		document.body.append(el);
		const scroll = vi.fn();
		input.scrollIntoView = scroll;
		const off = trackOverlay(el);
		input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		expect(scroll).not.toHaveBeenCalled();
		vv.dispatchEvent(new Event('resize'));
		expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
		scroll.mockClear();
		input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		vi.advanceTimersByTime(400);
		expect(scroll).toHaveBeenCalledTimes(1);
		// a control removed meanwhile is left alone
		scroll.mockClear();
		input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		input.remove();
		vi.advanceTimersByTime(400);
		expect(scroll).not.toHaveBeenCalled();
		// closing cancels a pending scroll
		el.append(input);
		input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		off();
		vi.advanceTimersByTime(400);
		expect(scroll).not.toHaveBeenCalled();
		raf.mockRestore();
	});
});
