import { afterEach, expect, it } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { Card } from '#lib';

// A consumer reported a keyed `{#each}` of Cards in a Grid never converging after a search. Card's top level is an
// `{#if}` block, so each variant must still put exactly one element in the DOM (what a keyed each moves around).

const body = createRawSnippet(() => ({ render: () => '<p>x</p>' }));
let inst: Record<string, unknown> | undefined;
afterEach(() => {
	if (inst) unmount(inst);
	inst = undefined;
	document.body.innerHTML = '';
});

for (const [name, props, tag] of [
	['link card', { href: '/r/1' }, 'DIV'],
	['button card', { onclick: () => {} }, 'BUTTON'],
	['static card', {}, 'DIV']
] as const) {
	it(`${name} renders exactly one root element`, () => {
		const target = document.createElement('div');
		document.body.append(target);
		inst = mount(Card, { target, props: { ...props, children: body, actions: body, mediaPlaceholder: true } }) as Record<string, unknown>;
		flushSync();
		expect(target.children).toHaveLength(1);
		expect(target.children[0].tagName).toBe(tag);
		expect([...target.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim())).toHaveLength(0);
	});
}
