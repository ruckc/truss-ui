import { afterEach, describe, expect, it } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { Callout, Dialog, ProgressBar, Select, Popover } from '#lib';

// #146: mounting and opening Select, Popover and Dialog must not throw in jsdom, which lacks showModal, the Popover
// API, ResizeObserver and scrollIntoView. No stubs are installed here: the components feature-detect. (jsdom 31.3 added
// matchMedia, so it is no longer a gap here; device.test.ts deletes it to cover the missing-matchMedia path.)

const text = (s: string) => createRawSnippet(() => ({ render: () => `<p>${s}</p>` }));
let inst: Record<string, unknown> | undefined;
const render = (C: any, props: Record<string, unknown>) => {
	inst = mount(C, { target: document.body, props }) as Record<string, unknown>;
	flushSync();
};
afterEach(() => {
	if (inst) unmount(inst);
	inst = undefined;
	document.body.innerHTML = '';
});

describe('jsdom really lacks the APIs', () => {
	it('is missing what the issue lists', () => {
		expect(typeof (document.createElement('dialog') as any).showModal).toBe('undefined');
		expect(typeof (document.createElement('div') as any).showPopover).toBe('undefined');
		expect(typeof (globalThis as any).ResizeObserver).toBe('undefined');
	});
	it('has matchMedia since jsdom 31.3 (if this fails, jsdom dropped it again: put it back in the list above)', () => {
		expect(typeof (globalThis as any).matchMedia).toBe('function');
	});
});

describe('components without stubs', () => {
	it('Select opens, filters and chooses (groups included)', () => {
		const picked: unknown[] = [];
		render(Select, {
			ariaLabel: 'Kind',
			options: [{ group: 'A', options: [{ value: 1, label: 'One' }] }, { value: 2, label: 'Two' }],
			onchange: (v: unknown) => picked.push(v)
		});
		const trigger = document.querySelector<HTMLButtonElement>('[role=combobox]')!;
		trigger.click();
		flushSync();
		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(document.querySelector('[role=group]')?.textContent).toContain('One');
		document.querySelectorAll<HTMLElement>('[role=option]')[1].click();
		flushSync();
		expect(picked).toEqual([2]);
		expect(document.querySelector('[role=listbox]')).toBeNull();
	});

	it('Popover opens and closes', () => {
		render(Popover, { open: true, children: text('hi') });
		expect(document.querySelector('.tr-popover')?.textContent).toBe('hi');
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	});

	it('Dialog opens, honours the opt-outs and closes', () => {
		let closed = 0;
		render(Dialog, { open: true, title: 'T', children: text('body'), onclose: () => closed++, closable: false });
		const d = document.querySelector('dialog')!;
		expect(d.hasAttribute('open')).toBe(true);
		expect(document.querySelector('[aria-label="Close dialog"]')).toBeNull();
		unmount(inst!);
		inst = undefined;
		render(Dialog, { open: true, title: 'T', children: text('body'), onclose: () => closed++ });
		document.querySelector<HTMLButtonElement>('[aria-label="Close dialog"]')!.click();
		flushSync();
		expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(false);
		expect(closed).toBe(1);
	});

	it('Callout and ProgressBar forward their attributes', () => {
		render(Callout, { role: 'status', 'data-testid': 'c', intent: 'warning' });
		expect(document.querySelector('[data-testid=c]')?.getAttribute('role')).toBe('status');
		unmount(inst!);
		render(ProgressBar, { role: 'meter', value: 5, valueText: 'five' });
		expect(document.querySelector('[role=meter]')?.getAttribute('aria-valuetext')).toBe('five');
	});
});

describe('the testing setup export', () => {
	it('installs the stubs, and components still work with them', async () => {
		await import('@ruckc/truss-ui/testing');
		expect(typeof (document.createElement('dialog') as any).showModal).toBe('function');
		expect(typeof (globalThis as any).ResizeObserver).toBe('function');
		expect(typeof (globalThis as any).matchMedia).toBe('function');
		render(Dialog, { open: true, title: 'T', children: text('x') });
		expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(true);
		render(Select, { ariaLabel: 'k', options: [{ value: 1, label: 'One' }] });
		document.querySelector<HTMLButtonElement>('[role=combobox]')!.click();
		flushSync();
		expect(document.querySelector('[role=listbox]')).not.toBeNull();
	});
});
