import { afterEach, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { configureLabels, resetLabels, setLabels } from '#lib';
import LabelsProbe from './LabelsProbe.svelte';
import Reactive from '../src/routes/__labels/Reactive.svelte';

// #274: labels are read at the moment they are used, so a changing `labels` prop, a reactive `setLabels(() => ...)` and a later
// `configureLabels` all reach a mounted component.

let inst: Record<string, unknown> | undefined;
afterEach(() => {
	if (inst) unmount(inst);
	inst = undefined;
	document.body.innerHTML = '';
	resetLabels();
});
const target = () => {
	const t = document.createElement('div');
	document.body.append(t);
	return t;
};
const click = (t: HTMLElement, sel: string) => { (t.querySelector(sel) as HTMLElement).click(); flushSync(); };

it('a changing labels prop re-translates a mounted component', () => {
	const t = target();
	inst = mount(LabelsProbe, { target: t }) as Record<string, unknown>;
	flushSync();
	expect(t.querySelector('[aria-label="Next page"]')).not.toBeNull();
	expect(t.querySelector('[aria-label="Page 1"]')).not.toBeNull();
	click(t, '#fr');
	expect(t.querySelector('[aria-label="Suivante"]')).not.toBeNull();
	expect(t.querySelector('[aria-label="Page n°1"]')).not.toBeNull();
	expect(t.querySelector('[aria-label="Previous page"]')).not.toBeNull(); // a missing key keeps the default
	click(t, '#reset');
	expect(t.querySelector('[aria-label="Next page"]')).not.toBeNull();
});

it('setLabels with a function follows reactive state', () => {
	const t = target();
	inst = mount(Reactive, { target: t }) as Record<string, unknown>;
	flushSync();
	expect(t.querySelector('[aria-label="Fermer"]')).not.toBeNull();
	click(t, 'button');
	expect(t.querySelector('[aria-label="Close"]')).not.toBeNull();
});

it('configureLabels applies to a component mounted afterwards', () => {
	configureLabels({ Pagination: { next: 'Weiter' } });
	const t = target();
	inst = mount(LabelsProbe, { target: t }) as Record<string, unknown>;
	flushSync();
	expect(t.querySelector('[aria-label="Weiter"]')).not.toBeNull();
	click(t, '#fr'); // the prop still wins
	expect(t.querySelector('[aria-label="Suivante"]')).not.toBeNull();
});

it('setLabels is exported and callable during component initialisation only', () => {
	expect(() => setLabels({})).toThrow();
});
