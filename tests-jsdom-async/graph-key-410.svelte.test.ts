import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import GraphPage from './GraphPage.svelte';

// #410: a <Graph> re-keyed by {#key} while its data changes, in an async-mode app (csra's entity page: an async derived neighbourhood, another
// await pending on the same data, a wrapper that lays the graph out, long labels that make the graph move cards). The reported
// "Cannot read properties of undefined (reading 'e')" is Svelte's keyed-each commit re-reading a collection that changed after the block ran
// (sveltejs/svelte#19907, #19371); nothing in Graph writes state on teardown or reaches it otherwise, and this guard keeps it that way: every
// swap renders the new edges with no error.

beforeAll(() => {
	// a ResizeObserver that reports, and boxes with sizes: the graph measures its cards and its own width as a browser does
	(globalThis as any).ResizeObserver = class {
		cb: (e: unknown[]) => void; els = new Set<Element>();
		constructor(cb: (e: unknown[]) => void) { this.cb = cb; }
		observe(el: Element) { this.els.add(el); setTimeout(() => { if (this.els.has(el)) this.cb([{ target: el, contentRect: { width: 800, height: 380 }, borderBoxSize: [{ inlineSize: 800, blockSize: 380 }], contentBoxSize: [{ inlineSize: 800, blockSize: 380 }] }]); }, 3); }
		unobserve(el: Element) { this.els.delete(el); }
		disconnect() { this.els.clear(); }
	};
	Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.classList.contains('content') ? 90 : 56; } });
	Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 800; } });
	Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 380; } });
});
const settle = async (ms = 40) => { await new Promise((r) => setTimeout(r, ms)); await tick(); flushSync(); };
let inst: any;
afterEach(() => { if (inst) unmount(inst); inst = undefined; document.body.innerHTML = ''; });

const make = (v: number, newNode: boolean) => {
	const n = newNode ? v + 1 : 3;
	const nodes = Array.from({ length: n + 1 }, (_, i) => ({ id: 'n' + i, name: 'Margaret Eleanor Whitfield-Hargreaves of Lower Dunsford ' + i }));
	const edges = Array.from({ length: newNode ? n : Math.min(v, 6) }, (_, i) => ({ id: 'e' + i, from: newNode ? 'n0' : 'n' + (i % 3), to: newNode ? 'n' + (i + 1) : 'n' + ((i % 3) + 1), label: 'rel ' + i }));
	return { v, neighbourhood: { nodes, edges } };
};
const edges = () => document.querySelectorAll('[data-testid=g] .edge-hit').length;

describe('Graph inside {#key} under async mode (#410)', () => {
	it.each([[true, 1], [true, 20], [false, 1], [false, 20]])('newNode=%s slow=%s', async (newNode, ms) => {
		const err = vi.spyOn(console, 'error');
		const errors: unknown[] = [];
		const onErr = (e: any) => errors.push(e.error ?? e.reason ?? e);
		window.addEventListener('error', onErr);
		process.on('unhandledRejection', onErr);
		const slow = async (v: number) => { await new Promise((r) => setTimeout(r, ms)); return v; };
		const props = $state({ data: make(1, newNode), slow });
		inst = mount(GraphPage, { target: document.body, props });
		await settle();
		for (let v = 2; v < 6; v++) {
			props.data = make(v, newNode);
			await settle(60);
			expect(edges(), `v${v}`).toBe(make(v, newNode).neighbourhood.edges.length);
		}
		window.removeEventListener('error', onErr);
		process.off('unhandledRejection', onErr);
		expect(errors).toEqual([]);
		expect(err.mock.calls).toEqual([]);
		err.mockRestore();
	});
});
